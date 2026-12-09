import type { Dashboard, Status } from '../../api/generated'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { dayFrom } from '../../lib/format'

function useStatusLabel(status?: Status) {
  const { t, message, format } = useI18n()
  if (!status) return ''
  switch (status.mode) {
    case 'active':
      if (status.nextAt === 0) return t('noReminder')
      return status.minutes ? message.reminderIn(status.minutes) : t('reminderDue')
    case 'dnd':
      return message.dndFor(Math.max(1, status.dndMinutes))
    case 'focus':
      return message.focusingFor(Math.max(1, status.minutes))
    case 'pre_meeting':
      return status.meetingStart ? message.meetingStartsAt(format.clock(status.meetingStart)) : t('preMeeting')
    case 'meeting':
      return status.meetingEnd ? message.meetingEndsAt(format.clock(status.meetingEnd)) : t('meetingQuiet')
    case 'lunch':
      return t('lunchBreak')
    case 'paused':
      return t('pausedToday')
    case 'goal_met':
      return t('goalMetQuiet')
    case 'disabled':
      return t('remindersOff')
    default:
      return t('offHours')
  }
}

export function PageHeading({ data }: { data?: Dashboard }) {
  const { format } = useI18n()
  const label = useStatusLabel(data?.status)
  const date = data ? dayFrom(data.today.date) : new Date()
  const mode = data?.status.mode

  const dotClass =
    mode === 'active' || mode === 'goal_met'
      ? 'bg-success'
      : mode === 'focus'
        ? 'bg-focus'
        : mode === 'lunch' || mode === 'pre_meeting'
          ? 'bg-water'
          : mode === 'dnd' || mode === 'paused' || mode === 'meeting'
            ? 'bg-destructive'
            : 'bg-muted-foreground/50'

  return (
    <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/60 px-3.5 text-[11.5px] text-muted-foreground">
      <time dateTime={data?.today.date} className="font-medium">
        {format.date(date)} · {format.longWeekday(date)}
      </time>
      {data && (
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          <span className={cn('h-1.5 w-1.5 rounded-full', dotClass)} />
          <span
            className={cn(
              (mode === 'active' ||
                mode === 'focus' ||
                mode === 'dnd' ||
                mode === 'paused' ||
                mode === 'meeting' ||
                mode === 'pre_meeting') &&
                'text-foreground',
            )}
          >
            {label}
          </span>
        </span>
      )}
    </div>
  )
}
