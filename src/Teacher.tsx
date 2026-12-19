import React, { useEffect, useRef, useState, useLayoutEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  Clock3,
  Columns3,
  Grid2X2,
  Hand,
  Headphones,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorOff,
  MousePointer2,
  Play,
  Plus,
  Radio,
  Search,
  TabletSmartphone,
  SlidersHorizontal,
  Square,
  Unplug,
  UsersRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { Station, Track, Frame } from '../shared/model'
import { Brand, Dot, Timer, useStudio, native } from './common'
import { DemoScreen } from './DemoScreen'

const frames = new Map<string, (image: Frame) => void>()
export function receiveFrame(frame: Frame) {
  frames.get(frame.id)?.(frame)
}
function Feed({ item }: { item: Station }) {
  const { demo } = useStudio()
  const img = useRef<HTMLImageElement>(null)
  const [delayed, setDelayed] = useState(false)
  useEffect(() => {
    if (demo || !item.screen) return
    const target = img.current!
    let url = '',
      delay = 0
    function clear() {
      if (url) URL.revokeObjectURL(url)
      url = ''
      target.removeAttribute('src')
    }
    function expire() {
      clear()
      setDelayed(true)
    }
    setDelayed(false)
    delay = window.setTimeout(expire, 4200)
    frames.set(item.id, ({ bytes }) => {
      const last = url
      url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }))
      target.src = url
      if (last) URL.revokeObjectURL(last)
      setDelayed(false)
      clearTimeout(delay)
      delay = window.setTimeout(expire, 4200)
    })
    return () => {
      clearTimeout(delay)
      frames.delete(item.id)
      clear()
    }
  }, [demo, item.id, item.screen])
  if (!item.screen)
    return (
      <span className="offline">
        <MonitorOff />
        {item.assistance === 'ready' ? 'Poste connecté · Image arrêtée pour RustDesk' : 'Écran non partagé'}
      </span>
    )
  if (demo) return <DemoScreen seed={Number(item.id)} />
  return (
    <>
      <span className="offline">
        <Radio />
        {delayed ? 'Flux interrompu' : 'En attente de l’image…'}
      </span>
      <img ref={img} className="frame" alt={'Écran de ' + item.name} />
    </>
  )
}
function HelpButton({ item }: { item: Station }) {
  const { act } = useStudio()
  if (item.help === 'none') return null
  return item.help === 'seen' ? (
    <span className="tag">
      <Check />
      Demande vue
    </span>
  ) : (
    <button className="btn amber" onClick={() => act({ type: 'seen', id: item.id })}>
      <Hand />
      Accuser réception
    </button>
  )
}
function Fader({ track, p }: { track: Track; p: Station }) {
  const { act, notice } = useStudio()
  const [draft, set] = useState<number | null>(null)
  const [busy, block] = useState(false)
  const enabled = p.writable && track.writable
  const value = enabled ? (draft ?? track.volume) : track.volume
  const last = useRef<number | null>(null)
  useEffect(() => {
    if (!enabled) {
      set(null)
      last.current = null
    }
  }, [enabled])
  async function commit() {
    if (last.current === null || busy || !enabled) return
    const target = last.current
    last.current = null
    block(true)
    try {
      const answer = await act({ type: 'volume', id: p.id, track: track.id, value: target })
      if (answer.ok) notice('Volume confirmé · ' + track.name)
    } finally {
      set(null)
      block(false)
    }
  }
  return (
    <div className="fader">
      <div className="row spread">
        <strong>
          <i style={{ background: track.color }} />
          {track.name}
        </strong>
        <span className="row">
          {track.mute && <b className="mute">M</b>}
          {track.solo && <b className="solo">S</b>}
          <output>{Math.round(value * 100)} %</output>
        </span>
      </div>
      <input
        type="range"
        min="0"
        max="1"
        step=".001"
        value={value}
        title={
          !track.writable
            ? 'Piste protégée dans Live'
            : !p.writable
              ? 'Lecture seule'
              : 'Relâchez pour appliquer'
        }
        style={{ '--value': value * 100 + '%', '--track': track.color } as React.CSSProperties}
        aria-label={'Volume ' + track.name}
        disabled={!enabled || busy}
        onChange={(e) => {
          last.current = Number(e.target.value)
          set(last.current)
        }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        onPointerCancel={() => {
          last.current = null
          set(null)
        }}
      />
    </div>
  )
}
function Mixer({ p }: { p: Station }) {
  const data = p.data
  return (
    <aside className="mixer glass">
      <div className="mix-head">
        <div className="row spread">
          <h3>
            <SlidersHorizontal />
            Ableton Live
          </h3>
          <Dot color={data ? 'green' : 'muted'} />
        </div>
        {data && (
          <>
            <h2>{data.name}</h2>
            <div className="row info-line">
              {data.playing ? (
                <>
                  <Play className="playing" fill="currentColor" />
                  En lecture
                </>
              ) : (
                <>
                  <Square />À l’arrêt
                </>
              )}
              <span>{data.tempo.toFixed(1)} BPM</span>
            </div>
          </>
        )}
      </div>
      {data ? (
        <>
          <div className="mix-sub row spread">
            <span>
              {data.tracks.length} piste{data.tracks.length !== 1 ? 's' : ''}
            </span>
            <span className={p.writable ? 'purple' : ''}>
              {p.writable ? 'Volumes autorisés' : 'Lecture seule'}
            </span>
          </div>
          <div className="tracks">
            {data.tracks.map((t) => (
              <Fader key={t.id} p={p} track={t} />
            ))}
            {!data.tracks.length && <p>Ce Set ne contient pas de piste.</p>}
            {data.truncated && <p>Seules les 64 premières pistes sont visibles.</p>}
          </div>
          <div className="meter-note">
            {p.writable
              ? 'Position du fader. Relâchez pour appliquer. Les pistes protégées restent verrouillées.'
              : 'L’élève peut autoriser le réglage des volumes pendant 5 minutes.'}
          </div>
        </>
      ) : (
        <div className="center-note">
          <AudioLines />
          <h3>{p.live ? 'En attente de Live' : 'Session non partagée'}</h3>
          <p>
            {p.live
              ? 'Vérifiez que Live est ouvert et que la surface StudioLink est sélectionnée sur le poste élève.'
              : 'L’élève peut partager les informations de son Set depuis son poste.'}
          </p>
        </div>
      )}
    </aside>
  )
}
function Detail({ p }: { p: Station }) {
  const { s, act, demo, modal } = useStudio()
  const [large, expand] = useState(false)
  const [zoom, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  useLayoutEffect(() => {
    const box = viewport.current
    if (!box) return
    box.scrollTo((box.scrollWidth - box.clientWidth) / 2, (box.scrollHeight - box.clientHeight) / 2)
  }, [large, zoom])
  function close() {
    expand(false)
    setZoom(1)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (large) close()
        else void act({ type: 'focus', id: null })
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [large, act])
  useEffect(() => {
    if (!p.screen) close()
  }, [p.screen])
  return (
    <main className="detail">
      <header className="row spread">
        <div className="row">
          <button className="btn ghost" onClick={() => act({ type: 'focus', id: null })}>
            <ArrowLeft />
            Retour à la salle
          </button>
          <span className="divide" />
          <Dot />
          <h2>{p.name}</h2>
          {demo ? <span className="tag demo">Démo</span> : <code>{p.ip}</code>}
        </div>
        <div className="row">
          {!demo && s.mobile && (
            <button className="btn" onClick={() => modal('mobile')}>
              <TabletSmartphone />
              Mobiles · {s.mobile.count}
            </button>
          )}
          <HelpButton item={p} />
          <button className="btn" onClick={() => modal('audio')}>
            <Headphones />
            Link Audio
          </button>
          {!demo && (
            <button
              className="icon"
              title="Déconnecter le poste"
              aria-label="Déconnecter le poste"
              onClick={() => modal('remove')}
            >
              <Unplug />
            </button>
          )}
        </div>
      </header>
      <div className="split">
        <section className={'screen glass ' + (large ? 'large' : '')}>
          <div className="row spread screen-title">
            <h3>
              <Monitor />
              {large ? p.name : 'Écran du poste'}
            </h3>
            <div className="row">
              {demo ? (
                <span className="tag demo">Démo · Illustration</span>
              ) : p.screen ? (
                <span className="tag">
                  <Dot />
                  Partage actif
                </span>
              ) : null}
              {large && (
                <>
                  <button
                    className="icon small"
                    onClick={() => setZoom(Math.max(1, zoom - 0.5))}
                    disabled={zoom <= 1}
                    aria-label="Réduire"
                  >
                    <ZoomOut />
                  </button>
                  <code>{zoom * 100} %</code>
                  <button
                    className="icon small"
                    onClick={() => setZoom(Math.min(3, zoom + 0.5))}
                    disabled={zoom >= 3}
                    aria-label="Zoomer"
                  >
                    <ZoomIn />
                  </button>
                </>
              )}
              <button
                className="icon"
                aria-label={large ? 'Réduire l’écran' : 'Agrandir l’écran'}
                disabled={!p.screen}
                onClick={() => (large ? close() : expand(true))}
              >
                {large ? <Minimize2 /> : <Maximize2 />}
              </button>
            </div>
          </div>
          <div
            ref={viewport}
            className="viewport"
            onDoubleClick={() => {
              if (p.screen) large ? close() : expand(true)
            }}
          >
            <div className="feed" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
              <Feed item={p} />
            </div>
          </div>
          <footer className="row">
            {large ? (
              'Échap pour réduire · Double-clic pour revenir'
            ) : demo ? (
              'Illustration locale · Aucun poste réel'
            ) : (
              <>
                <span role="status">
                  {p.assistance === 'requested'
                    ? 'En attente de l’élève'
                    : p.assistance === 'declined'
                      ? 'Demande refusée'
                      : p.assistance === 'ready'
                        ? 'Accord temporaire · 1 min maximum'
                        : 'Écran en lecture seule'}
                </span>
                {!p.assistance && (
                  <button className="btn" onClick={() => act({ type: 'requestSupport', id: p.id })}>
                    <MousePointer2 />
                    Demander le contrôle
                  </button>
                )}
                {p.assistance === 'ready' && (
                  <button className="btn primary" onClick={() => act({ type: 'support' })}>
                    <MousePointer2 />
                    Connecter RustDesk
                  </button>
                )}
              </>
            )}
          </footer>
        </section>
        <Mixer p={p} />
      </div>
    </main>
  )
}
function Side({ help, filter }: { help: boolean; filter: (b: boolean) => void }) {
  const { s, demo, modal } = useStudio()
  const count = s.stations.filter((p) => p.help === 'asked').length
  return (
    <aside className="sidebar">
      <Brand />
      <div className="side-body">
        <small>Ma séance</small>
        <button className={'nav ' + (!help ? 'current' : '')} onClick={() => filter(false)}>
          <LayoutGrid />
          Supervision
        </button>
        <button className={'nav ' + (help ? 'current' : '')} onClick={() => filter(true)}>
          <Hand />
          Demandes{count > 0 && <b>{count}</b>}
        </button>
        <hr />
        <small>Outils</small>
        {!demo && (
          <button className="nav" onClick={() => modal('mobile')}>
            <TabletSmartphone />
            {s.mobile ? 'Mobiles · ' + s.mobile.count : 'Tablette et téléphone'}
          </button>
        )}
        <button className="nav" onClick={() => modal('audio')}>
          <Headphones />
          Link Audio
          <ChevronRight />
        </button>
      </div>
      <div className="side-foot">
        {demo ? (
          <div className="demo-info">
            <h3>
              <Radio />
              Mode démo
            </h3>
            <p>Données fictives, sans connexion réseau.</p>
          </div>
        ) : (
          <div className="side-status">
            <div className="row">
              <Dot />
              Séance active
            </div>
            <div className="row">
              <Clock3 />
              Fin dans <Timer end={s.expires} />
            </div>
          </div>
        )}
        <button className={'btn full ' + (!demo ? 'red-outline' : '')} onClick={() => modal('leave')}>
          {demo ? <ArrowLeft /> : <Square />}
          {demo ? 'Quitter la démo' : 'Terminer'}
        </button>
      </div>
    </aside>
  )
}
export function Teacher() {
  const { s, act, demo, modal } = useStudio()
  const [help, filter] = useState(false)
  const [list, setList] = useState(false)
  const [query, search] = useState('')
  const [size, resize] = useState(220)
  const asked = s.stations.filter((t) => t.help === 'asked').length
  const visible = s.stations.filter(
    (t) => (!help || t.help !== 'none') && t.name.toLowerCase().includes(query.toLowerCase().trim()),
  )
  const active = s.stations.find((t) => t.id === s.focus)
  if (active) return <Detail p={active} key={active.id} />
  return (
    <main className="dashboard">
      <Side
        help={help}
        filter={(b) => {
          filter(b)
          search('')
        }}
      />
      <section className="workspace">
        <header className="row spread">
          <div>
            <h1>{help ? 'Demandes d’aide' : s.room}</h1>
            <div className="row subtitle">
              {demo ? (
                <>
                  <Dot color="purple" />
                  Séance de démonstration
                </>
              ) : (
                <>
                  <Dot />
                  Séance active <i /> <code>{s.ip}</code>
                </>
              )}
            </div>
          </div>
          {!demo && (
            <button className="btn primary" onClick={() => modal('invite')}>
              <Plus />
              Inviter un poste
            </button>
          )}
          {demo && (
            <span className="tag demo">
              <Radio />
              Démo
            </span>
          )}
        </header>
        <div className="stats">
          <div className="glass">
            <UsersRound />
            <b>{s.stations.length}</b>
            <span>Postes connectés</span>
          </div>
          <div className="glass">
            <Monitor />
            <b>{s.stations.filter((t) => t.screen).length}</b>
            <span>Écrans partagés</span>
          </div>
          <button
            className="glass"
            onClick={() => {
              filter(!help)
              search('')
            }}
          >
            <Hand />
            <b>{asked}</b>
            <span>Demandes en attente</span>
          </button>
        </div>
        {s.stations.length > 0 && (
          <div className="tools row spread">
            <label className="search">
              <Search />
              <input
                placeholder="Rechercher un poste"
                aria-label="Rechercher un poste"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query && (
                <button className="icon small ghost" onClick={() => search('')} aria-label="Effacer">
                  <X />
                </button>
              )}
            </label>
            <div className="row">
              {!list && (
                <label className="density">
                  <Columns3 />
                  <input
                    type="range"
                    min={175}
                    max={370}
                    value={size}
                    aria-label="Taille des écrans"
                    onChange={(e) => resize(Number(e.target.value))}
                  />
                </label>
              )}
              <div className="segmented">
                <button
                  className="icon"
                  aria-label="Mosaïque"
                  aria-pressed={!list}
                  onClick={() => setList(false)}
                >
                  <Grid2X2 />
                </button>
                <button
                  className="icon"
                  aria-label="Liste"
                  aria-pressed={list}
                  onClick={() => setList(true)}
                >
                  <List />
                </button>
              </div>
            </div>
          </div>
        )}
        {!s.stations.length ? (
          <div className="empty glass">
            <div className="role-icon">
              <Monitor />
            </div>
            <h2>La salle est ouverte</h2>
            <p>
              Invitez le premier poste avec un code à usage unique.
              <br />
              Vous validerez son entrée ici.
            </p>
            <button className="btn" onClick={() => modal('invite')}>
              Afficher le code
              <ArrowRight />
            </button>
          </div>
        ) : !visible.length ? (
          <div className="empty glass">
            <Search />
            <h2>{query ? 'Aucun poste correspondant' : 'Aucune demande d’aide'}</h2>
            <button
              className="btn"
              onClick={() => {
                filter(false)
                search('')
              }}
            >
              Voir tous les postes
            </button>
          </div>
        ) : (
          <div
            className={list ? 'station-list' : 'station-grid'}
            style={{ '--size': size + 'px' } as React.CSSProperties}
          >
            {visible.map((t) => (
              <button
                className={'station ' + (t.help === 'asked' ? 'raised' : '')}
                key={t.id}
                onClick={() => act({ type: 'focus', id: t.id })}
              >
                <span className="feed">
                  <Feed item={t} />
                </span>
                <span className="station-title row">
                  <Dot />
                  <strong>{t.name}</strong>
                </span>
                {list && <span className="track-info">{t.data?.name ?? 'Live non partagé'}</span>}
                {t.help !== 'none' && (
                  <span className={'badge ' + (t.help === 'asked' ? '' : 'seen')}>
                    {t.help === 'asked' ? <Hand /> : <Check />}
                    {t.help === 'asked' ? 'Aide' : 'Vue'}
                  </span>
                )}
                <span className="station-info row">
                  {t.data && (
                    <>
                      <AudioLines />
                      {Math.round(t.data.tempo)} BPM
                    </>
                  )}
                </span>
                {list && <ChevronRight />}
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
