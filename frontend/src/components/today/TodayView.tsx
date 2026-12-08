import type { Dashboard } from '../../api/generated'
import { Separator } from '../ui/separator'
import { ActionList } from './ActionList'
import { HydrationHero } from './HydrationHero'
import { WeekStrip } from './WeekStrip'

export function TodayView({
  data,
  drink,
  remove,
  setDND,
}: {
  data: Dashboard
  drink: (half: boolean) => void
  remove: (id: string) => void
  setDND: (minutes: number) => void
}) {
  return (
    <div className="flex flex-col">
      <HydrationHero data={data} />
      <Separator />
      <ActionList data={data} drink={drink} remove={remove} setDND={setDND} />
      <Separator />
      <WeekStrip data={data} />
    </div>
  )
}
