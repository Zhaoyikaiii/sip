import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey } from '../../api/client'
import type { Dashboard } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

export function CupLevelView({ data, logAmount }: { data: Dashboard; logAmount: (ml: number) => void }) {
  const { t, format } = useI18n()
  const [value, setValue] = useState('')
  const client = useQueryClient()
  const level = useMutation({
    mutationFn: (ml: number) => api.setCupLevel(ml),
    scope: { id: 'intake-writes' },
    onSuccess: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })
  const { remainingML, unconfirmed } = data.cup
  const capacity = data.settings.cupSizeML
  const known = remainingML >= 0
  const percent = Math.round(100 * Math.max(0, remainingML) / capacity)
  const ml = Number(value)
  const valid = value.trim() !== '' && Number.isInteger(ml) && ml >= 0
  const label = t(unconfirmed && known ? 'levelBound' : 'level')
  const reading = known ? format.ml(remainingML) + ' / ' + format.ml(capacity) + ' (' + percent + '%)' : t('unknownLevel')

  return (
    <section className="flex items-center gap-3 border-b border-border px-4 py-3 text-xs" aria-label={t('level')}>
      <div role="img" aria-label={label + ' · ' + reading} className="flex shrink-0 flex-col items-center">
        <div className="h-2 w-6 rounded-t bg-muted-foreground" />
        <div className="relative h-16 w-9 overflow-hidden rounded-b-lg rounded-t border-2 border-muted-foreground">
          {known && <div className="absolute inset-x-0 bottom-0 bg-water transition-[height]" style={{ height: percent + '%', opacity: unconfirmed ? 0.45 : 1 }} />}
          {!known && <span className="absolute inset-0 grid place-items-center text-muted-foreground">?</span>}
        </div>
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p aria-live="polite"><strong>{label}</strong> {reading}</p>
        {unconfirmed && <p className="text-muted-foreground">{t('unconfirmed')}</p>}
        <div className="flex flex-wrap items-center gap-1">
          <Input className="w-16" aria-label="mL" type="number" min="0" max="5000" placeholder="mL" value={value} onChange={e => setValue(e.target.value)} />
          <Button size="xs" disabled={!valid || ml < 1 || ml > 5000} onClick={() => logAmount(ml)}>{t('amount')}</Button>
          <Button size="xs" variant="secondary" disabled={!valid || ml > capacity || level.isPending} onClick={() => level.mutate(ml)}>{t('setLevel')}</Button>
          <Button size="xs" variant="secondary" disabled={level.isPending} onClick={() => level.mutate(capacity)}>{t('refill')}</Button>
        </div>
        {level.isError && <p role="alert">{t('saveFailed')}</p>}
      </div>
    </section>
  )
}
