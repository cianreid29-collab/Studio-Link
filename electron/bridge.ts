import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { z } from 'zod'
import { liveSchema, type Live } from '../shared/model.js'

const secret = z.string().regex(/^[a-f0-9]{64}$/)
const hello = z.strictObject({ type: z.literal('hello'), v: z.literal(1), nonce: secret })
const ready = z.strictObject({ type: z.literal('ready'), proof: secret })
const reasons = {
  stale: 'Commande expirée.',
  track: 'La piste a changé.',
  locked: 'Le volume est verrouillé dans Live.',
  failed: 'Live a refusé la modification.',
  rate: 'Trop de modifications rapprochées.',
}
const result = z.strictObject({
  type: z.literal('result'),
  seq: z.number().int().positive(),
  ok: z.boolean(),
  error: z.enum(['stale', 'track', 'locked', 'failed', 'rate']).optional(),
})
const event = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('snapshot'), data: liveSchema }),
  result,
])

const OFFLINE = 'Live indisponible. Vérifiez la surface de contrôle StudioLink dans Live.'
const PROTOCOL = 'Réponse du bridge Live invalide ou incompatible.'
const WRONG_KEY = 'Authentification du bridge refusée. Vérifiez son installation et redémarrez Live.'
const STALLED = 'Le bridge Live ne répond plus.'
const TIMEOUT = 3500

type Pending = { resolve: () => void; reject: (error: Error) => void; timer: NodeJS.Timeout }

/** Uniquement local. start et stop sont liés à la permission de lecture de la séance. */
export class LiveBridge {
  readonly #key: Buffer
  readonly #port: number
  readonly #onData: (data: Live | null) => void
  readonly #onError: (message: string) => void
  #running = false
  #lastIssue = ''
  #retry: NodeJS.Timeout | undefined
  #close: (() => void) | undefined
  #sendVolume: ((id: string, value: number) => Promise<void>) | undefined

  constructor(
    key: string,
    onData: (data: Live | null) => void,
    onError: (message: string) => void,
    port = 39171,
  ) {
    if (!secret.safeParse(key).success) throw new Error('Clé du bridge invalide.')
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port du bridge invalide.')
    this.#key = Buffer.from(key, 'hex')
    this.#port = port
    this.#onData = onData
    this.#onError = onError
  }

  start() {
    if (this.#running) return
    this.#running = true
    this.#connect()
  }

  stop() {
    this.#running = false
    clearTimeout(this.#retry)
    this.#lastIssue = ''
    this.#close?.()
  }

  async volume(id: string, value: number): Promise<void> {
    if (!this.#sendVolume) throw new Error(OFFLINE)
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('Volume hors limites.')
    return this.#sendVolume(id, value)
  }

  #connect() {
    // Une connexion possède ses preuves, délais et écritures. Aucune commande ne survit à la reconnexion.
    const socket = createConnection({ host: '127.0.0.1', port: this.#port, family: 4, noDelay: true })
    const pending = new Map<number, Pending>()
    let state: 'hello' | 'proof' | 'live' | 'closed' = 'hello'
    let expected: Buffer
    let ping: NodeJS.Timeout | undefined
    let lastSnapshot: number | undefined
    let seq = 0
    const writable = new Set<string>()

    const close = (issue?: string) => {
      if (state === 'closed') return
      state = 'closed'
      this.#sendVolume = undefined
      this.#close = undefined
      clearInterval(ping)
      clearTimeout(deadline)
      socket.destroy()
      for (const command of pending.values()) {
        clearTimeout(command.timer)
        command.reject(new Error('Connexion interrompue. Vérifiez le volume dans Live.'))
      }
      pending.clear()
      if (this.#running) this.#retry = setTimeout(() => this.#connect(), 2000)
      if (lastSnapshot !== undefined) this.#onData(null)
      if (this.#running && issue && issue !== this.#lastIssue) {
        this.#lastIssue = issue
        this.#onError(issue)
      }
    }
    this.#close = () => close()
    const deadline = setTimeout(() => close(STALLED), TIMEOUT)
    const send = (payload: object) => {
      if (!socket.writable || socket.writableNeedDrain) return close(STALLED)
      socket.write(JSON.stringify(payload) + '\n')
    }
    const changeVolume = async (id: string, value: number) => {
      if (lastSnapshot === undefined || performance.now() - lastSnapshot > 1500) throw new Error(STALLED)
      if (!writable.has(id)) throw new Error(reasons.locked)
      if (pending.size >= 3) throw new Error(reasons.rate)
      const n = ++seq
      return new Promise<void>((resolve, reject) => {
        pending.set(n, { resolve, reject, timer: setTimeout(() => close(STALLED), 2500) })
        send({ type: 'volume', id, value, seq: n, at: Date.now() })
      })
    }

    const receive = (raw: unknown) => {
      if (state === 'hello') {
        const { nonce } = hello.parse(raw)
        const client = randomBytes(32).toString('hex')
        const mac = (side: string) =>
          createHmac('sha256', this.#key).update([side, nonce, client].join(':')).digest()
        expected = mac('server')
        state = 'proof'
        send({ type: 'auth', nonce: client, proof: mac('client').toString('hex') })
        return
      }
      if (state === 'proof') {
        const actual = Buffer.from(ready.parse(raw).proof, 'hex')
        if (!timingSafeEqual(expected, actual)) return close(WRONG_KEY)
        state = 'live'
        ping = setInterval(() => send({ type: 'ping' }), 2000)
        return
      }
      if (state !== 'live') return
      const msg = event.parse(raw)
      if (msg.type === 'snapshot') {
        deadline.refresh()
        this.#lastIssue = ''
        lastSnapshot = performance.now()
        writable.clear()
        for (const track of msg.data.tracks) if (track.writable) writable.add(track.id)
        this.#sendVolume = changeVolume
        this.#onData(msg.data)
      } else {
        const command = pending.get(msg.seq)
        if (!command || msg.ok === !!msg.error) return close(PROTOCOL)
        pending.delete(msg.seq)
        clearTimeout(command.timer)
        if (msg.error) command.reject(new Error(reasons[msg.error]))
        else command.resolve()
      }
    }

    // Découpage en octets, même si TCP fragmente une séquence UTF-8 ou regroupe plusieurs lignes.
    const line = Buffer.alloc(65536)
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let used = 0
    let windowStart = performance.now()
    let count = 0
    socket.on('data', (chunk: Buffer) => {
      try {
        for (let cursor = 0; cursor < chunk.length && state !== 'closed';) {
          const newline = chunk.indexOf(10, cursor)
          const end = newline < 0 ? chunk.length : newline
          if (used + end - cursor > line.length) return close(PROTOCOL)
          used += chunk.copy(line, used, cursor, end)
          if (newline < 0) break
          const now = performance.now()
          if (now - windowStart >= 1000) {
            count = 0
            windowStart = now
          }
          if (++count > 40) return close(PROTOCOL)
          receive(JSON.parse(decoder.decode(line.subarray(0, used))))
          cursor = newline + 1
          used = 0
        }
      } catch {
        close(PROTOCOL)
      }
    })
    const disconnected = () => close(state === 'proof' ? WRONG_KEY : OFFLINE)
    socket.on('error', disconnected)
    socket.on('close', disconnected)
  }
}

const KEY_FILE = 'studio-link.key'
const SCRIPT_FILES = ['server.py', '__init__.py'] as const
const CONFLICT =
  'Installation StudioLink différente ou non sûre. Rien ne sera remplacé. Vérifiez le dossier Remote Scripts.'

async function realDirectory(path: string) {
  // Ne pas contacter un partage UNC et ne pas suivre de lien, même dans un dossier parent.
  if (!isAbsolute(path) || /^[\\/]{2}/.test(path)) throw new Error(CONFLICT)
  const ancestors: string[] = []
  for (let current = resolve(path); ; current = dirname(current)) {
    ancestors.push(current)
    if (dirname(current) === current) break
  }
  for (const current of ancestors.reverse()) {
    const stat = await lstat(current)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(CONFLICT)
  }
}

async function readFileChecked(path: string, isKey = false) {
  const stat = await lstat(path)
  if (!stat.isFile() || stat.size === 0 || stat.size > 1024 * 1024) throw new Error(CONFLICT)
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const info = await file.stat()
    if (!info.isFile() || info.dev !== stat.dev || info.ino !== stat.ino || info.size !== stat.size) {
      throw new Error(CONFLICT)
    }
    if (isKey && (info.nlink !== 1 || (process.platform !== 'win32' && (info.mode & 0o077) !== 0))) {
      throw new Error(CONFLICT)
    }
    return await file.readFile()
  } finally {
    await file.close()
  }
}

async function install(source: string, parent: string) {
  await realDirectory(parent)
  await realDirectory(source)
  const files = await Promise.all(
    SCRIPT_FILES.map(async (name) => ({
      name,
      data: await readFileChecked(join(source, name)),
    })),
  )
  const target = join(parent, 'StudioLink')
  const keyFile = join(target, KEY_FILE)
  try {
    await mkdir(target, { mode: 0o700 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    await realDirectory(target)
    const allowed = new Set<string>([...SCRIPT_FILES, KEY_FILE, '.DS_Store'])
    for (const entry of await readdir(target, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name === '__pycache__') continue
      if (!entry.isFile() || !allowed.has(entry.name)) throw new Error(CONFLICT)
    }
    for (const file of files) {
      if (!file.data.equals(await readFileChecked(join(target, file.name)))) throw new Error(CONFLICT)
    }
    const key = (await readFileChecked(keyFile, true)).toString('utf8')
    if (!secret.safeParse(key).success) throw new Error(CONFLICT)
    return key
  }

  // Création exclusive. __init__.py arrive en dernier, pour éviter de charger un script incomplet.
  const key = randomBytes(32).toString('hex')
  const options = { flag: 'wx', mode: 0o600 }
  await writeFile(keyFile, key, options)
  for (const file of files) await writeFile(join(target, file.name), file.data, options)
  return key
}

/** Le répertoire est choisi dans une boîte de dialogue native. Ne jamais exposer le retour au renderer. */
export async function installBridge(sourceDir: string, remoteScriptsDir: string): Promise<string> {
  if (basename(resolve(remoteScriptsDir)).toLowerCase() !== 'remote scripts') {
    throw new Error('Sélectionnez le dossier « Remote Scripts » de la bibliothèque utilisateur de Live.')
  }
  try {
    return await install(sourceDir, remoteScriptsDir)
  } catch (error) {
    if (error instanceof Error && error.message === CONFLICT) throw error
    throw new Error(
      'Installation du bridge impossible. Vérifiez les fichiers et les droits du dossier Remote Scripts.',
    )
  }
}

export async function defaultScripts(documents: string) {
  const library = join(documents, 'Ableton', 'User Library')
  const scripts = join(library, 'Remote Scripts')
  try {
    if (/onedrive|dropbox|google drive|icloud/i.test(documents)) throw Error()
    await realDirectory(library)
    try {
      await mkdir(scripts, { mode: 0o700 })
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
    await realDirectory(scripts)
    return scripts
  } catch {
    throw Error(
      'Bibliothèque locale standard introuvable ou synchronisée. Choisissez manuellement un dossier privé.',
    )
  }
}
