import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Session } from '../electron/session.js'
import { hostRoom, joinRoom, type Peer } from '../electron/lan.js'
import { studentMessage, type Frame, type State } from '../shared/model.js'
import { startLiveHost } from './live-host.js'

const ip = '127.0.0.1'
const options = { timeout: 16000 }

// JPEG minimal de test, 1 pixel gris. Aucun accès à l’écran de l’hôte.
const jpeg = Buffer.from(
  'ffd8ffdb004300' +
    '01'.repeat(64) +
    'ffc0000b080001000101011100' +
    'ffc400260001' +
    '00'.repeat(16) +
    '1001' +
    '00'.repeat(16) +
    'ffda0008010100003f003fffd9',
  'hex',
)

async function until(description: string, condition: () => boolean) {
  const limit = performance.now() + 5500
  while (!condition()) {
    if (performance.now() > limit) assert.fail('Délai dépassé : ' + description)
    await delay(10)
  }
}

async function setup(t: TestContext, bridgePort?: number) {
  const frames: Frame[] = []
  const teacher = new Session(
    () => {},
    (image) => frames.push(image),
    0,
  )
  t.after(() => teacher.leave())
  await teacher.act({ type: 'host', ip, room: 'Studio de test' })
  const states: State[] = []
  const student = new Session(
    (state) => states.push(state),
    () => {},
    teacher.portNumber,
    bridgePort,
  )
  t.after(() => student.leave())
  const station = () => teacher.state.stations[0]!
  const join = async () => {
    const code = teacher.state.code
    await student.act({ type: 'join', ip, code, name: 'Élève 01' })
    await until(
      'validation du professeur',
      () => student.state.phase === 'waiting' && teacher.state.pending.length === 1,
    )
    assert.notEqual(teacher.state.code, code)
    assert.equal(teacher.state.stations.length, 0)
    return teacher.state.pending[0]!.id
  }
  const admit = async (id: string) => {
    await teacher.act({ type: 'decide', id, accept: true })
    await until('ouverture de la séance', () => student.state.phase === 'connected' && station()?.id === id)
    assert.equal(station().name, 'Élève 01')
    assert.equal(station().screen, false)
    assert.equal(station().live, false)
    assert.equal(station().writable, false)
    assert.equal(station().help, 'none')
    assert.equal(station().data, null)
  }
  return { teacher, student, frames, states, station, join, admit }
}

test(
  'séance TLS : admission, aide, consentement écran, fin et réadmission sans droits',
  options,
  async (t) => {
    const { teacher, student, frames, station, join, admit } = await setup(t)
    const denied = await join()
    await assert.rejects(student.act({ type: 'help', enabled: true }))
    await assert.rejects(student.act({ type: 'screenReady' }))
    student.sendImage(jpeg)
    await teacher.act({ type: 'decide', id: denied, accept: false })
    await until('refus', () => student.state.phase === 'idle' && !teacher.state.pending.length)
    const id = await join()
    await admit(id)
    await assert.rejects(student.act({ type: 'live', enabled: true }))
    student.sendImage(jpeg)
    await student.act({ type: 'help', enabled: true })
    await until('demande d’aide', () => station()?.help === 'asked')
    assert.equal(frames.length, 0)
    await teacher.act({ type: 'seen', id })
    await until('accusé de réception', () => student.state.help === 'seen' && station()?.help === 'seen')
    await student.act({ type: 'help', enabled: false })
    await until('annulation', () => station()?.help === 'none')
    await teacher.act({ type: 'focus', id })
    await until('agrandissement', () => student.state.highQuality)
    assert.equal(station().screen, false)
    await student.act({ type: 'screenReady' })
    student.sendImage(jpeg)
    await until('image autorisée', () => frames.length === 1)
    assert.equal(station().screen, true)
    assert.equal(frames[0]?.id, id)
    assert.deepEqual(Buffer.from(frames[0]!.bytes), jpeg)
    await student.act({ type: 'screenOff' })
    student.sendImage(jpeg)
    await student.act({ type: 'help', enabled: true })
    await until('arrêt écran', () => !station()?.screen && station()?.help === 'asked')
    assert.equal(frames.length, 1)
    await student.act({ type: 'screenReady' })
    await until('reprise écran', () => station()?.screen)
    await teacher.act({ type: 'remove', id })
    await until('retrait du poste', () => student.state.phase === 'idle')
    assert.equal(student.state.screen, false)
    assert.equal(student.state.highQuality, false)
    assert.equal(student.state.expires, 0)
    assert.equal(teacher.state.focus, null)
    const nextId = await join()
    assert.notEqual(nextId, id)
    await admit(nextId)
    await teacher.act({ type: 'leave' })
    await until('fermeture de la salle', () => student.state.phase === 'idle')
    assert.equal(teacher.state.code, '')
    assert.equal(teacher.state.stations.length, 0)
  },
)

test(
  'séance TLS et Python : lecture, fader autorisé, révocation, rupture du bridge, arrêt local',
  options,
  async (t) => {
    const host = await startLiveHost(t)
    if (!host) return
    const { teacher, student, states, station, join, admit } = await setup(t, host.port)
    student.configure(host.key, false, false)
    const id = await join()
    await admit(id)
    await assert.rejects(student.act({ type: 'write', enabled: true }))
    await student.act({ type: 'live', enabled: true })
    await until('instantané Python', () => !!station()?.data)
    const track = station().data!.tracks[0]!
    assert.equal(track.volume, 0.5)
    assert.equal(station().writable, false)
    const volume = (value: number) => teacher.act({ type: 'volume', id, track: track.id, value })
    await teacher.act({ type: 'focus', id })
    await assert.rejects(volume(0.9))
    await teacher.act({ type: 'focus', id: null })
    await student.act({ type: 'write', enabled: true })
    await until('autorisation du fader', () => station()?.writable)
    assert.ok(student.state.writeUntil > Date.now())
    await assert.rejects(volume(0.9))
    await teacher.act({ type: 'focus', id })
    await volume(0.375)
    await until('relecture de la piste modifiée', () => station()?.data?.tracks[0]?.volume === 0.375)
    assert.equal(student.state.data?.tracks[0]?.volume, 0.375)
    await student.act({ type: 'write', enabled: false })
    // Une commande concurrente à la révocation doit échouer même avec le dernier droit connu.
    await assert.rejects(volume(0.8))
    await until('révocation', () => !station()?.writable && !student.state.writeUntil)
    await assert.rejects(volume(0.8))
    await until('nouvelle connexion en lecture', () => {
      const fresh = station()?.data?.tracks[0]
      return !!fresh && fresh.id !== track.id && fresh.volume === 0.375
    })
    await student.act({ type: 'write', enabled: true })
    await until('nouvelle autorisation', () => station()?.writable)
    await assert.rejects(volume(0.75)) // Ancien identifiant, malgré une nouvelle autorisation.
    await student.act({ type: 'screenReady' })
    await until('écran actif', () => station()?.screen)
    host.stop()
    await until('retrait automatique après rupture', () => !station()?.writable && station()?.data === null)
    assert.equal(student.state.writeUntil, 0)
    assert.equal(student.state.live, false)
    assert.equal(station().live, false)
    assert.equal(station().screen, true)
    await student.act({ type: 'stop' })
    await until('arrêt total sans déconnexion', () => !station()?.live && !station()?.screen)
    assert.equal(student.state.phase, 'connected')
    assert.equal(student.state.data, null)
    assert.ok(!JSON.stringify(states).includes(host.key))
    assert.ok(states.every((state) => !('grant' in state)))
    await student.act({ type: 'leave' })
    await until('départ de l’élève', () => teacher.state.stations.length === 0)
    assert.equal(student.state.installed, true)
    await admit(await join())
  },
)

test(
  'séance TLS : un pair admis qui envoie une image sans partage déclaré est déconnecté',
  options,
  async (t) => {
    const { teacher, frames } = await setup(t)
    let disconnected = false
    let sent = false
    const peer = joinRoom(
      ip,
      teacher.state.code,
      'Poste test',
      {
        onOpen: (peer) => {
          sent = peer.sendImage(jpeg)
        },
        onMessage: () => {},
        onClose: () => {
          disconnected = true
        },
      },
      teacher.portNumber,
    )
    t.after(() => peer.close())
    await until('demande d’admission', () => teacher.state.pending.length === 1)
    await teacher.act({ type: 'decide', id: teacher.state.pending[0]!.id, accept: true })
    await until('rejet de l’image', () => disconnected)
    assert.equal(sent, true)
    assert.equal(teacher.state.stations.length, 0)
    assert.equal(frames.length, 0)
  },
)

test(
  'décision locale de l’élève : refus des droits inventés et révoqués, même avec la piste courante',
  options,
  async (t) => {
    const host = await startLiveHost(t)
    if (!host) return
    let peer: Peer
    let grant: string | null = null
    let track = ''
    const results: boolean[] = []
    // Ce professeur de test parle directement au transport. Aucun blocage de l’UI ne protège l’élève ici.
    const teacher = await hostRoom(
      ip,
      {
        onCode() {},
        onPending: (p) => {
          teacher.accept(p.id)
        },
        onOpen: (p) => {
          peer = p
        },
        onClose() {},
        onMessage: (_, raw) => {
          const event = studentMessage.parse(raw)
          if (event.type === 'status') grant = event.grant
          if (event.type === 'live') track = event.data?.tracks[0]?.id ?? ''
          if (event.type === 'result') results.push(event.ok)
        },
      },
      0,
    )
    t.after(() => teacher.close())
    const student = new Session(
      () => {},
      () => {},
      teacher.port,
      host.port,
    )
    t.after(() => student.leave())
    student.configure(host.key, false, false)
    await student.act({ type: 'join', ip, code: teacher.code, name: 'Élève test' })
    await until('admission', () => student.state.phase === 'connected')
    await student.act({ type: 'live', enabled: true })
    await until('piste accessible en lecture', () => !!track)
    const send = async (claimed: string) => {
      const count = results.length
      const request = String(count).padStart(32, '0')
      assert.ok(peer.send({ type: 'volume', value: 0.1, grant: claimed, request, track }))
      await until('résultat du contrôle côté élève', () => results.length > count)
      assert.equal(results[count], false)
    }
    await send('0'.repeat(32))
    await student.act({ type: 'write', enabled: true })
    await until('premier droit', () => !!grant)
    const oldGrant = String(grant)
    const oldTrack = track
    await student.act({ type: 'write', enabled: false })
    await until('lecture avec un nouvel identifiant', () => !grant && !!track && track !== oldTrack)
    await student.act({ type: 'write', enabled: true })
    await until('second droit', () => !!grant && grant !== oldGrant)
    await send(oldGrant)
    assert.equal(student.state.data?.tracks[0]?.volume, 0.5)
    teacher.close()
    await until('coupure du professeur', () => student.state.phase === 'idle')
    assert.equal(student.state.writeUntil, 0)
    assert.equal(student.state.live, false)
    assert.equal(student.state.data, null)
  },
)

test('fin automatique, sans extension par le professeur distant', options, async (t) => {
  let peer: Peer
  const room = await hostRoom(
    ip,
    {
      onPending(p) {
        room.accept(p.id)
      },
      onCode() {},
      onOpen(p) {
        peer = p
      },
      onClose() {},
      onMessage() {},
    },
    0,
  )
  t.after(() => room.close())
  const pupil = new Session(
    () => {},
    () => {},
    room.port,
  )
  t.after(() => pupil.leave())
  await pupil.act({ type: 'join', ip, name: 'Test', code: room.code })
  await until('admis', () => pupil.state.phase === 'connected')
  await pupil.act({ type: 'screenReady' })
  peer!.send({ type: 'remaining', ms: 200 })
  peer!.send({ type: 'remaining', ms: 5400000 })
  await until('séance expirée', () => pupil.state.phase === 'idle')
  assert.equal(pupil.state.screen, false)
  assert.equal(pupil.state.expires, 0)
})

test(
  'après 5 minutes, perte du droit de toucher un fader et maintien de la consultation',
  options,
  async (t) => {
    const host = await startLiveHost(t)
    if (!host) return
    const { student, station, join, admit } = await setup(t, host.port)
    student.configure(host.key, false, false)
    await admit(await join())
    await student.act({ type: 'live', enabled: true })
    await until('Set disponible', () => !!station()?.data)
    t.mock.timers.enable({ apis: ['setTimeout'] })
    try {
      await student.act({ type: 'write', enabled: true })
      t.mock.timers.tick(299999)
      assert.ok(student.state.writeUntil > 0)
      t.mock.timers.tick(1)
      assert.equal(student.state.writeUntil, 0)
      assert.equal(student.state.live, true)
    } finally {
      t.mock.timers.reset()
    }
    await until('lecture seule restaurée', () => !!station()?.data && !station()?.writable)
  },
)

test(
  'assistance acceptée : la coupure des partages conserve le poste, la sélection et l’aide',
  options,
  async (t) => {
    const { teacher, student, station, join, admit, frames } = await setup(t)
    const id = await join()
    await admit(id)
    await teacher.act({ type: 'focus', id })
    await student.act({ type: 'screenReady' })
    student.sendImage(jpeg)
    await until('écran visible', () => frames.length === 1)
    await teacher.act({ type: 'requestSupport', id })
    await until('demande reçue', () => student.state.assistance === 'requested')
    // Même séquence que dans le processus principal, sans lancer de logiciel tiers.
    student.stop()
    await student.act({ type: 'support' })
    await until('assistance acceptée', () => station()?.assistance === 'ready')
    assert.equal(station().screen, false)
    assert.equal(station().live, false)
    assert.equal(station().writable, false)
    assert.equal(teacher.state.focus, id)
    assert.equal(station().id, id)
    assert.equal(student.state.phase, 'connected')
    await student.act({ type: 'help', enabled: true })
    await until('aide après acceptation', () => station()?.help === 'asked')
    await teacher.act({ type: 'seen', id })
    await until('réponse du professeur', () => student.state.help === 'seen')
    await student.act({ type: 'screenReady' })
    student.sendImage(jpeg)
    await until('nouveau partage volontaire', () => frames.length === 2)
    assert.equal(station().id, id)
  },
)

test('RustDesk ne cible que le poste autorisé et sélectionné sur le réseau privé', async () => {
  const { assistanceTarget } = await import('../electron/assistance.js')
  const { emptyState } = await import('../shared/model.js')
  const p = {
    id: 'id',
    ip: '192.168.10.31',
    name: 'PC',
    screen: false,
    live: false,
    help: 'none',
    data: null,
    assistance: 'ready',
    writable: false,
  } as const
  const room = {
    ...emptyState,
    phase: 'hosting' as const,
    focus: p.id,
    expires: Date.now() + 60000,
    stations: [p],
  }
  assert.equal(assistanceTarget(room).ip, p.ip)
  for (const ip of ['127.0.0.1', '8.8.8.8', '--password', '192.168.10.31:443'])
    assert.throws(() => assistanceTarget({ ...room, stations: [{ ...p, ip }] }))
  assert.throws(() => assistanceTarget({ ...room, focus: null }))
  assert.throws(() => assistanceTarget({ ...room, expires: 0 }))
  assert.throws(() => assistanceTarget({ ...room, stations: [{ ...p, assistance: 'declined' }] }))
})
