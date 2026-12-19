import { z } from 'zod'

const label = z
  .string()
  .max(64)
  .regex(/^[^\x00-\x1f\x7f]*$/u)
const trackId = z.string().regex(/^[a-f0-9]{16}$/)
const unit = z.number().min(0).max(1)
export const liveSchema = z.strictObject({
  name: label,
  tempo: z.number().min(1).max(999),
  playing: z.boolean(),
  truncated: z.boolean(),
  tracks: z
    .array(
      z.strictObject({
        id: trackId,
        name: label,
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
        volume: unit,
        pan: z.number().min(-1).max(1),
        mute: z.boolean(),
        solo: z.boolean(),
        writable: z.boolean(),
      }),
    )
    .max(64),
})
export type Live = z.infer<typeof liveSchema>
export type Track = Live['tracks'][number]

const grant = z.string().regex(/^[0-9a-f]{32}$/)
const id = z.string().min(1).max(96)
const flag = z.boolean()
const help = z.enum(['none', 'asked', 'seen'])
const assistance = z.enum(['requested', 'declined', 'ready'])
const volume = { track: trackId, value: unit }
export const studentMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('pair') }),
  z.strictObject({
    type: z.literal('status'),
    screen: flag,
    live: flag,
    grant: grant.nullable(),
    help,
    assistance: assistance.optional(),
  }),
  z.strictObject({ type: z.literal('live'), data: liveSchema.nullable() }),
  z.strictObject({ type: z.literal('result'), request: grant, ok: flag }),
])
export const teacherMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('paired') }),
  z.strictObject({
    type: z.literal('remaining'),
    setup: z.literal(true).optional(),
    ms: z.number().int().min(1).max(5_400_000),
  }),
  z.strictObject({ type: z.literal('seen') }),
  z.strictObject({ type: z.literal('mobileCount'), count: z.number().int().min(0).max(2) }),
  z.strictObject({ type: z.literal('requestSupport') }),
  z.strictObject({ type: z.literal('focus'), enabled: flag }),
  z.strictObject({ type: z.literal('volume'), ...volume, grant, request: grant }),
])

const action = <T extends string>(type: T) => z.strictObject({ type: z.literal(type) })
export const actionSchema = z.discriminatedUnion('type', [
  action('refresh'),
  action('support'),
  z.strictObject({ type: z.literal('mobile'), access: z.enum(['view', 'touch', 'off']) }),
  action('decline'),
  action('picker'),
  z.strictObject({ type: z.literal('expand'), enabled: flag }),
  z.strictObject({ type: z.literal('requestSupport'), id }),
  action('leave'),
  action('rotate'),
  action('stop'),
  action('install'),
  action('quickInstall'),
  action('unpair'),
  action('screens'),
  action('screenReady'),
  action('screenOff'),
  action('forget'),
  z.strictObject({ type: z.literal('agent'), enabled: flag }),
  z.strictObject({
    type: z.literal('host'),
    mode: z.enum(['manual', 'setup', 'auto']).optional(),
    ip: z.string().max(15),
    room: z.string().trim().min(1).max(40),
  }),
  z.strictObject({
    type: z.literal('join'),
    remember: z.boolean().optional(),
    ip: z.string().max(15),
    name: z.string().trim().min(1).max(40),
    code: z.string().max(48),
  }),
  z.strictObject({ type: z.literal('decide'), id, accept: flag }),
  z.strictObject({ type: z.literal('focus'), id: id.nullable() }),
  z.strictObject({ type: z.literal('remove'), id }),
  z.strictObject({ type: z.literal('seen'), id }),
  z.strictObject({ type: z.literal('volume'), id, ...volume }),
  z.strictObject({ type: z.literal('help'), enabled: flag }),
  z.strictObject({ type: z.literal('share'), id }),
  z.strictObject({ type: z.literal('live'), enabled: flag }),
  z.strictObject({ type: z.literal('write'), enabled: flag }),
])
export type Action = z.infer<typeof actionSchema>
export interface Identity {
  id: string
  name: string
  ip: string
}
export interface Station extends Identity {
  screen: boolean
  live: boolean
  writable: boolean
  assistance?: z.infer<typeof assistance>
  help: z.infer<typeof help>
  data: Live | null
}
export interface State {
  suggestedName?: string
  mobileCount?: number
  assistance?: Station['assistance']
  mobile?: {
    origin: string
    count: number
    invite?: { code: string; access: 'view' | 'touch'; until: number }
  }
  expanded?: boolean
  paired?: string[]
  available?: boolean
  automatic?: boolean
  phase: 'idle' | 'hosting' | 'joining' | 'waiting' | 'connected'
  ip: string
  room: string
  code: string
  name: string
  pending: Identity[]
  stations: Station[]
  focus: string | null
  screen: boolean
  highQuality: boolean
  live: boolean
  data: Live | null
  writeUntil: number
  help: Station['help']
  expires: number
  ips: string[]
  installed: boolean
  agent: boolean
  canAgent: boolean
  native: boolean
  notice: string
  noticeId: number
}
export interface DisplayOption {
  id: string
  name: string
}
export type Response = { ok: true; displays?: DisplayOption[] } | { ok: false; error: string }
export type Frame = { id: string; bytes: Uint8Array }
export type Role = 'teacher' | 'student'
export interface API {
  readonly role: Role
  act: (action: Action) => Promise<Response>
  subscribe: (listener: (state: State) => void) => () => void
  frames: (listener: (frame: Frame) => void) => () => void
  send: (bytes: Uint8Array) => void
  onPicker?: (listener: () => void) => () => void
  onRevoke?: (listener: () => void) => () => void
  indicator: boolean
}
export const emptyState: State = {
  phase: 'idle',
  ip: '',
  room: '',
  code: '',
  name: '',
  pending: [],
  stations: [],
  focus: null,
  screen: false,
  highQuality: false,
  live: false,
  data: null,
  writeUntil: 0,
  help: 'none',
  expires: 0,
  ips: [],
  installed: false,
  agent: false,
  canAgent: false,
  native: false,
  notice: '',
  noticeId: 0,
}
