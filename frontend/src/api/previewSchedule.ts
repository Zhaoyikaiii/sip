import type { Settings, Status } from './generated'
import { dayOffset, localDay } from '../lib/format'

function span(day: Date, from: string, to: string): [number, number] {
  const at = (date: Date, time: string) => +new Date(localDay(date) + 'T' + time)
  return [at(day, from), at(to <= from ? dayOffset(day, 1) : day, to)]
}

export function getStatus(s: Settings, paused: boolean, last: number, now: Date): Status {
  const quiet = (mode: string) => ({ mode, minutes: 0, nextAt: 0 })
  if (!s.reminderEnabled) return quiet('disabled')
  if (paused) return quiet('paused')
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
      const due = Math.max(a, last > +now ? 0 : last) + s.intervalMinutes * 60000
      if (due < b)
        return {
          mode: 'active',
          minutes: Math.max(0, Math.ceil((due - +now) / 60000)),
          nextAt: due,
        }
    }
  }
  return quiet(working ? 'active' : 'off')
}
