import type { Dashboard } from '../../api/generated'
import { Separator } from '../ui/separator'
import { TodayTimeline } from './TodayTimeline'
import { WeekChart } from './WeekChart'

export function HistoryView({
  data,
  remove,
}: {
  data: Dashboard
  remove: (id: string) => void
}) {
  return (
    <div className="flex flex-col">
      <WeekChart week={data.week} />
      <Separator />
      <TodayTimeline records={data.records} remove={remove} />
    </div>
  )
}
