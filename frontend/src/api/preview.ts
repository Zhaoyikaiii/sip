import type { DailySummary, Dashboard, IntakeLog, Meeting, Settings } from './generated'
import { dayOffset, localDay } from '../lib/format'
import { validate } from '../lib/validation'
import { isLocale } from '../i18n/types'
import { getStatus, leadStart, meetingPhase } from './previewSchedule'
import { read, write } from './previewStorage'

function log(id: string, half: boolean, sips = 0, actual = 0): IntakeLog {
  if (!id.trim() || id.length > 80) throw new Error('Invalid intake ID')
  const d = read()
  const existing = d.records.find(r => r.id === id)
  if (existing) return existing
  const { cupName, cupSizeML } = d.settings
  const amountML = sips ? 0 : actual || (half ? Math.ceil(cupSizeML / 2) : cupSizeML)
  const record = { id, at: Date.now(), cupName, half, sips, amountML, customCups: actual / cupSizeML }
  const deducted = d.hasLevel ? amountML : 0
  write({
    ...d,
    remainingML: d.remainingML - deducted,
    deductions: { ...d.deductions, [id]: deducted },
    records: [...d.records, record],
  })
  return record
}

function changeMeeting(id: string, meeting?: Meeting) {
  if (!id.trim() || id.length > 80) throw new Error('Invalid meeting ID')
  const d = read()
  const old = d.meetings.find(m => m.id === id)
  const now = Date.now()
  const active = (m: Meeting) => now >= leadStart(m) && now < m.end
  const resumeAfter = old && now >= leadStart(old) && (!meeting || !active(meeting))
    ? Math.max(d.resumeAfter, Math.min(now, old.end))
    : d.resumeAfter
  const meetings = d.meetings.filter(m => m.id !== id)
  if (meeting) {
    if (!Number.isSafeInteger(meeting.start) || !Number.isSafeInteger(meeting.end) || meeting.start <= 0 || meeting.end <= meeting.start || ![0, 30, 60].includes(meeting.lead)) throw new Error('Invalid meeting')
    const sipSent = Boolean(old?.sipSent) || (d.lastAlert >= leadStart(meeting) && d.lastAlert < meeting.start)
    meetings.push({ ...meeting, sipSent })
  }
  write({ ...d, meetings, resumeAfter })
}

export const preview = {
  async getDashboard(): Promise<Dashboard> {
    const d = read()
    const now = new Date()
    const day = localDay(now)
    const week = Array.from({ length: 7 }, (_, i): DailySummary => {
      const date = localDay(dayOffset(now, i - 6))
      const goal = Object.keys(d.goals).filter(k => k <= date).sort().pop()!
      return { date, goalML: d.goals[goal], totalML: 0, cups: 0, sips: 0 }
    })
    const byDate = new Map(week.map(w => [w.date, w]))
    const records: IntakeLog[] = []
    let last = d.baseline <= +now ? d.baseline : 0
    for (const r of d.records) {
      const date = localDay(new Date(r.at))
      const summary = byDate.get(date)
      if (summary) {
        summary.totalML += r.amountML
        summary.sips += r.sips
        summary.cups += r.sips ? 0 : r.customCups || (r.half ? 0.5 : 1)
      }
      if (date === day) records.push(r)
      if (r.at <= +now) last = Math.max(last, r.at)
    }
    records.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
    const { totalML, cups, goalML, sips } = week[6]
    const pausedToday = d.pausedOn === day || d.dndUntil > +now
    const evaluate = (anchor: number) => getStatus(d.settings, d.pausedOn === day, d.dndUntil, totalML >= goalML, anchor, now, d.meetings, d.lastAlert, d.resumeAfter)
    let status = evaluate(last)
    if (status.nextAt && status.nextAt <= +now) {
      d.baseline = d.lastAlert = +now
      d.meetings = d.meetings.map(m => m.keepOne && +now >= leadStart(m) && +now < m.start ? { ...m, sipSent: true } : m)
      write(d)
      status = evaluate(+now)
    }
    return {
      meetings: d.meetings,
      cup: {
        remainingML: d.hasLevel ? Math.max(0, d.remainingML) : -1,
        unconfirmed: d.records.some(r => r.sips > 0 && Object.prototype.hasOwnProperty.call(d.deductions, r.id)),
      },
      settings: d.settings,
      week,
      records,
      today: { date: day, totalML, cups, sips, percent: Math.floor(totalML * 100 / goalML) },
      status,
      pausedToday,
    }
  },
  async logIntake(id: string, half: boolean) { return log(id, half) },
  async logSips(id: string, count: number) {
    if (count !== 1 && count !== 2) throw new Error('Choose one or two sips')
    return log(id, false, count)
  },
  async logAmount(id: string, ml: number) {
    if (!Number.isInteger(ml) || ml < 1 || ml > 5000) throw new Error('Invalid intake')
    return log(id, false, 0, ml)
  },
  async setCupLevel(ml: number) {
    const d = read()
    if (!Number.isInteger(ml) || ml < 0 || ml > d.settings.cupSizeML) throw new Error('Invalid level')
    write({ ...d, hasLevel: true, remainingML: ml, deductions: {} })
  },
  async saveMeeting(m: Meeting) { changeMeeting(m.id, m) },
  async cancelMeeting(id: string) { changeMeeting(id) },
  async deleteIntake(id: string) {
    const d = read()
    const deductions = { ...d.deductions }
    const restored = Number(deductions[id]) || 0
    delete deductions[id]
    write({ ...d, deductions, remainingML: Math.min(d.settings.cupSizeML, d.remainingML + restored), records: d.records.filter(r => r.id !== id) })
  },
  async saveSettings(settings: Settings) {
    const error = validate(settings)
    if (error) throw new Error(error)
    const d = read()
    const goals = { ...d.goals }
    if (d.settings.dailyGoalML !== settings.dailyGoalML) goals[localDay(new Date())] = settings.dailyGoalML
    const baseline = !d.settings.reminderEnabled && settings.reminderEnabled ? Date.now() : d.baseline
    write({ ...d, remainingML: Math.min(d.remainingML, settings.cupSizeML), settings: { ...settings, cupName: settings.cupName.trim() }, goals, baseline })
  },
  async setLanguage(language: string) {
    if (!isLocale(language)) throw new Error('invalidLanguage')
    const d = read()
    write({ ...d, settings: { ...d.settings, language } })
  },
  async togglePause() {
    const d = read()
    const today = localDay(new Date())
    const inDND = d.pausedOn === today || d.dndUntil > Date.now()
    write({ ...d, pausedOn: inDND ? '' : today, dndUntil: 0, baseline: inDND ? Date.now() : d.baseline })
  },
  async setDoNotDisturb(minutes: number) {
    const d = read()
    const now = Date.now()
    if (minutes === -1) write({ ...d, pausedOn: localDay(new Date(now)), dndUntil: 0 })
    else if (minutes === 0) write({ ...d, pausedOn: '', dndUntil: 0, baseline: now })
    else write({ ...d, pausedOn: '', dndUntil: now + minutes * 60000 })
  },
  async sendTestReminder() {
    const d = read()
    if (meetingPhase(Date.now(), d.meetings, d.lastAlert).mode) throw new Error('meeting_quiet')
    // Outside meeting windows, the browser displays a test toast.
  },
}
