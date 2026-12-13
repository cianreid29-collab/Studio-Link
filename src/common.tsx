import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  X,
  Headphones,
  AudioLines,
  ShieldCheck,
  ArrowRight,
  Monitor,
  Settings2,
  Radio,
  Power,
  Check,
  LockKeyhole,
} from 'lucide-react'
import type { State, Action, Response, API, DisplayOption } from '../shared/model'
import wordmark from '../assets/brand/wordmark-dark.svg'
import appIcon from '../assets/brand/app-icon-soft-glass.svg'

declare global {
  interface Window {
    studio?: API
  }
}
export const native = window.studio
export type ModalId = 'mobile' | 'audio' | 'settings' | 'invite' | 'leave' | 'screens' | 'remove' | null
type Tools = {
  s: State
  demo: boolean
  act: (a: Action) => Promise<Response>
  modal: (id: ModalId) => void
  notice: (msg: string) => void
}
export const Context = createContext<Tools>(null!)
export const useStudio = () => useContext(Context)
export function Brand() {
  return <img className="brand" alt="Studio Link" src={wordmark} />
}
export function AppIcon() {
  return <img className="app-icon" alt="" src={appIcon} />
}
export function Dot({ color = 'green' }: { color?: string }) {
  return <i aria-hidden className={'dot ' + color} />
}
export function Timer({ end }: { end: number }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const sec = Math.max(0, Math.ceil((end - now) / 1000))
  return (
    <time>
      {String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}
    </time>
  )
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: React.ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const box = ref.current!
    box.showModal()
    return () => box.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inner">
        <div className="row spread">
          <h2 id="modal-title">{title}</h2>
          <button className="icon ghost" aria-label="Fermer" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function AudioGuide() {
  return (
    <>
      <p className="dialog-intro">
        L’écoute se fait dans Ableton Live 12.4 ou ultérieur, sur les deux postes. Studio Link ne reçoit pas
        le son.
      </p>
      <div className="warning">
        <LockKeyhole />
        <div>
          <b>Réseau privé réservé aux deux postes</b>
          <p>
            Chaque participant Link Audio peut écouter ou enregistrer vos pistes. Obtenez l’accord de
            chacun. Link synchronise aussi le tempo.
          </p>
        </div>
      </div>
      <div className="steps">
        <section>
          <Monitor />
          <div>
            <h3>Sur le PC · Live Lite</h3>
            <p>
              Choisissez le pilote ASIO dans Réglages → Audio. Ouvrez un Set de test sans micro et vérifiez
              le niveau de la sortie Main.
            </p>
          </div>
        </section>
        <section>
          <Radio />
          <div>
            <h3>Sur les deux postes</h3>
            <p>
              Activez Link, puis Link Audio dans son menu. Vérifiez la liste des participants. Laissez Start
              Stop Sync désactivé.
            </p>
          </div>
        </section>
        <section>
          <Headphones />
          <div>
            <h3>Sur le Mac · Live Suite</h3>
            <p>
              Créez une piste audio (⌘T). Sous Audio From, choisissez le PC, puis Main. Réglez Monitor sur
              In, sans armer. Utilisez un casque à faible volume.
            </p>
          </div>
        </section>
        <section>
          <Power />
          <div>
            <h3>Pour arrêter l’écoute</h3>
            <p>
              Désactivez Link Audio, puis Link dans Live sur les deux postes. Quitter Studio Link ne coupe
              pas le son.
            </p>
          </div>
        </section>
      </div>
    </>
  )
}
export function Invite() {
  const { s, act } = useStudio()
  return (
    <>
      <p className="dialog-intro">
        Sur le PC, ouvrez le mode Élève et saisissez ces deux valeurs. Transmettez le code en privé.
      </p>
      <div className="ticket">
        <label>Adresse du professeur</label>
        <code>{s.ip}</code>
        <label>Code à usage unique</label>
        <code className="code">{s.code}</code>
      </div>
      <p className="hint">
        Le code est renouvelé après chaque utilisation et toutes les 5 minutes. Vérifiez le nom et l’adresse
        du poste avant de l’admettre.
      </p>
      <button className="btn full" onClick={() => act({ type: 'rotate' })}>
        Renouveler le code
      </button>
    </>
  )
}
export function Settings() {
  const { s, act, notice } = useStudio()
  const [busy, setBusy] = useState(false)
  async function run(a: Action) {
    setBusy(true)
    try {
      const r = await act(a)
      if (!r.ok) notice(r.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="options">
      <div className="row spread">
        <h3>
          <AudioLines /> Pont Ableton Live
        </h3>
        <span className="status">
          <Dot color={s.installed ? 'green' : 'muted'} />
          {s.installed ? 'Clé configurée' : 'Non configuré'}
        </span>
      </div>
      <p>
        Fermez Live. L’installation rapide utilise Documents → Ableton → User Library et crée le dossier
        manquant. Pour une bibliothèque personnalisée, choisissez le dossier <b>Remote Scripts</b>. Gardez
        cette bibliothèque hors synchronisation cloud.
      </p>
      <p>
        Relancez Live. Dans Réglages → Tempo &amp; MIDI, choisissez la surface de contrôle <b>StudioLink</b>
        , sans entrée ni sortie MIDI.
      </p>
      <div className="row wrap">
        {!s.installed && (
          <button
            className="btn primary"
            disabled={!s.native || s.live || busy}
            onClick={() => run({ type: 'quickInstall' })}
          >
            Installation rapide
          </button>
        )}
        <button
          className="btn"
          disabled={!s.native || s.live || busy}
          onClick={() => run({ type: 'install' })}
        >
          {s.installed ? 'Vérifier le dossier' : 'Installer le pont'}
          <ArrowRight />
        </button>
        {s.installed && (
          <button className="btn ghost" disabled={s.live || busy} onClick={() => run({ type: 'forget' })}>
            Oublier la clé
          </button>
        )}
      </div>
      <hr />
      <div className="row spread">
        <h3>
          <Settings2 /> Agent élève au démarrage
        </h3>
        <button
          role="switch"
          aria-label="Démarrage à la connexion"
          aria-checked={s.agent}
          className="toggle"
          disabled={!s.canAgent || s.live || busy}
          onClick={() => run({ type: 'agent', enabled: !s.agent })}
        >
          <span />
        </button>
      </div>
      <p>
        {!s.canAgent ? 'Disponible dans l’application empaquetée sur Windows et macOS. ' : ''}À l’ouverture
        de session, l’icône apparaît. Un poste associé rejoint les cours ouverts à sa salle. Aucun écran ni
        Set n’est partagé automatiquement.
      </p>
      <div className="info">
        <ShieldCheck />
        <span>
          Ni enregistrement des écrans, ni micro, ni historique de séance. La clé du pont est conservée
          localement.
        </span>
      </div>
    </div>
  )
}
export function Confirm({ remove = false }: { remove?: boolean }) {
  const { act, s, modal, demo } = useStudio()
  const station = s.stations.find((t) => t.id === s.focus)
  return (
    <>
      <p className="dialog-intro">
        {remove
          ? 'Le poste ' + (station?.name ?? 'sélectionné') + ' devra utiliser un nouveau code pour revenir.'
          : demo
            ? 'Les modifications de cet exemple seront effacées.'
            : s.phase === 'hosting'
              ? 'Tous les postes seront déconnectés et les images effacées de la vue.'
              : 'Votre écran et votre session Live ne seront plus partagés dans Studio Link.'}
      </p>
      {!demo && (
        <div className="warning">
          <Headphones />
          <span>Désactivez aussi Link Audio dans Live sur les deux postes pour couper le son.</span>
        </div>
      )}
      <div className="row end">
        <button className="btn" onClick={() => modal(null)}>
          Annuler
        </button>
        <button
          className="btn danger"
          onClick={() => {
            modal(null)
            if (!remove) void act({ type: 'leave' })
            else if (station) void act({ type: 'remove', id: station.id })
          }}
        >
          {remove
            ? 'Déconnecter'
            : demo
              ? 'Quitter la démo'
              : s.phase === 'hosting'
                ? 'Terminer la séance'
                : 'Quitter la séance'}
        </button>
      </div>
    </>
  )
}
export function ScreenPicker({ items, onPick }: { items: DisplayOption[]; onPick: (id: string) => void }) {
  const [id, set] = useState(items[0]?.id)
  const { s } = useStudio()
  return (
    <>
      <p className="dialog-intro">
        Le professeur ({s.ip}) verra tout l’écran sélectionné, y compris les autres applications et
        notifications.
      </p>
      <div className="picker">
        {items.map((d) => (
          <button
            key={d.id}
            className={'btn full ' + (d.id === id ? 'selected' : '')}
            onClick={() => set(d.id)}
          >
            <Monitor />
            {d.name}
            {d.id === id && <Check />}
          </button>
        ))}
      </div>
      <p className="hint">
        Masquez les informations privées avant de commencer. Vous pourrez arrêter le partage depuis le
        bandeau flottant.
      </p>
      <button className="btn primary full" disabled={!id} onClick={() => onPick(id)}>
        Partager cet écran
      </button>
    </>
  )
}
