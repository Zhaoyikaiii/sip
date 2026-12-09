package service

import (
	"context"
	"testing"
	"time"

	"sip/internal/db"
)

func TestMeetingLifecyclePreReminderSilenceAndEarlyEnd(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 9, 9, 30, 0, 0, time.Local)
	store, err := db.Open(":memory:", now)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	var api Hydration
	engine := Connect(&api, store, func() time.Time { return now })

	var delivered []ReminderAlert
	var popups []bool
	engine.SetDeliverer(func(_ context.Context, alert ReminderAlert, allowPopup bool) {
		delivered = append(delivered, alert)
		popups = append(popups, allowPopup)
	})

	prefs := db.Defaults()
	prefs.PopupOnRemind = true
	prefs.PreMeetingMinutes = 15
	if err := api.SaveSettings(ctx, prefs); err != nil {
		t.Fatal(err)
	}

	mStart := time.Date(2026, 12, 9, 10, 0, 0, 0, time.Local)
	mEnd := time.Date(2026, 12, 9, 11, 0, 0, 0, time.Local)
	if err := api.SaveMeeting(ctx, db.Meeting{ID: "m1", Title: "Design Sync", Start: mStart.UnixMilli(), End: mEnd.UnixMilli()}); err != nil {
		t.Fatal(err)
	}

	// 15 minutes before meeting: sends one silent pre-meeting nudge without popup.
	now = mStart.Add(-15 * time.Minute)
	alert, err := engine.Tick(ctx)
	if err != nil || alert == nil || !alert.PreMeeting || alert.MeetingTitle != "Design Sync" {
		t.Fatalf("pre-meeting tick: %+v %v", alert, err)
	}
	if len(delivered) != 1 || popups[0] {
		t.Fatalf("expected 1 non-popup delivery, got %d popups=%v", len(delivered), popups)
	}

	// Second tick before meeting stays quiet.
	now = mStart.Add(-5 * time.Minute)
	if a, err := engine.Tick(ctx); err != nil || a != nil {
		t.Fatalf("expected silence after pre-meeting nudge: %+v %v", a, err)
	}

	// During meeting: totally quiet.
	now = mStart.Add(20 * time.Minute)
	if a, err := engine.Tick(ctx); err != nil || a != nil {
		t.Fatalf("expected silence during meeting: %+v %v", a, err)
	}

	// Ending meeting early resumes cleanly without dumping a backlog alert.
	if err := api.DeleteMeeting(ctx, "m1"); err != nil {
		t.Fatal(err)
	}
	if a, err := engine.Tick(ctx); err != nil || a != nil {
		t.Fatalf("unexpected immediate alert after early end: %+v %v", a, err)
	}
	d, err := api.GetDashboard(ctx)
	if err != nil || d.Status.Mode != "active" || d.Status.Minutes != 40 {
		t.Fatalf("status after ending meeting: %+v %v", d.Status, err)
	}
}
