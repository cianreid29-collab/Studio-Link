import { strict as assert } from 'node:assert'
import { generate } from 'selfsigned'
import { chromium } from 'playwright-core'
import { createHash, X509Certificate } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { openMobile } from '../dist/electron/mobile.js'
import { emptyState } from '../dist/shared/model.js'
const ip = '127.0.0.1'
const { cert, private: key } = await generate([{ name: 'commonName', value: ip }], {
  keySize: 2048,
  extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip }] }],
})
const pin = createHash('sha256')
  .update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' }))
  .digest('base64')
const p = {
  id: 'p1',
  name: 'PC 01',
  screen: true,
  help: 'asked',
  writable: true,
  live: true,
  ip: 'private',
  data: { tracks: [{ id: '0123456789abcdef', name: 'Piano', volume: 0.3, writable: true }] },
}
const s = {
  ...emptyState,
  ip,
  phase: 'hosting',
  stations: [p],
  expires: Date.now() + 60000,
  room: 'Salle test',
}
const events = []
const server = await openMobile(
  'dist/mobile',
  cert,
  key,
  () => s,
  async (a) => {
    events.push(a)
    if (a.type === 'focus') s.focus = a.id
  },
  () => {},
  0,
)
const home = resolve('work/mobile-test')
mkdirSync(home, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  chromiumSandbox: true,
  env: { ...process.env, HOME: home },
  args: ['--ignore-certificate-errors-spki-list=' + pin],
})
try {
  const origin = server.info().origin
  async function start(access, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true })
    page.setDefaultTimeout(7500)
    await page.goto(origin)
    server.issue(access)
    const code = server.info().invite.code
    await page.fill('input', code)
    await page.tap('form button')
    await page.tap('nav button')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal(
      await page.evaluate(
        async (code) =>
          (
            await fetch('/pair', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ code }),
            })
          ).status,
        code,
      ),
      403,
    )
    return page
  }
  const phone = await start('view', 390, 844)
  const check = (page, a) =>
    page.evaluate(
      async (a) =>
        (
          await fetch('/act', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify(a),
          })
        ).status,
      a,
    )
  assert.equal(await check(phone, { type: 'focus', id: 'p1' }), 403)
  assert.equal(events.length, 0)
  const tablet = await start('touch', 1024, 768)
  assert.equal(await check(tablet, { type: 'leave' }), 403)
  assert.equal(server.info().count, 2)
  assert.throws(() => server.issue('view'))
  await tablet.tap('#ack')
  await tablet.waitForSelector('input[type=range]:enabled')
  await tablet.tap('input[type=range]', { position: { x: 120, y: 20 } })
  assert.deepEqual(
    events.map((a) => a.type),
    ['focus', 'seen', 'volume'],
  )
  server.frame({ id: 'p1', bytes: await tablet.screenshot({ type: 'jpeg' }) })
  for (const page of [phone, tablet]) {
    await page.waitForFunction(() => document.querySelector('#image').naturalWidth === 1024)
    assert.equal(await page.isDisabled('input[type=range]'), page === phone)
  }
  p.screen = false
  server.sync()
  await phone.waitForSelector('#image', { state: 'hidden' })
  await tablet.tap('#exit')
  await phone.tap('#exit')
  console.log(
    'Deux vues HTTPS, code à usage unique, lecture seule, refus de sortie distante, aide, fader tactile et révocation image validés.',
  )
} finally {
  server.close()
  await browser.close()
}
