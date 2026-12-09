import { useEffect, type ReactNode } from 'react'
import { ArrowDownToLine, Bell, ChevronRight, Clock, Droplet, Keyboard, Timer } from 'lucide-react'
import { motion } from 'motion/react'
import type { Settings, State, WindowPos } from '../../api/generated'
import { useSaveSettings } from '../../hooks/useSaveSettings'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { formatAcceleratorText } from '../../lib/shortcuts'
import { useUI, type SettingsGroupId } from '../../store/uiStore'
import { Separator } from '../ui/separator'
import { CupSection } from './CupSection'
import { FocusSection } from './FocusSection'
import { GoalSection } from './GoalSection'
import { ReminderSection } from './ReminderSection'
import { SettingsSaveBar } from './SettingsSaveBar'
import { ShortcutSection } from './ShortcutSection'
import { UpdateSection } from './UpdateSection'
import { WorkHoursSection } from './WorkHoursSection'

function countBits(mask: number) {
  let n = 0
  for (let i = 0; i < 7; i++) if (mask & (1 << i)) n++
  return n
}

function SettingsGroup({
  icon,
  title,
  summary,
  open,
  dirty,
  onToggle,
  children,
}: {
  icon: ReactNode
  title: string
  summary: string
  open: boolean
  dirty?: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border transition-colors',
        open ? 'border-foreground/20 bg-card/70' : 'border-border/80 bg-secondary/30',
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="group flex w-full items-center gap-2.5 px-2.5 py-2.5 text-left transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <span
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors',
            open
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-muted-foreground group-hover:text-foreground',
          )}
        >
          {icon}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[12.5px] font-medium text-foreground">{title}</span>
            {dirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-water" />}
          </div>
          <div className="truncate text-[11px] text-muted-foreground">{summary}</div>
        </div>

        <ChevronRight
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-150',
            open && 'rotate-90 text-foreground',
          )}
        />
      </button>

      {open && (
        <motion.div
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12 }}
          className="border-t border-border/80 bg-background/60"
        >
          {children}
        </motion.div>
      )}
    </div>
  )
}

export function SettingsView({
  saved,
  windowPos,
  updater,
}: {
  saved: Settings
  windowPos: WindowPos
  updater: {
    state?: State
    hasUpdate: boolean
    checking: boolean
    installing: boolean
    check: () => void
    install: (tag?: string) => void
    restart: () => void
    openRelease: (tag?: string) => void
  }
}) {
  const { t, message, format, cupName } = useI18n()
  const form = useSaveSettings(saved)
  const openGroup = useUI((s) => s.settingsGroup)
  const setOpenGroup = useUI((s) => s.setSettingsGroup)
  const v = form.values

  const toggle = (id: SettingsGroupId) => setOpenGroup(openGroup === id ? null : id)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        form.submit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [form])

  // Auto-open the group containing a validation error so the user can fix it immediately.
  useEffect(() => {
    if (!form.error) return
    if (
      form.error === 'invalidCupName' ||
      form.error === 'invalidCapacity' ||
      form.error === 'invalidSipSize' ||
      form.error === 'invalidGoal'
    ) {
      setOpenGroup('cup')
    } else if (
      form.error === 'invalidWorkdays' ||
      form.error === 'invalidTime' ||
      form.error === 'timeConflict'
    ) {
      setOpenGroup('hours')
    } else if (form.error === 'invalidInterval') {
      setOpenGroup('reminders')
    } else if (
      form.error === 'invalidFocusDuration' ||
      form.error === 'invalidBreakDuration' ||
      form.error === 'invalidFocusCycles'
    ) {
      setOpenGroup('focus')
    }
  }, [form.error, setOpenGroup])

  const cupDirty =
    v.cupName !== saved.cupName ||
    v.cupSizeML !== saved.cupSizeML ||
    v.sipSizeML !== saved.sipSizeML ||
    v.dailyGoalML !== saved.dailyGoalML
  const hoursDirty =
    v.workStart !== saved.workStart ||
    v.workEnd !== saved.workEnd ||
    v.workdaysMask !== saved.workdaysMask ||
    v.lunchEnabled !== saved.lunchEnabled ||
    v.lunchStart !== saved.lunchStart ||
    v.lunchEnd !== saved.lunchEnd
  const remindersDirty =
    v.reminderEnabled !== saved.reminderEnabled ||
    v.intervalMinutes !== saved.intervalMinutes ||
    v.preMeetingMinutes !== saved.preMeetingMinutes ||
    v.quietWhenGoalMet !== saved.quietWhenGoalMet ||
    v.popupOnRemind !== saved.popupOnRemind
  const focusDirty =
    v.focusMinutes !== saved.focusMinutes ||
    v.shortBreakMinutes !== saved.shortBreakMinutes ||
    v.longBreakMinutes !== saved.longBreakMinutes ||
    v.focusCycles !== saved.focusCycles ||
    v.focusQuietHydration !== saved.focusQuietHydration ||
    v.focusDrinkOnBreak !== saved.focusDrinkOnBreak

  const cupSummary = `${cupName(v.cupName)} ${format.ml(v.cupSizeML)} · ${t('sipSize')} ${format.ml(v.sipSizeML)} · ${format.ml(v.dailyGoalML)}`
  const focusSummary = message.focusSummary(v.focusMinutes, v.shortBreakMinutes, v.focusCycles)
  const workdaysCount = countBits(v.workdaysMask)
  const hoursSummary = `${v.workStart}–${v.workEnd} · ${message.daysPerWeek(workdaysCount)}${v.lunchEnabled ? ` · ${t('lunchQuiet')}` : ''}`
  const remindersSummary = v.reminderEnabled
    ? `${message.everyMinutes(v.intervalMinutes)}${v.preMeetingMinutes > 0 ? ` · ${t('preMeetingLead')} ${message.minutes(v.preMeetingMinutes)}` : ''}`
    : t('remindersOff')

  const shortcutLabel = formatAcceleratorText(saved.globalShortcut) || t('shortcutUnset')
  const posLabel = saved.rememberPosition ? t('positionRemembered') : t('positionFollowTray')
  const shortcutsSummary = `${shortcutLabel} · ${posLabel}`

  const upd = updater.state
  const curTag = upd?.currentTag || ''
  const updatesSummary = (() => {
    if (!upd) return t('checkUpdates')
    if (upd.phase === 'ready') return `${curTag} · ${t('updateReady')}`
    if (upd.phase === 'available' && upd.latest) return `${curTag} → ${upd.latest.tag}`
    if (upd.phase === 'downloading' || upd.phase === 'installing') {
      return `${curTag} · ${upd.progress ?? 0}%`
    }
    if (upd.phase === 'up_to_date') return `${curTag} · ${t('updateUpToDate')}`
    return curTag ? `${curTag} · ${t('checkUpdates')}` : t('checkUpdates')
  })()

  return (
    <div className="flex flex-1 flex-col justify-between">
      <div className="flex flex-col gap-2 px-3 py-3">
        <form
          id="settings-form"
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            form.submit()
          }}
        >
          <fieldset disabled={form.saving} className="m-0 flex flex-col gap-2 border-0 p-0">
            <SettingsGroup
              icon={<Droplet className="h-3.5 w-3.5" />}
              title={t('groupCupGoal')}
              summary={cupSummary}
              open={openGroup === 'cup'}
              dirty={cupDirty}
              onToggle={() => toggle('cup')}
            >
              <CupSection values={v} patch={form.patch} />
              <Separator />
              <GoalSection values={v} patch={form.patch} />
            </SettingsGroup>

            <SettingsGroup
              icon={<Timer className="h-3.5 w-3.5" />}
              title={t('groupFocus')}
              summary={focusSummary}
              open={openGroup === 'focus'}
              dirty={focusDirty}
              onToggle={() => toggle('focus')}
            >
              <FocusSection values={v} patch={form.patch} />
            </SettingsGroup>

            <SettingsGroup
              icon={<Clock className="h-3.5 w-3.5" />}
              title={t('groupWorkHours')}
              summary={hoursSummary}
              open={openGroup === 'hours'}
              dirty={hoursDirty}
              onToggle={() => toggle('hours')}
            >
              <WorkHoursSection values={v} patch={form.patch} />
            </SettingsGroup>

            <SettingsGroup
              icon={<Bell className="h-3.5 w-3.5" />}
              title={t('groupReminders')}
              summary={remindersSummary}
              open={openGroup === 'reminders'}
              dirty={remindersDirty}
              onToggle={() => toggle('reminders')}
            >
              <ReminderSection values={v} patch={form.patch} />
            </SettingsGroup>
          </fieldset>
        </form>

        <SettingsGroup
          icon={<Keyboard className="h-3.5 w-3.5" />}
          title={t('groupShortcuts')}
          summary={shortcutsSummary}
          open={openGroup === 'shortcuts'}
          onToggle={() => toggle('shortcuts')}
        >
          <ShortcutSection
            shortcut={saved.globalShortcut}
            rememberPosition={saved.rememberPosition}
            windowPos={windowPos}
          />
        </SettingsGroup>

        <SettingsGroup
          icon={<ArrowDownToLine className="h-3.5 w-3.5" />}
          title={t('updates')}
          summary={updatesSummary}
          open={openGroup === 'updates'}
          dirty={updater.hasUpdate}
          onToggle={() => toggle('updates')}
        >
          <UpdateSection
            state={updater.state}
            checking={updater.checking}
            installing={updater.installing}
            onCheck={updater.check}
            onInstall={updater.install}
            onRestart={updater.restart}
            onOpenRelease={updater.openRelease}
          />
        </SettingsGroup>
      </div>

      <SettingsSaveBar
        formId="settings-form"
        error={form.error}
        dirty={form.dirty}
        saving={form.saving}
        discard={form.discard}
      />
    </div>
  )
}
