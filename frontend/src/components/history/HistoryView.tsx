import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BarChart3, Grid3x3 } from 'lucide-react'
import { api, dashboardKey } from '../../api/client'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useUI } from '../../store/uiStore'
import { Separator } from '../ui/separator'
import { ActivityHeatmap, type LogScope } from './ActivityHeatmap'
import { TodayTimeline } from './TodayTimeline'
import { WeekChart } from './WeekChart'

const SCOPES: readonly LogScope[] = ['all', 'water', 'focus']

export function HistoryView({
  data,
  remove,
}: {
  data: Dashboard
  remove: (id: string) => void
}) {
  const { t } = useI18n()
  const client = useQueryClient()
  const notify = useUI((s) => s.notify)
  const scope = useUI((s) => s.historyScope)
  const setScope = useUI((s) => s.setHistoryScope)
  const chartMode = useUI((s) => s.historyChartMode)
  const setChartMode = useUI((s) => s.setHistoryChartMode)

  const deleteFocusMutation = useMutation({
    mutationFn: (id: string) => api.deleteFocusSession(id),
    onSuccess: () => notify({ key: 'focusSessionDeleted' }),
    onError: () => notify({ key: 'deleteFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  // Raycast-style keyboard switching inside Log:
  // ← / → cycles All / Water / Focus; V toggles Heatmap / 7-Day.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      const inMenu = Boolean(target?.closest?.('[role="menu"], [role="menuitem"]'))
      if (typing || inMenu || e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'ArrowRight') {
        e.preventDefault()
        const idx = SCOPES.indexOf(scope)
        setScope(SCOPES[(idx + 1) % SCOPES.length])
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const idx = SCOPES.indexOf(scope)
        setScope(SCOPES[(idx - 1 + SCOPES.length) % SCOPES.length])
      } else if (e.key.toLowerCase() === 'v') {
        e.preventDefault()
        setChartMode(chartMode === 'heatmap' ? 'week' : 'heatmap')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [scope, chartMode, setScope, setChartMode])

  const scopeLabel = (s: LogScope) =>
    s === 'all' ? t('logScopeAll') : s === 'water' ? t('logScopeWater') : t('logScopeFocus')

  return (
    <div className="flex flex-col">
      {/* Unified filter bar: All / Water / Focus + Heatmap / 7-Day switch */}
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-2">
        <div
          role="tablist"
          aria-label={t('history')}
          title={`${t('hintFilter')} (← / →)`}
          className="inline-flex items-center gap-0.5 rounded-md bg-secondary/80 p-0.5"
        >
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={scope === s}
              title={`${scopeLabel(s)} (← / →)`}
              onClick={() => setScope(s)}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-[5px] px-2 text-[11.5px] font-medium transition-all',
                scope === s
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {s !== 'all' && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    s === 'water' ? 'bg-water' : 'bg-focus',
                  )}
                />
              )}
              <span>{scopeLabel(s)}</span>
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-0.5 rounded-md bg-secondary/80 p-0.5">
          <button
            type="button"
            aria-pressed={chartMode === 'heatmap'}
            onClick={() => setChartMode('heatmap')}
            title={`${t('logModeHeatmap')} (V)`}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-[11px] font-medium transition-all',
              chartMode === 'heatmap'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Grid3x3 className="h-3 w-3" />
            <span>{t('logModeHeatmap')}</span>
          </button>
          <button
            type="button"
            aria-pressed={chartMode === 'week'}
            onClick={() => setChartMode('week')}
            title={`${t('logModeWeek')} (V)`}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-[11px] font-medium transition-all',
              chartMode === 'week'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <BarChart3 className="h-3 w-3" />
            <span>{t('logModeWeek')}</span>
          </button>
        </div>
      </div>

      {chartMode === 'heatmap' ? (
        <ActivityHeatmap days={data.heatmap} scope={scope} />
      ) : (
        <WeekChart week={data.week} focusWeek={data.focusStats.week} scope={scope} />
      )}

      <Separator />

      <TodayTimeline
        records={data.records}
        focusSessions={data.focusStats.todaySessions}
        scope={scope}
        removeDrink={remove}
        removeFocus={(id) => deleteFocusMutation.mutate(id)}
      />
    </div>
  )
}
