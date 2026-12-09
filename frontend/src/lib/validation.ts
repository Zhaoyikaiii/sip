import type { Settings } from '../api/generated'
import { isLocale, type ValidationKey } from '../i18n/types'

function inRange(value: number, min: number, max: number) {
  return Number.isInteger(value) && value >= min && value <= max
}

export function validate(s: Settings): ValidationKey | null {
  if (!isLocale(s.language)) return 'invalidLanguage'
  if (!s.cupName.trim() || [...s.cupName.trim()].length > 32) return 'invalidCupName'
  if (!inRange(s.cupSizeML, 1, 5000)) return 'invalidCapacity'
  if (!inRange(s.sipSizeML, 10, 500)) return 'invalidSipSize'
  if (!inRange(s.dailyGoalML, 100, 10000)) return 'invalidGoal'
  if (!inRange(s.workdaysMask, 0, 127)) return 'invalidWorkdays'
  if (!inRange(s.intervalMinutes, 5, 240)) return 'invalidInterval'
  if (![0, 15, 30].includes(s.preMeetingMinutes)) return 'invalidInterval'
  if (!inRange(s.focusMinutes, 1, 120)) return 'invalidFocusDuration'
  if (!inRange(s.shortBreakMinutes, 1, 60)) return 'invalidBreakDuration'
  if (!inRange(s.longBreakMinutes, 1, 60)) return 'invalidBreakDuration'
  if (!inRange(s.focusCycles, 1, 12)) return 'invalidFocusCycles'
  const clocks = [s.workStart, s.workEnd, s.lunchStart, s.lunchEnd]
  if (!clocks.every((clock) => /^([01]\d|2[0-3]):[0-5]\d$/.test(clock))) return 'invalidTime'
  if (s.workStart === s.workEnd || (s.lunchEnabled && s.lunchStart === s.lunchEnd))
    return 'timeConflict'
  return null
}
