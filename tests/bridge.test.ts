import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { createServer, type Socket } from 'node:net'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import test, { type TestContext } from 'node:test'
import { startLiveHost } from './live-host.js'
import { defaultScripts, installBridge, LiveBridge } from '../electron/bridge.js'
import type { Live } from '../shared/model.js'

const options = { timeout: 8000 }
const source = resolve('bridge/StudioLink')

async function folders(t: TestContext) {
  const temp = await mkdtemp(resolve('tests/.bridge-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const parent = join(temp, 'Remote Scripts')
  await mkdir(parent)
  return { temp, parent, target: join(parent, 'StudioLink') }
}

test('installation ciblée, clé individuelle privée, réinstallation identique sans écrasement', async (t) => {
  const { parent, target, temp } = await folders(t)
  const key = await installBridge(source, parent)
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.deepEqual((await readdir(target)).sort(), ['__init__.py', 'server.py', 'studio-link.key'])
  for (const name of ['__init__.py', 'server.py']) {
    assert.deepEqual(await readFile(join(target, name)), await readFile(join(source, name)))
  }
  const keyPath = join(target, 'studio-link.key')
  assert.equal(await readFile(keyPath, 'utf8'), key)
  if (process.platform !== 'win32') assert.equal((await stat(keyPath)).mode & 0o777, 0o600)
  await mkdir(join(target, '__pycache__'))
  assert.equal(await installBridge(source, parent), key)
  const second = join(temp, 'other', 'Remote Scripts')
  await mkdir(second, { recursive: true })
  assert.notEqual(await installBridge(source, second), key)
})

test('installation refusée hors Remote Scripts ou si les fichiers ont changé', async (t) => {
  const { parent, target, temp } = await folders(t)
  await assert.rejects(installBridge(source, temp), /Remote Scripts/)
  const key = await installBridge(source, parent)
  const script = join(target, 'server.py')
  await writeFile(script, '# personnalisation')
  await assert.rejects(installBridge(source, parent), /remplacé/)
  assert.equal(await readFile(script, 'utf8'), '# personnalisation')
  assert.equal(await readFile(join(target, 'studio-link.key'), 'utf8'), key)
})

test('installation refusée sur un lien de répertoire ou une clé corrompue', async (t) => {
  const { parent, target, temp } = await folders(t)
  const elsewhere = join(temp, 'ailleurs')
  await mkdir(elsewhere)
  await symlink(elsewhere, target, 'junction')
  await assert.rejects(installBridge(source, parent))
  assert.deepEqual(await readdir(elsewhere), [])
  const other = await folders(t)
  await installBridge(source, other.parent)
  const path = join(other.target, 'studio-link.key')
  await writeFile(path, 'invalide')
  await assert.rejects(installBridge(source, other.parent))
  assert.equal(await readFile(path, 'utf8'), 'invalide')
})

function next<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { resolve, promise }
}

async function fixture(t: TestContext, onConnect: (socket: Socket) => void) {
  const sockets = new Set<Socket>()
  const server = createServer((socket) => {
    sockets.add(socket)
    socket.on('error', () => {})
    socket.once('close', () => sockets.delete(socket))
    onConnect(socket)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    for (const socket of sockets) socket.destroy()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return address.port
}

const line = (value: object) => JSON.stringify(value) + '\n'
const key = randomBytes(32).toString('hex')
const hello = { type: 'hello', v: 1, nonce: randomBytes(32).toString('hex') }
const snapshot: Live = {
  name: 'Été',
  tempo: 120,
  playing: true,
  truncated: false,
  tracks: [
    {
      id: '0123456789abcdef',
      name: 'Batterie',
      volume: 0.1,
      mute: false,
      solo: false,
      color: '#00d6b0',
      pan: 0,
      writable: true,
    },
  ],
}

test('aucune information divulguée ni commande envoyée avant la preuve du serveur', options, async (t) => {
  const commands: string[] = []
  const issue = next<string>()
  const port = await fixture(t, (socket) => {
    socket.write(line(hello))
    createInterface({ input: socket }).on('line', (raw) => {
      commands.push(raw)
      socket.write(
        line({ type: 'ready', proof: '0'.repeat(64) }) + line({ type: 'snapshot', data: snapshot }),
      )
    })
  })
  const data: (Live | null)[] = []
  const client = new LiveBridge(key, (value) => data.push(value), issue.resolve, port)
  t.after(() => client.stop())
  await assert.rejects(client.volume('0123456789abcdef', 0.5))
  client.start()
  assert.match(await issue.promise, /Authentification/)
  await assert.rejects(client.volume('0123456789abcdef', 0.5))
  assert.deepEqual(data, [])
  assert.equal(commands.length, 1)
  assert.ok(!commands[0]!.includes(key))
  assert.equal(JSON.parse(commands[0]!).type, 'auth')
})

test('rejet des trames prématurées, surdimensionnées ou invalides', options, async (t) => {
  for (const bad of [line({ type: 'snapshot', data: snapshot }), 'x'.repeat(65537), '{oops\n']) {
    const port = await fixture(t, (socket) => socket.write(bad))
    const issue = next<string>()
    const received: (Live | null)[] = []
    const client = new LiveBridge(key, (data) => received.push(data), issue.resolve, port)
    t.after(() => client.stop())
    client.start()
    assert.match(await issue.promise, /invalide/)
    assert.deepEqual(received, [])
    client.stop()
  }
})

test('trames groupées et fragmentées, refus explicite et reconnexion sans rejeu', options, async (t) => {
  const received = next<Live>()
  const reconnected = next<Live>()
  const refreshed = { ...snapshot, tracks: [{ ...snapshot.tracks[0]!, id: 'b'.repeat(16) }] }
  const closed = next<string>()
  const dropped = next<void>()
  const messages: Array<{ type: string; id: string; value: number; seq: number; at: number }> = []
  let attempts = 0
  const port = await fixture(t, (socket) => {
    attempts++
    socket.write(line(hello))
    createInterface({ input: socket }).on('line', (raw) => {
      const command = JSON.parse(raw)
      if (command.type === 'auth') {
        const proof = createHmac('sha256', Buffer.from(key, 'hex'))
          .update(['server', hello.nonce, command.nonce].join(':'))
          .digest('hex')
        const data = attempts === 1 ? snapshot : refreshed
        const frames = Buffer.from(line({ type: 'ready', proof }) + line({ type: 'snapshot', data }))
        const split = frames.indexOf('É') + 1
        socket.write(frames.subarray(0, split))
        setTimeout(() => socket.write(frames.subarray(split)), 15)
      } else if (command.type === 'volume') {
        messages.push(command)
        if (messages.length === 1)
          socket.write(line({ type: 'result', seq: 1, ok: false, error: 'locked' }))
        else if (messages.length === 2) socket.end()
        else socket.write(line({ type: 'result', seq: command.seq, ok: true }))
      }
    })
  })
  const client = new LiveBridge(
    key,
    (data) => {
      if (!data) dropped.resolve()
      else if (attempts === 1) received.resolve(data)
      else reconnected.resolve(data)
    },
    closed.resolve,
    port,
  )
  t.after(() => client.stop())
  client.start()
  client.start()
  assert.deepEqual(await received.promise, snapshot)
  for (const value of [-1, 1.1, NaN, Infinity]) {
    await assert.rejects(client.volume('0123456789abcdef', value), /limites/)
  }
  await assert.rejects(client.volume('ffffffffffffffff', 0.5), /verrouillé/)
  await assert.rejects(client.volume('0123456789abcdef', 0.2), /verrouillé/)
  await assert.rejects(client.volume('0123456789abcdef', 0.3), /interrompue/)
  await Promise.all([closed.promise, dropped.promise])
  await assert.rejects(client.volume('0123456789abcdef', 0.5))
  assert.deepEqual(await reconnected.promise, refreshed)
  await assert.rejects(client.volume('0123456789abcdef', 0.5), /verrouillé/)
  await client.volume('b'.repeat(16), 0.6)
  client.stop()
  assert.equal(attempts, 2)
  assert.equal(messages.length, 3)
  const { at, ...command } = messages[2]!
  assert.ok(Number.isSafeInteger(at))
  assert.deepEqual(command, { type: 'volume', id: 'b'.repeat(16), value: 0.6, seq: 1 })
})

test(
  'interopérabilité TCP avec le serveur Python réel sur une session Live factice',
  options,
  async (t) => {
    const config = await startLiveHost(t)
    if (!config) return
    const ready = next<Live>()
    const changed = next<Live>()
    const issues: string[] = []
    const client = new LiveBridge(
      config.key,
      (data) => {
        if (!data) return
        if (data.tracks[0]?.volume === 0.125) changed.resolve(data)
        else ready.resolve(data)
      },
      (issue) => issues.push(issue),
      config.port,
    )
    t.after(() => client.stop())
    client.start()
    const before = await ready.promise
    assert.equal(before.name, 'Set de test')
    const track = before.tracks[0]!
    assert.equal(track.volume, 0.5)
    await client.volume(track.id, 0.125)
    const after = await changed.promise
    assert.equal(after.tracks[0]?.id, track.id)
    assert.deepEqual(after.tracks[1], before.tracks[1])
    client.stop()
    await assert.rejects(client.volume(track.id, 0.6))
    assert.deepEqual(issues, [])
  },
)

test('Installation rapide dans une bibliothèque locale existante uniquement', async (t) => {
  const { temp } = await folders(t)
  await assert.rejects(defaultScripts(temp))
  const path = join(temp, 'Ableton', 'User Library')
  await mkdir(path, { recursive: true })
  const scripts = await defaultScripts(temp)
  assert.equal(scripts, join(path, 'Remote Scripts'))
  const key = await installBridge(source, scripts)
  assert.equal(await installBridge(source, await defaultScripts(temp)), key)
  const sync = join(temp, 'OneDrive - collège')
  await mkdir(join(sync, 'Ableton', 'User Library'), { recursive: true })
  await assert.rejects(defaultScripts(sync))
})
