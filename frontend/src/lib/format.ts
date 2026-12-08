import type { Locale } from '../i18n/types'

export const localDay = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')

// A local noon keeps calendar dates independent of UTC offsets and DST shifts.
export const dayFrom = (day: string) => new Date(day + 'T12:00:00')
export const dayOffset = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

function forLocale(locale: Locale) {
  const date = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format
  const percent = new Intl.NumberFormat(locale, { style: 'percent' }).format
  const weekday = date({ weekday: 'short' })
  const longWeekday = date({ weekday: 'long' })
  // Workday mask bit zero is Monday, January 1, 2024.
  const workdays = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(2024, 0, 1 + i)
    return { short: weekday(day), long: longWeekday(day) }
  })
  return {
    number,
    ml: (amount: number) => number(amount) + ' ml',
    percent: (value: number) => percent(value / 100),
    date: date({ month: 'long', day: 'numeric' }),
    shortDate: date({ month: 'numeric', day: 'numeric' }),
    clock: date({ hour: 'numeric', minute: '2-digit' }),
    weekday,
    longWeekday,
    workdays,
  }
}

export const formatters = { en: forLocale('en'), 'zh-CN': forLocale('zh-CN') }
