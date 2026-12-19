import { announce, identify, lesson, ticket, type Vault } from './classroom.js'
import { randomBytes } from 'node:crypto'
import {
  emptyState,
  studentMessage,
  teacherMessage,
  type Action,
  type State,
  type Identity,
  type Frame,
} from '../shared/model.js'
import { hostRoom, joinRoom, lanAddresses, LAN_PORT, type Peer, type Room } from './lan.js'
import { LiveBridge } from './bridge.js'

const token = () => randomBytes(16).toString('hex')
const identity = ({ id, name, ip }: Peer): Identity => ({ id, name, ip })
const requireState = (ok: unknown) => {
  if (!ok) throw new Error('Cette action n’est plus disponible. Vérifiez la séance et les autorisations.')
}
const duration = 90 * 60_000
const writeDuration = 5 * 60_000
type Request = {
  owner: string
  resolve: () => void
  reject: (reason: Error) => void
  timer: NodeJS.Timeout
}

/** Autorité locale. Les secrets, pairs, délais et droits ne sortent jamais vers la vue. */
export class Session {
  state: State = { ...emptyState, native: true, ips: lanAddresses() }
  private generation = 0
  private room?: Room
  private self?: Peer
  private peers = new Map<string, Peer>()
  private bridge?: LiveBridge
  private grant: string | null = null
  private grants = new Map<string, string>()
  private requests = new Map<string, Request>()
  private key = ''
  private expiry?: NodeJS.Timeout
  private writeExpiry?: NodeJS.Timeout
  private opening = false
  private writing = false
  private lastWrite = 0
  private noticeId = 0
  private supportExpiry?: ReturnType<typeof setTimeout>
  private setAssistance(assistance: State['assistance']) {
    clearTimeout(this.supportExpiry)
    this.update({ assistance })
    this.status()
    if (assistance)
      this.supportExpiry = setTimeout(
        () => this.setAssistance(undefined),
        assistance === 'declined' ? 15000 : 60000,
      )
  }
  private stopAds?: () => void
  private offered = new Set<string>()
  private enroll = false
  private attempted = ''
  private blocked = new Set<string>()
  private cooldown = 0
  private tickets = new Map<string, string>()
  vault?: Vault
  listening = true
  refreshPairing() {
    this.update({ available: !!this.vault, paired: this.vault?.read().map((e) => e.name) ?? [] })
  }
  discover(packet: Buffer, ip: string) {
    if (!this.listening || this.state.phase !== 'idle' || this.opening || Date.now() < this.cooldown) return
    const saved = this.vault?.read()[0]
    if (!saved) return
    const id = identify(packet, ip, saved.key)
    if (!id || this.blocked.has(id)) return
    this.cooldown = Date.now() + 6000
    this.attempted = id
    this.join(ip, '', saved.name, false, ticket(saved.key, id))
  }
  private remember(peer: Peer) {
    if (!this.vault || !peer.pairingKey) return
    try {
      const entries =
        this.state.phase === 'hosting' ? this.vault.read().filter((e) => e.name !== peer.name) : []
      this.vault.save([...entries, { name: peer.name, key: peer.pairingKey() }])
      this.refreshPairing()
      this.notice('Association enregistrée pour ' + peer.name + '.')
      return true
    } catch {
      this.notice('Association impossible. Utilisez le code manuel.')
    }
  }

  constructor(
    private readonly emit: (state: State) => void,
    private readonly frame: (image: Frame) => void,
    private readonly port = LAN_PORT,
    private readonly bridgePort = 39171,
    private readonly broadcast = announce,
  ) {}
  get portNumber() {
    return this.room?.port ?? this.port
  }
  get epoch() {
    return this.generation
  }
  private update(patch: Partial<State> = {}) {
    this.state = { ...this.state, ...patch }
    this.emit(this.state)
  }
  mobileCount(count: number) {
    if (this.state.phase === 'hosting') {
      if (count !== (this.state.mobileCount ?? 0))
        for (const peer of this.peers.values()) peer.send({ type: 'mobileCount', count })
      this.update({ mobileCount: count })
    }
  }
  notice(notice: string) {
    this.update({ notice, noticeId: ++this.noticeId })
  }
  configure(key: string, agent: boolean, canAgent: boolean) {
    requireState(!this.state.live)
    this.key = key
    this.update({ installed: !!key, agent, canAgent })
  }
  private startClock(remaining = duration) {
    clearTimeout(this.expiry)
    this.expiry = setTimeout(
      () => this.leave('La séance est terminée. Coupez aussi Link Audio dans Live.'),
      remaining,
    )
    return Date.now() + remaining
  }
  private cancelRequests(id?: string) {
    for (const [request, cmd] of this.requests) {
      if (!id || cmd.owner === id) {
        this.requests.delete(request)
        clearTimeout(cmd.timer)
        cmd.reject(new Error('Modification interrompue. Vérifiez le volume dans Live.'))
      }
    }
  }
  leave(reason = '') {
    ++this.generation
    clearTimeout(this.supportExpiry)
    this.stopAds?.()
    this.stopAds = undefined
    this.tickets.clear()
    this.offered.clear()
    this.enroll = false
    this.attempted = ''
    clearTimeout(this.writeExpiry)
    clearTimeout(this.expiry)
    const { agent, canAgent, installed } = this.state
    const peer = this.self,
      room = this.room,
      bridge = this.bridge
    this.self = undefined
    this.room = undefined
    this.bridge = undefined
    this.grant = null
    this.grants.clear()
    this.cancelRequests()
    this.peers.clear()
    this.writing = false
    this.lastWrite = 0
    this.state = {
      ...emptyState,
      native: true,
      ips: lanAddresses(),
      agent,
      canAgent,
      installed,
      paired: this.state.paired,
      available: this.state.available,
    }
    peer?.close()
    room?.close()
    bridge?.stop()
    this.notice(reason)
  }
  private async host(ip: string, room: string, mode = 'manual') {
    requireState(this.state.phase === 'idle' && !this.opening)
    const id = lesson()
    const roster = mode === 'auto' ? (this.vault?.read() ?? []) : []
    this.tickets = new Map(roster.map((entry) => [ticket(entry.key, id), entry.name]))
    this.opening = true
    const gen = ++this.generation
    const current = () => gen === this.generation
    const drop = (id: string) => this.state.pending.filter((p) => p.id !== id)
    try {
      const server = await hostRoom(
        ip,
        {
          tickets: this.tickets,
          onCode: (code) => {
            if (current()) this.update({ code })
          },
          onPending: (peer) => {
            if (!current()) return peer.close()
            if (peer.trustedName) {
              if (
                this.state.stations.some((p) => p.name === peer.name) ||
                ![...this.tickets.values()].includes(peer.name)
              )
                return peer.close()
              this.room?.accept(peer.id)
              return
            }
            this.update({ pending: [...this.state.pending, identity(peer)] })
          },
          onPendingClosed: (id) => {
            if (current()) this.update({ pending: drop(id) })
          },
          onOpen: (peer) => {
            if (!current()) return peer.close()
            this.peers.set(peer.id, peer)
            if (this.state.mobileCount) peer.send({ type: 'mobileCount', count: this.state.mobileCount })
            if (mode === 'setup') this.offered.add(peer.id)
            peer.send({
              type: 'remaining',
              ...(mode === 'setup' ? { setup: true } : {}),
              ms: Math.min(duration, Math.max(1, this.state.expires - Date.now())),
            })
            this.update({
              pending: drop(peer.id),
              stations: [
                ...this.state.stations,
                {
                  ...identity(peer),
                  screen: false,
                  live: false,
                  help: 'none',
                  writable: false,
                  data: null,
                },
              ],
            })
          },
          onImage: (peer, bytes) => {
            if (current() && this.state.stations.some((p) => p.id === peer.id && p.screen))
              this.frame({ id: peer.id, bytes })
            else peer.close()
          },
          onMessage: (peer, msg) => {
            if (current()) this.fromStudent(peer, msg)
          },
          onClose: (peer, reason) => {
            if (!current()) return
            this.offered.delete(peer.id)
            this.peers.delete(peer.id)
            this.grants.delete(peer.id)
            this.cancelRequests(peer.id)
            this.update({
              stations: this.state.stations.filter((p) => p.id !== peer.id),
              focus: this.state.focus === peer.id ? null : this.state.focus,
            })
            this.notice(peer.name + ' · ' + reason)
          },
          onError: (msg) => {
            if (current()) this.leave(msg)
          },
        },
        this.port,
      )
      if (!current()) return server.close()
      this.room = server
      if (roster.length)
        this.stopAds = this.broadcast(ip, id, roster, () => {
          if (current()) this.notice('Diffusion indisponible. Utilisez le code manuel.')
        })
      this.update({
        phase: 'hosting',
        automatic: mode === 'auto',
        ip,
        room,
        code: server.code,
        expires: this.startClock(),
      })
    } catch {
      throw new Error(
        'Impossible d’ouvrir la salle. Vérifiez l’adresse réseau et la disponibilité du port 47381.',
      )
    } finally {
      this.opening = false
    }
  }
  private fromStudent(peer: Peer, raw: unknown) {
    const parsed = studentMessage.safeParse(raw)
    const station = this.state.stations.find((s) => s.id === peer.id)
    if (!station || !parsed.success) return peer.close()
    const m = parsed.data
    const next = { ...station }
    if (m.type === 'pair') {
      if (!this.offered.delete(peer.id)) return peer.close()
      if (this.remember(peer)) peer.send({ type: 'paired' })
      return
    }
    if (m.type === 'result') {
      const cmd = this.requests.get(m.request)
      if (!cmd || cmd.owner !== peer.id) return
      clearTimeout(cmd.timer)
      this.requests.delete(m.request)
      if (m.ok) cmd.resolve()
      else cmd.reject(new Error('Modification refusée. Vérifiez les droits et la piste dans Live.'))
      return
    } else if (m.type === 'status') {
      if (!m.live && m.grant) return peer.close()
      if (m.grant) this.grants.set(peer.id, m.grant)
      else {
        this.grants.delete(peer.id)
        this.cancelRequests(peer.id)
      }
      next.screen = m.screen
      next.live = m.live
      next.writable = !!m.grant
      next.help = m.help
      next.assistance = m.assistance
      if (!m.live) next.data = null
    } else {
      if (!station.live) return peer.close()
      next.data = m.data
    }
    this.update({ stations: this.state.stations.map((s) => (s === station ? next : s)) })
    if (next.help === 'asked' && station.help !== 'asked') this.notice(next.name + ' demande de l’aide.')
  }
  private join(ip: string, code: string, name: string, remember = false, secret?: string) {
    requireState(this.state.phase === 'idle' && !this.opening)
    const gen = ++this.generation
    const current = () => gen === this.generation
    this.self = joinRoom(
      ip,
      code,
      name,
      {
        onWaiting: () => {
          if (current()) this.update({ phase: 'waiting' })
        },
        onOpen: () => {
          if (!current()) return
          if (secret) this.blocked.add(this.attempted)
          this.enroll = remember
          this.update({ phase: 'connected', expires: this.startClock() })
          this.status()
        },
        onMessage: (peer, raw) => {
          if (current()) this.fromTeacher(peer, raw)
        },
        onClose: (_, msg) => {
          if (current()) this.leave(msg)
        },
      },
      this.port,
      secret,
    )
    this.update({ phase: 'joining', automatic: !!secret, name, ip })
  }
  private status() {
    const { screen, live, help, phase, assistance } = this.state
    if (phase === 'connected')
      this.self?.send({ type: 'status', screen, live, help, assistance, grant: this.grant })
  }
  private fromTeacher(peer: Peer, raw: unknown) {
    const parsed = teacherMessage.safeParse(raw)
    if (!parsed.success) return peer.close()
    const m = parsed.data
    if (m.type === 'paired') {
      if (!this.enroll) return peer.close()
      this.enroll = false
      this.remember(peer)
      return
    }
    if (m.type === 'remaining') {
      if (this.enroll) {
        if (m.setup) peer.send({ type: 'pair' })
        else {
          this.enroll = false
          this.notice('Association non enregistrée. Choisissez Préparer la salle côté professeur.')
        }
      }
      // Un pair distant ne peut jamais prolonger la séance locale.
      if (m.ms < this.state.expires - Date.now()) this.update({ expires: this.startClock(m.ms) })
    } else if (m.type === 'mobileCount') {
      this.update({ mobileCount: m.count })
    } else if (m.type === 'requestSupport') {
      if (!this.state.assistance) {
        this.setAssistance('requested')
      }
    } else if (m.type === 'seen') {
      if (this.state.help === 'asked') {
        this.update({ help: 'seen' })
        this.status()
      }
    } else if (m.type === 'focus') this.update({ highQuality: m.enabled })
    else {
      const reply = (ok: boolean) => peer.send({ type: 'result', request: m.request, ok })
      const { writeUntil, live, data, phase } = this.state
      const bridge = this.bridge
      if (
        phase !== 'connected' ||
        !live ||
        !bridge ||
        m.grant !== this.grant ||
        Date.now() >= writeUntil ||
        Date.now() >= this.state.expires ||
        this.writing ||
        Date.now() - this.lastWrite < 120 ||
        !data?.tracks.some((t) => t.id === m.track && t.writable)
      )
        return void reply(false)
      this.writing = true
      this.lastWrite = Date.now()
      void bridge
        .volume(m.track, m.value)
        .then(
          () => {
            if (this.bridge === bridge) this.notice('Volume modifié par le professeur dans Live.')
            reply(true)
          },
          () => reply(false),
        )
        .finally(() => {
          if (this.bridge === bridge) this.writing = false
        })
    }
  }
  private read(enabled: boolean) {
    if (enabled) requireState(!!this.key && this.state.phase === 'connected')
    const old = this.bridge
    this.bridge = undefined
    this.grant = null
    this.writing = false
    clearTimeout(this.writeExpiry)
    old?.stop()
    this.update({ live: enabled, data: null, writeUntil: 0 })
    this.status()
    if (!enabled) return
    if (old) this.self?.send({ type: 'live', data: null })
    const bridge: LiveBridge = new LiveBridge(
      this.key,
      (data) => {
        if (this.bridge !== bridge || !this.state.live) return
        if (!data) {
          // Toute perte du Set après lecture exige une nouvelle autorisation.
          this.read(false)
          this.notice('Connexion à Live perdue. Autorisez à nouveau le partage du Set.')
          return
        }
        this.update({ data })
        this.self?.send({ type: 'live', data })
      },
      (error) => {
        if (this.bridge === bridge) this.notice(error)
      },
      this.bridgePort,
    )
    this.bridge = bridge
    bridge.start()
  }
  private write(enabled: boolean) {
    if (!enabled) {
      if (this.state.live && this.grant) this.read(true)
      return
    }
    requireState(this.state.live && this.state.data && !this.grant)
    this.grant = token()
    this.writeExpiry = setTimeout(() => this.write(false), writeDuration)
    this.update({ writeUntil: Date.now() + writeDuration })
    this.status()
  }
  private volume(id: string, track: string, value: number) {
    const peer = this.peers.get(id)
    const grant = this.grants.get(id)
    const station = this.state.stations.find((p) => p.id === id)
    if (
      !peer ||
      !grant ||
      this.state.focus !== id ||
      !station?.data?.tracks.some((t) => t.id === track && t.writable)
    )
      throw new Error('Ce fader n’est pas autorisé.')
    if (this.requests.size >= 16) throw new Error('Trop de modifications en cours.')
    const request = token()
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.requests.delete(request)
        reject(new Error('Aucune confirmation de Live. Vérifiez le volume.'))
      }, 3500)
      this.requests.set(request, { owner: id, resolve, reject, timer })
      if (!peer.send({ type: 'volume', track, value, grant, request })) this.cancelRequests(id)
    })
  }
  sendImage(bytes: Uint8Array) {
    if (this.state.phase === 'connected' && this.state.screen && Date.now() < this.state.expires)
      this.self?.sendImage(bytes)
  }
  stop() {
    if (this.state.phase !== 'connected') return
    this.update({ screen: false })
    this.read(false)
  }
  async act(a: Action): Promise<void> {
    switch (a.type) {
      case 'refresh':
        this.update({ ips: lanAddresses() })
        return
      case 'leave':
        this.leave()
        return
      case 'host':
        return this.host(a.ip, a.room, a.mode)
      case 'join':
        return this.join(a.ip, a.code, a.name, a.remember)
      case 'unpair':
        requireState(this.state.phase === 'idle' && this.vault && !this.opening)
        this.vault!.save([])
        this.refreshPairing()
        return
      case 'stop':
        this.stop()
        return
      case 'rotate':
        requireState(this.room)
        this.room?.rotate()
        return
      case 'decide':
        requireState(this.room && this.state.pending.some((p) => p.id === a.id))
        if (a.accept) requireState(this.room?.accept(a.id))
        else this.room?.reject(a.id)
        return
      case 'remove':
        requireState(this.peers.has(a.id))
        const removed = this.peers.get(a.id)
        for (const [key, name] of this.tickets) if (name === removed?.name) this.tickets.delete(key)
        removed?.close()
        return
      case 'focus':
        requireState(this.room && (!a.id || this.peers.has(a.id)))
        if (this.state.focus) this.peers.get(this.state.focus)?.send({ type: 'focus', enabled: false })
        if (a.id) this.peers.get(a.id)?.send({ type: 'focus', enabled: true })
        this.update({ focus: a.id })
        return
      case 'requestSupport':
        requireState(this.state.focus === a.id && this.peers.get(a.id)?.send({ type: 'requestSupport' }))
        return
      case 'seen':
        requireState(this.peers.get(a.id)?.send({ type: 'seen' }))
        return
      case 'volume':
        return this.volume(a.id, a.track, a.value)
    }
    requireState(this.state.phase === 'connected' && this.state.expires > Date.now())
    switch (a.type) {
      case 'screenReady':
        this.update({ screen: true })
        break
      case 'screenOff':
        this.update({ screen: false })
        break
      case 'decline':
        requireState(this.state.assistance === 'requested' || this.state.assistance === 'ready')
        return this.setAssistance('declined')
      case 'support':
        return this.setAssistance('ready')
      case 'help':
        this.update({ help: a.enabled ? 'asked' : 'none' })
        break
      case 'live':
        if (a.enabled) requireState(!this.state.live)
        return this.read(a.enabled)
      case 'write':
        return this.write(a.enabled)
      default:
        throw new Error('Commande indisponible.')
    }
    this.status()
  }
}
