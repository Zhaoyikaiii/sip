// Package focus implements a deterministic Pomodoro state machine.
package focus

import (
	"math"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	PhaseIdle       = "idle"
	PhaseFocus      = "focus"
	PhaseShortBreak = "short_break"
	PhaseLongBreak  = "long_break"

	StatusIdle    = "idle"
	StatusRunning = "running"
	StatusPaused  = "paused"
)

type Config struct {
	FocusMinutes      int
	ShortBreakMinutes int
	LongBreakMinutes  int
	CyclesBeforeLong  int
}

func normalizeConfig(c Config) Config {
	if c.FocusMinutes < 1 {
		c.FocusMinutes = 25
	}
	if c.ShortBreakMinutes < 1 {
		c.ShortBreakMinutes = 5
	}
	if c.LongBreakMinutes < 1 {
		c.LongBreakMinutes = 15
	}
	if c.CyclesBeforeLong < 1 {
		c.CyclesBeforeLong = 4
	}
	return c
}

// State is the wire-serialized snapshot of the active Pomodoro timer.
type State struct {
	Phase            string `json:"phase"`            // "idle", "focus", "short_break", "long_break"
	Status           string `json:"status"`           // "idle", "running", "paused"
	DurationSec      int    `json:"durationSec"`      // Planned duration of current phase
	RemainingSec     int    `json:"remainingSec"`     // Authoritative remaining seconds at SyncedAt
	StartedAt        int64  `json:"startedAt"`        // Unix ms when phase began; 0 if idle
	EndsAt           int64  `json:"endsAt"`           // Unix ms deadline when running; 0 otherwise
	SyncedAt         int64  `json:"syncedAt"`         // Unix ms when snapshot was computed
	Cycle            int    `json:"cycle"`            // 1..CyclesBeforeLong
	CyclesBeforeLong int    `json:"cyclesBeforeLong"` // Number of focus cycles before a long break
	Label            string `json:"label,omitempty"`
}

// Completion describes a naturally completed focus or break phase.
type Completion struct {
	CompletedPhase   string
	NextPhase        string
	NextDurationMin  int
	CompletedCycle   int
	NextCycle        int
	CyclesBeforeLong int
	PlannedSec       int
	ActualSec        int
	StartedAt        int64
	EndedAt          int64
	Label            string
}

type Timer struct {
	phase        string
	status       string
	durationSec  int
	remainingSec int
	startedAt    time.Time
	endsAt       time.Time
	cycle        int
	label        string
}

func (t *Timer) ensureInit(cfg Config) {
	if t.phase == "" {
		t.phase = PhaseIdle
		t.status = StatusIdle
	}
	if t.cycle < 1 {
		t.cycle = 1
	}
	if t.cycle > cfg.CyclesBeforeLong {
		t.cycle = 1
	}
}

func trimLabel(s string) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) > 80 {
		s = string([]rune(s)[:80])
	}
	return s
}

func (t *Timer) State(now time.Time, rawCfg Config) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)

	dur := t.durationSec
	rem := t.remainingSec
	var startedAt, endsAt int64

	if t.phase == PhaseIdle || t.status == StatusIdle {
		dur = cfg.FocusMinutes * 60
		rem = dur
	} else {
		startedAt = t.startedAt.UnixMilli()
		if t.status == StatusRunning {
			endsAt = t.endsAt.UnixMilli()
			diff := t.endsAt.Sub(now)
			if diff <= 0 {
				rem = 0
			} else {
				rem = int(math.Ceil(diff.Seconds()))
			}
		}
	}

	return State{
		Phase:            t.phase,
		Status:           t.status,
		DurationSec:      dur,
		RemainingSec:     rem,
		StartedAt:        startedAt,
		EndsAt:           endsAt,
		SyncedAt:         now.UnixMilli(),
		Cycle:            t.cycle,
		CyclesBeforeLong: cfg.CyclesBeforeLong,
		Label:            t.label,
	}
}

// EndsAt returns the active deadline if the timer is currently running.
func (t *Timer) EndsAt() time.Time {
	if t.status == StatusRunning {
		return t.endsAt
	}
	return time.Time{}
}

// ActiveFocusEndsAt returns the deadline Unix ms if a focus phase is actively running.
func (t *Timer) ActiveFocusEndsAt(now time.Time) int64 {
	if t.phase == PhaseFocus && t.status == StatusRunning && t.endsAt.After(now) {
		return t.endsAt.UnixMilli()
	}
	return 0
}

// StartFocus starts a new focus session, or resumes a paused focus session when minutes == 0.
func (t *Timer) StartFocus(now time.Time, rawCfg Config, minutes int, label string) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)

	if t.phase == PhaseFocus && t.status == StatusPaused && minutes <= 0 {
		if trimmed := trimLabel(label); trimmed != "" {
			t.label = trimmed
		}
		return t.Resume(now, cfg)
	}

	// Jumping straight into focus from a completed-focus break advances the cycle cleanly.
	if t.phase == PhaseShortBreak {
		t.cycle++
		if t.cycle > cfg.CyclesBeforeLong {
			t.cycle = 1
		}
	} else if t.phase == PhaseLongBreak {
		t.cycle = 1
	}

	mins := cfg.FocusMinutes
	if minutes > 0 {
		mins = minutes
	}
	dur := mins * 60
	t.phase = PhaseFocus
	t.status = StatusRunning
	t.durationSec = dur
	t.remainingSec = dur
	t.startedAt = now
	t.endsAt = now.Add(time.Duration(dur) * time.Second)
	t.label = trimLabel(label)
	return t.State(now, cfg)
}

// StartBreak starts a short or long break immediately.
func (t *Timer) StartBreak(now time.Time, rawCfg Config, kind string) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)

	phase := PhaseShortBreak
	mins := cfg.ShortBreakMinutes
	if kind == PhaseLongBreak {
		phase = PhaseLongBreak
		mins = cfg.LongBreakMinutes
	}
	dur := mins * 60
	t.phase = phase
	t.status = StatusRunning
	t.durationSec = dur
	t.remainingSec = dur
	t.startedAt = now
	t.endsAt = now.Add(time.Duration(dur) * time.Second)
	t.label = ""
	return t.State(now, cfg)
}

func (t *Timer) Pause(now time.Time, rawCfg Config) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)
	if t.status != StatusRunning {
		return t.State(now, cfg)
	}
	rem := max(1, int(math.Ceil(t.endsAt.Sub(now).Seconds())))
	t.status = StatusPaused
	t.remainingSec = rem
	t.endsAt = time.Time{}
	return t.State(now, cfg)
}

func (t *Timer) Resume(now time.Time, rawCfg Config) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)
	if t.status != StatusPaused {
		return t.State(now, cfg)
	}
	rem := max(1, t.remainingSec)
	t.status = StatusRunning
	t.remainingSec = rem
	t.endsAt = now.Add(time.Duration(rem) * time.Second)
	return t.State(now, cfg)
}

func (t *Timer) Reset(now time.Time, rawCfg Config) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)
	t.phase = PhaseIdle
	t.status = StatusIdle
	t.durationSec = cfg.FocusMinutes * 60
	t.remainingSec = t.durationSec
	t.startedAt = time.Time{}
	t.endsAt = time.Time{}
	t.label = ""
	return t.State(now, cfg)
}

// Skip advances from focus -> break (without recording completion) or break -> idle.
func (t *Timer) Skip(now time.Time, rawCfg Config) State {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)

	switch t.phase {
	case PhaseFocus:
		return t.StartBreak(now, cfg, PhaseShortBreak)
	case PhaseShortBreak:
		t.cycle++
		if t.cycle > cfg.CyclesBeforeLong {
			t.cycle = 1
		}
		return t.Reset(now, cfg)
	case PhaseLongBreak:
		t.cycle = 1
		return t.Reset(now, cfg)
	default:
		return t.State(now, cfg)
	}
}

// Advance checks whether the running phase has reached its deadline and
// transitions to the next phase if so.
func (t *Timer) Advance(now time.Time, rawCfg Config) (*Completion, bool) {
	cfg := normalizeConfig(rawCfg)
	t.ensureInit(cfg)
	if t.status != StatusRunning || now.Before(t.endsAt) {
		return nil, false
	}

	completedPhase := t.phase
	completedCycle := t.cycle
	plannedSec := t.durationSec
	startedAt := t.startedAt.UnixMilli()
	endedAt := t.endsAt.UnixMilli()
	label := t.label

	if completedPhase == PhaseFocus {
		nextPhase := PhaseShortBreak
		nextMin := cfg.ShortBreakMinutes
		if t.cycle >= cfg.CyclesBeforeLong {
			nextPhase = PhaseLongBreak
			nextMin = cfg.LongBreakMinutes
		}
		dur := nextMin * 60
		t.phase = nextPhase
		t.status = StatusRunning
		t.durationSec = dur
		t.remainingSec = dur
		t.startedAt = now
		t.endsAt = now.Add(time.Duration(dur) * time.Second)
		t.label = ""

		return &Completion{
			CompletedPhase:   completedPhase,
			NextPhase:        nextPhase,
			NextDurationMin:  nextMin,
			CompletedCycle:   completedCycle,
			NextCycle:        t.cycle,
			CyclesBeforeLong: cfg.CyclesBeforeLong,
			PlannedSec:       plannedSec,
			ActualSec:        plannedSec,
			StartedAt:        startedAt,
			EndedAt:          endedAt,
			Label:            label,
		}, true
	}

	if completedPhase == PhaseShortBreak {
		t.cycle++
		if t.cycle > cfg.CyclesBeforeLong {
			t.cycle = 1
		}
	} else {
		t.cycle = 1
	}
	nextCycle := t.cycle
	t.Reset(now, cfg)

	return &Completion{
		CompletedPhase:   completedPhase,
		NextPhase:        PhaseIdle,
		NextDurationMin:  cfg.FocusMinutes,
		CompletedCycle:   completedCycle,
		NextCycle:        nextCycle,
		CyclesBeforeLong: cfg.CyclesBeforeLong,
		PlannedSec:       plannedSec,
		ActualSec:        plannedSec,
		StartedAt:        startedAt,
		EndedAt:          endedAt,
		Label:            label,
	}, true
}
