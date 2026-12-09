import type { FocusSession, FocusState, IntakeLog, Meeting, Memo, Settings } from './generated'
import { dayOffset } from '../lib/format'
import { validate } from '../lib/validation'

const key = 'sip.preview.v2'
const defaults: Settings = {
  language: 'en',
  cupName: 'Tumbler',
  cupSizeML: 350,
  sipSizeML: 50,
  dailyGoalML: 2000,
  workStart: '09:30',
  workEnd: '18:30',
  workdaysMask: 31,
  lunchEnabled: true,
  lunchStart: '12:00',
  lunchEnd: '13:30',
  reminderEnabled: true,
  intervalMinutes: 40,
  popupOnRemind: false,
  quietWhenGoalMet: true,
  preMeetingMinutes: 15,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  focusCycles: 4,
  focusQuietHydration: true,
  focusDrinkOnBreak: true,
  globalShortcut: 'Alt+Shift+S',
  rememberPosition: false,
}

export interface Preview {
  meetings: Meeting[]
  memos: Memo[]
  focus: FocusState
  focusSessions: FocusSession[]
  resumeAfter: number
  remainingML: number
  settings: Settings
  records: IntakeLog[]
  goals: Record<string, number>
  pausedOn: string
  dndUntil: number
  baseline: number
}

export function defaultFocusState(s: Settings = defaults, now = Date.now()): FocusState {
  const dur = Math.max(1, s.focusMinutes || 25) * 60
  return {
    phase: 'idle',
    status: 'idle',
    durationSec: dur,
    remainingSec: dur,
    startedAt: 0,
    endsAt: 0,
    syncedAt: now,
    cycle: 1,
    cyclesBeforeLong: Math.max(1, s.focusCycles || 4),
  }
}

let memory: Preview | undefined
let memoryOnly = false

function seed(): Preview {
  const now = new Date()
  const records: IntakeLog[] = []
  const counts = [5, 6, 4, 0, 7, 6, 3]
  counts.forEach((count, i) => {
    const day = dayOffset(now, i - 6)
    for (let j = 0; j < count; j++) {
      const at = new Date(day)
      at.setHours(9 + j, 15 + j * 3)
      const time = i === 6 ? Math.max(+day, Math.min(+at, +now - (count - j) * 60000)) : +at
      records.push({
        id: `sample-${i}-${j}`,
        at: time,
        cupName: defaults.cupName,
        kind: 'cup',
        amountML: 350,
      })
    }
  })
  const focusSessions: FocusSession[] = []
  const focusCounts = [3, 4, 2, 1, 5, 3, 2]
  const sampleLabels = ['Deep work', 'Code review', 'Design spec', 'Bug triage']
  focusCounts.forEach((count, i) => {
    const day = dayOffset(now, i - 6)
    for (let j = 0; j < count; j++) {
      const end = new Date(day)
      end.setHours(10 + j * 2, 25)
      const endedAt = i === 6 ? Math.max(+day + 1500_000, Math.min(+end, +now - (count - j) * 300_000)) : +end
      focusSessions.push({
        id: `sample-focus-${i}-${j}`,
        kind: 'focus',
        label: sampleLabels[(i + j) % sampleLabels.length],
        plannedSec: 1500,
        actualSec: 1500,
        completed: true,
        startedAt: endedAt - 1500_000,
        endedAt,
      })
    }
  })
  // Seed earlier weeks (days -7..-90) so the 16-week browser preview heatmap feels alive.
  for (let d = 7; d <= 90; d++) {
    const day = dayOffset(now, -d)
    const dow = day.getDay()
    if (dow === 0 && d % 3 !== 0) continue
    const wCups = (d * 3 + dow) % 7
    if (wCups > 0) {
      const at = new Date(day)
      at.setHours(14, 0)
      records.push({
        id: `sample-hist-w-${d}`,
        at: +at,
        cupName: defaults.cupName,
        kind: 'custom',
        amountML: wCups * 350,
      })
    }
    const fCount = (d + dow * 2) % 5
    for (let j = 0; j < fCount; j++) {
      const end = new Date(day)
      end.setHours(10 + j, 30)
      focusSessions.push({
        id: `sample-hist-f-${d}-${j}`,
        kind: 'focus',
        label: sampleLabels[(d + j) % sampleLabels.length],
        plannedSec: 1500,
        actualSec: 1500,
        completed: true,
        startedAt: +end - 1500_000,
        endedAt: +end,
      })
    }
  }
  return {
    settings: { ...defaults },
    records,
    meetings: [],
    memos: [],
    focus: defaultFocusState(defaults, +now),
    focusSessions,
    remainingML: defaults.cupSizeML,
    resumeAfter: 0,
    goals: { '0001-01-01': 2000 },
    pausedOn: '',
    dndUntil: 0,
    baseline: +now,
  }
}

export function write(data: Preview) {
  memory = data
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    memoryOnly = true
  }
}

export function read(): Preview {
  if (memoryOnly && memory) return memory
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed: Preview = JSON.parse(raw)
      if (
        parsed.settings &&
        Array.isArray(parsed.records) &&
        parsed.goals
      ) {
        parsed.settings.focusMinutes ??= defaults.focusMinutes
        parsed.settings.shortBreakMinutes ??= defaults.shortBreakMinutes
        parsed.settings.longBreakMinutes ??= defaults.longBreakMinutes
        parsed.settings.focusCycles ??= defaults.focusCycles
        parsed.settings.focusQuietHydration ??= defaults.focusQuietHydration
        parsed.settings.focusDrinkOnBreak ??= defaults.focusDrinkOnBreak
        parsed.settings.rememberPosition ??= false
        if (!validate(parsed.settings)) {
          parsed.memos ??= []
          parsed.focus ??= defaultFocusState(parsed.settings)
          parsed.focusSessions ??= []
          memory = parsed
          return parsed
        }
      }
    }
  } catch {
    if (memory) return memory
  }
  const data = seed()
  write(data)
  return data
}

export function subscribePreview(fn: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      memory = undefined
      fn()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}
