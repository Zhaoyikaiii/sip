import { ChevronRight } from 'lucide-react'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'
import { useUI } from '../../store/uiStore'

export function WeekStrip({ data }: { data: Dashboard }) {
  const { t, format } = useI18n()
  const { week, today } = data
  const reached = week.filter((d) => d.totalML >= d.goalML).length
  const select = useUI((s) => s.select)

  return (
    <section className="px-3.5 py-2.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            {t('lastWeek')}
          </span>
          <span className="text-[11px] text-muted-foreground">
            <b className="font-semibold text-foreground">{format.number(reached)}</b> /{' '}
            {t('weekTarget')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => select('history')}
          aria-label={t('viewHistory')}
          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <span>{t('history')}</span>
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const done = d.totalML >= d.goalML
          const current = d.date === today.date
          const ratio = Math.min(1, d.goalML > 0 ? d.totalML / d.goalML : 0)
          const barHeight = d.totalML > 0 ? Math.max(16, Math.round(ratio * 100)) : 0

          return (
            <button
              key={d.date}
              type="button"
              onClick={() => select('history')}
              title={`${format.shortDate(dayFrom(d.date))} · ${format.number(d.totalML)} / ${format.ml(d.goalML)}`}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-md py-1 transition-colors hover:bg-accent',
                current && 'bg-accent/70',
              )}
            >
              <div className="flex h-8 w-3 items-end overflow-hidden rounded-[3px] bg-secondary">
                {barHeight > 0 && (
                  <div
                    style={{ height: `${barHeight}%` }}
                    className={cn(
                      'w-full rounded-[3px] transition-all',
                      done ? 'bg-success' : current ? 'bg-water' : 'bg-foreground/35',
                    )}
                  />
                )}
              </div>
              <span
                className={cn(
                  'text-[10px] leading-none',
                  current ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {current ? t('todayShort') : format.weekday(dayFrom(d.date))}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
