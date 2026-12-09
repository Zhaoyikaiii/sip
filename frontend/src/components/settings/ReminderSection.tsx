import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Input } from '../ui/input'
import { Switch } from '../ui/switch'
import type { SectionProps } from './types'

export function ReminderSection({ values, patch }: SectionProps) {
  const { t, message } = useI18n()

  return (
    <section className="px-3.5 py-3">
      <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {t('reminders')}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] text-foreground">{t('enableReminders')}</span>
        <Switch
          checked={values.reminderEnabled}
          aria-label={t('enableReminders')}
          onCheckedChange={(checked) => patch({ reminderEnabled: checked })}
        />
      </div>

      <div className="mt-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{t('interval')}</span>
          <span>5–240 min</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[30, 40, 45, 60].map((n) => {
            const active = values.intervalMinutes === n
            return (
              <button
                type="button"
                key={n}
                disabled={!values.reminderEnabled}
                aria-pressed={active}
                onClick={() => patch({ intervalMinutes: n })}
                className={cn(
                  'h-7 rounded-md border text-[11.5px] transition-colors disabled:opacity-40',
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
              min="5"
              max="240"
              inputMode="numeric"
              disabled={!values.reminderEnabled}
              aria-label={t('customMinutes')}
              value={values.intervalMinutes || ''}
              onChange={(e) => patch({ intervalMinutes: Number(e.target.value) })}
              className="h-7 pr-9 text-right text-[12px]"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground">
              min
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5">
          <div className="text-[12.5px] text-foreground">{t('preMeetingLead')}</div>
          <div className="text-[11px] text-muted-foreground">{t('preMeetingHint')}</div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 15, 30].map((n) => {
            const active = values.preMeetingMinutes === n
            return (
              <button
                type="button"
                key={n}
                disabled={!values.reminderEnabled}
                aria-pressed={active}
                onClick={() => patch({ preMeetingMinutes: n })}
                className={cn(
                  'h-7 rounded-md border text-[11.5px] transition-colors disabled:opacity-40',
                  active
                    ? 'border-foreground/30 bg-accent font-medium text-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {n === 0 ? t('off') : message.minutes(n)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('quietWhenGoalMet')}</div>
          <div className="text-[11px] text-muted-foreground">{t('quietWhenGoalMetHint')}</div>
        </div>
        <Switch
          checked={values.quietWhenGoalMet}
          disabled={!values.reminderEnabled}
          aria-label={t('quietWhenGoalMet')}
          onCheckedChange={(checked) => patch({ quietWhenGoalMet: checked })}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('openPanel')}</div>
          <div className="text-[11px] text-muted-foreground">{t('notificationHint')}</div>
        </div>
        <Switch
          checked={values.popupOnRemind}
          disabled={!values.reminderEnabled}
          aria-label={t('openPanel')}
          onCheckedChange={(checked) => patch({ popupOnRemind: checked })}
        />
      </div>
    </section>
  )
}
