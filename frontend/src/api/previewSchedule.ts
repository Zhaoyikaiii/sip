import type { Meeting, Settings, Status } from './generated'
import { dayOffset, localDay } from '../lib/format'

function span(day: Date, from: string, to: string): [number, number] {
  const at = (date: Date, time: string) => +new Date(localDay(date) + 'T' + time)
  return [at(day, from), at(to <= from ? dayOffset(day, 1) : day, to)]
}

export const leadStart = (m: Meeting) => m.start - m.lead * 60000

export function meetingPhase(at: number, meetings: Meeting[], lastAlert: number) {
  let mode = '', floor = 0, quietUntil = 0
  for (const m of meetings) {
    const from = leadStart(m)
    if (at < from || at >= m.end) continue
    if (at >= m.start) {
      mode = 'meeting'
      quietUntil = Math.max(quietUntil, m.end)
    } else {
      mode ||= 'pre_meeting'
      floor = Math.max(floor, from)
      if (!m.keepOne || m.sipSent || (lastAlert >= from && lastAlert < m.start)) {
        quietUntil = Math.max(quietUntil, m.end)
      }
    }
  }
  return { mode, floor, quietUntil }
}

function firstSlot(due: number, floor: number, interval: number) {
  return due + Math.max(0, Math.ceil((floor - due) / interval)) * interval
}

export function getStatus(
  s: Settings,
  paused: boolean,
  dndUntil: number,
  goalMet: boolean,
  last: number,
  now: Date,
  meetings: Meeting[],
  lastAlert: number,
  resumeAfter: number,
): Status {
  const quiet = (mode: string): Status => ({
    mode,
    minutes: 0,
    nextAt: 0,
    dndMinutes: 0,
    dndUntil: 0,
  })
  if (!s.reminderEnabled) return quiet('disabled')
  if (paused) return quiet('paused')
  if (dndUntil > +now) {
    return {
      mode: 'dnd',
      minutes: 0,
      nextAt: 0,
      dndMinutes: Math.max(1, Math.ceil((dndUntil - +now) / 60000)),
      dndUntil,
    }
  }
  if (s.quietWhenGoalMet && goalMet) return quiet('goal_met')

  const phase = meetingPhase(+now, meetings, lastAlert)
  if (phase.quietUntil) return quiet(phase.mode)
  const lastEnd = meetings.reduce((end, m) => m.end <= +now ? Math.max(end, m.end) : end, resumeAfter)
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
    if (start <= +now && +now < end) {
      working = true
      if (!active.some(([a, b]) => a <= +now && +now < b)) return quiet('lunch')
    }
    if (!working) continue
    for (const [a, b] of active) {
      if (b <= +now) continue
      const expiredDnd = dndUntil > 0 && dndUntil <= +now ? dndUntil : 0
      const anchor = Math.max(a, last > +now ? 0 : last, expiredDnd)
      const interval = s.intervalMinutes * 60000
      let floor = phase.floor
      if (lastEnd > 0 && lastEnd >= anchor && lastEnd <= +now) floor = Math.max(floor, lastEnd + 1)
      if (floor) floor = Math.max(floor, +now - 15000 + 1)
      let due = firstSlot(anchor + interval, floor, interval)
      while (due < b) {
        let resume = meetingPhase(due, meetings, lastAlert).quietUntil
        if (meetings.some(m => m.end === due)) resume = Math.max(resume, due)
        if (!resume) break
        due = firstSlot(due, resume + 1, interval)
      }
      if (due < b) {
        return {
          mode: phase.mode || 'active',
          minutes: Math.max(0, Math.ceil((due - +now) / 60000)),
          nextAt: due,
          dndMinutes: 0,
          dndUntil: 0,
        }
      }
    }
  }
  return quiet(working ? 'active' : 'off')
}
