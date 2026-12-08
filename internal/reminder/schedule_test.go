package reminder

import (
	"testing"
	"time"

	"sip/internal/db"
)

func wall(text string) time.Time {
	t, err := time.Parse("2006-01-02 15:04:05", text)
	if err != nil {
		panic(err)
	}
	return t
}

func TestWorkLunchAndIntervalBoundaries(t *testing.T) {
	prefs := db.Defaults()
	for _, tc := range []struct {
		when, mode string
		minutes    int
		due        bool
	}{
		{"2026-12-08 09:29:59", "off", 0, false},
		{"2026-12-08 09:30:00", "active", 40, false},
		{"2026-12-08 10:09:59", "active", 1, false},
		{"2026-12-08 10:10:00", "active", 0, true},
		{"2026-12-08 12:00:00", "lunch", 0, false},
		{"2026-12-08 13:29:59", "lunch", 0, false},
		{"2026-12-08 13:30:00", "active", 40, false},
		{"2026-12-08 18:30:00", "off", 0, false},
		{"2026-12-12 10:10:00", "off", 0, false},
	} {
		t.Run(tc.when, func(t *testing.T) {
			now := wall(tc.when)
			s := Evaluate(now, prefs, db.Timing{})
			if s.Mode != tc.mode || s.Minutes != tc.minutes || s.Due(now) != tc.due {
				t.Fatalf("got %+v", s)
			}
		})
	}
}

func TestResetSilentWindowsAndPauseExpiry(t *testing.T) {
	v := db.Defaults()
	now := wall("2026-12-08 11:55:00")
	state := db.Timing{LastActivity: now}
	if got := Evaluate(now, v, state); got.NextAt != wall("2026-12-08 14:10:00").UnixMilli() {
		t.Fatalf("lunch lookahead: %+v", got)
	}
	v.LunchEnabled = false
	if got := Evaluate(now, v, state); got.Minutes != 40 {
		t.Fatalf("drink reset: %+v", got)
	}
	state.PausedOn = "2026-12-08"
	if got := Evaluate(now, v, state); got.Mode != "paused" {
		t.Fatal(got)
	}
	if got := Evaluate(now.AddDate(0, 0, 1), v, state); got.Mode != "active" {
		t.Fatal(got)
	}
	v.ReminderEnabled = false
	if got := Evaluate(now, v, state); got.Mode != "disabled" {
		t.Fatal(got)
	}
}

func TestOvernightShiftAndBreak(t *testing.T) {
	v := db.Defaults()
	v.WorkdaysMask = 1 << 4 // Friday only
	v.WorkStart, v.WorkEnd = "22:00", "06:00"
	v.LunchStart, v.LunchEnd = "23:50", "00:30"
	for _, tc := range []struct {
		time, mode string
		minutes    int
	}{
		{"2026-12-11 22:00:00", "active", 40},
		{"2026-12-12 00:29:00", "lunch", 0},
		{"2026-12-12 00:30:00", "active", 40},
		{"2026-12-12 06:00:00", "off", 0},
		{"2026-12-12 23:00:00", "off", 0},
	} {
		got := Evaluate(wall(tc.time), v, db.Timing{})
		if got.Mode != tc.mode || got.Minutes != tc.minutes {
			t.Errorf("%s: %+v", tc.time, got)
		}
	}
}

func TestClockRollbackAndShortShifts(t *testing.T) {
	v := db.Defaults()
	now := wall("2026-12-08 09:31:00")
	s := Evaluate(now, v, db.Timing{LastActivity: now.Add(24 * time.Hour)})
	if s.Minutes != 39 {
		t.Fatal(s)
	}
	v.WorkEnd = "09:50"
	if s = Evaluate(now, v, db.Timing{}); s.Mode != "active" || s.NextAt != 0 || s.Due(now) {
		t.Fatal(s)
	}
}
