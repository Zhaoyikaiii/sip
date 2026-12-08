import { useLanguage } from '../../hooks/useLanguage'
import { useI18n } from '../../i18n/useI18n'
import { Button } from '../ui/button'

export function LanguageToggle({ saved }: { saved?: string }) {
  const { t } = useI18n()
  const { disabled, toggle } = useLanguage(saved)
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={disabled}
      aria-label={t('switchLanguage')}
      title={t('switchLanguage')}
      onClick={toggle}
      className="h-7 px-2 text-[11px] font-medium tracking-wide text-muted-foreground hover:text-foreground"
    >
      {t('languageShort')}
    </Button>
  )
}
