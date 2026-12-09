import { Check, CircleAlert, RotateCcw, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useI18n } from '../../i18n/useI18n'
import { useUI } from '../../store/uiStore'
import { Button } from '../ui/button'

export function ToastBanner({ remove }: { remove: (id: string) => void }) {
  const { t, message, format } = useI18n()
  const toast = useUI((s) => s.toast)
  const dismiss = useUI((s) => s.dismiss)
  if (!toast) return null

  const error =
    toast.key === 'logFailed' ||
    toast.key === 'deleteFailed' ||
    toast.key === 'languageFailed' ||
    toast.key === 'saveFailed' ||
    toast.key === 'dndFailed' ||
    toast.key === 'testAlertFailed'

  const text =
    toast.key === 'logged'
      ? toast.sips ? t(toast.sips === 1 ? 'oneSip' : 'twoSips') : message.logged(format.ml(toast.amount))
      : toast.key === 'testPreview'
        ? toast.goalMet
          ? t('goalMet')
          : message.remainingCups(format.ml(toast.remainingML), toast.remainingCups)
        : t(toast.key)

  return (
    <motion.div
      role="status"
      key={toast.serial}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed bottom-11 left-1/2 z-50 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-[12px] text-popover-foreground shadow-lg"
    >
      {error ? (
        <CircleAlert className="h-3.5 w-3.5 shrink-0 text-destructive" />
      ) : (
        <Check className="h-3.5 w-3.5 shrink-0 text-success" />
      )}
      <span className="font-medium">{text}</span>
      {toast.key === 'logged' && (
        <Button
          variant="secondary"
          size="xs"
          onClick={() => remove(toast.undo)}
          className="h-5 gap-1 px-1.5 text-[11px]"
        >
          <RotateCcw className="h-3 w-3" />
          {t('undo')}
        </Button>
      )}
      <button
        type="button"
        aria-label={t('dismiss')}
        onClick={dismiss}
        className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X className="h-3 w-3" />
      </button>
    </motion.div>
  )
}
