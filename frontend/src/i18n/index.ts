import { formatters } from '../lib/format'
import { en } from './en'
import { zh } from './zh'
import { cupPresets, type Locale, type TextKey } from './types'

const dictionaries = { en, 'zh-CN': zh }

export function t(locale: Locale, key: TextKey): string {
  return dictionaries[locale].text[key]
}

function forLocale(locale: Locale) {
  const dictionary = dictionaries[locale]
  // Preset names are stored in English so history follows the UI language.
  const presets = cupPresets.map((p) => ({ ...p, label: dictionary.presets[p.name] }))
  return {
    locale,
    t: (key: TextKey) => t(locale, key),
    message: dictionary.messages,
    format: formatters[locale],
    presets,
    cupName: (name: string) => presets.find((p) => p.name === name)?.label ?? name,
    storedCupName: (label: string) => presets.find((p) => p.label === label)?.name ?? label,
  }
}

export const i18n = { en: forLocale('en'), 'zh-CN': forLocale('zh-CN') }
