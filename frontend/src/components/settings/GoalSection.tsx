import { Minus, Plus } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Button } from '../ui/button'
import type { SectionProps } from './types'

export function GoalSection({ values, patch }: SectionProps) {
  const { t, message, format } = useI18n()

  return (
    <section className="px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('dailyGoal')}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {values.cupSizeML > 0
            ? message.approxCups(Math.ceil(values.dailyGoalML / values.cupSizeML))
            : t('enterCapacity')}
        </span>
      </div>

      <div className="flex items-center justify-between rounded-md border border-border bg-secondary/40 p-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('lessGoal')}
          disabled={values.dailyGoalML <= 100}
          onClick={() => patch({ dailyGoalML: Math.max(100, values.dailyGoalML - 100) })}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <div className="text-[12px] text-muted-foreground">
          <strong className="text-[18px] font-semibold tracking-tight text-foreground">
            {format.number(values.dailyGoalML)}
          </strong>{' '}
          ml
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('moreGoal')}
          disabled={values.dailyGoalML >= 10000}
          onClick={() => patch({ dailyGoalML: Math.min(10000, values.dailyGoalML + 100) })}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {[1500, 2000, 2500].map((n) => {
          const active = values.dailyGoalML === n
          return (
            <button
              type="button"
              key={n}
              aria-pressed={active}
              onClick={() => patch({ dailyGoalML: n })}
              className={cn(
                'h-7 rounded-md border text-[11.5px] transition-colors',
                active
                  ? 'border-foreground/30 bg-accent font-medium text-foreground'
                  : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              {format.ml(n)}
            </button>
          )
        })}
      </div>
    </section>
  )
}
