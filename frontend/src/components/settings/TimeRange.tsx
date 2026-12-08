import { useI18n } from '../../i18n/useI18n'
import { Input } from '../ui/input'
import type { SectionProps } from './types'

export function TimeRange({
  values,
  patch,
  lunch,
}: SectionProps & { lunch?: boolean }) {
  const { t } = useI18n()
  const start = lunch ? 'lunchStart' : 'workStart'
  const end = lunch ? 'lunchEnd' : 'workEnd'

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <Input
        type="time"
        aria-label={t(lunch ? 'lunchStart' : 'workStart')}
        value={values[start]}
        onChange={(e) => patch({ [start]: e.target.value })}
        className="text-center"
      />
      <span className="text-[11px] text-muted-foreground">{t('to')}</span>
      <Input
        type="time"
        aria-label={t(lunch ? 'lunchEnd' : 'workEnd')}
        value={values[end]}
        onChange={(e) => patch({ [end]: e.target.value })}
        className="text-center"
      />
    </div>
  )
}
