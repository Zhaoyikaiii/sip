package db

import (
	"context"
	"errors"
	"strings"
	"time"

	"sip/ent"
	"sip/ent/intakelog"
	"sip/ent/setting"
)

const profileID = 1

func settingsFrom(row *ent.Setting) Settings {
	return Settings{
		Language:          string(row.Language),
		CupName:           row.CupName,
		CupSizeML:         row.CupSizeMl,
		SipSizeML:         row.SipSizeMl,
		DailyGoalML:       row.DailyGoalMl,
		WorkStart:         row.WorkStart,
		WorkEnd:           row.WorkEnd,
		WorkdaysMask:      row.WorkdaysMask,
		LunchEnabled:      row.LunchEnabled,
		LunchStart:        row.LunchStart,
		LunchEnd:          row.LunchEnd,
		ReminderEnabled:   row.ReminderEnabled,
		IntervalMinutes:   row.IntervalMinutes,
		PopupOnRemind:     row.PopupOnRemind,
		QuietWhenGoalMet:    row.QuietWhenGoalMet,
		PreMeetingMinutes:   row.PreMeetingMinutes,
		FocusMinutes:        row.FocusMinutes,
		ShortBreakMinutes:   row.ShortBreakMinutes,
		LongBreakMinutes:    row.LongBreakMinutes,
		FocusCycles:         row.FocusCycles,
		FocusQuietHydration: row.FocusQuietHydration,
		FocusDrinkOnBreak:   row.FocusDrinkOnBreak,
		GlobalShortcut:      row.GlobalShortcut,
		RememberPosition:    row.RememberPosition,
	}
}

func setPreferences(m *ent.SettingMutation, v Settings) {
	m.SetLanguage(setting.Language(v.Language))
	m.SetCupName(v.CupName)
	m.SetCupSizeMl(v.CupSizeML)
	m.SetSipSizeMl(v.SipSizeML)
	m.SetDailyGoalMl(v.DailyGoalML)
	m.SetWorkStart(v.WorkStart)
	m.SetWorkEnd(v.WorkEnd)
	m.SetWorkdaysMask(v.WorkdaysMask)
	m.SetLunchEnabled(v.LunchEnabled)
	m.SetLunchStart(v.LunchStart)
	m.SetLunchEnd(v.LunchEnd)
	m.SetReminderEnabled(v.ReminderEnabled)
	m.SetIntervalMinutes(v.IntervalMinutes)
	m.SetPopupOnRemind(v.PopupOnRemind)
	m.SetQuietWhenGoalMet(v.QuietWhenGoalMet)
	m.SetPreMeetingMinutes(v.PreMeetingMinutes)
	m.SetFocusMinutes(v.FocusMinutes)
	m.SetShortBreakMinutes(v.ShortBreakMinutes)
	m.SetLongBreakMinutes(v.LongBreakMinutes)
	m.SetFocusCycles(v.FocusCycles)
	m.SetFocusQuietHydration(v.FocusQuietHydration)
	m.SetFocusDrinkOnBreak(v.FocusDrinkOnBreak)
	m.SetGlobalShortcut(strings.TrimSpace(v.GlobalShortcut))
	m.SetRememberPosition(v.RememberPosition)
}

func (s *Store) SaveSettings(ctx context.Context, v Settings, now time.Time) error {
	v.CupName = strings.TrimSpace(v.CupName)
	if err := v.Validate(); err != nil {
		return err
	}
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		update := profile.Update()
		setPreferences(update.Mutation(), v)
		if profile.RemainingMl < 0 || profile.RemainingMl >= profile.CupSizeMl {
			update.SetRemainingMl(v.CupSizeML)
		} else if profile.RemainingMl > v.CupSizeML {
			update.SetRemainingMl(v.CupSizeML)
		}
		if profile.DailyGoalMl != v.DailyGoalML {
			profile.GoalHistory[now.Format(time.DateOnly)] = v.DailyGoalML
			update.SetGoalHistory(profile.GoalHistory)
		}
		if !profile.ReminderEnabled && v.ReminderEnabled {
			update.SetBaselineMs(now.UnixMilli())
		}
		return update.Exec(ctx)
	})
}

// Keeping the last notification/resume separate from drinks means undoing the
// latest drink also restores the previous reminder deadline.
func timingFrom(ctx context.Context, c *ent.Client, profile *ent.Setting, now time.Time) (Timing, error) {
	baseline := profile.BaselineMs
	if baseline > now.UnixMilli() {
		baseline = 0
	}
	last, err := c.IntakeLog.Query().Where(intakelog.AtMsLTE(now.UnixMilli())).
		Order(ent.Desc(intakelog.FieldAtMs)).Select(intakelog.FieldAtMs).First(ctx)
	if err == nil {
		baseline = max(baseline, last.AtMs)
	} else if !ent.IsNotFound(err) {
		return Timing{}, err
	}
	var dndUntil time.Time
	if profile.DndUntilMs > 0 {
		dndUntil = time.UnixMilli(profile.DndUntilMs)
	}
	return Timing{
		Meetings:     profile.Meetings,
		ResumeAfter:  profile.MeetingResumeMs,
		PausedOn:     profile.PausedOn,
		DNDUntil:     dndUntil,
		LastActivity: time.UnixMilli(baseline),
	}, nil
}

func (s *Store) Schedule(ctx context.Context, now time.Time) (Settings, Timing, error) {
	var prefs Settings
	var timing Timing
	err := s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		prefs = settingsFrom(profile)
		timing, err = timingFrom(ctx, c, profile, now)
		return err
	})
	return prefs, timing, err
}

func (s *Store) MarkReminder(ctx context.Context, now time.Time, meetingID string) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		p, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		at := now.UnixMilli()
		update := p.Update().SetBaselineMs(at)
		if meetingID != "" {
			meetings := append([]Meeting(nil), p.Meetings...)
			for i := range meetings {
				if meetings[i].ID == meetingID {
					meetings[i].Reminded = true
				}
			}
			update.SetMeetings(meetings)
		}
		return update.Exec(ctx)
	})
}

func (s *Store) SetDND(ctx context.Context, until time.Time, now time.Time) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		update := profile.Update().SetPausedOn("")
		if until.IsZero() || !until.After(now) {
			update.SetDndUntilMs(0).SetBaselineMs(now.UnixMilli())
		} else {
			update.SetDndUntilMs(until.UnixMilli())
		}
		return update.Exec(ctx)
	})
}

func (s *Store) PauseToday(ctx context.Context, now time.Time) error {
	return s.client.Setting.UpdateOneID(profileID).
		SetPausedOn(now.Format(time.DateOnly)).
		SetDndUntilMs(0).
		Exec(ctx)
}

func (s *Store) TogglePause(ctx context.Context, now time.Time) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		day := now.Format(time.DateOnly)
		inDND := profile.PausedOn == day || profile.DndUntilMs > now.UnixMilli()
		if inDND {
			return profile.Update().SetPausedOn("").SetDndUntilMs(0).SetBaselineMs(now.UnixMilli()).Exec(ctx)
		}
		return profile.Update().SetPausedOn(day).SetDndUntilMs(0).Exec(ctx)
	})
}

func goalForDay(history map[string]int, day string) int {
	latest := ""
	goal := Defaults().DailyGoalML
	for date, amount := range history {
		if date <= day && date > latest {
			latest, goal = date, amount
		}
	}
	return goal
}

func (s *Store) SetLanguage(ctx context.Context, language string) error {
	if err := validateLanguage(language); err != nil {
		return err
	}
	return s.client.Setting.UpdateOneID(profileID).SetLanguage(setting.Language(language)).Exec(ctx)
}

func (s *Store) SetGlobalShortcut(ctx context.Context, shortcut string) error {
	shortcut = strings.TrimSpace(shortcut)
	if err := ValidateShortcut(shortcut); err != nil {
		return err
	}
	return s.client.Setting.UpdateOneID(profileID).SetGlobalShortcut(shortcut).Exec(ctx)
}

func (s *Store) SetRememberPosition(ctx context.Context, enabled bool) error {
	return s.client.Setting.UpdateOneID(profileID).SetRememberPosition(enabled).Exec(ctx)
}

func (s *Store) SaveWindowPosition(ctx context.Context, x, y int) error {
	return s.client.Setting.UpdateOneID(profileID).
		SetHasWindowPos(true).
		SetWindowX(x).
		SetWindowY(y).
		Exec(ctx)
}

func (s *Store) ResetWindowPosition(ctx context.Context) error {
	return s.client.Setting.UpdateOneID(profileID).
		SetHasWindowPos(false).
		SetWindowX(0).
		SetWindowY(0).
		Exec(ctx)
}

func (s *Store) SetFocusMinutes(ctx context.Context, minutes int) error {
	if minutes < 1 || minutes > 120 {
		return errors.New("focus duration must be between 1 and 120 minutes")
	}
	return s.client.Setting.UpdateOneID(profileID).SetFocusMinutes(minutes).Exec(ctx)
}
