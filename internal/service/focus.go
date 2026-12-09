package service

import (
	"context"
	"errors"
	"log"
	"math"
	"time"

	"github.com/google/uuid"

	"sip/internal/db"
	"sip/internal/focus"
)

// FocusAlert carries Pomodoro phase transition info for native notifications.
type FocusAlert struct {
	Language         string
	CompletedPhase   string // "focus", "short_break", "long_break"
	NextPhase        string // "short_break", "long_break", "idle"
	CompletedMinutes int
	NextMinutes      int
	CompletedCycle   int
	NextCycle        int
	CyclesBeforeLong int
	Label            string
	SuggestDrink     bool
	RemainingML      int
	GoalMet          bool
}

func focusConfig(s db.Settings) focus.Config {
	return focus.Config{
		FocusMinutes:      s.FocusMinutes,
		ShortBreakMinutes: s.ShortBreakMinutes,
		LongBreakMinutes:  s.LongBreakMinutes,
		CyclesBeforeLong:  s.FocusCycles,
	}
}

// SetFocusDeliverer sets the native notification sender for completed focus/break phases.
func (e *Engine) SetFocusDeliverer(fn func(context.Context, FocusAlert)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onFocusDeliver = fn
}

// SetLifecycleContext binds the app context used by exact-second focus timers.
func (e *Engine) SetLifecycleContext(ctx context.Context) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.focusCtx = ctx
}

// Stop cancels any active focus completion timer.
func (e *Engine) Stop() {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.focusTimer != nil {
		e.focusTimer.Stop()
		e.focusTimer = nil
	}
}

func (e *Engine) rearmFocusTimerLocked(now time.Time) {
	if e.focusTimer != nil {
		e.focusTimer.Stop()
		e.focusTimer = nil
	}
	endsAt := e.focus.EndsAt()
	if endsAt.IsZero() {
		return
	}
	delay := max(10*time.Millisecond, endsAt.Sub(now))
	ctx := e.focusCtx
	if ctx == nil {
		ctx = context.Background()
	}
	e.focusTimer = time.AfterFunc(delay, func() {
		if ctx.Err() != nil {
			return
		}
		if err := e.advanceFocus(ctx); err != nil && ctx.Err() == nil {
			log.Printf("advance focus timer: %v", err)
		}
	})
}

func (e *Engine) advanceFocus(ctx context.Context) error {
	e.mu.Lock()
	now := e.now()
	if endsAt := e.focus.EndsAt(); endsAt.IsZero() || now.Before(endsAt) {
		e.mu.Unlock()
		return nil
	}
	data, err := e.store.Snapshot(ctx, now)
	if err != nil {
		e.mu.Unlock()
		return err
	}
	comp, ok := e.focus.Advance(now, focusConfig(data.Settings))
	if !ok {
		e.rearmFocusTimerLocked(now)
		e.mu.Unlock()
		return nil
	}

	if comp.CompletedPhase == focus.PhaseFocus {
		sess := db.FocusSession{
			ID:         uuid.NewString(),
			Kind:       comp.CompletedPhase,
			Label:      comp.Label,
			PlannedSec: comp.PlannedSec,
			ActualSec:  comp.ActualSec,
			Completed:  true,
			StartedAt:  comp.StartedAt,
			EndedAt:    comp.EndedAt,
		}
		if _, err := e.store.RecordFocusSession(ctx, sess); err != nil {
			log.Printf("record focus session: %v", err)
		}
		// Reset the hydration interval baseline when the break notification already nudges the user to drink.
		if data.Settings.FocusDrinkOnBreak {
			if err := e.store.MarkReminder(ctx, now, ""); err != nil {
				log.Printf("mark break hydration baseline: %v", err)
			}
		}
	}

	remainingML := max(0, data.Settings.DailyGoalML-data.Today.TotalML)
	alert := FocusAlert{
		Language:         data.Settings.Language,
		CompletedPhase:   comp.CompletedPhase,
		NextPhase:        comp.NextPhase,
		CompletedMinutes: max(1, int(math.Round(float64(comp.ActualSec)/60.0))),
		NextMinutes:      comp.NextDurationMin,
		CompletedCycle:   comp.CompletedCycle,
		NextCycle:        comp.NextCycle,
		CyclesBeforeLong: comp.CyclesBeforeLong,
		Label:            comp.Label,
		SuggestDrink:     comp.CompletedPhase == focus.PhaseFocus && data.Settings.FocusDrinkOnBreak,
		RemainingML:      remainingML,
		GoalMet:          remainingML == 0,
	}
	deliver := e.onFocusDeliver
	e.rearmFocusTimerLocked(now)
	e.signal()
	e.mu.Unlock()

	if deliver != nil && ctx.Err() == nil {
		deliver(ctx, alert)
	}
	return nil
}

func (s *Hydration) StartFocus(ctx context.Context, minutes int, label string) (focus.State, error) {
	if minutes < 0 || minutes > 120 {
		return focus.State{}, errors.New("focus duration must be between 1 and 120 minutes")
	}
	e := s.engine
	if err := e.advanceFocus(ctx); err != nil {
		return focus.State{}, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	if minutes > 0 && minutes != prefs.FocusMinutes {
		if err := e.store.SetFocusMinutes(ctx, minutes); err != nil {
			return focus.State{}, err
		}
		prefs.FocusMinutes = minutes
	}
	st := e.focus.StartFocus(now, focusConfig(prefs), minutes, label)
	if prefs.FocusQuietHydration {
		e.cancelPending()
	}
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) StartBreak(ctx context.Context, kind string) (focus.State, error) {
	if kind != "" && kind != focus.PhaseShortBreak && kind != focus.PhaseLongBreak {
		return focus.State{}, errors.New("invalid break kind")
	}
	e := s.engine
	if err := e.advanceFocus(ctx); err != nil {
		return focus.State{}, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.StartBreak(now, focusConfig(prefs), kind)
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) PauseFocus(ctx context.Context) (focus.State, error) {
	e := s.engine
	if err := e.advanceFocus(ctx); err != nil {
		return focus.State{}, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.Pause(now, focusConfig(prefs))
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) ResumeFocus(ctx context.Context) (focus.State, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.Resume(now, focusConfig(prefs))
	if st.Phase == focus.PhaseFocus && prefs.FocusQuietHydration {
		e.cancelPending()
	}
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) ResetFocus(ctx context.Context) (focus.State, error) {
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.Reset(now, focusConfig(prefs))
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) SkipFocusPhase(ctx context.Context) (focus.State, error) {
	e := s.engine
	if err := e.advanceFocus(ctx); err != nil {
		return focus.State{}, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.Skip(now, focusConfig(prefs))
	e.rearmFocusTimerLocked(now)
	e.signal()
	return st, nil
}

func (s *Hydration) SetFocusMinutes(ctx context.Context, minutes int) (focus.State, error) {
	if minutes < 1 || minutes > 120 {
		return focus.State{}, errors.New("focus duration must be between 1 and 120 minutes")
	}
	e := s.engine
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	if err := e.store.SetFocusMinutes(ctx, minutes); err != nil {
		return focus.State{}, err
	}
	prefs, _, err := e.store.Schedule(ctx, now)
	if err != nil {
		return focus.State{}, err
	}
	st := e.focus.State(now, focusConfig(prefs))
	e.signal()
	return st, nil
}

func (s *Hydration) DeleteFocusSession(ctx context.Context, id string) error {
	return s.engine.update(func() error { return s.engine.store.DeleteFocusSession(ctx, id) })
}
