import { useEffect, useState, type KeyboardEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Keyboard, RotateCcw, X } from 'lucide-react'
import { api, dashboardKey, settingsWriteScope } from '../../api/client'
import type { WindowPos } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { formatAcceleratorParts, formatKeyPart, isMac, keys } from '../../lib/shortcuts'
import { Button } from '../ui/button'
import { Kbd } from '../ui/kbd'
import { Separator } from '../ui/separator'
import { Switch } from '../ui/switch'

const CODE_TO_KEY: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
}

function keyFromEvent(e: KeyboardEvent): string | null {
  const { code } = e
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  if (CODE_TO_KEY[code]) return CODE_TO_KEY[code]
  return null
}

export function ShortcutSection({
  shortcut,
  rememberPosition,
  windowPos,
}: {
  shortcut: string
  rememberPosition: boolean
  windowPos: WindowPos
}) {
  const { t } = useI18n()
  const client = useQueryClient()
  const [recording, setRecording] = useState(false)
  const [heldMods, setHeldMods] = useState<string[]>([])
  const [errorKey, setErrorKey] = useState<
    'shortcutNeedModifier' | 'shortcutConflict' | 'saveFailed' | null
  >(null)

  const save = useMutation({
    scope: settingsWriteScope,
    mutationFn: (next: string) => api.setGlobalShortcut(next),
    onSuccess: async () => {
      setErrorKey(null)
      setRecording(false)
      setHeldMods([])
      await client.invalidateQueries({ queryKey: dashboardKey })
    },
    onError: (err) => {
      setRecording(false)
      setHeldMods([])
      void api.suspendGlobalShortcut(false)
      setErrorKey(String(err).includes('shortcut_conflict') ? 'shortcutConflict' : 'saveFailed')
    },
  })

  const rememberMutation = useMutation({
    scope: settingsWriteScope,
    mutationFn: (enabled: boolean) => api.setRememberPosition(enabled),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const resetPosMutation = useMutation({
    scope: settingsWriteScope,
    mutationFn: () => api.resetWindowPosition(),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  useEffect(() => {
    if (!recording) return
    void api.suspendGlobalShortcut(true)
    return () => {
      void api.suspendGlobalShortcut(false)
    }
  }, [recording])

  const stopRecording = () => {
    setRecording(false)
    setHeldMods([])
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return
    e.preventDefault()
    e.stopPropagation()

    const mods: string[] = []
    if (e.metaKey) mods.push(isMac ? 'Cmd' : 'Super')
    if (e.ctrlKey) mods.push('Ctrl')
    if (e.altKey) mods.push('Alt')
    if (e.shiftKey) mods.push('Shift')

    if (e.code === 'Escape' && mods.length === 0) {
      setErrorKey(null)
      stopRecording()
      return
    }
    if ((e.code === 'Backspace' || e.code === 'Delete') && mods.length === 0) {
      save.mutate('')
      return
    }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
      setHeldMods(mods)
      return
    }

    const key = keyFromEvent(e)
    if (!key) return

    const isFuncKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(key)
    if (mods.length === 0 && !isFuncKey) {
      setErrorKey('shortcutNeedModifier')
      return
    }

    save.mutate([...mods, key].join('+'))
  }

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return
    const mods: string[] = []
    if (e.metaKey) mods.push(isMac ? 'Cmd' : 'Super')
    if (e.ctrlKey) mods.push('Ctrl')
    if (e.altKey) mods.push('Alt')
    if (e.shiftKey) mods.push('Shift')
    setHeldMods(mods)
  }

  const parts = formatAcceleratorParts(shortcut)

  return (
    <section className="px-3 py-2.5" aria-label={t('shortcutSection')}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('togglePanelShortcut')}</div>
          <div className="text-[11px] text-muted-foreground">{t('togglePanelShortcutHint')}</div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-shortcut-recorder="true"
            disabled={save.isPending}
            onClick={() => {
              setErrorKey(null)
              setRecording((v) => !v)
              setHeldMods([])
            }}
            onBlur={stopRecording}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            className={cn(
              'inline-flex h-7.5 min-w-22 items-center justify-center gap-1 rounded-md border px-2 text-[11.5px] transition-colors focus-visible:outline-none',
              recording
                ? 'border-water bg-water-soft/40 text-water ring-1 ring-water/40'
                : parts.length > 0
                  ? 'border-border bg-secondary/50 text-foreground hover:bg-accent'
                  : 'border-dashed border-border bg-secondary/25 text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {recording ? (
              heldMods.length > 0 ? (
                <>
                  {heldMods.map((m) => (
                    <Kbd key={m} className="border-water/35 bg-background/80 text-water">
                      {formatKeyPart(m)}
                    </Kbd>
                  ))}
                  <span className="text-[11px] opacity-75">+ …</span>
                </>
              ) : (
                <span className="text-[11px] font-medium">{t('pressShortcut')}</span>
              )
            ) : parts.length > 0 ? (
              parts.map((part, idx) => <Kbd key={`${part}-${idx}`}>{part}</Kbd>)
            ) : (
              <>
                <Keyboard className="h-3 w-3 opacity-70" />
                <span>{t('recordShortcut')}</span>
              </>
            )}
          </button>

          {!recording && parts.length > 0 && (
            <button
              type="button"
              title={t('clearShortcut')}
              aria-label={t('clearShortcut')}
              disabled={save.isPending}
              onClick={() => {
                setErrorKey(null)
                save.mutate('')
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-45"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {errorKey && (
        <p role="alert" className="mt-1.5 text-[11px] text-destructive">
          {t(errorKey)}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span>{t('hintSwitchTab')}</span>
          <Kbd>{keys.alt}</Kbd>
          <Kbd>1</Kbd>
          <Kbd>2</Kbd>
          <Kbd>3</Kbd>
          <Kbd>4</Kbd>
        </span>
        <span className="inline-flex items-center gap-1">
          <span>{t('hintScroll')}</span>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
        </span>
      </div>

      <Separator className="my-2.5" />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-foreground">{t('rememberPosition')}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
            {t('rememberPositionHint')}
          </div>
          {rememberPosition && windowPos.saved && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={resetPosMutation.isPending}
              onClick={() => resetPosMutation.mutate()}
              className="mt-1.5 h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t('resetPosition')}</span>
            </Button>
          )}
        </div>
        <Switch
          checked={rememberPosition}
          disabled={rememberMutation.isPending}
          aria-label={t('rememberPosition')}
          onCheckedChange={(checked) => rememberMutation.mutate(checked)}
        />
      </div>
    </section>
  )
}
