package tray

import (
	"context"
	"log"
	"runtime"

	"github.com/egoist/mygo"
	"github.com/google/uuid"

	"sip/assets"
	"sip/internal/service"
)

// The event invalidates the authoritative dashboard, including tray-only actions.
var changed = mygo.NewEvent[bool]("sipChanged")

// Both the system notification and the reminder flyout open the drink controls.
var showToday = mygo.NewEvent[bool]("sipShowToday")

type Tray struct {
	icon                              *mygo.Tray
	panel                             *mygo.Window
	open, quick, dndHour, pause, quit *mygo.MenuItem
	copy                              *trayCopy
	quitting                          bool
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
	// A focusable flyout follows the clicked tray icon across monitors, flips
	// above a bottom taskbar and dismisses on outside click, blur or Escape.
	t.panel = mygo.NewFlyout(mygo.FlyoutOptions{
		Tray: icon, Placement: mygo.PlacementBottom, Gap: 8,
		Width: 388, Height: 528, URL: "/", CornerRadius: 12,
		Hidden: true, Focusable: true, Shadow: true,
		BackgroundColor: "light-dark(#fafafa, #111113)",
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
	t.quick = &mygo.MenuItem{Click: action(func() error {
		_, err := api.LogIntake(context.Background(), uuid.NewString(), false)
		return err
	})}
	t.dndHour = &mygo.MenuItem{Click: action(func() error { return api.SetDoNotDisturb(context.Background(), 60) })}
	t.pause = &mygo.MenuItem{Click: action(func() error { return api.TogglePause(context.Background()) })}
	t.open = &mygo.MenuItem{Click: func(*mygo.MenuItem, *mygo.Window) { t.Show() }}
	t.quit = &mygo.MenuItem{Click: func(*mygo.MenuItem, *mygo.Window) { mygo.App.Quit() }}
	t.apply(data)
	menu := mygo.NewMenu([]*mygo.MenuItem{
		t.open, t.quick, mygo.Separator(), t.dndHour, t.pause, mygo.Separator(), t.quit,
	})
	icon.OnClick(func() {
		if t.panel.IsVisible() {
			t.panel.Hide()
		} else {
			t.Show()
		}
	})
	icon.OnRightClick(func() {
		t.panel.Hide()
		icon.SetMenu(menu)
		defer icon.SetMenu(nil)
		icon.PopUpMenu()
	})
	mygo.App.OnNotificationClick(func(id string) {
		if id == "sip.drink" {
			t.showDrinkControls()
		}
	})
	mygo.App.OnSecondInstance(func([]string, string) { t.Show() })
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) { t.quitting = true })
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) { icon.Destroy() })
	return t, nil
}

func (t *Tray) Show() {
	// The hidden WebView is reused. Re-read the icon's current monitor on
	// every open, including after a taskbar move or a display reconnection.
	icon := t.icon.Bounds()
	display := mygo.Screen.PrimaryDisplay()
	if icon.Width > 0 {
		display = mygo.Screen.DisplayMatching(icon)
	}
	width, height := t.panel.Size()
	p := panelOrigin(icon, display.WorkArea, width, height, runtime.GOOS == "windows")
	t.panel.SetPosition(p.X, p.Y)
	t.panel.Show()
	t.panel.Focus()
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

func (t *Tray) apply(d service.Dashboard) {
	t.copy = copyFor(d.Settings.Language)
	t.icon.SetToolTip(t.copy.tooltip(d))
	t.open.SetLabel(t.copy.open)
	t.quick.SetLabel(t.copy.quickLabel(d.Settings.CupSizeML))
	t.dndHour.SetLabel(t.copy.dndHour)
	t.pause.SetLabel(t.copy.pauseLabel(d.PausedToday))
	t.quit.SetLabel(t.copy.quit)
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

func (t *Tray) Remind(ctx context.Context, alert service.ReminderAlert, allowPopup bool) {
	if allowPopup && alert.Settings.PopupOnRemind && ctx.Err() == nil {
		mygo.RunOnMain(func() {
			if ctx.Err() == nil {
				t.showDrinkControls()
			}
		})
	}
	title, body := copyFor(alert.Settings.Language).reminder(alert)
	n := mygo.NewNotification(mygo.NotificationOptions{ID: "sip.drink", Title: title, Body: body, Silent: alert.SmallOnly})
	if err := n.ShowContext(ctx); err != nil && ctx.Err() == nil {
		log.Printf("send hydration reminder: %v", err)
	}
}
