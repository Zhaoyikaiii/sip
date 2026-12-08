import { Check, Droplet, RotateCcw } from 'lucide-react'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { Kbd } from '../ui/kbd'

export function ActionList({
  data,
  drink,
  remove,
}: {
  data: Dashboard
  drink: (half: boolean) => void
  remove: (id: string) => void
}) {
  const { t, format } = useI18n()
  const { settings: s, records } = data
  const half = Math.ceil(s.cupSizeML / 2)
  const latest = records[0]

  return (
    <section className="px-2 py-2" aria-label="Actions">
      <div className="px-2 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('today')}
      </div>
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={() => drink(false)}
          className="group flex h-10 w-full items-center gap-2.5 rounded-lg bg-accent px-2 text-left transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {t('logCup')}
          </span>
          <span className="text-[11.5px] font-medium text-muted-foreground">
            +{format.ml(s.cupSizeML)}
          </span>
          <Kbd>⏎</Kbd>
        </button>

        <button
          type="button"
          onClick={() => drink(true)}
          className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
            <Droplet className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground/90">
            {t('halfCup')}
          </span>
          <span className="text-[11.5px] text-muted-foreground">+{format.ml(half)}</span>
          <Kbd>H</Kbd>
        </button>

        {latest && (
          <button
            type="button"
            onClick={() => remove(latest.id)}
            className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
              <RotateCcw className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
              {t('undo')}{' '}
              <span className="text-[11px] opacity-75">
                · {format.clock(latest.at)} (+{format.ml(latest.amountML)})
              </span>
            </span>
            <div className="flex items-center gap-0.5">
              <Kbd>⌘</Kbd>
              <Kbd>Z</Kbd>
            </div>
          </button>
        )}
      </div>
    </section>
  )
}
