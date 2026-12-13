import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Session } from '../electron/session.js'
import { beacon, identify, lesson, type Roster, type Vault } from '../electron/classroom.js'
const ip = '127.0.0.1'
function vault(): Vault {
  let list: Roster = []
  return {
    read: () => list,
    save: (next) => {
      list = next
    },
  }
}
async function wait(check: () => boolean) {
  for (let i = 0; i < 350; i++) {
    if (check()) return
    await delay(15)
  }
  assert.fail('Délai dépassé')
}
test('Annonce liée au professeur, à son adresse et à la séance', () => {
  const key = 'ab'.repeat(32),
    id = lesson(),
    frame = beacon(ip, id, key)
  assert.equal(identify(frame, ip, key), id)
  assert.equal(identify(frame, '192.168.1.3', key), undefined)
  assert.equal(identify(frame, ip, 'cd'.repeat(32)), undefined)
  frame[12] = 0
  assert.equal(identify(frame, ip, key), undefined)
})
test('Appairage bilatéral puis nouvelle séance sans saisie et sans partage', async (t) => {
  let frame = Buffer.alloc(0) as Buffer
  const teacher = new Session(
    () => {},
    () => {},
    0,
    39171,
    (ip, id, list) => {
      frame = beacon(ip, id, list[0]!.key)
      return () => {}
    },
  )
  teacher.vault = vault()
  const pupil = vault()
  const host = (mode: 'manual' | 'auto' | 'setup') => teacher.act({ type: 'host', ip, room: '6e', mode })
  const boot = () => {
    const app = new Session(
      () => {},
      () => {},
      teacher.portNumber,
    )
    app.vault = pupil
    t.after(() => app.leave())
    return app
  }
  t.after(() => teacher.leave())
  for (const mode of ['manual', 'setup'] as const) {
    await host(mode)
    const pc = boot()
    await pc.act({ type: 'join', ip, name: 'PC 07', code: teacher.state.code, remember: true })
    await wait(() => !!teacher.state.pending.length)
    await teacher.act({ type: 'decide', id: teacher.state.pending[0]!.id, accept: true })
    await wait(() => !!pc.state.notice)
    assert.equal(pupil.read().length, mode === 'setup' ? 1 : 0)
    pc.leave()
    teacher.leave()
  }
  assert.deepEqual(pupil.read(), teacher.vault.read())
  assert.ok(!JSON.stringify(teacher.state).includes(pupil.read()[0]!.key))
  await host('auto')
  const pc = boot()
  pc.listening = false
  pc.discover(frame, ip)
  assert.equal(pc.state.phase, 'idle')
  pc.listening = true
  pc.discover(frame, ip)
  await wait(() => pc.state.phase === 'connected')
  assert.equal(teacher.state.pending.length, 0)
  const station = teacher.state.stations[0]!
  assert.equal(station.name, 'PC 07')
  assert.equal(station.screen || station.live || station.writable, false)
  await pc.act({ type: 'help', enabled: true })
  await wait(() => teacher.state.stations[0]?.help === 'asked')
  await teacher.act({ type: 'remove', id: station.id })
  await wait(() => pc.state.phase === 'idle')
  const restart = boot()
  restart.discover(frame, ip)
  await wait(() => restart.state.phase === 'idle')
  assert.equal(teacher.state.stations.length, 0)
  await restart.act({ type: 'unpair' })
  assert.equal(pupil.read().length, 0)
})
