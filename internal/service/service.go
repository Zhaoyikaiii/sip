package service

import (
	"context"
	"errors"
	"sync"
	"time"

	"sip/internal/db"
	"sip/internal/reminder"
)

type Dashboard struct {
	Cup         db.CupLevel       `json:"cup"`
	Meetings    []db.Meeting      `json:"meetings"`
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
	SmallOnly     bool // The one ordinary reminder retained before a meeting.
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
	engine *Engine
}

type Engine struct {
	store     *db.Store
	now       func() time.Time
	mu        sync.Mutex // Serialize timer decisions with drinks, settings and DND.
	changed   chan struct{}
	onDeliver func(context.Context, ReminderAlert, bool)
	pending   *delivery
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

// SetDeliverer sets the native sender for both scheduled and manual test alerts.
func (e *Engine) SetDeliverer(fn func(context.Context, ReminderAlert, bool)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onDeliver = fn
}

func (s *Hydration) GetDashboard(ctx context.Context) (Dashboard, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	data, err := e.store.Snapshot(ctx, now)
	if err != nil {
		return Dashboard{}, err
	}
	goalMet := data.Today.TotalML >= data.Settings.DailyGoalML
	inDND := data.Timing.PausedOn == now.Format(time.DateOnly) || data.Timing.DNDUntil.After(now)
	return Dashboard{
		Cup:         data.Cup,
		Meetings:    append([]db.Meeting{}, data.Timing.Meetings...),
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

func (s *Hydration) LogIntake(ctx context.Context, id string, half bool) (db.IntakeLog, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	r, err := e.store.Log(ctx, id, half, e.now())
	if err == nil {
		e.signal()
	}
	return r, err
}

func (s *Hydration) SetCupLevel(ctx context.Context, ml int) error {
	e := s.engine
	return e.update(func() error { return e.store.SetCupLevel(ctx, ml) })
}
func (s *Hydration) LogAmount(ctx context.Context, id string, ml int) (db.IntakeLog, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	r, err := e.store.LogAmount(ctx, id, ml, e.now())
	if err == nil {
		e.signal()
	}
	return r, err
}
func (s *Hydration) LogSips(ctx context.Context, id string, count int) (db.IntakeLog, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	record, err := e.store.LogSips(ctx, id, count, e.now())
	if err == nil {
		e.signal()
	}
	return record, err
}
func (s *Hydration) SaveMeeting(ctx context.Context, meeting db.Meeting) error {
	e := s.engine
	return e.update(func() error { return e.store.ChangeMeeting(ctx, meeting, false, e.now()) })
}
func (s *Hydration) CancelMeeting(ctx context.Context, id string) error {
	e := s.engine
	return e.update(func() error { return e.store.ChangeMeeting(ctx, db.Meeting{ID: id}, true, e.now()) })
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

// SendTestReminder dispatches an immediate native alert with today's live remaining water.
func (s *Hydration) SendTestReminder(ctx context.Context) error {
	e := s.engine
	e.mu.Lock()
	now := e.now()
	data, err := e.store.Snapshot(ctx, now)
	deliver := e.onDeliver
	e.mu.Unlock()
	if err != nil {
		return err
	}
	for _, m := range data.Timing.Meetings {
		if at := now.UnixMilli(); at >= m.LeadStart() && at < m.End {
			return errors.New("meeting_quiet")
		}
	}
	if deliver != nil {
		deliver(ctx, buildAlert(data), false)
	}
	return nil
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

// Called with mu held. A changed preference must also reach a sender still
// waiting for system notification permission.
func (e *Engine) cancelPending() {
	if e.pending != nil {
		e.pending.cancel()
		e.pending = nil
	}
}

// Tick claims the slot before sending. Keep the platform call outside the lock
// so permission prompts cannot block manual logging or a meeting edit.
func (e *Engine) Tick(ctx context.Context) (*ReminderAlert, error) {
	alert, send, err := e.claim(ctx)
	if send != nil {
		send()
	}
	return alert, err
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
	defer e.signal()
	status := reminder.Evaluate(now, data.Settings, data.Timing, data.Today.TotalML >= data.Settings.DailyGoalML)
	if e.pending != nil || !status.Due(now) {
		return nil, nil, nil
	}
	if err := e.store.MarkReminder(ctx, now); err != nil {
		return nil, nil, err
	}
	alert := buildAlert(data)
	alert.SmallOnly = status.Mode == "pre_meeting"
	deliver := e.onDeliver
	if deliver == nil {
		return &alert, nil, nil
	}
	p := &delivery{until: reminder.NextMeetingBoundary(now, data.Timing.Meetings)}
	var deliveryCtx context.Context
	if p.until.IsZero() {
		deliveryCtx, p.cancel = context.WithCancel(ctx)
	} else {
		deliveryCtx, p.cancel = context.WithTimeout(ctx, p.until.Sub(now))
	}
	e.pending = p
	return &alert, func() {
		defer func() {
			e.mu.Lock()
			defer e.mu.Unlock()
			if e.pending == p {
				e.cancelPending()
			}
		}()
		if deliveryCtx.Err() == nil {
			deliver(deliveryCtx, alert, alert.Settings.PopupOnRemind && !alert.SmallOnly)
		}
	}, nil
}
