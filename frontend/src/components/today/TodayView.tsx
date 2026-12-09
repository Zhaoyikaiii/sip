import type { Dashboard } from '../../api/generated'
import { Separator } from '../ui/separator'
import { CupLevelView } from './CupLevelView'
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
  drink: (half: boolean, sips?: number, amount?: number) => void
  remove: (id: string) => void
  setDND: (minutes: number) => void
}) {
  return (
    <div className="flex flex-col">
      <HydrationHero data={data} />
      <Separator />
      <CupLevelView data={data} logAmount={(ml) => drink(false, 0, ml)} />
      <ActionList data={data} drink={drink} remove={remove} setDND={setDND} />
      <Separator />
      <WeekStrip data={data} />
    </div>
  )
}
