package db

import (
	"fmt"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

var testNow = time.Date(2026, time.December, 8, 10, 0, 0, 0, time.UTC)

func openTest(t *testing.T, path string, now time.Time) *Store {
	t.Helper()
	store, err := Open(path, now)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func mustLog(t *testing.T, store *Store, id, kind string, amount int, at time.Time) IntakeLog {
	t.Helper()
	row, err := store.LogDrink(t.Context(), id, kind, amount, at)
	if err != nil {
		t.Fatal(err)
	}
	return row
}

func TestIntakeRetryUndoAndPersistence(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "私人的杯子 #1", "sip.db")
	s := openTest(t, path, testNow)
	first := mustLog(t, s, "whole", "cup", 0, testNow.Add(time.Minute))
	prefs := Defaults()
	prefs.CupName, prefs.CupSizeML = "  运动壶  ", 351
	if err := s.SaveSettings(ctx, prefs, testNow); err != nil {
		t.Fatal(err)
	}
	if got := mustLog(t, s, "whole", "cup", 0, testNow.Add(2*time.Minute)); got != first || got.CupName != "Tumbler" {
		t.Fatalf("retry changed cup: %+v", got)
	}
	half := mustLog(t, s, "half", "half", 0, testNow.Add(3*time.Minute))
	if half.AmountML != 176 || half.CupName != "运动壶" || half.Kind != "half" {
		t.Fatalf("half: %+v", half)
	}
	d, err := s.Snapshot(ctx, testNow.Add(4*time.Minute))
	if err != nil || d.Today.TotalML != 526 || d.Today.Cups != 1.5 || len(d.Records) != 2 || d.Records[0] != half || d.Timing.LastActivity.UnixMilli() != half.At {
		t.Fatalf("snapshot: %+v, %v", d, err)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s = openTest(t, path, testNow.Add(time.Hour))
	if err := s.Delete(ctx, "half"); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(ctx, "half"); err != nil {
		t.Fatal(err)
	}
	d, err = s.Snapshot(ctx, testNow.Add(time.Hour))
	if err != nil || d.Today.TotalML != 350 || len(d.Week) != 7 || d.Week[6].TotalML != 350 || d.Timing.LastActivity.UnixMilli() != first.At {
		t.Fatalf("undo after reopen: %+v, %v", d, err)
	}
}

func TestLocalWeekGoalHistoryAndDST(t *testing.T) {
	loc, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Fatal(err)
	}
	midnight := time.Date(2026, 3, 9, 0, 0, 0, 0, loc)
	s := openTest(t, "file:dst?mode=memory&cache=shared", midnight.AddDate(0, 0, -8))
	ctx := t.Context()
	mustLog(t, s, "outside", "cup", 0, midnight.AddDate(0, 0, -6).Add(-time.Millisecond))
	mustLog(t, s, "oldest", "cup", 0, midnight.AddDate(0, 0, -6))
	mustLog(t, s, "before", "half", 0, midnight.Add(-time.Millisecond))
	mustLog(t, s, "at", "cup", 0, midnight)
	v := Defaults()
	v.DailyGoalML = 1500
	if err := s.SaveSettings(ctx, v, midnight); err != nil {
		t.Fatal(err)
	}
	v.DailyGoalML = 2500
	if err := s.SaveSettings(ctx, v, midnight.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	d, err := s.Snapshot(ctx, midnight.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if d.Week[0].TotalML != 350 || d.Week[5].TotalML != 175 || d.Week[5].GoalML != 2000 || d.Week[6].GoalML != 2500 || d.Today.Percent != 14 || len(d.Records) != 1 {
		t.Fatalf("DST or goal history: %+v", d)
	}
}

func TestConcurrentRetriesAndInvalidEdits(t *testing.T) {
	s := openTest(t, ":memory:", testNow)
	ctx := t.Context()
	var wg sync.WaitGroup
	for i := range 24 {
		wg.Go(func() {
			if _, err := s.LogDrink(ctx, fmt.Sprint(i%8), "cup", 0, testNow); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	v := Defaults()
	v.WorkStart = "9:3"
	if err := s.SaveSettings(ctx, v, testNow); err == nil {
		t.Fatal("invalid time accepted")
	}
	d, err := s.Snapshot(ctx, testNow)
	if err != nil || d.Today.Cups != 8 || d.Settings != Defaults() {
		t.Fatalf("snapshot: %+v %v", d, err)
	}
}

func TestLanguagePersistsIndependently(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "sip.db")
	s := openTest(t, path, testNow)
	want := Defaults()
	if want.Language != "en" || want.CupName != "Tumbler" || want.SipSizeML != 50 || want.PreMeetingMinutes != 15 {
		t.Fatalf("first-run defaults: %+v", want)
	}
	want.CupName, want.DailyGoalML = "Travel mug", 1600
	if err := s.SaveSettings(ctx, want, testNow); err != nil {
		t.Fatal(err)
	}
	if err := s.SetLanguage(ctx, "zh-CN"); err != nil {
		t.Fatal(err)
	}
	if err := s.SetLanguage(ctx, "fr"); err == nil {
		t.Fatal("unsupported language accepted")
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	want.Language = "zh-CN"
	s = openTest(t, path, testNow.Add(time.Hour))
	got, timing, err := s.Schedule(ctx, testNow.Add(time.Hour))
	if err != nil || got != want || !timing.LastActivity.Equal(testNow) {
		t.Fatalf("reopened settings: %+v, timing: %+v, error: %v", got, timing, err)
	}
}
