import {
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Droplet,
  Droplets,
  RotateCcw,
} from 'lucide-react'
import type { Dashboard } from '../../api/generated'
import type { DrinkKind } from '../../hooks/useHydration'
import { useI18n } from '../../i18n/useI18n'
import { localDay } from '../../lib/format'
import { useUI } from '../../store/uiStore'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { Kbd } from '../ui/kbd'

const isMac =
  typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent)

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
  const select = useUI((s) => s.select)
  const { settings: s, records, status, pausedToday, meetings } = data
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

      <div className="grid grid-cols-2 gap-1.5 px-1.5 pb-1.5">
        <button
          type="button"
          onClick={() => drink('sip')}
          className="group flex h-9.5 items-center gap-2 rounded-lg border border-foreground/15 bg-accent px-2.5 text-left transition-colors hover:bg-accent/85 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Droplet className="h-3 w-3" strokeWidth={2.4} />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
            {t('oneSip')}
          </span>
          <span className="shrink-0 text-[10.5px] text-muted-foreground">+{s.sipSizeML}</span>
          <Kbd>⏎</Kbd>
        </button>

        <button
          type="button"
          onClick={() => drink('sip', s.sipSizeML * 2)}
          className="group flex h-9.5 items-center gap-2 rounded-lg border border-border/80 bg-secondary/45 px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
            <Droplets className="h-3 w-3" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground/90">
            {t('twoSips')}
          </span>
          <span className="shrink-0 text-[10.5px] text-muted-foreground">+{s.sipSizeML * 2}</span>
        </button>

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
              <DropdownMenuItem onSelect={() => select('settings')}>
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
              <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
              <Kbd>Z</Kbd>
            </div>
          </button>
        )}
      </div>
    </section>
  )
}
