import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync as read, readdirSync, mkdtempSync, rmSync, lstatSync, existsSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extractFile, listPackage, getRawHeader, extractAll } from '@electron/asar'
import plist from 'plist'

const { Data, NtExecutable, NtExecutableResource, Resource } = await import(
  createRequire(import.meta.resolve('@electron/packager')).resolve('resedit')
)
assert.equal(process.platform, 'linux', 'Contrôle après construction croisée sur Linux.')
const pkg = JSON.parse(read('package.json'))
const hex = (data) => createHash('sha256').update(data).digest('hex')
const file = (path) => execFileSync('file', [path], { encoding: 'utf8' }).trim()
const dist = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && !x.name.startsWith('.') && !x.name.startsWith('secret.'))
  .map((x) => join(x.parentPath, x.name))
const rejected =
  /(?:^|\/)(?:\.|work\/|release\/|.*\.key$|.*\.py[co]?$|.*\.pem$|.*\.log$|secret\.|tests?\/|examples?\/|node_modules\/(?:electron|@electron|vite|react|typescript|tsx)\/)/i

for (const args of [
  ['darwin', 'student'],
  ['win32'],
  ['linux', 'teacher'],
  ['win32', 'teacher', 'student'],
]) {
  const result = spawnSync(process.execPath, ['scripts/pack.mjs', ...args], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Cible non prise en charge/)
}

function checkWindows(path, name, digest) {
  assert.match(file(path), /PE32\+.*x86-64/)
  const { entries } = NtExecutableResource.from(NtExecutable.from(read(path)))
  const [{ value }] = JSON.parse(Buffer.from(entries.find((e) => e.type === 'INTEGRITY').bin))
  assert.equal(value, digest)
  const [ver] = Resource.VersionInfo.fromEntries(entries)
  const meta = ver.getStringValues(ver.getAllLanguagesForStringValues()[0])
  assert.equal(meta.ProductVersion, pkg.version)
  assert.equal(meta.ProductName, name)
  assert.equal(meta.FileDescription, name)
  assert.equal(meta.InternalName, name)
  assert.equal(meta.OriginalFilename, name + '.exe')
  const [group] = Resource.IconGroupEntry.fromEntries(entries)
  const actual = group.getIconItemsFromEntries(entries).map((icon) => hex(Buffer.from(icon.bin)))
  const expected = Data.IconFile.from(read('assets/brand/studio-link.ico')).icons.map((icon) =>
    hex(Buffer.from(icon.data.bin)),
  )
  assert.deepEqual(actual, expected)
}

function checkMac(contents, name, digest) {
  const path = join(contents, 'MacOS', name)
  assert.match(file(path), /Mach-O 64-bit arm64/)
  assert(lstatSync(path).mode & 0o111)
  const info = plist.parse(read(join(contents, 'Info.plist'), 'utf8'))
  assert.equal(info.CFBundleIdentifier, 'org.studiolink.classroom.teacher')
  assert.equal(info.CFBundleShortVersionString, pkg.version)
  assert.equal(info.CFBundleExecutable, name)
  assert.equal(info.CFBundleDisplayName, name)
  assert.equal(info.ElectronAsarIntegrity['Resources/app.asar'].hash, digest)
  assert(info.NSLocalNetworkUsageDescription)
  assert.deepEqual(
    Object.keys(info).filter((key) => key.endsWith('UsageDescription')),
    ['NSLocalNetworkUsageDescription'],
  )
  assert(
    read(join(contents, 'Resources', info.CFBundleIconFile)).equals(read('assets/brand/studio-link.icns')),
  )
}

function checkZip(zip, base, executable, resources, student) {
  const options = { cwd: 'release', encoding: 'utf8' }
  console.log(execFileSync('sha256sum', ['--check', zip + '.sha256'], options).trim())
  // zipfile décode chaque entrée selon son drapeau UTF-8. Le contrôle porte
  // aussi sur le nom accentué de l’exécutable après transfert depuis Linux.
  const list = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    bad = archive.testzip()
    if bad is not None:
        raise ValueError("CRC incorrect : " + bad)
    for entry in archive.infolist():
        if not entry.filename.isascii() and not entry.flag_bits & 0x800:
            raise ValueError("Nom sans drapeau UTF-8 : " + entry.filename)
    print(json.dumps(archive.namelist()))
`,
        zip,
      ],
      options,
    ),
  )
  assert(list.every((name) => name.startsWith(base + '/') && name === name.normalize('NFC')))
  assert(list.includes(executable))
  for (const name of ['LICENSE', 'LICENSES.chromium.html']) assert(list.includes(join(base, name)))
  for (const name of ['app.asar', 'NOTICES.txt']) assert(list.includes(join(resources, name)))
  const scripts = student
    ? ['__init__.py', 'server.py'].map((name) => join(resources, 'StudioLink', name))
    : []
  assert.deepEqual(list.filter((path) => rejected.test(path)).sort(), scripts)
  assert(!list.some((path) => path.includes('/StudioLink/')) || student)
}

async function checkModules(asar, role) {
  const dest = mkdtempSync(resolve('work/check-asar-'))
  const prefix = pathToFileURL(dest + sep).href
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context)
      if (!result.url.startsWith('node:') && !result.url.startsWith(prefix))
        throw new Error('Dépendance extérieure au paquet : ' + result.url)
      return result
    },
  })
  try {
    extractAll(asar, dest)
    const { resolveRole, canAct } = await import(resolve(dest, 'dist/electron/edition.js'))
    const manifest = JSON.parse(read(join(dest, 'package.json')))
    const other = role === 'teacher' ? 'student' : 'teacher'
    const selected = resolveRole(true, manifest.studioRole, ['--role=' + other])
    assert.equal(selected, role)
    for (const action of ['install', 'agent', 'screens', 'share']) {
      assert.equal(canAct(selected, action), role === 'student')
    }
    assert.equal(canAct(selected, 'host'), role === 'teacher')
    await import(resolve(dest, 'dist/electron/session.js'))
    const { generate } = await import(resolve(dest, 'node_modules/selfsigned/index.js'))
    assert((await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 })).cert)
    const { z } = await import(resolve(dest, 'node_modules/zod/index.js'))
    assert.equal(z.string().parse('ok'), 'ok')
  } finally {
    hooks.deregister()
    rmSync(dest, { recursive: true, force: true })
  }
}

const builds = [
  ['teacher', 'darwin-arm64', 'Studio Link Professeur'],
  ['teacher', 'win32-x64', 'Studio Link Professeur'],
  ['student', 'win32-x64', 'Studio Link Élève'],
]
const hashes = new Map()
for (const [role, target, name] of builds) {
  const student = role === 'student'
  const mac = target === 'darwin-arm64'
  const base = name + '-' + target
  const contents = mac ? join(base, name + '.app', 'Contents') : base
  const executable = mac ? join(contents, 'MacOS', name) : join(base, name + '.exe')
  const resourcePath = join(contents, mac ? 'Resources' : 'resources')
  const resources = join('release', resourcePath)
  const asar = join(resources, 'app.asar')
  const manifest = JSON.parse(extractFile(asar, 'package.json'))
  assert.equal(manifest.studioRole, role)
  assert.equal(manifest.name, 'studio-link-' + role)
  assert.equal(manifest.productName, name)
  assert.equal(manifest.appId, 'org.studiolink.classroom.' + role)
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.main, pkg.main)
  assert(!manifest.scripts && !manifest.devDependencies)
  assert.deepEqual(
    listPackage(asar).filter((f) => rejected.test(f)),
    [],
  )
  for (const path of dist) {
    assert(extractFile(asar, path).equals(read(path)), path + ' hors ASAR ou corrompu')
  }

  const bridge = join(resources, 'StudioLink')
  if (student) {
    const scripts = ['__init__.py', 'server.py']
    assert.deepEqual(readdirSync(bridge).sort(), scripts)
    for (const script of scripts)
      assert(read(join('bridge/StudioLink', script)).equals(read(join(bridge, script))))
  } else assert(!existsSync(bridge))
  assert.deepEqual(readdirSync(join(resources, 'brand')).sort(), ['studio-link.icns', 'studio-link.ico'])
  assert(read('dist/NOTICES.txt').equals(read(join(resources, 'NOTICES.txt'))))

  const digest = hex(getRawHeader(asar).headerString)
  if (mac) checkMac(join('release', contents), name, digest)
  else checkWindows(join('release', executable), name, digest)
  checkZip(`Studio-Link-${pkg.version}-${role}-${target}.zip`, base, executable, resourcePath, student)
  const hash = hex(read(asar))
  if (hashes.has(role)) assert.equal(hash, hashes.get(role))
  else {
    await checkModules(asar, role)
    hashes.set(role, hash)
  }
  console.log(
    executable +
      ' · manifeste, exécutable, ASAR, ' +
      dist.length +
      ' fichiers compilés, ressources et ZIP conformes.',
  )
}
assert.notEqual(hashes.get('teacher'), hashes.get('student'))
