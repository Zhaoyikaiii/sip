import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw } from 'lucide-react'
import { motion } from 'motion/react'
import { api, dashboardKey } from '../../api/client'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Kbd } from '../ui/kbd'

type Mode = 'log' | 'level'

export function CupLevelView({
  data,
  logAmount,
  refill,
  refilling,
}: {
  data: Dashboard
  logAmount: (ml: number) => void
  refill: () => void
  refilling: boolean
}) {
  const { t, format } = useI18n()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('log')
  const [value, setValue] = useState('')
  const client = useQueryClient()

  const level = useMutation({
    mutationFn: (ml: number) => api.setCupLevel(ml),
    scope: { id: 'intake-writes' },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: dashboardKey })
    },
  })

  const remainingML = Math.max(0, data.cup.remainingML)
  const capacity = data.settings.cupSizeML
  const percent = Math.min(100, Math.round((100 * remainingML) / capacity))
  const empty = remainingML === 0
  const full = remainingML >= capacity

  const ml = Number(value)
  const validInt = value.trim() !== '' && Number.isInteger(ml)
  const canSubmit =
    mode === 'log'
      ? validInt && ml >= 1 && ml <= 5000
      : validInt && ml >= 0 && ml <= capacity && !level.isPending

  const logPresets = [100, 150, 200].filter((n) => n < capacity)
  const halfCapacity = Math.round(capacity / 2)

  const submitCustom = () => {
    if (!canSubmit) return
    if (mode === 'log') {
      logAmount(ml)
    } else {
      level.mutate(ml)
    }
    setValue('')
    setOpen(false)
  }

  return (
    <section className="border-b border-border px-3.5 py-2" aria-label={t('level')}>
      <div className="flex items-center gap-2.5">
        <div
          role="img"
          aria-label={`${t('level')} · ${format.ml(remainingML)}`}
          className={cn(
            'relative flex h-6 w-4.5 shrink-0 items-end overflow-hidden rounded-[3px] rounded-b-[5px] border transition-colors',
            empty
              ? 'border-water/50 bg-water-soft/40'
              : 'border-foreground/25 bg-secondary/70',
          )}
        >
          <motion.div
            initial={false}
            animate={{ height: `${percent}%` }}
            transition={{ type: 'spring', stiffness: 160, damping: 24 }}
            className="w-full bg-water/90"
          />
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left"
        >
          {empty ? (
            <span className="truncate text-[12px] font-medium text-water">
              {t('cupEmptyPrompt')}
            </span>
          ) : (
            <>
              <span className="shrink-0 text-[11.5px] text-muted-foreground">{t('level')}</span>
              <span aria-live="polite" className="truncate text-[12px] font-medium text-foreground">
                {format.ml(remainingML)}
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground/80">{percent}%</span>
            </>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="xs"
            variant={empty ? 'secondary' : 'ghost'}
            disabled={level.isPending || refilling || full}
            onClick={refill}
            className={cn('h-6 gap-1 px-1.5 text-[11px]', empty && 'text-water')}
          >
            <RefreshCw className="h-3 w-3" />
            <span>{t('refill')}</span>
            <Kbd>R</Kbd>
          </Button>
          <Button
            type="button"
            size="xs"
            variant={open ? 'secondary' : 'ghost'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="h-6 gap-0.5 px-1.5 text-[11px]"
          >
            <Plus className="h-3 w-3" />
            <span>{t('custom')}</span>
          </Button>
        </div>
      </div>

      {open && (
        <motion.div
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12 }}
          className="mt-2 rounded-lg border border-border/80 bg-secondary/40 p-2"
        >
          <div className="grid grid-cols-2 gap-1 rounded-md bg-background/70 p-0.5">
            {(['log', 'level'] as const).map((tab) => {
              const active = mode === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab)
                    setValue('')
                  }}
                  className={cn(
                    'h-6 rounded text-[11px] font-medium transition-colors',
                    active
                      ? 'bg-accent text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(tab === 'log' ? 'logAmountTab' : 'setLevelTab')}
                </button>
              )
            })}
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {mode === 'log' ? (
              (logPresets.length ? logPresets : [50, 100]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    logAmount(preset)
                    setOpen(false)
                  }}
                  className="h-6 flex-1 rounded-md border border-border bg-background/70 px-2 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-accent"
                >
                  +{format.ml(preset)}
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  disabled={level.isPending}
                  onClick={() => {
                    level.mutate(0)
                    setOpen(false)
                  }}
                  className="h-6 flex-1 rounded-md border border-border bg-background/70 px-2 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-accent disabled:opacity-45"
                >
                  {t('emptyCup')}
                </button>
                <button
                  type="button"
                  disabled={level.isPending}
                  onClick={() => {
                    level.mutate(halfCapacity)
                    setOpen(false)
                  }}
                  className="h-6 flex-1 rounded-md border border-border bg-background/70 px-2 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-accent disabled:opacity-45"
                >
                  {t('halfCup')}
                </button>
                <button
                  type="button"
                  disabled={level.isPending}
                  onClick={() => {
                    level.mutate(capacity)
                    setOpen(false)
                  }}
                  className="h-6 flex-1 rounded-md border border-border bg-background/70 px-2 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-accent disabled:opacity-45"
                >
                  {t('fullCup')}
                </button>
              </>
            )}
          </div>

          <form
            className="mt-2 flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              submitCustom()
            }}
          >
            <div className="relative flex-1">
              <Input
                className="h-7 bg-background/80 pr-8 text-[12px]"
                aria-label="ml"
                type="number"
                inputMode="numeric"
                min={mode === 'log' ? 1 : 0}
                max={mode === 'log' ? 5000 : capacity}
                placeholder={mode === 'log' ? '120' : String(remainingML)}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground">
                ml
              </span>
            </div>
            <Button type="submit" size="xs" className="h-7 px-3" disabled={!canSubmit}>
              {t('apply')}
            </Button>
          </form>

          {level.isError && (
            <p role="alert" className="mt-1.5 text-[11px] text-destructive">
              {t('saveFailed')}
            </p>
          )}
        </motion.div>
      )}
    </section>
  )
}
