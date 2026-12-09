import { useMemo } from 'react'
import { Droplet, Timer, Trash2 } from 'lucide-react'
import type { FocusSession, IntakeLog } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useUI } from '../../store/uiStore'
import { Button } from '../ui/button'
import type { LogScope } from './ActivityHeatmap'

type TimelineItem =
  | { kind: 'water'; id: string; at: number; record: IntakeLog }
  | { kind: 'focus'; id: string; at: number; session: FocusSession }

export function TodayTimeline({
  records,
  focusSessions,
  scope,
  removeDrink,
  removeFocus,
}: {
  records: IntakeLog[]
  focusSessions: FocusSession[]
  scope: LogScope
  removeDrink: (id: string) => void
  removeFocus: (id: string) => void
}) {
  const { t, message, format, cupName } = useI18n()

  const labelForDrink = (r: IntakeLog) => {
    if (r.kind === 'sip') return t('smallSip')
    if (r.kind === 'half') return `${cupName(r.cupName)} · ${t('halfCup')}`
    if (r.kind === 'custom') return `${cupName(r.cupName)} · ${t('customDrink')}`
    return cupName(r.cupName)
  }

  const items = useMemo<TimelineItem[]>(() => {
    const merged: TimelineItem[] = []
    if (scope === 'all' || scope === 'water') {
      for (const record of records) {
        merged.push({ kind: 'water', id: record.id, at: record.at, record })
      }
    }
    if (scope === 'all' || scope === 'focus') {
      for (const session of focusSessions) {
        merged.push({ kind: 'focus', id: session.id, at: session.endedAt, session })
      }
    }
    return merged.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
  }, [records, focusSessions, scope])

  const totalWaterML = records.reduce((sum, r) => sum + r.amountML, 0)
  const totalFocusCount = focusSessions.length

  return (
    <section className="px-3 py-2.5">
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('timeline')}
        </span>
        <span className="tabular-nums text-[11px] text-muted-foreground">
          {scope === 'all'
            ? `${format.ml(totalWaterML)} · ${message.focusSessionsCount(totalFocusCount)}`
            : message.entries(items.length)}
        </span>
      </div>

      {items.length > 0 ? (
        <ol className="relative m-0 flex list-none flex-col gap-1 p-0">
          {/* Continuous vertical timeline rail */}
          {items.length > 1 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-4 bottom-4 left-[11px] w-px bg-border/80"
            />
          )}

          {items.map((item) => {
            if (item.kind === 'water') {
              const r = item.record
              return (
                <li
                  key={`water-${r.id}`}
                  className="group relative flex min-h-[34px] items-center gap-2.5 rounded-lg py-1 pr-1.5 pl-0.5 transition-colors hover:bg-accent"
                >
                  <span className="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-water-soft text-water ring-2 ring-background">
                    <Droplet className="h-3 w-3" />
                  </span>

                  <time className="w-14 shrink-0 whitespace-nowrap tabular-nums text-[11.5px] font-medium text-muted-foreground">
                    {format.clock(r.at)}
                  </time>

                  <span className="min-w-0 flex-1 truncate text-[12px] text-foreground">
                    {labelForDrink(r)}
                  </span>

                  <span className="shrink-0 tabular-nums text-[11.5px] font-semibold text-water">
                    +{format.ml(r.amountML)}
                  </span>

                  <button
                    type="button"
                    title={t('deleteEntry')}
                    aria-label={message.deleteAt(format.clock(r.at), format.ml(r.amountML))}
                    onClick={() => removeDrink(r.id)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              )
            }

            const s = item.session
            const mins = Math.max(1, Math.round(s.actualSec / 60))
            const startClock = s.startedAt > 0 ? format.clock(s.startedAt) : ''
            const endClock = format.clock(s.endedAt)
            return (
              <li
                key={`focus-${s.id}`}
                className="group relative flex min-h-[36px] items-center gap-2.5 rounded-lg py-1 pr-1.5 pl-0.5 transition-colors hover:bg-accent"
              >
                <span className="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-focus-soft text-focus ring-2 ring-background">
                  <Timer className="h-3 w-3" />
                </span>

                <time
                  className="w-14 shrink-0 whitespace-nowrap tabular-nums text-[11.5px] font-medium text-muted-foreground"
                  title={startClock ? `${startClock}–${endClock}` : endClock}
                >
                  {endClock}
                </time>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-foreground">
                    {s.label || t('focusDefaultLabel')}
                  </div>
                  {startClock && (
                    <div className="tabular-nums text-[10.5px] leading-tight text-muted-foreground/80">
                      {startClock} – {endClock}
                    </div>
                  )}
                </div>

                <span
                  className={cn(
                    'shrink-0 rounded bg-focus-soft px-1.5 py-0.5 tabular-nums text-[11px] font-semibold text-focus',
                  )}
                >
                  {message.focusMinutesShort(mins)}
                </span>

                <button
                  type="button"
                  title={t('deleteEntry')}
                  aria-label={t('deleteEntry')}
                  onClick={() => removeFocus(s.id)}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/80 px-4 py-6 text-center">
          <div className="flex items-center gap-1.5">
            <Droplet className="h-3.5 w-3.5 text-water/70" />
            <Timer className="h-3.5 w-3.5 text-focus/70" />
          </div>
          <p className="m-0 text-[12px] font-medium text-foreground">{t('emptyTitle')}</p>
          <p className="m-0 max-w-[260px] text-[11px] text-muted-foreground">
            {t('timelineEmptyCombined')}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => useUI.getState().select('today')}
            >
              {t('startLog')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => useUI.getState().select('focus')}
            >
              {t('startFocusBtn')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
