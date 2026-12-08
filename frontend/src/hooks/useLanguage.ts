import { useLayoutEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey, settingsWriteScope } from '../api/client'
import type { Dashboard } from '../api/generated'
import { t } from '../i18n'
import { isLocale, type Locale } from '../i18n/types'
import { useUI } from '../store/uiStore'

export function useLanguage(saved: string | undefined) {
  const client = useQueryClient()
  const locale = useUI((s) => s.locale)
  const setLocale = useUI((s) => s.setLocale)
  const change = useMutation({
    scope: settingsWriteScope,
    mutationFn: (language: Locale) => api.setLanguage(language),
    onSuccess: (_, language) => {
      client.setQueryData<Dashboard>(
        dashboardKey,
        (d) => d && { ...d, settings: { ...d.settings, language } },
      )
    },
    onError: (error) => {
      console.error(error)
      const confirmed = client.getQueryData<Dashboard>(dashboardKey)?.settings.language
      setLocale(isLocale(confirmed) ? confirmed : 'en')
      useUI.getState().notify({ key: 'languageFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  // A tray refresh may return the previous language while a write is pending.
  useLayoutEffect(() => {
    if (!change.isPending && saved !== undefined) setLocale(isLocale(saved) ? saved : 'en')
  }, [saved, change.isPending, setLocale])

  useLayoutEffect(() => {
    document.documentElement.lang = locale
    document.title = t(locale, 'title')
  }, [locale])

  const toggle = () => {
    const next = locale === 'en' ? 'zh-CN' : 'en'
    setLocale(next)
    change.mutate(next)
  }
  return { toggle, disabled: saved === undefined || change.isPending }
}
