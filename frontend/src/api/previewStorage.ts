import type { IntakeLog, Meeting, Settings } from './generated'
import { dayOffset } from '../lib/format'
import { validate } from '../lib/validation'

const key = 'sip.preview.v1'
const defaults: Settings = {
  language: 'en',
  cupName: 'Tumbler',
  cupSizeML: 350,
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
}
interface Preview {
  meetings: Meeting[]
  lastAlert: number
  resumeAfter: number
  hasLevel: boolean
  remainingML: number
  deductions: Record<string, number>
  settings: Settings
  records: IntakeLog[]
  goals: Record<string, number>
  pausedOn: string
  dndUntil: number
  baseline: number
}
let memory: Preview | undefined
let memoryOnly = false

// Only the browser preview starts with example records. The native repository starts empty.
function seed(): Preview {
  const now = new Date()
  const records: IntakeLog[] = []
  const counts = [5, 6, 4, 0, 7, 6, 3]
  counts.forEach((count, i) => {
    const day = dayOffset(now, i - 6)
    for (let j = 0; j < count; j++) {
      const at = new Date(day)
      at.setHours(9 + j, 15 + j * 3)
      // Keep samples on today's date and in the past even on a midnight launch.
      const time = i === 6 ? Math.max(+day, Math.min(+at, +now - (count - j) * 60000)) : +at
      records.push({
        id: `sample-${i}-${j}`,
        at: time,
        cupName: defaults.cupName,
        amountML: 350,
        half: false, sips: 0, customCups: 0,
      })
    }
  })
  return {
    settings: { ...defaults },
    records,
    meetings: [],
    remainingML: -1,
    deductions: {},
    hasLevel: false,
    resumeAfter: 0,
    lastAlert: 0,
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
        parsed.settings.quietWhenGoalMet ??= true
        parsed.dndUntil ??= 0
        parsed.meetings ??= []
        parsed.lastAlert ??= 0
        parsed.remainingML ??= -1
        parsed.deductions ??= {}
        parsed.hasLevel ??= parsed.remainingML >= 0
        parsed.resumeAfter ??= 0
        for (const record of parsed.records) {
          record.sips ??= 0
          record.customCups ??= 0
        }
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
