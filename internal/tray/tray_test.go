package tray

import (
	"testing"
	"time"

	"github.com/egoist/mygo"
	"sip/internal/db"
	"sip/internal/reminder"
	"sip/internal/service"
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
