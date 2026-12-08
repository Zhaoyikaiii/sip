import { useState } from 'react'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey, settingsWriteScope } from '../api/client'
import type { Dashboard, Settings } from '../api/generated'
import type { ValidationKey } from '../i18n/types'
import { validate } from '../lib/validation'
import { useUI, type SettingsDraft } from '../store/uiStore'

const saveKey = ['save-settings'] as const

export function useSaveSettings(saved: Settings) {
  const client = useQueryClient()
  const draft = useUI((s) => s.draft)
  const { clearDraft, patchDraft, notify } = useUI.getState()
  const [error, setError] = useState<ValidationKey | 'saveFailed' | null>(null)
  const values = { ...saved, ...draft }
  const dirty = (Object.keys(draft) as (keyof SettingsDraft)[]).some(
    (key) => draft[key] !== saved[key],
  )
  const saving = useIsMutating({ mutationKey: saveKey }) > 0

  const save = useMutation({
    mutationKey: saveKey,
    scope: settingsWriteScope,
    mutationFn: async (changes: SettingsDraft) => {
      // Read the committed language when this queued write actually runs.
      const current = client.getQueryData<Dashboard>(dashboardKey)?.settings ?? saved
      const prefs = { ...current, ...changes }
      prefs.cupName = prefs.cupName.trim()
      await api.saveSettings(prefs)
      return prefs
    },
    onSuccess: (prefs) => {
      client.setQueryData<Dashboard>(dashboardKey, (d) => d && { ...d, settings: prefs })
      clearDraft()
      setError(null)
      notify({ key: 'settingsSaved' })
    },
    onError: (cause) => {
      console.error(cause)
      setError('saveFailed')
      notify({ key: 'saveFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  return {
    values,
    dirty,
    saving,
    error,
    patch(changes: SettingsDraft) {
      patchDraft(changes)
      setError(null)
    },
    discard() {
      clearDraft()
      setError(null)
    },
    submit() {
      const invalid = validate(values)
      setError(invalid)
      if (!invalid && dirty && !saving) save.mutate(draft)
    },
  }
}
