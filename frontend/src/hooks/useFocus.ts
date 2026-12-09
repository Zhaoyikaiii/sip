import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, dashboardKey } from '../api/client'
import type { Dashboard, FocusState } from '../api/generated'
import { useUI } from '../store/uiStore'

export function formatTimerClock(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function useFocus(focus: FocusState) {
  const client = useQueryClient()
  const notify = useUI((s) => s.notify)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const syncedZeroEndsAt = useRef<number>(0)

  const running = focus.status === 'running' && focus.endsAt > 0

  useEffect(() => {
    if (!running) return
    setNowMs(Date.now())
    const id = setInterval(() => setNowMs(Date.now()), 250)
    return () => clearInterval(id)
  }, [running, focus.endsAt])

  const remainingSec = running
    ? Math.max(0, Math.ceil((focus.endsAt - nowMs) / 1000))
    : Math.max(0, focus.remainingSec)

  // Refetch right as a running countdown reaches 0 so preview & native stay in sync immediately.
  useEffect(() => {
    if (running && remainingSec === 0 && syncedZeroEndsAt.current !== focus.endsAt) {
      syncedZeroEndsAt.current = focus.endsAt
      const timer = setTimeout(() => {
        void client.invalidateQueries({ queryKey: dashboardKey })
      }, 120)
      return () => clearTimeout(timer)
    }
  }, [running, remainingSec, focus.endsAt, client])

  const applyFocusState = (next: FocusState) => {
    client.setQueryData<Dashboard>(dashboardKey, (cur) => (cur ? { ...cur, focus: next } : cur))
  }

  const startMutation = useMutation({
    mutationFn: ({ minutes, label }: { minutes: number; label: string }) =>
      api.startFocus(minutes, label),
    onSuccess: (next) => {
      applyFocusState(next)
      notify({ key: 'focusStarted' })
    },
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const breakMutation = useMutation({
    mutationFn: (kind: string) => api.startBreak(kind),
    onSuccess: (next) => applyFocusState(next),
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const pauseMutation = useMutation({
    mutationFn: () => api.pauseFocus(),
    onSuccess: (next) => applyFocusState(next),
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const resumeMutation = useMutation({
    mutationFn: () => api.resumeFocus(),
    onSuccess: (next) => applyFocusState(next),
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const resetMutation = useMutation({
    mutationFn: () => api.resetFocus(),
    onSuccess: (next) => {
      applyFocusState(next)
      notify({ key: 'focusResetDone' })
    },
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const skipMutation = useMutation({
    mutationFn: () => api.skipFocusPhase(),
    onSuccess: (next) => applyFocusState(next),
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const presetMutation = useMutation({
    mutationFn: (minutes: number) => api.setFocusMinutes(minutes),
    onSuccess: (next, minutes) => {
      client.setQueryData<Dashboard>(dashboardKey, (cur) =>
        cur ? { ...cur, focus: next, settings: { ...cur.settings, focusMinutes: minutes } } : cur,
      )
    },
    onError: () => notify({ key: 'saveFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const deleteSessionMutation = useMutation({
    mutationFn: (id: string) => api.deleteFocusSession(id),
    onSuccess: () => notify({ key: 'focusSessionDeleted' }),
    onError: () => notify({ key: 'deleteFailed' }),
    onSettled: () => client.invalidateQueries({ queryKey: dashboardKey }),
  })

  const busy =
    startMutation.isPending ||
    breakMutation.isPending ||
    pauseMutation.isPending ||
    resumeMutation.isPending ||
    resetMutation.isPending ||
    skipMutation.isPending

  const durationSec = Math.max(1, focus.durationSec)
  const progress =
    focus.status === 'idle' ? 0 : Math.min(100, Math.max(0, ((durationSec - remainingSec) / durationSec) * 100))

  return {
    remainingSec,
    progress,
    busy,
    start: (minutes = 0, label = '') => startMutation.mutate({ minutes, label }),
    startBreak: (kind: 'short_break' | 'long_break' = 'short_break') => breakMutation.mutate(kind),
    pause: () => pauseMutation.mutate(),
    resume: () => resumeMutation.mutate(),
    reset: () => resetMutation.mutate(),
    skip: () => skipMutation.mutate(),
    setMinutes: (minutes: number) => presetMutation.mutate(minutes),
    deleteSession: (id: string) => deleteSessionMutation.mutate(id),
  }
}
