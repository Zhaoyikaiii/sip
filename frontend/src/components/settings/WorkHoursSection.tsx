import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Switch } from '../ui/switch'
import { TimeRange } from './TimeRange'
import type { SectionProps } from './types'

export function WorkHoursSection({ values, patch }: SectionProps) {
  const { t, format } = useI18n()

  return (
    <section className="px-3.5 py-3">
      <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('workHours')}
      </div>
      <TimeRange values={values} patch={patch} />

      <div className="mt-2 grid grid-cols-7 gap-1" aria-label={t('workdays')}>
        {format.workdays.map((day, i) => {
          const active = !!(values.workdaysMask & (1 << i))
          return (
            <button
              type="button"
              key={day.long}
              aria-label={day.long}
              aria-pressed={active}
              onClick={() => patch({ workdaysMask: values.workdaysMask ^ (1 << i) })}
              className={cn(
                'h-7 rounded-md border text-[11px] transition-colors',
                active
                  ? 'border-foreground/30 bg-accent font-medium text-foreground'
                  : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              {day.short}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[12.5px] text-foreground">{t('lunchQuiet')}</span>
        <Switch
          checked={values.lunchEnabled}
          aria-label={t('lunchQuiet')}
          onCheckedChange={(checked) => patch({ lunchEnabled: checked })}
        />
      </div>
      {values.lunchEnabled && (
        <div className="mt-2">
          <TimeRange values={values} patch={patch} lunch />
        </div>
      )}
    </section>
  )
}
