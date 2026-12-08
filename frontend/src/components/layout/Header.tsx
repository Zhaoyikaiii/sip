import { Droplet } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { useUI, type Tab } from '../../store/uiStore'
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs'
import { AppearanceMenu } from './AppearanceMenu'
import { LanguageToggle } from './LanguageToggle'

const pages: readonly Tab[] = ['today', 'history', 'settings']

export function Header({ savedLanguage }: { savedLanguage?: string }) {
  const { t } = useI18n()
  const tab = useUI((s) => s.tab)
  const select = useUI((s) => s.select)

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
      <button
        type="button"
        aria-label={t('home')}
        onClick={() => select('today')}
        className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] bg-primary text-primary-foreground">
          <Droplet className="h-3 w-3 fill-current" />
        </span>
        <span className="text-[13px] font-semibold tracking-tight">Sip</span>
      </button>

      <Tabs value={tab} onValueChange={(v) => select(v as Tab)}>
        <TabsList aria-label={t('navigation')}>
          {pages.map((id) => (
            <TabsTrigger key={id} value={id} id={'tab-' + id}>
              {t(id)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-0.5">
        <LanguageToggle saved={savedLanguage} />
        <AppearanceMenu />
      </div>
    </header>
  )
}
