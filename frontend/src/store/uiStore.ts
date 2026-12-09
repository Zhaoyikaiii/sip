import { create } from 'zustand'
import type { Settings } from '../api/generated'
import type { Locale } from '../i18n/types'

export type Tab = 'today' | 'history' | 'memos' | 'settings'
export type SettingsGroupId = 'cup' | 'hours' | 'reminders' | 'meetings' | 'shortcuts' | 'updates'
export type Theme = 'system' | 'light' | 'dark'
export type SettingsDraft = Partial<Omit<Settings, 'language' | 'globalShortcut' | 'rememberPosition'>>

type ToastContent =
  | { key: 'logged'; amount: number; undo: string }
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
        | 'meetingStarted'
        | 'meetingEnded'
        | 'cupRefilled'
        | 'memoAdded'
    }

export interface SipCombo {
  count: number
  totalML: number
  serial: number
}

interface UI {
  tab: Tab
  settingsGroup: SettingsGroupId | null
  memoFocusSerial: number
  theme: Theme
  locale: Locale
  toast: (ToastContent & { serial: number }) | null
  sipCombo: SipCombo | null
  draft: SettingsDraft
  select: (tab: Tab) => void
  openMemoQuickAdd: () => void
  setSettingsGroup: (group: SettingsGroupId | null) => void
  openSettingsGroup: (group: SettingsGroupId) => void
  setTheme: (theme: Theme) => void
  setLocale: (locale: Locale) => void
  patchDraft: (changes: SettingsDraft) => void
  clearDraft: () => void
  notify: (content: ToastContent) => void
  dismiss: () => void
  bumpSipCombo: (sips: number, amountML: number) => void
  clearSipCombo: () => void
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
let comboSerial = 0
let timeout: ReturnType<typeof setTimeout>
let comboTimeout: ReturnType<typeof setTimeout>
export const useUI = create<UI>((set) => ({
  tab: 'today',
  settingsGroup: null,
  memoFocusSerial: 0,
  theme: savedTheme(),
  locale: 'en',
  toast: null,
  sipCombo: null,
  draft: {},
  select: (tab) => set((state) => ({ tab, settingsGroup: tab === 'settings' ? state.settingsGroup : null })),
  openMemoQuickAdd: () => set((state) => ({ tab: 'memos', settingsGroup: null, memoFocusSerial: state.memoFocusSerial + 1 })),
  setSettingsGroup: (settingsGroup) => set({ settingsGroup }),
  openSettingsGroup: (settingsGroup) => set({ tab: 'settings', settingsGroup }),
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
  bumpSipCombo: (sips, amountML) => {
    clearTimeout(comboTimeout)
    set((state) => ({
      sipCombo: {
        count: (state.sipCombo?.count ?? 0) + sips,
        totalML: (state.sipCombo?.totalML ?? 0) + amountML,
        serial: ++comboSerial,
      },
    }))
    comboTimeout = setTimeout(() => set({ sipCombo: null }), 2200)
  },
  clearSipCombo: () => {
    clearTimeout(comboTimeout)
    set({ sipCombo: null })
  },
}))
