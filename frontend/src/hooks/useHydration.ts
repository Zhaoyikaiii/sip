import { useEffect } from 'react'
import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey, getDashboard, intakeID, native, onChange } from '../api/client'
import type { Dashboard, IntakeLog } from '../api/generated'
import { project, type Edit } from '../lib/projection'
import { useUI } from '../store/uiStore'

export type DrinkKind = 'sip' | 'half' | 'cup' | 'custom'

const intakeKey = ['intake'] as const

export function useHydration() {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: dashboardKey,
    queryFn: ({ signal }) => getDashboard(signal),
    refetchInterval: native ? false : 15000,
  })
  useEffect(
    () =>
      onChange(() => {
        void client.invalidateQueries({ queryKey: dashboardKey })
      }),
    [client],
  )
  const notify = useUI((s) => s.notify)

  const mutation = useMutation({
    mutationKey: intakeKey,
    scope: { id: 'intake-writes' },
    mutationFn: (edit: Edit): Promise<IntakeLog | void> =>
      edit.kind === 'add'
        ? api.logDrink(edit.record.id, edit.record.kind, edit.record.amountML)
        : api.deleteIntake(edit.id),
    onSuccess: (result, edit) => {
      const committed: Edit = result ? { kind: 'add', record: result } : edit
      client.setQueryData<Dashboard>(
        dashboardKey,
        (current) => current && project(current, [committed]),
      )
      if (result) notify({ key: 'logged', amount: result.amountML, undo: result.id })
    },
    onError: (error, edit) => {
      console.error(error)
      notify({ key: edit.kind === 'add' ? 'logFailed' : 'deleteFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const dndMutation = useMutation({
    mutationFn: (minutes: number) => api.setDoNotDisturb(minutes),
    onSuccess: (_, minutes) => {
      notify({ key: minutes === 0 ? 'dndResumed' : 'dndUpdated' })
    },
    onError: (error) => {
      console.error(error)
      notify({ key: 'dndFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const quickMeetingMutation = useMutation({
    mutationFn: (action: { kind: 'start'; minutes: number } | { kind: 'end'; id: string }) => {
      if (action.kind === 'end') return api.deleteMeeting(action.id)
      const now = Date.now()
      return api.saveMeeting({
        id: intakeID(),
        start: now,
        end: now + action.minutes * 60_000,
      })
    },
    onSuccess: (_, action) => {
      notify({ key: action.kind === 'start' ? 'meetingStarted' : 'meetingEnded' })
    },
    onError: (error) => {
      console.error(error)
      notify({ key: 'saveFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const refillMutation = useMutation({
    scope: { id: 'intake-writes' },
    mutationFn: (capacity: number) => api.setCupLevel(capacity),
    onSuccess: (_, capacity) => {
      client.setQueryData<Dashboard>(
        dashboardKey,
        (current) => current && { ...current, cup: { remainingML: capacity } },
      )
      notify({ key: 'cupRefilled' })
    },
    onError: (error) => {
      console.error(error)
      notify({ key: 'saveFailed' })
    },
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const pending = useMutationState({
    filters: { mutationKey: intakeKey, status: 'pending' },
    select: (m) => m.state.variables as Edit,
  })
  const data = query.data && project(query.data, pending)

  const drink = (kind: DrinkKind, amountML = 0) => {
    if (!data) return
    const s = data.settings
    let resolved = amountML
    if (kind === 'sip') {
      resolved = amountML > 0 ? amountML : s.sipSizeML
      const sipsCount = Math.max(1, Math.round(resolved / s.sipSizeML))
      useUI.getState().bumpSipCombo(sipsCount, resolved)
    } else if (kind === 'half') {
      resolved = Math.ceil(s.cupSizeML / 2)
    } else if (kind === 'cup') {
      resolved = s.cupSizeML
    }
    mutation.mutate({
      kind: 'add',
      record: {
        id: intakeID(),
        at: Date.now(),
        cupName: s.cupName,
        kind,
        amountML: resolved,
      },
    })
  }

  const remove = (id: string) => {
    const { toast, dismiss, clearSipCombo } = useUI.getState()
    if (toast?.key === 'logged' && toast.undo === id) dismiss()
    clearSipCombo()
    mutation.mutate({ kind: 'delete', id })
  }

  const setDND = (minutes: number) => dndMutation.mutate(minutes)
  const startMeeting = (minutes: number) => quickMeetingMutation.mutate({ kind: 'start', minutes })
  const endMeeting = (id: string) => quickMeetingMutation.mutate({ kind: 'end', id })
  const refill = () => {
    if (!data || refillMutation.isPending) return
    if (data.cup.remainingML >= data.settings.cupSizeML) return
    refillMutation.mutate(data.settings.cupSizeML)
  }

  return {
    data,
    drink,
    remove,
    refill,
    refilling: refillMutation.isPending,
    setDND,
    startMeeting,
    endMeeting,
    query,
  }
}
