package service

import (
	"context"
	"testing"
	"time"

	"sip/internal/db"
)

func TestMemoSaveDeliverOnceToggleAndDelete(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 9, 18, 0, 0, 0, time.Local)
	store, err := db.Open(":memory:", now)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	var api Hydration
	engine := Connect(&api, store, func() time.Time { return now })

	// Turn off water reminders to verify memo reminders still fire independently.
	prefs := db.Defaults()
	prefs.ReminderEnabled = false
	if err := api.SaveSettings(ctx, prefs); err != nil {
		t.Fatal(err)
	}

	var delivered []db.Memo
	engine.SetMemoDeliverer(func(_ context.Context, m db.Memo, _ string) {
		delivered = append(delivered, m)
	})

	dueAt := now.Add(15 * time.Minute)
	if _, err := api.SaveMemo(ctx, db.Memo{ID: "t1", Text: "拿快递", RemindAt: dueAt.UnixMilli()}); err != nil {
		t.Fatal(err)
	}
	if _, err := api.SaveMemo(ctx, db.Memo{ID: "t2", Text: "发周报", RemindAt: 0}); err != nil {
		t.Fatal(err)
	}

	// Before due time: nothing fires.
	now = dueAt.Add(-time.Minute)
	if _, err := engine.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(delivered) != 0 {
		t.Fatalf("unexpected early delivery: %+v", delivered)
	}

	// At due time: fires exactly once.
	now = dueAt
	if _, err := engine.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(delivered) != 1 || delivered[0].ID != "t1" || delivered[0].Text != "拿快递" {
		t.Fatalf("expected t1 delivery: %+v", delivered)
	}

	// Subsequent tick must not re-fire.
	now = dueAt.Add(time.Minute)
	if _, err := engine.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(delivered) != 1 {
		t.Fatalf("duplicate memo delivery: %+v", delivered)
	}

	// Toggle done & delete.
	if err := api.ToggleMemo(ctx, "t1"); err != nil {
		t.Fatal(err)
	}
	d, err := api.GetDashboard(ctx)
	if err != nil || len(d.Memos) != 2 || d.Memos[0].ID != "t2" || !d.Memos[1].Done {
		t.Fatalf("expected active t2 first, done t1 second: %+v %v", d.Memos, err)
	}
	if err := api.DeleteMemo(ctx, "t2"); err != nil {
		t.Fatal(err)
	}
	d, _ = api.GetDashboard(ctx)
	if len(d.Memos) != 1 || d.Memos[0].ID != "t1" {
		t.Fatalf("after delete: %+v", d.Memos)
	}
}
