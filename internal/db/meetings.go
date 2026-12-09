package db

import (
	"context"
	"errors"
	"sip/ent"
	"slices"
	"strings"
	"time"
)

func (s *Store) ChangeMeeting(ctx context.Context, m Meeting, cancel bool, now time.Time) error {
	if strings.TrimSpace(m.ID) == "" || len(m.ID) > 80 {
		return errors.New("invalid meeting ID")
	}
	if !cancel && (m.Start <= 0 || m.End <= m.Start || (m.Lead != 0 && m.Lead != 30 && m.Lead != 60)) {
		return errors.New("invalid meeting time or lead time")
	}
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		meetings := profile.Meetings
		i := slices.IndexFunc(meetings, func(existing Meeting) bool { return existing.ID == m.ID })
		update := profile.Update()
		if i >= 0 {
			previous := meetings[i]
			// Ending an active suppression window through an edit must not release an overdue alert.
			if now.UnixMilli() >= previous.Start-int64(previous.Lead)*60000 && now.UnixMilli() < previous.End {
				update.SetBaselineMs(now.UnixMilli())
			}
			if cancel {
				meetings = slices.Delete(meetings, i, i+1)
			} else {
				meetings[i] = m
			}
		} else if !cancel {
			meetings = append(meetings, m)
		}
		return update.SetMeetings(meetings).Exec(ctx)
	})
}
