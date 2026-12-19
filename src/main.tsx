import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronUp, MousePointer2, Hand, Monitor, ShieldCheck, Square, X } from 'lucide-react'
import { emptyState, type Action, type State, type DisplayOption, type Response } from '../shared/model'
import { Welcome } from './Welcome'
import { Student } from './Student'
import { Teacher, receiveFrame } from './Teacher'
import {
  AppIcon,
  AudioGuide,
  Confirm,
  Context,
  Dialog,
  Invite,
  Settings,
  ScreenPicker,
  native,
  type ModalId,
} from './common'
import { demoState, demoCommand } from './demo'
import { begin, release, syncCapture } from './capture'
import '../design/tokens.css'
import './style.css'

const titles = {
  mobile: 'Tablette et téléphone',
  audio: 'Écouter avec Link Audio',
  settings: 'Réglages du poste',
  invite: 'Inviter un poste',
  leave: 'Fin de séance',
  remove: 'Déconnecter ce poste ?',
  screens: 'Partager un écran',
}
function Indicator() {
  const [s, set] = useState(emptyState)
  useEffect(() => {
    const off = native!.subscribe(set)
    void native!.act({ type: 'refresh' })
    return off
  }, [])
  const active = s.screen || s.live
  const asked = s.assistance === 'requested'
  const [error, setError] = useState('')
  async function send(a: Action) {
    setError('')
    const result = await native!.act(a)
    if (!result.ok) setError(result.error)
  }
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'Escape') void send({ type: 'expand', enabled: false })
      }}
    >
      {s.expanded && (
        <div className="quick-options">
          <button className="btn" onClick={() => send({ type: s.screen ? 'screenOff' : 'picker' })}>
            <Monitor />
            {s.screen ? 'Arrêter le partage d’écran' : 'Partager mon écran…'}
          </button>
          <button className="btn" onClick={() => send({ type: 'help', enabled: s.help === 'none' })}>
            <Hand />
            {s.help === 'none'
              ? 'Demander de l’aide'
              : s.help === 'asked'
                ? 'Aide demandée · Annuler'
                : 'Demande vue · Retirer'}
          </button>
          <button
            className="btn"
            onClick={() => send({ type: s.assistance === 'ready' ? 'decline' : 'support' })}
          >
            <MousePointer2 />
            {s.assistance === 'ready' ? 'Retirer l’invitation' : 'Assistance avec M. Reid…'}
          </button>
          <div role="status">
            {error ||
              (asked ? (
                <button className="btn danger" onClick={() => send({ type: 'decline' })}>
                  Refuser la demande de contrôle
                </button>
              ) : s.assistance === 'ready' ? (
                'Fermer le contrôle dans RustDesk séparément.'
              ) : (
                'Contrôle à confirmer et arrêter dans RustDesk.'
              ))}
          </div>
        </div>
      )}
      <div className="indicator">
        <AppIcon />
        <button
          className="quick-toggle"
          aria-label="Options pour Studio Link"
          aria-expanded={!!s.expanded}
          onClick={() => send({ type: 'expand', enabled: !s.expanded })}
        >
          <strong aria-live="polite">
            {s.writeUntil
              ? s.screen
                ? 'Écran · Live · Volumes'
                : 'Live · Volumes autorisés'
              : s.screen && s.live
                ? 'Écran et Live partagés'
                : s.screen
                  ? 'Écran partagé'
                  : s.live
                    ? 'Live partagé'
                    : s.assistance === 'ready'
                      ? 'Connecté · RustDesk'
                      : asked
                        ? 'Demande de contrôle'
                        : s.help === 'asked'
                          ? 'Aide demandée'
                          : s.help === 'seen'
                            ? 'Demande vue'
                            : 'Options pour Studio Link'}
            {asked && active && <small>Demande de contrôle</small>}
            {!!s.mobileCount && !(asked && active) && (
              <small>Prof · {s.mobileCount} mobile(s) relié(s)</small>
            )}
          </strong>
          <ChevronUp />
        </button>
        {active ? (
          <button className="btn danger" onClick={() => send({ type: 'stop' })}>
            <Square />
            Arrêter
          </button>
        ) : (
          <button
            className="btn"
            aria-label={s.help === 'none' ? 'Demander de l’aide' : 'Retirer la demande'}
            onClick={() => send({ type: 'help', enabled: s.help === 'none' })}
          >
            <Hand />
            {s.help === 'none' ? 'Aide' : 'Retirer'}
          </button>
        )}
      </div>
    </div>
  )
}
function App() {
  const [real, setReal] = useState<State>(emptyState)
  const [sim, setSim] = useState<State | null>(null)
  const demo = !!sim
  const s = sim ?? real
  const [box, modal] = useState<ModalId>(null)
  const [displays, setDisplays] = useState<DisplayOption[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const lastPhase = useRef(real.phase)
  const timeout = useRef(0)
  const lastMessage = useRef(0)
  function notice(msg: string) {
    clearTimeout(timeout.current)
    setMessage(msg)
    timeout.current = window.setTimeout(() => setMessage(''), 5800)
  }
  useEffect(() => {
    if (!native) return
    const unbind = native.subscribe((state) => {
      syncCapture(state)
      if (lastPhase.current !== state.phase) {
        modal(state.phase === 'hosting' && !state.automatic ? 'invite' : null)
        setError('')
        notice('')
        lastPhase.current = state.phase
      }
      if (state.noticeId !== lastMessage.current) {
        lastMessage.current = state.noticeId
        notice(state.notice)
      }
      if (state.phase !== 'idle') setSim(null)
      setReal(state)
    })
    const offPicker = native.onPicker?.(async () => {
      const r = await native!.act({ type: 'screens' })
      if (r.ok && r.displays && lastPhase.current === 'connected') {
        setDisplays(r.displays)
        setError('')
        modal('screens')
      } else if (!r.ok) notice(r.error)
    })
    const images = native.frames(receiveFrame)
    const off = native.onRevoke?.(release)
    void native.act({ type: 'refresh' })
    window.addEventListener('pagehide', release)
    return () => {
      unbind()
      offPicker?.()
      images()
      off?.()
      release()
      window.removeEventListener('pagehide', release)
    }
  }, [])
  async function act(a: Action): Promise<Response> {
    if (demo) {
      if (a.type === 'leave') {
        setSim(null)
        notice('')
      } else setSim((current) => (current ? demoCommand(current, a) : null))
      return { ok: true }
    }
    if (!native) return { ok: false, error: 'Application de bureau requise.' }
    if (['stop', 'screenOff', 'leave'].includes(a.type)) release()
    const res = await native.act(a).catch(() => ({ ok: false, error: 'Action indisponible.' }) as const)
    if (!res.ok) {
      if (box) setError(res.error)
      else notice(res.error)
    }
    return res
  }
  const pending = s.pending[0]
  const end = () => {
    modal(null)
    setError('')
  }
  function handleDecision(accept: boolean) {
    if (!pending) return
    end()
    void act({ type: 'decide', id: pending.id, accept })
  }
  return (
    <Context.Provider
      value={{
        s,
        demo,
        act,
        modal: (id) => {
          modal(id)
          setError('')
        },
        notice,
      }}
    >
      {s.phase === 'hosting' ? (
        <Teacher />
      ) : s.phase === 'connected' ? (
        <Student
          choose={(items) => {
            setDisplays(items)
            modal('screens')
          }}
        />
      ) : (
        <Welcome
          launch={() => {
            setSim(demoState())
            notice('')
          }}
        />
      )}
      {pending ? (
        <Dialog key={pending.id} title="Demande de connexion" close={() => handleDecision(false)}>
          <div className="pending row">
            <Monitor />
            <div>
              <h2>{pending.name}</h2>
              <code>{pending.ip}</code>
            </div>
          </div>
          <p>
            Vérifiez que le nom et l’adresse du poste sont ceux attendus. La demande expire au bout d’une
            minute.
          </p>
          <div className="row end">
            <button className="btn" onClick={() => handleDecision(false)}>
              Refuser
            </button>
            <button className="btn primary" onClick={() => handleDecision(true)}>
              <ShieldCheck />
              Admettre
            </button>
          </div>
        </Dialog>
      ) : box ? (
        <Dialog key={box} title={box === 'leave' && demo ? 'Quitter la démo ?' : titles[box]} close={end}>
          {box === 'mobile' ? (
            <>
              <p className="dialog-intro">
                Réservé au professeur. Prévenez les élèves avant de consulter leurs partages sur vos
                appareils. Le certificat HTTPS du collège doit être installé sur le poste professeur.
              </p>
              <p>
                Consultation pour voir les écrans et pistes partagés. Commandes pour sélectionner le poste
                sur le bureau, accuser réception et régler les volumes autorisés.
              </p>
              {s.mobile && (
                <div className="info">
                  <div>
                    <strong>{s.mobile.origin}</strong>
                    <p>{s.mobile.count} appareil(s) associé(s) sur 2</p>
                    {s.mobile.invite && (
                      <>
                        <code>{s.mobile.invite.code}</code>
                        <p>
                          {s.mobile.invite.access === 'view' ? 'Consultation' : 'Commandes'} · Code privé à
                          usage unique, valable deux minutes.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}
              <div className="row end wrap">
                {s.mobile && (
                  <button className="btn danger" onClick={() => act({ type: 'mobile', access: 'off' })}>
                    Couper les accès
                  </button>
                )}
                {(s.mobile?.count ?? 0) < 2 && (
                  <>
                    <button className="btn" onClick={() => act({ type: 'mobile', access: 'view' })}>
                      Code consultation
                    </button>
                    <button
                      className="btn primary"
                      onClick={() => act({ type: 'mobile', access: 'touch' })}
                    >
                      Code commandes
                    </button>
                  </>
                )}
              </div>
            </>
          ) : box === 'audio' ? (
            <AudioGuide />
          ) : box === 'settings' ? (
            <Settings />
          ) : box === 'invite' ? (
            <Invite />
          ) : box === 'screens' ? (
            <ScreenPicker
              items={displays}
              onPick={(id) => {
                end()
                if (native) void begin(native, id, notice)
              }}
            />
          ) : (
            <Confirm remove={box === 'remove'} />
          )}
          {error && (
            <div role="alert" className="warning">
              {error}
            </div>
          )}
          {box === 'settings' && !error && message && (
            <div role="status" className="info">
              {message}
            </div>
          )}
        </Dialog>
      ) : null}
      {message && !box && !pending && (
        <div role="status" className="toast row">
          {message}
          <button aria-label="Masquer" className="icon small ghost" onClick={() => notice('')}>
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(native?.indicator ? <Indicator /> : <App />)
