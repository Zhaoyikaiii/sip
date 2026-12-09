import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey, intakeID } from '../../api/client'
import type { Meeting } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { Input } from '../ui/input'
import { Button } from '../ui/button'

function localInput(ms: number) {
  const date = new Date(ms)
  return new Date(ms - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const blank = { id: '', start: '', end: '', lead: 60, keepOne: true }

export function MeetingSection({meetings}: {meetings: Meeting[]}) {
  const { t, message, locale } = useI18n()
  const [draft, setDraft] = useState(blank)
  const client = useQueryClient()
  const change = useMutation({
    mutationFn: (value: Meeting | string) => typeof value === 'string' ? api.cancelMeeting(value) : api.saveMeeting(value),
    onSuccess: async () => { setDraft(blank); await client.invalidateQueries({queryKey: dashboardKey}) },
  })
  const start = Date.parse(draft.start), end = Date.parse(draft.end)
  return <section className="grid gap-2 border-t border-border p-4 text-xs">
    <h3 className="font-semibold">{t('meetings')}</h3>
    {meetings.filter(m => m.end > Date.now()).sort((a,b) => a.start-b.start).map(m => <div key={m.id} className="flex flex-wrap items-center gap-1">
      <span>{new Date(m.start).toLocaleString(locale)} – {new Date(m.end).toLocaleString(locale)}</span>
      <Button size="xs" variant="secondary" onClick={() => setDraft({...m, start: localInput(m.start), end: localInput(m.end)})}>{t('editMeeting')}</Button>
      <Button size="xs" variant="secondary" disabled={change.isPending} onClick={() => change.mutate(m.id)}>{t('cancelMeeting')}</Button>
    </div>)}
    <label>{t('start')}<Input type="datetime-local" value={draft.start} onChange={e => setDraft({...draft,start:e.target.value})} /></label>
    <label>{t('end')}<Input type="datetime-local" value={draft.end} onChange={e => setDraft({...draft,end:e.target.value})} /></label>
    <label>{t('lead')} <select value={draft.lead} onChange={e => setDraft({...draft, lead:Number(e.target.value)})}>
      {[0,30,60].map(n => <option key={n} value={n}>{message.minutes(n)}</option>)}
    </select></label>
    <label><input type="checkbox" disabled={!draft.lead} checked={draft.keepOne} onChange={e => setDraft({...draft,keepOne:e.target.checked})} /> {t('keepOne')}</label>
    {end <= start && <p role="alert">{t('invalidEnd')}</p>}
    <Button disabled={!(end > start) || change.isPending} onClick={() => change.mutate({...draft,id:draft.id || intakeID(),start,end})}>{t('saveMeeting')}</Button>
    {change.isError && <p role="alert">{t('saveFailed')}</p>}
  </section>
}
