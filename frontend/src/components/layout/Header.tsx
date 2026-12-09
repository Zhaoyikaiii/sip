import { useI18n } from '../../i18n/useI18n'
import { formatTabShortcut } from '../../lib/shortcuts'
import { useUI, type Tab } from '../../store/uiStore'
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs'
import { AppearanceMenu } from './AppearanceMenu'
import { LanguageToggle } from './LanguageToggle'

const pages: readonly Tab[] = ['today', 'history', 'memos', 'settings']

export function Header({
  savedLanguage,
  hasUpdate,
}: {
  savedLanguage?: string
  hasUpdate?: boolean
}) {
  const { t } = useI18n()
  const tab = useUI((s) => s.tab)
  const select = useUI((s) => s.select)

  return (
    <header className="app-drag flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3 select-none">
      <button
        type="button"
        aria-label={t('home')}
        onClick={() => select('today')}
        className="app-no-drag inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <img src="/sip.svg" alt="" className="h-5 w-5 rounded-[5px]" />
        <span className="text-[13px] font-semibold tracking-tight">Sip</span>
      </button>

      <Tabs value={tab} onValueChange={(v) => select(v as Tab)} className="app-no-drag">
        <TabsList aria-label={t('navigation')}>
          {pages.map((id, i) => (
            <TabsTrigger
              key={id}
              value={id}
              id={'tab-' + id}
              title={`${t(id)} (${formatTabShortcut(i + 1)})`}
            >
              {t(id)}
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

      <div className="app-no-drag flex items-center gap-0.5">
        <LanguageToggle saved={savedLanguage} />
        <AppearanceMenu />
      </div>
    </header>
  )
}
