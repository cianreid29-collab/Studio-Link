import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import {
  copyFile,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { extractFile } from '@electron/asar'
import { packager } from '@electron/packager'
import plist from 'plist'

const [platform, role, ...extra] = process.argv.slice(2)
const mac = platform === 'darwin'
const student = role === 'student'
const supported = (role === 'teacher' && mac) || ((student || role === 'teacher') && platform === 'win32')
if (extra.length || !supported) {
  throw new Error('Cible non prise en charge. Choisir darwin teacher, win32 teacher ou win32 student.')
}
const arch = mac ? 'arm64' : 'x64'
// Le manifeste de chaque paquet fixe son rôle, son identité et son profil Electron.
// Ne jamais modifier celui des sources, y compris lors de constructions parallèles.
const pkg = {
  ...JSON.parse(await readFile('package.json', 'utf8')),
  studioRole: role,
  name: 'studio-link-' + role,
  productName: student ? 'Studio Link Élève' : 'Studio Link Professeur',
  appId: 'org.studiolink.classroom.' + role,
}
const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
const runtime = Object.entries(packages).filter(([path, mod]) => path && !mod.dev)
const checksums = JSON.parse(await readFile('node_modules/electron/checksums.json', 'utf8'))
const out = resolve('release')
await mkdir('work', { recursive: true })
const scratch = await mkdtemp(resolve('work', 'pack-'))
const app = join(scratch, 'app')

// Construire dans un répertoire neuf. Aucun profil, secret de séance ou fichier
// d'environnement du poste de développement ne doit partir dans l'application.
async function prepareApp() {
  await mkdir(app)
  await writeFile(join(app, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  for (const dir of ['dist', ...runtime.map(([path]) => path)]) {
    await cp(dir, join(app, dir), {
      recursive: true,
      async filter(path) {
        const name = basename(path)
        if (name.startsWith('.') || name === 'node_modules') return false
        const stat = await lstat(path)
        if (stat.isSymbolicLink()) throw new Error('Lien inattendu dans ' + path)
        if (stat.isDirectory()) return !['test', 'tests', 'examples', 'src'].includes(name)
        if (dir === 'dist') {
          return /^(NOTICES\.txt|(?:electron|shared)\/.+\.[cm]?js|brand\/.+\.png|mobile\/.+\.(?:html|css|js|png|json)|ui\/.+\.(?:html|css|js|woff2|svg|png))$/i.test(
            relative(dir, path).replaceAll('\\', '/'),
          )
        }
        return /^(?:.+\.[cm]?js|package\.json|(?:license|copyrightnotice)(?:\.txt)?)$/i.test(name)
      },
    })
  }
}

// Seuls ces fichiers peuvent sortir de l'ASAR. La clé du pont est créée sur le PC.
const resourcesToCopy = [
  ['assets/brand/studio-link.ico', 'brand/studio-link.ico'],
  ['assets/brand/studio-link.icns', 'brand/studio-link.icns'],
  ['dist/NOTICES.txt', 'NOTICES.txt'],
]
if (student) {
  resourcesToCopy.push(
    ['bridge/StudioLink/__init__.py', 'StudioLink/__init__.py'],
    ['bridge/StudioLink/server.py', 'StudioLink/server.py'],
  )
}

async function prepareResources() {
  const folders = new Set()
  for (const [source, target] of resourcesToCopy) {
    if (!(await lstat(source)).isFile()) throw new Error('Ressource invalide : ' + source)
    const path = join(scratch, target)
    await mkdir(dirname(path), { recursive: true })
    await copyFile(source, path)
    folders.add(join(scratch, target.split('/')[0]))
  }
  return [...folders]
}

async function cleanElectronPlist({ buildPath }) {
  const infoPath = join(buildPath, 'Electron.app', 'Contents', 'Info.plist')
  const info = plist.parse(await readFile(infoPath, 'utf8'))
  for (const key of [
    'AudioCapture',
    'BluetoothAlways',
    'BluetoothPeripheral',
    'Camera',
    'Microphone',
    'ScreenCapture',
    'ScreenRecording',
  ]) {
    delete info['NS' + key + 'UsageDescription']
  }
  delete info.NSAppTransportSecurity
  await writeFile(infoPath, plist.build(info))
}

// Sceller de l’intérieur vers l’extérieur. Certains frameworks Electron sont
// distribués avec le binaire signé mais sans leur enveloppe de ressources.
async function signLocally(bundle) {
  const frameworks = join(bundle, 'Contents', 'Frameworks')
  const entries = await readdir(frameworks)
  function sign(path) {
    execFileSync('codesign', ['--force', '--sign', '-', '--timestamp=none', path])
  }
  for (const name of entries.filter((n) => n.endsWith('.framework'))) {
    const framework = join(frameworks, name)
    const active = join(framework, 'Versions', 'Current')
    // Uniquement les exécutables imbriqués du runtime Electron verrouillé.
    const embedded =
      name === 'Squirrel.framework'
        ? ['Resources/ShipIt']
        : name === 'Electron Framework.framework'
          ? [
              'Helpers/app_shim_loader',
              'Helpers/chrome_crashpad_handler',
              'Libraries/libffmpeg.dylib',
              'Libraries/libvk_swiftshader.dylib',
            ]
          : []
    for (const file of embedded) sign(join(active, file))
    sign(framework)
  }
  for (const name of entries.filter((n) => n.endsWith('.app'))) sign(join(frameworks, name))
  sign(bundle)
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', bundle])
}

async function archive(folder) {
  const filename = `Studio-Link-${pkg.version}-${role}-${platform}-${arch}.zip`
  const temp = join(scratch, filename)
  const base = basename(folder)
  const opts = { cwd: dirname(folder), stdio: 'inherit' }
  if (process.platform === 'win32') {
    execFileSync('tar.exe', ['-a', '-cf', temp, base], opts)
  } else if (process.platform === 'darwin') {
    execFileSync('ditto', ['-c', '-k', '--keepParent', base, temp], opts)
  } else {
    execFileSync('zip', ['-q', '-r', '-y', temp, base], opts)
  }
  const hash = createHash('sha256')
  await pipeline(createReadStream(temp), hash)
  const line = hash.digest('hex') + '  ' + filename + '\n'
  await rename(temp, join(out, filename))
  await writeFile(join(out, filename + '.sha256'), line)
  process.stdout.write(line)
}

try {
  await prepareApp()
  const extraResource = await prepareResources()
  const [packed] = await packager({
    name: pkg.productName,
    appVersion: pkg.version,
    appBundleId: pkg.appId,
    appCategoryType: 'public.app-category.education',
    dir: app,
    out: join(scratch, 'packed'),
    platform,
    arch,
    tmpdir: scratch,
    win32metadata: { OriginalFilename: pkg.productName + '.exe' },
    electronVersion: pkg.devDependencies.electron,
    download: { checksums, cacheRoot: resolve('work/cache/electron'), tempDirectory: scratch },
    asar: true,
    prune: false, // Seuls les modules de production du verrou ont été copiés.
    extraResource,
    icon: join(scratch, 'brand', mac ? 'studio-link.icns' : 'studio-link.ico'),
    afterExtract: mac ? [cleanElectronPlist] : [],
    extendInfo: {
      NSLocalNetworkUsageDescription:
        'Accueillir les postes élèves dans une séance Studio Link sur votre réseau local.',
    },
  })
  if (!packed) throw new Error('Paquet non produit. Pour macOS, relancer la construction sur le Mac.')
  // Packager décompose les accents. Windows distingue « É » de « E » + accent.
  // Garder les noms NFC de la documentation et du manifeste, même dans le ZIP.
  const folder = join(scratch, pkg.productName + '-' + platform + '-' + arch)
  await rename(packed, folder)
  if (!mac) {
    const expected = pkg.productName + '.exe'
    const found = (await readdir(folder)).find((name) => name.normalize('NFC') === expected)
    if (!found) throw new Error('Exécutable absent : ' + expected)
    if (found !== expected) await rename(join(folder, found), join(folder, expected))
  }
  const bundle = join(folder, pkg.productName + '.app')
  const resources = mac ? join(bundle, 'Contents/Resources') : join(folder, 'resources')
  const asar = join(resources, 'app.asar')
  for (const file of [
    pkg.main,
    'dist/electron/edition.js',
    'dist/electron/preload.cjs',
    'dist/ui/index.html',
    'dist/NOTICES.txt',
    'dist/brand/app-icon-soft-glass.png',
    'dist/brand/tray-idle.png',
  ]) {
    if (!extractFile(asar, file).length) throw new Error('Fichier manquant ou vide dans ASAR : ' + file)
  }
  for (const [path, { version }] of runtime) {
    if (JSON.parse(extractFile(asar, path + '/package.json')).version !== version) {
      throw new Error('Module différent du verrou : ' + path)
    }
  }
  const manifest = JSON.parse(extractFile(asar, 'package.json'))
  for (const key of ['name', 'productName', 'version', 'appId', 'studioRole']) {
    if (manifest[key] !== pkg[key]) throw new Error('Manifeste incorrect : ' + key)
  }
  if (!student && (await readdir(resources)).includes('StudioLink')) {
    throw new Error('Pont Live interdit dans le paquet professeur.')
  }
  for (const [source, target] of resourcesToCopy) {
    if (!(await readFile(source)).equals(await readFile(join(resources, target)))) {
      throw new Error('Ressource absente ou altérée : ' + target)
    }
  }
  if (mac && process.platform === 'darwin') {
    // Conserver les licences quand le Finder copie seulement le .app.
    for (const license of ['LICENSE', 'LICENSES.chromium.html'])
      await copyFile(join(folder, license), join(resources, license))
    await signLocally(bundle)
  }
  if (mac && process.platform !== 'darwin')
    console.warn('Mac sans signature locale. Reconstruire sur macOS avant essai.')
  await mkdir(out, { recursive: true })
  const destination = join(out, basename(folder))
  if ((await readdir(out)).some((name) => name.normalize('NFC') === basename(folder))) {
    // Refuser de remplacer un dossier sans le manifeste du même produit.
    const previous = join(destination, relative(folder, asar))
    if (JSON.parse(extractFile(previous, 'package.json')).name !== pkg.name) {
      throw new Error('Dossier de sortie inattendu : ' + destination)
    }
    await rename(destination, join(scratch, 'previous'))
  }
  await rename(folder, destination)
  await archive(destination)
} finally {
  await rm(scratch, { recursive: true, force: true })
}
