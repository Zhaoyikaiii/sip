import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, CalendarClock, Check, Clock, ListTodo, Plus, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { api, dashboardKey, intakeID } from '../../api/client'
import type { Meeting, Memo } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { localDay } from '../../lib/format'
import { keys } from '../../lib/shortcuts'
import { useUI } from '../../store/uiStore'
import { Input } from '../ui/input'
import { Kbd } from '../ui/kbd'
import { MeetingPanel } from './MeetingPanel'

type TimePreset = '15m' | '30m' | '60m' | 'custom' | 'none'

const PRESETS: readonly TimePreset[] = ['15m', '30m', '60m', 'custom', 'none']

function defaultCustomClock() {
  const d = new Date(Date.now() + 30 * 60_000)
  d.setSeconds(0, 0)
  const mins = Math.ceil(d.getMinutes() / 5) * 5
  d.setMinutes(mins)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function resolveCustomTime(hhmm: string, nowMs: number): { ms: number; tomorrow: boolean } {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return { ms: 0, tomorrow: false }
  const [h, m] = hhmm.split(':').map(Number)
  const target = new Date(nowMs)
  target.setHours(h, m, 0, 0)
  if (target.getTime() <= nowMs) {
    target.setDate(target.getDate() + 1)
    return { ms: target.getTime(), tomorrow: true }
  }
  return { ms: target.getTime(), tomorrow: false }
}

export function MemoView({ memos, meetings }: { memos: Memo[]; meetings: Meeting[] }) {
  const { t, message, format } = useI18n()
  const client = useQueryClient()
  const notify = useUI((s) => s.notify)
  const memoFocusSerial = useUI((s) => s.memoFocusSerial)
  const subTab = useUI((s) => s.memoSubTab)
  const setSubTab = useUI((s) => s.setMemoSubTab)

  const [text, setText] = useState('')
  const [preset, setPreset] = useState<TimePreset>('30m')
  const [customClock, setCustomClock] = useState(defaultCustomClock)
  const [selectedIdx, setSelectedIdx] = useState(-1)

  const inputRef = useRef<HTMLInputElement>(null)
  const timeRef = useRef<HTMLInputElement>(null)
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([])
  const itemRefs = useRef<(HTMLLIElement | null)[]>([])

  const saveMutation = useMutation({
    mutationFn: (memo: Memo) => api.saveMemo(memo),
    onSuccess: async () => {
      setText('')
      setSelectedIdx(-1)
      notify({ key: 'memoAdded' })
      await client.invalidateQueries({ queryKey: dashboardKey })
      inputRef.current?.focus()
    },
    onError: () => notify({ key: 'saveFailed' }),
  })

  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.toggleMemo(id),
    onSuccess: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteMemo(id),
    onSuccess: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  // Auto-focus memo input when opening Memo tab or pressing T (only on the memos sub-tab).
  useEffect(() => {
    if (subTab !== 'memos') return
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
    return () => cancelAnimationFrame(id)
  }, [memoFocusSerial, subTab])

  // Keep selected index valid when memo list changes.
  useEffect(() => {
    if (selectedIdx >= memos.length) {
      setSelectedIdx(memos.length > 0 ? memos.length - 1 : -1)
    }
  }, [memos.length, selectedIdx])

  // Keyboard sub-tab switching (←/→ or V) and memo list navigation when not typing.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const inControl =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable ||
        Boolean(target?.closest?.('[data-memo-composer="true"]'))
      if (inControl || e.metaKey || e.ctrlKey || e.altKey) return

      const key = e.key.toLowerCase()
      if (key === 'v' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        setSubTab(subTab === 'memos' ? 'meetings' : 'memos')
        return
      }
      if (subTab !== 'memos') return

      if (key === 't' || key === 'n') {
        e.preventDefault()
        setSelectedIdx(-1)
        inputRef.current?.focus()
        return
      }
      if (!memos.length) return

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((prev) => {
          const next = prev < memos.length - 1 ? prev + 1 : 0
          itemRefs.current[next]?.scrollIntoView({ block: 'nearest' })
          return next
        })
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (selectedIdx <= 0) {
          setSelectedIdx(-1)
          inputRef.current?.focus()
        } else {
          const next = selectedIdx - 1
          setSelectedIdx(next)
          itemRefs.current[next]?.scrollIntoView({ block: 'nearest' })
        }
      } else if ((e.key === ' ' || e.key === 'Enter') && selectedIdx >= 0 && memos[selectedIdx]) {
        e.preventDefault()
        toggleMutation.mutate(memos[selectedIdx].id)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdx >= 0 && memos[selectedIdx]) {
        e.preventDefault()
        deleteMutation.mutate(memos[selectedIdx].id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [subTab, setSubTab, memos, selectedIdx, toggleMutation, deleteMutation])

  const nowMs = Date.now()
  const todayKey = localDay(new Date(nowMs))
  const customResolved = resolveCustomTime(customClock, nowMs)

  const computeRemindAt = (): number => {
    const now = Date.now()
    if (preset === '15m') return now + 15 * 60_000
    if (preset === '30m') return now + 30 * 60_000
    if (preset === '60m') return now + 60 * 60_000
    if (preset === 'custom') return resolveCustomTime(customClock, now).ms
    return 0
  }

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || saveMutation.isPending) return
    const remindAt = computeRemindAt()
    if (preset === 'custom' && remindAt === 0) {
      timeRef.current?.focus()
      return
    }
    saveMutation.mutate({
      id: intakeID(),
      text: trimmed,
      remindAt,
      done: false,
      reminded: false,
      createdAt: Date.now(),
    })
  }

  const selectPreset = (next: TimePreset, focusChip = false) => {
    setPreset(next)
    if (next === 'custom' && !customClock) setCustomClock(defaultCustomClock())
    const idx = PRESETS.indexOf(next)
    if (focusChip && idx >= 0) {
      chipRefs.current[idx]?.focus()
    }
  }

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
      return
    }
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      const idx = PRESETS.indexOf(preset)
      const next = PRESETS[(idx + (e.key === 'ArrowRight' ? 1 : -1) + PRESETS.length) % PRESETS.length]
      selectPreset(next)
      return
    }
    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault()
      const idx = PRESETS.indexOf(preset)
      chipRefs.current[idx >= 0 ? idx : 0]?.focus()
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      inputRef.current?.blur()
      if (memos.length > 0) setSelectedIdx(0)
    }
  }

  const onChipKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const nextIdx = (idx + 1) % PRESETS.length
      selectPreset(PRESETS[nextIdx], true)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const nextIdx = (idx - 1 + PRESETS.length) % PRESETS.length
      selectPreset(PRESETS[nextIdx], true)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      inputRef.current?.focus()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (preset === 'custom') {
        timeRef.current?.focus()
      } else if (memos.length > 0) {
        ;(e.currentTarget as HTMLButtonElement).blur()
        setSelectedIdx(0)
      }
    } else if (e.key === 'Tab' && !e.shiftKey && preset === 'custom') {
      e.preventDefault()
      timeRef.current?.focus()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (text.trim()) {
        submit()
      } else if (preset === 'custom') {
        timeRef.current?.focus()
      } else {
        inputRef.current?.focus()
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      ;(e.currentTarget as HTMLButtonElement).blur()
      if (memos.length > 0) setSelectedIdx(0)
    }
  }

  const onTimeKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (text.trim()) submit()
      else inputRef.current?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      chipRefs.current[PRESETS.indexOf('custom')]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      inputRef.current?.focus()
    }
  }

  const presetLabel = (p: TimePreset) => {
    switch (p) {
      case '15m':
        return t('memoRemind15')
      case '30m':
        return t('memoRemind30')
      case '60m':
        return t('memoRemind60')
      case 'custom':
        return t('memoRemindCustom')
      case 'none':
        return t('memoRemindNone')
    }
  }

  const formatMemoTime = (m: Memo) => {
    if (!m.remindAt) return t('memoNoAlarm')
    const day = localDay(new Date(m.remindAt))
    const clock = format.clock(m.remindAt)
    if (day === todayKey) return clock
    return `${format.shortDate(m.remindAt)} ${clock}`
  }

  const activeMemos = memos.filter((m) => !m.done)
  const doneMemos = memos.filter((m) => m.done)
  const upcomingMeetings = meetings.filter((m) => m.end > nowMs)

  return (
    <div className="flex flex-1 flex-col" data-memo-nav="true">
      {/* Sub-navigation bar (Memos / Meetings) */}
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-2">
        <div
          role="tablist"
          aria-label={t('memos')}
          className="inline-flex items-center gap-0.5 rounded-md bg-secondary/80 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'memos'}
            title={`${t('memos')} (← / →)`}
            onClick={() => setSubTab('memos')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-2 text-[11.5px] font-medium transition-all',
              subTab === 'memos'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ListTodo className="h-3 w-3" />
            <span>{t('memos')}</span>
            {activeMemos.length > 0 && (
              <span className="ml-0.5 rounded bg-secondary px-1 text-[10px] tabular-nums text-muted-foreground">
                {activeMemos.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'meetings'}
            title={`${t('meetings')} (← / →)`}
            onClick={() => setSubTab('meetings')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-2 text-[11.5px] font-medium transition-all',
              subTab === 'meetings'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <CalendarClock className="h-3 w-3" />
            <span>{t('meetings')}</span>
            {upcomingMeetings.length > 0 && (
              <span className="ml-0.5 rounded bg-secondary px-1 text-[10px] tabular-nums text-muted-foreground">
                {upcomingMeetings.length}
              </span>
            )}
          </button>
        </div>

        <span className="truncate text-[11px] tabular-nums text-muted-foreground">
          {subTab === 'meetings'
            ? upcomingMeetings.length > 0
              ? message.upcomingMeetings(upcomingMeetings.length)
              : t('noMeetings')
            : message.entries(activeMemos.length)}
        </span>
      </div>

      {subTab === 'meetings' ? (
        <MeetingPanel meetings={meetings} />
      ) : (
        <>
          <section
            data-memo-composer="true"
            className="border-b border-border bg-secondary/20 px-3 py-2.5"
          >
        <div className="relative flex items-center gap-1.5">
          <Input
            ref={inputRef}
            maxLength={200}
            value={text}
            placeholder={t('memoPlaceholder')}
            onFocus={() => setSelectedIdx(-1)}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onInputKeyDown}
            className="h-8.5 flex-1 bg-background/90 pr-9 text-[12.5px]"
          />
          <button
            type="button"
            disabled={!text.trim() || saveMutation.isPending}
            onClick={submit}
            title={t('memoPlaceholder')}
            className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 flex items-center gap-1" role="radiogroup" aria-label={t('memos')}>
          {PRESETS.map((p, idx) => {
            const active = preset === p
            return (
              <button
                key={p}
                ref={(el) => {
                  chipRefs.current[idx] = el
                }}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  selectPreset(p)
                  if (p === 'custom') {
                    requestAnimationFrame(() => timeRef.current?.focus())
                  }
                }}
                onKeyDown={(e) => onChipKeyDown(e, idx)}
                className={cn(
                  'h-6.5 flex-1 rounded-md border px-1.5 text-[10.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-water',
                  active
                    ? 'border-water/50 bg-water-soft/60 text-water'
                    : 'border-border/80 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {presetLabel(p)}
              </button>
            )
          })}
        </div>

        {preset === 'custom' && (
          <motion.div
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.1 }}
            className="mt-2 flex items-center gap-2"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-water" />
            <Input
              ref={timeRef}
              type="time"
              value={customClock}
              onChange={(e) => setCustomClock(e.target.value)}
              onKeyDown={onTimeKeyDown}
              className="h-7 w-28 bg-background/90 text-center text-[12px]"
            />
            <span className="text-[11px] text-muted-foreground">
              {customResolved.tomorrow ? `${t('memoTomorrow')} ${customClock}` : `${t('todayShort')} ${customClock}`}
            </span>
          </motion.div>
        )}

        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-muted-foreground/85">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-0.5">
              <Kbd>{keys.enter}</Kbd>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Kbd>{keys.tab}</Kbd>
              <Kbd>←→</Kbd>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Kbd>↑↓</Kbd>
              <Kbd>{keys.space}</Kbd>
            </span>
          </div>
          <Kbd>T</Kbd>
        </div>
      </section>

      <section className="px-2 py-2">
        {memos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
            <ListTodo className="h-5 w-5 text-muted-foreground/45" />
            <p className="text-[12.5px] font-medium text-foreground">{t('memoEmptyTitle')}</p>
            <p className="max-w-[260px] text-[11px] text-muted-foreground">{t('memoEmptyHint')}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {activeMemos.length > 0 && (
              <ol className="flex flex-col gap-0.5">
                {activeMemos.map((m) => {
                  const idx = memos.indexOf(m)
                  const selected = idx === selectedIdx
                  return (
                    <li
                      key={m.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el
                      }}
                      onClick={() => setSelectedIdx(idx)}
                      className={cn(
                        'group flex min-h-9 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors',
                        selected ? 'bg-accent ring-1 ring-water/40' : 'hover:bg-accent/70',
                      )}
                    >
                      <button
                        type="button"
                        aria-label={m.text}
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleMutation.mutate(m.id)
                        }}
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-muted-foreground/50 transition-colors hover:border-water"
                      />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                        {m.text}
                      </span>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px]',
                          m.remindAt > 0
                            ? m.reminded
                              ? 'bg-secondary text-muted-foreground'
                              : 'bg-water-soft/60 font-medium text-water'
                            : 'text-muted-foreground/70',
                        )}
                      >
                        {m.remindAt > 0 && <Bell className="h-2.5 w-2.5" />}
                        <span>{m.reminded ? t('memoReminded') : formatMemoTime(m)}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={t('deleteEntry')}
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteMutation.mutate(m.id)
                        }}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-50 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}

            {doneMemos.length > 0 && (
              <div>
                <div className="mb-1 px-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                  {t('memoDoneSection')} ({doneMemos.length})
                </div>
                <ol className="flex flex-col gap-0.5">
                  {doneMemos.map((m) => {
                    const idx = memos.indexOf(m)
                    const selected = idx === selectedIdx
                    return (
                      <li
                        key={m.id}
                        ref={(el) => {
                          itemRefs.current[idx] = el
                        }}
                        onClick={() => setSelectedIdx(idx)}
                        className={cn(
                          'group flex min-h-8.5 items-center gap-2 rounded-lg px-2 py-1 opacity-65 transition-colors',
                          selected ? 'bg-accent opacity-100 ring-1 ring-water/40' : 'hover:bg-accent/60',
                        )}
                      >
                        <button
                          type="button"
                          aria-label={m.text}
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleMutation.mutate(m.id)
                          }}
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-success bg-success text-white"
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </button>
                        <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground line-through">
                          {m.text}
                        </span>
                        <button
                          type="button"
                          aria-label={t('deleteEntry')}
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteMutation.mutate(m.id)
                          }}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-50 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </div>
            )}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  )
}
