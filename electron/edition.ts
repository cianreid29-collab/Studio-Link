import type { Action, Role } from '../shared/model.js'

// Une application distribuée tire exclusivement son rôle du paquet local.
// Les arguments de lancement ne servent qu'aux développeurs depuis les sources.
export function resolveRole(packaged: boolean, metadata: unknown, argv: string[]): Role {
  const values = argv.filter((arg) => arg.startsWith('--role='))
  const role = packaged ? metadata : values.length === 1 ? values[0]?.slice(7) : null
  if (role === 'teacher' || role === 'student') return role
  throw Error('Édition Studio Link absente ou invalide.')
}

// La compilation impose de classer toute nouvelle action avant son ajout à l’IPC.
const permissions: Record<Action['type'], Role | 'both'> = {
  refresh: 'both',
  support: 'both',
  mobile: 'teacher',
  decline: 'student',
  picker: 'student',
  expand: 'student',
  requestSupport: 'teacher',
  leave: 'both',
  host: 'teacher',
  rotate: 'teacher',
  decide: 'teacher',
  remove: 'teacher',
  focus: 'teacher',
  seen: 'teacher',
  volume: 'teacher',
  install: 'student',
  quickInstall: 'student',
  unpair: 'both',
  agent: 'student',
  forget: 'student',
  join: 'student',
  screens: 'student',
  share: 'student',
  screenReady: 'student',
  screenOff: 'student',
  live: 'student',
  write: 'student',
  help: 'student',
  stop: 'student',
}
export function canAct(role: Role, type: Action['type']): boolean {
  return permissions[type] === 'both' || permissions[type] === role
}
