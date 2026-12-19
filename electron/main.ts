import { spawn } from 'node:child_process'
import { hostname } from 'node:os'
import { assistanceTarget } from './assistance.js'
import { openMobile } from './mobile.js'
import { listen, rosterSchema } from './classroom.js'
import { renameSync } from 'node:fs'
import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  powerMonitor,
  safeStorage,
  screen,
  session,
  Tray,
  shell,
  type DesktopCapturerSource,
} from 'electron'
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { actionSchema, emptyState, type State, type Response } from '../shared/model.js'
import { canAct, resolveRole } from './edition.js'
import { Session } from './session.js'
import { installBridge, defaultScripts } from './bridge.js'

app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-domain-reliability')
const root = app.getAppPath()
const metadata = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const role = resolveRole(app.isPackaged, metadata.studioRole, process.argv)
const student = role === 'student'
const product = student ? 'Studio Link Élève' : 'Studio Link Professeur'
app.setName(product)
if (process.platform === 'win32') app.setAppUserModelId('org.studiolink.classroom.' + role)
// Le verrou d'instance, Chromium et le coffre de clés sont propres à chaque édition.
const base = app.commandLine.getSwitchValue('user-data-dir') || app.getPath('appData')
const profile = resolve(base, 'studio-link-' + role)
mkdirSync(profile, { recursive: true, mode: 0o700 })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const ui = join(root, 'dist', 'ui', 'index.html')
const secretFile = join(app.getPath('userData'), 'live-key.bin')
const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'
const canAgent = student && app.isPackaged && (isWin || isMac)
const loginArgs = isWin ? ['--studio-agent'] : []
const loginEnabled = () => canAgent && app.getLoginItemSettings({ args: loginArgs }).openAtLogin
const asset = (file: string) => join(root, 'dist', 'brand', file + '.png')
let win: BrowserWindow
let bar: BrowserWindow | undefined
let tray: Tray
let closing = false
let key = ''
const suggestedName = hostname().split('.')[0]?.slice(0, 40)
let trayStatus = ''
let choices: DesktopCapturerSource[] = []
let permit: { source: DesktopCapturerSource; epoch: number; expires: number; used: boolean } | undefined
let lastFrame = 0
let gear = false
let installBusy = false
let revocation = 0
let mobile: Awaited<ReturnType<typeof openMobile>> | undefined
let startingMobile = false
const runtime = new Session(render, (frame) => {
  mobile?.frame(frame)
  if (alive(win)) win.webContents.send('image', frame)
})
function alive(w: BrowserWindow | undefined): w is BrowserWindow {
  return !!w && !w.isDestroyed() && !w.webContents.isDestroyed() && !w.webContents.isCrashed()
}
function show() {
  if (!alive(win)) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
function revoke() {
  ++revocation
  permit = undefined
  choices = []
  if (alive(win)) win.webContents.send('revoke')
}
function stop() {
  revoke()
  runtime.stop()
}
function leave(reason = '') {
  revoke()
  runtime.leave(reason)
}
function displayTray(s: State) {
  const active = s.screen || s.live
  const icon = s.writeUntil ? 'intervention' : active ? 'sharing' : s.phase === 'idle' ? 'idle' : 'ready'
  const status = s.writeUntil
    ? 'Volumes autorisés'
    : active
      ? [s.screen ? 'Écran partagé' : '', s.live ? 'Live partagé' : ''].filter(Boolean).join(' · ')
      : s.phase === 'idle'
        ? 'En attente · Aucun partage'
        : s.phase === 'hosting'
          ? 'Professeur · Séance ouverte'
          : 'Élève · Aucun partage'
  if (!tray || tray.isDestroyed() || trayStatus === status) return
  trayStatus = status
  const img = nativeImage.createFromPath(asset('tray-' + icon)).resize({ height: isMac ? 19 : 22 })
  tray.setImage(img)
  tray.setToolTip(product + ' · ' + status)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: status, enabled: false },
      { label: 'Afficher ' + product, click: show },
      ...(student ? [{ label: 'Arrêter les partages Studio Link', enabled: active, click: stop }] : []),
      {
        label: 'Quitter la séance',
        enabled: s.phase !== 'idle',
        click: () => leave('Séance quittée. Coupez aussi Link Audio dans Live.'),
      },
      { type: 'separator' },
      { label: 'Quitter ' + product, click: () => app.quit() },
    ]),
  )
}
let expanded = false
function positionBar() {
  if (!alive(bar)) return
  const area = screen.getPrimaryDisplay().workArea
  const height = expanded ? 220 : 44
  bar.setBounds({ x: area.x + area.width - 320, y: area.y + area.height - height - 12, width: 308, height })
}
function render(s: State) {
  if (mobile) {
    if (s.phase !== 'hosting') {
      mobile.close()
      mobile = undefined
    } else mobile.sync()
  }
  if (s.phase !== 'connected') {
    choices = []
    permit = undefined
  }
  if (alive(win)) {
    // Une séance avec capture doit rester active même si l’élève réduit sa fenêtre.
    if (student && win.webContents.getBackgroundThrottling() === s.screen)
      win.webContents.setBackgroundThrottling(!s.screen)
    win.webContents.send(
      'state',
      student ? { ...s, suggestedName } : mobile ? { ...s, mobile: mobile.info() } : s,
    )
  }
  // A login launch keeps the visible session bar without stealing focus from Live.
  displayTray(s)
  if (!alive(bar)) return
  if (s.phase === 'connected') {
    // No names, codes, images, or track data in the floating indicator.
    bar.webContents.send('state', {
      ...emptyState,
      expanded,
      mobileCount: s.mobileCount,
      phase: s.phase,
      assistance: s.assistance,
      help: s.help,
      screen: s.screen,
      live: s.live,
      writeUntil: s.writeUntil,
    })
    if (!bar.isVisible()) {
      positionBar()
      bar.showInactive()
    }
  } else if (bar.isVisible()) {
    expanded = false
    bar.webContents.send('state', emptyState)
    bar.hide()
  }
}
function protect(w: BrowserWindow, indicator = false) {
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  w.webContents.on('will-attach-webview', (e) => e.preventDefault())
  w.webContents.on('before-input-event', (e, k) => {
    if (k.key === 'F5' || ((k.meta || k.control) && k.key.toLowerCase() === 'r')) e.preventDefault()
  })
  w.webContents.on('render-process-gone', () => {
    leave('Séance fermée par sécurité.')
    if (!closing) app.quit()
  })
  w.on('unresponsive', () => {
    if (runtime.state.phase !== 'idle') leave('Partage interrompu. Interface bloquée.')
  })
  if (indicator) {
    w.on('close', (e) => {
      if (!closing) {
        e.preventDefault()
        stop()
      }
    })
  } else {
    w.on('close', () => {
      if (!closing) app.quit()
    })
  }
}
function createWindow(indicator: boolean) {
  const area = screen.getPrimaryDisplay().workArea
  const w = new BrowserWindow({
    title: product,
    show: false,
    paintWhenInitiallyHidden: false,
    backgroundColor: '#0B0F14',
    icon: isWin
      ? join(app.isPackaged ? process.resourcesPath : join(root, 'assets'), 'brand', 'studio-link.ico')
      : asset('app-icon-soft-glass'),
    ...(indicator
      ? {
          width: 308,
          height: 44,
          x: area.x + area.width - 320,
          y: area.y + area.height - 56,
          frame: false,
          skipTaskbar: true,
          resizable: false,
          minimizable: false,
          alwaysOnTop: true,
          fullscreenable: false,
        }
      : { width: 1370, height: 890, minWidth: 920, minHeight: 625, autoHideMenuBar: true }),
    webPreferences: {
      preload: join(root, 'dist', 'electron', 'preload.cjs'),
      additionalArguments: ['--studio-edition=' + role, ...(indicator ? ['--studio-indicator'] : [])],
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      devTools: false,
      backgroundThrottling: true,
      spellcheck: false,
    },
  })
  if (indicator) {
    w.setAlwaysOnTop(true, 'screen-saver')
    if (isMac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  w.on('page-title-updated', (event) => event.preventDefault())
  protect(w, indicator)
  return w
}
function ensureConnected() {
  if (runtime.state.phase !== 'connected' || !alive(bar)) throw new Error('Aucune séance autorisée.')
}
async function install(quick = false) {
  if (installBusy || runtime.state.live) throw new Error('Arrêtez d’abord le partage de Live.')
  installBusy = true
  try {
    let dir: string | undefined
    if (quick) {
      dir = await defaultScripts(app.getPath('documents'))
    } else {
      const target = await dialog.showOpenDialog(win, {
        title: 'Choisissez le dossier Remote Scripts de votre bibliothèque utilisateur Live',
        buttonLabel: 'Installer StudioLink ici',
        properties: ['openDirectory', 'createDirectory'],
      })
      dir = target.filePaths[0]
      if (!dir || target.canceled) return
    }
    const source = join(app.isPackaged ? process.resourcesPath : join(root, 'bridge'), 'StudioLink')
    const k = await installBridge(source, dir)
    if (runtime.state.live) throw new Error('Réessayez après avoir arrêté le partage de Live.')
    key = k
    runtime.configure(key, loginEnabled(), canAgent)
    let persisted = false
    try {
      if (safeStorage.isEncryptionAvailable() && (isWin || isMac)) {
        writeFileSync(secretFile, safeStorage.encryptString(key), { mode: 0o600 })
        persisted = true
      }
    } catch {
      /* Keep the key in memory only. */
    }
    runtime.notice(
      persisted
        ? 'Pont installé. Redémarrez Live et sélectionnez StudioLink.'
        : 'Clé en mémoire uniquement. Rechoisissez ce dossier au prochain lancement.',
    )
  } finally {
    installBusy = false
  }
}
function validCapture() {
  return (
    student &&
    !!permit &&
    permit.epoch === runtime.epoch &&
    permit.expires > Date.now() &&
    runtime.state.phase === 'connected' &&
    !runtime.state.screen
  )
}
// Both launches require a local click and confirmation.
let supportPending = false
async function support() {
  const s = runtime.state
  const epoch = runtime.epoch
  if (supportPending || (student ? s.phase !== 'connected' : !s.focus))
    throw new Error('Choisissez un poste connecté.')
  const target = student ? null : assistanceTarget(s)
  const revision = revocation
  supportPending = true
  try {
    const path = isMac
      ? '/Applications/RustDesk.app/Contents/MacOS/RustDesk'
      : isWin
        ? 'C:\\Program Files\\RustDesk\\rustdesk.exe'
        : ''
    const installed = path && existsSync(path)
    const detail = student
      ? 'Vérifie avec M. Reid en personne. Tu restes dans la séance. L’image et Live vont s’arrêter pour protéger tes informations. Dans RustDesk, accepte uniquement sa demande, sans communiquer de mot de passe. Coupe le contrôle dans RustDesk, même si la séance se termine.'
      : 'Demander une connexion à ' +
        target?.name +
        ' (' +
        target?.ip +
        ') ? L’élève confirme dans RustDesk. Fermez la connexion dans RustDesk à la fin.'
    const result = await dialog.showMessageBox(student ? bar! : win, {
      type: 'question',
      message: installed
        ? 'Ouvrir RustDesk pour une assistance externe ?'
        : 'RustDesk doit être installé par le collège',
      detail: installed
        ? detail + ' Utilisez uniquement la configuration réseau local approuvée par le collège.'
        : 'Demandez au service informatique de préparer RustDesk en mode réseau local avec accord à chaque connexion. Aucun contrôle activé.',
      buttons: installed ? ['Annuler', 'Ouvrir RustDesk'] : ['Fermer'],
      cancelId: 0,
      defaultId: 0,
    })
    if (epoch !== runtime.epoch || s.focus !== runtime.state.focus || revision !== revocation) return
    if (!installed || result.response !== 1) {
      if (student && runtime.state.assistance === 'requested') await runtime.act({ type: 'decline' })
      return
    }
    if (target) {
      const current = assistanceTarget(runtime.state)
      if (current.id !== target.id || current.ip !== target.ip) return
      await new Promise<void>((resolve, reject) => {
        const child = spawn(path, ['--connect', current.ip, '--request-approval'], {
          stdio: 'ignore',
          shell: false,
        })
        child.once('error', () => reject(Error('Ouverture impossible. Vérifiez RustDesk.')))
        child.once('spawn', () => {
          child.unref()
          resolve()
        })
      })
      if (epoch === runtime.epoch)
        runtime.notice('Demande envoyée à RustDesk. L’élève doit encore confirmer.')
      return
    }
    stop()
    const afterStop = revocation
    const error = await shell.openPath(path)
    if (epoch !== runtime.epoch || afterStop !== revocation) return
    if (error) {
      if (runtime.state.assistance === 'requested') await runtime.act({ type: 'decline' })
      throw new Error('Impossible d’ouvrir RustDesk.')
    }
    await runtime.act({ type: 'support' })
    runtime.notice('Toujours connecté à la séance. Terminez l’intervention dans RustDesk.')
  } finally {
    supportPending = false
  }
}
function wire() {
  const ses = session.defaultSession
  ses.setPermissionCheckHandler(
    (wc, p) => p === 'display-capture' && wc === win.webContents && validCapture(),
  )
  ses.setPermissionRequestHandler((wc, p, cb) =>
    cb(p === 'display-capture' && wc === win.webContents && validCapture()),
  )
  ses.setDisplayMediaRequestHandler((r, cb) => {
    if (
      !permit ||
      permit.used ||
      !validCapture() ||
      r.frame !== win.webContents.mainFrame ||
      !r.userGesture ||
      !r.videoRequested ||
      r.audioRequested
    )
      return cb(null)
    permit.used = true
    cb({ video: permit.source })
  })
  ses.on('will-download', (event) => event.preventDefault())
  function trusted(e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent, w: BrowserWindow) {
    return (
      alive(w) &&
      e.sender === w.webContents &&
      e.senderFrame === w.webContents.mainFrame &&
      e.senderFrame.url === pathToFileURL(ui).href
    )
  }
  ipcMain.on('capture', (e, bytes) => {
    if (
      !student ||
      !trusted(e, win) ||
      !runtime.state.screen ||
      !(bytes instanceof Uint8Array) ||
      bytes.length > 2 * 1024 * 1024
    )
      return
    lastFrame = performance.now()
    runtime.sendImage(bytes)
  })
  ipcMain.handle('action', async (e, raw): Promise<Response> => {
    try {
      const parsed = actionSchema.safeParse(raw)
      if (!parsed.success) throw new Error('Action non reconnue.')
      const a = parsed.data
      if (bar && trusted(e, bar)) {
        if (a.type === 'stop') stop()
        else if (a.type === 'refresh') render(runtime.state)
        else {
          ensureConnected()
          if (a.type === 'expand') {
            expanded = a.enabled
            positionBar()
            render(runtime.state)
          } else if (a.type === 'help' || a.type === 'decline') await runtime.act(a)
          else if (a.type === 'support') await support()
          else if (a.type === 'screenOff') {
            revoke()
            await runtime.act(a)
          } else if (a.type === 'picker' && !runtime.state.screen) {
            expanded = false
            positionBar()
            render(runtime.state)
            show()
            win.webContents.send('picker')
          } else throw new Error('Action non autorisée.')
        }
        return { ok: true }
      }
      if (!trusted(e, win)) return { ok: false, error: 'Origine non autorisée.' }
      if (!canAct(role, a.type)) throw new Error('Action indisponible dans cette édition.')
      const epoch = runtime.epoch,
        revision = revocation
      const expired = () => epoch !== runtime.epoch || revision !== revocation
      switch (a.type) {
        case 'support':
          await support()
          break
        case 'mobile': {
          if (startingMobile || runtime.state.phase !== 'hosting') throw new Error('Salle indisponible.')
          if (a.access === 'off') {
            mobile?.close()
            mobile = undefined
            runtime.mobileCount(0)
            break
          }
          if (!mobile) {
            startingMobile = true
            try {
              const opened = await openMobile(
                join(root, 'dist', 'mobile'),
                readFileSync(join(profile, 'mobile.crt')),
                readFileSync(join(profile, 'mobile.key')),
                () => runtime.state,
                (a) => runtime.act(a),
                () => runtime.mobileCount(mobile?.info().count ?? 0),
              )
              if (expired()) {
                opened.close()
                break
              }
              mobile = opened
            } catch {
              throw new Error(
                'Vérifiez le certificat mobile.crt, la clé mobile.key et le port 47383 avec le service informatique.',
              )
            } finally {
              startingMobile = false
            }
          }
          mobile.issue(a.access)
          break
        }
        case 'quickInstall':
          await install(true)
          break
        case 'unpair':
          if (
            (
              await dialog.showMessageBox(win, {
                type: 'question',
                message: student ? 'Oublier le professeur associé ?' : 'Oublier tous les postes associés ?',
                buttons: ['Annuler', 'Oublier'],
                defaultId: 0,
                cancelId: 0,
              })
            ).response === 1 &&
            !expired()
          )
            await runtime.act(a)
          break
        case 'install':
          await install()
          break
        case 'forget':
          if (runtime.state.live || installBusy) throw new Error('Arrêtez le partage de Live.')
          if (existsSync(secretFile)) unlinkSync(secretFile)
          key = ''
          runtime.configure('', loginEnabled(), canAgent)
          runtime.notice('Clé locale oubliée. Le script reste installé dans Live.')
          break
        case 'agent':
          if (runtime.state.live)
            throw new Error('Arrêtez le partage de Live avant de modifier le démarrage.')
          if (!canAgent) throw new Error('Disponible après installation uniquement.')
          app.setLoginItemSettings({ openAtLogin: a.enabled, args: loginArgs })
          gear = loginEnabled()
          runtime.configure(key, gear, canAgent)
          if (gear !== a.enabled) throw new Error('Vérifiez les autorisations de démarrage du système.')
          break
        case 'screens': {
          ensureConnected()
          permit = undefined
          const list = await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 0, height: 0 },
            fetchWindowIcons: false,
          })
          if (!list.length || expired())
            throw new Error('Aucun écran accessible. Vérifiez les permissions système.')
          choices = list
          return {
            ok: true,
            displays: list.map((d, i) => {
              const info = screen.getAllDisplays().find((s) => String(s.id) === d.display_id)
              const size = info ? ' · ' + info.size.width + ' × ' + info.size.height : ''
              return { id: d.id, name: 'Écran ' + (i + 1) + (info?.label ? ' · ' + info.label : '') + size }
            }),
          }
        }
        case 'share': {
          ensureConnected()
          const source = choices.find((d) => d.id === a.id)
          choices = []
          if (!source || runtime.state.screen) throw new Error('Sélectionnez un écran disponible.')
          permit = { source, epoch, expires: Date.now() + 12_000, used: false }
          break
        }
        case 'screenReady':
          if (!validCapture() || !permit?.used) throw new Error('Autorisation expirée.')
          permit = undefined
          lastFrame = performance.now()
          await runtime.act(a)
          break
        case 'screenOff':
          revoke()
          await runtime.act(a)
          break
        case 'stop':
          stop()
          runtime.notice('Partages Studio Link arrêtés. Coupez aussi Link Audio dans Live.')
          break
        case 'leave':
          leave()
          break
        case 'write':
        case 'live':
          ensureConnected()
          if (a.enabled) {
            if (installBusy) throw new Error('Terminez d’abord l’installation du pont.')
            const write = a.type === 'write'
            const setId = runtime.state.data?.tracks[0]?.id
            const result = await dialog.showMessageBox(win, {
              type: 'question',
              buttons: ['Annuler', write ? 'Autoriser 5 minutes' : 'Partager la session Live'],
              cancelId: 0,
              defaultId: 0,
              message: write
                ? 'Autoriser le professeur à modifier les volumes ?'
                : 'Afficher le Set Live au professeur ?',
              detail:
                'Professeur · ' +
                runtime.state.ip +
                '\n' +
                (write
                  ? 'Les changements s’appliquent dans Live. Commencez à faible volume. Vous pouvez retirer ce droit à tout moment.'
                  : 'Le nom du Set, le tempo, la lecture et les pistes seront transmis. Aucun son, fichier ou droit de modification.'),
            })
            if (result.response !== 1) break
            if (expired() || (write && setId !== runtime.state.data?.tracks[0]?.id))
              throw new Error('Autorisation annulée.')
          } else ++revocation
          await runtime.act(a)
          break
        default:
          await runtime.act(a)
      }
      return { ok: true }
    } catch (error) {
      const msg =
        error instanceof Error && !('code' in error)
          ? error.message
          : 'Action impossible. Vérifiez les permissions et la connexion.'
      return { ok: false, error: msg }
    }
  })
}

async function start() {
  if (student && existsSync(secretFile) && safeStorage.isEncryptionAvailable()) {
    try {
      const saved = safeStorage.decryptString(readFileSync(secretFile))
      if (/^[0-9a-f]{64}$/.test(saved)) key = saved
    } catch {
      /* No plaintext fallback. */
    }
  }
  win = createWindow(false)
  if (student) bar = createWindow(true)
  if (!isMac) Menu.setApplicationMenu(null)
  else
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]),
    )
  tray = new Tray(nativeImage.createFromPath(asset('tray-idle')))
  if (!isMac) tray.on('click', show)
  wire()
  gear = loginEnabled()
  runtime.configure(key, gear, canAgent)
  if ((isWin || isMac) && safeStorage.isEncryptionAvailable()) {
    const file = join(profile, 'classroom.bin')
    let entries: import('./classroom.js').Roster = []
    try {
      if (existsSync(file))
        entries = rosterSchema.parse(JSON.parse(safeStorage.decryptString(readFileSync(file))))
      runtime.vault = {
        read: () => entries,
        save(next) {
          rosterSchema.parse(next)
          writeFileSync(file + '.tmp', safeStorage.encryptString(JSON.stringify(next)), { mode: 0o600 })
          renameSync(file + '.tmp', file)
          entries = next
        },
      }
      runtime.refreshPairing()
    } catch {
      runtime.notice('Associations illisibles. Utilisez le code manuel.')
    }
  }
  powerMonitor.on('lock-screen', () => {
    runtime.listening = false
    leave('Séance fermée au verrouillage.')
  })
  powerMonitor.on('unlock-screen', () => {
    runtime.listening = true
  })
  powerMonitor.on('suspend', () => leave('Séance fermée avant la mise en veille.'))
  if (student) {
    screen.on('display-metrics-changed', positionBar)
    screen.on('display-removed', stop)
    screen.on('display-added', stop)
    setInterval(() => {
      if (runtime.state.screen && performance.now() - lastFrame > 7500) {
        stop()
        runtime.notice('Flux interrompu. Les partages Studio Link sont arrêtés.')
      }
    }, 1000).unref()
  }
  await Promise.all([bar?.loadFile(ui), win.loadFile(ui)])
  const hidden =
    gear && (isWin ? process.argv.includes('--studio-agent') : app.getLoginItemSettings().wasOpenedAtLogin)
  if (!hidden) show()
  if (student && runtime.vault) {
    const close = listen(
      (packet, ip) => {
        if (!closing) runtime.discover(packet, ip)
      },
      () => runtime.notice('Détection indisponible. Utilisez le code manuel.'),
    )
    app.once('before-quit', close)
  }
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
  app.on('activate', show)
  app.on('before-quit', () => {
    closing = true
    leave()
    tray?.destroy()
  })
  app.on('window-all-closed', () => app.quit())
  app
    .whenReady()
    .then(start)
    .catch(() => {
      dialog.showErrorBox(
        'Studio Link',
        'Démarrage impossible. Vérifiez les fichiers de l’application et les permissions système.',
      )
      app.quit()
    })
}
