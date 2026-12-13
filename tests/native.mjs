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
  const actionName = { teacher: 'Créer une séance', student: 'Rejoindre une séance' }
  const button = (w, name) => w.getByRole('button', { name, exact: true })
  const click = (w, name) => button(w, name).click()
  async function checkWelcome(w, role) {
    const teacher = role === 'teacher'
    await w.getByRole('heading', { level: 1, name: 'Studio Link', exact: true }).waitFor()
    assert.equal(await w.evaluate(() => window.studio.role), role)
    assert.match(await w.locator('.edition').innerText(), teacher ? /Professeur/iu : /Élève/iu)
    assert.ok(await button(w, actionName[role]).isEnabled())
    assert.equal(await button(w, actionName[teacher ? 'student' : 'teacher']).count(), 0)
    assert.equal(await button(w, 'Réglages').count(), teacher ? 0 : 1)
    assert.equal(await w.getByRole('button', { name: /démo/iu }).count(), teacher ? 1 : 0)
    assert.equal(await w.getByRole('button', { name: /pont/iu }).count(), 0)
  }
  async function main(role) {
    const app = await electron.launch({
      // Même racine de test : la séparation des profils incombe aux applications.
      args: ['--user-data-dir=' + join(tmp, 'profiles'), '.', '--role=' + role],
      chromiumSandbox: true,
      timeout: 16000,
    })
    apps.push(app)
    app.on('window', (w) => w.on('pageerror', (e) => errors.push(e.message)))
    await app.firstWindow()
    for (let i = 0; i < 60; i++) {
      for (const w of app.windows()) {
        const opening = button(w, actionName[role])
        if ((await opening.count()) && (await opening.isEnabled())) {
          w.setDefaultTimeout(7500)
          await w.evaluate(() => document.fonts.ready)
          await checkWelcome(w, role)
          if (process.env.STUDIO_LINK_TEST_SCREENSHOTS === '1') {
            await w.waitForFunction(
              () => document.querySelector('.welcome').getAnimations({ subtree: true }).length === 0,
            )
            await w.screenshot({ path: resolve('work', role + '-home.png') })
          }
          return w
        }
      }
      await new Promise((r) => setTimeout(r, 200))
    }
    throw Error('Aucune fenêtre principale')
  }
  async function denied(w, actions) {
    // Utiliser directement le preload pour exercer l’IPC, même si les boutons sont absents.
    for (const action of actions) {
      const result = await w.evaluate((a) => window.studio.act(a), action)
      assert.equal(result.ok, false, 'Action acceptée par erreur : ' + action.type)
      assert.equal(result.error, 'Action indisponible dans cette édition.', action.type)
    }
  }
  try {
    const prof = await main('teacher')
    const pupil = await main('student')
    const profiles = await Promise.all(
      apps.map((instance) =>
        instance.evaluate(({ app }) => [app.getPath('userData'), app.getPath('sessionData')]),
      ),
    )
    for (const paths of profiles) {
      for (const path of paths) assert.ok(path.startsWith(tmp + '/'))
    }
    assert.notEqual(profiles[0][0], profiles[1][0])
    assert.notEqual(profiles[0][1], profiles[1][1])
    await prof.evaluate(() => localStorage.setItem('test-isolation', 'teacher'))
    assert.equal(await pupil.evaluate(() => localStorage.getItem('test-isolation')), null)
    await apps[0].evaluate(({ dialog }) => {
      globalThis.teacherDialogs = 0
      dialog.showOpenDialog = async () => {
        globalThis.teacherDialogs++
        return { canceled: true, filePaths: [] }
      }
    })
    await denied(prof, [
      { type: 'join', ip: '127.0.0.1', name: 'Test', code: 'A'.repeat(16) },
      { type: 'install' },
      { type: 'forget' },
      { type: 'agent', enabled: false },
      { type: 'screens' },
      { type: 'share', id: 'test' },
      { type: 'screenReady' },
      { type: 'screenOff' },
      { type: 'live', enabled: true },
      { type: 'write', enabled: true },
      { type: 'help', enabled: true },
      { type: 'stop' },
    ])
    assert.equal(await apps[0].evaluate(() => globalThis.teacherDialogs), 0)
    await denied(pupil, [
      { type: 'host', ip: '127.0.0.1', room: 'Test' },
      { type: 'rotate' },
      { type: 'decide', id: 'test', accept: true },
      { type: 'focus', id: 'test' },
      { type: 'remove', id: 'test' },
      { type: 'seen', id: 'test' },
      { type: 'volume', id: 'test', track: '0'.repeat(16), value: 0.1 },
    ])
    console.log('Éditions, profils et stockage séparés. Refus des actions IPC de l’autre rôle.')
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
    await pupil.getByRole('dialog').getByText('Pont Ableton Live').waitFor()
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
    await click(prof, actionName.teacher)
    await click(prof, 'Ouvrir la salle')
    const [ip, code] = await Promise.all([0, 1].map((i) => prof.locator('.ticket code').nth(i).innerText()))
    await click(pupil, actionName.student)
    await pupil.getByLabel('Adresse du professeur').fill(ip)
    await pupil.getByLabel('Code de séance').fill(code)
    await click(pupil, 'Demander l’accès')
    await click(prof, 'Admettre')
    await pupil.getByText('Aucun partage actif').waitFor()
    await denied(prof, [{ type: 'help', enabled: true }])
    await denied(pupil, [{ type: 'rotate' }])
    const bar = apps[1].windows().find((w) => w !== pupil)
    await click(bar, 'Options pour Studio Link')
    await bar.getByText('Demander de l’aide', { exact: true }).click()
    await prof.locator('.station.raised').click()
    await click(prof, 'Accuser réception')
    await pupil.getByText('Le professeur a vu votre demande').waitFor()
    assert.equal((await pupil.evaluate(() => window.studio.act({ type: 'screenReady' }))).ok, false)
    console.log('Appairage, aide et refus de capture sans autorisation.')
    await click(prof, 'Demander le contrôle')
    await click(bar, 'Refuser la demande de contrôle')
    await prof.getByText('Demande refusée').waitFor()
    await click(bar, 'Partager mon écran…')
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
    await bar.getByText('Écran · Live · Volumes').waitFor()
    assert.equal(await bar.evaluate(() => window.studio.role), 'student')
    const bounds = await apps[1].evaluate(({ BrowserWindow, screen }) => {
      const w = BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())
      return { box: w.getBounds(), area: screen.getPrimaryDisplay().workArea }
    })
    assert.equal(bounds.box.x + bounds.box.width, bounds.area.x + bounds.area.width - 12)
    assert.equal(bounds.box.y + bounds.box.height, bounds.area.y + bounds.area.height - 12)
    assert.ok(await bar.locator('.indicator strong').evaluate((el) => el.scrollHeight <= 32))
    assert.ok(await bar.locator('.indicator img').isVisible())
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
    await checkWelcome(pupil, 'student')
    assert.deepEqual(errors, [])
    console.log('Événement de verrouillage simulé. Séance fermée sans reprise.')
  } finally {
    python?.kill()
    for (const app of apps.reverse()) await app.close().catch(() => app.process().kill())
  }
}
