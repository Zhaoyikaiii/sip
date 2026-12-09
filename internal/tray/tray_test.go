package tray

import (
	"testing"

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

func TestGentleNoticeOpensSipControlsWithoutGoalPrompt(t *testing.T) {
	for _, tc := range []struct{ lang, title, body string }{
		{"zh-CN", "会前喝一两口", "想喝水的话，可以喝一两口。点开即可记录。"},
		{"en", "A sip before your meeting", "Take one or two sips if you like. Click to log them."},
	} {
		title, body := copyFor(tc.lang).reminder(service.ReminderAlert{SmallOnly: true, RemainingML: 1900, RemainingCups: 5})
		if title != tc.title || body != tc.body {
			t.Fatal(tc.lang, title, body)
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
		language, tip, quick, resume, title, body, dndStatus string
	}{
		{
			"en",
			"Sip · Today 1050 / 2000 ml (52%) · Next reminder in 26 min",
			"Log a cup (+350 ml)",
			"Turn off Do Not Disturb",
			"Time for water",
			"950 ml left today (3 cups) · Take one or two sips.",
			"Do Not Disturb (45 min left)",
		},
		{
			"zh-CN",
			"Sip · 今日 1050 / 2000 ml (52%) · 26 分钟后提醒",
			"记一杯 (+350 ml)",
			"关闭勿扰",
			"该喝水了",
			"今天还差 950 ml（约 3 杯），喝一两口吧。",
			"勿扰中（剩余 45 分钟）",
		},
	} {
		t.Run(tc.language, func(t *testing.T) {
			d.Settings.Language = tc.language
			alert.Settings.Language = tc.language
			c := copyFor(d.Settings.Language)
			title, body := c.reminder(alert)
			gotDND := c.status(reminder.Status{Mode: "dnd", DNDMinutes: 45})
			if c.tooltip(d) != tc.tip || c.quickLabel(350) != tc.quick || c.pauseLabel(true) != tc.resume || title != tc.title || body != tc.body || gotDND != tc.dndStatus {
				t.Fatalf("tooltip=%q quick=%q resume=%q title=%q body=%q dnd=%q", c.tooltip(d), c.quickLabel(350), c.pauseLabel(true), title, body, gotDND)
			}
		})
	}
}
