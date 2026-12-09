// Package reminder evaluates local wall-clock schedules. Every interval is
// half-open: work starts at 09:30, and has already ended at 18:30.
package reminder

import (
	"math"
	"strconv"
	"time"

	"sip/internal/db"
)

type Status struct {
	Mode       string `json:"mode"`
	Minutes    int    `json:"minutes"`
	NextAt     int64  `json:"nextAt"`
	DNDMinutes int    `json:"dndMinutes"`
	DNDUntil   int64  `json:"dndUntil"`
}

type span struct{ start, end time.Time }

func (s span) contains(t time.Time) bool { return !t.Before(s.start) && t.Before(s.end) }

func clockOn(day time.Time, hhmm string) time.Time {
	h, _ := strconv.Atoi(hhmm[:2])
	m, _ := strconv.Atoi(hhmm[3:])
	return time.Date(day.Year(), day.Month(), day.Day(), h, m, 0, 0, day.Location())
}

func window(day time.Time, from, to string) span {
	endDay := day
	if to <= from {
		endDay = day.AddDate(0, 0, 1)
	}
	return span{clockOn(day, from), clockOn(endDay, to)}
}

// A night shift belongs to the weekday on which it starts. Subtract all
// overlapping lunch windows, including a break that crosses midnight.
func workSpans(day time.Time, prefs db.Settings) (span, []span) {
	weekday := (int(day.Weekday()) + 6) % 7
	if prefs.WorkdaysMask&(1<<weekday) == 0 {
		return span{}, nil
	}
	work := window(day, prefs.WorkStart, prefs.WorkEnd)
	if !prefs.LunchEnabled {
		return work, []span{work}
	}
	var active []span
	start := work.start
	for offset := -1; offset <= 1; offset++ {
		lunch := window(day.AddDate(0, 0, offset), prefs.LunchStart, prefs.LunchEnd)
		if !lunch.end.After(start) || !lunch.start.Before(work.end) {
			continue
		}
		if lunch.start.After(start) {
			active = append(active, span{start, lunch.start})
		}
		start = lunch.end
	}
	if start.Before(work.end) {
		active = append(active, span{start, work.end})
	}
	return work, active
}

func Evaluate(now time.Time, prefs db.Settings, state db.Timing, goalMet bool) Status {
	if !prefs.ReminderEnabled {
		return Status{Mode: "disabled"}
	}
	if state.PausedOn == now.Format(time.DateOnly) {
		return Status{Mode: "paused"}
	}
	if state.DNDUntil.After(now) {
		mins := max(1, int(math.Ceil(state.DNDUntil.Sub(now).Minutes())))
		return Status{Mode: "dnd", DNDMinutes: mins, DNDUntil: state.DNDUntil.UnixMilli()}
	}
	if prefs.QuietWhenGoalMet && goalMet {
		return Status{Mode: "goal_met"}
	}
	phase := phaseAt(now.UnixMilli(), state)
	if phase.quietUntil > 0 {
		return Status{Mode: phase.mode}
	}
	mode := "active"
	if phase.mode != "" {
		mode = phase.mode
	}
	lastMeetingEnd := state.ResumeAfter
	for _, m := range state.Meetings {
		if m.End <= now.UnixMilli() {
			lastMeetingEnd = max(lastMeetingEnd, m.End)
		}
	}
	interval := int64(prefs.IntervalMinutes) * 60_000
	working := false
	// Look ahead one schedule cycle so the countdown respects upcoming
	// breaks, weekends and shifts shorter than the reminder interval.
	for offset := -1; offset <= 7; offset++ {
		work, active := workSpans(now.AddDate(0, 0, offset), prefs)
		if offset > 0 && !working {
			break
		}
		if work.contains(now) {
			working = true
			inBreak := true
			for _, segment := range active {
				if segment.contains(now) {
					inBreak = false
					break
				}
			}
			if inBreak {
				return Status{Mode: "lunch"}
			}
		}
		if !working {
			continue
		}
		for _, segment := range active {
			if !segment.end.After(now) {
				continue
			}
			anchor := segment.start
			if state.LastActivity.After(anchor) && !state.LastActivity.After(now) {
				anchor = state.LastActivity
			}
			// When a timed DND ends, start a fresh interval from DND expiry.
			if !state.DNDUntil.IsZero() && state.DNDUntil.After(anchor) && !state.DNDUntil.After(now) {
				anchor = state.DNDUntil
			}
			base, floor := anchor.UnixMilli(), phase.leadStart
			if lastMeetingEnd > 0 && lastMeetingEnd >= base && lastMeetingEnd <= now.UnixMilli() {
				floor = max(floor, lastMeetingEnd+1)
			}
			if floor > 0 {
				// Allow normal timer jitter, but skip missed slots on wake.
				floor = max(floor, now.Add(-pollInterval).UnixMilli()+1)
			}
			due := nextMeetingAwareSlot(base, segment.end.UnixMilli(), interval, floor, state)
			if due != 0 {
				minutes := max(0, int(math.Ceil(time.UnixMilli(due).Sub(now).Minutes())))
				return Status{Mode: mode, Minutes: minutes, NextAt: due}
			}
		}
	}
	if working {
		return Status{Mode: "active"} // No active block is long enough.
	}
	return Status{Mode: "off"}
}

func (s Status) Due(now time.Time) bool {
	return (s.Mode == "active" || s.Mode == "pre_meeting") && s.NextAt != 0 && s.NextAt <= now.UnixMilli()
}
