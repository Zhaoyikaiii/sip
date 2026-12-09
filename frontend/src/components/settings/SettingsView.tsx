import { useEffect } from 'react'
import type { Meeting, Settings } from '../../api/generated'
import { useSaveSettings } from '../../hooks/useSaveSettings'
import { Separator } from '../ui/separator'
import { CupSection } from './CupSection'
import { GoalSection } from './GoalSection'
import { MeetingSection } from './MeetingSection'
import { ReminderSection } from './ReminderSection'
import { SettingsSaveBar } from './SettingsSaveBar'
import { WorkHoursSection } from './WorkHoursSection'

export function SettingsView({
  saved,
  meetings,
}: {
  saved: Settings
  meetings: Meeting[]
}) {
  const form = useSaveSettings(saved)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        form.submit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [form])

  return (
    <div className="flex flex-col">
      <form
        id="settings-form"
        noValidate
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          form.submit()
        }}
      >
        <fieldset disabled={form.saving} className="m-0 flex flex-col border-0 p-0">
          <CupSection values={form.values} patch={form.patch} />
          <Separator />
          <GoalSection values={form.values} patch={form.patch} />
          <Separator />
          <WorkHoursSection values={form.values} patch={form.patch} />
          <Separator />
          <ReminderSection values={form.values} patch={form.patch} />
        </fieldset>
      </form>
      <Separator />
      <MeetingSection meetings={meetings} />
      <SettingsSaveBar
        formId="settings-form"
        error={form.error}
        dirty={form.dirty}
        saving={form.saving}
        discard={form.discard}
      />
    </div>
  )
}
