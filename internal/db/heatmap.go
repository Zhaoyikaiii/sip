package db

import (
	"context"
	"math"
	"time"

	"sip/ent"
	"sip/ent/focussession"
	"sip/ent/intakelog"
)

const heatmapWeeks = 16

// activityHeatmap returns Monday-aligned daily hydration + focus totals for the
// last 16 weeks up through today (inclusive).
func activityHeatmap(ctx context.Context, c *ent.Client, profile *ent.Setting, now time.Time) ([]ActivityDay, error) {
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	weekday := (int(midnight.Weekday()) + 6) % 7 // Monday = 0 .. Sunday = 6
	thisWeekMon := midnight.AddDate(0, 0, -weekday)
	start := thisWeekMon.AddDate(0, 0, -(heatmapWeeks-1)*7)
	end := midnight.AddDate(0, 0, 1)

	days := make([]ActivityDay, 0, heatmapWeeks*7)
	byDate := make(map[string]int, heatmapWeeks*7)
	for cur := start; !cur.After(midnight); cur = cur.AddDate(0, 0, 1) {
		date := cur.Format(time.DateOnly)
		byDate[date] = len(days)
		days = append(days, ActivityDay{
			Date:        date,
			WaterGoalML: goalForDay(profile.GoalHistory, date),
		})
	}

	waterRows, err := c.IntakeLog.Query().
		Where(intakelog.AtMsGTE(start.UnixMilli()), intakelog.AtMsLT(end.UnixMilli())).
		Select(intakelog.FieldAtMs, intakelog.FieldAmountMl).
		All(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range waterRows {
		date := time.UnixMilli(r.AtMs).In(now.Location()).Format(time.DateOnly)
		if idx, ok := byDate[date]; ok {
			days[idx].WaterML += r.AmountMl
		}
	}

	focusRows, err := c.FocusSession.Query().
		Where(
			focussession.KindEQ("focus"),
			focussession.CompletedEQ(true),
			focussession.EndedAtMsGTE(start.UnixMilli()),
			focussession.EndedAtMsLT(end.UnixMilli()),
		).
		Select(focussession.FieldEndedAtMs, focussession.FieldActualSec).
		All(ctx)
	if err != nil {
		return nil, err
	}
	focusSec := make([]int, len(days))
	for _, r := range focusRows {
		date := time.UnixMilli(r.EndedAtMs).In(now.Location()).Format(time.DateOnly)
		if idx, ok := byDate[date]; ok {
			days[idx].FocusCount++
			focusSec[idx] += r.ActualSec
		}
	}
	for i, sec := range focusSec {
		if sec > 0 {
			days[i].FocusMinutes = max(1, int(math.Round(float64(sec)/60.0)))
		}
	}

	return days, nil
}
