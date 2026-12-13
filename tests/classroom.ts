/**
 * Test explicite de la chaîne interface → Session → TLS → Session → pont Python.
 * Doubles de test : API Electron (y compris les confirmations natives), écran
 * synthétique canvas.captureStream et objet Song Python. Ni écran réel ni Live.
 * Aucun de ces doubles n'est importé par l'application.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, type Page } from 'playwright-core'
import { Session } from '../electron/session.js'
import {
  actionSchema,
  type Action,
  type API,
  type Frame,
  type Response,
  type State,
} from '../shared/model.js'
import { startLiveHost } from './live-host.js'

const loopback = '127.0.0.1'

async function serveBuild(t: TestContext) {
  const root = resolve('dist/ui')
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  }
  // Aucun chemin provenant d'une requête n'est utilisé pour lire un fichier.
  const files = new Map<string, { type: string; data: Buffer }>()
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    const type = mime[extname(entry.name)]
    if (!entry.isFile() || !type) continue
    const path = join(entry.parentPath, entry.name)
    files.set('/' + relative(root, path).replaceAll('\\', '/'), { type, data: await readFile(path) })
  }
  assert.ok(files.has('/index.html'), 'Exécuter npm run build avant ce test')
  const server = createServer((request, response) => {
    const path = request.url === '/' ? '/index.html' : request.url
    const file = request.method === 'GET' && path && files.get(path)
    if (!file) return void response.writeHead(404).end()
    response.writeHead(200, {
      'Content-Type': file.type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    response.end(file.data)
  })
  server.listen(0, loopback)
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return 'http://' + loopback + ':' + address.port
}

type TestWindow = Window & {
  studio: API
  classroomAction(action: Action): Promise<Response>
  classroomImage(data: string): Promise<void>
  sendState(state: State): void
  sendFrame(id: string, encoded: string): void
  fakeTracks: MediaStreamTrack[]
}

function injectTestAPI(student: boolean) {
  const platform = window as unknown as TestWindow
  const states = new Set<(s: State) => void>()
  const frames = new Set<(f: Frame) => void>()
  platform.sendState = (state) => states.forEach((fn) => fn(state))
  platform.sendFrame = (id, encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    frames.forEach((fn) => fn({ id, bytes }))
  }
  platform.studio = {
    role: student ? 'student' : 'teacher',
    indicator: false,
    act(action) {
      return platform.classroomAction(action)
    },
    subscribe(fn) {
      states.add(fn)
      return () => {
        states.delete(fn)
      }
    },
    frames(fn) {
      frames.add(fn)
      return () => {
        frames.delete(fn)
      }
    },
    send(bytes) {
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      }
      void platform.classroomImage(btoa(binary))
    },
  }
  platform.fakeTracks = []
  // Toujours remplacer getDisplayMedia, y compris côté professeur. Aucun vrai périphérique.
  Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
    async value(constraints: DisplayMediaStreamOptions) {
      if (!student || !navigator.userActivation.isActive || constraints.audio !== false) {
        throw new Error('Capture interdite')
      }
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const graphics = canvas.getContext('2d')!
      const stream = canvas.captureStream(7)
      const track = stream.getVideoTracks()[0]!
      platform.fakeTracks.push(track)
      let x = 0
      const timer = setInterval(() => {
        if (track.readyState !== 'live') return clearInterval(timer)
        graphics.fillStyle = '#00d6b0'
        graphics.fillRect(0, 0, canvas.width, canvas.height)
        graphics.fillStyle = '#0b0f14'
        graphics.font = 'bold 42px sans-serif'
        graphics.fillText('ÉCRAN SYNTHÉTIQUE DE TEST', 100, 350)
        graphics.fillRect(100 + (x++ % 60) * 15, 400, 100, 16)
      }, 100)
      return stream
    },
  })
}

async function terminal(
  t: TestContext,
  page: Page,
  origin: string,
  port: number,
  fixture?: { key: string; port: number },
) {
  const errors: string[] = []
  const student = !!fixture
  let chosen = false
  let images = 0
  let volumeActions = 0
  let ready = false
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push('Requête extérieure au serveur de test')
    return route.abort()
  })
  const session = new Session(
    (state) => {
      if (!ready) return
      void page
        .evaluate((s) => (window as unknown as TestWindow).sendState(s), { ...state, ips: [loopback] })
        .catch((error) => {
          if (ready) errors.push(error.message)
        })
    },
    ({ id, bytes }) => {
      images++
      void page
        .evaluate((frame) => (window as unknown as TestWindow).sendFrame(frame.id, frame.data), {
          id,
          data: Buffer.from(bytes).toString('base64'),
        })
        .catch((error) => {
          if (ready) errors.push(error.message)
        })
    },
    port,
    fixture?.port,
  )
  t.after(() => {
    ready = false
    session.leave()
  })
  if (fixture) session.configure(fixture.key, false, false)
  await page.exposeBinding('classroomAction', async ({ frame }, raw): Promise<Response> => {
    if (frame !== page.mainFrame() || new URL(frame.url()).origin !== origin)
      throw new Error('Document inattendu')
    const action = actionSchema.parse(raw)
    if (action.type === 'volume') volumeActions++
    if (action.type === 'screens' && student && session.state.phase === 'connected') {
      return { ok: true, displays: [{ id: 'canvas', name: 'Écran synthétique · 1280 × 720' }] }
    }
    if (
      action.type === 'share' &&
      student &&
      action.id === 'canvas' &&
      session.state.phase === 'connected'
    ) {
      chosen = true
      return { ok: true }
    }
    if (action.type === 'screenReady' && !chosen) throw new Error('Sélection de test absente')
    if (action.type === 'screenReady' || action.type === 'stop' || action.type === 'leave') chosen = false
    if ((action.type === 'host' || action.type === 'join') && action.ip !== loopback) {
      throw new Error('Seule la boucle locale est autorisée pendant le test')
    }
    try {
      // Dans cet essai seulement, les confirmations natives des actions Live sont réputées acceptées.
      await session.act(action)
      return { ok: true }
    } catch (error) {
      const message = (error as Error).message
      errors.push(message)
      return { ok: false, error: message }
    }
  })
  await page.exposeBinding('classroomImage', ({ frame }, encoded: string) => {
    if (!student || frame !== page.mainFrame()) throw new Error('Image de test inattendue')
    session.sendImage(Buffer.from(encoded, 'base64'))
  })
  await page.addInitScript(injectTestAPI, student)
  ready = true
  await page.goto(origin)
  await session.act({ type: 'refresh' })
  assert.deepEqual(errors, [])
  return { session, errors, images: () => images, volumeActions: () => volumeActions }
}

async function until(description: string, condition: () => boolean) {
  const deadline = performance.now() + 5500
  while (!condition()) {
    if (performance.now() > deadline) assert.fail('Délai dépassé : ' + description)
    await delay(20)
  }
}

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

async function checkWelcome(page: Page, role: API['role']) {
  const teacher = role === 'teacher'
  await page.getByRole('heading', { level: 1, name: 'Studio Link', exact: true }).waitFor()
  assert.match(await page.locator('.edition').innerText(), teacher ? /Professeur/iu : /Élève/iu)
  assert.equal(await button(page, teacher ? 'Rejoindre une séance' : 'Créer une séance').count(), 0)
  assert.equal(await button(page, 'Réglages').count(), teacher ? 0 : 1)
  assert.equal(await button(page, /démo/iu).count(), teacher ? 1 : 0)
  assert.equal(await button(page, /pont/iu).count(), 0)
}

async function assertPicture(page: Page, width: number) {
  await page.waitForFunction((expected) => {
    const image = document.querySelector<HTMLImageElement>('img.frame')
    if (!image?.complete || image.naturalWidth !== expected || image.naturalHeight !== (expected * 9) / 16)
      return false
    const sample = document.createElement('canvas').getContext('2d')!
    sample.drawImage(image, 0, 0)
    const pixel = sample.getImageData(10, 10, 1, 1).data
    return pixel[0]! < 15 && Math.abs(pixel[1]! - 214) < 15 && Math.abs(pixel[2]! - 176) < 15
  }, width)
}

test(
  'Parcours local à deux interfaces, écran synthétique et Live factice',
  { timeout: 55_000 },
  async (t) => {
    const origin = await serveBuild(t)
    const temp = resolve('work/classroom')
    await mkdir(temp, { recursive: true })
    process.env.TMPDIR = temp
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH ?? (process.platform === 'linux' ? '/usr/bin/chromium' : undefined),
      chromiumSandbox: true,
      headless: true,
      env: { ...process.env, HOME: temp },
    })
    t.after(() => browser.close())
    const teacher = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const student = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    assert.notEqual(student.context(), teacher.context())
    const host = await startLiveHost(t)
    if (!host) return
    const prof = await terminal(t, teacher, origin, 0)
    await checkWelcome(teacher, 'teacher')
    await button(teacher, 'Créer une séance').click()
    await teacher.getByLabel('Nom de la salle').fill('Studio de test')
    await teacher.getByRole('combobox').selectOption(loopback)
    await button(teacher, 'Ouvrir la salle').click()
    await until('ouverture de la salle', () => prof.session.state.phase === 'hosting')
    const code = await teacher.locator('dialog .ticket code.code').innerText()
    assert.ok(code === prof.session.state.code)
    const pupil = await terminal(t, student, origin, prof.session.portNumber, host)
    const station = () => prof.session.state.stations[0]!
    await checkWelcome(student, 'student')
    await button(student, 'Réglages').click()
    await student.getByRole('dialog').getByText('Pont Ableton Live').waitFor()
    await student.getByText('Clé configurée').waitFor()
    await button(student, 'Fermer').click()
    await button(student, 'Rejoindre une séance').click()
    await student.getByLabel('Nom du poste').fill('PC test')
    await student.getByLabel('Adresse du professeur').fill(loopback)
    await student.getByLabel('Code de séance').fill(code)
    await button(student, 'Demander l’accès').click()
    await student.getByText('En attente du professeur…').waitFor()
    assert.equal(prof.session.state.stations.length, 0)
    t.diagnostic('Deux contextes Chromium ' + browser.version() + ', ouverture et demande par TLS.')
    await teacher.getByRole('dialog').getByText('PC test').waitFor()
    await button(teacher, 'Admettre').click()
    await student.getByText('Aucun partage actif').waitFor()
    await teacher.getByText('Écran non partagé').waitFor()
    assert.equal(station().data, null)
    assert.equal(prof.images(), 0)
    assert.ok(await button(student, 'Autoriser 5 min').isDisabled())
    await button(student, 'Demander de l’aide').click()
    await teacher.locator('.station .badge').filter({ hasText: 'Aide' }).waitFor()
    await button(teacher, /PC test/).click()
    await button(teacher, 'Accuser réception').click()
    await student.getByText('Le professeur a vu votre demande').waitFor()
    await button(student, 'Retirer la demande').click()
    await button(teacher, 'Retour à la salle').click()
    t.diagnostic('Admission sans droits, demande d’aide et accusé de réception.')

    await button(student, 'Choisir un écran').click()
    await student.getByText('Écran synthétique · 1280 × 720').waitFor()
    assert.equal(prof.images(), 0)
    await button(student, 'Partager cet écran').click()
    await assertPicture(teacher, 560)
    await button(teacher, /PC test/).click()
    await assertPicture(teacher, 1280)
    await button(teacher, 'Agrandir l’écran').click()
    await button(teacher, 'Zoomer').click()
    await teacher.getByText('150 %', { exact: true }).waitFor()
    await teacher.keyboard.press('Escape')
    await button(teacher, 'Agrandir l’écran').waitFor()
    assert.ok(prof.images() >= 2)
    t.diagnostic(
      'Écran de test transmis en JPEG, décodé et vérifié par pixel en 560 × 315 et 1280 × 720, agrandissement et zoom.',
    )

    await button(student, 'Partager Live').click()
    await teacher.getByRole('heading', { name: 'Set de test' }).waitFor()
    for (const page of [teacher, student]) {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    const fader = teacher.getByRole('slider', { name: 'Volume Basse' })
    assert.ok(await fader.isDisabled())
    assert.equal(await fader.inputValue(), '0.5')
    await button(student, 'Autoriser 5 min').click()
    await teacher.getByText('Volumes autorisés').waitFor()
    assert.ok(await fader.isEnabled())
    await fader.press('PageDown')
    await teacher.getByText('Volume confirmé · Basse').waitFor()
    await until('retour du fader depuis Python', () => (station()?.data?.tracks[0]?.volume ?? 1) < 0.5)
    const keyboard = station().data!.tracks[0]!.volume
    assert.equal(keyboard, pupil.session.state.data?.tracks[0]?.volume)
    assert.equal(prof.volumeActions(), 1)
    await fader.scrollIntoViewIfNeeded()
    const bounds = await fader.boundingBox()
    assert.ok(bounds)
    const y = bounds.y + bounds.height / 2
    await teacher.mouse.move(bounds.x + bounds.width * keyboard, y)
    await teacher.mouse.down()
    await teacher.mouse.move(bounds.x + bounds.width * 0.25, y, { steps: 12 })
    assert.equal(prof.volumeActions(), 1)
    await teacher.mouse.up()
    await until(
      'retour après relâchement du fader',
      () => (station()?.data?.tracks[0]?.volume ?? 1) < keyboard,
    )
    assert.equal(prof.volumeActions(), 2)
    const value = station().data!.tracks[0]!.volume
    assert.equal(value, pupil.session.state.data?.tracks[0]?.volume)
    assert.equal(station().data!.tracks[1]?.volume, 0.6)
    await button(student, 'Retirer l’accès').click()
    await teacher.getByText('Lecture seule', { exact: true }).waitFor()
    assert.ok(await fader.isDisabled())
    assert.equal(Number(await fader.inputValue()), value)
    t.diagnostic(
      'Set factice, fader en lecture seule puis autorisé, clavier et souris confirmés par Python : 0.5 → ' +
        keyboard +
        ' → ' +
        value +
        ', droit retiré.',
    )

    await button(student, 'Masquer l’écran').click()
    await teacher.getByText('Écran non partagé').waitFor()
    assert.equal(station().screen, false)
    assert.equal(station().live, true)
    assert.equal(Number(await fader.inputValue()), value)
    await button(student, 'Choisir un écran').click()
    await button(student, 'Partager cet écran').click()
    await assertPicture(teacher, 1280)
    await button(student, 'Arrêter les partages').click()
    await student.getByText('Aucun partage actif').waitFor()
    await teacher.getByText('Écran non partagé').waitFor()
    await teacher.getByText('Session non partagée').waitFor()
    assert.equal(await teacher.locator('img.frame').count(), 0)
    assert.equal(await fader.count(), 0)
    assert.equal(station().data, null)
    assert.equal(station().writable, false)
    const tracks = await student.evaluate(() =>
      (window as unknown as TestWindow).fakeTracks.map((t) => t.readyState),
    )
    assert.deepEqual(tracks, ['ended', 'ended'])
    await button(teacher, 'Retour à la salle').click()
    await button(teacher, 'Terminer').click()
    await button(teacher, 'Terminer la séance').click()
    await checkWelcome(student, 'student')
    await checkWelcome(teacher, 'teacher')
    t.diagnostic('Arrêt élève, source synthétique terminée, disparition des données et fin de séance.')
    assert.deepEqual(prof.errors, [])
    assert.deepEqual(pupil.errors, [])
  },
)
