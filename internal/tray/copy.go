package tray

import (
	"fmt"
	"time"

	"sip/internal/reminder"
	"sip/internal/service"
	"sip/internal/updater"
)

type trayCopy struct {
	open, quickSip, quickCup, dndHour, pause, resume, quit string
	checkUpdates, updateAvailable, updateReady             string
	today, next, soon, unscheduled                         string
	dnd, lunch, paused, goalMet, disabled, off             string
	reminderTitle, reminderBodyRemaining                   string
	reminderTitleMet, reminderBodyMet                      string
	preMeeting, meeting, preTitle                          string
	preBody, preBodyTitled                                 string
	memoTitle                                              string
	cupSingular, cupPlural                                 string
	failureTitle, failureBody                              string
}

var english = trayCopy{
	preMeeting:    "Meeting at %s",
	meeting:       "In meeting until %s",
	preTitle:      "Meeting coming up",
	preBody:       "Meeting at %s — grab a sip of water before it starts.",
	preBodyTitled: "%s at %s — grab a sip of water before it starts.",
	memoTitle:     "Memo reminder",
	open:          "Open Sip",
	quickSip:      "Take a sip (+%d ml)",
	quickCup:      "Log a cup (+%d ml)",
	dndHour:       "Do Not Disturb · 1 hour",
	pause:         "Do Not Disturb · Today",
	resume:          "Turn off Do Not Disturb",
	quit:            "Quit Sip",
	checkUpdates:    "Check for Updates…",
	updateAvailable: "Update Available (%s)…",
	updateReady:     "Restart to Update (%s)",

	today:       "Sip · Today %d / %d ml (%d%%) · %s",
	next:        "Next reminder in %d min",
	soon:        "Reminder due",
	unscheduled: "No upcoming reminder",
	dnd:         "Do Not Disturb (%d min left)",
	lunch:       "Lunch break",
	paused:      "Do Not Disturb (Today)",
	goalMet:     "Goal met · Quiet",
	disabled:    "Reminders off",
	off:         "Outside work hours",

	reminderTitle:         "Time for water",
	reminderBodyRemaining: "%d ml left today (%d %s).",
	reminderTitleMet:      "Daily goal reached",
	reminderBodyMet:       "You’ve had %d ml today — take a sip if you’d like.",
	cupSingular:           "cup",
	cupPlural:             "cups",

	failureTitle: "Sip couldn’t save your change",
	failureBody:  "Open Sip and try again.",
}

var chinese = trayCopy{
	preMeeting:    "%s 开会",
	meeting:       "会议中 · %s 结束",
	preTitle:      "即将开会",
	preBody:       "%s 有会议，趁现在喝口水吧。",
	preBodyTitled: "%s 有「%s」，趁现在喝口水吧。",
	memoTitle:     "备忘提醒",
	open:          "打开 Sip",
	quickSip:      "喝一口 (+%d ml)",
	quickCup:      "记一整杯 (+%d ml)",
	dndHour:       "勿扰 1 小时",
	pause:         "今日勿扰",
	resume:          "关闭勿扰",
	quit:            "退出 Sip",
	checkUpdates:    "检查更新…",
	updateAvailable: "发现新版本 (%s)…",
	updateReady:     "重启以更新 (%s)",

	today:       "Sip · 今日 %d / %d ml (%d%%) · %s",
	next:        "%d 分钟后提醒",
	soon:        "即将提醒",
	unscheduled: "工作时段内暂无提醒",
	dnd:         "勿扰中（剩余 %d 分钟）",
	lunch:       "午休静默中",
	paused:      "今日勿扰中",
	goalMet:     "已达标 · 免打扰",
	disabled:    "提醒已关闭",
	off:         "非工作时段",

	reminderTitle:         "该喝水了",
	reminderBodyRemaining: "今天还差 %d ml（约 %d %s）。",
	reminderTitleMet:      "今日目标已达成",
	reminderBodyMet:       "今天已喝 %d ml，想喝可以再抿一口。",
	cupSingular:           "杯",
	cupPlural:             "杯",

	failureTitle: "Sip 未能保存更改",
	failureBody:  "请打开 Sip 重试。",
}

func copyFor(language string) *trayCopy {
	if language == "zh-CN" {
		return &chinese
	}
	return &english
}

func formatClock(ms int64) string {
	return time.UnixMilli(ms).Local().Format("15:04")
}

func (c *trayCopy) status(s reminder.Status) string {
	switch s.Mode {
	case "active":
		if s.NextAt == 0 {
			return c.unscheduled
		}
		if s.Minutes == 0 {
			return c.soon
		}
		return fmt.Sprintf(c.next, s.Minutes)
	case "dnd":
		return fmt.Sprintf(c.dnd, max(1, s.DNDMinutes))
	case "pre_meeting":
		return fmt.Sprintf(c.preMeeting, formatClock(s.MeetingStart))
	case "meeting":
		return fmt.Sprintf(c.meeting, formatClock(s.MeetingEnd))
	case "lunch":
		return c.lunch
	case "paused":
		return c.paused
	case "goal_met":
		return c.goalMet
	case "disabled":
		return c.disabled
	default:
		return c.off
	}
}

func (c *trayCopy) tooltip(d service.Dashboard) string {
	return fmt.Sprintf(c.today, d.Today.TotalML, d.Settings.DailyGoalML, d.Today.Percent, c.status(d.Status))
}

func (c *trayCopy) quickSipLabel(size int) string {
	return fmt.Sprintf(c.quickSip, size)
}

func (c *trayCopy) quickCupLabel(size int) string {
	return fmt.Sprintf(c.quickCup, size)
}

func (c *trayCopy) pauseLabel(paused bool) string {
	if paused {
		return c.resume
	}
	return c.pause
}

func (c *trayCopy) updateLabel(u updater.State) string {
	if u.Phase == "ready" {
		tag := ""
		if u.Selected != nil {
			tag = u.Selected.Tag
		} else if u.Latest != nil {
			tag = u.Latest.Tag
		}
		if tag != "" {
			return fmt.Sprintf(c.updateReady, tag)
		}
	}
	if u.Latest != nil && u.Latest.IsNewer {
		return fmt.Sprintf(c.updateAvailable, u.Latest.Tag)
	}
	return c.checkUpdates
}

func (c *trayCopy) reminder(a service.ReminderAlert) (title, body string) {
	if a.PreMeeting {
		clock := formatClock(a.MeetingStart)
		if a.MeetingTitle != "" {
			if c == &chinese {
				return c.preTitle, fmt.Sprintf(c.preBodyTitled, clock, a.MeetingTitle)
			}
			return c.preTitle, fmt.Sprintf(c.preBodyTitled, a.MeetingTitle, clock)
		}
		return c.preTitle, fmt.Sprintf(c.preBody, clock)
	}
	if a.GoalMet || a.RemainingML <= 0 {
		return c.reminderTitleMet, fmt.Sprintf(c.reminderBodyMet, a.TotalML)
	}
	unit := c.cupPlural
	if a.RemainingCups == 1 {
		unit = c.cupSingular
	}
	return c.reminderTitle, fmt.Sprintf(c.reminderBodyRemaining, a.RemainingML, a.RemainingCups, unit)
}

func (c *trayCopy) memoReminder(text string, remindAt int64) (title, body string) {
	if remindAt > 0 {
		return c.memoTitle, fmt.Sprintf("%s · %s", formatClock(remindAt), text)
	}
	return c.memoTitle, text
}
