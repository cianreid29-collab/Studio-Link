import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { once } from 'node:events'
import { isIPv4, type Socket } from 'node:net'
import { networkInterfaces } from 'node:os'
import { connect, createServer, type TLSSocket } from 'node:tls'
import { generate } from 'selfsigned'

export const LAN_PORT = 47381

export interface Peer {
  pairingKey?: () => string
  trustedName?: string
  readonly id: string
  readonly ip: string
  readonly name: string
  send(data: unknown): boolean
  sendImage(jpeg: Uint8Array): boolean
  close(): void
}
export interface Events {
  onWaiting?(): void
  onOpen(peer: Peer): void
  onMessage(peer: Peer, data: unknown): void
  onImage?(peer: Peer, jpeg: Buffer): void
  onClose(peer: Peer, reason: string): void
}
export interface Teacher extends Events {
  tickets?: Map<string, string>
  onPending(peer: Peer): void
  onPendingClosed?(id: string): void
  onCode(code: string): void
  onError?(message: string): void
}
export interface Room {
  readonly code: string
  readonly port: number
  accept(id: string): boolean
  reject(id: string): void
  rotate(): string
  close(): void
}

export function isLanIp(host: string): boolean {
  if (!isIPv4(host)) return false
  const [a, b = 0] = host.split('.').map(Number)
  return host === '127.0.0.1' || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export function lanAddresses(): string[] {
  return [
    ...new Set(
      Object.values(networkInterfaces()).flatMap((entries) =>
        (entries ?? [])
          .filter((e) => e.family === 'IPv4' && !e.internal && isLanIp(e.address))
          .map((e) => e.address),
      ),
    ),
  ]
}

function checkAddress(host: string, port: number, serving: boolean) {
  if (!isLanIp(host) || (serving && host !== '127.0.0.1' && !lanAddresses().includes(host)))
    throw new Error('Choisissez une adresse IPv4 privée du réseau local.')
  if (!(serving && port === 0) && (!Number.isInteger(port) || port < 1024 || port > 65535))
    throw new Error('Port incorrect.')
}

// Exactly 32 symbols. Each byte contributes five independent random bits.
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export function newCode() {
  const groups = Array.from({ length: 4 }, () =>
    Array.from(randomBytes(4), (n) => alphabet[n & 31]).join(''),
  )
  return groups.join('-')
}

function normalizeCode(raw: string): string {
  const code = raw.replace(/[ -]/g, '').toUpperCase()
  if (code.length !== 16 || [...code].some((c) => !alphabet.includes(c)))
    throw new Error('Le code comporte 16 caractères, sans 0, 1, I ou O.')
  return code
}

function nameOf(raw: string): string {
  const name = raw.trim().normalize('NFC')
  if (!name || [...name].length > 40 || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name))
    throw new Error('Choisissez un nom de poste de 1 à 40 caractères lisibles.')
  return name
}

// A proof must never be reusable across roles, TLS sessions or protocol versions.
// Neither the code nor a reusable digest of it crosses the wire.
function proof(socket: TLSSocket, code: string, role: 'teacher' | 'student') {
  try {
    const binding = socket.exportKeyingMaterial(32, 'EXPORTER-Studio-Link-v1-' + role, Buffer.alloc(0))
    return createHmac('sha256', code).update(binding).digest()
  } catch {
    // The TLS session may have been destroyed by the peer.
    return undefined
  }
}

const KiB = 1024
const MiB = KiB * KiB
const maxJson = 512 * KiB
const maxImage = 2 * MiB
const kinds = {
  student: 1,
  teacher: 2,
  name: 3,
  waiting: 4,
  accepted: 5,
  refused: 6,
  pulse: 7,
  data: 8,
  image: 9,
} as const

// Only the common 8-bit JPEG encodings produced by screen capture. Bound the
// decoded size before the image reaches Chromium, even for compressed inputs.
function boundedJpeg(bytes: Buffer) {
  if (
    bytes.length < 4 ||
    bytes.readUInt16BE() !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return false
  let frame = false
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset++] !== 0xff) return false
    const marker = bytes[offset++]!
    const size = bytes.readUInt16BE(offset)
    if (size < 2 || offset + size > bytes.length - 2) return false
    if (marker >= 0xc0 && marker <= 0xc2) {
      if (frame || size < 11 || bytes[offset + 2] !== 8) return false
      const height = bytes.readUInt16BE(offset + 3)
      const width = bytes.readUInt16BE(offset + 5)
      const channels = bytes[offset + 7]!
      if (
        size !== 8 + 3 * channels ||
        channels > 4 ||
        !width ||
        !height ||
        width > 3840 ||
        height > 3840 ||
        width * height > 8_294_400
      )
        return false
      frame = true
    } else if (marker === 0xda) {
      return frame && size >= 8 && size <= 14 && size === 6 + 2 * bytes[offset + 2]!
    } else if (!(marker >= 0xe0 && marker <= 0xef) && ![0xc4, 0xdb, 0xdd, 0xfe].includes(marker))
      return false
    offset += size
  }
  return false
}

// One second of burst allowance, with monotonic replenishment.
function budget(perSecond: number) {
  let available = perSecond
  let last = performance.now()
  return (amount: number) => {
    const now = performance.now()
    available = Math.min(perSecond, available + ((now - last) * perSecond) / 1000)
    last = now
    if (amount > available) return false
    available -= amount
    return true
  }
}

interface HostHooks {
  events: Teacher
  redeem(s: TLSSocket, proofBytes: Buffer, peer: Peer): Buffer | undefined
  remove(id: string): void
}
interface Client {
  code: string
  name: string
}
type Phase = 'student' | 'teacher' | 'name' | 'waiting' | 'pending' | 'open' | 'closed'

function channel(socket: TLSSocket, ip: string, events: Events, side: Client | HostHooks) {
  const host = 'redeem' in side ? side : undefined
  const client = 'name' in side ? side : undefined
  const id = randomUUID()
  let name = client?.name ?? ''
  let phase: Phase = host ? 'student' : 'teacher'
  let deadline = performance.now() + 10_000
  let nextPulse = 0
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const frames = budget(150)
  const jsonBytes = budget(4 * MiB)
  const imageBytes = budget(24 * MiB)
  const pictures = budget(20)
  const invalid = 'La connexion a été interrompue (protocole incorrect).'
  const disconnected = 'La connexion à la séance a été interrompue.'
  const wrongCode = 'Appairage impossible. Vérifiez le code actuel sur le poste professeur.'

  function finish(reason: string, refused = false) {
    if (phase === 'closed') return
    const previous = phase
    phase = 'closed'
    clearInterval(timer)
    if (client) client.code = ''
    host?.remove(id)
    if (refused && !socket.destroyed) {
      socket.end(Buffer.from([kinds.refused, 0, 0, 0, 0]))
      const cleanup = setTimeout(() => socket.destroy(), 500).unref()
      socket.once('close', () => clearTimeout(cleanup))
    } else socket.destroy()
    if (host && previous === 'pending') host.events.onPendingClosed?.(id)
    if (client || previous === 'open') events.onClose(peer, reason)
  }

  function write(kind: number, data?: Buffer) {
    if (phase === 'closed' || socket.destroyed || !socket.writable) return false
    // Never queue a backlog of old frames. Control traffic has reserved space.
    if (kind === kinds.image && socket.writableNeedDrain) return false
    const length = data?.length ?? 0
    if (socket.writableLength + length > maxImage + maxJson) {
      if (kind !== kinds.image) finish('Connexion trop lente.')
      return false
    }
    const packet = Buffer.allocUnsafe(length + 5)
    packet[0] = kind
    packet.writeUInt32BE(length, 1)
    data?.copy(packet, 5)
    socket.write(packet)
    return true
  }

  const peer: Peer = {
    pairingKey: () =>
      socket.exportKeyingMaterial(32, 'EXPORTER-Studio-Link-Pair-v2', Buffer.alloc(0)).toString('hex'),
    id,
    ip,
    get name() {
      return name
    },
    send(value) {
      if (phase !== 'open' || expired()) return false
      let json: string
      try {
        json = JSON.stringify(value)
      } catch {
        return false
      }
      if (!json || Buffer.byteLength(json) > maxJson) return false
      return write(kinds.data, Buffer.from(json))
    },
    sendImage(bytes) {
      if (phase !== 'open' || !client || expired() || bytes.byteLength > maxImage) return false
      const jpeg = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      return boundedJpeg(jpeg) && write(kinds.image, jpeg)
    },
    close() {
      finish('Séance quittée.')
    },
  }

  function enter(next: 'pending' | 'open') {
    phase = next
    deadline = performance.now() + (next === 'pending' ? 60_000 : 10_000)
    if (next === 'open') {
      nextPulse = performance.now() + 3000
      events.onOpen(peer)
    } else if (host) host.events.onPending(peer)
    else events.onWaiting?.()
  }

  function expired() {
    if (performance.now() < deadline) return false
    finish(phase === 'pending' ? 'Le délai de validation a expiré.' : 'La connexion a expiré.')
    return true
  }

  const timer = setInterval(() => {
    if (expired()) return
    if (phase === 'open' && performance.now() >= nextPulse) {
      nextPulse = performance.now() + 3000
      write(kinds.pulse)
    }
  }, 500).unref()

  // Validate direction, state, size and throughput before allocating a body.
  function allowed(type: number, length: number) {
    if (!frames(1)) return false
    switch (phase) {
      case 'student':
        return type === kinds.student && length === 32
      case 'teacher':
        return type === kinds.teacher && length === 32
      case 'name':
        return type === kinds.name && length > 0 && length <= 160
      case 'waiting':
        return type === kinds.waiting && length === 0
      case 'pending':
        return !!client && (type === kinds.accepted || type === kinds.refused) && length === 0
      case 'open':
        if (type === kinds.pulse) return length === 0
        if (type === kinds.data) return length > 0 && length <= maxJson && jsonBytes(length)
        return (
          !!host &&
          type === kinds.image &&
          length > 0 &&
          length <= maxImage &&
          pictures(1) &&
          imageBytes(length)
        )
      default:
        return false
    }
  }

  function receive(type: number, body: Buffer) {
    switch (type) {
      case kinds.student: {
        const response = host!.redeem(socket, body, peer)
        if (!response) return finish(wrongCode)
        phase = 'name'
        write(kinds.teacher, response)
        return
      }
      case kinds.teacher: {
        const check = proof(socket, client!.code, 'teacher')
        if (!check || !timingSafeEqual(body, check)) return finish(wrongCode)
        client!.code = ''
        phase = 'waiting'
        write(kinds.name, Buffer.from(name))
        return
      }
      case kinds.name:
        try {
          name = nameOf(decoder.decode(body))
        } catch {
          return finish(invalid)
        }
        if (peer.trustedName && name !== peer.trustedName) return finish(invalid)
        if (write(kinds.waiting)) enter('pending')
        return
      case kinds.waiting:
        return enter('pending')
      case kinds.accepted:
        return enter('open')
      case kinds.refused:
        return finish('Le professeur a refusé la demande.')
      case kinds.pulse:
        deadline = performance.now() + 10_000
        return
      case kinds.data: {
        let value: unknown
        try {
          value = JSON.parse(decoder.decode(body))
        } catch {
          return finish(invalid)
        }
        events.onMessage(peer, value)
        return
      }
      case kinds.image:
        if (!boundedJpeg(body)) return finish(invalid)
        events.onImage?.(peer, body)
    }
  }

  // TLS reads can split either field or coalesce several messages. Each byte
  // is copied once, with at most a single partial frame retained.
  const header = Buffer.allocUnsafe(5)
  let buffer: Buffer = header
  let used = 0
  socket.setNoDelay(true)
  socket.on('data', (chunk: Buffer) => {
    let pos = 0
    while (pos < chunk.length && phase !== 'closed' && !expired()) {
      const count = chunk.copy(buffer, used, pos)
      pos += count
      used += count
      if (used !== buffer.length) continue
      used = 0
      if (buffer === header) {
        const length = header.readUInt32BE(1)
        if (!allowed(header[0]!, length)) return finish(invalid)
        if (length) {
          // A JPEG can cross the Electron IPC boundary. Give even a thumbnail
          // a private backing store, never a slice of the process buffer pool.
          buffer = header[0] === kinds.image ? Buffer.allocUnsafeSlow(length) : Buffer.allocUnsafe(length)
          continue
        }
      }
      const payload = buffer === header ? Buffer.alloc(0) : buffer
      buffer = header
      receive(header[0]!, payload)
    }
  })
  socket.on('error', () =>
    finish(
      phase === 'teacher'
        ? 'Connexion impossible. Vérifiez l’adresse, la séance et le pare-feu.'
        : disconnected,
    ),
  )
  socket.on('close', () => finish(phase === 'teacher' ? wrongCode : disconnected))
  if (client)
    socket.once('secureConnect', () => {
      if (phase !== 'teacher') return
      const signature = proof(socket, client.code, 'student')
      if (!signature) return finish(disconnected)
      write(kinds.student, signature)
    })

  return {
    peer,
    accept() {
      if (!host || phase !== 'pending' || expired() || !write(kinds.accepted)) return false
      enter('open')
      return true
    },
    reject() {
      if (host && phase === 'pending') finish('Demande refusée.', true)
    },
  }
}

const tlsVersion = { minVersion: 'TLSv1.3', maxVersion: 'TLSv1.3' } as const

export function joinRoom(
  host: string,
  code: string,
  name: string,
  events: Events,
  port = LAN_PORT,
  ticket?: string,
): Peer {
  checkAddress(host, port, false)
  const client = { code: ticket ?? normalizeCode(code), name: nameOf(name) }
  // An ephemeral certificate has no public CA. Authenticate the *channel*
  // using the one-time code before sending even the student name.
  const socket = connect({ host, port, ...tlsVersion, rejectUnauthorized: false })
  return channel(socket, host, events, client).peer
}

export async function hostRoom(host: string, events: Teacher, port = LAN_PORT): Promise<Room> {
  checkAddress(host, port, true)
  const credentials = await generate([{ name: 'commonName', value: 'Studio Link' }], {
    keyType: 'ec',
    curve: 'P-256',
    algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + 86_400_000),
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true },
      { name: 'extKeyUsage', serverAuth: true },
    ],
  })
  const peers = new Map<string, ReturnType<typeof channel>>()
  const sockets = new Map<string, { socket: Socket; handshake: NodeJS.Timeout }>()
  const endpoint = (s: Socket) => s.remoteAddress + ':' + s.remotePort
  let closed = false
  let code = newCode()
  let validUntil = performance.now() + 300_000
  let rotation: NodeJS.Timeout
  function rotate() {
    if (closed) return ''
    clearTimeout(rotation)
    code = newCode()
    validUntil = performance.now() + 300_000
    rotation = setTimeout(rotate, 300_000).unref()
    events.onCode(code)
    return code
  }
  const hooks: HostHooks = {
    events,
    redeem(socket, bytes, peer) {
      if (closed) return
      for (const [secret, name] of events.tickets ?? []) {
        const expected = proof(socket, secret, 'student')
        if (expected && timingSafeEqual(expected, bytes)) {
          peer.trustedName = name
          return proof(socket, secret, 'teacher')
        }
      }
      if (closed) return
      if (performance.now() >= validUntil) {
        rotate()
        return
      }
      const key = normalizeCode(code)
      const expected = proof(socket, key, 'student')
      if (!expected || !timingSafeEqual(expected, bytes)) return
      const response = proof(socket, key, 'teacher')
      if (!response) return
      rotate()
      return response
    },
    remove(id) {
      peers.delete(id)
    },
  }

  const server = createServer(
    {
      ...tlsVersion,
      key: credentials.private,
      cert: credentials.cert,
      handshakeTimeout: 8000,
    },
    (socket) => {
      const raw = sockets.get(endpoint(socket))
      if (closed || !raw || !socket.remoteAddress || !isLanIp(socket.remoteAddress)) return socket.destroy()
      clearTimeout(raw.handshake)
      const connection = channel(socket, socket.remoteAddress, events, hooks)
      peers.set(connection.peer.id, connection)
    },
  )
  server.maxConnections = 24
  const attempts = budget(32)
  server.on('tlsClientError', (_error, socket) => socket.destroy())
  server.on('connection', (socket) => {
    if (closed || !socket.remoteAddress || !isLanIp(socket.remoteAddress) || !attempts(1))
      return socket.destroy()
    // Node's handshakeTimeout can emit an error without destroying the TCP
    // connection. An absolute deadline also covers clients sending a slow drip.
    const key = endpoint(socket)
    const handshake = setTimeout(() => socket.destroy(), 8000).unref()
    sockets.set(key, { socket, handshake })
    socket.once('close', () => {
      clearTimeout(handshake)
      if (sockets.get(key)?.socket === socket) sockets.delete(key)
    })
  })
  function close() {
    if (closed) return
    closed = true
    code = ''
    clearTimeout(rotation)
    server.close()
    for (const { peer } of peers.values()) peer.close()
    for (const { socket } of sockets.values()) socket.destroy()
  }

  server.listen({ host, port, exclusive: true })
  await once(server, 'listening')
  server.on('error', () => {
    close()
    events.onError?.('Le serveur local a été interrompu.')
  })
  const address = server.address()
  if (!address || typeof address === 'string') {
    close()
    throw new Error('Adresse locale indisponible.')
  }
  rotation = setTimeout(rotate, 300_000).unref()
  return {
    get code() {
      return code
    },
    port: address.port,
    rotate,
    accept: (id) => peers.get(id)?.accept() ?? false,
    reject: (id) => peers.get(id)?.reject(),
    close,
  }
}
