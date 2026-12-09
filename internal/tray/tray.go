package tray

import (
	"context"
	"fmt"
	"log"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"github.com/google/uuid"

	"sip/assets"
	"sip/internal/db"
	"sip/internal/focus"
	"sip/internal/service"
	"sip/internal/updater"
)

// The event invalidates the authoritative dashboard, including tray-only actions.
var changed = mygo.NewEvent[bool]("sipChanged")

// Both the system notification and the reminder flyout open the drink controls.
var showToday = mygo.NewEvent[bool]("sipShowToday")

// Clicking a memo notification opens the Memo tab.
var showMemos = mygo.NewEvent[bool]("sipShowMemos")

// Clicking a focus/break notification opens the Focus tab.
var showFocus = mygo.NewEvent[bool]("sipShowFocus")

// Opens the settings view's update group, e.g. from the tray "Check for Updates…" item.
var showUpdates = mygo.NewEvent[bool]("sipShowUpdates")

// Broadcasts live updater state & download progress to the frontend.
var updateState = mygo.NewEvent[updater.State]("sipUpdateState")

type Tray struct {
	icon                                                                            *mygo.Tray
	panel                                                                           *mygo.Window
	open, quickSip, quickCup, focusPrimary, focusReset, dndHour, pause, update, quit *mygo.MenuItem
	copy                                                                            *trayCopy
	lastData                                                                        service.Dashboard
	focusTickerStop                                                                 func()
	updateInfo                                                                      updater.State
	quitting                                                                        bool
	positioning                                                                     bool
	rememberPos                                                                     bool
	windowPos                                                                       db.WindowPos
	moveTimer                                                                       *time.Timer
	pendingPos                                                                      *mygo.Point
	shortcutMu                                                                      sync.Mutex
	shortcut                                                                        string
	suspended                                                                       bool
}

func New(api *service.Hydration, data service.Dashboard) (*Tray, error) {
	image := assets.WindowsTray
	mac := runtime.GOOS == "darwin"
	if mac {
		image = assets.MacTray
	}
	icon, err := mygo.NewTray(mygo.TrayOptions{
		ID: "sip.hydration", Icon: image, IconIsTemplate: mac, ToolTip: copyFor(data.Settings.Language).tooltip(data),
	})
	if err != nil {
		return nil, err
	}
	t := &Tray{icon: icon}
	t.panel = mygo.NewFlyout(mygo.FlyoutOptions{
		Tray: icon, Placement: mygo.PlacementBottom, Gap: 8,
		Width: 388, Height: 528, URL: "/", CornerRadius: 12,
		Hidden: true, Focusable: true, Shadow: true,
		BackgroundColor: "light-dark(#fafafa, #111113)",
	})
	t.panel.SetMovable(true)
	persistPos := func(x, y int) {
		go func() {
			if err := api.SaveWindowPosition(context.Background(), x, y); err != nil {
				log.Printf("save window position: %v", err)
			}
		}()
	}
	t.panel.OnMove(func() {
		if t.positioning || t.quitting || !t.panel.IsVisible() {
			return
		}
		x, y := t.panel.Position()
		t.windowPos = db.WindowPos{Saved: true, X: x, Y: y}
		if !t.rememberPos {
			return
		}
		t.pendingPos = &mygo.Point{X: x, Y: y}
		if t.moveTimer != nil {
			t.moveTimer.Stop()
		}
		t.moveTimer = time.AfterFunc(250*time.Millisecond, func() {
			mygo.RunOnMain(func() {
				if t.pendingPos != nil && t.rememberPos && !t.quitting {
					p := *t.pendingPos
					t.pendingPos = nil
					persistPos(p.X, p.Y)
				}
			})
		})
	})
	t.panel.OnHide(func() {
		if t.moveTimer != nil {
			t.moveTimer.Stop()
			t.moveTimer = nil
		}
		if t.pendingPos != nil && t.rememberPos && !t.quitting {
			p := *t.pendingPos
			t.pendingPos = nil
			persistPos(p.X, p.Y)
		}
	})
	t.panel.OnClose(func(event *mygo.CloseEvent) {
		if !t.quitting {
			event.PreventDefault()
			t.panel.Hide()
		}
	})
	action := func(fn func() error) func(*mygo.MenuItem, *mygo.Window) {
		return func(*mygo.MenuItem, *mygo.Window) {
			if err := fn(); err != nil {
				log.Print(err)
				if e := mygo.NewNotification(mygo.NotificationOptions{Title: t.copy.failureTitle, Body: t.copy.failureBody}).Show(); e != nil {
					log.Print(e)
				}
			}
		}
	}
	t.quickSip = &mygo.MenuItem{Click: action(func() error {
		_, err := api.LogDrink(context.Background(), uuid.NewString(), "sip", 0)
		return err
	})}
	t.quickCup = &mygo.MenuItem{Click: action(func() error {
		_, err := api.LogDrink(context.Background(), uuid.NewString(), "cup", 0)
		return err
	})}
	t.focusPrimary = &mygo.MenuItem{Click: action(func() error {
		f := t.lastData.Focus
		ctx := context.Background()
		if f.Status == "" || f.Status == focus.StatusIdle {
			_, err := api.StartFocus(ctx, 0, "")
			return err
		}
		if f.Phase == focus.PhaseShortBreak || f.Phase == focus.PhaseLongBreak {
			_, err := api.SkipFocusPhase(ctx)
			return err
		}
		if f.Status == focus.StatusPaused {
			_, err := api.ResumeFocus(ctx)
			return err
		}
		_, err := api.PauseFocus(ctx)
		return err
	})}
	t.focusReset = &mygo.MenuItem{Click: action(func() error {
		_, err := api.ResetFocus(context.Background())
		return err
	})}
	t.dndHour = &mygo.MenuItem{Click: action(func() error { return api.SetDoNotDisturb(context.Background(), 60) })}
	t.pause = &mygo.MenuItem{Click: action(func() error { return api.TogglePause(context.Background()) })}
	t.open = &mygo.MenuItem{Click: func(*mygo.MenuItem, *mygo.Window) { t.Show() }}
	t.update = &mygo.MenuItem{Click: func(*mygo.MenuItem, *mygo.Window) {
		if t.updateInfo.Phase == "ready" {
			if err := api.RestartToUpdate(context.Background()); err != nil {
				log.Print(err)
			}
			return
		}
		t.showUpdateSettings()
		go func() {
			if _, err := api.CheckForUpdates(context.Background()); err != nil {
				log.Print(err)
			}
		}()
	}}
	t.quit = &mygo.MenuItem{Click: func(*mygo.MenuItem, *mygo.Window) { mygo.App.Quit() }}
	t.updateInfo = api.GetUpdateState(context.Background())
	t.apply(data)
	buildMenu := func() *mygo.Menu {
		now := time.Now()
		t.focusPrimary.SetLabel(t.copy.focusPrimaryLabel(t.lastData, now))
		t.focusReset.SetLabel(t.copy.focusReset)
		items := []*mygo.MenuItem{
			t.open, mygo.Separator(), t.quickSip, t.quickCup, mygo.Separator(), t.focusPrimary,
		}
		if t.lastData.Focus.Status != "" && t.lastData.Focus.Status != focus.StatusIdle {
			items = append(items, t.focusReset)
		}
		items = append(items, mygo.Separator(), t.dndHour, t.pause, mygo.Separator(), t.update, t.quit)
		return mygo.NewMenu(items)
	}
	icon.OnClick(func() {
		t.Toggle()
	})
	icon.OnRightClick(func() {
		t.panel.Hide()
		icon.SetMenu(buildMenu())
		defer icon.SetMenu(nil)
		icon.PopUpMenu()
	})
	mygo.App.OnNotificationClick(func(id string) {
		if id == "sip.drink" {
			t.showDrinkControls()
		} else if id == "sip.memo" {
			t.showMemoList()
		} else if id == "sip.focus" {
			t.showFocusView()
		}
	})
	mygo.App.OnSecondInstance(func([]string, string) { t.Show() })
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) {
		t.quitting = true
		t.stopFocusTicker()
	})
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) {
		mygo.GlobalShortcut.UnregisterAll()
		icon.Destroy()
	})
	if err := t.BindShortcut(data.Settings.GlobalShortcut); err != nil {
		log.Printf("register global shortcut %q: %v", data.Settings.GlobalShortcut, err)
	}
	return t, nil
}

func (t *Tray) Toggle() {
	if t.panel.IsVisible() {
		t.panel.Hide()
	} else {
		t.Show()
	}
}

func (t *Tray) BindShortcut(next string) error {
	next = strings.TrimSpace(next)
	t.shortcutMu.Lock()
	defer t.shortcutMu.Unlock()
	prev := t.shortcut
	if prev == next && !t.suspended {
		return nil
	}
	if prev != "" {
		mygo.GlobalShortcut.Unregister(prev)
	}
	if next != "" {
		if err := mygo.GlobalShortcut.RegisterWith(next, mygo.GlobalShortcutOptions{Description: "Toggle Sip"}, t.Toggle); err != nil {
			if prev != "" && !t.suspended {
				_ = mygo.GlobalShortcut.RegisterWith(prev, mygo.GlobalShortcutOptions{Description: "Toggle Sip"}, t.Toggle)
			}
			return fmt.Errorf("shortcut_conflict: %w", err)
		}
	}
	t.shortcut = next
	t.suspended = false
	return nil
}

func (t *Tray) SuspendShortcut(suspended bool) {
	t.shortcutMu.Lock()
	defer t.shortcutMu.Unlock()
	if t.suspended == suspended {
		return
	}
	t.suspended = suspended
	if t.shortcut == "" {
		return
	}
	if suspended {
		mygo.GlobalShortcut.Unregister(t.shortcut)
	} else {
		_ = mygo.GlobalShortcut.RegisterWith(t.shortcut, mygo.GlobalShortcutOptions{Description: "Toggle Sip"}, t.Toggle)
	}
}

func (t *Tray) Show() {
	icon := t.icon.Bounds()
	display := mygo.Screen.PrimaryDisplay()
	if icon.Width > 0 {
		display = mygo.Screen.DisplayMatching(icon)
	}
	displays := mygo.Screen.Displays()
	width, height := t.panel.Size()
	p, _ := resolvePanelOrigin(
		t.windowPos,
		t.rememberPos,
		displays,
		icon,
		display,
		width,
		height,
		runtime.GOOS == "windows",
	)
	t.positioning = true
	t.panel.SetPosition(p.X, p.Y)
	t.panel.Show()
	t.panel.Focus()
	t.positioning = false
}

func rectOverlapArea(a, b mygo.Rectangle) int {
	x1 := max(a.X, b.X)
	y1 := max(a.Y, b.Y)
	x2 := min(a.X+a.Width, b.X+b.Width)
	y2 := min(a.Y+a.Height, b.Y+b.Height)
	if x2 <= x1 || y2 <= y1 {
		return 0
	}
	return (x2 - x1) * (y2 - y1)
}

func pointInRect(x, y int, r mygo.Rectangle) bool {
	return x >= r.X && x < r.X+r.Width && y >= r.Y && y < r.Y+r.Height
}

// resolvePanelOrigin restores a remembered window position if it still belongs
// to a connected display (clamped to its work area), and gracefully falls back
// to the tray-anchored position when disabled, unset, or after monitor changes.
func resolvePanelOrigin(
	saved db.WindowPos,
	remember bool,
	displays []mygo.Display,
	icon mygo.Rectangle,
	fallbackDisplay mygo.Display,
	width, height int,
	windows bool,
) (mygo.Point, bool) {
	fallback := panelOrigin(icon, fallbackDisplay.WorkArea, width, height, windows)
	if !remember || !saved.Saved || width <= 0 || height <= 0 {
		return fallback, false
	}
	savedRect := mygo.Rectangle{X: saved.X, Y: saved.Y, Width: width, Height: height}
	anchorX, anchorY := saved.X+width/2, saved.Y+min(20, height/2)

	var bestArea *mygo.Rectangle
	bestOverlap := 0
	for i := range displays {
		area := displays[i].WorkArea
		if area.Width <= 0 || area.Height <= 0 {
			area = displays[i].Bounds
		}
		overlap := rectOverlapArea(savedRect, area)
		if overlap > bestOverlap || (overlap == bestOverlap && bestArea == nil && pointInRect(anchorX, anchorY, area)) {
			bestOverlap = overlap
			cp := area
			bestArea = &cp
		}
	}
	if bestArea == nil {
		return fallback, false
	}
	minVisible := (width * height) / 4
	if bestOverlap < minVisible && !pointInRect(anchorX, anchorY, *bestArea) {
		return fallback, false
	}
	maxX := max(bestArea.X, bestArea.X+bestArea.Width-width)
	maxY := max(bestArea.Y, bestArea.Y+bestArea.Height-height)
	return mygo.Point{
		X: max(bestArea.X, min(saved.X, maxX)),
		Y: max(bestArea.Y, min(saved.Y, maxY)),
	}, true
}

func panelOrigin(icon, area mygo.Rectangle, width, height int, windows bool) mygo.Point {
	const gap = 7
	right, bottom := area.X+area.Width-width, area.Y+area.Height-height
	x, y := right-gap, area.Y+gap
	if windows {
		y = bottom - gap
	}
	if icon.Width > 0 {
		x = icon.X + (icon.Width-width)/2
		y = icon.Y + icon.Height + gap
		if windows && icon.Y >= area.Y+area.Height/2 {
			y = icon.Y - height - gap
		}
	}
	return mygo.Point{
		X: max(area.X, min(x, right)),
		Y: max(area.Y, min(y, bottom)),
	}
}

func (t *Tray) stopFocusTicker() {
	if t.focusTickerStop != nil {
		t.focusTickerStop()
		t.focusTickerStop = nil
	}
}

func (t *Tray) syncFocusTicker() {
	running := t.lastData.Focus.Status == focus.StatusRunning && !t.quitting
	if !running {
		t.stopFocusTicker()
		return
	}
	if t.focusTickerStop != nil {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	t.focusTickerStop = cancel
	go func() {
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-ticker.C:
				mygo.RunOnMain(func() {
					if !t.quitting && t.copy != nil && t.lastData.Focus.Status == focus.StatusRunning {
						t.icon.SetToolTip(t.copy.tooltipAt(t.lastData, now))
					}
				})
			}
		}
	}()
}

func (t *Tray) apply(d service.Dashboard) {
	now := time.Now()
	t.lastData = d
	t.copy = copyFor(d.Settings.Language)
	t.rememberPos = d.Settings.RememberPosition
	t.windowPos = d.WindowPos
	t.icon.SetToolTip(t.copy.tooltipAt(d, now))
	t.open.SetLabel(t.copy.open)
	t.quickSip.SetLabel(t.copy.quickSipLabel(d.Settings.SipSizeML))
	t.quickCup.SetLabel(t.copy.quickCupLabel(d.Settings.CupSizeML))
	t.focusPrimary.SetLabel(t.copy.focusPrimaryLabel(d, now))
	t.focusReset.SetLabel(t.copy.focusReset)
	t.dndHour.SetLabel(t.copy.dndHour)
	t.pause.SetLabel(t.copy.pauseLabel(d.PausedToday))
	t.update.SetLabel(t.copy.updateLabel(t.updateInfo))
	t.quit.SetLabel(t.copy.quit)
	t.syncFocusTicker()
}

func (t *Tray) RefreshUpdate(u updater.State) {
	mygo.RunOnMain(func() {
		if !t.quitting {
			t.updateInfo = u
			if t.copy != nil && t.update != nil {
				t.update.SetLabel(t.copy.updateLabel(u))
			}
			if err := updateState.Broadcast(u); err != nil {
				log.Print(err)
			}
		}
	})
}

func (t *Tray) showUpdateSettings() {
	t.Show()
	if err := showUpdates.Broadcast(true); err != nil {
		log.Print(err)
	}
}

func (t *Tray) Refresh(d service.Dashboard) {
	mygo.RunOnMain(func() {
		if !t.quitting {
			t.apply(d)
			if err := changed.Broadcast(true); err != nil {
				log.Print(err)
			}
		}
	})
}

func (t *Tray) showDrinkControls() {
	t.Show()
	if err := showToday.Broadcast(true); err != nil {
		log.Print(err)
	}
}

func (t *Tray) showMemoList() {
	t.Show()
	if err := showMemos.Broadcast(true); err != nil {
		log.Print(err)
	}
}

func (t *Tray) showFocusView() {
	t.Show()
	if err := showFocus.Broadcast(true); err != nil {
		log.Print(err)
	}
}

func (t *Tray) RemindFocus(ctx context.Context, alert service.FocusAlert) {
	title, body := copyFor(alert.Language).focusReminder(alert)
	n := mygo.NewNotification(mygo.NotificationOptions{ID: "sip.focus", Title: title, Body: body})
	if err := n.ShowContext(ctx); err != nil && ctx.Err() == nil {
		log.Printf("send focus reminder: %v", err)
	}
}

func (t *Tray) RemindMemo(ctx context.Context, m db.Memo, language string) {
	title, body := copyFor(language).memoReminder(m.Text, m.RemindAt)
	n := mygo.NewNotification(mygo.NotificationOptions{ID: "sip.memo", Title: title, Body: body})
	if err := n.ShowContext(ctx); err != nil && ctx.Err() == nil {
		log.Printf("send memo reminder: %v", err)
	}
}

func (t *Tray) Remind(ctx context.Context, alert service.ReminderAlert, allowPopup bool) {
	if allowPopup && alert.Settings.PopupOnRemind && ctx.Err() == nil {
		mygo.RunOnMain(func() {
			if ctx.Err() == nil {
				t.showDrinkControls()
			}
		})
	}
	title, body := copyFor(alert.Settings.Language).reminder(alert)
	n := mygo.NewNotification(mygo.NotificationOptions{ID: "sip.drink", Title: title, Body: body, Silent: alert.PreMeeting})
	if err := n.ShowContext(ctx); err != nil && ctx.Err() == nil {
		log.Printf("send hydration reminder: %v", err)
	}
}
