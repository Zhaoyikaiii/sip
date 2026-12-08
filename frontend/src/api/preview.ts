import type { DailySummary, Dashboard, IntakeLog, Settings } from './generated'
import { dayOffset, localDay } from '../lib/format'
import { validate } from '../lib/validation'
import { isLocale } from '../i18n/types'
import { getStatus } from './previewSchedule'
import { read, write } from './previewStorage'

export const preview = {
  async getDashboard(): Promise<Dashboard> {
    const d = read(),
      now = new Date(),
      day = localDay(now)
    const week = Array.from({ length: 7 }, (_, i): DailySummary => {
      const date = localDay(dayOffset(now, i - 6))
      const goal = Object.keys(d.goals)
        .filter((k) => k <= date)
        .sort()
        .pop()!
      return { date, goalML: d.goals[goal], totalML: 0, cups: 0 }
    })
    const byDate = new Map(week.map((w) => [w.date, w]))
    const records: IntakeLog[] = []
    let last = d.baseline <= +now ? d.baseline : 0
    for (const r of d.records) {
      const date = localDay(new Date(r.at))
      const summary = byDate.get(date)
      if (summary) {
        summary.totalML += r.amountML
        summary.cups += r.half ? 0.5 : 1
      }
      if (date === day) records.push(r)
      if (r.at <= +now) last = Math.max(last, r.at)
    }
    records.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
    const { totalML, cups, goalML } = week[6]
    const pausedToday = d.pausedOn === day || d.dndUntil > +now
    const goalMet = totalML >= goalML
    let status = getStatus(d.settings, d.pausedOn === day, d.dndUntil, goalMet, last, now)
    if (status.nextAt && status.nextAt <= +now) {
      write({ ...d, baseline: +now })
      status = getStatus(d.settings, d.pausedOn === day, d.dndUntil, goalMet, +now, now)
    }
    return {
      settings: d.settings,
      week,
      records,
      today: { date: day, totalML, cups, percent: Math.floor((totalML * 100) / goalML) },
      status,
      pausedToday,
    }
  },
  async logIntake(id: string, half: boolean): Promise<IntakeLog> {
    const d = read()
    const existing = d.records.find((r) => r.id === id)
    if (existing) return existing
    const { cupName, cupSizeML } = d.settings
    const r = {
      id,
      at: Date.now(),
      cupName,
      amountML: half ? Math.ceil(cupSizeML / 2) : cupSizeML,
      half,
    }
    write({ ...d, records: [...d.records, r] })
    return r
  },
  async deleteIntake(id: string) {
    const d = read()
    write({ ...d, records: d.records.filter((r) => r.id !== id) })
  },
  async saveSettings(settings: Settings) {
    const error = validate(settings)
    if (error) throw new Error(error)
    const d = read(),
      goals = { ...d.goals }
    if (d.settings.dailyGoalML !== settings.dailyGoalML)
      goals[localDay(new Date())] = settings.dailyGoalML
    const baseline =
      !d.settings.reminderEnabled && settings.reminderEnabled ? Date.now() : d.baseline
    write({ ...d, settings: { ...settings, cupName: settings.cupName.trim() }, goals, baseline })
  },
  async setLanguage(language: string) {
    if (!isLocale(language)) throw new Error('invalidLanguage')
    const data = read()
    write({ ...data, settings: { ...data.settings, language } })
  },
  async togglePause() {
    const d = read(),
      today = localDay(new Date())
    const inDND = d.pausedOn === today || d.dndUntil > Date.now()
    write({
      ...d,
      pausedOn: inDND ? '' : today,
      dndUntil: 0,
      baseline: inDND ? Date.now() : d.baseline,
    })
  },
  async setDoNotDisturb(minutes: number) {
    const d = read()
    const now = Date.now()
    if (minutes === -1) {
      write({ ...d, pausedOn: localDay(new Date(now)), dndUntil: 0 })
    } else if (minutes === 0) {
      write({ ...d, pausedOn: '', dndUntil: 0, baseline: now })
    } else {
      write({ ...d, pausedOn: '', dndUntil: now + minutes * 60000 })
    }
  },
  async sendTestReminder() {
    // Handled visually via in-app toast in browser preview.
  },
}
