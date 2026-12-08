import { useEffect } from 'react'
import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey, getDashboard, intakeID, native, onChange } from '../api/client'
import type { Dashboard, IntakeLog } from '../api/generated'
import { project, type Edit } from '../lib/projection'
import { useUI } from '../store/uiStore'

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
        ? api.logIntake(edit.record.id, edit.record.half)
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

  const testAlertMutation = useMutation({
    mutationFn: () => api.sendTestReminder(),
    onSuccess: () => {
      const current = client.getQueryData<Dashboard>(dashboardKey)
      if (!native && current) {
        const remainingML = Math.max(0, current.settings.dailyGoalML - current.today.totalML)
        const remainingCups =
          remainingML > 0 ? Math.ceil(remainingML / current.settings.cupSizeML) : 0
        notify({
          key: 'testPreview',
          remainingML,
          remainingCups,
          goalMet: remainingML === 0,
        })
      } else {
        notify({ key: 'testAlertSent' })
      }
    },
    onError: (error) => {
      console.error(error)
      notify({ key: 'testAlertFailed' })
    },
  })

  const pending = useMutationState({
    filters: { mutationKey: intakeKey, status: 'pending' },
    select: (m) => m.state.variables as Edit,
  })
  const data = query.data && project(query.data, pending)

  const drink = (half: boolean) => {
    if (!data) return
    const s = data.settings
    mutation.mutate({
      kind: 'add',
      record: {
        id: intakeID(),
        at: Date.now(),
        half,
        cupName: s.cupName,
        amountML: half ? Math.ceil(s.cupSizeML / 2) : s.cupSizeML,
      },
    })
  }

  const remove = (id: string) => {
    const { toast, dismiss } = useUI.getState()
    if (toast?.key === 'logged' && toast.undo === id) dismiss()
    mutation.mutate({ kind: 'delete', id })
  }

  const setDND = (minutes: number) => dndMutation.mutate(minutes)
  const testAlert = () => testAlertMutation.mutate()

  return {
    data,
    drink,
    remove,
    setDND,
    testAlert,
    testingAlert: testAlertMutation.isPending,
    query,
  }
}
