import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import test, { type TestContext } from 'node:test'
import { connect, createServer, type TLSSocket } from 'node:tls'
import { generate } from 'selfsigned'
import {
  hostRoom,
  isLanIp,
  joinRoom,
  lanAddresses,
  type Events,
  type Peer,
  type Room,
  type Teacher,
} from '../electron/lan.js'

const host = '127.0.0.1'
const options = { timeout: 8000 }

function next<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function callbacks(): Events {
  return {
    onOpen: () => assert.fail('Connexion inattendue'),
    onClose: () => {},
    onMessage: () => assert.fail('Message inattendu'),
    onImage: () => assert.fail('Image inattendue'),
  }
}

async function classroom(t: TestContext, overrides: Partial<Teacher> = {}) {
  const room = await hostRoom(
    host,
    {
      ...callbacks(),
      onPending: () => assert.fail('Demande inattendue'),
      onCode: () => {},
      ...overrides,
    },
    0,
  )
  t.after(() => room.close())
  return room
}

// A single, synthetically constructed 1×1 gray JPEG. The optional scan padding
// permits tests of transport pressure without recording any screen.
function picture(width = 1, height = 1, padding = 0) {
  function segment(marker: number, data: number[]) {
    return Buffer.from([255, marker, 0, data.length + 2, ...data])
  }
  return Buffer.concat([
    Buffer.from([255, 216]),
    segment(219, [0, ...Array(64).fill(1)]),
    segment(192, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 17, 0]),
    segment(196, [0, 1, ...Array(15).fill(0), 0]),
    segment(196, [16, 1, ...Array(15).fill(0), 0]),
    segment(218, [1, 1, 0, 0, 63, 0]),
    Buffer.alloc(padding),
    Buffer.from([63, 255, 217]),
  ])
}

test('LAN limité aux IPv4 privées et à la boucle locale explicite', options, async (t) => {
  for (const address of ['127.0.0.1', '10.0.20.1', '172.16.0.1', '172.31.0.1', '192.168.10.45'])
    assert.ok(isLanIp(address))
  for (const address of [
    '0.0.0.0',
    '::',
    '::ffff:127.0.0.1',
    '172.15.0.1',
    '172.32.0.1',
    '8.8.8.8',
    '127.1',
    '192.168.1.256',
    'localhost',
    '1.example',
    '012.0.0.1',
    '169.254.1.2',
  ]) {
    assert.equal(isLanIp(address), false)
    assert.throws(() => joinRoom(address, 'A'.repeat(16), 'PC', callbacks()), /IPv4/)
  }
  assert.ok(lanAddresses().every((ip) => isLanIp(ip) && ip !== host))
  const room = await classroom(t)
  const events = { ...callbacks(), onPending() {}, onCode() {} }
  await assert.rejects(hostRoom('0.0.0.0', events), /IPv4/)
  await assert.rejects(hostRoom(host, events, room.port), { code: 'EADDRINUSE' })
  for (const name of ['', ' \t ', 'x'.repeat(41), 'PC\u202edoc', 'PC\n02']) {
    assert.throws(() => joinRoom(host, room.code, name, callbacks()), /nom/)
  }
  for (const code of ['', 'O'.repeat(16), '1'.repeat(16), 'A'.repeat(17)]) {
    assert.throws(() => joinRoom(host, code, 'PC', callbacks()), /16/)
  }
  for (const port of [0, 443, 65536, 2000.1])
    assert.throws(() => joinRoom(host, room.code, 'PC', callbacks(), port), /Port/)
})

test('ancien code refusé et aucune rotation en cas d’échec', options, async (t) => {
  const seen: string[] = []
  const room = await classroom(t, { onCode: (code) => seen.push(code) })
  const before = room.code
  const after = room.rotate()
  assert.match(after, /^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$/)
  assert.notEqual(after, before)
  const closed = next<string>()
  joinRoom(
    host,
    before,
    'PC01',
    { ...callbacks(), onClose: (_, reason) => closed.resolve(reason) },
    room.port,
  )
  assert.match(await closed.promise, /code/)
  assert.equal(room.code, after)
  assert.deepEqual(seen, [after])
})

test('preuve du professeur obligatoire même si le serveur renvoie la preuve élève', options, async (t) => {
  const credentials = await generate(undefined, { keyType: 'ec', algorithm: 'sha256' })
  const sent: Buffer[] = []
  const server = createServer({ cert: credentials.cert, key: credentials.private }, (socket) => {
    socket.on('data', (bytes) => {
      sent.push(bytes)
      if (sent.length === 1) socket.write(Buffer.concat([Buffer.from([2]), bytes.subarray(1)]))
    })
  })
  server.listen(0, host)
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const closed = next<string>()
  const code = 'ABCDEFGHJKLMNPQR'
  const student = joinRoom(
    host,
    code,
    'Élève discret',
    {
      ...callbacks(),
      onClose: (_, reason) => closed.resolve(reason),
    },
    address.port,
  )
  t.after(() => student.close())
  assert.match(await closed.promise, /code/)
  const all = Buffer.concat(sent)
  assert.equal(all.length, 37)
  assert.equal(all.subarray(0, 5).toString('hex'), '0100000020')
  assert.equal(all.includes('Élève discret'), false)
  assert.equal(all.includes(code), false)
})

test('deux demandes concurrentes, un seul code consommé et refus explicite', options, async (t) => {
  const pending = next<Peer>()
  const removed = next<string>()
  const room = await classroom(t, { onPending: pending.resolve, onPendingClosed: removed.resolve })
  const code = room.code
  const attempts = ['PC01', 'PC02'].map((name) => {
    const ended = next<string>()
    joinRoom(host, code, name, { ...callbacks(), onClose: (_, why) => ended.resolve(why) }, room.port)
    return ended.promise
  })
  const peer = await pending.promise
  assert.notEqual(room.code, code)
  assert.equal(room.accept('absent'), false)
  room.reject(peer.id)
  assert.equal(await removed.promise, peer.id)
  assert.equal(room.accept(peer.id), false)
  const results = await Promise.all(attempts)
  assert.equal(results.filter((reason) => reason.includes('refusé')).length, 1)
  assert.equal(results.filter((reason) => reason.includes('code')).length, 1)
})

test(
  'autorisation explicite, JSON duplex, image unidirectionnelle et fermeture sans reprise',
  options,
  async (t) => {
    const pending = next<Peer>()
    const waiting = next<void>()
    const connected = next<Peer>()
    const received = next<unknown>()
    const returned = next<unknown>()
    const image = next<Buffer>()
    const closed = next<string>()
    let openings = 0
    const room = await classroom(t, {
      onPending: pending.resolve,
      onOpen: () => openings++,
      onMessage: (_, message) => received.resolve(message),
      onImage: (_, bytes) => image.resolve(bytes),
    })
    const peer = joinRoom(
      host,
      room.code.toLowerCase().replaceAll('-', ' '),
      '  E\u0301lève  ',
      {
        onWaiting: () => waiting.resolve(),
        onOpen: connected.resolve,
        onMessage: (_, message) => returned.resolve(message),
        onClose: (_, reason) => closed.resolve(reason),
      },
      room.port,
    )
    assert.equal(peer.send({ premature: true }), false)
    const [teacher] = await Promise.all([pending.promise, waiting.promise])
    assert.equal(teacher.name, 'Élève')
    assert.equal(teacher.ip, host)
    assert.equal(openings, 0)
    assert.equal(teacher.send({ premature: true }), false)
    assert.equal(peer.sendImage(picture()), false)
    assert.equal(room.accept(teacher.id), true)
    assert.equal(room.accept(teacher.id), false)
    assert.equal(await connected.promise, peer)
    assert.equal(openings, 1)
    assert.equal(teacher.sendImage(picture()), false)
    assert.equal(peer.send('A'.repeat(512 * 1024)), false)
    assert.equal(peer.send(1n), false)
    for (const bad of [Buffer.alloc(10), picture(3841), picture(3500, 3500), picture(1, 1, 2 ** 21)])
      assert.equal(peer.sendImage(bad), false)
    const payload = { data: 'été'.repeat(60000) }
    assert.ok(peer.send(payload))
    assert.deepEqual(await received.promise, payload)
    assert.ok(teacher.send({ ok: true }))
    assert.deepEqual(await returned.promise, { ok: true })
    assert.ok(peer.sendImage(picture()))
    const thumbnail = await image.promise
    assert.deepEqual(thumbnail, picture())
    assert.equal(thumbnail.buffer.byteLength, thumbnail.length)
    room.close()
    assert.equal(room.code, '')
    assert.equal(room.rotate(), '')
    assert.match(await closed.promise, /interrompue/)
    assert.equal(peer.send({ after: true }), false)
    assert.equal(teacher.send({ after: true }), false)
  },
)

test('abandon et expiration rendent une validation tardive inopérante', options, async (t) => {
  for (const cancel of [true, false]) {
    const pending = next<Peer>()
    const removed = next<string>()
    const room = await classroom(t, { onPending: pending.resolve, onPendingClosed: removed.resolve })
    const student = joinRoom(host, room.code, 'PC', callbacks(), room.port)
    const request = await pending.promise
    if (cancel) student.close()
    else {
      const delayed = performance.now() + 61_000
      const clock = t.mock.method(performance, 'now', () => delayed)
      assert.equal(room.accept(request.id), false)
      clock.mock.restore()
    }
    assert.equal(await removed.promise, request.id)
    assert.equal(room.accept(request.id), false)
    room.close()
  }
})

test('16 postes simultanés autorisés indépendamment sur le même serveur', options, async (t) => {
  const peers = new Set<string>()
  const room = await classroom(t, {
    onPending: (peer) => room.accept(peer.id),
    onOpen: (peer) => peers.add(peer.id),
    onClose: (peer) => peers.delete(peer.id),
    onMessage: (peer, value) => peer.send({ received: value, name: peer.name }),
  })
  const checks: Promise<void>[] = []
  for (let i = 1; i <= 16; i++) {
    const opened = next<Peer>()
    const result = next<unknown>()
    const name = 'PC ' + i
    joinRoom(
      host,
      room.code,
      name,
      {
        ...callbacks(),
        onOpen: opened.resolve,
        onMessage: (_, value) => result.resolve(value),
      },
      room.port,
    )
    const peer = await opened.promise
    assert.ok(peer.send(i))
    checks.push(result.promise.then((msg) => assert.deepEqual(msg, { received: i, name })))
  }
  await Promise.all(checks)
  assert.equal(peers.size, 16)
  room.close()
  assert.equal(peers.size, 0)
})

// A local test client for exercising the wire parser independently of the
// sender's guards. No third-party address or externally provided secret.
async function rawClient(t: TestContext, room: Room) {
  const socket = connect({ host, port: room.port, rejectUnauthorized: false })
  socket.on('error', () => {})
  t.after(() => {
    socket.destroy()
  })
  const closed = new Promise<void>((resolve) => socket.once('close', () => resolve()))
  await once(socket, 'secureConnect')
  assert.equal(socket.getProtocol(), 'TLSv1.3')
  socket.resume()
  return { socket, closed }
}

function identify(socket: TLSSocket, room: Room) {
  const binding = socket.exportKeyingMaterial(32, 'EXPORTER-Studio-Link-v1-student', Buffer.alloc(0))
  const signature = createHmac('sha256', room.code.replaceAll('-', '')).update(binding).digest()
  socket.write(Buffer.concat([Buffer.from([1, 0, 0, 0, 32]), signature, Buffer.from([3, 0, 0, 0, 1, 65])]))
}

test('une preuve valide pour une autre liaison TLS est inutilisable', options, async (t) => {
  const room = await classroom(t)
  const before = room.code
  const first = await rawClient(t, room)
  const second = await rawClient(t, room)
  const binding = first.socket.exportKeyingMaterial(32, 'EXPORTER-Studio-Link-v1-student', Buffer.alloc(0))
  const signature = createHmac('sha256', before.replaceAll('-', '')).update(binding).digest()
  second.socket.write(Buffer.concat([Buffer.from([1, 0, 0, 0, 32]), signature]))
  await second.closed
  assert.equal(room.code, before)
})

test(
  'un code de plus de cinq minutes reste invalide même si le minuteur est retardé',
  options,
  async (t) => {
    const room = await classroom(t)
    const before = room.code
    const later = performance.now() + 301_000
    const clock = t.mock.method(performance, 'now', () => later)
    const { socket, closed } = await rawClient(t, room)
    identify(socket, room)
    await closed
    clock.mock.restore()
    assert.notEqual(room.code, before)
  },
)

test(
  'refus de TLS 1.2 et des messages anticipés, sans toucher au code du professeur',
  options,
  async (t) => {
    const room = await classroom(t)
    const original = room.code
    const old = connect({ host, port: room.port, maxVersion: 'TLSv1.2', rejectUnauthorized: false })
    t.after(() => {
      old.destroy()
    })
    await assert.rejects(once(old, 'secureConnect'))
    const { socket, closed } = await rawClient(t, room)
    socket.write(Buffer.from([8, 0, 0, 0, 2, 123, 125]))
    await closed
    assert.equal(room.code, original)
  },
)

test(
  'déconnexion des trames hors limites, de l’UTF-8 corrompu et des JPEG trop grands',
  options,
  async (t) => {
    for (const frame of [
      Buffer.from([8, 0, 8, 0, 1]),
      Buffer.from([9, 0, 32, 0, 1]),
      Buffer.from([8, 0, 0, 0, 3, 34, 255, 34]),
      Buffer.from([8, 0, 0, 0, 1, 123]),
      Buffer.from([6, 0, 0, 0, 0]),
      Buffer.concat([Buffer.from([9, 0, 0, 0, picture().length]), picture(3841)]),
    ]) {
      const open = next<Peer>()
      const room = await classroom(t, { onPending: (peer) => room.accept(peer.id), onOpen: open.resolve })
      const { socket, closed } = await rawClient(t, room)
      identify(socket, room)
      await open.promise
      socket.write(frame.subarray(0, 2))
      socket.write(frame.subarray(2))
      await closed
      room.close()
    }
  },
)

test('limitation du débit de messages et abandon des images en excès', options, async (t) => {
  let count = 0
  const open = next<Peer>()
  const room = await classroom(t, {
    onPending: (peer) => room.accept(peer.id),
    onOpen: open.resolve,
    onMessage: () => count++,
  })
  const { socket, closed } = await rawClient(t, room)
  identify(socket, room)
  await open.promise
  socket.write(Buffer.concat(Array(500).fill(Buffer.from([8, 0, 0, 0, 2, 123, 125]))))
  await closed
  assert.ok(count > 0 && count < 500)
  room.close()

  const student = next<Peer>()
  const control = next<unknown>()
  const receiver = await classroom(t, {
    onPending: (peer) => receiver.accept(peer.id),
    onOpen() {},
    onImage() {},
    onMessage: (_, message) => control.resolve(message),
  })
  joinRoom(host, receiver.code, 'PC', { ...callbacks(), onOpen: student.resolve }, receiver.port)
  const sender = await student.promise
  const large = picture(1, 1, 1024 * 1024)
  const attempts = Array.from({ length: 64 }, () => sender.sendImage(large))
  assert.ok(attempts.includes(true) && attempts.includes(false))
  assert.ok(sender.send({ help: true }))
  assert.deepEqual(await control.promise, { help: true })
  receiver.close()
})

test('coupure si les signaux de présence cessent après validation', options, async (t) => {
  const open = next<Peer>()
  const room = await classroom(t, { onPending: (peer) => room.accept(peer.id), onOpen: open.resolve })
  const { socket, closed } = await rawClient(t, room)
  identify(socket, room)
  await open.promise
  const delayed = performance.now() + 11_000
  const clock = t.mock.method(performance, 'now', () => delayed)
  await closed
  clock.mock.restore()
})
