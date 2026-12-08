package tray

import (
	"fmt"

	"sip/internal/db"
	"sip/internal/reminder"
	"sip/internal/service"
)

type trayCopy struct {
	open, quick, pause, resume, quit string
	today, next, soon, unscheduled   string
	lunch, paused, disabled, off     string
	reminderTitle, reminderBody      string
	failureTitle, failureBody        string
}

var english = trayCopy{
	open: "Open Sip", quick: "Log a cup (+%d ml)", pause: "Pause reminders for today",
	resume: "Resume reminders", quit: "Quit Sip",
	today: "Sip · Today %d / %d ml (%d%%) · %s", next: "Next reminder in %d min",
	soon: "Reminder due", unscheduled: "No upcoming reminder",
	lunch: "Lunch break", paused: "Paused for today", disabled: "Reminders off", off: "Outside work hours",
	reminderTitle: "Time for water 💧", reminderBody: "It’s been %d minutes. Take a break for a %d ml cup of water.",
	failureTitle: "Sip couldn’t save your change", failureBody: "Open Sip and try again.",
}

var chinese = trayCopy{
	open: "打开 Sip", quick: "记一杯 (+%d ml)", pause: "暂停今日提醒",
	resume: "恢复提醒", quit: "退出 Sip",
	today: "Sip · 今日 %d / %d ml (%d%%) · %s", next: "%d 分钟后提醒",
	soon: "即将提醒", unscheduled: "工作时段内暂无提醒",
	lunch: "午休静默中", paused: "今日提醒已暂停", disabled: "提醒已关闭", off: "非工作时段",
	reminderTitle: "该喝水了 💧", reminderBody: "已经过了 %d 分钟，休息一下，喝杯 %d ml 的水吧。",
	failureTitle: "Sip 未能保存更改", failureBody: "请打开 Sip 重试。",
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
	case "lunch":
		return c.lunch
	case "paused":
		return c.paused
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

func (c *trayCopy) reminder(v db.Settings) (title, body string) {
	return c.reminderTitle, fmt.Sprintf(c.reminderBody, v.IntervalMinutes, v.CupSizeML)
}
