package db

import (
	"testing"
	"time"
)

func TestSipAndCupLevelLifecycle(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 9, 9, 0, 0, 0, time.Local)
	s := openTest(t, ":memory:", now)

	// Cup starts full at default 350 ml.
	d, err := s.Snapshot(ctx, now)
	if err != nil || d.Cup.RemainingML != 350 {
		t.Fatalf("initial cup: %+v %v", d.Cup, err)
	}

	// Taking one sip (default 50 ml) counts toward daily total and lowers cup level.
	sip1, err := s.LogDrink(ctx, "s1", "sip", 0, now)
	if err != nil || sip1.AmountML != 50 || sip1.Kind != "sip" {
		t.Fatalf("sip1: %+v %v", sip1, err)
	}
	// Two sips (100 ml).
	sip2, err := s.LogDrink(ctx, "s2", "sip", 100, now.Add(time.Minute))
	if err != nil || sip2.AmountML != 100 {
		t.Fatalf("sip2: %+v %v", sip2, err)
	}
	d, err = s.Snapshot(ctx, now.Add(2*time.Minute))
	if err != nil || d.Today.TotalML != 150 || d.Cup.RemainingML != 200 {
		t.Fatalf("after sips: today=%+v cup=%+v %v", d.Today, d.Cup, err)
	}

	// Custom 200 ml empties the cup to 0 ml.
	if _, err := s.LogDrink(ctx, "c1", "custom", 200, now.Add(3*time.Minute)); err != nil {
		t.Fatal(err)
	}
	d, _ = s.Snapshot(ctx, now.Add(4*time.Minute))
	if d.Cup.RemainingML != 0 || d.Today.TotalML != 350 || d.Today.Cups != 1 {
		t.Fatalf("emptied cup: today=%+v cup=%+v", d.Today, d.Cup)
	}

	// Drinking another sip from an empty cup implicitly refills first (350 - 50 = 300 ml).
	if _, err := s.LogDrink(ctx, "s3", "sip", 0, now.Add(5*time.Minute)); err != nil {
		t.Fatal(err)
	}
	d, _ = s.Snapshot(ctx, now.Add(6*time.Minute))
	if d.Cup.RemainingML != 300 || d.Today.TotalML != 400 {
		t.Fatalf("auto-refill sip: today=%+v cup=%+v", d.Today, d.Cup)
	}

	// Undo restores cup water.
	if err := s.Delete(ctx, "s3"); err != nil {
		t.Fatal(err)
	}
	d, _ = s.Snapshot(ctx, now.Add(7*time.Minute))
	if d.Cup.RemainingML != 350 || d.Today.TotalML != 350 {
		t.Fatalf("after undo: today=%+v cup=%+v", d.Today, d.Cup)
	}

	// Manual SetCupLevel validates bounds.
	if err := s.SetCupLevel(ctx, 180); err != nil {
		t.Fatal(err)
	}
	if err := s.SetCupLevel(ctx, -1); err == nil {
		t.Fatal("negative level accepted")
	}
	if err := s.SetCupLevel(ctx, 500); err == nil {
		t.Fatal("level above capacity accepted")
	}
	d, _ = s.Snapshot(ctx, now.Add(8*time.Minute))
	if d.Cup.RemainingML != 180 {
		t.Fatalf("manual cup level: %+v", d.Cup)
	}
}
