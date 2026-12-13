import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const modules = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
let notices =
  'Studio Link ' +
  modules[''].version +
  ' — Composants redistribués\n\nLes licences de Chromium et d’Electron accompagnent leur distribution.\n'
for (const [dir, mod] of Object.entries(modules)) {
  if (
    !dir ||
    (mod.dev &&
      !/^node_modules\/(react|react-dom|scheduler|lucide-react|@fontsource-variable\/.+|electron)$/.test(
        dir,
      ))
  )
    continue
  const names = readdirSync(dir).filter((x) => /^LICENSE(\.txt)?$|^CopyrightNotice.txt$/i.test(x))
  if (!names.length) throw Error('Licence introuvable pour ' + dir)
  notices +=
    '\n\n' +
    dir.split('node_modules/').pop() +
    ' ' +
    mod.version +
    ' • ' +
    mod.license +
    '\n' +
    mod.resolved +
    '\n\n'
  for (const name of names) notices += readFileSync(dir + '/' + name, 'utf8') + '\n'
}
writeFileSync('dist/NOTICES.txt', notices)
