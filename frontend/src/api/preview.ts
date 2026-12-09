import type { DailySummary, Dashboard, IntakeLog, Meeting, Memo, Release, Settings, State } from './generated'
import { dayOffset, localDay } from '../lib/format'
import { validate } from '../lib/validation'
import { isLocale } from '../i18n/types'
import { getStatus } from './previewSchedule'
import { read, write } from './previewStorage'

const previewReleases: Release[] = [
  {
    tag: 'v1.3.0',
    version: '1.3.0',
    assetName: 'Sip-1.3.0-macOS-arm64.zip',
    downloadUrl: 'https://github.com/Zhaoyikaiii/sip/releases/download/v1.3.0/Sip-1.3.0-macOS-arm64.zip',
    checksumsUrl: 'https://github.com/Zhaoyikaiii/sip/releases/download/v1.3.0/SHA256SUMS.txt',
    releaseUrl: 'https://github.com/Zhaoyikaiii/sip/releases/tag/v1.3.0',
    publishedAt: '2026-12-09T12:00:00Z',
    notes: 'In-app auto updater with SHA-256 verification and one-click restart.',
    changes: [
      'Automatic release check with one-click download and restart',
      'SHA-256 checksum verification before replacing the app bundle',
      'Show release changelog directly in Settings',
    ],
    isNewer: true,
    isCurrent: false,
  },
  {
    tag: 'v1.2.0',
    version: '1.2.0',
    assetName: 'Sip-1.2.0-macOS-arm64.zip',
    downloadUrl: 'https://github.com/Zhaoyikaiii/sip/releases/download/v1.2.0/Sip-1.2.0-macOS-arm64.zip',
    checksumsUrl: 'https://github.com/Zhaoyikaiii/sip/releases/download/v1.2.0/SHA256SUMS.txt',
    releaseUrl: 'https://github.com/Zhaoyikaiii/sip/releases/tag/v1.2.0',
    publishedAt: '2026-12-09T10:00:00Z',
    notes: 'Global shortcut, keyboard-first memos, grouped settings, and multi-monitor position memory.',
    isNewer: false,
    isCurrent: true,
  },
]

let previewUpdateState: State = {
  currentVersion: '1.2.0',
  currentTag: 'v1.2.0',
  platform: 'browser/preview',
  phase: 'idle',
  canInstall: false,
  installDisabled: 'dev_build',
}

export const preview = {
  async getDashboard(): Promise<Dashboard> {
    const d = read()
    const now = new Date()
    const day = localDay(now)
    const week = Array.from({ length: 7 }, (_, i): DailySummary => {
      const date = localDay(dayOffset(now, i - 6))
      const goal = Object.keys(d.goals).filter((k) => k <= date).sort().pop()!
      return { date, goalML: d.goals[goal], totalML: 0, cups: 0 }
    })
    const byDate = new Map(week.map((w) => [w.date, w]))
    const records: IntakeLog[] = []
    let last = d.baseline <= +now ? d.baseline : 0
    for (const r of d.records) {
      const date = localDay(new Date(r.at))
      const summary = byDate.get(date)
      if (summary) summary.totalML += r.amountML
      if (date === day) records.push(r)
      if (r.at <= +now) last = Math.max(last, r.at)
    }
    for (const w of week) {
      w.cups = Math.round((w.totalML / d.settings.cupSizeML) * 10) / 10
    }
    records.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
    const { totalML, cups, goalML } = week[6]
    const pausedToday = d.pausedOn === day || d.dndUntil > +now
    const evaluate = (anchor: number) =>
      getStatus(d.settings, d.pausedOn === day, d.dndUntil, totalML >= goalML, anchor, now, d.meetings, d.resumeAfter)
    let status = evaluate(last)
    if (status.nextAt && status.nextAt <= +now) {
      d.baseline = +now
      if (status.mode === 'pre_meeting' && status.meetingId) {
        d.meetings = d.meetings.map((m) => (m.id === status.meetingId ? { ...m, reminded: true } : m))
      }
      write(d)
      status = evaluate(+now)
    }
    return {
      meetings: d.meetings,
      memos: d.memos ?? [],
      windowPos: { saved: false, x: 0, y: 0 },
      cup: { remainingML: Math.min(d.settings.cupSizeML, Math.max(0, d.remainingML)) },
      settings: d.settings,
      week,
      records,
      today: { date: day, totalML, cups, percent: Math.floor((totalML * 100) / goalML) },
      status,
      pausedToday,
    }
  },

  async logDrink(id: string, kind: string, amountML: number): Promise<IntakeLog> {
    if (!id.trim() || id.length > 80) throw new Error('Invalid intake ID')
    const d = read()
    const existing = d.records.find((r) => r.id === id)
    if (existing) return existing
    const { cupName, cupSizeML, sipSizeML } = d.settings
    let amount = 0
    if (kind === 'sip') {
      amount = amountML > 0 ? amountML : sipSizeML
    } else if (kind === 'half') {
      amount = Math.ceil(cupSizeML / 2)
    } else if (kind === 'cup') {
      amount = cupSizeML
    } else if (kind === 'custom') {
      if (!Number.isInteger(amountML) || amountML < 1 || amountML > 5000) throw new Error('Invalid amount')
      amount = amountML
    } else {
      throw new Error('Invalid kind')
    }
    const record: IntakeLog = { id, at: Date.now(), cupName, kind, amountML: amount }
    const base = d.remainingML <= 0 ? cupSizeML : d.remainingML
    write({
      ...d,
      remainingML: Math.max(0, base - amount),
      records: [...d.records, record],
    })
    return record
  },

  async setCupLevel(ml: number) {
    const d = read()
    if (!Number.isInteger(ml) || ml < 0 || ml > d.settings.cupSizeML) throw new Error('Invalid level')
    write({ ...d, remainingML: ml })
  },

  async saveMeeting(meeting: Meeting) {
    if (!meeting.id.trim() || meeting.start <= 0 || meeting.end <= meeting.start) throw new Error('Invalid meeting')
    const d = read()
    const now = Date.now()
    const old = d.meetings.find((m) => m.id === meeting.id)
    const resumeAfter =
      old && now >= old.start && now < old.end && (now < meeting.start || now >= meeting.end)
        ? Math.max(d.resumeAfter, now)
        : d.resumeAfter
    const next: Meeting = {
      ...meeting,
      title: meeting.title?.trim() || undefined,
      reminded: old && old.start === meeting.start ? old.reminded : false,
    }
    const meetings = [...d.meetings.filter((m) => m.id !== meeting.id && m.end > now - 86400000), next].sort(
      (a, b) => a.start - b.start,
    )
    write({ ...d, meetings, resumeAfter })
  },

  async deleteMeeting(id: string) {
    const d = read()
    const now = Date.now()
    const old = d.meetings.find((m) => m.id === id)
    const active = old && now >= old.start && now < old.end
    write({
      ...d,
      meetings: d.meetings.filter((m) => m.id !== id),
      resumeAfter: active ? Math.max(d.resumeAfter, now) : d.resumeAfter,
      baseline: active ? Math.max(d.baseline, now) : d.baseline,
    })
  },

  async saveMemo(memo: Memo): Promise<Memo> {
    const d = read()
    const text = memo.text.trim()
    if (!text) throw new Error('Invalid memo')
    const now = Date.now()
    const existing = (d.memos ?? []).find((m) => m.id === memo.id)
    const saved: Memo = existing
      ? {
          ...existing,
          text,
          remindAt: memo.remindAt,
          done: memo.done,
          reminded: memo.remindAt === 0 || memo.remindAt > now ? false : existing.reminded,
        }
      : {
          id: memo.id,
          text,
          remindAt: memo.remindAt,
          done: false,
          reminded: false,
          createdAt: now,
        }
    const memos = [...(d.memos ?? []).filter((m) => m.id !== memo.id), saved].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (!a.done) {
        if ((a.remindAt > 0) !== (b.remindAt > 0)) return a.remindAt > 0 ? -1 : 1
        if (a.remindAt > 0 && a.remindAt !== b.remindAt) return a.remindAt - b.remindAt
      }
      return b.createdAt - a.createdAt
    })
    write({ ...d, memos })
    return saved
  },

  async toggleMemo(id: string) {
    const d = read()
    const memos = (d.memos ?? []).map((m) => (m.id === id ? { ...m, done: !m.done } : m))
    write({ ...d, memos })
  },

  async deleteMemo(id: string) {
    const d = read()
    write({ ...d, memos: (d.memos ?? []).filter((m) => m.id !== id) })
  },

  async deleteIntake(id: string) {
    const d = read()
    const row = d.records.find((r) => r.id === id)
    if (!row) return
    write({
      ...d,
      remainingML: Math.min(d.settings.cupSizeML, Math.max(0, d.remainingML) + row.amountML),
      records: d.records.filter((r) => r.id !== id),
    })
  },

  async saveSettings(settings: Settings) {
    const error = validate(settings)
    if (error) throw new Error(error)
    const d = read()
    const goals = { ...d.goals }
    if (d.settings.dailyGoalML !== settings.dailyGoalML) goals[localDay(new Date())] = settings.dailyGoalML
    const baseline = !d.settings.reminderEnabled && settings.reminderEnabled ? Date.now() : d.baseline
    const remainingML =
      d.remainingML >= d.settings.cupSizeML
        ? settings.cupSizeML
        : Math.min(d.remainingML, settings.cupSizeML)
    write({
      ...d,
      remainingML,
      settings: { ...settings, cupName: settings.cupName.trim() },
      goals,
      baseline,
    })
  },

  async setLanguage(language: string) {
    if (!isLocale(language)) throw new Error('invalidLanguage')
    const d = read()
    write({ ...d, settings: { ...d.settings, language } })
  },

  async setGlobalShortcut(shortcut: string) {
    const d = read()
    write({ ...d, settings: { ...d.settings, globalShortcut: shortcut.trim() } })
  },

  async suspendGlobalShortcut(_suspended: boolean) {},

  async setRememberPosition(enabled: boolean) {
    const d = read()
    write({ ...d, settings: { ...d.settings, rememberPosition: enabled } })
  },

  async saveWindowPosition(_x: number, _y: number) {},

  async resetWindowPosition() {},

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

  async getUpdateState(): Promise<State> {
    return previewUpdateState
  },

  async checkForUpdates(): Promise<State> {
    previewUpdateState = {
      ...previewUpdateState,
      phase: 'available',
      latest: previewReleases[0],
      releases: previewReleases,
      checkedAt: Date.now(),
      error: undefined,
    }
    return previewUpdateState
  },

  async installUpdate(tag: string): Promise<State> {
    const normalized = tag.trim()
    const match = previewReleases.find((r) => r.tag === normalized || r.version === normalized) ?? previewReleases[0]
    previewUpdateState = {
      ...previewUpdateState,
      phase: 'error',
      selected: match,
      error: 'dev_build',
    }
    throw new Error('dev_build')
  },

  async restartToUpdate(): Promise<void> {
    throw new Error('dev_build')
  },

  async openReleasePage(tag: string): Promise<void> {
    const clean = tag.trim()
    const url = clean
      ? `https://github.com/Zhaoyikaiii/sip/releases/tag/${clean.startsWith('v') ? clean : 'v' + clean}`
      : 'https://github.com/Zhaoyikaiii/sip/releases'
    window.open(url, '_blank', 'noopener,noreferrer')
  },
}
