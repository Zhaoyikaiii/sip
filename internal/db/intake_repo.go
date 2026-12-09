package db

import (
	"context"
	"errors"
	"strings"
	"time"

	"sip/ent"
	"sip/ent/intakelog"
)

func logFrom(r *ent.IntakeLog) IntakeLog {
	return IntakeLog{ID: r.ID, At: r.AtMs, CupName: r.CupName, AmountML: r.AmountMl, Half: r.Half, Sips: r.Sips, CustomCups: r.CustomCups}
}

func insertLog(c *ent.Client, r IntakeLog) *ent.IntakeLogCreate {
	return c.IntakeLog.Create().SetID(r.ID).SetAtMs(r.At).
		SetCupName(r.CupName).SetAmountMl(r.AmountML).SetHalf(r.Half).SetSips(r.Sips).SetCustomCups(r.CustomCups)
}

func (s *Store) Log(ctx context.Context, id string, half bool, now time.Time) (IntakeLog, error) {
	return s.log(ctx, id, half, 0, 0, now)
}

func (s *Store) LogSips(ctx context.Context, id string, count int, now time.Time) (IntakeLog, error) {
	if count != 1 && count != 2 {
		return IntakeLog{}, errors.New("choose one or two sips")
	}
	return s.log(ctx, id, false, count, 0, now)
}

func (s *Store) LogAmount(ctx context.Context, id string, amount int, now time.Time) (IntakeLog, error) {
	if amount < 1 || amount > 5000 {
		return IntakeLog{}, errors.New("amount must be 1 to 5000 ml")
	}
	return s.log(ctx, id, false, 0, amount, now)
}

func (s *Store) log(ctx context.Context, id string, half bool, sips, custom int, now time.Time) (IntakeLog, error) {
	var record IntakeLog
	if strings.TrimSpace(id) == "" || len(id) > 80 {
		return record, errors.New("invalid intake ID")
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
		amount := profile.CupSizeMl
		if half {
			amount = (amount + 1) / 2
		}
		if sips > 0 {
			amount = 0
		}
		record = IntakeLog{Sips: sips, ID: id, At: now.UnixMilli(), CupName: profile.CupName, AmountML: amount, Half: half}
		if custom > 0 {
			record.AmountML = custom
			record.CustomCups = float64(custom) / float64(profile.CupSizeMl)
		}
		// Keep the signed balance internally. Clamping each write would add phantom
		// water if an older entry is removed after several drinks emptied the cup.
		if profile.CupRevision > 0 && record.AmountML > 0 {
			if err := profile.Update().AddRemainingMl(-record.AmountML).Exec(ctx); err != nil {
				return err
			}
		}
		return insertLog(c, record).SetCupRevision(profile.CupRevision).Exec(ctx)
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
		if row.AmountMl > 0 && p.CupRevision > 0 && row.CupRevision == p.CupRevision {
			if err := p.Update().SetRemainingMl(min(p.CupSizeMl, p.RemainingMl+row.AmountMl)).Exec(ctx); err != nil {
				return err
			}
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
		data.Cup.RemainingML = -1
		if profile.CupRevision > 0 {
			data.Cup.RemainingML = max(0, profile.RemainingMl)
		}
		data.Cup.Unconfirmed, err = c.IntakeLog.Query().Where(intakelog.CupRevisionEQ(profile.CupRevision), intakelog.SipsGT(0)).Exist(ctx)
		if err != nil {
			return err
		}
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
		for _, row := range logs {
			date := time.UnixMilli(row.AtMs).In(now.Location()).Format(time.DateOnly)
			day := byDate[date]
			if day == nil {
				continue
			}
			day.TotalML += row.AmountMl
			day.Sips += row.Sips
			if row.CustomCups > 0 {
				day.Cups += row.CustomCups
			} else if row.Half {
				day.Cups += 0.5
			} else if row.Sips == 0 {
				day.Cups++
			}
			if day == &data.Week[6] {
				data.Records = append(data.Records, logFrom(row))
			}
		}
		today := data.Week[6]
		data.Today = TodayStats{Date: today.Date, TotalML: today.TotalML, Cups: today.Cups, Sips: today.Sips, Percent: today.TotalML * 100 / today.GoalML}
		return nil
	})
	return data, err
}
