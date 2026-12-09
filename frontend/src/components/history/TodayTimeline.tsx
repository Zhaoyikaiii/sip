import { Droplet, Trash2 } from 'lucide-react'
import type { IntakeLog } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { useUI } from '../../store/uiStore'
import { Button } from '../ui/button'

export function TodayTimeline({
  records,
  remove,
}: {
  records: IntakeLog[]
  remove: (id: string) => void
}) {
  const { t, message, format, cupName } = useI18n()

  const labelFor = (r: IntakeLog) => {
    if (r.kind === 'sip') return t('smallSip')
    if (r.kind === 'half') return `${cupName(r.cupName)} · ${t('halfCup')}`
    if (r.kind === 'custom') return `${cupName(r.cupName)} · ${t('customDrink')}`
    return cupName(r.cupName)
  }

  return (
    <section className="px-2 py-2.5">
      <div className="mb-1.5 flex items-center justify-between px-1.5">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('timeline')}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {message.entries(records.length)}
        </span>
      </div>

      {records.length > 0 ? (
        <ol className="flex flex-col gap-0.5">
          {records.map((r) => (
            <li
              key={r.id}
              className="group flex h-9 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-accent"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-water" />
              <time className="w-16 shrink-0 text-[12px] font-medium text-foreground">
                {format.clock(r.at)}
              </time>
              <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">
                {labelFor(r)}
              </span>
              <span className="text-[12px] font-semibold text-foreground">
                +{format.ml(r.amountML)}
              </span>
              <button
                type="button"
                title={t('deleteEntry')}
                aria-label={message.deleteAt(format.clock(r.at), format.ml(r.amountML))}
                onClick={() => remove(r.id)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-60 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
          <Droplet className="h-4 w-4 text-muted-foreground/50" />
          <p className="text-[12.5px] font-medium text-foreground">{t('emptyTitle')}</p>
          <p className="text-[11.5px] text-muted-foreground">{t('emptyHint')}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => useUI.getState().select('today')}
            className="mt-1.5"
          >
            {t('startLog')}
          </Button>
        </div>
      )}
    </section>
  )
}
