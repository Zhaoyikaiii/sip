import { isMyGo } from 'mygo-runtime'
import { Hydration, events, type State } from './generated'
import { preview } from './preview'
import { subscribePreview } from './previewStorage'

export const dashboardKey = ['dashboard'] as const
export const updateKey = ['updater'] as const
export const settingsWriteScope = { id: 'settings-writes' }

export const native = isMyGo()
export const api = native ? Hydration : preview

export function getDashboard(signal?: AbortSignal) {
  return native ? Hydration.getDashboard.with({ signal })() : preview.getDashboard()
}

export function onChange(listener: () => void) {
  return native ? events.sipChanged.on(listener) : subscribePreview(listener)
}

export function onUpdateState(listener: (state: State) => void) {
  return native ? events.sipUpdateState.on(listener) : () => {}
}

export function intakeID() {
  // WebViews using a custom URL scheme do not all expose randomUUID.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
