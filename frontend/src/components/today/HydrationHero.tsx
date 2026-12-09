import { Check } from 'lucide-react'
import { motion } from 'motion/react'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'

export function HydrationHero({ data }: { data: Dashboard }) {
  const { t, message, format, cupName } = useI18n()
  const { settings: s, today } = data
  const targetCups = Math.ceil(s.dailyGoalML / s.cupSizeML)
  const reached = today.percent >= 100
  const remainingML = Math.max(0, s.dailyGoalML - today.totalML)
  const fillPercent = Math.min(100, Math.max(0, today.percent))

  return (
    <section className="px-3.5 py-3.5" aria-label={t('intake')}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <strong className="text-[32px] font-semibold leading-none tracking-[-0.04em] text-foreground">
            {format.number(today.totalML)}
          </strong>
          <span className="text-[12.5px] font-medium text-muted-foreground">
            / {format.ml(s.dailyGoalML)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {reached && (
            <span className="inline-flex items-center gap-1 rounded bg-success-soft px-1.5 py-0.5 text-[10.5px] font-medium text-success">
              <Check className="h-3 w-3" strokeWidth={2.5} />
              {t('goalMet')}
            </span>
          )}
          <span
            className={cn(
              'text-[15px] font-semibold tracking-tight',
              reached ? 'text-success' : 'text-foreground',
            )}
          >
            {format.percent(today.percent)}
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={t('goalProgress')}
        aria-valuenow={fillPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary"
      >
        <motion.div
          initial={false}
          animate={{ width: `${fillPercent}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
          className={cn(
            'h-full rounded-full transition-colors',
            reached ? 'bg-success' : 'bg-water',
          )}
        />
        <span className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-background/40" />
        <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-background/40" />
        <span className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-background/40" />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11.5px] text-muted-foreground">
        <span>
          <b className="font-medium text-foreground">{format.number(today.cups)}</b> /{' '}
          {message.cups(targetCups)}
          {!reached && ` · ${message.remaining(format.ml(remainingML))}`}
        </span>
        <span className="truncate">
          {cupName(s.cupName)} · {format.ml(s.cupSizeML)}
        </span>
      </div>
      {today.sips > 0 && (
        <p className="mt-1.5 text-[11.5px] text-muted-foreground">
          <b className="font-medium text-foreground">{message.sips(today.sips)}</b> · {t('sipVolumeUnknown')}
        </p>
      )}
    </section>
  )
}
