package tray

import (
	"testing"
	"time"

	"github.com/egoist/mygo"
	"sip/internal/db"
	"sip/internal/focus"
	"sip/internal/reminder"
	"sip/internal/service"
	"sip/internal/updater"
)

func TestPanelPositionAcrossDisplays(t *testing.T) {
	area := mygo.Rectangle{X: -1440, Y: 28, Width: 1440, Height: 852}
	for _, tc := range []struct {
		name    string
		icon    mygo.Rectangle
		windows bool
		want    mygo.Point
	}{
		{"mac on second display", mygo.Rectangle{X: -210, Y: 0, Width: 28, Height: 28}, false, mygo.Point{X: -380, Y: 35}},
		{"bottom taskbar", mygo.Rectangle{X: -150, Y: 880, Width: 24, Height: 26}, true, mygo.Point{X: -368, Y: 337}},
		{"hidden overflow", mygo.Rectangle{}, true, mygo.Point{X: -375, Y: 337}},
		{"top taskbar", mygo.Rectangle{X: -1400, Y: 0, Width: 28, Height: 28}, true, mygo.Point{X: -1440, Y: 35}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := panelOrigin(tc.icon, area, 368, 536, tc.windows); got != tc.want {
				t.Fatalf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}

func TestRememberPositionMultiMonitorAndFallback(t *testing.T) {
	primary := mygo.Display{
		ID:       1,
		Primary:  true,
		Bounds:   mygo.Rectangle{X: 0, Y: 0, Width: 1920, Height: 1080},
		WorkArea: mygo.Rectangle{X: 0, Y: 0, Width: 1920, Height: 1040},
	}
	leftMonitor := mygo.Display{
		ID:       2,
		Bounds:   mygo.Rectangle{X: -1920, Y: 0, Width: 1920, Height: 1080},
		WorkArea: mygo.Rectangle{X: -1920, Y: 0, Width: 1920, Height: 1040},
	}
	icon := mygo.Rectangle{X: 1750, Y: 1050, Width: 24, Height: 24}
	const w, h = 388, 528
	fallback := panelOrigin(icon, primary.WorkArea, w, h, true)

	// 1. Disabled -> always uses tray fallback even if position is saved.
	got, used := resolvePanelOrigin(db.WindowPos{Saved: true, X: 200, Y: 200}, false, []mygo.Display{primary}, icon, primary, w, h, true)
	if used || got != fallback {
		t.Fatalf("disabled remember: got %+v used=%v, want %+v", got, used, fallback)
	}

	// 2. Saved position on secondary left monitor (negative X) restores faithfully.
	savedLeft := db.WindowPos{Saved: true, X: -900, Y: 180}
	got, used = resolvePanelOrigin(savedLeft, true, []mygo.Display{primary, leftMonitor}, icon, primary, w, h, true)
	if !used || got != (mygo.Point{X: -900, Y: 180}) {
		t.Fatalf("left monitor restore: got %+v used=%v", got, used)
	}

	// 3. Secondary monitor unplugged -> gracefully falls back to tray on primary monitor.
	got, used = resolvePanelOrigin(savedLeft, true, []mygo.Display{primary}, icon, primary, w, h, true)
	if used || got != fallback {
		t.Fatalf("unplugged monitor fallback: got %+v used=%v, want %+v", got, used, fallback)
	}

	// 4. Partially clipped by taskbar/resolution shrink -> clamped cleanly into work area.
	clipped := db.WindowPos{Saved: true, X: 1700, Y: 600}
	got, used = resolvePanelOrigin(clipped, true, []mygo.Display{primary}, icon, primary, w, h, true)
	wantClamped := mygo.Point{X: 1920 - w, Y: 1040 - h}
	if !used || got != wantClamped {
		t.Fatalf("clamped restore: got %+v used=%v, want %+v", got, used, wantClamped)
	}
}

func TestPreMeetingNotificationCopy(t *testing.T) {
	start := time.Date(2026, 12, 9, 14, 0, 0, 0, time.Local).UnixMilli()
	for _, tc := range []struct{ lang, title, meeting, wantTitle, wantBody string }{
		{"zh-CN", "即将开会", "", "即将开会", "14:00 有会议，趁现在喝口水吧。"},
		{"zh-CN", "即将开会", "周会", "即将开会", "14:00 有「周会」，趁现在喝口水吧。"},
		{"en", "Meeting coming up", "", "Meeting coming up", "Meeting at 14:00 — grab a sip of water before it starts."},
		{"en", "Meeting coming up", "Standup", "Meeting coming up", "Standup at 14:00 — grab a sip of water before it starts."},
	} {
		gotTitle, gotBody := copyFor(tc.lang).reminder(service.ReminderAlert{
			PreMeeting:   true,
			MeetingTitle: tc.meeting,
			MeetingStart: start,
		})
		if gotTitle != tc.wantTitle || gotBody != tc.wantBody {
			t.Fatalf("%s (%s): got (%q, %q), want (%q, %q)", tc.lang, tc.meeting, gotTitle, gotBody, tc.wantTitle, tc.wantBody)
		}
	}
}

func TestLocalizedTrayCopyAndRemainingWaterAlert(t *testing.T) {
	d := service.Dashboard{
		Settings: db.Defaults(),
		Today:    db.TodayStats{TotalML: 1050, Percent: 52},
		Status:   reminder.Status{Mode: "active", Minutes: 26, NextAt: 1},
	}
	if copyFor("") != copyFor("en") || copyFor("unknown") != copyFor("en") {
		t.Fatal("expected English fallback")
	}
	alert := service.ReminderAlert{
		Settings:      db.Defaults(),
		TotalML:       1050,
		GoalML:        2000,
		RemainingML:   950,
		RemainingCups: 3,
		GoalMet:       false,
	}
	for _, tc := range []struct {
		language, tip, quickSip, quickCup, resume, title, body, dndStatus string
	}{
		{
			"en",
			"Sip · Today 1050 / 2000 ml (52%) · Next reminder in 26 min",
			"Take a sip (+50 ml)",
			"Log a cup (+350 ml)",
			"Turn off Do Not Disturb",
			"Time for water",
			"950 ml left today (3 cups).",
			"Do Not Disturb (45 min left)",
		},
		{
			"zh-CN",
			"Sip · 今日 1050 / 2000 ml (52%) · 26 分钟后提醒",
			"喝一口 (+50 ml)",
			"记一整杯 (+350 ml)",
			"关闭勿扰",
			"该喝水了",
			"今天还差 950 ml（约 3 杯）。",
			"勿扰中（剩余 45 分钟）",
		},
	} {
		t.Run(tc.language, func(t *testing.T) {
			d.Settings.Language = tc.language
			alert.Settings.Language = tc.language
			c := copyFor(d.Settings.Language)
			title, body := c.reminder(alert)
			gotDND := c.status(reminder.Status{Mode: "dnd", DNDMinutes: 45})
			if c.tooltip(d) != tc.tip || c.quickSipLabel(50) != tc.quickSip || c.quickCupLabel(350) != tc.quickCup || c.pauseLabel(true) != tc.resume || title != tc.title || body != tc.body || gotDND != tc.dndStatus {
				t.Fatalf("tooltip=%q sip=%q cup=%q resume=%q title=%q body=%q dnd=%q", c.tooltip(d), c.quickSipLabel(50), c.quickCupLabel(350), c.pauseLabel(true), title, body, gotDND)
			}
		})
	}
}

func TestLocalizedUpdateMenuLabel(t *testing.T) {
	avail := updater.State{Phase: "available", Latest: &updater.Release{Tag: "v1.3.0", IsNewer: true}}
	ready := updater.State{Phase: "ready", Selected: &updater.Release{Tag: "v1.3.0"}}
	if got := copyFor("en").updateLabel(updater.State{}); got != "Check for Updates…" {
		t.Fatalf("en idle = %q", got)
	}
	if got := copyFor("en").updateLabel(avail); got != "Update Available (v1.3.0)…" {
		t.Fatalf("en avail = %q", got)
	}
	if got := copyFor("en").updateLabel(ready); got != "Restart to Update (v1.3.0)" {
		t.Fatalf("en ready = %q", got)
	}
	if got := copyFor("zh-CN").updateLabel(updater.State{}); got != "检查更新…" {
		t.Fatalf("zh idle = %q", got)
	}
	if got := copyFor("zh-CN").updateLabel(avail); got != "发现新版本 (v1.3.0)…" {
		t.Fatalf("zh avail = %q", got)
	}
	if got := copyFor("zh-CN").updateLabel(ready); got != "重启以更新 (v1.3.0)" {
		t.Fatalf("zh ready = %q", got)
	}
}

func TestFocusTrayCopyAndTooltip(t *testing.T) {
	now := time.Date(2026, 12, 9, 10, 0, 0, 0, time.Local)
	d := service.Dashboard{
		Settings: db.Defaults(),
		Today:    db.TodayStats{TotalML: 1050, Percent: 52},
		Status:   reminder.Status{Mode: "focus", Minutes: 19},
		Focus: focus.State{
			Phase:        focus.PhaseFocus,
			Status:       focus.StatusRunning,
			DurationSec:  1500,
			RemainingSec: 1104,
			EndsAt:       now.Add(18*time.Minute + 24*time.Second).UnixMilli(),
		},
	}

	en := copyFor("en")
	if got := en.tooltipAt(d, now); got != "Focus 18:24 · Sip · Today 1050 / 2000 ml (52%) · Focusing (19 min left)" {
		t.Fatalf("en tooltip = %q", got)
	}
	if got := en.focusPrimaryLabel(d, now); got != "Pause Focus (18:24)" {
		t.Fatalf("en primary = %q", got)
	}

	zh := copyFor("zh-CN")
	if got := zh.tooltipAt(d, now); got != "专注 18:24 · Sip · 今日 1050 / 2000 ml (52%) · 专注中（剩余 19 分钟）" {
		t.Fatalf("zh tooltip = %q", got)
	}
	if got := zh.focusPrimaryLabel(d, now); got != "暂停专注 (18:24)" {
		t.Fatalf("zh primary = %q", got)
	}

	title, body := zh.focusReminder(service.FocusAlert{
		Language:         "zh-CN",
		CompletedPhase:   focus.PhaseFocus,
		CompletedMinutes: 25,
		NextMinutes:      5,
		CompletedCycle:   1,
		CyclesBeforeLong: 4,
		SuggestDrink:     true,
		RemainingML:      950,
	})
	if title != "专注完成 · 25 分钟" || body != "第 1/4 轮已完成，开始 5 分钟休息，顺便喝口水吧（今日还差 950 ml）。" {
		t.Fatalf("zh focus alert = (%q, %q)", title, body)
	}
}
