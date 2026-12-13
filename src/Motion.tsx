import { traceWave } from './wave'
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const subscribe = (update: () => void) => {
  reduced.addEventListener('change', update)
  return () => reduced.removeEventListener('change', update)
}
const preference = () => reduced.matches

// L'introduction appartient au lancement de la fenêtre, pas à chaque retour à l'accueil.
let firstVisit = true
export function useEntrance(home: RefObject<HTMLElement | null>, form: boolean) {
  const quiet = useSyncExternalStore(subscribe, preference)
  const [replay, setReplay] = useState(0)
  const previous = useRef(0)
  useLayoutEffect(() => {
    const root = home.current
    const stage = root?.querySelector<HTMLElement>('.splash')
    if (!root || !stage || form || (!firstVisit && previous.current === replay)) return
    firstVisit = false
    previous.current = replay
    if (quiet) return

    // Le même emblème suit le ruban jusqu'à sa position de mise en page, sans copie ni fondu entre écrans.
    const box = stage.getBoundingClientRect()
    const offset = window.innerHeight / 2 - (box.top + box.height / 2)
    const animations: Animation[] = []
    function animate(el: Element, frames: Keyframe[], duration: number, delay = 0, easing = 'linear') {
      const part = el.animate(frames, { duration, delay, easing, fill: 'backwards' })
      if (document.hidden) part.pause()
      animations.push(part)
    }
    const lift = 'cubic-bezier(.68,0,.18,1)'
    const land = 'cubic-bezier(.19,.8,.24,1)'
    animate(
      stage,
      [{ transform: 'translateY(' + offset + 'px)' }, { transform: 'translateY(0)' }],
      875,
      510,
      lift,
    )
    animate(
      stage.querySelector('.app-icon')!,
      [
        { opacity: 0, transform: 'scale(.68) rotate(-8deg)', easing: 'cubic-bezier(.17,.8,.3,1)' },
        { opacity: 1, transform: 'scale(1.48) rotate(1deg)', offset: 0.31, easing: 'ease-out' },
        { opacity: 1, transform: 'scale(1.43) rotate(0deg)', offset: 0.43, easing: lift },
        { opacity: 1, transform: 'scale(1) rotate(0deg)' },
      ],
      1360,
    )
    animate(
      stage.querySelector('.wave')!,
      [
        { opacity: 0, clipPath: 'ellipse(1% 5% at center)', transform: 'scaleY(.12)' },
        { opacity: 1, clipPath: 'ellipse(74% 100% at center)', transform: 'scaleY(1)' },
      ],
      1080,
      250,
      'cubic-bezier(.45,0,.15,1)',
    )
    const appear = [
      { opacity: 0, transform: 'translateY(17px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ]
    root.querySelectorAll('.start > :not(.splash), header, footer').forEach((el) => {
      const delay = el.matches('header,footer')
        ? 1130
        : el.matches('.launch-actions,.hint,.delivery-links')
          ? 1170
          : 970
      animate(el, appear, 490, delay, land)
    })
    const events = new AbortController()
    const options = { signal: events.signal }
    function finish() {
      events.abort()
      for (const part of animations) part.cancel()
    }
    function visibility() {
      for (const part of animations) {
        if (document.hidden && part.playState === 'running') part.pause()
        else if (!document.hidden && part.playState === 'paused') part.play()
      }
    }
    document.addEventListener('visibilitychange', visibility, options)
    // Toute interaction est immédiatement effective, y compris au clavier.
    for (const type of ['pointerdown', 'keydown', 'resize', 'wheel'])
      window.addEventListener(type, finish, options)
    void Promise.allSettled(animations.map((part) => part.finished)).then(() => events.abort())
    return finish
  }, [quiet, form, home, replay])
  return { quiet, replay: () => setReplay((n) => n + 1) }
}

export function Wave({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const time = useRef(0)
  useLayoutEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')
    if (!ctx) return
    let frame = 0
    let last = 0
    function draw() {
      if (!ctx) return
      ctx.clearRect(0, -25, 1200, 300)
      traceWave(ctx, time.current)
    }
    function size() {
      if (!ctx) return
      const ratio = Math.min(window.devicePixelRatio, 2, 3200 / Math.max(el.clientWidth, 1))
      el.width = Math.max(1, Math.round(el.clientWidth * ratio))
      el.height = Math.max(1, Math.round(el.clientHeight * ratio))
      // Marge verticale de 25 unités au-dessus et en dessous du tracé de 250 unités.
      ctx.setTransform(el.width / 1200, 0, 0, el.height / 300, 0, el.height / 12)
      ctx.lineWidth = 0.9
      const tint = ctx.createLinearGradient(0, 0, 1200, 0)
      tint.addColorStop(0, '#00d6b000')
      tint.addColorStop(0.21, '#00e9cf')
      tint.addColorStop(0.47, '#70ffe6')
      tint.addColorStop(0.65, '#82cffa')
      tint.addColorStop(0.8, '#aa8aff')
      tint.addColorStop(1, '#8b5cf600')
      ctx.strokeStyle = tint
      draw()
    }
    function tick(now: number) {
      if (!last) last = now
      if (now - last >= 1000 / 30 - 1) {
        time.current += Math.min(now - last, 80) * 0.001
        last = now
        draw()
      }
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      last = 0
      if (!document.hidden && !paused) frame = requestAnimationFrame(tick)
    }
    const observer = new ResizeObserver(size)
    size()
    observer.observe(el)
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [paused])
  return <canvas ref={canvas} className="wave" aria-hidden="true" />
}
