package db

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"

	"sip/ent"
	"sip/ent/intakelog"
)

func logFrom(r *ent.IntakeLog) IntakeLog {
	return IntakeLog{
		ID:       r.ID,
		At:       r.AtMs,
		CupName:  r.CupName,
		Kind:     r.Kind,
		AmountML: r.AmountMl,
	}
}

func (s *Store) LogDrink(ctx context.Context, id, kind string, amountML int, now time.Time) (IntakeLog, error) {
	var record IntakeLog
	if strings.TrimSpace(id) == "" || len(id) > 80 {
		return record, errors.New("invalid intake ID")
	}
	switch kind {
	case "sip", "half", "cup", "custom":
	default:
		return record, errors.New("invalid drink kind")
	}

	err := s.transaction(ctx, func(c *ent.Client) error {
		existing, err := c.IntakeLog.Get(ctx, id)
		if err == nil {
			record = logFrom(existing)
			return nil
		}
		if !ent.IsNotFound(err) {
			return err
		}
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}

		amount := 0
		switch kind {
		case "sip":
			if amountML > 0 {
				if amountML > 5000 {
					return errors.New("amount must be 1 to 5000 ml")
				}
				amount = amountML
			} else {
				amount = profile.SipSizeMl
			}
		case "half":
			amount = (profile.CupSizeMl + 1) / 2
		case "cup":
			amount = profile.CupSizeMl
		case "custom":
			if amountML < 1 || amountML > 5000 {
				return errors.New("amount must be 1 to 5000 ml")
			}
			amount = amountML
		}

		record = IntakeLog{
			ID:       id,
			At:       now.UnixMilli(),
			CupName:  profile.CupName,
			Kind:     kind,
			AmountML: amount,
		}

		// Start from a full cup if remaining was uninitialized or already empty
		// (drinking from an empty cup implies the user refilled it).
		rem := profile.RemainingMl
		if rem <= 0 {
			rem = profile.CupSizeMl
		}
		rem = max(0, rem-amount)
		if err := profile.Update().SetRemainingMl(rem).Exec(ctx); err != nil {
			return err
		}

		return c.IntakeLog.Create().
			SetID(record.ID).
			SetAtMs(record.At).
			SetCupName(record.CupName).
			SetKind(record.Kind).
			SetAmountMl(record.AmountML).
			Exec(ctx)
	})
	return record, err
}

func (s *Store) Delete(ctx context.Context, id string) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		row, err := c.IntakeLog.Get(ctx, id)
		if ent.IsNotFound(err) {
			return nil
		}
		if err != nil {
			return err
		}
		p, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		rem := max(0, p.RemainingMl)
		restored := min(p.CupSizeMl, rem+row.AmountMl)
		if err := p.Update().SetRemainingMl(restored).Exec(ctx); err != nil {
			return err
		}
		return c.IntakeLog.DeleteOneID(id).Exec(ctx)
	})
}

func (s *Store) Snapshot(ctx context.Context, now time.Time) (Snapshot, error) {
	var data Snapshot
	err := s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		rem := profile.RemainingMl
		if rem < 0 {
			rem = profile.CupSizeMl
		}
		data.Cup.RemainingML = min(profile.CupSizeMl, rem)
		data.WindowPos = WindowPos{Saved: profile.HasWindowPos, X: profile.WindowX, Y: profile.WindowY}
		data.Settings = settingsFrom(profile)
		data.Timing, err = timingFrom(ctx, c, profile, now)
		if err != nil {
			return err
		}
		// Advance by calendar days, including the shorter and longer days at DST.
		midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
		start := midnight.AddDate(0, 0, -6)
		data.Week = make([]DailySummary, 7)
		byDate := make(map[string]*DailySummary, 7)
		for i := range data.Week {
			date := start.AddDate(0, 0, i).Format(time.DateOnly)
			data.Week[i] = DailySummary{Date: date, GoalML: goalForDay(profile.GoalHistory, date)}
			byDate[date] = &data.Week[i]
		}
		logs, err := c.IntakeLog.Query().
			Where(intakelog.AtMsGTE(start.UnixMilli()), intakelog.AtMsLT(midnight.AddDate(0, 0, 1).UnixMilli())).
			Order(ent.Desc(intakelog.FieldAtMs), ent.Desc(intakelog.FieldID)).All(ctx)
		if err != nil {
			return err
		}
		data.Records = make([]IntakeLog, 0)
		data.Memos, err = listMemos(ctx, c)
		if err != nil {
			return err
		}
		data.FocusStats, err = focusStatsFor(ctx, c, now)
		if err != nil {
			return err
		}
		data.Heatmap, err = activityHeatmap(ctx, c, profile, now)
		if err != nil {
			return err
		}
		for _, row := range logs {
			date := time.UnixMilli(row.AtMs).In(now.Location()).Format(time.DateOnly)
			day := byDate[date]
			if day == nil {
				continue
			}
			day.TotalML += row.AmountMl
			if day == &data.Week[6] {
				data.Records = append(data.Records, logFrom(row))
			}
		}
		for i := range data.Week {
			if profile.CupSizeMl > 0 {
				data.Week[i].Cups = math.Round(float64(data.Week[i].TotalML)/float64(profile.CupSizeMl)*10) / 10
			}
		}
		today := data.Week[6]
		data.Today = TodayStats{
			Date:    today.Date,
			TotalML: today.TotalML,
			Cups:    today.Cups,
			Percent: today.TotalML * 100 / today.GoalML,
		}
		return nil
	})
	return data, err
}
