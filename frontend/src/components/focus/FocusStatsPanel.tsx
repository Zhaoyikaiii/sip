import { useState } from 'react'
import { Flame, Timer, Trash2 } from 'lucide-react'
import type { FocusStats } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'
import { Separator } from '../ui/separator'

export function FocusStatsPanel({
  stats,
  onDeleteSession,
}: {
  stats: FocusStats
  onDeleteSession: (id: string) => void
}) {
  const { t, message, format } = useI18n()
  const [selected, setSelected] = useState<number | null>(null)

  const week = stats.week
  const weekMinutes = week.reduce((sum, d) => sum + d.totalMinutes, 0)
  const weekCount = week.reduce((sum, d) => sum + d.completedCount, 0)
  const maxVal = Math.max(60, ...week.map((d) => d.totalMinutes))
  const step = maxVal > 180 ? 60 : maxVal > 90 ? 45 : 30
  const ceiling = Math.ceil((maxVal * 1.1) / step) * step

  const left = 36
  const right = 348
  const top = 14
  const bottom = 114
  const width = (right - left) / Math.max(1, week.length)
  const y = (mins: number) => bottom - ((bottom - top) * mins) / ceiling
  const ticks = [0, Math.round(ceiling / 2), ceiling]
  const focused = selected === null ? undefined : week[selected]

  return (
    <div className="flex flex-col">
      {/* Today summary */}
      <section className="px-3.5 pt-3 pb-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              {t('focusTodayHeading')}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[26px] leading-none font-semibold tracking-tight tabular-nums text-foreground">
                {message.minutes(stats.todayMinutes)}
              </span>
              <span className="text-[12px] text-muted-foreground">
                · {message.focusSessionsCount(stats.todayCount)}
              </span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              {t('weekTotal')}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold tabular-nums text-foreground">
              <Flame className="h-3.5 w-3.5 text-focus" />
              <span>{message.focusSessionsCount(weekCount)}</span>
              <span className="font-normal text-muted-foreground">({message.minutes(weekMinutes)})</span>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* 7-day bar chart */}
      <section className="px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            {t('focusWeeklyHeading')}
          </span>
          {focused ? (
            <span className="text-[11px] font-medium text-foreground">
              {format.shortDate(dayFrom(focused.date))} · {message.minutes(focused.totalMinutes)} (
              {message.focusSessionsCount(focused.completedCount)})
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              {t('dailyAverage')}{' '}
              <b className="font-semibold text-foreground">
                {message.minutes(Math.round(weekMinutes / 7))}
              </b>
            </span>
          )}
        </div>

        <div onMouseLeave={() => setSelected(null)}>
          <svg viewBox="0 0 360 136" className="block w-full overflow-visible" aria-label={t('focusWeeklyHeading')}>
            {ticks.map((n) => (
              <g key={n}>
                <line
                  x1={left}
                  x2={right}
                  y1={y(n)}
                  y2={y(n)}
                  className="stroke-border"
                  strokeWidth="0.75"
                />
                <text
                  x={left - 8}
                  y={y(n) + 3.5}
                  textAnchor="end"
                  className="fill-muted-foreground text-[9.5px]"
                >
                  {n}m
                </text>
              </g>
            ))}

            {week.map((d, i) => {
              const cx = left + (i + 0.5) * width
              const isToday = i === week.length - 1
              const isSelected = selected === i
              const barTop = y(d.totalMinutes) - (d.totalMinutes ? 0 : 2)
              const barHeight = Math.max(2, bottom - y(d.totalMinutes))

              return (
                <g
                  key={d.date}
                  role="button"
                  tabIndex={0}
                  className="cursor-pointer outline-none"
                  aria-label={`${format.shortDate(dayFrom(d.date))} · ${message.minutes(d.totalMinutes)}`}
                  onMouseEnter={() => setSelected(i)}
                  onFocus={() => setSelected(i)}
                  onBlur={() => setSelected(null)}
                  onClick={() => setSelected(i)}
                >
                  <rect
                    x={cx - width / 2 + 2}
                    width={width - 4}
                    y={top - 6}
                    height={bottom - top + 26}
                    rx="6"
                    className={cn(isSelected ? 'fill-accent' : 'fill-transparent')}
                  />
                  <rect
                    x={cx - 9}
                    width="18"
                    y={barTop}
                    height={barHeight}
                    rx="4"
                    className={cn(
                      d.totalMinutes === 0
                        ? 'fill-secondary'
                        : isToday
                          ? 'fill-focus'
                          : 'fill-focus/55',
                    )}
                  />
                  <text
                    x={cx}
                    y={bottom + 15}
                    textAnchor="middle"
                    className={cn(
                      'text-[10px]',
                      isToday ? 'fill-foreground font-semibold' : 'fill-muted-foreground',
                    )}
                  >
                    {isToday ? t('todayShort') : format.weekday(dayFrom(d.date))}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      </section>

      <Separator />

      {/* Today's completed sessions */}
      <section className="px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            {t('focusSessionsHeading')}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {message.focusSessionsCount(stats.todaySessions.length)}
          </span>
        </div>

        {stats.todaySessions.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border/80 px-4 py-5 text-center">
            <Timer className="h-4 w-4 text-muted-foreground/60" />
            <div className="text-[12px] font-medium text-foreground">{t('focusEmptyTitle')}</div>
            <p className="m-0 text-[11px] text-muted-foreground">{t('focusEmptyHint')}</p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {stats.todaySessions.map((sess) => {
              const mins = Math.max(1, Math.round(sess.actualSec / 60))
              return (
                <li
                  key={sess.id}
                  className="group flex h-8 items-center justify-between gap-2 rounded-md px-2 text-[12px] transition-colors hover:bg-accent"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-focus" />
                    <span className="shrink-0 tabular-nums text-[11.5px] text-muted-foreground">
                      {format.clock(sess.endedAt)}
                    </span>
                    <span className="truncate font-medium text-foreground">
                      {sess.label || t('focusDefaultLabel')}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded bg-focus-soft px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-focus">
                      {message.focusMinutesShort(mins)}
                    </span>
                    <button
                      type="button"
                      aria-label={t('deleteEntry')}
                      onClick={() => onDeleteSession(sess.id)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/15 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
