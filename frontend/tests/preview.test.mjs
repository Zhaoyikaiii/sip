import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server, api, storage
const stored = new Map()
const at = (h, m) => new Date(2026, 11, 9, h, m).getTime()

before(async () => {
  server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null } })
  const module = await server.ssrLoadModule('/src/api/preview.ts')
  api = module.preview
  storage = await server.ssrLoadModule('/src/api/previewStorage.ts')
})
after(async () => { await server?.close() })

function fresh(t) {
  stored.clear()
  t.mock.timers.enable({ apis: ['Date'], now: at(8, 55) })
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const d = storage.read()
  storage.write({
    ...d,
    records: [],
    meetings: [],
    remainingML: d.settings.cupSizeML,
    settings: { ...d.settings, workStart: '08:00', intervalMinutes: 20, preMeetingMinutes: 15 },
  })
}

test('preview counts sips toward daily total and updates cup level smoothly', async (t) => {
  fresh(t)
  const initial = await api.getDashboard()
  assert.equal(initial.cup.remainingML, 350)

  await api.logDrink('s1', 'sip', 0)
  await api.logDrink('s2', 'sip', 100)
  let d = await api.getDashboard()
  assert.equal(d.today.totalML, 150)
  assert.equal(d.cup.remainingML, 200)

  await api.logDrink('c1', 'custom', 200)
  d = await api.getDashboard()
  assert.equal(d.today.totalML, 350)
  assert.equal(d.today.cups, 1)
  assert.equal(d.cup.remainingML, 0)

  // Drinking from empty cup implicitly refills before deducting.
  await api.logDrink('s3', 'sip', 0)
  d = await api.getDashboard()
  assert.equal(d.cup.remainingML, 300)
  assert.equal(d.today.totalML, 400)

  await api.deleteIntake('s3')
  d = await api.getDashboard()
  assert.equal(d.cup.remainingML, 350)
  assert.equal(d.today.totalML, 350)
})

test('preview sends one pre-meeting nudge, mutes meeting, and resumes cleanly', async (t) => {
  fresh(t)
  const m = { id: 'standup', title: 'Standup', start: at(10, 0), end: at(11, 0) }
  await api.saveMeeting(m)

  t.mock.timers.setTime(at(9, 45))
  let d = await api.getDashboard()
  assert.equal(d.status.mode, 'pre_meeting')
  assert.equal(d.meetings[0].reminded, true)
  assert.equal(d.status.nextAt, 0)

  t.mock.timers.setTime(at(10, 15))
  d = await api.getDashboard()
  assert.equal(d.status.mode, 'meeting')
  assert.equal(d.status.nextAt, 0)

  // Ending meeting early resumes without dumping a backlog alert.
  await api.deleteMeeting(m.id)
  d = await api.getDashboard()
  assert.equal(d.meetings.length, 0)
  assert.equal(d.status.mode, 'active')
  assert.equal(d.status.nextAt, at(10, 35))
})

test('preview focus timer silences hydration, completes into break, and tracks stats', async (t) => {
  fresh(t)
  const d0 = storage.read()
  storage.write({ ...d0, focusSessions: [] })

  await api.startFocus(25, 'Ship pomodoro')
  let d = await api.getDashboard()
  assert.equal(d.focus.phase, 'focus')
  assert.equal(d.focus.status, 'running')
  assert.equal(d.status.mode, 'focus')

  // Advance 25 minutes -> completes focus, records stats, starts short break.
  t.mock.timers.setTime(at(9, 20))
  d = await api.getDashboard()
  assert.equal(d.focus.phase, 'short_break')
  assert.equal(d.focus.status, 'running')
  assert.equal(d.focusStats.todayCount, 1)
  assert.equal(d.focusStats.todayMinutes, 25)
  assert.equal(d.focusStats.todaySessions[0].label, 'Ship pomodoro')

  await api.logDrink('f-water', 'cup', 0)
  d = await api.getDashboard()
  const todayHeat = d.heatmap[d.heatmap.length - 1]
  assert.equal(todayHeat.date, d.today.date)
  assert.equal(todayHeat.waterML, 350)
  assert.equal(todayHeat.focusCount, 1)
  assert.equal(todayHeat.focusMinutes, 25)

  // Skip break -> returns to idle cycle 2.
  await api.skipFocusPhase()
  d = await api.getDashboard()
  assert.equal(d.focus.phase, 'idle')
  assert.equal(d.focus.cycle, 2)
})
