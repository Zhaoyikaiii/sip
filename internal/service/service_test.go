package service

import (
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
	tick := func(want bool) {
		t.Helper()
		prefs, err := engine.Tick(ctx)
		if err != nil || (prefs != nil) != want {
			t.Fatalf("tick at %s: %v %v", now, prefs, err)
		}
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
	tick(true)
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
	prefs, err := engine.Tick(ctx)
	if err != nil || prefs == nil || prefs.Language != "zh-CN" {
		t.Fatalf("reminder: %+v, %v", prefs, err)
	}
}
