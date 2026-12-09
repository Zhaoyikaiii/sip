import type { IntakeLog, Meeting, Memo, Settings } from './generated'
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
  globalShortcut: 'Alt+Shift+S',
  rememberPosition: false,
}

export interface Preview {
  meetings: Meeting[]
  memos: Memo[]
  resumeAfter: number
  remainingML: number
  settings: Settings
  records: IntakeLog[]
  goals: Record<string, number>
  pausedOn: string
  dndUntil: number
  baseline: number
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
  return {
    settings: { ...defaults },
    records,
    meetings: [],
    memos: [],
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
        !validate(parsed.settings) &&
        Array.isArray(parsed.records) &&
        parsed.goals
      ) {
        parsed.memos ??= []
        parsed.settings.rememberPosition ??= false
        memory = parsed
        return parsed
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
