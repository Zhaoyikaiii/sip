import { BellOff, BellRing, Check, ChevronRight, Droplet, RotateCcw } from 'lucide-react'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { Button } from '../ui/button'
import { Kbd } from '../ui/kbd'

export function ActionList({
  data,
  drink,
  remove,
  setDND,
}: {
  data: Dashboard
  drink: (half: boolean, sips?: number, amount?: number) => void
  remove: (id: string) => void
  setDND: (minutes: number) => void
}) {
  const { t, message, format } = useI18n()
  const { settings: s, records, status, pausedToday } = data
  const half = Math.ceil(s.cupSizeML / 2)
  const latest = records[0]
  const inDND = pausedToday || status.mode === 'dnd' || status.mode === 'paused'
  const dndMeta =
    status.mode === 'dnd'
      ? message.minutes(Math.max(1, status.dndMinutes))
      : t('dndToday')

  return (
    <section className="px-2 py-2" aria-label="Actions">
      <div className="px-2 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('today')}
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="px-2 text-xs text-muted-foreground">{t('smallDrinks')}</p>
        <div className="flex gap-2 px-2 py-1">
          <Button onClick={() => drink(false, 1)}>{t('oneSip')} <Kbd>⏎</Kbd></Button>
          <Button variant="secondary" onClick={() => drink(false, 2)}>{t('twoSips')}</Button>
        </div>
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

        {inDND ? (
          <button
            type="button"
            onClick={() => setDND(0)}
            className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-destructive">
              <BellRing className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
              {t('dndOff')}
            </span>
            <span className="text-[11px] text-muted-foreground">{dndMeta}</span>
            <Kbd>D</Kbd>
          </button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground group-hover:text-foreground">
                  <BellOff className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground group-hover:text-foreground">
                  {t('doNotDisturb')}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70" />
                <Kbd>D</Kbd>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onSelect={() => setDND(30)}>
                <span>{message.minutes(30)}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDND(60)}>
                <span>{message.hours(1)}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDND(120)}>
                <span>{message.hours(2)}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDND(-1)}>
                <span>{t('dndToday')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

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
                · {format.clock(latest.at)} ({latest.sips ? t(latest.sips === 1 ? 'oneSip' : 'twoSips') : '+' + format.ml(latest.amountML)})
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
