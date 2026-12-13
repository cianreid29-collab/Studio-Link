import { createServer } from 'node:https'
import { once } from 'node:events'
import { randomBytes, X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isLanIp, newCode } from './lan.js'
import { actionSchema, type State, type Frame, type Action } from '../shared/model.js'

export type Access = 'view' | 'touch'
export async function openMobile(
  dir: string,
  cert: Buffer,
  key: Buffer,
  state: () => State,
  act: (a: Action) => Promise<void>,
  changed: () => void,
  port = 47383,
) {
  const ip = state().ip
  const leaf = new X509Certificate(cert)
  if (
    !isLanIp(ip) ||
    !leaf.checkIP(ip) ||
    Date.parse(leaf.validTo) <= Date.now() ||
    Date.parse(leaf.validFrom) > Date.now()
  )
    throw new Error('Certificat HTTPS invalide pour cette adresse IP.')
  const files = new Map<string, [string, Buffer]>()
  for (const [name, type] of Object.entries({
    'index.html': 'text/html; charset=utf-8',
    'mobile.css': 'text/css',
    'mobile.js': 'application/javascript',
    'icon.png': 'image/png',
    'manifest.json': 'application/manifest+json',
  })) {
    files.set(name === 'index.html' ? '/' : '/' + name, [type, readFileSync(join(dir, name))])
  }
  let invite: { code: string; access: Access; until: number } | undefined
  const devices = new Map<string, Access>()
  const images = new Map<string, { bytes: Uint8Array; expires: number }>()
  let closed = false
  let origin = ''
  const server = createServer(
    {
      cert,
      key,
      minVersion: 'TLSv1.3',
      handshakeTimeout: 5000,
      requestTimeout: 5000,
      headersTimeout: 5000,
      maxHeaderSize: 4096,
    },
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
      )
      const reply = (status: number, data: unknown = null) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      const s = state()
      if (
        closed ||
        s.phase !== 'hosting' ||
        s.expires <= Date.now() ||
        !isLanIp(req.socket.remoteAddress || '') ||
        'https://' + req.headers.host !== origin
      )
        return reply(403)
      const file = files.get(req.url || '')
      if (file && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': file[0] })
        res.end(file[1])
        return
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['content-type'] !== 'application/json'
      )
        return reply(403)
      try {
        let body = ''
        for await (const part of req) {
          body += part
          if (body.length > 512) return reply(413)
        }
        if (closed || state().phase !== 'hosting' || state().expires <= Date.now()) return reply(403)
        const input = JSON.parse(body)
        if (req.url === '/pair') {
          if (
            !invite ||
            invite.until <= Date.now() ||
            typeof input.code !== 'string' ||
            input.code.toUpperCase().replace(/[ -]/g, '') !== invite.code.replaceAll('-', '') ||
            devices.size >= 2
          )
            return reply(403)
          const token = randomBytes(32).toString('hex')
          const access = invite.access
          devices.set('Bearer ' + token, access)
          invite = undefined
          changed()
          return reply(200, { token, access })
        }
        const token = req.headers.authorization || ''
        const access = devices.get(token)
        if (!access) return reply(403)
        const current = state()
        if (req.url === '/exit') {
          devices.delete(token)
          changed()
          return reply(200)
        }
        if (req.url === '/room')
          return reply(200, {
            room: current.room,
            focus: current.focus,
            stations: current.stations.map(({ name, id, screen, help, data, writable, live }) => ({
              name,
              id,
              screen,
              help,
              tracks: live
                ? data?.tracks.map(({ id, name, volume, writable }) => ({ id, name, volume, writable }))
                : [],
              writable,
            })),
          })
        if (req.url === '/image') {
          const image = images.get(input.id)
          if (
            !image ||
            image.expires <= Date.now() ||
            !current.stations.some((p) => p.id === input.id && p.screen)
          )
            return reply(204)
          res.writeHead(200, { 'Content-Type': 'image/jpeg' })
          res.end(image.bytes)
          return
        }
        if (req.url !== '/act' || access !== 'touch') return reply(403)
        const a = actionSchema.parse(input)
        if (a.type !== 'seen' && a.type !== 'focus' && a.type !== 'volume') return reply(403)
        await act(a)
        reply(200)
      } catch {
        if (!res.headersSent) reply(400)
      }
    },
  )
  server.maxConnections = 16
  server.setTimeout(8000, (socket) => socket.destroy())
  server.listen(port, ip)
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Adresse indisponible.')
  origin = 'https://' + ip + ':' + address.port
  return {
    issue(access: Access) {
      if (devices.size >= 2) throw new Error('Deux appareils sont déjà associés.')
      invite = { code: newCode(), access, until: Date.now() + 120000 }
      changed()
    },
    info() {
      return { origin, count: devices.size, invite }
    },
    frame(f: Frame) {
      if (devices.size && !closed && state().stations.some((p) => p.id === f.id && p.screen))
        images.set(f.id, { bytes: f.bytes, expires: Date.now() + 4200 })
    },
    sync() {
      for (const id of images.keys())
        if (!devices.size || !state().stations.some((p) => p.id === id && p.screen)) images.delete(id)
    },
    close() {
      closed = true
      invite = undefined
      devices.clear()
      images.clear()
      server.close()
      server.closeAllConnections()
    },
  }
}
