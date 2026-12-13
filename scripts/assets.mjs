import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8'))
writeFileSync(
  'design/tokens.css',
  '/* Généré à partir de tokens.json • Planche Network Soft Glass */\n:root {\n' +
    Object.entries(tokens)
      .map(([k, v]) => '  --' + k + ': ' + v + ';')
      .join('\n') +
    '\n}\n',
)
mkdirSync('dist/brand', { recursive: true })
for (const [name, width] of [
  ['app-icon-soft-glass', 256],
  ...['idle', 'sharing', 'ready', 'intervention', 'template'].map((s) => ['tray-' + s, 36]),
]) {
  const svg = readFileSync('assets/brand/' + name + '.svg')
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()
  writeFileSync('dist/brand/' + name + '.png', png)
}
import { cpSync } from 'node:fs'
cpSync('mobile', 'dist/mobile', { recursive: true })
cpSync('dist/brand/app-icon-soft-glass.png', 'dist/mobile/icon.png')
await import('./notices.mjs')
