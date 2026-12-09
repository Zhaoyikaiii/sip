import type { FocusState } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { formatTabShortcut } from '../../lib/shortcuts'
import { useUI, type Tab } from '../../store/uiStore'
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs'
import { AppearanceMenu } from './AppearanceMenu'
import { LanguageToggle } from './LanguageToggle'

const pages: readonly Tab[] = ['today', 'focus', 'history', 'memos', 'settings']

export function Header({
  savedLanguage,
  hasUpdate,
  focus,
}: {
  savedLanguage?: string
  hasUpdate?: boolean
  focus?: FocusState
}) {
  const { t } = useI18n()
  const tab = useUI((s) => s.tab)
  const select = useUI((s) => s.select)
  const focusActive = Boolean(focus && focus.status !== 'idle')
  const focusRunning = focus?.status === 'running'
  const focusBreak = focus?.phase === 'short_break' || focus?.phase === 'long_break'

  return (
    <header className="app-drag flex h-11 shrink-0 items-center justify-between gap-1.5 border-b border-border px-2.5 select-none">
      <button
        type="button"
        aria-label={t('home')}
        onClick={() => select('today')}
        className="app-no-drag inline-flex shrink-0 items-center gap-1 rounded-md px-0.5 py-1 text-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <img src="/sip.svg" alt="" className="h-[18px] w-[18px] rounded-[4px]" />
        <span className="text-[12.5px] font-semibold tracking-tight">Sip</span>
      </button>

      <Tabs value={tab} onValueChange={(v) => select(v as Tab)} className="app-no-drag min-w-0">
        <TabsList aria-label={t('navigation')}>
          {pages.map((id, i) => (
            <TabsTrigger
              key={id}
              value={id}
              id={'tab-' + id}
              title={`${t(id)} (${formatTabShortcut(i + 1)})`}
              className="whitespace-nowrap px-1.5 text-[11.5px]"
            >
              {t(id)}
              {id === 'focus' && focusActive && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'ml-1 inline-block h-1.5 w-1.5 rounded-full',
                    focusBreak ? 'bg-success' : 'bg-focus',
                    focusRunning && 'animate-pulse',
                  )}
                />
              )}
              {id === 'settings' && hasUpdate && (
                <span
                  aria-hidden="true"
                  className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-primary"
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="app-no-drag flex shrink-0 items-center gap-0.5">
        <LanguageToggle saved={savedLanguage} />
        <AppearanceMenu />
      </div>
    </header>
  )
}
