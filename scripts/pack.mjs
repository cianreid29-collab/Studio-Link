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

const platform = process.argv[2]
if (!['win32', 'darwin'].includes(platform)) throw new Error('Choisir win32 ou darwin.')
const mac = platform === 'darwin'
const arch = mac ? 'arm64' : 'x64'
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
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
  await copyFile('package.json', join(app, 'package.json'))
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
          return /^(NOTICES\.txt|(?:electron|shared)\/.+\.[cm]?js|brand\/.+\.png|ui\/.+\.(?:html|css|js|woff2|svg|png))$/i.test(
            relative(dir, path).replaceAll('\\', '/'),
          )
        }
        return /^(?:.+\.[cm]?js|package\.json|(?:license|copyrightnotice)(?:\.txt)?)$/i.test(name)
      },
    })
  }
}

// Le bridge est copiable tel quel dans Live. Ne jamais embarquer de configuration
// locale, de cache Python ou de jeton généré lors d'une précédente installation.
async function copyResources(from, dest, pattern) {
  const folder = join(scratch, dest)
  await mkdir(folder)
  for (const file of await readdir(from, { withFileTypes: true })) {
    if (file.isFile() && pattern.test(file.name)) {
      await copyFile(join(from, file.name), join(folder, file.name))
    }
  }
  return folder
}

async function cleanElectronPlist({ buildPath }) {
  const infoPath = join(buildPath, 'Electron.app', 'Contents', 'Info.plist')
  const info = plist.parse(await readFile(infoPath, 'utf8'))
  for (const key of ['AudioCapture', 'BluetoothAlways', 'BluetoothPeripheral', 'Camera', 'Microphone']) {
    delete info['NS' + key + 'UsageDescription']
  }
  delete info.NSAppTransportSecurity
  await writeFile(infoPath, plist.build(info))
}

// Le framework est déjà signé par Packager sur Mac. Sceller ensuite chaque
// assistant renommé, puis le conteneur, sans certificat et sans horodatage réseau.
async function signLocally(bundle) {
  const frameworks = join(bundle, 'Contents', 'Frameworks')
  const helpers = (await readdir(frameworks)).filter((n) => n.endsWith('.app'))
  for (const path of [...helpers.map((name) => join(frameworks, name)), bundle]) {
    execFileSync('codesign', ['--force', '--sign', '-', '--timestamp=none', path])
  }
  execFileSync('codesign', ['--verify', '--deep', '--strict', bundle])
}

async function archive(folder) {
  const filename = `Studio-Link-${pkg.version}-${platform}-${arch}.zip`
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
  const bridge = await copyResources('bridge/StudioLink', 'StudioLink', /^[\w-]+\.py$/)
  const brand = await copyResources('assets/brand', 'brand', /^[\w-]+\.(?:icns|ico)$/)
  const [folder] = await packager({
    name: pkg.productName,
    appVersion: pkg.version,
    appBundleId: 'org.studiolink.classroom',
    appCategoryType: 'public.app-category.education',
    dir: app,
    out,
    platform,
    arch,
    tmpdir: scratch,
    overwrite: true,
    electronVersion: pkg.devDependencies.electron,
    download: { checksums, cacheRoot: resolve('work/cache/electron'), tempDirectory: scratch },
    asar: true,
    prune: false, // Seuls les modules de production du verrou ont été copiés.
    extraResource: [bridge, brand, join(app, 'dist/NOTICES.txt')],
    icon: join(brand, mac ? 'studio-link.icns' : 'studio-link.ico'),
    afterExtract: mac ? [cleanElectronPlist] : [],
    extendInfo: {
      NSLocalNetworkUsageDescription: 'Ouvrir ou rejoindre une séance Studio Link sur votre réseau local.',
      NSScreenCaptureUsageDescription:
        'Partager l’écran choisi avec le professeur pendant la séance autorisée.',
    },
  })
  if (!folder) throw new Error('Paquet non produit. Pour macOS, relancer la construction sur le Mac.')
  const bundle = join(folder, pkg.productName + '.app')
  const resources = mac ? join(bundle, 'Contents/Resources') : join(folder, 'resources')
  const asar = join(resources, 'app.asar')
  for (const file of [
    pkg.main,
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
  for (const [source, target] of [
    ['bridge/StudioLink/__init__.py', 'StudioLink/__init__.py'],
    ['bridge/StudioLink/server.py', 'StudioLink/server.py'],
    ['assets/brand/studio-link.ico', 'brand/studio-link.ico'],
    ['assets/brand/studio-link.icns', 'brand/studio-link.icns'],
    ['dist/NOTICES.txt', 'NOTICES.txt'],
  ]) {
    if (!(await readFile(source)).equals(await readFile(join(resources, target)))) {
      throw new Error('Ressource absente ou altérée : ' + target)
    }
  }
  if (mac && process.platform === 'darwin') await signLocally(bundle)
  if (mac && process.platform !== 'darwin')
    console.warn('Mac sans signature locale. Reconstruire sur macOS avant essai.')
  await archive(folder)
} finally {
  await rm(scratch, { recursive: true, force: true })
}
