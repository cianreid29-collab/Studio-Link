import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Monitor, ShieldCheck, Square, X } from 'lucide-react'
import { emptyState, type Action, type State, type DisplayOption, type Response } from '../shared/model'
import { Welcome } from './Welcome'
import { Student } from './Student'
import { Teacher, receiveFrame } from './Teacher'
import {
  AudioGuide,
  Confirm,
  Context,
  Dialog,
  Dot,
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
  return (
    <div className="indicator">
      <Dot color={s.writeUntil ? 'purple' : 'blue'} />
      <strong>
        {s.writeUntil
          ? s.screen
            ? 'Écran · Live · Volumes'
            : 'Live · Volumes autorisés'
          : s.screen && s.live
            ? 'Écran et Live partagés'
            : s.screen
              ? 'Écran partagé'
              : 'Live partagé'}
      </strong>
      <button className="btn danger" onClick={() => native!.act({ type: 'stop' })}>
        <Square />
        Arrêter
      </button>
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
        modal(state.phase === 'hosting' ? 'invite' : null)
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
    const images = native.frames(receiveFrame)
    const off = native.onRevoke?.(release)
    void native.act({ type: 'refresh' })
    window.addEventListener('pagehide', release)
    return () => {
      unbind()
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
          {box === 'audio' ? (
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
