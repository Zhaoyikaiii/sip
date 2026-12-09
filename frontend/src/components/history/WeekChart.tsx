import { useState } from 'react'
import type { DailySummary } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'

export function WeekChart({ week }: { week: DailySummary[] }) {
  const { t, format, message } = useI18n()
  const [selected, setSelected] = useState<number | null>(null)

  const maxVal = Math.max(1000, ...week.map((d) => Math.max(d.goalML, d.totalML)))
  const step = maxVal > 4500 ? 2000 : maxVal > 2400 ? 1000 : 500
  const ceiling = Math.ceil((maxVal * 1.08) / step) * step

  const left = 40
  const right = 348
  const top = 16
  const bottom = 128
  const width = (right - left) / 7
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
    <section className="px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('weeklyIntake')}
        </span>
        {focused ? (
          <span className="text-[11px] font-medium text-foreground">
            {format.shortDate(dayFrom(focused.date))} · {format.ml(focused.totalML)} (
            {message.cups(focused.cups)}){focused.sips > 0 && ` · ${message.sips(focused.sips)}`}
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {t('dailyAverage')}{' '}
            <b className="font-semibold text-foreground">{format.ml(Math.round(sum / 7))}</b>
          </span>
        )}
      </div>

      <div onMouseLeave={() => setSelected(null)}>
        <svg viewBox="0 0 360 152" className="block w-full overflow-visible" aria-label={t('chartHint')}>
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
                aria-label={`${format.shortDate(dayFrom(d.date))} · ${format.ml(d.totalML)} · ${message.cups(d.cups)} · ${message.sips(d.sips)}`}
                onMouseEnter={() => setSelected(i)}
                onFocus={() => setSelected(i)}
                onBlur={() => setSelected(null)}
                onClick={() => setSelected(i)}
              >
                <rect
                  x={cx - width / 2 + 2}
                  width={width - 4}
                  y={top - 6}
                  height={bottom - top + 28}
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
                  y={bottom + 16}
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

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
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
