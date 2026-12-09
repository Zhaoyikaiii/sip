import type {
  ActivityDay,
  DailySummary,
  Dashboard,
  FocusDaySummary,
  FocusSession,
  FocusState,
  FocusStats,
  IntakeLog,
  Meeting,
  Memo,
  Release,
  Settings,
  State,
} from './generated'
import { dayOffset, localDay } from '../lib/format'
import { validate } from '../lib/validation'
import { isLocale } from '../i18n/types'
import { getStatus } from './previewSchedule'
import { defaultFocusState, read, write, type Preview } from './previewStorage'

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
  currentVersion: '1.3.0',
  currentTag: 'v1.3.0',
  platform: 'browser/preview',
  phase: 'idle',
  canInstall: false,
  installDisabled: 'dev_build',
}

function syncPreviewFocus(d: Preview, nowMs: number): boolean {
  let changed = false
  const cycles = Math.max(1, d.settings.focusCycles || 4)
  let f = d.focus ?? defaultFocusState(d.settings, nowMs)
  f = { ...f, cyclesBeforeLong: cycles, syncedAt: nowMs }

  if (f.status === 'idle' || f.phase === 'idle') {
    const dur = Math.max(1, d.settings.focusMinutes || 25) * 60
    f = { ...f, phase: 'idle', status: 'idle', durationSec: dur, remainingSec: dur, endsAt: 0, startedAt: 0 }
  } else if (f.status === 'running' && f.endsAt > 0) {
    if (nowMs >= f.endsAt) {
      changed = true
      if (f.phase === 'focus') {
        const sess: FocusSession = {
          id: `preview-focus-${f.endsAt}`,
          kind: 'focus',
          label: f.label,
          plannedSec: f.durationSec,
          actualSec: f.durationSec,
          completed: true,
          startedAt: f.startedAt,
          endedAt: f.endsAt,
        }
        d.focusSessions = [...(d.focusSessions ?? []), sess]
        if (d.settings.focusDrinkOnBreak) {
          d.baseline = nowMs
        }
        const isLong = f.cycle >= cycles
        const breakMin = isLong ? d.settings.longBreakMinutes : d.settings.shortBreakMinutes
        const dur = Math.max(1, breakMin) * 60
        f = {
          ...f,
          phase: isLong ? 'long_break' : 'short_break',
          status: 'running',
          durationSec: dur,
          remainingSec: dur,
          startedAt: nowMs,
          endsAt: nowMs + dur * 1000,
          label: undefined,
        }
      } else {
        const nextCycle = f.phase === 'short_break' ? (f.cycle >= cycles ? 1 : f.cycle + 1) : 1
        const dur = Math.max(1, d.settings.focusMinutes || 25) * 60
        f = {
          ...f,
          phase: 'idle',
          status: 'idle',
          durationSec: dur,
          remainingSec: dur,
          startedAt: 0,
          endsAt: 0,
          cycle: nextCycle,
          label: undefined,
        }
      }
    } else {
      f = { ...f, remainingSec: Math.max(0, Math.ceil((f.endsAt - nowMs) / 1000)) }
    }
  }
  d.focus = f
  return changed
}

function buildFocusStats(sessions: FocusSession[], now: Date): FocusStats {
  const day = localDay(now)
  const week: FocusDaySummary[] = Array.from({ length: 7 }, (_, i) => ({
    date: localDay(dayOffset(now, i - 6)),
    completedCount: 0,
    totalMinutes: 0,
  }))
  const byDate = new Map(week.map((w) => [w.date, w]))
  const secByDate = new Map<string, number>()
  const todaySessions: FocusSession[] = []
  for (const s of sessions) {
    if (s.kind !== 'focus' || !s.completed) continue
    const date = localDay(new Date(s.endedAt))
    const entry = byDate.get(date)
    if (!entry) continue
    entry.completedCount += 1
    secByDate.set(date, (secByDate.get(date) ?? 0) + s.actualSec)
    if (date === day) todaySessions.push(s)
  }
  for (const w of week) {
    const sec = secByDate.get(w.date) ?? 0
    if (sec > 0) w.totalMinutes = Math.max(1, Math.round(sec / 60))
  }
  todaySessions.sort((a, b) => b.endedAt - a.endedAt || b.id.localeCompare(a.id))
  return {
    todayCount: week[6].completedCount,
    todayMinutes: week[6].totalMinutes,
    week,
    todaySessions,
  }
}

function buildHeatmap(
  records: IntakeLog[],
  sessions: FocusSession[],
  goals: Record<string, number>,
  now: Date,
): ActivityDay[] {
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const weekday = (todayMid.getDay() + 6) % 7 // Mon=0..Sun=6
  const start = dayOffset(todayMid, -weekday - 15 * 7)
  const days: ActivityDay[] = []
  const byDate = new Map<string, ActivityDay>()
  const goalKeys = Object.keys(goals).sort()
  const goalFor = (date: string) => {
    let val = 2000
    for (const k of goalKeys) {
      if (k <= date) val = goals[k]
    }
    return val
  }
  for (let cur = new Date(start); cur <= todayMid; cur = dayOffset(cur, 1)) {
    const date = localDay(cur)
    const entry: ActivityDay = {
      date,
      waterML: 0,
      waterGoalML: goalFor(date),
      focusCount: 0,
      focusMinutes: 0,
    }
    days.push(entry)
    byDate.set(date, entry)
  }
  for (const r of records) {
    const entry = byDate.get(localDay(new Date(r.at)))
    if (entry) entry.waterML += r.amountML
  }
  const focusSec = new Map<string, number>()
  for (const s of sessions) {
    if (s.kind !== 'focus' || !s.completed) continue
    const date = localDay(new Date(s.endedAt))
    const entry = byDate.get(date)
    if (!entry) continue
    entry.focusCount += 1
    focusSec.set(date, (focusSec.get(date) ?? 0) + s.actualSec)
  }
  for (const d of days) {
    const sec = focusSec.get(d.date) ?? 0
    if (sec > 0) d.focusMinutes = Math.max(1, Math.round(sec / 60))
  }
  return days
}

export const preview = {
  async getDashboard(): Promise<Dashboard> {
    const d = read()
    const now = new Date()
    const focusMutated = syncPreviewFocus(d, +now)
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
    const focusEndsAt = d.focus.phase === 'focus' && d.focus.status === 'running' ? d.focus.endsAt : 0
    const evaluate = (anchor: number) =>
      getStatus(
        d.settings,
        d.pausedOn === day,
        d.dndUntil,
        totalML >= goalML,
        anchor,
        now,
        d.meetings,
        d.resumeAfter,
        focusEndsAt,
      )
    let status = evaluate(last)
    if (status.nextAt && status.nextAt <= +now) {
      d.baseline = +now
      if (status.mode === 'pre_meeting' && status.meetingId) {
        d.meetings = d.meetings.map((m) => (m.id === status.meetingId ? { ...m, reminded: true } : m))
      }
      write(d)
      status = evaluate(+now)
    } else if (focusMutated) {
      write(d)
    }
    return {
      meetings: d.meetings,
      memos: d.memos ?? [],
      focus: d.focus,
      focusStats: buildFocusStats(d.focusSessions ?? [], now),
      heatmap: buildHeatmap(d.records, d.focusSessions ?? [], d.goals, now),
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

  async startFocus(minutes: number, label: string): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    syncPreviewFocus(d, now)
    const cycles = Math.max(1, d.settings.focusCycles || 4)
    const trimmed = label.trim().slice(0, 80)
    if (d.focus.phase === 'focus' && d.focus.status === 'paused' && minutes <= 0) {
      const rem = Math.max(1, d.focus.remainingSec)
      d.focus = {
        ...d.focus,
        status: 'running',
        endsAt: now + rem * 1000,
        syncedAt: now,
        label: trimmed || d.focus.label,
      }
      write(d)
      return d.focus
    }
    let nextCycle = d.focus.cycle || 1
    if (d.focus.phase === 'short_break') nextCycle = nextCycle >= cycles ? 1 : nextCycle + 1
    else if (d.focus.phase === 'long_break') nextCycle = 1
    const mins = minutes > 0 ? minutes : d.settings.focusMinutes
    if (minutes > 0 && minutes !== d.settings.focusMinutes) {
      d.settings = { ...d.settings, focusMinutes: minutes }
    }
    const dur = mins * 60
    d.focus = {
      phase: 'focus',
      status: 'running',
      durationSec: dur,
      remainingSec: dur,
      startedAt: now,
      endsAt: now + dur * 1000,
      syncedAt: now,
      cycle: nextCycle,
      cyclesBeforeLong: cycles,
      label: trimmed || undefined,
    }
    write(d)
    return d.focus
  },

  async startBreak(kind: string): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    syncPreviewFocus(d, now)
    const isLong = kind === 'long_break'
    const mins = isLong ? d.settings.longBreakMinutes : d.settings.shortBreakMinutes
    const dur = Math.max(1, mins) * 60
    d.focus = {
      ...d.focus,
      phase: isLong ? 'long_break' : 'short_break',
      status: 'running',
      durationSec: dur,
      remainingSec: dur,
      startedAt: now,
      endsAt: now + dur * 1000,
      syncedAt: now,
      label: undefined,
    }
    write(d)
    return d.focus
  },

  async pauseFocus(): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    syncPreviewFocus(d, now)
    if (d.focus.status === 'running') {
      const rem = Math.max(1, Math.ceil((d.focus.endsAt - now) / 1000))
      d.focus = { ...d.focus, status: 'paused', remainingSec: rem, endsAt: 0, syncedAt: now }
      write(d)
    }
    return d.focus
  },

  async resumeFocus(): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    syncPreviewFocus(d, now)
    if (d.focus.status === 'paused') {
      const rem = Math.max(1, d.focus.remainingSec)
      d.focus = { ...d.focus, status: 'running', endsAt: now + rem * 1000, syncedAt: now }
      write(d)
    }
    return d.focus
  },

  async resetFocus(): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    const dur = Math.max(1, d.settings.focusMinutes || 25) * 60
    d.focus = {
      ...defaultFocusState(d.settings, now),
      durationSec: dur,
      remainingSec: dur,
      cycle: d.focus?.cycle || 1,
    }
    write(d)
    return d.focus
  },

  async skipFocusPhase(): Promise<FocusState> {
    const d = read()
    const now = Date.now()
    syncPreviewFocus(d, now)
    const cycles = Math.max(1, d.settings.focusCycles || 4)
    if (d.focus.phase === 'focus') {
      return preview.startBreak('short_break')
    }
    if (d.focus.phase === 'short_break' || d.focus.phase === 'long_break') {
      const nextCycle = d.focus.phase === 'short_break' ? (d.focus.cycle >= cycles ? 1 : d.focus.cycle + 1) : 1
      d.focus = { ...defaultFocusState(d.settings, now), cycle: nextCycle }
      write(d)
    }
    return d.focus
  },

  async setFocusMinutes(minutes: number): Promise<FocusState> {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new Error('Invalid focus minutes')
    const d = read()
    const now = Date.now()
    d.settings = { ...d.settings, focusMinutes: minutes }
    syncPreviewFocus(d, now)
    write(d)
    return d.focus
  },

  async deleteFocusSession(id: string) {
    const d = read()
    write({ ...d, focusSessions: (d.focusSessions ?? []).filter((s) => s.id !== id) })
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
