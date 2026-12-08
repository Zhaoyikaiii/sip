package service

import (
	"context"
	"testing"
	"time"

	"sip/internal/db"
)

func TestSchedulerWakeDrinkUndoPauseAndResume(t *testing.T) {
	now := time.Date(2026, 12, 8, 9, 30, 0, 0, time.Local)
	store, err := db.Open(":memory:", now)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	var api Hydration
	engine := Connect(&api, store, func() time.Time { return now })
	ctx := t.Context()
	tick := func(want bool) *ReminderAlert {
		t.Helper()
		alert, err := engine.Tick(ctx)
		if err != nil || (alert != nil) != want {
			t.Fatalf("tick at %s: %+v %v", now, alert, err)
		}
		return alert
	}
	now = now.Add(39 * time.Minute)
	if _, err := api.LogIntake(ctx, "drink", false); err != nil {
		t.Fatal(err)
	}
	now = now.Add(38 * time.Minute)
	tick(false)
	if err := api.DeleteIntake(ctx, "drink"); err != nil {
		t.Fatal(err)
	}
	alert := tick(true)
	if alert.RemainingML != 2000 || alert.RemainingCups != 6 || alert.GoalMet {
		t.Fatalf("unexpected alert payload: %+v", alert)
	}
	tick(false)
	now = now.Add(3*time.Hour + 30*time.Minute) // wake in the afternoon
	tick(true)
	tick(false)
	if err := api.TogglePause(ctx); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour)
	tick(false)
	if err := api.TogglePause(ctx); err != nil {
		t.Fatal(err)
	}
	tick(false)
	d, err := api.GetDashboard(ctx)
	if err != nil || d.Status.Minutes != 40 || d.PausedToday {
		t.Fatalf("resume: %+v %v", d, err)
	}
	now = now.Add(40 * time.Minute)
	tick(true)
	prefs := db.Defaults()
	prefs.ReminderEnabled = false
	if err := api.SaveSettings(ctx, prefs); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour)
	tick(false)
	prefs.ReminderEnabled = true
	if err := api.SaveSettings(ctx, prefs); err != nil {
		t.Fatal(err)
	}
	tick(false)
}

func TestDoNotDisturbRemainingWaterAndTestAlert(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 8, 9, 30, 0, 0, time.Local)
	store, err := db.Open(":memory:", now)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	var api Hydration
	engine := Connect(&api, store, func() time.Time { return now })

	// Log 3 cups (1050 ml) -> 950 ml remaining (3 cups of 350 ml).
	for _, id := range []string{"c1", "c2", "c3"} {
		if _, err := api.LogIntake(ctx, id, false); err != nil {
			t.Fatal(err)
		}
	}

	var delivered ReminderAlert
	var deliveredPopup bool
	engine.SetDeliverer(func(_ context.Context, alert ReminderAlert, allowPopup bool) {
		delivered = alert
		deliveredPopup = allowPopup
	})
	if err := api.SendTestReminder(ctx); err != nil {
		t.Fatal(err)
	}
	if delivered.RemainingML != 950 || delivered.RemainingCups != 3 || delivered.TotalML != 1050 || deliveredPopup {
		t.Fatalf("test alert payload: %+v popup=%v", delivered, deliveredPopup)
	}

	// Enable timed DND for 60 minutes.
	if err := api.SetDoNotDisturb(ctx, 60); err != nil {
		t.Fatal(err)
	}
	now = now.Add(45 * time.Minute)
	if alert, err := engine.Tick(ctx); err != nil || alert != nil {
		t.Fatalf("expected silence during DND: %+v %v", alert, err)
	}
	d, err := api.GetDashboard(ctx)
	if err != nil || d.Status.Mode != "dnd" || d.Status.DNDMinutes != 15 || !d.PausedToday {
		t.Fatalf("DND dashboard: %+v %v", d, err)
	}

	// Resume early -> resets interval to 40 min.
	if err := api.SetDoNotDisturb(ctx, 0); err != nil {
		t.Fatal(err)
	}
	d, err = api.GetDashboard(ctx)
	if err != nil || d.Status.Mode != "active" || d.Status.Minutes != 40 || d.PausedToday {
		t.Fatalf("after DND resume: %+v %v", d, err)
	}

	// Reach daily goal (add 3 more cups -> 2100 ml) -> quiet_when_goal_met silences alerts.
	for _, id := range []string{"c4", "c5", "c6"} {
		if _, err := api.LogIntake(ctx, id, false); err != nil {
			t.Fatal(err)
		}
	}
	now = now.Add(45 * time.Minute)
	if alert, err := engine.Tick(ctx); err != nil || alert != nil {
		t.Fatalf("expected quiet after goal met: %+v %v", alert, err)
	}
	d, err = api.GetDashboard(ctx)
	if err != nil || d.Status.Mode != "goal_met" {
		t.Fatalf("expected goal_met status: %+v %v", d, err)
	}
}

func TestLanguageChangeRefreshesTrayAndNextReminder(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 8, 9, 30, 0, 0, time.Local)
	store, err := db.Open(":memory:", now)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	var api Hydration
	engine := Connect(&api, store, func() time.Time { return now })
	if err := api.SetLanguage(ctx, "zh-CN"); err != nil {
		t.Fatal(err)
	}
	select {
	case <-engine.Changed():
	default:
		t.Fatal("tray refresh was not signaled")
	}
	d, err := api.GetDashboard(ctx)
	if err != nil || d.Settings.Language != "zh-CN" {
		t.Fatalf("dashboard: %+v, %v", d, err)
	}
	now = now.Add(40 * time.Minute)
	alert, err := engine.Tick(ctx)
	if err != nil || alert == nil || alert.Settings.Language != "zh-CN" {
		t.Fatalf("reminder: %+v, %v", alert, err)
	}
}
