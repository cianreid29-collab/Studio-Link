import { emptyState, type Action, type State, type Station } from '../shared/model'

const voices = ['Kick', 'Drums', 'Perc', 'Bass', 'Keys', 'Pad', 'Lead', 'Vox']
const colors = ['#ba99ff', '#a186ed', '#e392fd', '#f094b9', '#77dacf', '#62bfd0', '#edb76c', '#88a5f2']
const names = [
  'Brume matinale',
  'Nuances',
  'Ligne claire',
  'Interlude',
  'Première prise',
  'Horizon',
  'Éclats',
  'Fragments',
  'Minuit',
  'À contretemps',
  'Pulsations',
  'Nébuleuse',
  'Prélude',
  'Courants',
  'Boucle 01',
  'Essai studio',
]
export function demoState(): State {
  return {
    ...emptyState,
    phase: 'hosting',
    room: 'Salle de musique',
    stations: names.map((name, i): Station => ({
      id: String(i),
      name: i === 15 ? 'Studio annexe' : 'PC ' + String(i + 1).padStart(2, '0'),
      ip: 'Exemple',
      screen: i !== 9,
      live: i !== 9,
      writable: i !== 2,
      help: i === 2 || i === 6 ? 'asked' : 'none',
      data:
        i === 9
          ? null
          : {
              name,
              tempo: [112, 90, 124, 98, 120, 132, 95, 78][i % 8],
              playing: i % 3 === 0,
              truncated: false,
              tracks: voices.map((n, j) => ({
                id: String(j),
                name: n,
                color: colors[j],
                volume: [0.76, 0.68, 0.43, 0.8, 0.54, 0.27, 0.39, 0.61][j],
                pan: 0,
                mute: j === 2,
                solo: false,
                writable: true,
              })),
            },
    })),
  }
}
export function demoCommand(s: State, a: Action): State {
  switch (a.type) {
    case 'focus':
      return { ...s, focus: a.id }
    case 'seen':
      return { ...s, stations: s.stations.map((p) => (p.id === a.id ? { ...p, help: 'seen' } : p)) }
    case 'volume':
      return {
        ...s,
        stations: s.stations.map((p) =>
          p.id === a.id && p.data && p.writable
            ? {
                ...p,
                data: {
                  ...p.data,
                  tracks: p.data.tracks.map((t) => (t.id === a.track ? { ...t, volume: a.value } : t)),
                },
              }
            : p,
        ),
      }
    default:
      return s
  }
}
