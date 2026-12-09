import { Droplet } from 'lucide-react'
import { native } from '../../api/client'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import type { Tab } from '../../store/uiStore'
import { Kbd } from '../ui/kbd'

export function FooterBar({
  tab,
  data,
  onDone,
}: {
  tab: Tab
  data?: Dashboard
  onDone: () => void
}) {
  const { t, format } = useI18n()
  const last = data?.records[0]?.at

  return (
    <footer className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-secondary/40 px-3 text-[11px] text-muted-foreground">
      <div className="flex min-w-0 items-center gap-1.5 truncate">
        <Droplet className="h-3 w-3 shrink-0 text-muted-foreground/70" />
        <span className="truncate">
          {last !== undefined
            ? `${t('lastDrink')} ${format.clock(last)}`
            : native
              ? t('localNote')
              : t('noDrinks')}
        </span>
      </div>

      {tab === 'today' && data ? (
        <button
          type="button"
          onClick={onDone}
          className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-foreground transition-colors hover:bg-accent"
        >
          <span className="font-medium">{t('oneSip')}</span>
          <Kbd>⏎</Kbd>
        </button>
      ) : (
        <div className="flex items-center gap-1.5">
          <span>{t('today')}</span>
          <Kbd>1</Kbd>
          <Kbd>2</Kbd>
          <Kbd>3</Kbd>
        </div>
      )}
    </footer>
  )
}
