// Quatre courbes de Bézier par ligne. Le temps modifie leurs points de contrôle et
// la largeur de la nappe, sans image enregistrée ni entrée audio.
type Surface = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'bezierCurveTo' | 'stroke' | 'globalAlpha'
>

export function traceWave(ctx: Surface, t: number) {
  const { sin, cos } = Math
  const crest = 26 * sin(t * 0.81)
  const trough = 20 * sin(t * 0.94 + 0.4)
  const breath = 1 + 0.12 * cos(t * 1.12)
  const roll = 56 * sin(t * 0.72)
  for (let i = 0; i < 38; i++) {
    const u = i / 37
    const spread = (u - 0.5) * 2
    const phase = t + spread * 0.76
    const left = 120 + breath * (28 * sin(phase) - 21 * spread)
    const right = 122 + breath * (24 * cos(phase) + 22 * spread)
    const center = 125 + 10 * spread
    const drift = roll + 42 * spread
    const a = 335 + drift
    const b = 873 + drift
    // Les tangentes sont communes aux points de jonction, avec des amplitudes
    // bornées pour éviter que le ruban ne touche les bords du canevas.
    const slopeA = 87 - crest - 30 * spread + 16 * sin(phase + 0.5)
    const slopeB = 74 + trough - 22 * spread - 18 * cos(phase)
    const rise = 75 + trough - 32 * spread + 16 * cos(phase)
    ctx.globalAlpha = 0.15 + u * 0.31
    ctx.beginPath()
    ctx.moveTo(-20, 118 + 55 * sin(phase))
    ctx.bezierCurveTo(120 + drift, 157 - crest + spread * 46, a - 130, left - slopeA, a, left)
    ctx.bezierCurveTo(a + 130, left + slopeA, 493, center + rise, 600, center)
    ctx.bezierCurveTo(707, center - rise, b - 124, right - slopeB, b, right)
    ctx.bezierCurveTo(
      b + 124,
      right + slopeB,
      1060 + drift,
      99 + crest - 46 * spread,
      1220,
      141 + 53 * cos(phase),
    )
    ctx.stroke()
  }
}
