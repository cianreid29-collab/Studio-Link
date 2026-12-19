import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { _electron as electron } from 'playwright-core'
assert.equal(process.platform, 'win32')
const apps = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function start(role) {
  const exe =
    role === 'student'
      ? process.env.PUPIL
      : resolve('work/teacher/Studio Link Professeur-win32-x64/Studio Link Professeur.exe')
  const app = await electron.launch({
    executablePath: exe,
    args: ['--user-data-dir=' + resolve('work/profiles')],
    chromiumSandbox: true,
    timeout: 30000,
  })
  apps.push(app)
  await app.firstWindow()
  for (let n = 0; n < 100; n++) {
    for (const page of app.windows()) {
      if (!(await page.locator('.edition').count())) continue
      assert.equal(await page.evaluate(() => window.studio.role), role)
      page.setDefaultTimeout(20000)
      return page
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw Error('Accueil absent')
}
try {
  const prof = await start('teacher')
  let pc = await start('student')
  await button(prof, 'Créer une séance').click()
  await prof.getByLabel('Accès des postes').selectOption('setup')
  await button(prof, 'Ouvrir la salle').click()
  const [ip, code] = await Promise.all([0, 1].map((n) => prof.locator('.ticket code').nth(n).innerText()))
  await button(pc, 'Rejoindre une séance').click()
  await pc.getByLabel('Prochaines séances').selectOption('setup')
  await pc.getByLabel('Adresse du professeur').fill(ip)
  await pc.getByLabel('Code de séance').fill(code)
  await button(pc, 'Demander l’accès').click()
  await button(prof, 'Admettre').click()
  await pc.getByText(/Association enregistrée/).waitFor()
  await pc.getByText('Aucun partage actif').waitFor()
  console.log('Appairage confirmé')
  await apps.pop().close()
  await button(prof, 'Terminer').click()
  await button(prof, 'Terminer la séance').click()
  pc = await start('student')
  await pc.getByText(/Détection du professeur activée/).waitFor()
  await button(prof, 'Créer une séance').click()
  assert.equal(await prof.getByLabel('Accès des postes').inputValue(), 'auto')
  await button(prof, 'Ouvrir la salle').click()
  await pc.getByText('Aucun partage actif').waitFor()
  const bar = apps
    .at(-1)
    .windows()
    .find((w) => w !== pc)
  await button(bar, 'Options pour Studio Link').click()
  await bar.getByText('Demander de l’aide', { exact: true }).click()
  await prof.locator('.station.raised').click()
  assert.equal((await prof.evaluate(() => window.studio.act({ type: 'support' }))).ok, false)
  await button(prof, 'Demander le contrôle').click()
  await button(bar, 'Refuser la demande de contrôle').click()
  await prof.getByText('Demande refusée').waitFor()
  assert.equal((await prof.evaluate(() => window.studio.act({ type: 'support' }))).ok, false)
  await button(prof, 'Accuser réception').click()
  await pc.getByText('Le professeur a vu votre demande').waitFor()
  console.log('Redémarrage, nouvelle séance détectée, aucun partage, aide reçue.')
} finally {
  for (const app of apps.reverse()) await app.close()
}
