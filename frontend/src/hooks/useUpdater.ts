import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, onUpdateState, updateKey } from '../api/client'
import type { State } from '../api/generated'

export function useUpdater() {
  const client = useQueryClient()

  const query = useQuery({
    queryKey: updateKey,
    queryFn: () => api.getUpdateState(),
    staleTime: Infinity,
  })

  useEffect(
    () =>
      onUpdateState((next: State) => {
        client.setQueryData<State>(updateKey, next)
      }),
    [client],
  )

  const checkMutation = useMutation({
    mutationFn: () => api.checkForUpdates(),
    onSuccess: (next) => {
      client.setQueryData<State>(updateKey, next)
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: updateKey })
    },
  })

  const installMutation = useMutation({
    mutationFn: (tag: string) => api.installUpdate(tag),
    onSuccess: (next) => {
      client.setQueryData<State>(updateKey, next)
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: updateKey })
    },
  })

  const restartMutation = useMutation({
    mutationFn: () => api.restartToUpdate(),
  })

  const openReleaseMutation = useMutation({
    mutationFn: (tag: string) => api.openReleasePage(tag),
  })

  const state = query.data
  const hasUpdate =
    state?.phase === 'available' ||
    state?.phase === 'ready' ||
    Boolean(state?.latest?.isNewer)

  return {
    state,
    hasUpdate,
    checking: checkMutation.isPending || state?.phase === 'checking',
    installing:
      installMutation.isPending ||
      state?.phase === 'downloading' ||
      state?.phase === 'installing',
    check: () => checkMutation.mutate(),
    install: (tag = '') => installMutation.mutate(tag),
    restart: () => restartMutation.mutate(),
    openRelease: (tag = '') => openReleaseMutation.mutate(tag),
  }
}
