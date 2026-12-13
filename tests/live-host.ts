import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import type { TestContext } from 'node:test'

/** Lance le serveur Python distribué avec le Remote Script, avec un objet Song factice. */
export async function startLiveHost(t: TestContext) {
  const python = process.platform === 'win32' ? 'python' : 'python3'
  const child = spawn(python, ['-B', 'bridge/tests/fake_host.py'], { stdio: ['ignore', 'pipe', 'inherit'] })
  const stop = () => {
    if (!child.killed) child.kill()
  }
  t.after(stop)
  const stdout = createInterface({ input: child.stdout })
  try {
    const raw = await Promise.race([
      once(stdout, 'line').then(([text]) => text),
      once(child, 'exit').then(() => {
        throw new Error('Arrêt inattendu du serveur Python')
      }),
    ])
    const config: { key: string; port: number } = JSON.parse(raw)
    return { ...config, stop }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    t.skip('Interpréteur Python 3 absent')
    return undefined
  }
}
