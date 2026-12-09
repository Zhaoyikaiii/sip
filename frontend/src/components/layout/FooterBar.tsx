import { Droplet } from 'lucide-react'
import { native } from '../../api/client'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { formatTabRange } from '../../lib/shortcuts'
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
  const tabRange = formatTabRange(5)

  return (
    <footer className="flex h-9 shrink-0 items-center justify-between gap-2 border-t border-border bg-secondary/40 px-3 text-[11px] text-muted-foreground">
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
        <div className="flex shrink-0 items-center gap-2">
          <span
            className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground/85"
            title={`${tabRange} · ↑↓`}
          >
            <Kbd>{tabRange}</Kbd>
            <Kbd>↑↓</Kbd>
          </span>
          <button
            type="button"
            onClick={onDone}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-foreground transition-colors hover:bg-accent"
          >
            <span className="font-medium">{t('oneSip')}</span>
            <Kbd>A</Kbd>
          </button>
        </div>
      ) : tab === 'focus' ? (
        <div className="flex shrink-0 items-center gap-2 text-[10.5px]">
          <span className="inline-flex items-center gap-1">
            <Kbd>Space</Kbd>
            <Kbd>S</Kbd>
            <Kbd>R</Kbd>
          </span>
          <span className="inline-flex items-center gap-1">
            <span>{t('hintSwitchTab')}</span>
            <Kbd>{tabRange}</Kbd>
          </span>
        </div>
      ) : tab === 'history' ? (
        <div className="flex shrink-0 items-center gap-2 text-[10.5px]">
          <span className="inline-flex items-center gap-1">
            <span>{t('hintFilter')}</span>
            <Kbd>←→</Kbd>
          </span>
          <span className="inline-flex items-center gap-1">
            <span>{t('hintView')}</span>
            <Kbd>V</Kbd>
          </span>
          <Kbd>↑↓</Kbd>
        </div>
      ) : tab === 'memos' ? (
        <div className="flex shrink-0 items-center gap-2 text-[10.5px]">
          <span className="inline-flex items-center gap-1">
            <span>{t('hintView')}</span>
            <Kbd>←→</Kbd>
          </span>
          <span className="inline-flex items-center gap-1">
            <span>{t('hintSwitchTab')}</span>
            <Kbd>{tabRange}</Kbd>
          </span>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2 text-[10.5px]">
          <span className="inline-flex items-center gap-1">
            <span>{t('hintSwitchTab')}</span>
            <Kbd>{tabRange}</Kbd>
          </span>
          <span className="inline-flex items-center gap-1">
            <span>{t('hintScroll')}</span>
            <Kbd>↑↓</Kbd>
          </span>
        </div>
      )}
    </footer>
  )
}
