import type { DailySummary, Dashboard, IntakeLog, Meeting, Settings } from './generated'
import { dayOffset, localDay } from '../lib/format'
import { validate } from '../lib/validation'
import { isLocale } from '../i18n/types'
import { getStatus } from './previewSchedule'
import { read, write } from './previewStorage'

function log(id: string, half: boolean, sips = 0, actual = 0): IntakeLog {
  const d = read()
  const existing = d.records.find(r => r.id === id)
  if (existing) return existing
  const {cupName, cupSizeML} = d.settings
  const amountML = sips ? 0 : actual || (half ? Math.ceil(cupSizeML / 2) : cupSizeML)
  const record = { id, at: Date.now(), cupName, half, sips, amountML, customCups: actual / cupSizeML }
  const deducted = Math.min(Math.max(d.remainingML, 0), amountML)
  write({...d, remainingML:d.remainingML-deducted, deductions:{...d.deductions,[id]:deducted}, records:[...d.records,record]})
  return record
}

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
        summary.cups += r.sips ? 0 : r.customCups || (r.half ? 0.5 : 1)
      }
      if (date === day) records.push(r)
      if (r.at <= +now) last = Math.max(last, r.at)
    }
    records.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
    const { totalML, cups, goalML } = week[6]
    const pausedToday = d.pausedOn === day || d.dndUntil > +now
    const goalMet = totalML >= goalML
    let quiet = false
    for (const m of d.meetings) {
      const window = m.start - m.lead * 60000
      if (+now >= m.end) last = Math.max(last, m.end)
      else if (+now >= window && (+now >= m.start || !m.keepOne || d.lastAlert >= window)) quiet = true
    }
    let status = getStatus(d.settings, d.pausedOn === day, d.dndUntil, goalMet, last, now)
    if (quiet) status = {...status, mode:"meeting", nextAt:0, minutes:0}
    if (status.nextAt && status.nextAt <= +now) {
      write({ ...d, baseline: +now, lastAlert:+now })
      status = getStatus(d.settings, d.pausedOn === day, d.dndUntil, goalMet, +now, now)
    }
    return {
      meetings:d.meetings, cup:{remainingML:d.remainingML, unconfirmed:d.records.some(r => r.sips > 0 && r.id in d.deductions)},
      settings: d.settings,
      week,
      records,
      today: { date: day, totalML, cups, percent: Math.floor((totalML * 100) / goalML) },
      status,
      pausedToday,
    }
  },
  async logIntake(id: string, half: boolean): Promise<IntakeLog> {
    return log(id, half)
  },
  async logSips(id:string,count:number) { return log(id,false,count) },
  async logAmount(id:string,ml:number) { return log(id,false,0,ml) },
  async setCupLevel(ml:number) { const d=read(); if(ml<0 || ml>d.settings.cupSizeML) throw Error('invalid level'); write({...d, remainingML:ml, deductions:{}}) },
  async saveMeeting(m:Meeting) { const d=read(); write({...d, meetings:[...d.meetings.filter(x=>x.id!==m.id),m]}) },
  async cancelMeeting(id:string) { const d=read(); write({...d, meetings:d.meetings.filter(x=>x.id!==id)}) },
  async deleteIntake(id: string) {
    const d = read()
    const deductions = {...d.deductions}
    const restored = deductions[id] || 0
    delete deductions[id]
    write({ ...d, deductions, remainingML: Math.min(d.settings.cupSizeML, d.remainingML + restored), records: d.records.filter((r) => r.id !== id) })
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
    write({ ...d, remainingML: Math.min(d.remainingML, settings.cupSizeML), deductions: settings.cupSizeML === d.settings.cupSizeML ? d.deductions : {}, settings: { ...settings, cupName: settings.cupName.trim() }, goals, baseline })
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
