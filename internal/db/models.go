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
	QuietWhenGoalMet    bool   `json:"quietWhenGoalMet"`
	PreMeetingMinutes   int    `json:"preMeetingMinutes"` // 0, 15, or 30
	FocusMinutes        int    `json:"focusMinutes"`
	ShortBreakMinutes   int    `json:"shortBreakMinutes"`
	LongBreakMinutes    int    `json:"longBreakMinutes"`
	FocusCycles         int    `json:"focusCycles"`
	FocusQuietHydration bool   `json:"focusQuietHydration"`
	FocusDrinkOnBreak   bool   `json:"focusDrinkOnBreak"`
	GlobalShortcut      string `json:"globalShortcut"`
	RememberPosition    bool   `json:"rememberPosition"`
}

func Defaults() Settings {
	return Settings{
		Language: "en", CupName: "Tumbler", CupSizeML: 350, SipSizeML: 50, DailyGoalML: 2000,
		WorkStart: "09:30", WorkEnd: "18:30", WorkdaysMask: 31,
		LunchEnabled: true, LunchStart: "12:00", LunchEnd: "13:30",
		ReminderEnabled: true, IntervalMinutes: 40, QuietWhenGoalMet: true,
		PreMeetingMinutes: 15,
		FocusMinutes: 25, ShortBreakMinutes: 5, LongBreakMinutes: 15, FocusCycles: 4,
		FocusQuietHydration: true, FocusDrinkOnBreak: true,
		GlobalShortcut: "Alt+Shift+S",
	}
}

func ValidateShortcut(acc string) error {
	acc = strings.TrimSpace(acc)
	if acc == "" {
		return nil
	}
	if len(acc) > 64 {
		return errors.New("shortcut is too long")
	}
	parts := strings.Split(acc, "+")
	seen := map[string]bool{}
	modCount := 0
	for i, raw := range parts {
		p := strings.TrimSpace(raw)
		if p == "" {
			return errors.New("invalid shortcut")
		}
		last := i == len(parts)-1
		lower := strings.ToLower(p)
		if !last {
			var norm string
			switch lower {
			case "cmdorctrl", "commandorcontrol":
				norm = "cmdorctrl"
			case "cmd", "command", "super", "meta", "win":
				norm = "super"
			case "ctrl", "control":
				norm = "ctrl"
			case "alt", "option":
				norm = "alt"
			case "shift":
				norm = "shift"
			default:
				return errors.New("invalid shortcut modifier")
			}
			if seen[norm] {
				return errors.New("duplicate shortcut modifier")
			}
			seen[norm] = true
			modCount++
			continue
		}
		isFuncKey := false
		if len(lower) >= 2 && lower[0] == 'f' {
			n := 0
			for _, ch := range lower[1:] {
				if ch < '0' || ch > '9' {
					n = -1
					break
				}
				n = n*10 + int(ch-'0')
			}
			if n >= 1 && n <= 24 {
				isFuncKey = true
			}
		}
		if !isFuncKey {
			if modCount == 0 {
				return errors.New("shortcut needs a modifier key")
			}
			validNamed := map[string]bool{
				"space": true, "tab": true, "enter": true, "return": true,
				"backspace": true, "delete": true, "insert": true,
				"up": true, "down": true, "left": true, "right": true,
				"home": true, "end": true, "pageup": true, "pagedown": true,
			}
			if len([]rune(p)) != 1 && !validNamed[lower] {
				return errors.New("invalid shortcut key")
			}
		}
	}
	return nil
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
	if s.FocusMinutes < 1 || s.FocusMinutes > 120 {
		return errors.New("focus duration must be between 1 and 120 minutes")
	}
	if s.ShortBreakMinutes < 1 || s.ShortBreakMinutes > 60 {
		return errors.New("short break must be between 1 and 60 minutes")
	}
	if s.LongBreakMinutes < 1 || s.LongBreakMinutes > 60 {
		return errors.New("long break must be between 1 and 60 minutes")
	}
	if s.FocusCycles < 1 || s.FocusCycles > 12 {
		return errors.New("focus cycles must be between 1 and 12")
	}
	if err := ValidateShortcut(s.GlobalShortcut); err != nil {
		return err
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

type Memo struct {
	ID        string `json:"id"`
	Text      string `json:"text"`
	RemindAt  int64  `json:"remindAt"` // Unix ms; 0 means no scheduled reminder
	Done      bool   `json:"done"`
	Reminded  bool   `json:"reminded"`
	CreatedAt int64  `json:"createdAt"`
}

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
	FocusEndsAt  int64 // Unix ms when an active focus session ends; 0 if idle/break
}

type FocusSession struct {
	ID         string `json:"id"`
	Kind       string `json:"kind"` // "focus", "short_break", or "long_break"
	Label      string `json:"label,omitempty"`
	PlannedSec int    `json:"plannedSec"`
	ActualSec  int    `json:"actualSec"`
	Completed  bool   `json:"completed"`
	StartedAt  int64  `json:"startedAt"` // Unix ms
	EndedAt    int64  `json:"endedAt"`   // Unix ms
}

type FocusDaySummary struct {
	Date           string `json:"date"`
	CompletedCount int    `json:"completedCount"`
	TotalMinutes   int    `json:"totalMinutes"`
}

type FocusStats struct {
	TodayCount    int               `json:"todayCount"`
	TodayMinutes  int               `json:"todayMinutes"`
	Week          []FocusDaySummary `json:"week"`
	TodaySessions []FocusSession    `json:"todaySessions"`
}

type ActivityDay struct {
	Date         string `json:"date"`
	WaterML      int    `json:"waterML"`
	WaterGoalML  int    `json:"waterGoalML"`
	FocusCount   int    `json:"focusCount"`
	FocusMinutes int    `json:"focusMinutes"`
}

type CupLevel struct {
	RemainingML int `json:"remainingML"`
}

type WindowPos struct {
	Saved bool `json:"saved"`
	X     int  `json:"x"`
	Y     int  `json:"y"`
}

type Snapshot struct {
	Cup        CupLevel
	WindowPos  WindowPos
	Settings   Settings
	Today      TodayStats
	Week       []DailySummary
	Records    []IntakeLog
	Memos      []Memo
	FocusStats FocusStats
	Heatmap    []ActivityDay
	Timing     Timing
}
