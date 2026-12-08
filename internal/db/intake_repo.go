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
	return IntakeLog{ID: r.ID, At: r.AtMs, CupName: r.CupName, AmountML: r.AmountMl, Half: r.Half}
}

func insertLog(c *ent.Client, r IntakeLog) *ent.IntakeLogCreate {
	return c.IntakeLog.Create().SetID(r.ID).SetAtMs(r.At).
		SetCupName(r.CupName).SetAmountMl(r.AmountML).SetHalf(r.Half)
}

func (s *Store) Log(ctx context.Context, id string, half bool, now time.Time) (IntakeLog, error) {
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
		record = IntakeLog{ID: id, At: now.UnixMilli(), CupName: profile.CupName, AmountML: amount, Half: half}
		return insertLog(c, record).Exec(ctx)
	})
	return record, err
}

func (s *Store) Delete(ctx context.Context, id string) error {
	_, err := s.client.IntakeLog.Delete().Where(intakelog.IDEQ(id)).Exec(ctx)
	return err
}

func (s *Store) Snapshot(ctx context.Context, now time.Time) (Snapshot, error) {
	var data Snapshot
	err := s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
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
			if row.Half {
				day.Cups += 0.5
			} else {
				day.Cups++
			}
			if day == &data.Week[6] {
				data.Records = append(data.Records, logFrom(row))
			}
		}
		today := data.Week[6]
		data.Today = TodayStats{Date: today.Date, TotalML: today.TotalML, Cups: today.Cups, Percent: today.TotalML * 100 / today.GoalML}
		return nil
	})
	return data, err
}
