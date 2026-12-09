package service

import (
	"context"
	"errors"
	"sync"
	"time"

	"sip/internal/db"
	"sip/internal/focus"
	"sip/internal/reminder"
	"sip/internal/updater"
)

type Dashboard struct {
	Cup         db.CupLevel       `json:"cup"`
	WindowPos   db.WindowPos      `json:"windowPos"`
	Meetings    []db.Meeting      `json:"meetings"`
	Memos       []db.Memo         `json:"memos"`
	Focus       focus.State       `json:"focus"`
	FocusStats  db.FocusStats     `json:"focusStats"`
	Heatmap     []db.ActivityDay  `json:"heatmap"`
	Settings    db.Settings       `json:"settings"`
	Today       db.TodayStats     `json:"today"`
	Week        []db.DailySummary `json:"week"`
	Records     []db.IntakeLog    `json:"records"`
	Status      reminder.Status   `json:"status"`
	PausedToday bool              `json:"pausedToday"`
}

// ReminderAlert carries live hydration progress for native notifications.
type ReminderAlert struct {
	Settings      db.Settings
	TotalML       int
	GoalML        int
	RemainingML   int
	RemainingCups int
	GoalMet       bool
	PreMeeting    bool
	MeetingTitle  string
	MeetingStart  int64
}

func buildAlert(data db.Snapshot) ReminderAlert {
	remaining := max(0, data.Settings.DailyGoalML-data.Today.TotalML)
	cups := 0
	if remaining > 0 && data.Settings.CupSizeML > 0 {
		cups = (remaining + data.Settings.CupSizeML - 1) / data.Settings.CupSizeML
	}
	return ReminderAlert{
		Settings:      data.Settings,
		TotalML:       data.Today.TotalML,
		GoalML:        data.Settings.DailyGoalML,
		RemainingML:   remaining,
		RemainingCups: cups,
		GoalMet:       remaining == 0,
	}
}

// Hydration is the entire IPC surface. The same instance serves the tray.
type Hydration struct {
	engine  *Engine
	updater *updater.Manager
}

// AttachUpdater attaches the release updater to the IPC service.
func AttachUpdater(api *Hydration, u *updater.Manager) {
	api.updater = u
}

type Engine struct {
	store          *db.Store
	now            func() time.Time
	mu             sync.Mutex // Serialize timer decisions with drinks, settings and DND.
	changed        chan struct{}
	onDeliver      func(context.Context, ReminderAlert, bool)
	onMemoDeliver  func(context.Context, db.Memo, string)
	onFocusDeliver func(context.Context, FocusAlert)
	onShortcut     func(string) error
	onSuspend      func(bool)
	pending        *delivery
	focus          focus.Timer
	focusTimer     *time.Timer
	focusCtx       context.Context
}

type delivery struct {
	until  time.Time
	cancel context.CancelFunc
}

// Connect runs at app readiness, before creating the first WebView. The CLI
// can generate bindings without opening the user's database.
func Connect(api *Hydration, store *db.Store, now func() time.Time) *Engine {
	e := &Engine{store: store, now: now, changed: make(chan struct{}, 1)}
	api.engine = e
	return e
}

// SetDeliverer sets the native sender for scheduled alerts.
func (e *Engine) SetDeliverer(fn func(context.Context, ReminderAlert, bool)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onDeliver = fn
}

// SetMemoDeliverer sets the native sender for scheduled memo reminders.
func (e *Engine) SetMemoDeliverer(fn func(context.Context, db.Memo, string)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onMemoDeliver = fn
}

// SetShortcutController connects OS global hotkey binding and recording pause.
func (e *Engine) SetShortcutController(bind func(string) error, suspend func(bool)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onShortcut = bind
	e.onSuspend = suspend
}

func (s *Hydration) GetDashboard(ctx context.Context) (Dashboard, error) {
	e := s.engine
	if err := e.advanceFocus(ctx); err != nil {
		return Dashboard{}, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	data, err := e.store.Snapshot(ctx, now)
	if err != nil {
		return Dashboard{}, err
	}
	data.Timing.FocusEndsAt = e.focus.ActiveFocusEndsAt(now)
	goalMet := data.Today.TotalML >= data.Settings.DailyGoalML
	inDND := data.Timing.PausedOn == now.Format(time.DateOnly) || data.Timing.DNDUntil.After(now)
	return Dashboard{
		Cup:         data.Cup,
		WindowPos:   data.WindowPos,
		Meetings:    append([]db.Meeting{}, data.Timing.Meetings...),
		Memos:       append([]db.Memo{}, data.Memos...),
		Focus:       e.focus.State(now, focusConfig(data.Settings)),
		FocusStats:  data.FocusStats,
		Heatmap:     data.Heatmap,
		Settings:    data.Settings,
		Today:       data.Today,
		Week:        data.Week,
		Records:     data.Records,
		Status:      reminder.Evaluate(now, data.Settings, data.Timing, goalMet),
		PausedToday: inDND,
	}, nil
}

func (e *Engine) Changed() <-chan struct{} { return e.changed }

func (e *Engine) signal() {
	select {
	case e.changed <- struct{}{}:
	default:
	}
}

func (e *Engine) record(write func(time.Time) (db.IntakeLog, error)) (db.IntakeLog, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	r, err := write(e.now())
	if err == nil {
		e.cancelPending()
		e.signal()
	}
	return r, err
}

func (s *Hydration) LogDrink(ctx context.Context, id, kind string, amountML int) (db.IntakeLog, error) {
	return s.engine.record(func(now time.Time) (db.IntakeLog, error) {
		return s.engine.store.LogDrink(ctx, id, kind, amountML, now)
	})
}

func (s *Hydration) SetCupLevel(ctx context.Context, ml int) error {
	return s.engine.update(func() error { return s.engine.store.SetCupLevel(ctx, ml) })
}

func (s *Hydration) SaveMeeting(ctx context.Context, meeting db.Meeting) error {
	e := s.engine
	return e.update(func() error { return e.store.SaveMeeting(ctx, meeting, e.now()) })
}

func (s *Hydration) DeleteMeeting(ctx context.Context, id string) error {
	e := s.engine
	return e.update(func() error { return e.store.DeleteMeeting(ctx, id, e.now()) })
}

func (s *Hydration) SaveMemo(ctx context.Context, memo db.Memo) (db.Memo, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	saved, err := e.store.SaveMemo(ctx, memo, e.now())
	if err == nil {
		e.signal()
	}
	return saved, err
}

func (s *Hydration) ToggleMemo(ctx context.Context, id string) error {
	return s.engine.update(func() error { return s.engine.store.ToggleMemo(ctx, id) })
}

func (s *Hydration) DeleteMemo(ctx context.Context, id string) error {
	return s.engine.update(func() error { return s.engine.store.DeleteMemo(ctx, id) })
}

func (s *Hydration) DeleteIntake(ctx context.Context, id string) error {
	return s.engine.update(func() error { return s.engine.store.Delete(ctx, id) })
}

func (s *Hydration) SaveSettings(ctx context.Context, prefs db.Settings) error {
	e := s.engine
	return e.update(func() error { return e.store.SaveSettings(ctx, prefs, e.now()) })
}

// SetLanguage commits the header selection independently of the settings form.
func (s *Hydration) SetLanguage(ctx context.Context, lang string) error {
	e := s.engine
	return e.update(func() error { return e.store.SetLanguage(ctx, lang) })
}

// SetGlobalShortcut binds the OS hotkey first, then persists it if registration succeeds.
func (s *Hydration) SetGlobalShortcut(ctx context.Context, shortcut string) error {
	if err := db.ValidateShortcut(shortcut); err != nil {
		return err
	}
	e := s.engine
	return e.update(func() error {
		if e.onShortcut != nil {
			if err := e.onShortcut(shortcut); err != nil {
				return err
			}
		}
		return e.store.SetGlobalShortcut(ctx, shortcut)
	})
}

// SuspendGlobalShortcut pauses or restores the active global hotkey while recording a new one.
func (s *Hydration) SuspendGlobalShortcut(_ context.Context, suspended bool) error {
	e := s.engine
	e.mu.Lock()
	fn := e.onSuspend
	e.mu.Unlock()
	if fn != nil {
		fn(suspended)
	}
	return nil
}

// SetRememberPosition toggles remembering the panel's last dragged position across sessions.
func (s *Hydration) SetRememberPosition(ctx context.Context, enabled bool) error {
	return s.engine.update(func() error { return s.engine.store.SetRememberPosition(ctx, enabled) })
}

// SaveWindowPosition persists the panel's last user-chosen screen coordinates.
func (s *Hydration) SaveWindowPosition(ctx context.Context, x, y int) error {
	return s.engine.update(func() error { return s.engine.store.SaveWindowPosition(ctx, x, y) })
}

// ResetWindowPosition clears the saved position so the panel re-anchors to the tray icon.
func (s *Hydration) ResetWindowPosition(ctx context.Context) error {
	return s.engine.update(func() error { return s.engine.store.ResetWindowPosition(ctx) })
}

func (s *Hydration) TogglePause(ctx context.Context) error {
	e := s.engine
	return e.update(func() error { return e.store.TogglePause(ctx, e.now()) })
}

// SetDoNotDisturb sets timed DND (>0 minutes), rest-of-today DND (-1), or resumes (0).
func (s *Hydration) SetDoNotDisturb(ctx context.Context, minutes int) error {
	if minutes < -1 || minutes > 1440 {
		return errors.New("do not disturb duration must be -1, 0, or 1 to 1440 minutes")
	}
	e := s.engine
	return e.update(func() error {
		now := e.now()
		if minutes == -1 {
			return e.store.PauseToday(ctx, now)
		}
		if minutes == 0 {
			return e.store.SetDND(ctx, time.Time{}, now)
		}
		return e.store.SetDND(ctx, now.Add(time.Duration(minutes)*time.Minute), now)
	})
}

// GetUpdateState returns the current release update status.
func (s *Hydration) GetUpdateState(context.Context) updater.State {
	if s.updater == nil {
		return updater.State{Phase: "idle"}
	}
	return s.updater.State()
}

// CheckForUpdates resolves the latest GitHub release tag and available tags.
func (s *Hydration) CheckForUpdates(ctx context.Context) (updater.State, error) {
	if s.updater == nil {
		return updater.State{Phase: "error", Error: "updater_unavailable"}, errors.New("updater_unavailable")
	}
	return s.updater.Check(ctx)
}

// InstallUpdate downloads, verifies, and stages the release package for tag
// (or the latest release when tag is empty).
func (s *Hydration) InstallUpdate(ctx context.Context, tag string) (updater.State, error) {
	if s.updater == nil {
		return updater.State{Phase: "error", Error: "updater_unavailable"}, errors.New("updater_unavailable")
	}
	return s.updater.InstallTag(ctx, tag)
}

// RestartToUpdate applies a staged update and relaunches Sip.
func (s *Hydration) RestartToUpdate(context.Context) error {
	if s.updater == nil {
		return errors.New("updater_unavailable")
	}
	return s.updater.Restart()
}

// OpenReleasePage opens the GitHub release page for tag (or the latest release).
func (s *Hydration) OpenReleasePage(_ context.Context, tag string) error {
	if s.updater == nil {
		return errors.New("updater_unavailable")
	}
	return s.updater.OpenReleasePage(tag)
}

func (e *Engine) update(write func() error) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := write(); err != nil {
		return err
	}
	e.cancelPending()
	e.signal()
	return nil
}

func (e *Engine) cancelPending() {
	if e.pending != nil {
		e.pending.cancel()
		e.pending = nil
	}
}

func (e *Engine) Tick(ctx context.Context) (*ReminderAlert, error) {
	if err := e.advanceFocus(ctx); err != nil {
		return nil, err
	}
	e.deliverDueMemos(ctx)
	alert, send, err := e.claim(ctx)
	if send != nil {
		send()
	}
	return alert, err
}

func (e *Engine) deliverDueMemos(ctx context.Context) {
	e.mu.Lock()
	now := e.now()
	deliver := e.onMemoDeliver
	due, lang, err := e.store.ClaimDueMemos(ctx, now)
	if err == nil && len(due) > 0 {
		e.signal()
	}
	e.mu.Unlock()
	if err != nil || deliver == nil {
		return
	}
	for _, m := range due {
		if ctx.Err() != nil {
			return
		}
		deliver(ctx, m, lang)
	}
}

func (e *Engine) claim(ctx context.Context) (*ReminderAlert, func(), error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	if p := e.pending; p != nil && !p.until.IsZero() && !now.Before(p.until) {
		e.cancelPending()
	}
	data, err := e.store.Snapshot(ctx, now)
	if err != nil {
		return nil, nil, err
	}
	data.Timing.FocusEndsAt = e.focus.ActiveFocusEndsAt(now)
	defer e.signal()
	status := reminder.Evaluate(now, data.Settings, data.Timing, data.Today.TotalML >= data.Settings.DailyGoalML)
	if e.pending != nil || !status.Due(now) {
		return nil, nil, nil
	}
	meetingID := ""
	if status.Mode == "pre_meeting" {
		meetingID = status.MeetingID
	}
	if err := e.store.MarkReminder(ctx, now, meetingID); err != nil {
		return nil, nil, err
	}
	alert := buildAlert(data)
	if status.Mode == "pre_meeting" {
		alert.PreMeeting = true
		alert.MeetingTitle = status.MeetingTitle
		alert.MeetingStart = status.MeetingStart
	}
	send := e.prepareDelivery(ctx, now, data.Timing.Meetings, alert, alert.Settings.PopupOnRemind && !alert.PreMeeting)
	return &alert, send, nil
}

func (e *Engine) prepareDelivery(ctx context.Context, now time.Time, meetings []db.Meeting, alert ReminderAlert, popup bool) func() {
	deliver := e.onDeliver
	if deliver == nil {
		return nil
	}
	p := &delivery{until: reminder.NextMeetingBoundary(now, meetings)}
	var deliveryCtx context.Context
	if p.until.IsZero() {
		deliveryCtx, p.cancel = context.WithCancel(ctx)
	} else {
		deliveryCtx, p.cancel = context.WithTimeout(ctx, p.until.Sub(now))
	}
	e.pending = p
	return func() {
		defer func() {
			e.mu.Lock()
			defer e.mu.Unlock()
			if e.pending == p {
				e.cancelPending()
			}
		}()
		if deliveryCtx.Err() == nil {
			deliver(deliveryCtx, alert, popup)
		}
	}
}
