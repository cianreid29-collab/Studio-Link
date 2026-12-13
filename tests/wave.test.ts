import test from 'node:test'
import assert from 'node:assert/strict'
import { traceWave } from '../src/wave.js'

test('Le ruban reste dans son cadre sur une période complète de toutes ses sinusoïdes', () => {
  let min = Infinity,
    max = -Infinity,
    y = 0
  const path = {
    globalAlpha: 0,
    beginPath() {},
    stroke() {},
    moveTo(_x: number, start: number) {
      y = start
    },
    bezierCurveTo(_x1: number, y1: number, _x2: number, y2: number, _x3: number, end: number) {
      // Échantillonner la courbe, pas seulement ses points de contrôle.
      for (let i = 0; i <= 16; i++) {
        const u = i / 16,
          v = 1 - u
        const current = v * v * v * y + 3 * u * v * v * y1 + 3 * u * u * v * y2 + u * u * u * end
        min = Math.min(min, current)
        max = Math.max(max, current)
      }
      y = end
    },
  }
  // Toutes les fréquences sont multiples de 0,01 radian par seconde.
  for (let n = 0; n < 200 * Math.PI * 30; n++) traceWave(path, n / 30)
  assert.ok(min > -25 && min < 30 && max > 220 && max < 275, 'Limites du tracé ' + min + ' à ' + max)
})
