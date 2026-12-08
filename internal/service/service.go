package service

import (
	"context"
	"sync"
	"time"

	"sip/internal/db"
	"sip/internal/reminder"
)

type Dashboard struct {
	Settings    db.Settings       `json:"settings"`
	Today       db.TodayStats     `json:"today"`
	Week        []db.DailySummary `json:"week"`
	Records     []db.IntakeLog    `json:"records"`
	Status      reminder.Status   `json:"status"`
	PausedToday bool              `json:"pausedToday"`
}

// Hydration is the entire IPC surface. The same instance serves the tray.
type Hydration struct {
	engine *Engine
}

type Engine struct {
	store   *db.Store
	now     func() time.Time
	mu      sync.Mutex // Serialize timer decisions with drinks, settings and pause.
	changed chan struct{}
}

// Connect runs at app readiness, before creating the first WebView. The CLI
// can generate bindings without opening the user's database.
func Connect(api *Hydration, store *db.Store, now func() time.Time) *Engine {
	e := &Engine{store: store, now: now, changed: make(chan struct{}, 1)}
	api.engine = e
	return e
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
	return Dashboard{
		Settings: data.Settings, Today: data.Today, Week: data.Week, Records: data.Records,
		Status:      reminder.Evaluate(now, data.Settings, data.Timing),
		PausedToday: data.Timing.PausedOn == now.Format(time.DateOnly),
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

func (e *Engine) update(write func() error) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := write(); err != nil {
		return err
	}
	e.signal()
	return nil
}

// Tick claims a due notification before returning it to the platform. Persisting
// this baseline also prevents a duplicate immediately after an app restart.
func (e *Engine) Tick(ctx context.Context) (*db.Settings, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	// A drink that wins the lock must be visible to this tick's time range.
	now := e.now()
	prefs, state, err := e.store.Schedule(ctx, now)
	if err != nil {
		return nil, err
	}
	defer e.signal()
	if !reminder.Evaluate(now, prefs, state).Due(now) {
		return nil, nil
	}
	if err := e.store.MarkReminder(ctx, now); err != nil {
		return nil, err
	}
	return &prefs, nil
}
