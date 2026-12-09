package reminder

import (
	"time"

	"sip/internal/db"
)

// A window starts at its exact local booking instant and excludes its end.
// A meeting in progress or any overlapping silent preference vetoes delivery.
type meetingPhase struct {
	mode       string
	leadStart  int64
	quietUntil int64
}

func phaseAt(at int64, state db.Timing) (p meetingPhase) {
	for _, m := range state.Meetings {
		start := m.LeadStart()
		if at < start || at >= m.End {
			continue
		}
		if at >= m.Start {
			p.mode = "meeting"
			p.quietUntil = max(p.quietUntil, m.End)
			continue
		}
		if p.mode == "" {
			p.mode = "pre_meeting"
		}
		p.leadStart = max(p.leadStart, start)
		if !m.KeepOne || m.SipSent || (state.LastAlert >= start && state.LastAlert < m.Start) {
			p.quietUntil = max(p.quietUntil, m.End)
		}
	}
	return p
}

// An outstanding system authorization request must not deliver the old alert
// once the next meeting preference takes effect.
func NextMeetingBoundary(now time.Time, meetings []db.Meeting) time.Time {
	var next int64
	for _, m := range meetings {
		for _, at := range []int64{m.LeadStart(), m.Start} {
			if at > now.UnixMilli() && (next == 0 || at < next) {
				next = at
			}
		}
	}
	if next == 0 {
		return time.Time{}
	}
	return time.UnixMilli(next)
}

// Keep the ordinary interval's phase when skipping missed slots. Opening a
// lead window never creates an extra reminder at its leading edge.
func firstSlot(due, floor, interval int64) int64 {
	if due >= floor {
		return due
	}
	return due + (1+(floor-due-1)/interval)*interval
}

func nextMeetingAwareSlot(anchor, segmentEnd, interval, floor int64, state db.Timing) int64 {
	due := firstSlot(anchor+interval, floor, interval)
	for due < segmentEnd {
		resume := phaseAt(due, state).quietUntil
		for _, m := range state.Meetings {
			if due == m.End {
				resume = max(resume, m.End)
			}
		}
		if resume == 0 {
			return due
		}
		due = firstSlot(due, resume+1, interval)
	}
	return 0
}
