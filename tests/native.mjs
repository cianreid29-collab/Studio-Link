/**
 * Linux uniquement. Démarre son propre écran Xvfb isolé. Ni écran utilisateur
 * ni installation Live. Les confirmations natives et l'objet Song sont doublés.
 */
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright-core'

assert.equal(process.platform, 'linux', 'Ce test nécessite Linux et xvfb-run.')
if (!process.send) {
  mkdirSync('work', { recursive: true })
  const tmp = mkdtempSync(resolve('work/native-'))
  const childEnv = {
    ...process.env,
    HOME: tmp,
    TMPDIR: tmp,
    XDG_RUNTIME_DIR: tmp,
    XDG_CACHE_HOME: tmp,
    XDG_CONFIG_HOME: tmp,
  }
  for (const name of ['DISPLAY', 'WAYLAND_DISPLAY', 'DBUS_SESSION_BUS_ADDRESS', 'XAUTHORITY'])
    delete childEnv[name]
  // Le processus secondaire reçoit son environnement X11 uniquement de xvfb-run.
  try {
    execFileSync(
      'xvfb-run',
      [
        '-a',
        '-n',
        '45319',
        '-s',
        '-screen 0 1600x1000x24 -nolisten unix -listen local -nopn -noreset',
        process.execPath,
        '--input-type=module',
        '-e',
        "import {fork} from 'node:child_process';const t=fork('tests/native.mjs',[],{execArgv:[]});t.once('exit',code=>process.exit(code??1))",
      ],
      { env: childEnv, stdio: 'inherit', timeout: 85000 },
    )
  } finally {
    rmSync(tmp, { force: true, recursive: true })
  }
} else {
  const tmp = process.env.TMPDIR
  assert.ok(tmp.startsWith(resolve('work/native-')) && process.env.DISPLAY?.startsWith(':45'))
  assert.ok(process.env.XAUTHORITY.startsWith(tmp))
  const apps = [],
    errors = []
  let python
  async function main(who) {
    const app = await electron.launch({
      args: ['--user-data-dir=' + join(tmp, who), '.'],
      chromiumSandbox: true,
      timeout: 16000,
    })
    apps.push(app)
    app.on('window', (w) => w.on('pageerror', (e) => errors.push(e.message)))
    await app.firstWindow()
    for (let i = 0; i < 60; i++) {
      for (const w of app.windows()) {
        if (await w.locator('.welcome .role:enabled').count()) {
          w.setDefaultTimeout(7500)
          await w.evaluate(() => document.fonts.ready)
          return w
        }
      }
      await new Promise((r) => setTimeout(r, 200))
    }
    throw Error('Aucune fenêtre principale')
  }
  const click = (w, name) => w.getByRole('button', { name, exact: true }).click()
  try {
    const prof = await main('prof')
    const pupil = await main('pupil')
    const target = join(tmp, 'Remote Scripts')
    mkdirSync(target)
    // Le sélecteur ne peut viser que le dossier temporaire du test. La première
    // confirmation est refusée, les deux suivantes acceptées dans ce banc d'essai.
    await apps[1].evaluate(({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
      let count = 0
      dialog.showMessageBox = async () => ({ response: count++ === 0 ? 0 : 1, checkboxChecked: false })
    }, target)
    await click(pupil, 'Réglages')
    await click(pupil, 'Installer le pont')
    await pupil.getByText('Clé configurée').waitFor()
    await click(pupil, 'Fermer')
    const script = join(target, 'StudioLink')
    assert.ok(readFileSync(join(script, 'server.py')).equals(readFileSync('bridge/StudioLink/server.py')))
    python = spawn(
      'python3',
      [
        '-B',
        '-u',
        '-c',
        [
          'import sys,time',
          'sys.path.insert(0,sys.argv[1])',
          'sys.path.append("bridge/tests")',
          'from fake_host import song',
          'from StudioLink.server import Server, read_key',
          'server=Server(read_key(sys.argv[1]+"/StudioLink/studio-link.key"))',
          'fixture=song()',
          'print("ready")',
          'end=time.monotonic()+65',
          'while time.monotonic()<end:',
          '    server.tick(lambda: fixture)',
          '    time.sleep(0.05)',
        ].join('\n'),
        target,
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    )
    await Promise.race([
      once(createInterface({ input: python.stdout }), 'line'),
      once(python, 'exit').then(() => {
        throw Error('Pont indisponible')
      }),
    ])
    console.log('Electron · Installation locale, serveur Python, hôte Live factice.')
    await prof.locator('.role').first().click()
    await click(prof, 'Ouvrir la salle')
    const [ip, code] = await Promise.all([0, 1].map((i) => prof.locator('.ticket code').nth(i).innerText()))
    await pupil.locator('.role.violet').click()
    await pupil.getByLabel('Adresse du professeur').fill(ip)
    await pupil.getByLabel('Code de séance').fill(code)
    await click(pupil, 'Demander l’accès')
    await click(prof, 'Admettre')
    await click(pupil, 'Demander de l’aide')
    await prof.locator('.station.raised').click()
    await click(prof, 'Accuser réception')
    await pupil.getByText('Le professeur a vu votre demande').waitFor()
    assert.equal((await pupil.evaluate(() => window.studio.act({ type: 'screenReady' }))).ok, false)
    console.log('Appairage, aide et refus de capture sans autorisation.')
    await click(pupil, 'Choisir un écran')
    await click(pupil, 'Partager cet écran')
    await prof.waitForFunction(() => document.querySelector('.frame')?.naturalWidth === 1600, null, {
      timeout: 8500,
    })
    assert.equal(await prof.locator('.frame').evaluate((x) => x.naturalHeight), 1000)
    console.log('Capture réelle Xvfb 1 600 × 1 000 reçue et décodée.')
    await click(pupil, 'Partager Live')
    await pupil.waitForTimeout(300)
    assert.equal(await prof.getByRole('slider').count(), 0)
    await click(pupil, 'Partager Live')
    const slider = prof.getByRole('slider', { name: 'Volume Basse' })
    await slider.waitFor()
    assert.ok(await slider.isDisabled())
    await click(pupil, 'Autoriser 5 min')
    await prof.getByText('Volumes autorisés').waitFor()
    await slider.press('PageDown')
    await prof.getByText('Volume confirmé · Basse').waitFor()
    await prof.waitForFunction(() => document.querySelector('input[type="range"]')?.value === '0.4')
    const bar = apps[1].windows().find((w) => w !== pupil)
    await bar.getByText('Écran · Live · Volumes').waitFor()
    await click(bar, 'Arrêter')
    await prof.getByText('Écran non partagé').waitFor()
    await prof.getByText('Session non partagée').waitFor()
    assert.equal(await prof.locator('img.frame').count(), 0)
    console.log('Lecture refusée, puis autorisée. Fader de 50 à 40 %. Arrêt depuis le bandeau.')
    await click(pupil, 'Choisir un écran')
    await click(pupil, 'Partager cet écran')
    await prof.locator('img.frame[src]').waitFor()
    await apps[1].evaluate(({ dialog }) => {
      dialog.showMessageBox = () =>
        new Promise((resolve) => {
          globalThis.finishConsent = () => resolve({ response: 1, checkboxChecked: false })
        })
    })
    await click(pupil, 'Partager Live')
    for (let i = 0; i < 30 && !(await apps[1].evaluate(() => !!globalThis.finishConsent)); i++)
      await pupil.waitForTimeout(100)
    await click(bar, 'Arrêter')
    await apps[1].evaluate(() => globalThis.finishConsent())
    await pupil.getByText('Autorisation annulée.').waitFor()
    assert.equal(await prof.getByRole('slider').count(), 0)
    await pupil.getByText('Aucun partage actif').waitFor()
    console.log('Arrêt élève prioritaire sur une autorisation antérieure encore en attente.')
    await click(pupil, 'Choisir un écran')
    await click(pupil, 'Partager cet écran')
    await prof.locator('img.frame[src]').waitFor()
    await apps[1].evaluate(({ powerMonitor }) => powerMonitor.emit('lock-screen'))
    await prof.getByText('La salle est ouverte').waitFor()
    await pupil.getByText('Bienvenue dans Studio Link').waitFor()
    assert.deepEqual(errors, [])
    console.log('Événement de verrouillage simulé. Séance fermée sans reprise.')
  } finally {
    python?.kill()
    for (const app of apps.reverse()) await app.close().catch(() => app.process().kill())
  }
}
