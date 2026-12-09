import type { Dashboard, IntakeLog } from '../api/generated'
import { localDay } from './format'

export type Edit = { kind: 'add'; record: IntakeLog } | { kind: 'delete'; id: string }

// Project pending writes over the latest server read. A tray event or a refetch
// arriving between two fast taps cannot erase or double-count an optimistic cup.
export function project(data: Dashboard, edits: Edit[]): Dashboard {
  if (!edits.length) return data
  const records = new Map(data.records.map((r) => [r.id, r]))
  for (const edit of edits) {
    if (edit.kind === 'delete') records.delete(edit.id)
    else if (
      !records.has(edit.record.id) &&
      localDay(new Date(edit.record.at)) === data.today.date
    ) {
      records.set(edit.record.id, edit.record)
    }
  }
  const list = [...records.values()].sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
  const totalML = list.reduce((sum, r) => sum + r.amountML, 0)
  const cups = list.reduce((sum, r) => sum + (r.sips ? 0 : r.customCups || (r.half ? 0.5 : 1)), 0)
  const sips = list.reduce((sum, r) => sum + r.sips, 0)
  const today = {
    ...data.today,
    totalML,
    cups,
    sips,
    percent: Math.floor((totalML * 100) / data.settings.dailyGoalML),
  }
  return {
    ...data,
    records: list,
    today,
    week: data.week.map((day) => (day.date === today.date ? { ...day, totalML, cups, sips } : day)),
  }
}
