import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Input } from '../ui/input'
import type { SectionProps } from './types'

export function CupSection({ values, patch }: SectionProps) {
  const { t, presets, cupName, storedCupName, format } = useI18n()

  return (
    <section className="px-3.5 py-3">
      <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('myCup')}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {presets.map((c) => {
          const active = values.cupName === c.name && values.cupSizeML === c.size
          return (
            <button
              type="button"
              key={c.size}
              aria-pressed={active}
              onClick={() => patch({ cupName: c.name, cupSizeML: c.size })}
              className={cn(
                'flex h-8 items-center justify-between rounded-md border px-2.5 text-[12px] transition-colors',
                active
                  ? 'border-foreground/30 bg-accent font-medium text-foreground'
                  : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              <span className="truncate">{c.label}</span>
              <span className="text-[11px] opacity-70">{format.ml(c.size)}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-2.5 grid grid-cols-[1.35fr_1fr] gap-2">
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          {t('cupName')}
          <Input
            maxLength={64}
            value={cupName(values.cupName)}
            onChange={(e) => patch({ cupName: storedCupName(e.target.value) })}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          {t('capacity')}
          <div className="relative">
            <Input
              type="number"
              min="1"
              max="5000"
              inputMode="numeric"
              value={values.cupSizeML || ''}
              onChange={(e) => patch({ cupSizeML: Number(e.target.value) })}
              className="pr-8"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
              ml
            </span>
          </div>
        </label>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-muted-foreground">{t('sipSize')}</span>
        <div className="flex items-center gap-1">
          {[30, 50, 80].map((n) => {
            const active = values.sipSizeML === n
            return (
              <button
                key={n}
                type="button"
                aria-pressed={active}
                onClick={() => patch({ sipSizeML: n })}
                className={cn(
                  'h-7 rounded-md border px-2 text-[11px] transition-colors',
                  active
                    ? 'border-foreground/30 bg-accent font-medium text-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {n} ml
              </button>
            )
          })}
          <div className="relative w-18">
            <Input
              type="number"
              min="10"
              max="500"
              inputMode="numeric"
              aria-label={t('sipSize')}
              value={values.sipSizeML || ''}
              onChange={(e) => patch({ sipSizeML: Number(e.target.value) })}
              className="h-7 pr-7 text-right text-[11.5px]"
            />
            <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
              ml
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
