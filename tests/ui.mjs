/** Démo Web du bundle de production, sans injection d'API Electron ni accès périphérique. */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, relative, resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright-core'

const output = resolve('work/ui')
const sizes = [
  [920, 625],
  [1370, 890],
  [1920, 1080],
  [390, 844],
]

async function serve(t) {
  const root = resolve('dist/ui')
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  }
  // La requête ne sert qu'à retrouver une ressource déjà chargée en mémoire.
  const bundle = new Map()
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    const type = types[extname(entry.name)]
    if (!type || !entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    bundle.set('/' + relative(root, path).replaceAll('\\', '/'), { type, content: await readFile(path) })
  }
  assert.ok(bundle.has('/index.html'), 'Exécuter npm run build avant npm run test:ui.')
  const server = createServer((req, res) => {
    const file = req.method === 'GET' && bundle.get(req.url)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': file.type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(file.content)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return 'http://127.0.0.1:' + server.address().port
}

function button(root, name) {
  return root.getByRole('button', { name, exact: typeof name === 'string' })
}

async function visit(t, browser, origin, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  t.after(() => page.close())
  page.setDefaultTimeout(7500)
  const problems = new Set()
  page.on('pageerror', (e) => problems.add(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.add(msg.text())
  })
  page.on('response', (r) => {
    if (!r.ok()) problems.add(r.status() + ' ' + r.url())
  })
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    problems.add('Requête extérieure à la démo locale')
    return route.abort()
  })
  async function check(step) {
    const failures = await page.evaluate(async () => {
      await document.fonts.ready
      const issues = []
      const elements = document.querySelectorAll(
        'html,body,main,aside,dialog,.workspace,.station,.screen-title,.tools,.stats,header,.tracks,.btn,.nav,.badge,.tag,h1,h2,h3,button[aria-label]',
      )
      for (const el of elements) {
        const box = el.getBoundingClientRect()
        if (!box.width || !box.height) continue
        if (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1)
          issues.push(
            'Débordement horizontal de ' +
              el.localName +
              '.' +
              el.className +
              ' (' +
              el.clientWidth +
              ' / ' +
              el.scrollWidth +
              ')',
          )
      }
      for (const el of document.querySelectorAll('button:not(:disabled),input[aria-label]')) {
        if (!el.getClientRects().length) continue
        if (el.clientWidth < 22 || (el.clientHeight < 22 && el.type !== 'range'))
          issues.push('Commande trop petite ' + (el.getAttribute('aria-label') || el.className))
      }
      for (const img of document.images) {
        try {
          await img.decode()
        } catch {
          issues.push('Illustration indisponible ' + img.alt)
        }
      }
      if (![...document.fonts].some((font) => font.status === 'loaded' && font.family.includes('Inter')))
        issues.push('Police Inter non chargée')
      return issues
    })
    for (const failure of failures) problems.add(step + ' · ' + failure)
    await page.screenshot({ path: join(output, width + '-' + step + '.png'), animations: 'disabled' })
  }

  await page.goto(origin + '/index.html')
  const launch = button(page, /Explorer la démo/i)
  await launch.waitFor()
  assert.equal(await page.evaluate(() => typeof window.studio), 'undefined')
  await check('accueil')
  await launch.click()
  const stations = page.locator('button.station')
  await stations.first().waitFor()
  assert.equal(await stations.count(), 16)
  assert.equal(await stations.getByRole('img', { name: /illustration/i }).count(), 15)
  assert.equal(await page.locator('img.frame').count(), 0)
  await check('mosaique')
  const density = page.getByRole('slider', { name: /taille/i })
  if (await density.isVisible()) {
    const prior = Number(await density.inputValue())
    await density.press('End')
    assert.ok(Number(await density.inputValue()) > prior)
  }
  const list = button(page, 'Liste')
  const grid = button(page, 'Mosaïque')
  await list.click()
  assert.equal(await list.getAttribute('aria-pressed'), 'true')
  await check('liste')
  const search = page.getByRole('textbox', { name: /rechercher/i })
  await search.fill('  pC 07 ')
  assert.equal(await stations.count(), 1)
  await button(page, /PC 07/).waitFor()
  await search.fill('xyz-absent')
  assert.equal(await stations.count(), 0)
  await button(page, 'Effacer').click()
  assert.equal(await stations.count(), 16)
  await grid.click()
  assert.equal(await grid.getAttribute('aria-pressed'), 'true')

  await button(page, /^Demandes/).click()
  assert.equal(await stations.count(), 2)
  await button(page, /PC 03/).click()
  const fader = page.getByRole('slider', { name: 'Volume Kick' })
  assert.ok(await fader.isDisabled())
  await button(page, /Accuser réception/i).click()
  await page.getByText('Demande vue').waitFor()
  await button(page, 'Retour à la salle').click()
  assert.equal(await page.locator('.station.raised').count(), 1)
  assert.equal(await page.locator('.station .badge.seen').count(), 1)
  await button(page, 'Supervision').click()
  await button(page, /PC 10/).click()
  const expand = button(page, 'Agrandir l’écran')
  assert.ok(await expand.isDisabled())
  assert.equal(await page.getByRole('slider').count(), 0)
  await button(page, 'Retour à la salle').click()

  await button(page, /PC 07/).click()
  assert.ok(await fader.isEnabled())
  await check('poste')
  const back = await button(page, 'Retour à la salle').boundingBox()
  assert.ok(back && back.y >= 0, 'En-tête visible lors de l’ouverture du poste')
  await expand.click()
  const more = button(page, 'Zoomer')
  const less = button(page, 'Réduire')
  assert.ok(await less.isDisabled())
  // La matrice du SVG représente l’agrandissement réel du dessin, bandes de fond exclues.
  const scene = page.locator('.viewport svg[role=img]')
  const initial = await scene.evaluate((svg) => svg.getScreenCTM().a)
  await more.click()
  await page.getByText('150 %', { exact: true }).waitFor()
  const ratio = (await scene.evaluate((svg) => svg.getScreenCTM().a)) / initial
  assert.ok(Math.abs(ratio - 1.5) < 0.02)
  await check('zoom')
  for (let n = 0; n < 3; n++) await more.click()
  assert.ok(await more.isDisabled())
  assert.ok(
    await scene.evaluate((svg) => {
      const transform = svg.getScreenCTM()
      const area = svg.closest('.viewport').getBoundingClientRect()
      const center = new DOMPoint(area.x + area.width / 2, area.y + area.height / 2).matrixTransform(
        transform.inverse(),
      )
      return (
        svg.viewBox.baseVal.width > center.x &&
        center.x > 0 &&
        svg.viewBox.baseVal.height > center.y &&
        center.y > 0
      )
    }),
    'Le dessin reste visible au zoom maximal',
  )
  await less.click()
  await page.keyboard.press('Escape')
  await expand.waitFor()

  const start = Number(await fader.inputValue())
  await fader.press('PageDown')
  assert.ok(Number(await fader.inputValue()) < start)
  await button(page, 'Link Audio').click()
  const dialog = page.getByRole('dialog', { name: /Link Audio/ })
  await dialog.waitFor()
  await dialog.getByText(/ASIO/).waitFor()
  await dialog.getByText(/Audio From/).waitFor()
  await check('audio')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await button(page, 'Retour à la salle').click()
  await button(page, /PC 07/).click()
  assert.ok(Number(await fader.inputValue()) < start)
  await button(page, 'Retour à la salle').click()
  await button(page, 'Quitter la démo').click()
  const exit = button(page.getByRole('dialog'), 'Quitter la démo')
  await button(page.getByRole('dialog'), 'Annuler').click()
  assert.equal(await stations.count(), 16)
  await button(page, 'Quitter la démo').click()
  await exit.click()
  await launch.waitFor()
  assert.equal(await stations.count(), 0)

  // Une nouvelle démonstration rétablit les deux demandes et le volume de départ.
  await launch.click()
  await button(page, /PC 07/).waitFor()
  assert.equal(await page.locator('.station.raised').count(), 2)
  await button(page, /PC 07/).click()
  assert.equal(Number(await fader.inputValue()), start)
  await button(page, 'Retour à la salle').click()
  await button(page, 'Quitter la démo').click()
  await exit.click()
  await launch.waitFor()
  assert.deepEqual([...problems], [])
}

async function motion(t, browser, origin, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  })
  t.after(() => page.close())
  page.setDefaultTimeout(7500)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(origin + '/index.html')
  const icon = page.locator('.app-icon')
  const wave = page.locator('canvas.wave')
  const still = () => wave.evaluate((c) => c.toDataURL())
  const sample = async (ms) =>
    page.evaluate((ms) => {
      const group = document.querySelector('.welcome').getAnimations({ subtree: true })
      for (const animation of group) {
        animation.pause()
        animation.currentTime = ms
      }
      const el = document.querySelector('.app-icon')
      const box = el.getBoundingClientRect()
      return {
        count: group.length,
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        width: box.width,
        opacity: Number(getComputedStyle(el).opacity),
        text: Number(getComputedStyle(document.querySelector('.identity')).opacity),
      }
    }, ms)
  await icon.waitFor({ state: 'attached' })
  const start = await sample(400)
  assert.ok(start.count >= 5, 'L’ouverture démarre dès le premier affichage')
  assert.ok(Math.abs(start.x - width / 2) < 1 && Math.abs(start.y - height / 2) < 2, JSON.stringify(start))
  assert.ok(start.opacity > 0.9 && !start.text)
  await page.screenshot({ path: join(output, width + '-centre.png') })
  const travel = await sample(900)
  assert.ok(travel.y < start.y - 5 && travel.width < start.width)
  await page.screenshot({ path: join(output, width + '-mouvement.png') })
  await page.evaluate(() =>
    document
      .querySelector('.welcome')
      .getAnimations({ subtree: true })
      .forEach((a) => a.play()),
  )
  await page.waitForFunction(
    () => document.querySelector('.welcome').getAnimations({ subtree: true }).length === 0,
  )
  const end = await sample(0)
  assert.ok(end.y < travel.y && end.width < travel.width && end.text === 1)
  assert.equal(await icon.count(), 1)
  await page.screenshot({ path: join(output, width + '-arrivee.png') })
  const initial = await still()
  await page.waitForTimeout(300)
  assert.ok(initial !== (await still()), 'Onde active après la fin de l’entrée')
  await button(page, 'Mettre l’onde en pause').click()
  const frozen = await still()
  await page.waitForTimeout(240)
  assert.ok(frozen === (await still()), 'Pause stable')
  await button(page, 'Animer l’onde').click()
  await page.waitForTimeout(260)
  assert.ok(frozen !== (await still()), 'Reprise de l’onde')
  await button(page, 'Rejouer l’animation').click()
  assert.ok((await sample(410)).count >= 5)
  await page.keyboard.press('Escape')
  assert.equal((await sample(0)).count, 0, 'Échap interrompt l’entrée')
  await button(page, 'Rejouer l’animation').click()
  await page.setViewportSize({ width: width + 110, height: height + 8 })
  await page.waitForFunction(() => document.querySelector('.splash').getAnimations().length === 0)
  assert.ok(Math.abs((await icon.boundingBox()).x + end.width / 2 - (width + 110) / 2) < 3)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button(page, 'Rejouer l’animation').waitFor({ state: 'hidden' })
  const reduced = await still()
  await page.waitForTimeout(250)
  assert.ok(reduced === (await still()), 'La préférence système met fin au mouvement')
  await page.reload()
  await icon.waitFor()
  assert.equal((await sample(0)).count, 0, 'Pas d’entrée en mouvement réduit')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await button(page, 'Explorer la démo').click()
  await button(page, 'Quitter la démo').click()
  await button(page.getByRole('dialog'), 'Quitter la démo').click()
  await icon.waitFor()
  assert.equal(
    await page.locator('.splash').evaluate((el) => el.getAnimations().length),
    0,
    'Pas de nouvelle introduction au retour',
  )
  assert.deepEqual(errors, [])
  t.diagnostic(
    'Centre puis arrivée du logo (px) ' +
      start.y.toFixed(1) +
      ' → ' +
      travel.y.toFixed(1) +
      ' → ' +
      end.y.toFixed(1),
  )
}

test('Démo locale sur le bundle de production', async (t) => {
  const origin = await serve(t)
  await mkdir(output, { recursive: true })
  process.env.TMPDIR = output
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ?? (process.platform === 'linux' ? '/usr/bin/chromium' : undefined),
    chromiumSandbox: true,
    headless: true,
    env: {
      ...process.env,
      HOME: output,
      XDG_CONFIG_HOME: join(output, 'config'),
      XDG_CACHE_HOME: join(output, 'cache'),
    },
  })
  t.after(() => browser.close())
  t.diagnostic('Chromium ' + browser.version() + ' · captures dans work/ui/')
  for (const [w, h] of [
    [1370, 890],
    [390, 844],
  ]) {
    await t.test('Entrée et onde animée ' + w, async (sub) => motion(sub, browser, origin, w, h))
  }
  for (const [width, height] of sizes) {
    await t.test(width + ' × ' + height, async (sub) => visit(sub, browser, origin, width, height))
  }
})
