package db

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"sip/ent"
	"sip/ent/focussession"
)

func focusSessionFrom(r *ent.FocusSession) FocusSession {
	return FocusSession{
		ID:         r.ID,
		Kind:       r.Kind,
		Label:      r.Label,
		PlannedSec: r.PlannedSec,
		ActualSec:  r.ActualSec,
		Completed:  r.Completed,
		StartedAt:  r.StartedAtMs,
		EndedAt:    r.EndedAtMs,
	}
}

func (s *Store) RecordFocusSession(ctx context.Context, sess FocusSession) (FocusSession, error) {
	if strings.TrimSpace(sess.ID) == "" || len(sess.ID) > 80 {
		return FocusSession{}, errors.New("invalid focus session ID")
	}
	switch sess.Kind {
	case "focus", "short_break", "long_break":
	default:
		return FocusSession{}, errors.New("invalid focus session kind")
	}
	if sess.PlannedSec <= 0 || sess.ActualSec < 0 {
		return FocusSession{}, errors.New("invalid focus session duration")
	}
	label := strings.TrimSpace(sess.Label)
	if utf8.RuneCountInString(label) > 80 {
		label = string([]rune(label)[:80])
	}
	sess.Label = label

	var saved FocusSession
	err := s.transaction(ctx, func(c *ent.Client) error {
		existing, err := c.FocusSession.Get(ctx, sess.ID)
		if err == nil {
			saved = focusSessionFrom(existing)
			return nil
		}
		if !ent.IsNotFound(err) {
			return err
		}
		row, err := c.FocusSession.Create().
			SetID(sess.ID).
			SetKind(sess.Kind).
			SetLabel(sess.Label).
			SetPlannedSec(sess.PlannedSec).
			SetActualSec(sess.ActualSec).
			SetCompleted(sess.Completed).
			SetStartedAtMs(sess.StartedAt).
			SetEndedAtMs(sess.EndedAt).
			Save(ctx)
		if err != nil {
			return err
		}
		saved = focusSessionFrom(row)
		return nil
	})
	return saved, err
}

func (s *Store) DeleteFocusSession(ctx context.Context, id string) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		err := c.FocusSession.DeleteOneID(id).Exec(ctx)
		if ent.IsNotFound(err) {
			return nil
		}
		return err
	})
}

func focusStatsFor(ctx context.Context, c *ent.Client, now time.Time) (FocusStats, error) {
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	start := midnight.AddDate(0, 0, -6)
	end := midnight.AddDate(0, 0, 1)

	week := make([]FocusDaySummary, 7)
	byDate := make(map[string]*FocusDaySummary, 7)
	secByDate := make(map[string]int, 7)
	for i := range week {
		date := start.AddDate(0, 0, i).Format(time.DateOnly)
		week[i] = FocusDaySummary{Date: date}
		byDate[date] = &week[i]
	}

	rows, err := c.FocusSession.Query().
		Where(
			focussession.KindEQ("focus"),
			focussession.CompletedEQ(true),
			focussession.EndedAtMsGTE(start.UnixMilli()),
			focussession.EndedAtMsLT(end.UnixMilli()),
		).
		Order(ent.Desc(focussession.FieldEndedAtMs), ent.Desc(focussession.FieldID)).
		All(ctx)
	if err != nil {
		return FocusStats{}, err
	}

	todaySessions := make([]FocusSession, 0)
	todayKey := week[6].Date
	for _, r := range rows {
		date := time.UnixMilli(r.EndedAtMs).In(now.Location()).Format(time.DateOnly)
		day := byDate[date]
		if day == nil {
			continue
		}
		day.CompletedCount++
		secByDate[date] += r.ActualSec
		if date == todayKey {
			todaySessions = append(todaySessions, focusSessionFrom(r))
		}
	}
	for i := range week {
		if sec := secByDate[week[i].Date]; sec > 0 {
			week[i].TotalMinutes = max(1, int(math.Round(float64(sec)/60.0)))
		}
	}

	return FocusStats{
		TodayCount:    week[6].CompletedCount,
		TodayMinutes:  week[6].TotalMinutes,
		Week:          week,
		TodaySessions: todaySessions,
	}, nil
}
