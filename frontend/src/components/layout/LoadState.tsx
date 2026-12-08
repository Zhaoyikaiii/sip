import { Droplet } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { Button } from '../ui/button'

export function LoadState({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { t } = useI18n()
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center text-muted-foreground"
    >
      <Droplet className="h-5 w-5 opacity-60" />
      <p className="text-[13px] font-medium text-foreground">
        {t(failed ? 'loadFailed' : 'loading')}
      </p>
      {failed && (
        <Button variant="secondary" size="sm" onClick={retry} className="mt-1">
          {t('retry')}
        </Button>
      )}
    </div>
  )
}
