package db

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"sip/ent"
)

func (s *Store) SaveMeeting(ctx context.Context, m Meeting, now time.Time) error {
	if strings.TrimSpace(m.ID) == "" || len(m.ID) > 80 {
		return errors.New("invalid meeting ID")
	}
	m.Title = strings.TrimSpace(m.Title)
	if utf8.RuneCountInString(m.Title) > 60 {
		return errors.New("meeting title must be at most 60 characters")
	}
	if m.Start <= 0 || m.End <= m.Start {
		return errors.New("invalid meeting time")
	}
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		cutoff := now.Add(-24 * time.Hour).UnixMilli()
		meetings := make([]Meeting, 0, len(profile.Meetings)+1)
		updated := false
		at := now.UnixMilli()
		update := profile.Update()

		for _, existing := range profile.Meetings {
			if existing.ID == m.ID {
				updated = true
				// Preserve reminded state only if the start time didn't change.
				if existing.Start == m.Start {
					m.Reminded = existing.Reminded
				}
				if at >= existing.Start && at < existing.End && (at < m.Start || at >= m.End) {
					update.SetMeetingResumeMs(max(profile.MeetingResumeMs, at))
				}
				meetings = append(meetings, m)
				continue
			}
			if existing.End > cutoff {
				meetings = append(meetings, existing)
			}
		}
		if !updated {
			meetings = append(meetings, m)
		}
		slices.SortFunc(meetings, func(a, b Meeting) int {
			if a.Start < b.Start {
				return -1
			}
			if a.Start > b.Start {
				return 1
			}
			return strings.Compare(a.ID, b.ID)
		})
		return update.SetMeetings(meetings).Exec(ctx)
	})
}

func (s *Store) DeleteMeeting(ctx context.Context, id string, now time.Time) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("invalid meeting ID")
	}
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		i := slices.IndexFunc(profile.Meetings, func(m Meeting) bool { return m.ID == id })
		if i < 0 {
			return nil
		}
		removed := profile.Meetings[i]
		meetings := slices.Delete(append([]Meeting(nil), profile.Meetings...), i, i+1)
		update := profile.Update().SetMeetings(meetings)
		at := now.UnixMilli()
		// Ending an active meeting must not release an overdue reminder immediately.
		if at >= removed.Start && at < removed.End {
			update.SetMeetingResumeMs(max(profile.MeetingResumeMs, at)).SetBaselineMs(max(profile.BaselineMs, at))
		}
		return update.Exec(ctx)
	})
}
