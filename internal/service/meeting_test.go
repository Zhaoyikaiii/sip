package service

import (
	"context"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"sip/internal/db"
)

func meetingTime(hour, minute int) time.Time {
	return time.Date(2026, 12, 9, hour, minute, 0, 0, time.FixedZone("UTC+8", 8*60*60))
}

type sentReminder struct {
	clock        string
	small, popup bool
}

type meetingFixture struct {
	t      *testing.T
	path   string
	now    time.Time
	store  *db.Store
	api    Hydration
	engine *Engine
	sent   []sentReminder
}

func newMeetingFixture(t *testing.T) *meetingFixture {
	t.Helper()
	f := &meetingFixture{t: t, path: filepath.Join(t.TempDir(), "sip.db"), now: meetingTime(8, 55)}
	f.open()
	t.Cleanup(func() { _ = f.store.Close() })
	prefs := db.Defaults()
	prefs.WorkStart, prefs.LunchEnabled, prefs.IntervalMinutes, prefs.PopupOnRemind = "08:00", false, 20, true
	if err := f.api.SaveSettings(t.Context(), prefs); err != nil {
		t.Fatal(err)
	}
	return f
}
func (f *meetingFixture) open() {
	f.t.Helper()
	store, err := db.Open(f.path, f.now)
	if err != nil {
		f.t.Fatal(err)
	}
	f.store = store
	f.engine = Connect(&f.api, store, func() time.Time { return f.now })
	f.engine.SetDeliverer(func(_ context.Context, a ReminderAlert, popup bool) {
		f.sent = append(f.sent, sentReminder{f.now.Format("15:04"), a.SmallOnly, popup})
	})
}
func (f *meetingFixture) tick() {
	f.t.Helper()
	if _, err := f.engine.Tick(f.t.Context()); err != nil {
		f.t.Fatal(err)
	}
}
func (f *meetingFixture) expect(want ...sentReminder) {
	f.t.Helper()
	if !slices.Equal(f.sent, want) {
		f.t.Fatalf("actual deliveries %+v, want %+v", f.sent, want)
	}
	f.t.Logf("actual deliveries (time, small, popup): %+v", f.sent)
}
func booking(lead int, keep bool) db.Meeting {
	return db.Meeting{ID: "design-review", Start: meetingTime(10, 0).UnixMilli(), End: meetingTime(11, 0).UnixMilli(), Lead: lead, KeepOne: keep}
}

func TestMeetingNotificationAndPopupBoundaries(t *testing.T) {
	for _, tc := range []struct {
		name string
		lead int
		keep bool
		want []sentReminder
	}{
		{"no meeting", -1, false, []sentReminder{{"09:15", false, true}, {"09:35", false, true}, {"09:55", false, true}, {"10:15", false, true}, {"10:35", false, true}, {"10:55", false, true}, {"11:15", false, true}}},
		{"zero minutes", 0, true, []sentReminder{{"09:15", false, true}, {"09:35", false, true}, {"09:55", false, true}, {"11:15", false, true}}},
		{"thirty minutes silent", 30, false, []sentReminder{{"09:15", false, true}, {"11:15", false, true}}},
		{"thirty minutes keep one", 30, true, []sentReminder{{"09:15", false, true}, {"09:35", true, false}, {"11:15", false, true}}},
		{"sixty minutes silent", 60, false, []sentReminder{{"11:15", false, true}}},
		{"sixty minutes keep one", 60, true, []sentReminder{{"09:15", true, false}, {"11:15", false, true}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newMeetingFixture(t)
			if tc.lead >= 0 {
				if err := f.api.SaveMeeting(t.Context(), booking(tc.lead, tc.keep)); err != nil {
					t.Fatal(err)
				}
			}
			for ; !f.now.After(meetingTime(11, 16)); f.now = f.now.Add(15 * time.Second) {
				if f.now.Equal(meetingTime(9, 20)) {
					if err := f.store.Close(); err != nil {
						t.Fatal(err)
					}
					f.open()
				}
				f.tick()
			}
			f.expect(tc.want...)
		})
	}
}

func TestOverlappingMeetingsManualSipsAndNextSlot(t *testing.T) {
	f := newMeetingFixture(t)
	ctx := t.Context()
	overlap := db.Meeting{ID: "follow-up", Start: meetingTime(11, 0).UnixMilli(), End: meetingTime(11, 35).UnixMilli(), Lead: 60, KeepOne: true}
	// Reverse insertion order. The ongoing meeting wins even before the next one has used its allowance.
	for _, m := range []db.Meeting{overlap, booking(60, true)} {
		if err := f.api.SaveMeeting(ctx, m); err != nil {
			t.Fatal(err)
		}
	}
	for ; !f.now.After(meetingTime(11, 48)); f.now = f.now.Add(time.Minute) {
		if f.now.Equal(meetingTime(10, 27)) {
			if _, err := f.api.LogSips(ctx, "meeting-drink", 2); err != nil {
				t.Fatal(err)
			}
			d, err := f.api.GetDashboard(ctx)
			if err != nil || d.Today.Sips != 2 || d.Today.TotalML != 0 || d.Status.Mode != "meeting" {
				t.Fatalf("manual entry: %+v, %v", d, err)
			}
			if err := f.api.SendTestReminder(ctx); err == nil {
				t.Fatal("test notification bypassed meeting preference")
			}
		}
		f.tick()
	}
	f.expect(sentReminder{"09:15", true, false}, sentReminder{"11:47", false, true})
}

func TestEditCancelWakeAndNoDuplicate(t *testing.T) {
	f := newMeetingFixture(t)
	ctx := t.Context()
	m := booking(60, true)
	if err := f.api.SaveMeeting(ctx, m); err != nil {
		t.Fatal(err)
	}
	f.now = meetingTime(9, 15)
	f.tick()
	f.tick()
	f.now = meetingTime(9, 35)
	m.Lead = 30
	if err := f.api.SaveMeeting(ctx, m); err != nil {
		t.Fatal(err)
	}
	f.tick()
	f.now = meetingTime(10, 4)
	if err := f.api.CancelMeeting(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	if err := f.api.CancelMeeting(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	f.tick()
	d, err := f.api.GetDashboard(ctx)
	if err != nil || len(d.Meetings) != 0 || d.Status.NextAt != meetingTime(10, 15).UnixMilli() {
		t.Fatalf("cancel: %+v, %v", d, err)
	}
	f.now = meetingTime(10, 15)
	f.tick()
	f.expect(sentReminder{"09:15", true, false}, sentReminder{"10:15", false, true})
	m = booking(0, false)
	if err := f.api.SaveMeeting(ctx, m); err != nil {
		t.Fatal(err)
	}
	f.now = meetingTime(11, 29)
	f.tick()
	d, err = f.api.GetDashboard(ctx)
	if err != nil || d.Status.NextAt != meetingTime(11, 35).UnixMilli() {
		t.Fatalf("should skip missed 11:15 slot: %+v, %v", d.Status, err)
	}
	f.now = meetingTime(11, 35)
	f.tick()
	f.tick()
	f.expect(sentReminder{"09:15", true, false}, sentReminder{"10:15", false, true}, sentReminder{"11:35", false, true})
}

func TestCancelFromStaleMeetingListDoesNotReleaseBacklog(t *testing.T) {
	f := newMeetingFixture(t)
	ctx := t.Context()
	m := booking(60, false)
	if err := f.api.SaveMeeting(ctx, m); err != nil {
		t.Fatal(err)
	}
	f.now = meetingTime(11, 4)
	if err := f.api.CancelMeeting(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	f.tick()
	f.expect()
	f.now = meetingTime(11, 15)
	f.tick()
	f.expect(sentReminder{"11:15", false, true})
}

func TestMeetingBoundaryCancelsManualNotificationInFlight(t *testing.T) {
	f := newMeetingFixture(t)
	ctx := t.Context()
	if err := f.api.SaveMeeting(ctx, booking(30, true)); err != nil {
		t.Fatal(err)
	}
	f.now = meetingTime(9, 29)
	started, done := make(chan struct{}), make(chan struct{})
	f.engine.SetDeliverer(func(delivery context.Context, _ ReminderAlert, _ bool) { close(started); <-delivery.Done() })
	go func() { defer close(done); _ = f.api.SendTestReminder(ctx) }()
	select {
	case <-started:
	case <-time.After(2 * time.Second):
		t.Fatal("test sender did not start")
	}
	f.now = meetingTime(9, 30)
	f.tick()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("test sender survived the lead boundary")
	}
}

func TestMeetingInvalidatesPendingSystemDelivery(t *testing.T) {
	f := newMeetingFixture(t)
	ctx := t.Context()
	started := make(chan struct{})
	done := make(chan struct{})
	f.engine.SetDeliverer(func(delivery context.Context, _ ReminderAlert, _ bool) { close(started); <-delivery.Done() })
	f.now = meetingTime(9, 15)
	go func() { defer close(done); _, _ = f.engine.Tick(ctx) }()
	select {
	case <-started:
	case <-time.After(2 * time.Second):
		t.Fatal("sender did not start")
	}
	if err := f.api.SaveMeeting(ctx, booking(60, false)); err != nil {
		t.Fatal(err)
	}
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("stale notification still waiting after booking")
	}
	f.tick()
	f.expect()
}
