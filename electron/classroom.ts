import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { isLanIp } from './lan.js'
import { z } from 'zod'
export const rosterSchema = z
  .array(z.strictObject({ name: z.string().min(1).max(40), key: z.string().regex(/^[a-f0-9]{64}$/) }))
  .max(32)
export type Roster = z.infer<typeof rosterSchema>
export interface Vault {
  read(): Roster
  save(entries: Roster): void
}
const port = 47382
export function lesson() {
  return randomBytes(16).toString('hex')
}
const mac = (key: string, value: string) =>
  createHmac('sha256', Buffer.from(key, 'hex')).update(value).digest()
export function ticket(key: string, id: string) {
  return mac(key, 'login/' + id).toString('hex')
}
export function beacon(ip: string, id: string, key: string) {
  const text = 'SL2/' + id + '/' + ip
  return Buffer.concat([Buffer.from(text + '/'), mac(key, text)])
}
export function identify(packet: Buffer, ip: string, key: string) {
  if (!isLanIp(ip) || packet.length > 96) return
  const id = packet.subarray(4, 36).toString()
  if (!/^[a-f0-9]{32}$/.test(id)) return
  const expected = beacon(ip, id, key)
  if (packet.length === expected.length && timingSafeEqual(packet, expected)) return id
}
export function announce(ip: string, id: string, entries: Roster, fail: () => void) {
  const socket = createSocket('udp4')
  let timer: NodeJS.Timeout | undefined
  const close = () => {
    clearInterval(timer)
    try {
      socket.close()
    } catch {}
  }
  socket.on('error', () => {
    close()
    fail()
  })
  socket.bind(0, ip, () => {
    try {
      socket.setBroadcast(true)
      const send = () => {
        for (const entry of entries) socket.send(beacon(ip, id, entry.key), port, '255.255.255.255')
      }
      send()
      timer = setInterval(send, 4000)
    } catch {
      close()
      fail()
    }
  })
  return close
}
export function listen(receive: (packet: Buffer, ip: string) => void, fail: () => void) {
  const socket = createSocket('udp4')
  socket.on('error', () => {
    try {
      socket.close()
    } catch {}
    fail()
  })
  socket.on('message', (packet, sender) => receive(packet, sender.address))
  socket.bind(port, '0.0.0.0')
  return () => {
    try {
      socket.close()
    } catch {}
  }
}
