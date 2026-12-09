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

export function MeetingSection({ meetings }: { meetings: Meeting[] }) {
  const { t, message, format } = useI18n()
  const [draft, setDraft] = useState(blank)
  const client = useQueryClient()
  const change = useMutation({
    mutationFn: (value: Meeting | string) => typeof value === 'string' ? api.cancelMeeting(value) : api.saveMeeting(value),
    onSuccess: async () => {
      setDraft(blank)
      await client.invalidateQueries({ queryKey: dashboardKey })
    },
  })
  const start = Date.parse(draft.start)
  const end = Date.parse(draft.end)
  const upcoming = meetings.filter(m => m.end > Date.now()).sort((a, b) => a.start - b.start)
  return (
    <section className="grid gap-2 border-t border-border px-3.5 py-3 text-xs" aria-label={t('meetings')}>
      <h3 className="font-semibold">{t('meetings')}</h3>
      <p className="text-muted-foreground">{t('meetingHint')}</p>
      {upcoming.map(m => (
        <div key={m.id} className="flex flex-wrap items-center gap-1 rounded-md bg-secondary/50 p-2">
          <span className="flex-1">{format.shortDate(m.start)} {format.clock(m.start)} – {format.shortDate(m.end)} {format.clock(m.end)}</span>
          <Button type="button" size="xs" variant="secondary" onClick={() => setDraft({ ...m, start: localInput(m.start), end: localInput(m.end) })}>{t('editMeeting')}</Button>
          <Button type="button" size="xs" variant="secondary" disabled={change.isPending} onClick={() => change.mutate(m.id)}>{t('cancelMeeting')}</Button>
        </div>
      ))}
      <form className="grid gap-2" onSubmit={e => {
        e.preventDefault()
        if (end > start && !change.isPending) change.mutate({ id: draft.id || intakeID(), start, end, lead: draft.lead, keepOne: draft.keepOne })
      }}>
        <label className="grid gap-1">{t('start')}<Input required type="datetime-local" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} /></label>
        <label className="grid gap-1">{t('end')}<Input required type="datetime-local" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} /></label>
        <label className="flex items-center justify-between gap-2">{t('lead')}
          <select className="rounded-md border border-border bg-background p-1" value={draft.lead} onChange={e => setDraft({ ...draft, lead: Number(e.target.value) })}>
            {[0, 30, 60].map(n => <option key={n} value={n}>{message.minutes(n)}</option>)}
          </select>
        </label>
        {draft.lead > 0 && <div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.keepOne} onChange={e => setDraft({ ...draft, keepOne: e.target.checked })} />{t('keepOne')}</label>
          <p className="mt-1 text-muted-foreground">{t('preMute')}</p>
        </div>}
        {end <= start && <p role="alert">{t('invalidEnd')}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={!(end > start) || change.isPending}>{t('saveMeeting')}</Button>
          {draft.id && <Button type="button" variant="secondary" onClick={() => setDraft(blank)}>{t('discard')}</Button>}
        </div>
        {change.isError && <p role="alert">{t('saveFailed')}</p>}
      </form>
    </section>
  )
}
