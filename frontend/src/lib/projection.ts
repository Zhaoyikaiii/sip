import type { Dashboard, IntakeLog } from '../api/generated'
import { localDay } from './format'

export type Edit = { kind: 'add'; record: IntakeLog } | { kind: 'delete'; id: string }

// Project pending writes over the latest server read so fast taps update
// progress and cup level immediately without waiting on round-trips.
export function project(data: Dashboard, edits: Edit[]): Dashboard {
  if (!edits.length) return data
  const records = new Map(data.records.map((r) => [r.id, r]))
  let remainingML = data.cup.remainingML
  const capacity = data.settings.cupSizeML

  for (const edit of edits) {
    if (edit.kind === 'delete') {
      const removed = records.get(edit.id)
      if (removed) {
        records.delete(edit.id)
        remainingML = Math.min(capacity, Math.max(0, remainingML) + removed.amountML)
      }
    } else if (
      !records.has(edit.record.id) &&
      localDay(new Date(edit.record.at)) === data.today.date
    ) {
      records.set(edit.record.id, edit.record)
      const base = remainingML <= 0 ? capacity : remainingML
      remainingML = Math.max(0, base - edit.record.amountML)
    }
  }

  const list = [...records.values()].sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
  const totalML = list.reduce((sum, r) => sum + r.amountML, 0)
  const cups = capacity > 0 ? Math.round((totalML / capacity) * 10) / 10 : 0
  const today = {
    ...data.today,
    totalML,
    cups,
    percent: Math.floor((totalML * 100) / data.settings.dailyGoalML),
  }
  return {
    ...data,
    cup: { remainingML },
    records: list,
    today,
    week: data.week.map((day) => (day.date === today.date ? { ...day, totalML, cups } : day)),
    heatmap: data.heatmap.map((day) =>
      day.date === today.date ? { ...day, waterML: totalML } : day,
    ),
  }
}
