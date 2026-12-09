export type Locale = 'en' | 'zh-CN'

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'zh-CN'
}

export const cupPresets = [
  { name: 'Mug', size: 250 },
  { name: 'Tumbler', size: 350 },
  { name: 'Tall Glass', size: 500 },
  { name: 'Bottle', size: 650 },
] as const

type CupName = (typeof cupPresets)[number]['name']

export type ValidationKey =
  | 'invalidLanguage'
  | 'invalidCupName'
  | 'invalidCapacity'
  | 'invalidGoal'
  | 'invalidWorkdays'
  | 'invalidInterval'
  | 'invalidTime'
  | 'timeConflict'

export type TextKey =
  | ValidationKey
  | 'oneSip'
  | 'twoSips'
  | 'smallDrinks'
  | 'meetingQuiet'
  | 'preMeeting'
  | 'meetingHint'
  | 'preMute'
  | 'testMeetingQuiet'
  | 'levelBound'
  | 'sipVolumeUnknown'
  | 'meetings'
  | 'start'
  | 'end'
  | 'lead'
  | 'keepOne'
  | 'saveMeeting'
  | 'editMeeting'
  | 'cancelMeeting'
  | 'level'
  | 'refill'
  | 'setLevel'
  | 'amount'
  | 'unknownLevel'
  | 'unconfirmed'
  | 'invalidEnd'
  | 'title'
  | 'home'
  | 'navigation'
  | 'today'
  | 'history'
  | 'settings'
  | 'todayHeading'
  | 'historyHeading'
  | 'settingsHeading'
  | 'appearance'
  | 'system'
  | 'light'
  | 'dark'
  | 'languageShort'
  | 'switchLanguage'
  | 'localNote'
  | 'previewNote'
  | 'loading'
  | 'loadFailed'
  | 'retry'
  | 'undo'
  | 'dismiss'
  | 'settingsSaved'
  | 'logFailed'
  | 'deleteFailed'
  | 'saveFailed'
  | 'languageFailed'
  | 'noReminder'
  | 'reminderDue'
  | 'lunchBreak'
  | 'pausedToday'
  | 'goalMetQuiet'
  | 'remindersOff'
  | 'offHours'
  | 'doNotDisturb'
  | 'dndOff'
  | 'dndToday'
  | 'dndUpdated'
  | 'dndResumed'
  | 'dndFailed'
  | 'quietWhenGoalMet'
  | 'quietWhenGoalMetHint'
  | 'customMinutes'
  | 'testAlert'
  | 'testAlertSent'
  | 'testAlertFailed'
  | 'waterLevel'
  | 'lastDrink'
  | 'noDrinks'
  | 'intake'
  | 'goalMet'
  | 'dailyGoal'
  | 'goalProgress'
  | 'logCup'
  | 'halfCup'
  | 'lastWeek'
  | 'weekTarget'
  | 'todayShort'
  | 'viewHistory'
  | 'weeklyIntake'
  | 'intakeLegend'
  | 'chartHint'
  | 'weekTotal'
  | 'dailyAverage'
  | 'timeline'
  | 'deleteEntry'
  | 'emptyTitle'
  | 'emptyHint'
  | 'startLog'
  | 'myCup'
  | 'cupName'
  | 'capacity'
  | 'lessGoal'
  | 'moreGoal'
  | 'enterCapacity'
  | 'workHours'
  | 'workdays'
  | 'workStart'
  | 'workEnd'
  | 'lunchStart'
  | 'lunchEnd'
  | 'to'
  | 'lunchQuiet'
  | 'reminders'
  | 'enableReminders'
  | 'interval'
  | 'openPanel'
  | 'notificationHint'
  | 'unsaved'
  | 'synced'
  | 'discard'
  | 'saving'
  | 'saveSettings'

export interface Dictionary {
  text: Record<TextKey, string>
  presets: Record<CupName, string>
  messages: {
    cups(count: number): string
    sips(count: number): string
    entries(count: number): string
    approxCups(count: number): string
    minutes(count: number): string
    hours(count: number): string
    reminderIn(minutes: number): string
    dndFor(minutes: number): string
    remaining(volume: string): string
    remainingCups(volume: string, cups: number): string
    deleteAt(time: string, volume: string): string
    logged(volume: string): string
  }
}
