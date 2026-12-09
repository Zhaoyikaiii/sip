import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Pencil, Plus, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { api, dashboardKey, intakeID } from '../../api/client'
import type { Meeting } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { localDay } from '../../lib/format'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

interface Draft {
  id: string
  title: string
  date: string
  endDate: string
  startTime: string
  endTime: string
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function toTime(ms: number) {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function draftFromRange(startMs: number, endMs: number, base?: Partial<Draft>): Draft {
  return {
    id: base?.id ?? '',
    title: base?.title ?? '',
    date: localDay(new Date(startMs)),
    endDate: localDay(new Date(endMs)),
    startTime: toTime(startMs),
    endTime: toTime(endMs),
  }
}

function defaultDraft(): Draft {
  const now = new Date()
  const rounded = new Date(now)
  rounded.setSeconds(0, 0)
  rounded.setMinutes(rounded.getMinutes() < 30 ? 30 : 60)
  const startMs = rounded.getTime()
  return draftFromRange(startMs, startMs + 60 * 60_000)
}

function parseLocal(date: string, time: string): number {
  if (!date || !time) return Number.NaN
  return Date.parse(`${date}T${time}`)
}

export function MeetingSection({ meetings }: { meetings: Meeting[] }) {
  const { t, format } = useI18n()
  const [draft, setDraft] = useState<Draft | null>(null)
  const client = useQueryClient()

  const change = useMutation({
    mutationFn: (value: Meeting | string) =>
      typeof value === 'string' ? api.deleteMeeting(value) : api.saveMeeting(value),
    onSuccess: async () => {
      setDraft(null)
      await client.invalidateQueries({ queryKey: dashboardKey })
    },
  })

  const now = Date.now()
  const todayKey = localDay(new Date(now))
  const upcoming = meetings.filter((m) => m.end > now).sort((a, b) => a.start - b.start)

  const startMs = draft ? parseLocal(draft.date, draft.startTime) : Number.NaN
  const endMs = draft ? parseLocal(draft.endDate, draft.endTime) : Number.NaN
  const hasRange = Number.isFinite(startMs) && Number.isFinite(endMs)
  const invalidEnd = hasRange && endMs <= startMs

  const formatRange = (m: Meeting) => {
    const sDay = localDay(new Date(m.start))
    const eDay = localDay(new Date(m.end))
    const dayPrefix = sDay === todayKey ? t('todayShort') : format.shortDate(m.start)
    if (sDay === eDay) {
      return `${dayPrefix} ${format.clock(m.start)} – ${format.clock(m.end)}`
    }
    return `${dayPrefix} ${format.clock(m.start)} – ${format.shortDate(m.end)} ${format.clock(m.end)}`
  }

  const applyPreset = (kind: 'now' | 'in30' | 'nextHour') => {
    const base = new Date()
    base.setSeconds(0, 0)
    let start = base.getTime()
    if (kind === 'in30') {
      start += 30 * 60_000
    } else if (kind === 'nextHour') {
      base.setMinutes(0)
      base.setHours(base.getHours() + 1)
      start = base.getTime()
    }
    setDraft((prev) =>
      draftFromRange(start, start + 60 * 60_000, {
        id: prev?.id ?? '',
        title: prev?.title ?? '',
      }),
    )
  }

  return (
    <section className="px-3.5 py-3" aria-label={t('meetings')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('meetings')}
        </span>
        {!draft && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setDraft(defaultDraft())}
            className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-3 w-3" />
            <span>{t('addMeeting')}</span>
          </Button>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">{t('meetingHint')}</p>

      {upcoming.length > 0 ? (
        <div className="mt-2.5 flex flex-col gap-1.5">
          {upcoming.map((m) => (
            <div
              key={m.id}
              className="group flex items-center gap-2 rounded-lg border border-border/80 bg-secondary/40 px-2.5 py-2"
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-medium text-foreground">
                  {m.title ? `${m.title} · ${formatRange(m)}` : formatRange(m)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  title={t('editMeeting')}
                  aria-label={t('editMeeting')}
                  onClick={() =>
                    setDraft(
                      draftFromRange(m.start, m.end, {
                        id: m.id,
                        title: m.title ?? '',
                      }),
                    )
                  }
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title={t('cancelMeeting')}
                  aria-label={t('cancelMeeting')}
                  disabled={change.isPending}
                  onClick={() => change.mutate(m.id)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-45"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !draft && (
          <div className="mt-2.5 rounded-lg border border-dashed border-border/80 px-3 py-2.5 text-center text-[11.5px] text-muted-foreground">
            {t('noMeetings')}
          </div>
        )
      )}

      {draft && (
        <motion.form
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12 }}
          className="mt-2.5 flex flex-col gap-2 rounded-lg border border-border bg-secondary/35 p-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (hasRange && endMs > startMs && !change.isPending) {
              change.mutate({
                id: draft.id || intakeID(),
                title: draft.title.trim() || undefined,
                start: startMs,
                end: endMs,
              })
            }
          }}
        >
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['now', 'meetingNow1h'],
                ['in30', 'meetingIn30m'],
                ['nextHour', 'meetingNextHour'],
              ] as const
            ).map(([key, labelKey]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className="h-6 rounded-md border border-border bg-background/70 px-1.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {t(labelKey)}
              </button>
            ))}
          </div>

          <Input
            maxLength={60}
            placeholder={t('meetingTitlePlaceholder')}
            value={draft.title}
            onChange={(e) =>
              setDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
            }
            className="h-7.5 bg-background/80 text-[12px]"
          />

          <Input
            type="date"
            required
            aria-label={t('meetingDate')}
            value={draft.date}
            onChange={(e) => {
              const nextDate = e.target.value
              setDraft((prev) =>
                prev
                  ? {
                      ...prev,
                      date: nextDate,
                      endDate: prev.endDate === prev.date ? nextDate : prev.endDate,
                    }
                  : prev,
              )
            }}
            className="h-7.5 bg-background/80 text-[12px]"
          />

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <Input
              type="time"
              required
              aria-label={t('start')}
              value={draft.startTime}
              onChange={(e) =>
                setDraft((prev) => (prev ? { ...prev, startTime: e.target.value } : prev))
              }
              className="h-7.5 bg-background/80 text-center text-[12px]"
            />
            <span className="text-[11px] text-muted-foreground">{t('to')}</span>
            <Input
              type="time"
              required
              aria-label={t('end')}
              value={draft.endTime}
              onChange={(e) =>
                setDraft((prev) => (prev ? { ...prev, endTime: e.target.value } : prev))
              }
              className="h-7.5 bg-background/80 text-center text-[12px]"
            />
          </div>

          {invalidEnd && (
            <p role="alert" className="text-[11px] text-destructive">
              {t('invalidEnd')}
            </p>
          )}
          {change.isError && (
            <p role="alert" className="text-[11px] text-destructive">
              {t('saveFailed')}
            </p>
          )}

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <Button type="button" variant="ghost" size="xs" onClick={() => setDraft(null)}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              size="xs"
              disabled={!hasRange || invalidEnd || change.isPending}
              className="px-3"
            >
              {t('saveMeeting')}
            </Button>
          </div>
        </motion.form>
      )}
    </section>
  )
}
