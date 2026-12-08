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

func TestLocalizedTrayCopy(t *testing.T) {
	d := service.Dashboard{Settings: db.Defaults(), Today: db.TodayStats{TotalML: 1050, Percent: 52}, Status: reminder.Status{Mode: "active", Minutes: 26, NextAt: 1}}
	if copyFor("") != copyFor("en") || copyFor("unknown") != copyFor("en") {
		t.Fatal("expected English fallback")
	}
	for _, tc := range []struct {
		language, tip, quick, resume, title, body string
	}{
		{"en", "Sip · Today 1050 / 2000 ml (52%) · Next reminder in 26 min", "Log a cup (+350 ml)", "Resume reminders", "Time for water 💧", "It’s been 40 minutes. Take a break for a 350 ml cup of water."},
		{"zh-CN", "Sip · 今日 1050 / 2000 ml (52%) · 26 分钟后提醒", "记一杯 (+350 ml)", "恢复提醒", "该喝水了 💧", "已经过了 40 分钟，休息一下，喝杯 350 ml 的水吧。"},
	} {
		t.Run(tc.language, func(t *testing.T) {
			d.Settings.Language = tc.language
			copy := copyFor(d.Settings.Language)
			title, body := copy.reminder(d.Settings)
			if copy.tooltip(d) != tc.tip || copy.quickLabel(350) != tc.quick || copy.pauseLabel(true) != tc.resume || title != tc.title || body != tc.body {
				t.Fatalf("tooltip %q, quick %q, resume %q, notification %q / %q", copy.tooltip(d), copy.quickLabel(350), copy.pauseLabel(true), title, body)
			}
		})
	}
}
