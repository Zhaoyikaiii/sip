import { useEffect, useRef, useState } from 'react'
import { BarChart3, Timer } from 'lucide-react'
import type { Dashboard } from '../../api/generated'
import { useFocus } from '../../hooks/useFocus'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useUI } from '../../store/uiStore'
import { FocusStatsPanel } from './FocusStatsPanel'
import { FocusTimerPanel } from './FocusTimerPanel'

export function FocusView({
  data,
  onSip,
}: {
  data: Dashboard
  onSip: () => void
}) {
  const { t, message } = useI18n()
  const subTab = useUI((s) => s.focusSubTab)
  const setSubTab = useUI((s) => s.setFocusSubTab)
  const [label, setLabel] = useState(data.focus.label ?? '')
  const labelInputRef = useRef<HTMLInputElement>(null)

  const focusCtrl = useFocus(data.focus)

  // Keep label synced when focus starts/resets from tray or another tab.
  useEffect(() => {
    if (data.focus.status !== 'idle') {
      setLabel(data.focus.label ?? '')
    }
  }, [data.focus.status, data.focus.label])

  const handlePrimary = () => {
    const { status, phase } = data.focus
    if (status === 'idle' || phase === 'idle') {
      focusCtrl.start(0, label)
    } else if (status === 'running') {
      focusCtrl.pause()
    } else {
      focusCtrl.resume()
    }
  }

  // Raycast-style keyboard controls scoped to the Focus tab.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return

      const key = e.key.toLowerCase()
      if (key === 'v' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        setSubTab(subTab === 'timer' ? 'stats' : 'timer')
        return
      }
      if (subTab !== 'timer') return

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        handlePrimary()
      } else if (key === 'r' && data.focus.status !== 'idle') {
        e.preventDefault()
        focusCtrl.reset()
      } else if (key === 's' && data.focus.status !== 'idle') {
        e.preventDefault()
        focusCtrl.skip()
      } else if (key === 'b' && data.focus.status === 'idle') {
        e.preventDefault()
        focusCtrl.startBreak('short_break')
      } else if (key === 'a') {
        e.preventDefault()
        onSip()
      } else if (key === 'l' && data.focus.status !== 'running') {
        e.preventDefault()
        labelInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [subTab, data.focus, label, focusCtrl, onSip, setSubTab])

  return (
    <div className="flex flex-1 flex-col">
      {/* Sub-navigation bar (Timer / Stats) */}
      <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2">
        <div
          role="tablist"
          aria-label={t('focus')}
          className="inline-flex items-center gap-0.5 rounded-md bg-secondary/80 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'timer'}
            onClick={() => setSubTab('timer')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-2 text-[11.5px] font-medium transition-all',
              subTab === 'timer'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Timer className="h-3 w-3" />
            <span>{t('focusTimerTab')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'stats'}
            onClick={() => setSubTab('stats')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-2 text-[11.5px] font-medium transition-all',
              subTab === 'stats'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <BarChart3 className="h-3 w-3" />
            <span>{t('focusStatsTab')}</span>
          </button>
        </div>

        <span className="text-[11px] tabular-nums text-muted-foreground">
          {message.focusSessionsCount(data.focusStats.todayCount)} ·{' '}
          <span className="font-medium text-foreground">
            {message.minutes(data.focusStats.todayMinutes)}
          </span>
        </span>
      </div>

      {subTab === 'timer' ? (
        <FocusTimerPanel
          data={data}
          remainingSec={focusCtrl.remainingSec}
          progress={focusCtrl.progress}
          label={label}
          setLabel={setLabel}
          labelInputRef={labelInputRef}
          busy={focusCtrl.busy}
          onPrimary={handlePrimary}
          onStartBreak={() => focusCtrl.startBreak('short_break')}
          onSkip={() => focusCtrl.skip()}
          onReset={() => focusCtrl.reset()}
          onSelectPreset={(mins) => focusCtrl.setMinutes(mins)}
          onSip={onSip}
        />
      ) : (
        <FocusStatsPanel
          stats={data.focusStats}
          onDeleteSession={(id) => focusCtrl.deleteSession(id)}
        />
      )}
    </div>
  )
}
