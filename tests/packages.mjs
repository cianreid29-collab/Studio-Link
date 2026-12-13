import { strict as assert } from 'node:assert'
import { readFileSync as read, readdirSync, mkdtempSync, rmSync, lstatSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire, registerHooks } from 'node:module'
import { extractFile, listPackage, getRawHeader, extractAll } from '@electron/asar'
import plist from 'plist'
const { Data, NtExecutable, NtExecutableResource, Resource } = await import(
  createRequire(import.meta.resolve('@electron/packager')).resolve('resedit')
)
assert.equal(process.platform, 'linux', 'Contrôle après construction croisée sur Linux.')
const win = 'release/Studio Link-win32-x64'
const mac = 'release/Studio Link-darwin-arm64/Studio Link.app/Contents'
const pkg = JSON.parse(read('package.json'))
const winAsar = win + '/resources/app.asar'
const macAsar = mac + '/Resources/app.asar'
const hex = (data) => createHash('sha256').update(data).digest('hex')
const pePath = win + '/Studio Link.exe'
const appPath = mac + '/MacOS/Studio Link'
const file = (...args) => execFileSync('file', args, { encoding: 'utf8' }).trim()
assert.match(file(pePath), /PE32\+.*x86-64/)
assert.match(file(appPath), /Mach-O 64-bit arm64/)
assert(lstatSync(appPath).mode & 0o111)
const digest = hex(getRawHeader(winAsar).headerString)
assert.equal(hex(read(winAsar)), hex(read(macAsar)))
const files = listPackage(winAsar)
const dist = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(
  (x) => x.isFile() && !x.name.startsWith('.') && !x.name.startsWith('secret.'),
)
for (const item of dist) {
  const name = join(item.parentPath, item.name)
  assert(extractFile(winAsar, name).equals(read(name)), name + ' hors ASAR ou corrompu')
}
const rejected =
  /(?:^|\/)(?:\.|work\/|release\/|.*\.key$|.*\.py[co]?$|.*\.pem$|.*\.log$|secret\.|tests?\/|examples?\/|node_modules\/(?:electric|electron|@electron|vite|react|typescript|tsx)\/)/
assert.deepEqual(
  files.filter((f) => rejected.test(f)),
  [],
)
for (const resources of [win + '/resources', mac + '/Resources']) {
  assert.deepEqual(readdirSync(resources + '/StudioLink').sort(), ['__init__.py', 'server.py'])
  assert.deepEqual(readdirSync(resources + '/brand').sort(), ['studio-link.icns', 'studio-link.ico'])
  for (const f of ['__init__.py', 'server.py'])
    assert(read('bridge/StudioLink/' + f).equals(read(resources + '/StudioLink/' + f)))
  assert(read('dist/NOTICES.txt').equals(read(resources + '/NOTICES.txt')))
}
const info = plist.parse(read(mac + '/Info.plist', 'utf8'))
assert.equal(info.CFBundleIdentifier, 'org.studiolink.classroom')
assert.equal(info.CFBundleShortVersionString, pkg.version)
assert.equal(info.ElectronAsarIntegrity['Resources/app.asar'].hash, digest)
assert(info.NSLocalNetworkUsageDescription && info.NSScreenCaptureUsageDescription)
assert(
  !info.NSMicrophoneUsageDescription &&
    !info.NSCameraUsageDescription &&
    !info.NSAudioCaptureUsageDescription,
)
assert(read(mac + '/Resources/' + info.CFBundleIconFile).equals(read('assets/brand/studio-link.icns')))
const { entries } = NtExecutableResource.from(NtExecutable.from(read(pePath)))
const [{ value }] = JSON.parse(Buffer.from(entries.find((e) => e.type === 'INTEGRITY').bin))
assert.equal(value, digest)
const [ver] = Resource.VersionInfo.fromEntries(entries)
const meta = ver.getStringValues(ver.getAllLanguagesForStringValues()[0])
assert.equal(meta.ProductVersion, pkg.version)
assert.equal(meta.ProductName, pkg.productName)
const [group] = Resource.IconGroupEntry.fromEntries(entries)
const actual = group.getIconItemsFromEntries(entries).map((icon) => hex(Buffer.from(icon.bin)))
const expected = Data.IconFile.from(read('assets/brand/studio-link.ico')).icons.map((icon) =>
  hex(Buffer.from(icon.data.bin)),
)
assert.deepEqual(actual, expected)
console.log(
  'Mach-O arm64, PE x64, SHA-256 ASAR, ' +
    dist.length +
    ' fichiers dist, pont, notices, confidentialité et icônes (' +
    expected.length +
    ' images ICO et ICNS) conformes.',
)
for (const target of ['win32-x64', 'darwin-arm64']) {
  const zip = 'Studio-Link-' + pkg.version + '-' + target + '.zip'
  const cmd = (x, args) => execFileSync(x, args, { cwd: 'release', encoding: 'utf8' }).trim()
  console.log(cmd('sha256sum', ['--check', zip + '.sha256']))
  console.log(cmd('unzip', ['-tq', zip]))
  const list = cmd('unzip', ['-Z1', zip]).split('\n')
  assert.deepEqual(
    list.filter(
      (f) =>
        rejected.test(f) && !f.endsWith('/StudioLink/server.py') && !f.endsWith('/StudioLink/__init__.py'),
    ),
    [],
  )
  assert(list.some((n) => n.endsWith('LICENSES.chromium.html')))
  assert(list.some((n) => n.endsWith('/app.asar')))
}
const dest = mkdtempSync(resolve('work/check-asar-'))
try {
  extractAll(winAsar, dest)
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context)
      if (!result.url.startsWith('node:') && !result.url.startsWith('file://' + dest + '/'))
        throw new Error('module outside fixture: ' + result.url)
      return result
    },
  })
  await import(resolve(dest, 'dist/electron/session.js'))
  const { generate } = await import(resolve(dest, 'node_modules/selfsigned/index.js'))
  assert((await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 })).cert)
  const { z } = await import(resolve(dest, 'node_modules/zod/index.js'))
  assert.equal(z.string().parse('ok'), 'ok')
  console.log('Imports Session, selfsigned et zod isolés, certificat en mémoire OK.')
} finally {
  rmSync(dest, { recursive: true, force: true })
}
