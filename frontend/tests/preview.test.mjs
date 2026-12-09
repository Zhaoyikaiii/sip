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
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const d = storage.read()
  storage.write({ ...d, records: [], settings: { ...d.settings, workStart: '08:00', intervalMinutes: 20 } })
}

test('preview keeps measured water, sip counts and cup levels independent', async t => {
  fresh(t)
  const initial = await api.getDashboard()
  await api.saveSettings({ ...initial.settings, cupSizeML: 500 })
  await api.setCupLevel(500)
  await api.logAmount('measured', 100)
  await api.logAmount('measured', 100)
  await api.logSips('one', 1)
  await api.logSips('two', 2)
  let d = await api.getDashboard()
  assert.equal(d.cup.remainingML, 400)
  assert.equal(d.cup.remainingML / d.settings.cupSizeML, 0.8)
  assert.equal(d.cup.unconfirmed, true)
  assert.equal(d.today.sips, 3)
  assert.equal(d.today.totalML, 100)
  await api.deleteIntake('two')
  t.mock.timers.setTime(at(8, 55) + 86400000)
  d = await api.getDashboard()
  assert.equal(d.today.sips, 0)
  assert.equal(d.week[5].sips, 1)
  assert.equal(d.cup.remainingML, 400)
  await api.setCupLevel(500)
  await api.deleteIntake('measured')
  d = await api.getDashboard()
  assert.deepEqual(d.cup, { remainingML: 500, unconfirmed: false })
  assert.equal(d.week[5].totalML, 0)
})

test('preview retains one existing slot, honors edits and skips missed meeting alerts', async t => {
  fresh(t)
  const m = { id: 'meeting', start: at(10, 0), end: at(11, 0), lead: 60, keepOne: true }
  await api.saveMeeting(m)
  let d = await api.getDashboard()
  assert.equal(d.status.nextAt, at(9, 15))
  t.mock.timers.setTime(at(9, 0))
  d = await api.getDashboard()
  assert.equal(d.status.mode, 'pre_meeting')
  assert.equal(d.status.nextAt, at(9, 15))
  t.mock.timers.setTime(at(9, 15))
  d = await api.getDashboard()
  assert.equal(d.status.nextAt, 0)
  assert.equal(d.meetings[0].sipSent, true)
  t.mock.timers.setTime(at(9, 35))
  await api.saveMeeting({ ...m, lead: 30 })
  assert.equal((await api.getDashboard()).status.nextAt, 0)
  t.mock.timers.setTime(at(10, 0))
  assert.equal((await api.getDashboard()).status.mode, 'meeting')
  await assert.rejects(api.sendTestReminder(), /meeting_quiet/)
  t.mock.timers.setTime(at(11, 4))
  await api.cancelMeeting(m.id)
  d = await api.getDashboard()
  assert.deepEqual(d.meetings, [])
  assert.equal(d.status.nextAt, at(11, 15))
  t.mock.timers.setTime(at(11, 26))
  assert.equal((await api.getDashboard()).status.nextAt, at(11, 35))
})
