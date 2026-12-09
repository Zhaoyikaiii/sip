import {
  ArrowDownToLine,
  Check,
  CircleAlert,
  ExternalLink,
  RefreshCw,
  RotateCw,
} from 'lucide-react'
import type { State } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { Button } from '../ui/button'

function formatMB(bytes: number) {
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

export function UpdateSection({
  state,
  checking,
  installing,
  onCheck,
  onInstall,
  onRestart,
  onOpenRelease,
}: {
  state?: State
  checking: boolean
  installing: boolean
  onCheck: () => void
  onInstall: (tag?: string) => void
  onRestart: () => void
  onOpenRelease: (tag?: string) => void
}) {
  const { t, message } = useI18n()

  const phase = state?.phase ?? 'idle'
  const latest = state?.latest
  const selected = state?.selected
  const canInstall = state?.canInstall ?? false
  const busy = checking || installing

  const errorText = (code?: string) => {
    switch (code) {
      case 'release_not_found':
        return t('updateNotFound')
      case 'asset_not_found':
      case 'checksum_missing':
        return t('updateAssetMissing')
      case 'checksum_mismatch':
        return t('updateChecksumFailed')
      case 'dev_build':
        return t('updateDevHint')
      case 'not_writable':
        return t('updateReadOnlyHint')
      case 'unsupported_platform':
        return t('updateUnsupportedHint')
      default:
        return t('updateFailed')
    }
  }

  const disabledHint = () => {
    switch (state?.installDisabled) {
      case 'dev_build':
        return t('updateDevHint')
      case 'not_writable':
        return t('updateReadOnlyHint')
      case 'unsupported_platform':
        return t('updateUnsupportedHint')
      default:
        return ''
    }
  }

  const readyTag = selected?.tag || latest?.tag || ''
  const changes = latest?.changes?.length
    ? latest.changes
    : latest?.notes
      ? latest.notes.split('\n').filter(Boolean)
      : []

  return (
    <section id="settings-updates" className="px-3.5 py-3" aria-label={t('updates')}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11.5px] text-muted-foreground">{t('currentVersion')}</span>
          {state?.currentTag && (
            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-foreground">
              {state.currentTag}
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={busy}
          onClick={onCheck}
          className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className={cn('h-3 w-3', checking && 'animate-spin')} />
          <span>{checking ? t('checkingUpdates') : t('checkUpdates')}</span>
        </Button>
      </div>

      {phase === 'available' && latest && (
        <div className="mt-2.5 rounded-lg border border-primary/25 bg-primary/[0.06] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-foreground">
              {message.updateAvailable(latest.tag)}
            </span>
            <button
              type="button"
              onClick={() => onOpenRelease(latest.tag)}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <span>{t('releaseNotes')}</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>

          {changes.length > 0 && (
            <div className="mt-2">
              <div className="mb-1 text-[10.5px] font-medium text-muted-foreground">
                {t('whatsNew')}
              </div>
              <ul className="raycast-scroll max-h-28 space-y-1 overflow-y-auto pr-1 text-[11px] leading-relaxed text-muted-foreground">
                {changes.map((line, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                    <span className="min-w-0 break-words">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-2.5 flex items-center gap-1.5">
            {canInstall ? (
              <Button
                type="button"
                size="xs"
                disabled={busy}
                onClick={() => onInstall(latest.tag)}
                className="h-7 gap-1.5 px-2.5 text-[11.5px]"
              >
                <ArrowDownToLine className="h-3 w-3" />
                <span>{message.updateTo(latest.tag)}</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() => onOpenRelease(latest.tag)}
                className="h-7 gap-1.5 px-2.5 text-[11.5px]"
              >
                <ExternalLink className="h-3 w-3" />
                <span>{t('openRelease')}</span>
              </Button>
            )}
          </div>

          {!canInstall && disabledHint() && (
            <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground">
              {disabledHint()}
            </p>
          )}
        </div>
      )}

      {(phase === 'downloading' || phase === 'installing') && (
        <div className="mt-2.5 rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-medium text-foreground">
              {phase === 'installing' ? t('updateInstalling') : t('updateDownloading')}
              {selected?.tag ? ` (${selected.tag})` : ''}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {state?.progress ?? 0}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-150"
              style={{ width: `${state?.progress ?? 0}%` }}
            />
          </div>
          {state?.downloadedBytes ? (
            <div className="mt-1 text-[10.5px] text-muted-foreground">
              {state.totalBytes && state.totalBytes > 0
                ? `${formatMB(state.downloadedBytes)} / ${formatMB(state.totalBytes)}`
                : formatMB(state.downloadedBytes)}
            </div>
          ) : null}
        </div>
      )}

      {phase === 'ready' && (
        <div className="mt-2.5 rounded-lg border border-success/30 bg-success/10 p-2.5">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
            <Check className="h-3.5 w-3.5 shrink-0 text-success" />
            <span>{readyTag ? message.updateReadyTag(readyTag) : t('updateReady')}</span>
          </div>
          <div className="mt-2">
            <Button
              type="button"
              size="xs"
              onClick={onRestart}
              className="h-7 gap-1.5 px-2.5 text-[11.5px]"
            >
              <RotateCw className="h-3 w-3" />
              <span>{t('restartToUpdate')}</span>
            </Button>
          </div>
        </div>
      )}

      {phase === 'up_to_date' && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 shrink-0 text-success" />
            <span>{t('updateUpToDate')}</span>
          </span>
          <button
            type="button"
            onClick={() => onOpenRelease(latest?.tag || '')}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <span>{t('releaseNotes')}</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      )}

      {phase === 'error' && (
        <div
          role="alert"
          className="mt-2.5 flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-[11.5px] text-foreground"
        >
          <div className="flex items-start gap-1.5">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
            <span>{errorText(state?.error)}</span>
          </div>
          <button
            type="button"
            onClick={() => onOpenRelease(selected?.tag || latest?.tag || '')}
            className="shrink-0 text-[11px] text-muted-foreground underline hover:text-foreground"
          >
            GitHub
          </button>
        </div>
      )}
    </section>
  )
}
