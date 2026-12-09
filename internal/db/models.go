package db

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"sip/ent/schema"
)

type Settings struct {
	Language          string `json:"language"`
	CupName           string `json:"cupName"`
	CupSizeML         int    `json:"cupSizeML"`
	SipSizeML         int    `json:"sipSizeML"`
	DailyGoalML       int    `json:"dailyGoalML"`
	WorkStart         string `json:"workStart"`
	WorkEnd           string `json:"workEnd"`
	WorkdaysMask      int    `json:"workdaysMask"` // bit zero is Monday
	LunchEnabled      bool   `json:"lunchEnabled"`
	LunchStart        string `json:"lunchStart"`
	LunchEnd          string `json:"lunchEnd"`
	ReminderEnabled   bool   `json:"reminderEnabled"`
	IntervalMinutes   int    `json:"intervalMinutes"`
	PopupOnRemind     bool   `json:"popupOnRemind"`
	QuietWhenGoalMet  bool   `json:"quietWhenGoalMet"`
	PreMeetingMinutes int    `json:"preMeetingMinutes"` // 0, 15, or 30
}

func Defaults() Settings {
	return Settings{
		Language: "en", CupName: "Tumbler", CupSizeML: 350, SipSizeML: 50, DailyGoalML: 2000,
		WorkStart: "09:30", WorkEnd: "18:30", WorkdaysMask: 31,
		LunchEnabled: true, LunchStart: "12:00", LunchEnd: "13:30",
		ReminderEnabled: true, IntervalMinutes: 40, QuietWhenGoalMet: true,
		PreMeetingMinutes: 15,
	}
}

func validateLanguage(language string) error {
	if language != "en" && language != "zh-CN" {
		return errors.New("language must be en or zh-CN")
	}
	return nil
}

func (s Settings) Validate() error {
	if err := validateLanguage(s.Language); err != nil {
		return err
	}
	name := strings.TrimSpace(s.CupName)
	if name == "" || utf8.RuneCountInString(name) > 32 {
		return errors.New("cup name must be 1 to 32 characters")
	}
	if s.CupSizeML < 1 || s.CupSizeML > 5000 {
		return errors.New("cup capacity must be between 1 and 5,000 ml")
	}
	if s.SipSizeML < 10 || s.SipSizeML > 500 {
		return errors.New("sip size must be between 10 and 500 ml")
	}
	if s.DailyGoalML < 100 || s.DailyGoalML > 10000 {
		return errors.New("daily goal must be between 100 and 10,000 ml")
	}
	if s.WorkdaysMask < 0 || s.WorkdaysMask > 127 {
		return errors.New("invalid workdays")
	}
	if s.IntervalMinutes < 5 || s.IntervalMinutes > 240 {
		return errors.New("reminder interval must be between 5 and 240 minutes")
	}
	if s.PreMeetingMinutes != 0 && s.PreMeetingMinutes != 15 && s.PreMeetingMinutes != 30 {
		return errors.New("pre-meeting lead must be 0, 15, or 30 minutes")
	}
	for _, clock := range []string{s.WorkStart, s.WorkEnd, s.LunchStart, s.LunchEnd} {
		t, err := time.Parse("15:04", clock)
		if err != nil || t.Format("15:04") != clock {
			return errors.New("times must use HH:mm")
		}
	}
	if s.WorkStart == s.WorkEnd || (s.LunchEnabled && s.LunchStart == s.LunchEnd) {
		return errors.New("start and end times must differ")
	}
	return nil
}

type Meeting = schema.Meeting

type IntakeLog struct {
	ID       string `json:"id"`
	At       int64  `json:"at"` // Unix milliseconds
	CupName  string `json:"cupName"`
	Kind     string `json:"kind"` // "sip", "half", "cup", or "custom"
	AmountML int    `json:"amountML"`
}

type DailySummary struct {
	Date    string  `json:"date"`
	GoalML  int     `json:"goalML"`
	TotalML int     `json:"totalML"`
	Cups    float64 `json:"cups"`
}

type TodayStats struct {
	Date    string  `json:"date"`
	TotalML int     `json:"totalML"`
	Cups    float64 `json:"cups"`
	Percent int     `json:"percent"`
}

type Timing struct {
	Meetings     []Meeting
	ResumeAfter  int64
	PausedOn     string
	DNDUntil     time.Time
	LastActivity time.Time
}

type CupLevel struct {
	RemainingML int `json:"remainingML"`
}

type Snapshot struct {
	Cup      CupLevel
	Settings Settings
	Today    TodayStats
	Week     []DailySummary
	Records  []IntakeLog
	Timing   Timing
}
