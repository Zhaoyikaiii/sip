import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Input } from '../ui/input'
import { Switch } from '../ui/switch'
import type { SectionProps } from './types'

export function FocusSection({ values, patch }: SectionProps) {
  const { t, message } = useI18n()

  return (
    <section className="px-3 py-2.5">
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{t('focusDuration')}</span>
          <span>1–120 min</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[15, 25, 45, 60].map((n) => {
            const active = values.focusMinutes === n
            return (
              <button
                type="button"
                key={n}
                aria-pressed={active}
                onClick={() => patch({ focusMinutes: n })}
                className={cn(
                  'h-7 rounded-md border text-[11.5px] transition-colors',
                  active
                    ? 'border-foreground/30 bg-accent font-medium text-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {message.minutes(n)}
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-muted-foreground">{t('customMinutes')}</span>
          <div className="relative w-24">
            <Input
              type="number"
              min="1"
              max="120"
              inputMode="numeric"
              aria-label={t('focusDuration')}
              value={values.focusMinutes || ''}
              onChange={(e) => patch({ focusMinutes: Number(e.target.value) })}
              className="h-7 pr-9 text-right text-[12px]"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground">
              min
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor="focus-short-break"
            className="mb-1 block text-[11px] text-muted-foreground"
          >
            {t('focusShortBreakLabel')}
          </label>
          <div className="relative">
            <Input
              id="focus-short-break"
              type="number"
              min="1"
              max="60"
              inputMode="numeric"
              value={values.shortBreakMinutes || ''}
              onChange={(e) => patch({ shortBreakMinutes: Number(e.target.value) })}
              className="h-7 pr-9 text-right text-[12px]"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground">
              min
            </span>
          </div>
        </div>

        <div>
          <label
            htmlFor="focus-long-break"
            className="mb-1 block text-[11px] text-muted-foreground"
          >
            {t('focusLongBreakLabel')}
          </label>
          <div className="relative">
            <Input
              id="focus-long-break"
              type="number"
              min="1"
              max="60"
              inputMode="numeric"
              value={values.longBreakMinutes || ''}
              onChange={(e) => patch({ longBreakMinutes: Number(e.target.value) })}
              className="h-7 pr-9 text-right text-[12px]"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground">
              min
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{t('focusCyclesLabel')}</span>
          <span>1–12</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[2, 3, 4, 6].map((n) => {
            const active = values.focusCycles === n
            return (
              <button
                type="button"
                key={n}
                aria-pressed={active}
                onClick={() => patch({ focusCycles: n })}
                className={cn(
                  'h-7 rounded-md border text-[11.5px] tabular-nums transition-colors',
                  active
                    ? 'border-foreground/30 bg-accent font-medium text-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {n}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('focusQuietHydration')}</div>
          <div className="text-[11px] text-muted-foreground">{t('focusQuietHydrationHint')}</div>
        </div>
        <Switch
          checked={values.focusQuietHydration}
          aria-label={t('focusQuietHydration')}
          onCheckedChange={(checked) => patch({ focusQuietHydration: checked })}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('focusDrinkOnBreak')}</div>
          <div className="text-[11px] text-muted-foreground">{t('focusDrinkOnBreakHint')}</div>
        </div>
        <Switch
          checked={values.focusDrinkOnBreak}
          aria-label={t('focusDrinkOnBreak')}
          onCheckedChange={(checked) => patch({ focusDrinkOnBreak: checked })}
        />
      </div>
    </section>
  )
}
