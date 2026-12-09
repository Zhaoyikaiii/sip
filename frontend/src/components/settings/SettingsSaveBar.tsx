import { Check } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import type { ValidationKey } from '../../i18n/types'
import { cn } from '../../lib/cn'
import { formatSaveShortcut, formatTabRange } from '../../lib/shortcuts'
import { Button } from '../ui/button'
import { Kbd } from '../ui/kbd'

interface Props {
  formId?: string
  error: ValidationKey | 'saveFailed' | null
  dirty: boolean
  saving: boolean
  discard: () => void
}

export function SettingsSaveBar({ formId, error, dirty, saving, discard }: Props) {
  const { t } = useI18n()

  return (
    <div className="sticky bottom-0 z-10 flex h-10 items-center justify-between gap-2 border-t border-border bg-background/95 px-3 backdrop-blur-sm">
      {error || dirty ? (
        <span
          role={error ? 'alert' : undefined}
          className={cn(
            'truncate text-[11px]',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {error ? t(error) : t('unsaved')}
        </span>
      ) : (
        <div className="flex min-w-0 items-center gap-2 truncate text-[10.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span>{t('hintSwitchTab')}</span>
            <Kbd>{formatTabRange(5)}</Kbd>
          </span>
          <span className="inline-flex items-center gap-1">
            <span>{t('hintScroll')}</span>
            <Kbd>↑↓</Kbd>
          </span>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-1.5">
        {dirty && (
          <Button type="button" variant="ghost" size="xs" disabled={saving} onClick={discard}>
            {t('discard')}
          </Button>
        )}
        <Button
          type="submit"
          form={formId}
          size="xs"
          disabled={!dirty || saving}
          className="gap-1.5 px-2.5 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-60"
        >
          <Check className="h-3 w-3" />
          <span>{t(saving ? 'saving' : 'saveSettings')}</span>
          <Kbd
            className={
              dirty
                ? 'border-primary-foreground/25 bg-primary-foreground/15 text-primary-foreground shadow-none'
                : 'shadow-none'
            }
          >
            {formatSaveShortcut()}
          </Kbd>
        </Button>
      </div>
    </div>
  )
}
