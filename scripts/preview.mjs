// Portail local de livraison. Seul l’aperçu authentifié du propriétaire doit exposer ce serveur.
// Aucun accès aux séances, aucune API de contrôle, pas de répertoire servi à la volée.
import { createServer } from 'node:http'
import { existsSync, createReadStream, readFileSync, readdirSync, lstatSync } from 'node:fs'
import { extname } from 'node:path'
import { pipeline } from 'node:stream'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const prefix = 'Studio-Link-' + version
const allow = new Map()
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.bundle': 'application/octet-stream',
  '.mp4': 'video/mp4',
}
const html = Buffer.from(
  readFileSync('dist/ui/index.html', 'utf8').replace(
    '<head>',
    '<head><meta name="studio-distribution" content="private">',
  ),
)
for (const path of ['/', '/index.html'])
  allow.set(path, { content: html, size: html.length, type: types['.html'] })
function register(url, path) {
  const file = lstatSync(path)
  const type = types[extname(path)]
  if (!file.isFile() || !type) throw Error('Fichier invalide')
  allow.set(url, { path, size: file.size, type })
}
for (const name of readdirSync('dist/ui/assets')) register('/assets/' + name, 'dist/ui/assets/' + name)
for (const name of [
  prefix + '-professeur-mac.zip',
  prefix + '-teacher-win32-x64.zip',
  prefix + '-student-win32-x64.zip',
  prefix + '-sources.zip',
  prefix + '.bundle',
  'SHA256SUMS.txt',
  'BILAN.txt',
])
  register('/' + name, 'release/' + name)

for (const name of ['Studio-Link-Professeur.mp4', 'Studio-Link-Eleve.mp4']) {
  if (existsSync('release/' + name)) register('/' + name, 'release/' + name)
}

const server = createServer((req, res) => {
  const item = allow.get(req.url)
  if (!item || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end()
  const headers = {
    'Content-Type': item.type,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), display-capture=()',
  }
  if (item.content) {
    res.writeHead(200, { ...headers, 'Content-Length': item.size })
    return res.end(req.method === 'HEAD' ? undefined : item.content)
  }
  if (/\.(zip|bundle)$/.test(req.url))
    headers['Content-Disposition'] = 'attachment; filename="' + req.url.slice(1) + '"'
  const range = req.headers.range
  const match = range && /^bytes=(\d+)-(\d*)$/.exec(range)
  const start = match ? Number(match[1]) : 0
  const end = match?.[2] ? Math.min(Number(match[2]), item.size - 1) : item.size - 1
  if ((range && !match) || start > end || start >= item.size)
    return res.writeHead(416, { 'Content-Range': 'bytes */' + item.size }).end()
  if (match) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + item.size
  res.writeHead(match ? 206 : 200, {
    ...headers,
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
  })
  if (req.method === 'HEAD') return res.end()
  pipeline(createReadStream(item.path, { start, end }), res, () => {})
})
server.listen(3000, process.argv.includes('--cloud') ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('Aperçu prêt · 3000'),
)
