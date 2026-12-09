import type { RefObject } from 'react'
import {
  BellOff,
  Coffee,
  Droplet,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Tag,
} from 'lucide-react'
import { motion } from 'motion/react'
import type { Dashboard } from '../../api/generated'
import { formatTimerClock } from '../../hooks/useFocus'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useUI } from '../../store/uiStore'
import { Kbd } from '../ui/kbd'
import { Separator } from '../ui/separator'

const DURATION_PRESETS = [15, 25, 45, 60] as const

export function FocusTimerPanel({
  data,
  remainingSec,
  progress,
  label,
  setLabel,
  labelInputRef,
  busy,
  onPrimary,
  onStartBreak,
  onSkip,
  onReset,
  onSelectPreset,
  onSip,
}: {
  data: Dashboard
  remainingSec: number
  progress: number
  label: string
  setLabel: (next: string) => void
  labelInputRef: RefObject<HTMLInputElement | null>
  busy: boolean
  onPrimary: () => void
  onStartBreak: () => void
  onSkip: () => void
  onReset: () => void
  onSelectPreset: (minutes: number) => void
  onSip: () => void
}) {
  const { t, message, format } = useI18n()
  const openSettingsGroup = useUI((s) => s.openSettingsGroup)

  const { focus, settings } = data
  const isIdle = focus.status === 'idle' || focus.phase === 'idle'
  const isRunning = focus.status === 'running'
  const isPaused = focus.status === 'paused'
  const isBreak = focus.phase === 'short_break' || focus.phase === 'long_break'

  const phaseLabel = isIdle
    ? t('focusReady')
    : isPaused
      ? t('focusPaused')
      : focus.phase === 'long_break'
        ? t('focusLongBreak')
        : focus.phase === 'short_break'
          ? t('focusShortBreak')
          : t('focusActive')

  const dotClass = isIdle
    ? 'bg-muted-foreground/50'
    : isPaused
      ? 'bg-muted-foreground'
      : isBreak
        ? 'bg-success'
        : 'bg-focus'

  const barClass = isBreak ? 'bg-success' : isPaused ? 'bg-foreground/45' : 'bg-focus'

  const primaryLabel = isIdle
    ? t('focusStart')
    : isBreak
      ? isRunning
        ? t('focusPauseBreak')
        : t('focusResumeBreak')
      : isRunning
        ? t('focusPause')
        : t('focusResume')

  const PrimaryIcon = isRunning ? Pause : Play
  const cyclesTotal = Math.max(1, focus.cyclesBeforeLong || settings.focusCycles || 4)
  const currentCycle = Math.min(cyclesTotal, Math.max(1, focus.cycle || 1))

  return (
    <div className="flex flex-col">
      {/* Countdown Hero */}
      <section className="px-3.5 pt-3 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            <span
              className={cn('h-1.5 w-1.5 rounded-full', dotClass, isRunning && 'animate-pulse')}
            />
            <span className={cn(!isIdle && 'text-foreground')}>{phaseLabel}</span>
          </span>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
              {message.focusCycle(currentCycle, cyclesTotal)}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: cyclesTotal }, (_, i) => {
                const idx = i + 1
                const filled = idx < currentCycle || (idx === currentCycle && isBreak)
                const active = idx === currentCycle && !isBreak && !isIdle
                return (
                  <span
                    key={idx}
                    className={cn(
                      'h-1 w-3 rounded-full transition-colors',
                      filled
                        ? 'bg-success'
                        : active
                          ? 'bg-focus'
                          : 'bg-secondary',
                    )}
                  />
                )
              })}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-3">
          <div
            aria-live="off"
            className={cn(
              'text-[42px] leading-none font-semibold tracking-tight tabular-nums',
              isPaused ? 'text-muted-foreground' : 'text-foreground',
            )}
          >
            {formatTimerClock(remainingSec)}
          </div>

          {isIdle && (
            <div className="flex items-center gap-1">
              {DURATION_PRESETS.map((mins) => {
                const active = settings.focusMinutes === mins
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onSelectPreset(mins)}
                    className={cn(
                      'h-6 rounded-md border px-1.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      active
                        ? 'border-focus/45 bg-focus-soft text-foreground'
                        : 'border-border/80 bg-secondary/45 text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    {message.focusMinutesShort(mins)}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Crisp progress bar */}
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <motion.div
            className={cn('h-full rounded-full', barClass)}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          />
        </div>

        {/* Optional task label input (Raycast inline field) */}
        {!isBreak && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-md border border-border/75 bg-secondary/35 px-2 py-1 focus-within:border-foreground/25 focus-within:bg-background/70">
            <Tag className="h-3 w-3 shrink-0 text-muted-foreground/75" />
            <input
              ref={labelInputRef}
              type="text"
              maxLength={80}
              value={label}
              disabled={isRunning}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.blur()
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                  if (isIdle) onPrimary()
                }
              }}
              placeholder={t('focusLabelPlaceholder')}
              className="h-5 min-w-0 flex-1 bg-transparent text-[12px] text-foreground placeholder:text-muted-foreground/65 focus:outline-none disabled:cursor-default disabled:opacity-75"
            />
            {!isRunning && <Kbd>L</Kbd>}
          </div>
        )}
      </section>

      <Separator />

      {/* Raycast Action List */}
      <section className="px-2 py-2" aria-label={t('focusActions')}>
        <div className="px-1.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
          {t('focusActions')}
        </div>

        <div className="flex flex-col gap-1 px-1">
          {/* Primary Start / Pause / Resume row */}
          <motion.button
            type="button"
            disabled={busy}
            whileTap={{ scale: 0.985 }}
            onClick={onPrimary}
            className={cn(
              'flex h-10 w-full items-center gap-2.5 rounded-lg border px-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60',
              isBreak
                ? 'border-success/40 bg-success-soft/50 hover:bg-success-soft/75'
                : isRunning
                  ? 'border-focus/40 bg-focus-soft/50 hover:bg-focus-soft/75'
                  : 'border-foreground/15 bg-accent hover:bg-accent/85',
            )}
          >
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-md',
                isBreak
                  ? 'bg-success text-white'
                  : isRunning
                    ? 'bg-focus text-white'
                    : 'bg-primary text-primary-foreground',
              )}
            >
              <PrimaryIcon className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
              {primaryLabel}
            </span>
            {isIdle && (
              <span className="text-[11.5px] text-muted-foreground">
                {message.minutes(settings.focusMinutes)}
              </span>
            )}
            <Kbd>Space</Kbd>
          </motion.button>

          {/* Break hydration nudge row */}
          {isBreak && settings.focusDrinkOnBreak && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={onSip}
              className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-water/35 bg-water-soft/45 px-2.5 text-left transition-colors hover:bg-water-soft/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-water text-white">
                <Droplet className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
                {t('focusBreakSip')}
              </span>
              <span className="text-[11.5px] font-medium text-water">
                +{format.ml(settings.sipSizeML)}
              </span>
              <Kbd>A</Kbd>
            </motion.button>
          )}

          {/* Skip or Short Break row */}
          {isIdle ? (
            <button
              type="button"
              disabled={busy}
              onClick={onStartBreak}
              className="flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                <Coffee className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                {t('focusStartBreak')}
              </span>
              <span className="text-[11.5px] text-muted-foreground">
                {message.minutes(settings.shortBreakMinutes)}
              </span>
              <Kbd>B</Kbd>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onSkip}
              className="flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                <SkipForward className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                {isBreak ? t('focusSkipBreak') : t('focusSkipToBreak')}
              </span>
              <Kbd>S</Kbd>
            </button>
          )}

          {/* Reset row when active/paused */}
          {!isIdle && (
            <button
              type="button"
              disabled={busy}
              onClick={onReset}
              className="flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                <RotateCcw className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                {t('focusReset')}
              </span>
              <Kbd>R</Kbd>
            </button>
          )}

          {/* Timer settings jump row */}
          <button
            type="button"
            onClick={() => openSettingsGroup('focus')}
            className="flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
              <Settings2 className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
              {t('focusSettingsLink')}
            </span>
            <span className="truncate text-[11px] text-muted-foreground">
              {settings.focusMinutes}/{settings.shortBreakMinutes}/{settings.longBreakMinutes}m
            </span>
          </button>
        </div>

        {settings.focusQuietHydration && (
          <div className="mt-1.5 flex items-center gap-1.5 px-2.5 text-[11px] text-muted-foreground">
            <BellOff className="h-3 w-3 shrink-0 text-muted-foreground/70" />
            <span className="truncate">{t('focusQuietActiveHint')}</span>
          </div>
        )}
      </section>
    </div>
  )
}
