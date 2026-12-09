package db

import (
	"database/sql"
	"path/filepath"
	"testing"
	"time"
)

func TestMeasuredCupSipsUndoRefillAndMidnight(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 9, 23, 50, 0, 0, time.FixedZone("UTC+8", 8*3600))
	path := filepath.Join(t.TempDir(), "cup.db")
	store := openTest(t, path, now)
	check := func(volume, sips, ml int, cups float64, uncertain bool) Snapshot {
		t.Helper()
		d, err := store.Snapshot(ctx, now)
		if err != nil {
			t.Fatal(err)
		}
		if d.Cup.RemainingML != volume || d.Cup.Unconfirmed != uncertain || d.Today.Sips != sips || d.Today.TotalML != ml || d.Today.Cups != cups {
			t.Fatalf("cup %+v today %+v", d.Cup, d.Today)
		}
		t.Logf("%s: cup %d mL, unconfirmed=%t, measured %d mL, %d sips, %.1f cups", d.Today.Date, d.Cup.RemainingML, d.Cup.Unconfirmed, d.Today.TotalML, d.Today.Sips, d.Today.Cups)
		return d
	}
	prefs := Defaults()
	prefs.CupSizeML = 500
	if err := store.SaveSettings(ctx, prefs, now); err != nil {
		t.Fatal(err)
	}
	check(-1, 0, 0, 0, false)
	if err := store.SetCupLevel(ctx, 500); err != nil {
		t.Fatal(err)
	}
	check(500, 0, 0, 0, false)
	for range 2 {
		if _, err := store.LogAmount(ctx, "measured", 100, now); err != nil {
			t.Fatal(err)
		}
	}
	d := check(400, 0, 100, 0.2, false)
	if pct := d.Cup.RemainingML * 100 / d.Settings.CupSizeML; pct != 80 || d.Today.Percent != 5 {
		t.Fatalf("cup %d%%, goal %d%%", pct, d.Today.Percent)
	} else {
		t.Logf("cup level = %d%%, daily goal = %d%%", pct, d.Today.Percent)
	}
	for _, r := range []struct {
		id string
		n  int
	}{{"one", 1}, {"two", 2}, {"one", 1}} {
		entry, err := store.LogSips(ctx, r.id, r.n, now)
		if err != nil || entry.AmountML != 0 || entry.Half || entry.Sips != r.n {
			t.Fatalf("sip: %+v, %v", entry, err)
		}
	}
	check(400, 3, 100, 0.2, true)
	if err := store.Delete(ctx, "two"); err != nil {
		t.Fatal(err)
	}
	check(400, 1, 100, 0.2, true)
	if err := store.Close(); err != nil {
		t.Fatal(err)
	}
	now = now.Add(20 * time.Minute)
	store = openTest(t, path, now)
	d = check(400, 0, 0, 0, true)
	if d.Week[5].Sips != 1 || d.Week[5].TotalML != 100 {
		t.Fatalf("yesterday: %+v", d.Week[5])
	}
	if err := store.Delete(ctx, "one"); err != nil {
		t.Fatal(err)
	}
	check(400, 0, 0, 0, false)
	if _, err := store.LogAmount(ctx, "today", 50, now); err != nil {
		t.Fatal(err)
	}
	check(350, 0, 50, 0.1, false)
	if err := store.SetCupLevel(ctx, 500); err != nil {
		t.Fatal(err)
	}
	check(500, 0, 50, 0.1, false)
	if err := store.SetCupLevel(ctx, 240); err != nil {
		t.Fatal(err)
	}
	check(240, 0, 50, 0.1, false)
	for _, id := range []string{"measured", "today", "today"} {
		if err := store.Delete(ctx, id); err != nil {
			t.Fatal(err)
		}
	}
	check(240, 0, 0, 0, false)
}

func TestOutOfOrderCupCorrectionAndValidation(t *testing.T) {
	s := openTest(t, ":memory:", testNow)
	ctx := t.Context()
	if err := s.SetCupLevel(ctx, 100); err != nil {
		t.Fatal(err)
	}
	for _, x := range []struct {
		id string
		ml int
	}{{"old", 80}, {"new", 60}} {
		if _, err := s.LogAmount(ctx, x.id, x.ml, testNow); err != nil {
			t.Fatal(err)
		}
	}
	d, err := s.Snapshot(ctx, testNow)
	if err != nil || d.Cup.RemainingML != 0 {
		t.Fatal(d.Cup, err)
	}
	if err = s.Delete(ctx, "old"); err != nil {
		t.Fatal(err)
	}
	d, err = s.Snapshot(ctx, testNow)
	if err != nil || d.Cup.RemainingML != 40 || d.Today.TotalML != 60 {
		t.Fatal(d.Cup, d.Today, err)
	}
	for _, n := range []int{0, 3, -1} {
		if _, err := s.LogSips(ctx, "invalid", n, testNow); err == nil {
			t.Fatalf("accepted %d sips", n)
		}
	}
	for _, n := range []int{0, -1, 5001} {
		if _, err := s.LogAmount(ctx, "invalid", n, testNow); err == nil {
			t.Fatalf("accepted %d ml", n)
		}
	}
	for _, n := range []int{-1, 351} {
		if err := s.SetCupLevel(ctx, n); err == nil {
			t.Fatalf("accepted level %d", n)
		}
	}
	d, err = s.Snapshot(ctx, testNow)
	if err != nil || len(d.Records) != 1 || d.Cup.RemainingML != 40 {
		t.Fatalf("invalid write changed cup: %+v, %v", d, err)
	}
}

func TestUpgradePreservesOriginalHalfCupAndGoal(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "v1.db")
	s := openTest(t, path, testNow)
	prefs := Defaults()
	prefs.DailyGoalML = 1600
	prefs.Language = "zh-CN"
	if err := s.SaveSettings(ctx, prefs, testNow); err != nil {
		t.Fatal(err)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	// Recreate the pre-feature SQLite tables by removing the newly added columns.
	// The next Open must run the same automatic migration used by the desktop app.
	old, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	defer old.Close()
	original := map[string][]string{"intake_logs": {"sips", "custom_cups", "cup_revision"}, "settings": {"remaining_ml", "cup_revision", "last_alert_ms", "meetings", "meeting_resume_ms"}}
	for table, columns := range original {
		for _, col := range columns {
			if _, err := old.Exec("ALTER TABLE " + table + " DROP COLUMN " + col); err != nil {
				t.Fatal(err)
			}
		}
	}
	if _, err := old.Exec("INSERT INTO intake_logs(id,at_ms,cup_name,amount_ml,half) VALUES(?,?,?,?,?)", "old-half", testNow.UnixMilli(), "Tumbler", 175, true); err != nil {
		t.Fatal(err)
	}
	if err := old.Close(); err != nil {
		t.Fatal(err)
	}
	s = openTest(t, path, testNow)
	if _, err := s.LogSips(ctx, "new-sip", 1, testNow.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	d, err := s.Snapshot(ctx, testNow.Add(time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if d.Today.TotalML != 175 || d.Today.Sips != 1 || d.Today.Cups != 0.5 || d.Cup.RemainingML != -1 || d.Settings != prefs || len(d.Records) != 2 || d.Records[1].Sips != 0 || !d.Records[1].Half {
		t.Fatalf("migration: %+v", d)
	}
	t.Logf("old half cup %d mL + %d new sip = %d measured mL", d.Records[1].AmountML, d.Today.Sips, d.Today.TotalML)
}
