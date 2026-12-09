import {
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Droplet,
  ListTodo,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Dashboard } from '../../api/generated'
import { formatTimerClock } from '../../hooks/useFocus'
import type { DrinkKind } from '../../hooks/useHydration'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { localDay } from '../../lib/format'
import { formatUndoParts } from '../../lib/shortcuts'
import { useUI } from '../../store/uiStore'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { Kbd } from '../ui/kbd'

const [undoMod, undoKey] = formatUndoParts()

export function ActionList({
  data,
  drink,
  remove,
  setDND,
  startMeeting,
  endMeeting,
}: {
  data: Dashboard
  drink: (kind: DrinkKind, amountML?: number) => void
  remove: (id: string) => void
  setDND: (minutes: number) => void
  startMeeting: (minutes: number) => void
  endMeeting: (id: string) => void
}) {
  const { t, message, format } = useI18n()
  const openMeetings = useUI((s) => s.openMeetings)
  const openMemoQuickAdd = useUI((s) => s.openMemoQuickAdd)
  const selectTab = useUI((s) => s.select)
  const sipCombo = useUI((s) => s.sipCombo)
  const { settings: s, records, status, pausedToday, meetings, memos, focus } = data
  const focusActive = focus.status !== 'idle' && focus.phase !== 'idle'
  const focusBreak = focus.phase === 'short_break' || focus.phase === 'long_break'
  const nextMemo = memos.find((m) => !m.done)
  const half = Math.ceil(s.cupSizeML / 2)
  const latest = records[0]
  const inDND = pausedToday || status.mode === 'dnd' || status.mode === 'paused'
  const inMeeting = status.mode === 'meeting' && Boolean(status.meetingId)
  const dndMeta =
    status.mode === 'dnd'
      ? message.minutes(Math.max(1, status.dndMinutes))
      : t('dndToday')

  const now = Date.now()
  const todayKey = data.today.date
  const nextTodayMeeting = !inMeeting
    ? meetings
        .filter((m) => m.start > now && localDay(new Date(m.start)) === todayKey)
        .sort((a, b) => a.start - b.start)[0]
    : undefined

  return (
    <section className="px-2 py-2" aria-label={t('quickLog')}>
      <div className="px-1.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('quickLog')}
      </div>

      <div className="flex flex-col gap-1.5 px-1.5 pb-1.5">
        <div className="relative">
          <AnimatePresence>
            {sipCombo && (
              <motion.div
                key={sipCombo.serial}
                initial={{ opacity: 0, y: 8, scale: 0.65 }}
                animate={{ opacity: 1, y: 0, scale: [1.24, 1] }}
                exit={{ opacity: 0, y: -10, scale: 0.85 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                aria-live="polite"
                className={cn(
                  'pointer-events-none absolute -top-3 right-2 z-20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold leading-tight tracking-tight text-white shadow-md',
                  sipCombo.count >= 5
                    ? 'bg-success ring-2 ring-success/35'
                    : sipCombo.count >= 3
                      ? 'bg-water ring-2 ring-water/35'
                      : 'bg-water',
                )}
              >
                <span>×{sipCombo.count}</span>
                {sipCombo.count >= 2 && (
                  <span className="text-[10px] font-medium opacity-90">
                    +{format.ml(sipCombo.totalML)}
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={() => drink('sip')}
            className={cn(
              'group relative flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-lg border px-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              sipCombo
                ? 'border-water/45 bg-water-soft/45 hover:bg-water-soft/60'
                : 'border-foreground/15 bg-accent hover:bg-accent/85',
            )}
          >
            {sipCombo && (
              <motion.span
                key={sipCombo.serial}
                initial={{ opacity: 0.45, scale: 0.85 }}
                animate={{ opacity: 0, scale: 1.06 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-lg bg-water/30"
              />
            )}
            <span
              className={cn(
                'relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors',
                sipCombo ? 'bg-water text-white' : 'bg-primary text-primary-foreground',
              )}
            >
              <Droplet className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
            <span className="relative min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
              {t('oneSip')}
            </span>
            <span className="relative shrink-0 text-[11.5px] font-medium text-muted-foreground">
              +{format.ml(s.sipSizeML)}
            </span>
            <Kbd className="relative">A</Kbd>
          </motion.button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => drink('cup')}
            className="group flex h-9 items-center gap-2 rounded-lg border border-border/80 bg-secondary/45 px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
              <Check className="h-3 w-3" strokeWidth={2.4} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground/90">
              {t('logCup')}
            </span>
            <span className="shrink-0 text-[10.5px] text-muted-foreground">+{s.cupSizeML}</span>
            <Kbd>C</Kbd>
          </button>

          <button
            type="button"
            onClick={() => drink('half')}
            className="group flex h-9 items-center gap-2 rounded-lg border border-border/80 bg-secondary/45 px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground/90">
              {t('halfCup')}
            </span>
            <span className="shrink-0 text-[10.5px] text-muted-foreground">+{half}</span>
            <Kbd>H</Kbd>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        {inMeeting && status.meetingId ? (
          <div className="flex h-8.5 w-full items-center gap-2.5 rounded-lg bg-destructive/10 px-2">
            <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-destructive">
              <CalendarClock className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground">
              {status.meetingTitle || t('meetingQuiet')}
              {status.meetingEnd ? ` · ${format.clock(status.meetingEnd)}` : ''}
            </span>
            <button
              type="button"
              onClick={() => endMeeting(status.meetingId!)}
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/15"
            >
              {t('endMeeting')}
            </button>
          </div>
        ) : inDND ? (
          <button
            type="button"
            onClick={() => setDND(0)}
            className="group flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-destructive">
              <BellRing className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
              {t('dndOff')}
            </span>
            <span className="text-[11px] text-muted-foreground">{dndMeta}</span>
            <Kbd>D</Kbd>
          </button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="group flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
                  <BellOff className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
                  {t('doNotDisturb')}
                </span>
                {nextTodayMeeting && (
                  <span className="shrink-0 text-[11px] text-water">
                    {format.clock(nextTodayMeeting.start)}
                  </span>
                )}
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70" />
                <Kbd>D</Kbd>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => startMeeting(30)}>
                <span>{t('quickMeeting30')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => startMeeting(60)}>
                <span>{t('quickMeeting60')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openMeetings()}>
                <span>{t('scheduleMeeting')}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDND(60)}>
                <span>{message.hours(1)}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDND(120)}>
                <span>{message.hours(2)}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDND(-1)}>
                <span>{t('dndToday')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <button
          type="button"
          onClick={() => selectTab('focus')}
          className="group flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span
            className={cn(
              'flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md',
              focusActive
                ? focusBreak
                  ? 'bg-success-soft text-success'
                  : 'bg-focus-soft text-focus'
                : 'bg-secondary text-muted-foreground group-hover:text-foreground',
            )}
          >
            <Timer className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
            {focusActive
              ? focus.label || (focusBreak ? t('focusShortBreak') : t('focusActive'))
              : t('focus')}
          </span>
          <span
            className={cn(
              'shrink-0 text-[11px] tabular-nums',
              focusActive
                ? focusBreak
                  ? 'font-medium text-success'
                  : 'font-medium text-focus'
                : 'text-muted-foreground/80',
            )}
          >
            {focusActive
              ? formatTimerClock(focus.remainingSec)
              : message.minutes(s.focusMinutes)}
          </span>
          <Kbd>F</Kbd>
        </button>

        <button
          type="button"
          onClick={openMemoQuickAdd}
          className="group flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
            <ListTodo className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
            {nextMemo ? nextMemo.text : t('memoQuickEntry')}
          </span>
          {nextMemo?.remindAt ? (
            <span className="shrink-0 text-[11px] text-water">
              {format.clock(nextMemo.remindAt)}
            </span>
          ) : null}
          <Kbd>T</Kbd>
        </button>

        {latest && (
          <button
            type="button"
            onClick={() => remove(latest.id)}
            className="group flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
              <RotateCcw className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
              {t('undo')}{' '}
              <span className="text-[11px] opacity-75">
                · {format.clock(latest.at)} (+{format.ml(latest.amountML)})
              </span>
            </span>
            <div className="flex items-center gap-0.5">
              <Kbd>{undoMod}</Kbd>
              <Kbd>{undoKey}</Kbd>
            </div>
          </button>
        )}
      </div>
    </section>
  )
}
