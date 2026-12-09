import { create } from 'zustand'
import type { Settings } from '../api/generated'
import type { Locale } from '../i18n/types'

export type Tab = 'today' | 'history' | 'settings'
export type Theme = 'system' | 'light' | 'dark'
export type SettingsDraft = Partial<Omit<Settings, 'language'>>

type ToastContent =
  | { key: 'logged'; amount: number; sips: number; undo: string }
  | { key: 'testPreview'; remainingML: number; remainingCups: number; goalMet: boolean }
  | {
      key:
        | 'settingsSaved'
        | 'logFailed'
        | 'deleteFailed'
        | 'languageFailed'
        | 'saveFailed'
        | 'dndUpdated'
        | 'dndResumed'
        | 'dndFailed'
        | 'testAlertSent'
        | 'testMeetingQuiet'
        | 'testAlertFailed'
    }

interface UI {
  tab: Tab
  theme: Theme
  locale: Locale
  toast: (ToastContent & { serial: number }) | null
  draft: SettingsDraft
  select: (tab: Tab) => void
  setTheme: (theme: Theme) => void
  setLocale: (locale: Locale) => void
  patchDraft: (changes: SettingsDraft) => void
  clearDraft: () => void
  notify: (content: ToastContent) => void
  dismiss: () => void
}

function savedTheme(): Theme {
  try {
    const value = localStorage.getItem('sip.appearance')
    if (value === 'light' || value === 'dark') return value
  } catch {
    /* System appearance also works without storage. */
  }
  return 'system'
}

export function applyTheme(theme: Theme, dark: boolean) {
  const resolved = theme === 'system' ? (dark ? 'dark' : 'light') : theme
  document.documentElement.dataset.theme = resolved
  document.documentElement.classList.toggle('dark', resolved === 'dark')
}

let serial = 0
let timeout: ReturnType<typeof setTimeout>
export const useUI = create<UI>((set) => ({
  tab: 'today',
  theme: savedTheme(),
  locale: 'en',
  toast: null,
  draft: {},
  select: (tab) => set({ tab }),
  setTheme: (theme) => {
    try {
      localStorage.setItem('sip.appearance', theme)
    } catch {
      /* Keep the session preference. */
    }
    set({ theme })
  },
  setLocale: (locale) => set({ locale }),
  patchDraft: (changes) => set((state) => ({ draft: { ...state.draft, ...changes } })),
  clearDraft: () => set({ draft: {} }),
  notify: (content) => {
    clearTimeout(timeout)
    set({ toast: { ...content, serial: ++serial } })
    timeout = setTimeout(() => set({ toast: null }), 5000)
  },
  dismiss: () => {
    clearTimeout(timeout)
    set({ toast: null })
  },
}))
