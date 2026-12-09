import type { Meeting, Settings, Status } from './generated'
import { dayOffset, localDay } from '../lib/format'

function span(day: Date, from: string, to: string): [number, number] {
  const at = (date: Date, time: string) => +new Date(localDay(date) + 'T' + time)
  return [at(day, from), at(to <= from ? dayOffset(day, 1) : day, to)]
}

function firstSlot(due: number, floor: number, interval: number) {
  return due + Math.max(0, Math.ceil((floor - due) / interval)) * interval
}

export function inspectMeetings(at: number, preMinutes: number, meetings: Meeting[]) {
  const preMs = preMinutes * 60000
  let active: Meeting | undefined
  let pre: Meeting | undefined
  for (const m of meetings) {
    if (at >= m.start && at < m.end) {
      if (!active || m.end > active.end) active = m
      continue
    }
    if (preMs > 0 && at >= m.start - preMs && at < m.start) {
      if (!pre || m.start < pre.start) pre = m
    }
  }
  return { active, pre }
}

export function getStatus(
  s: Settings,
  paused: boolean,
  dndUntil: number,
  goalMet: boolean,
  last: number,
  now: Date,
  meetings: Meeting[],
  resumeAfter: number,
  focusEndsAt = 0,
): Status {
  const quiet = (mode: string, extra?: Partial<Status>): Status => ({
    mode,
    minutes: 0,
    nextAt: 0,
    dndMinutes: 0,
    dndUntil: 0,
    ...extra,
  })
  if (!s.reminderEnabled) return quiet('disabled')
  if (paused) return quiet('paused')
  if (dndUntil > +now) {
    return quiet('dnd', {
      dndMinutes: Math.max(1, Math.ceil((dndUntil - +now) / 60000)),
      dndUntil,
    })
  }
  if (s.focusQuietHydration && focusEndsAt > +now) {
    return quiet('focus', {
      minutes: Math.max(1, Math.ceil((focusEndsAt - +now) / 60000)),
      nextAt: focusEndsAt,
    })
  }
  if (s.quietWhenGoalMet && goalMet) return quiet('goal_met')

  const at = +now
  const { active: inMeeting, pre } = inspectMeetings(at, s.preMeetingMinutes, meetings)
  if (inMeeting) {
    return quiet('meeting', {
      meetingId: inMeeting.id,
      meetingTitle: inMeeting.title,
      meetingStart: inMeeting.start,
      meetingEnd: inMeeting.end,
    })
  }
  if (pre) {
    return quiet('pre_meeting', {
      meetingId: pre.id,
      meetingTitle: pre.title,
      meetingStart: pre.start,
      meetingEnd: pre.end,
      nextAt: pre.reminded ? 0 : at,
    })
  }

  const lastEnd = meetings.reduce((end, m) => (m.end <= at ? Math.max(end, m.end) : end), resumeAfter)
  const preMs = s.preMeetingMinutes * 60000
  let working = false
  for (let offset = -1; offset <= 7; offset++) {
    if (offset > 0 && !working) break
    const day = dayOffset(now, offset)
    if (!(s.workdaysMask & (1 << ((day.getDay() + 6) % 7)))) continue
    const [start, end] = span(day, s.workStart, s.workEnd)
    let active: [number, number][] = [[start, end]]
    if (s.lunchEnabled) {
      for (const d of [-1, 0, 1]) {
        const [a, b] = span(dayOffset(day, d), s.lunchStart, s.lunchEnd)
        active = active.flatMap(([l, r]): [number, number][] =>
          b <= l || a >= r
            ? [[l, r]]
            : [
                ...(a > l ? [[l, a] as [number, number]] : []),
                ...(b < r ? [[b, r] as [number, number]] : []),
              ],
        )
      }
    }
    if (start <= at && at < end) {
      working = true
      if (!active.some(([a, b]) => a <= at && at < b)) return quiet('lunch')
    }
    if (!working) continue
    for (const [a, b] of active) {
      if (b <= at) continue
      const expiredDnd = dndUntil > 0 && dndUntil <= at ? dndUntil : 0
      const anchor = Math.max(a, last > at ? 0 : last, expiredDnd)
      const interval = s.intervalMinutes * 60000
      let floor = 0
      if (lastEnd > 0 && lastEnd >= anchor && lastEnd <= at) {
        floor = Math.max(lastEnd + 1, at - 15000 + 1)
      }
      let due = firstSlot(anchor + interval, floor, interval)
      while (due < b) {
        let blocked = 0
        for (const m of meetings) {
          if (due >= m.start - preMs && due < m.end) blocked = Math.max(blocked, m.end)
        }
        if (!blocked) break
        due = firstSlot(due, blocked + 1, interval)
      }
      if (due < b) {
        return quiet('active', {
          minutes: Math.max(0, Math.ceil((due - at) / 60000)),
          nextAt: due,
        })
      }
    }
  }
  return quiet(working ? 'active' : 'off')
}
