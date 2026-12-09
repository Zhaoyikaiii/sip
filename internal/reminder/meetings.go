package reminder

import (
	"time"

	"sip/internal/db"
)

type meetingCheck struct {
	active  *db.Meeting
	pre     *db.Meeting
	preFrom int64
}

func inspectMeetings(at int64, preMinutes int, meetings []db.Meeting) meetingCheck {
	var res meetingCheck
	preMs := int64(preMinutes) * 60_000
	for i := range meetings {
		m := meetings[i]
		if at >= m.Start && at < m.End {
			if res.active == nil || m.End > res.active.End {
				cp := m
				res.active = &cp
			}
			continue
		}
		if preMs > 0 && at >= m.Start-preMs && at < m.Start {
			if res.pre == nil || m.Start < res.pre.Start {
				cp := m
				res.pre = &cp
				res.preFrom = m.Start - preMs
			}
		}
	}
	return res
}

// NextMeetingBoundary returns the next meeting start so an in-flight permission
// prompt cannot deliver a stale alert after a meeting begins.
func NextMeetingBoundary(now time.Time, meetings []db.Meeting) time.Time {
	var next int64
	at := now.UnixMilli()
	for _, m := range meetings {
		if m.Start > at && (next == 0 || m.Start < next) {
			next = m.Start
		}
	}
	if next == 0 {
		return time.Time{}
	}
	return time.UnixMilli(next)
}

func firstSlot(due, floor, interval int64) int64 {
	if due >= floor {
		return due
	}
	return due + (1+(floor-due-1)/interval)*interval
}

func nextMeetingAwareSlot(anchor, segmentEnd, interval, floor int64, preMinutes int, meetings []db.Meeting) int64 {
	due := firstSlot(anchor+interval, floor, interval)
	preMs := int64(preMinutes) * 60_000
	for due < segmentEnd {
		var blockedUntil int64
		for _, m := range meetings {
			winStart := m.Start - preMs
			if due >= winStart && due < m.End {
				blockedUntil = max(blockedUntil, m.End)
			}
		}
		if blockedUntil == 0 {
			return due
		}
		due = firstSlot(due, blockedUntil+1, interval)
	}
	return 0
}
