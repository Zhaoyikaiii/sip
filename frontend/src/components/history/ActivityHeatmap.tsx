import { useMemo, useState } from 'react'
import { Droplet, Timer } from 'lucide-react'
import type { ActivityDay } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'

export type LogScope = 'all' | 'water' | 'focus'

function scoreForDay(day: ActivityDay, scope: LogScope): 0 | 1 | 2 | 3 | 4 {
  const ratio = day.waterGoalML > 0 ? day.waterML / day.waterGoalML : 0
  if (scope === 'water') {
    if (day.waterML <= 0) return 0
    if (ratio >= 1) return 4
    if (ratio >= 0.75) return 3
    if (ratio >= 0.4) return 2
    return 1
  }
  if (scope === 'focus') {
    if (day.focusCount <= 0 && day.focusMinutes <= 0) return 0
    if (day.focusCount >= 4 || day.focusMinutes >= 100) return 4
    if (day.focusCount >= 3 || day.focusMinutes >= 70) return 3
    if (day.focusCount >= 2 || day.focusMinutes >= 40) return 2
    return 1
  }
  // Combined rhythm score: 0..2 from water + 0..2 from focus.
  const waterPts = day.waterML <= 0 ? 0 : ratio >= 0.9 ? 2 : 1
  const focusPts =
    day.focusCount <= 0 && day.focusMinutes <= 0
      ? 0
      : day.focusCount >= 2 || day.focusMinutes >= 50
        ? 2
        : 1
  return Math.min(4, waterPts + focusPts) as 0 | 1 | 2 | 3 | 4
}

const CELL_STYLES: Record<LogScope, readonly [string, string, string, string, string]> = {
  all: [
    'bg-secondary/85',
    'bg-success/25',
    'bg-success/50',
    'bg-success/75',
    'bg-success',
  ],
  water: [
    'bg-secondary/85',
    'bg-water/25',
    'bg-water/50',
    'bg-water/75',
    'bg-water',
  ],
  focus: [
    'bg-secondary/85',
    'bg-focus/25',
    'bg-focus/50',
    'bg-focus/75',
    'bg-focus',
  ],
}

export function ActivityHeatmap({
  days,
  scope,
}: {
  days: ActivityDay[]
  scope: LogScope
}) {
  const { t, message, format, locale } = useI18n()
  const [hovered, setHovered] = useState<string | null>(null)

  const todayDate = days[days.length - 1]?.date ?? ''

  const { columns, monthLabels, activeCount, totalFocusCount, totalWaterML, byDate } = useMemo(() => {
    const cols: (ActivityDay | null)[][] = []
    for (let i = 0; i < days.length; i += 7) {
      const col: (ActivityDay | null)[] = []
      for (let r = 0; r < 7; r++) {
        col.push(days[i + r] ?? null)
      }
      cols.push(col)
    }

    const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short' })
    const labels: { col: number; text: string }[] = []
    let lastMonth = -1
    let lastCol = -99
    cols.forEach((col, colIdx) => {
      const first = col.find(Boolean)
      if (!first) return
      const m = dayFrom(first.date).getMonth()
      if (m !== lastMonth) {
        if (colIdx - lastCol >= 3) {
          labels.push({ col: colIdx, text: monthFmt.format(dayFrom(first.date)) })
          lastCol = colIdx
        }
        lastMonth = m
      }
    })

    let active = 0
    let focusSum = 0
    let waterSum = 0
    const map = new Map<string, ActivityDay>()
    for (const d of days) {
      map.set(d.date, d)
      focusSum += d.focusCount
      waterSum += d.waterML
      if (scoreForDay(d, scope) > 0) active++
    }
    return {
      columns: cols,
      monthLabels: labels,
      activeCount: active,
      totalFocusCount: focusSum,
      totalWaterML: waterSum,
      byDate: map,
    }
  }, [days, scope, locale])

  const inspected = hovered ? byDate.get(hovered) : undefined
  const palette = CELL_STYLES[scope]
  const weekdayTicks = locale === 'zh-CN' ? ['一', '', '三', '', '五', '', '日'] : ['M', '', 'W', '', 'F', '', 'S']

  return (
    <section className="px-3.5 pt-2.5 pb-3" aria-label={t('heatmapTitle')}>
      {/* Single-line inspection / summary bar */}
      <div className="mb-2 flex min-h-[18px] items-center justify-between gap-2 text-[11px]">
        {inspected ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <span className="shrink-0 font-medium text-foreground">
              {format.shortDate(dayFrom(inspected.date))}
            </span>
            {inspected.waterML === 0 && inspected.focusCount === 0 ? (
              <span className="truncate text-muted-foreground">{t('heatmapEmptyDay')}</span>
            ) : (
              <div className="flex min-w-0 items-center gap-2.5 truncate">
                <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
                  <Droplet className="h-3 w-3 shrink-0 text-water" />
                  <span>{format.ml(inspected.waterML)}</span>
                  <span className="text-muted-foreground">
                    ({inspected.waterGoalML > 0 ? Math.floor((inspected.waterML * 100) / inspected.waterGoalML) : 0}%)
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
                  <Timer className="h-3 w-3 shrink-0 text-focus" />
                  <span>{message.focusSessionsCount(inspected.focusCount)}</span>
                  {inspected.focusMinutes > 0 && (
                    <span className="text-muted-foreground">
                      ({message.focusMinutesShort(inspected.focusMinutes)})
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        ) : (
          <>
            <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              {t('heatmapTitle')}
            </span>
            <span className="truncate tabular-nums text-muted-foreground">
              {scope === 'water'
                ? `${format.ml(totalWaterML)}`
                : scope === 'focus'
                  ? message.focusSessionsCount(totalFocusCount)
                  : `${message.activeDays(activeCount)} · ${message.focusSessionsCount(totalFocusCount)}`}
            </span>
          </>
        )}
      </div>

      {/* Month header aligned with columns */}
      <div className="mb-1 flex items-center pl-4.5">
        <div
          className="grid flex-1 gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))` }}
        >
          {columns.map((_, colIdx) => {
            const label = monthLabels.find((m) => m.col === colIdx)
            return (
              <span
                key={colIdx}
                className="overflow-visible whitespace-nowrap text-[9.5px] leading-none text-muted-foreground/80"
              >
                {label ? label.text : ''}
              </span>
            )
          })}
        </div>
      </div>

      {/* 7 rows (Mon..Sun) x 16 weeks grid */}
      <div className="flex items-stretch gap-1.5" onMouseLeave={() => setHovered(null)}>
        <div className="grid w-3 shrink-0 grid-rows-7 gap-[3px]">
          {weekdayTicks.map((lbl, idx) => (
            <span
              key={idx}
              className="flex items-center justify-end text-[9px] leading-none text-muted-foreground/75"
            >
              {lbl}
            </span>
          ))}
        </div>

        <div
          className="grid flex-1 gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))` }}
        >
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="grid grid-rows-7 gap-[3px]">
              {col.map((day, rowIdx) => {
                if (!day) {
                  return <span key={rowIdx} className="aspect-square w-full" aria-hidden="true" />
                }
                const level = scoreForDay(day, scope)
                const isToday = day.date === todayDate
                const isHovered = hovered === day.date
                return (
                  <button
                    key={day.date}
                    type="button"
                    aria-label={`${format.shortDate(dayFrom(day.date))} · ${format.ml(day.waterML)} · ${message.focusSessionsCount(day.focusCount)}`}
                    onMouseEnter={() => setHovered(day.date)}
                    onFocus={() => setHovered(day.date)}
                    onClick={() => setHovered(day.date === hovered ? null : day.date)}
                    className={cn(
                      'aspect-square w-full rounded-[3px] transition-transform focus-visible:outline-none',
                      palette[level],
                      isToday && 'ring-1 ring-foreground/55',
                      isHovered && 'scale-110 ring-1 ring-foreground',
                    )}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Footer legend */}
      <div className="mt-2 flex items-center justify-between text-[10.5px] text-muted-foreground">
        <span className="tabular-nums">{message.activeDays(activeCount)}</span>
        <div className="flex items-center gap-1">
          <span>{t('heatmapLess')}</span>
          {palette.map((cls, lvl) => (
            <span key={lvl} className={cn('h-2.5 w-2.5 rounded-[2px]', cls)} aria-hidden="true" />
          ))}
          <span>{t('heatmapMore')}</span>
        </div>
      </div>
    </section>
  )
}
