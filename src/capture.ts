import type { API, State } from '../shared/model'

let stream: MediaStream | null = null
let seq = 0,
  large = false
let pending = false
let startup = 0
export function syncCapture(s: State) {
  large = s.highQuality
  if (s.phase !== 'connected' || (!s.screen && !pending)) release()
}
export function release() {
  clearTimeout(startup)
  seq++
  pending = false
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

/** Aucun son ni disque. Une seule image en cours de compression, flux limité en mosaïque. */
export async function begin(api: API, id: string, failed: (msg: string) => void) {
  release()
  pending = true
  const current = seq
  const video = document.createElement('video')
  video.muted = true
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false })
  const stop = (msg: string) => {
    if (seq !== current) return
    release()
    void api.act({ type: 'screenOff' })
    if (msg) failed(msg)
  }
  startup = window.setTimeout(() => stop('Délai de capture dépassé. Choisissez à nouveau un écran.'), 10000)
  try {
    const permit = await api.act({ type: 'share', id })
    if (!permit.ok) return stop(permit.error)
    if (seq !== current) return
    const source = await navigator.mediaDevices.getDisplayMedia({
      audio: false,
      video: { frameRate: { ideal: 6, max: 8 } },
    })
    if (seq !== current) {
      source.getTracks().forEach((t) => t.stop())
      return
    }
    stream = source
    const [track] = source.getVideoTracks()
    track.onended = () => stop('Partage d’écran arrêté.')
    video.srcObject = source
    await video.play()
    if (seq !== current) return
    if (!ctx || !video.videoWidth) throw Error()
    const res = await api.act({ type: 'screenReady' })
    if (seq !== current) return
    pending = false
    clearTimeout(startup)
    if (!res.ok) return stop(res.error)
    const draw = async () => {
      if (seq !== current) return
      if (track.readyState !== 'live' || track.muted || !video.videoWidth || !video.videoHeight)
        return stop('Source vidéo interrompue.')
      const scale = Math.min(
        1,
        (large ? 1600 : 560) / video.videoWidth,
        (large ? 1000 : 350) / video.videoHeight,
      )
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', large ? 0.79 : 0.65),
      )
      if (seq !== current) return
      if (!blob || blob.size > 2 * 1024 * 1024) return stop('Image trop volumineuse.')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      if (seq !== current) return
      api.send(bytes)
      setTimeout(() => void draw().catch(() => stop('Flux vidéo interrompu.')), large ? 205 : 1000)
    }
    await draw()
  } catch {
    stop('Écran indisponible. Vérifiez la permission de capture dans les réglages système.')
  }
}
