import { useState } from 'react'
import { Droplet, Timer } from 'lucide-react'
import type { DailySummary, FocusDaySummary } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'
import type { LogScope } from './ActivityHeatmap'

export function WeekChart({
  week,
  focusWeek,
  scope = 'water',
}: {
  week: DailySummary[]
  focusWeek?: FocusDaySummary[]
  scope?: LogScope
}) {
  const { t, format, message } = useI18n()
  const [selected, setSelected] = useState<number | null>(null)

  const left = 40
  const right = 348
  const top = 16
  const bottom = 122
  const width = (right - left) / 7

  const focusDays: FocusDaySummary[] =
    focusWeek && focusWeek.length === week.length
      ? focusWeek
      : week.map((d) => ({ date: d.date, completedCount: 0, totalMinutes: 0 }))

  // Combined 7-day normalized view: side-by-side Water (% of goal) + Focus (% of 100m / max) bars.
  if (scope === 'all') {
    const maxWaterPct = Math.max(100, ...week.map((d) => (d.goalML > 0 ? (d.totalML * 100) / d.goalML : 0)))
    const maxFocusMin = Math.max(100, ...focusDays.map((d) => d.totalMinutes))
    const yWater = (d: DailySummary) => {
      const pct = d.goalML > 0 ? (d.totalML * 100) / d.goalML : 0
      return bottom - ((bottom - top) * Math.min(maxWaterPct, pct)) / maxWaterPct
    }
    const yFocus = (f: FocusDaySummary) =>
      bottom - ((bottom - top) * Math.min(maxFocusMin, f.totalMinutes)) / maxFocusMin

    const focusedWater = selected === null ? undefined : week[selected]
    const focusedFocus = selected === null ? undefined : focusDays[selected]
    const waterSum = week.reduce((n, d) => n + d.totalML, 0)
    const focusMinSum = focusDays.reduce((n, d) => n + d.totalMinutes, 0)

    return (
      <section className="px-3.5 py-2.5">
        <div className="mb-1.5 flex min-h-[18px] items-center justify-between gap-2 text-[11px]">
          {focusedWater && focusedFocus ? (
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="shrink-0 font-medium text-foreground">
                {format.shortDate(dayFrom(focusedWater.date))}
              </span>
              <div className="flex items-center gap-2.5 truncate">
                <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
                  <Droplet className="h-3 w-3 text-water" />
                  {format.ml(focusedWater.totalML)}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
                  <Timer className="h-3 w-3 text-focus" />
                  {message.focusSessionsCount(focusedFocus.completedCount)} (
                  {message.focusMinutesShort(focusedFocus.totalMinutes)})
                </span>
              </div>
            </div>
          ) : (
            <>
              <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                {t('logModeWeek')}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {format.ml(waterSum)} · {message.minutes(focusMinSum)}
              </span>
            </>
          )}
        </div>

        <div onMouseLeave={() => setSelected(null)}>
          <svg viewBox="0 0 360 144" className="block w-full overflow-visible" aria-label={t('chartHint')}>
            {[0, 50, 100].map((pct) => {
              const lineY = bottom - ((bottom - top) * pct) / maxWaterPct
              return (
                <g key={pct}>
                  <line
                    x1={left}
                    x2={right}
                    y1={lineY}
                    y2={lineY}
                    className="stroke-border"
                    strokeWidth="0.75"
                    strokeDasharray={pct === 100 ? '3 3' : undefined}
                  />
                  <text
                    x={left - 8}
                    y={lineY + 3.5}
                    textAnchor="end"
                    className="fill-muted-foreground text-[9.5px]"
                  >
                    {pct}%
                  </text>
                </g>
              )
            })}

            {week.map((d, i) => {
              const f = focusDays[i]
              const cx = left + (i + 0.5) * width
              const isToday = i === 6
              const isSelected = selected === i
              const wTop = yWater(d) - (d.totalML ? 0 : 2)
              const wH = Math.max(2, bottom - yWater(d))
              const fTop = yFocus(f) - (f.totalMinutes ? 0 : 2)
              const fH = Math.max(2, bottom - yFocus(f))

              return (
                <g
                  key={d.date}
                  role="button"
                  tabIndex={0}
                  className="cursor-pointer outline-none"
                  aria-label={`${format.shortDate(dayFrom(d.date))} · ${format.ml(d.totalML)} · ${message.minutes(f.totalMinutes)}`}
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
                    x={cx - 10}
                    width="9"
                    y={wTop}
                    height={wH}
                    rx="3"
                    className={cn(
                      d.totalML === 0
                        ? 'fill-secondary'
                        : d.totalML >= d.goalML
                          ? 'fill-success'
                          : 'fill-water',
                    )}
                  />
                  <rect
                    x={cx + 1}
                    width="9"
                    y={fTop}
                    height={fH}
                    rx="3"
                    className={cn(f.totalMinutes === 0 ? 'fill-secondary' : 'fill-focus')}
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

        <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-water" />
              {t('logScopeWater')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-focus" />
              {t('logScopeFocus')}
            </span>
          </div>
          <span>100% = {t('dailyGoal')}</span>
        </div>
      </section>
    )
  }

  // Focus-only 7-day chart
  if (scope === 'focus') {
    const maxVal = Math.max(60, ...focusDays.map((d) => d.totalMinutes))
    const step = maxVal > 180 ? 60 : maxVal > 90 ? 45 : 30
    const ceiling = Math.ceil((maxVal * 1.08) / step) * step
    const y = (mins: number) => bottom - ((bottom - top) * mins) / ceiling
    const ticks = [0, Math.round(ceiling / 2), ceiling]
    const sum = focusDays.reduce((n, d) => n + d.totalMinutes, 0)
    const focused = selected === null ? undefined : focusDays[selected]

    return (
      <section className="px-3.5 py-2.5">
        <div className="mb-1.5 flex min-h-[18px] items-center justify-between gap-2">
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
              <b className="font-semibold text-foreground">{message.minutes(Math.round(sum / 7))}</b>
            </span>
          )}
        </div>

        <div onMouseLeave={() => setSelected(null)}>
          <svg viewBox="0 0 360 144" className="block w-full overflow-visible" aria-label={t('focusWeeklyHeading')}>
            {ticks.map((n) => (
              <g key={n}>
                <line x1={left} x2={right} y1={y(n)} y2={y(n)} className="stroke-border" strokeWidth="0.75" />
                <text x={left - 8} y={y(n) + 3.5} textAnchor="end" className="fill-muted-foreground text-[9.5px]">
                  {n}m
                </text>
              </g>
            ))}

            {focusDays.map((d, i) => {
              const cx = left + (i + 0.5) * width
              const isToday = i === 6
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
                      d.totalMinutes === 0 ? 'fill-secondary' : isToday ? 'fill-focus' : 'fill-focus/60',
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

        <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            {t('weekTotal')}{' '}
            <b className="font-semibold text-foreground">{message.minutes(sum)}</b>
          </span>
          <span>{message.focusSessionsCount(focusDays.reduce((n, d) => n + d.completedCount, 0))}</span>
        </div>
      </section>
    )
  }

  // Water-only 7-day chart (original)
  const maxVal = Math.max(1000, ...week.map((d) => Math.max(d.goalML, d.totalML)))
  const step = maxVal > 4500 ? 2000 : maxVal > 2400 ? 1000 : 500
  const ceiling = Math.ceil((maxVal * 1.08) / step) * step
  const y = (amount: number) => bottom - ((bottom - top) * amount) / ceiling
  const ticks = [0, Math.round(ceiling / 2), ceiling]

  const targetLine = week
    .map(
      (d, i) =>
        `${i === 0 ? 'M' : 'L'}${left + i * width} ${y(d.goalML)} H${left + (i + 1) * width}`,
    )
    .join(' ')

  const sum = week.reduce((n, d) => n + d.totalML, 0)
  const focused = selected === null ? undefined : week[selected]

  return (
    <section className="px-3.5 py-2.5">
      <div className="mb-1.5 flex min-h-[18px] items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('weeklyIntake')}
        </span>
        {focused ? (
          <span className="text-[11px] font-medium text-foreground">
            {format.shortDate(dayFrom(focused.date))} · {format.ml(focused.totalML)} (
            {message.cups(focused.cups)})
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {t('dailyAverage')}{' '}
            <b className="font-semibold text-foreground">{format.ml(Math.round(sum / 7))}</b>
          </span>
        )}
      </div>

      <div onMouseLeave={() => setSelected(null)}>
        <svg viewBox="0 0 360 144" className="block w-full overflow-visible" aria-label={t('chartHint')}>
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
                {format.number(n)}
              </text>
            </g>
          ))}

          {week.map((d, i) => {
            const cx = left + (i + 0.5) * width
            const isToday = i === 6
            const reached = d.totalML >= d.goalML
            const isSelected = selected === i
            const barTop = y(d.totalML) - (d.totalML ? 0 : 2)
            const barHeight = Math.max(2, bottom - y(d.totalML))

            return (
              <g
                key={d.date}
                role="button"
                tabIndex={0}
                className="cursor-pointer outline-none"
                aria-label={`${format.shortDate(dayFrom(d.date))} · ${format.ml(d.totalML)} · ${message.cups(d.cups)}`}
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
                    reached
                      ? 'fill-success'
                      : isToday
                        ? 'fill-water'
                        : 'fill-foreground/30',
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

          <path
            d={targetLine}
            fill="none"
            className="stroke-muted-foreground/70"
            strokeDasharray="3 3"
            strokeWidth="1"
            pointerEvents="none"
          />
        </svg>
      </div>

      <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {t('weekTotal')}{' '}
          <b className="font-semibold text-foreground">{format.ml(sum)}</b>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 border-t border-dashed border-muted-foreground" />
          {t('dailyGoal')}
        </span>
      </div>
    </section>
  )
}
