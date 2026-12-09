package focus

import (
	"testing"
	"time"
)

func TestPomodoroFullCycleAndPauseResume(t *testing.T) {
	cfg := Config{
		FocusMinutes:      25,
		ShortBreakMinutes: 5,
		LongBreakMinutes:  15,
		CyclesBeforeLong:  2,
	}
	now := time.Date(2026, 12, 9, 10, 0, 0, 0, time.Local)
	var timer Timer

	// Idle defaults to focus duration.
	st := timer.State(now, cfg)
	if st.Phase != PhaseIdle || st.Status != StatusIdle || st.RemainingSec != 1500 || st.Cycle != 1 {
		t.Fatalf("unexpected idle state: %+v", st)
	}

	// Start focus cycle 1.
	st = timer.StartFocus(now, cfg, 0, "Deep work")
	if st.Phase != PhaseFocus || st.Status != StatusRunning || st.Label != "Deep work" || st.RemainingSec != 1500 {
		t.Fatalf("unexpected running state: %+v", st)
	}
	if timer.ActiveFocusEndsAt(now) != now.Add(25*time.Minute).UnixMilli() {
		t.Fatalf("expected active focus deadline")
	}

	// Pause after 10 minutes.
	now = now.Add(10 * time.Minute)
	st = timer.Pause(now, cfg)
	if st.Status != StatusPaused || st.RemainingSec != 900 || st.EndsAt != 0 {
		t.Fatalf("unexpected paused state: %+v", st)
	}
	if timer.ActiveFocusEndsAt(now) != 0 {
		t.Fatalf("paused focus should not report active deadline")
	}

	// Resume 5 minutes later.
	now = now.Add(5 * time.Minute)
	st = timer.Resume(now, cfg)
	if st.Status != StatusRunning || st.RemainingSec != 900 {
		t.Fatalf("unexpected resumed state: %+v", st)
	}

	// Advance at completion of focus cycle 1 -> starts short break.
	now = now.Add(15 * time.Minute)
	comp, ok := timer.Advance(now, cfg)
	if !ok || comp.CompletedPhase != PhaseFocus || comp.NextPhase != PhaseShortBreak || comp.CompletedCycle != 1 {
		t.Fatalf("expected focus 1 completion -> short break, got ok=%v %+v", ok, comp)
	}
	st = timer.State(now, cfg)
	if st.Phase != PhaseShortBreak || st.Status != StatusRunning || st.RemainingSec != 300 {
		t.Fatalf("expected running short break: %+v", st)
	}

	// Advance at completion of short break -> idle ready for cycle 2.
	now = now.Add(5 * time.Minute)
	comp, ok = timer.Advance(now, cfg)
	if !ok || comp.CompletedPhase != PhaseShortBreak || comp.NextPhase != PhaseIdle || comp.NextCycle != 2 {
		t.Fatalf("expected short break completion -> cycle 2, got ok=%v %+v", ok, comp)
	}
	st = timer.State(now, cfg)
	if st.Phase != PhaseIdle || st.Cycle != 2 {
		t.Fatalf("expected idle cycle 2: %+v", st)
	}

	// Complete cycle 2 -> enters long break.
	timer.StartFocus(now, cfg, 0, "")
	now = now.Add(25 * time.Minute)
	comp, ok = timer.Advance(now, cfg)
	if !ok || comp.NextPhase != PhaseLongBreak || comp.NextDurationMin != 15 {
		t.Fatalf("expected long break after final cycle, got ok=%v %+v", ok, comp)
	}

	// Skip long break -> resets back to cycle 1 idle.
	st = timer.Skip(now, cfg)
	if st.Phase != PhaseIdle || st.Status != StatusIdle || st.Cycle != 1 {
		t.Fatalf("expected skip long break -> idle cycle 1: %+v", st)
	}
}
