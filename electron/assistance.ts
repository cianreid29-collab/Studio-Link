import { isLanIp } from './lan.js'
import type { State } from '../shared/model.js'

// Only the selected, admitted peer's socket address. No user-supplied arguments.
export function assistanceTarget(s: State) {
  const p = s.stations.find((item) => item.id === s.focus)
  if (
    s.phase !== 'hosting' ||
    s.expires <= Date.now() ||
    p?.assistance !== 'ready' ||
    !isLanIp(p.ip) ||
    p.ip === '127.0.0.1'
  )
    throw Error('Demandez un nouvel accord à ce poste.')
  return p
}
