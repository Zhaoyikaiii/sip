import type { Dashboard } from '../../api/generated'
import type { DrinkKind } from '../../hooks/useHydration'
import { Separator } from '../ui/separator'
import { ActionList } from './ActionList'
import { CupLevelView } from './CupLevelView'
import { HydrationHero } from './HydrationHero'
import { WeekStrip } from './WeekStrip'

export function TodayView({
  data,
  drink,
  remove,
  refill,
  refilling,
  setDND,
  startMeeting,
  endMeeting,
}: {
  data: Dashboard
  drink: (kind: DrinkKind, amountML?: number) => void
  remove: (id: string) => void
  refill: () => void
  refilling: boolean
  setDND: (minutes: number) => void
  startMeeting: (minutes: number) => void
  endMeeting: (id: string) => void
}) {
  return (
    <div className="flex flex-col">
      <HydrationHero data={data} />
      <Separator />
      <CupLevelView
        data={data}
        logAmount={(ml) => drink('custom', ml)}
        refill={refill}
        refilling={refilling}
      />
      <ActionList
        data={data}
        drink={drink}
        remove={remove}
        setDND={setDND}
        startMeeting={startMeeting}
        endMeeting={endMeeting}
      />
      <Separator />
      <WeekStrip data={data} />
    </div>
  )
}
