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
			s := Evaluate(now, prefs, db.Timing{}, false)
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
	if got := Evaluate(now, v, state, false); got.NextAt != wall("2026-12-08 14:10:00").UnixMilli() {
		t.Fatalf("lunch lookahead: %+v", got)
	}
	v.LunchEnabled = false
	if got := Evaluate(now, v, state, false); got.Minutes != 40 {
		t.Fatalf("drink reset: %+v", got)
	}
	state.PausedOn = "2026-12-08"
	if got := Evaluate(now, v, state, false); got.Mode != "paused" {
		t.Fatal(got)
	}
	if got := Evaluate(now.AddDate(0, 0, 1), v, state, false); got.Mode != "active" {
		t.Fatal(got)
	}
	v.ReminderEnabled = false
	if got := Evaluate(now, v, state, false); got.Mode != "disabled" {
		t.Fatal(got)
	}
}

func TestTimedDNDAndQuietWhenGoalMet(t *testing.T) {
	v := db.Defaults()
	start := wall("2026-12-08 10:00:00")
	state := db.Timing{DNDUntil: start.Add(45 * time.Minute)}

	// While timed DND is active, reminders stay quiet and report remaining DND minutes.
	if got := Evaluate(start.Add(15*time.Minute), v, state, false); got.Mode != "dnd" || got.DNDMinutes != 30 || got.Due(start.Add(15*time.Minute)) {
		t.Fatalf("during DND: %+v", got)
	}
	// Once DND expires, countdown starts a fresh interval from DND expiry instead of firing immediately.
	afterDND := start.Add(45 * time.Minute)
	if got := Evaluate(afterDND, v, state, false); got.Mode != "active" || got.Minutes != 40 || got.Due(afterDND) {
		t.Fatalf("after DND expiry: %+v", got)
	}

	// QuietWhenGoalMet silences alerts once today's goal is reached.
	if got := Evaluate(wall("2026-12-08 10:15:00"), v, db.Timing{}, true); got.Mode != "goal_met" || got.Due(wall("2026-12-08 10:15:00")) {
		t.Fatalf("goal met quiet: %+v", got)
	}
	v.QuietWhenGoalMet = false
	if got := Evaluate(wall("2026-12-08 10:15:00"), v, db.Timing{}, true); got.Mode != "active" || !got.Due(wall("2026-12-08 10:15:00")) {
		t.Fatalf("goal met still active when disabled: %+v", got)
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
		got := Evaluate(wall(tc.time), v, db.Timing{}, false)
		if got.Mode != tc.mode || got.Minutes != tc.minutes {
			t.Errorf("%s: %+v", tc.time, got)
		}
	}
}

func TestMeetingPreReminderAndQuietWindow(t *testing.T) {
	prefs := db.Defaults()
	prefs.WorkStart = "08:00"
	prefs.IntervalMinutes = 40
	prefs.PreMeetingMinutes = 15
	start := wall("2026-12-08 10:00:00")
	end := wall("2026-12-08 11:00:00")
	m := db.Meeting{ID: "standup", Title: "Standup", Start: start.UnixMilli(), End: end.UnixMilli()}
	state := db.Timing{Meetings: []db.Meeting{m}, LastActivity: wall("2026-12-08 09:00:00")}

	// 15 min before meeting: one gentle pre-meeting reminder is due.
	preAt := start.Add(-15 * time.Minute)
	s := Evaluate(preAt, prefs, state, false)
	if s.Mode != "pre_meeting" || !s.Due(preAt) || s.MeetingTitle != "Standup" {
		t.Fatalf("pre_meeting due: %+v", s)
	}

	// After pre-meeting reminder is marked sent, stays quiet until meeting ends.
	state.Meetings[0].Reminded = true
	s = Evaluate(preAt.Add(5*time.Minute), prefs, state, false)
	if s.Mode != "pre_meeting" || s.Due(preAt.Add(5*time.Minute)) {
		t.Fatalf("pre_meeting after reminded: %+v", s)
	}

	// During meeting: silent meeting mode.
	during := start.Add(20 * time.Minute)
	s = Evaluate(during, prefs, state, false)
	if s.Mode != "meeting" || s.Due(during) || s.MeetingEnd != end.UnixMilli() {
		t.Fatalf("during meeting: %+v", s)
	}

	// After meeting ends: resumes at next ordinary slot without immediate burst.
	after := end
	s = Evaluate(after, prefs, state, false)
	if s.Mode != "active" || s.Due(after) {
		t.Fatalf("after meeting: %+v", s)
	}
}

func TestClockRollbackAndShortShifts(t *testing.T) {
	v := db.Defaults()
	now := wall("2026-12-08 09:31:00")
	s := Evaluate(now, v, db.Timing{LastActivity: now.Add(24 * time.Hour)}, false)
	if s.Minutes != 39 {
		t.Fatal(s)
	}
	v.WorkEnd = "09:50"
	if s = Evaluate(now, v, db.Timing{}, false); s.Mode != "active" || s.NextAt != 0 || s.Due(now) {
		t.Fatal(s)
	}
}
