package service

import (
	"context"
	"sync"
	"testing"
	"time"

	"sip/internal/db"
	"sip/internal/focus"
)

func TestFocusSilencesHydrationRecordsStatsAndNotifies(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 9, 10, 0, 0, 0, time.Local)
	var clockMu sync.Mutex
	getNow := func() time.Time {
		clockMu.Lock()
		defer clockMu.Unlock()
		return now
	}
	setNow := func(next time.Time) {
		clockMu.Lock()
		defer clockMu.Unlock()
		now = next
	}

	store, err := db.Open(":memory:", getNow())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	var api Hydration
	engine := Connect(&api, store, getNow)
	engine.SetLifecycleContext(ctx)
	t.Cleanup(engine.Stop)

	prefs := db.Defaults()
	prefs.IntervalMinutes = 10
	prefs.FocusMinutes = 25
	prefs.ShortBreakMinutes = 5
	prefs.FocusQuietHydration = true
	prefs.FocusDrinkOnBreak = true
	if err := api.SaveSettings(ctx, prefs); err != nil {
		t.Fatal(err)
	}

	var drinkAlerts []ReminderAlert
	engine.SetDeliverer(func(_ context.Context, alert ReminderAlert, _ bool) {
		drinkAlerts = append(drinkAlerts, alert)
	})
	var focusAlerts []FocusAlert
	engine.SetFocusDeliverer(func(_ context.Context, alert FocusAlert) {
		focusAlerts = append(focusAlerts, alert)
	})

	// Start a 25-minute focus session.
	st, err := api.StartFocus(ctx, 25, "Write tests")
	if err != nil {
		t.Fatal(err)
	}
	if st.Phase != focus.PhaseFocus || st.Status != focus.StatusRunning {
		t.Fatalf("unexpected focus state: %+v", st)
	}

	// 15 minutes in (past the 10m water interval): hydration must stay silenced!
	setNow(getNow().Add(15 * time.Minute))
	d, err := api.GetDashboard(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if d.Status.Mode != "focus" {
		t.Fatalf("expected status mode=focus during focus, got %+v", d.Status)
	}
	if alert, err := engine.Tick(ctx); err != nil || alert != nil || len(drinkAlerts) != 0 {
		t.Fatalf("hydration reminder must stay silent during focus: alert=%+v len=%d err=%v", alert, len(drinkAlerts), err)
	}

	// Advance to 25 minutes: focus completes -> SQLite session saved, break starts, focus alert delivered with drink nudge.
	setNow(getNow().Add(10 * time.Minute))
	if _, err := engine.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(focusAlerts) != 1 {
		t.Fatalf("expected 1 focus completion alert, got %+v", focusAlerts)
	}
	if focusAlerts[0].CompletedPhase != focus.PhaseFocus || !focusAlerts[0].SuggestDrink || focusAlerts[0].RemainingML != 2000 {
		t.Fatalf("unexpected focus completion alert: %+v", focusAlerts[0])
	}
	if len(drinkAlerts) != 0 {
		t.Fatalf("expected no duplicate hydration popup right after break drink nudge: %+v", drinkAlerts)
	}

	d, err = api.GetDashboard(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if d.Focus.Phase != focus.PhaseShortBreak || d.Focus.Status != focus.StatusRunning {
		t.Fatalf("expected auto-started short break: %+v", d.Focus)
	}
	if d.FocusStats.TodayCount != 1 || d.FocusStats.TodayMinutes != 25 || len(d.FocusStats.TodaySessions) != 1 {
		t.Fatalf("expected persisted focus stats: %+v", d.FocusStats)
	}
	if d.FocusStats.TodaySessions[0].Label != "Write tests" {
		t.Fatalf("expected persisted label, got %+v", d.FocusStats.TodaySessions[0])
	}

	// Log water on the same day and verify combined 16-week heatmap includes both metrics.
	if _, err := api.LogDrink(ctx, "heat-1", "cup", 0); err != nil {
		t.Fatal(err)
	}
	d, err = api.GetDashboard(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Heatmap) < 15*7+1 || len(d.Heatmap) > 16*7 {
		t.Fatalf("unexpected 16-week Monday-aligned heatmap length: %d", len(d.Heatmap))
	}
	todayCell := d.Heatmap[len(d.Heatmap)-1]
	if todayCell.Date != d.Today.Date || todayCell.WaterML != 350 || todayCell.FocusCount != 1 || todayCell.FocusMinutes != 25 {
		t.Fatalf("expected combined today heatmap cell, got %+v", todayCell)
	}

	// Complete the 5-minute break -> returns to idle cycle 2 & fires break-over notification.
	setNow(getNow().Add(5 * time.Minute))
	if _, err := engine.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(focusAlerts) != 2 || focusAlerts[1].CompletedPhase != focus.PhaseShortBreak || focusAlerts[1].NextCycle != 2 {
		t.Fatalf("expected break-over alert for cycle 2, got %+v", focusAlerts)
	}

	// Delete persisted session and verify stats update.
	sessID := d.FocusStats.TodaySessions[0].ID
	if err := api.DeleteFocusSession(ctx, sessID); err != nil {
		t.Fatal(err)
	}
	d, err = api.GetDashboard(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if d.FocusStats.TodayCount != 0 || d.FocusStats.TodayMinutes != 0 {
		t.Fatalf("expected empty stats after delete: %+v", d.FocusStats)
	}

	// Persist quick preset duration.
	if _, err := api.SetFocusMinutes(ctx, 45); err != nil {
		t.Fatal(err)
	}
	d, err = api.GetDashboard(ctx)
	if err != nil || d.Settings.FocusMinutes != 45 || d.Focus.DurationSec != 2700 {
		t.Fatalf("expected updated 45m focus preset: settings=%+v focus=%+v err=%v", d.Settings, d.Focus, err)
	}
}
