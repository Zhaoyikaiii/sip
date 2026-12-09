package db

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"sip/ent"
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
		m.SipSent = profile.LastAlertMs >= m.LeadStart() && profile.LastAlertMs < m.Start
		if i >= 0 {
			previous := meetings[i]
			m.SipSent = m.SipSent || previous.SipSent
			// Ending an active suppression window through an edit must not release an overdue alert.
			if previous == m && !cancel {
				return nil
			}
			if now.UnixMilli() >= previous.LeadStart() && now.UnixMilli() < previous.End &&
				(cancel || now.UnixMilli() < m.LeadStart() || now.UnixMilli() >= m.End) {
				update.SetMeetingResumeMs(now.UnixMilli())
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
