import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { _electron as electron } from 'playwright-core'

assert.equal(process.platform, 'darwin')
assert.equal(process.arch, 'arm64')
const app = await electron.launch({
  executablePath: resolve('work/test-mac/Studio Link Professeur.app/Contents/MacOS/Studio Link Professeur'),
  args: ['--user-data-dir=' + resolve('work/mac-profile')],
  chromiumSandbox: true,
  timeout: 30000,
})
try {
  assert.equal(await app.evaluate(({ app }) => app.getVersion()), '0.1.4')
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  const page = await app.firstWindow()
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Créer une séance').waitFor()
  assert.equal(await page.evaluate(() => window.studio.role), 'teacher')
  assert.equal(await button('Rejoindre une séance').count(), 0)
  await button('Créer une séance').click()
  await page.getByLabel('Nom de la salle').waitFor()
  await page.getByLabel('Accès des postes').selectOption('setup')
  await page.getByLabel('Accès des postes').selectOption('manual')
  console.log('Accueil Professeur et formulaire de séance validés sur Mac ARM64.')
} finally {
  await app.close()
}
