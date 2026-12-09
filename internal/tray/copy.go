package tray

import (
	"fmt"

	"sip/internal/reminder"
	"sip/internal/service"
)

type trayCopy struct {
	open, quick, dndHour, pause, resume, quit    string
	today, next, soon, unscheduled               string
	dnd, lunch, paused, goalMet, disabled, off   string
	reminderTitle, reminderBodyRemaining         string
	reminderTitleMet, reminderBodyMet            string
	preMeeting, meeting, gentleTitle, gentleBody string
	cupSingular, cupPlural                       string
	failureTitle, failureBody                    string
}

var english = trayCopy{
	preMeeting: "Reduced reminders before meeting", meeting: "Meeting quiet time",
	gentleTitle: "A sip before your meeting", gentleBody: "Take one or two sips if you like. Click to log them.",
	open:    "Open Sip",
	quick:   "Log a cup (+%d ml)",
	dndHour: "Do Not Disturb · 1 hour",
	pause:   "Do Not Disturb · Today",
	resume:  "Turn off Do Not Disturb",
	quit:    "Quit Sip",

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
	reminderBodyRemaining: "%d ml left today (%d %s) · Take one or two sips.",
	reminderTitleMet:      "Daily goal reached",
	reminderBodyMet:       "You’ve had %d ml today · Take one or two sips if you’d like.",
	cupSingular:           "cup",
	cupPlural:             "cups",

	failureTitle: "Sip couldn’t save your change",
	failureBody:  "Open Sip and try again.",
}

var chinese = trayCopy{
	preMeeting: "会前已减少提醒", meeting: "会议中 · 提醒静音",
	gentleTitle: "会前喝一两口", gentleBody: "想喝水的话，可以喝一两口。点开即可记录。",
	open:    "打开 Sip",
	quick:   "记一杯 (+%d ml)",
	dndHour: "勿扰 1 小时",
	pause:   "今日勿扰",
	resume:  "关闭勿扰",
	quit:    "退出 Sip",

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
	reminderBodyRemaining: "今天还差 %d ml（约 %d %s），喝一两口吧。",
	reminderTitleMet:      "今日目标已达成",
	reminderBodyMet:       "今天已喝 %d ml，有需要可以喝一两口。",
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
		return c.preMeeting
	case "meeting":
		return c.meeting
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

func (c *trayCopy) quickLabel(size int) string {
	return fmt.Sprintf(c.quick, size)
}

func (c *trayCopy) pauseLabel(paused bool) string {
	if paused {
		return c.resume
	}
	return c.pause
}

func (c *trayCopy) reminder(a service.ReminderAlert) (title, body string) {
	if a.SmallOnly {
		return c.gentleTitle, c.gentleBody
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
