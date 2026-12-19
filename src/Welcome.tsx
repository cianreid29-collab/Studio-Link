import React, { useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Play,
  Pause,
  Headphones,
  Settings,
  Monitor,
  Presentation,
  PanelsTopLeft,
  ShieldCheck,
  Wifi,
  LockKeyhole,
  Loader,
  RefreshCw,
} from 'lucide-react'
import { AppIcon, Brand, native, useStudio } from './common'
import { version } from '../package.json'
import { Downloads, delivery } from './Delivery'
import { useEntrance, Wave } from './Motion'

function Form({ host, back }: { host: boolean; back: () => void }) {
  const { s, act, notice } = useStudio()
  const [name, setName] = useState(
    host ? 'Salle de musique' : (s.paired?.[0] ?? s.suggestedName ?? 'PC 01'),
  )
  const [mode, setMode] = useState<'manual' | 'auto' | 'setup'>(
    host && s.paired?.length ? 'auto' : 'manual',
  )
  const [ip, setIp] = useState(host ? (s.ips[0] ?? '') : '')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const waiting = s.phase === 'joining' || s.phase === 'waiting'
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || waiting) return
    setBusy(true)
    try {
      const res = await act(
        host
          ? { type: 'host', mode, ip, room: name.trim() }
          : {
              type: 'join',
              remember: mode === 'setup',
              ip: ip.trim(),
              name: name.trim(),
              code: code.trim(),
            },
      )
      if (!res.ok) notice(res.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="form-card glass">
      <button
        disabled={busy}
        className="back ghost"
        onClick={() => {
          if (waiting) void act({ type: 'leave' })
          back()
        }}
      >
        <ArrowLeft /> Retour
      </button>
      <div className={'role-icon ' + (host ? '' : 'violet')}>{host ? <Presentation /> : <Monitor />}</div>
      <h1>{host ? 'Créer une séance' : 'Rejoindre une séance'}</h1>
      <p>
        {host
          ? 'Choisissez le réseau privé commun aux deux postes.'
          : 'Utilisez les informations affichées sur le poste professeur.'}
      </p>
      <form onSubmit={submit} autoComplete="off">
        <fieldset disabled={busy || waiting}>
          <label>
            {host ? 'Nom de la salle' : 'Nom du poste'}
            <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {host ? (
            <label>
              <div className="row spread">
                Adresse locale
                <button
                  type="button"
                  className="icon small ghost"
                  aria-label="Actualiser le réseau"
                  onClick={() => {
                    void act({ type: 'refresh' })
                    setIp('')
                  }}
                >
                  <RefreshCw />
                </button>
              </div>
              <select required value={ip} onChange={(e) => setIp(e.target.value)}>
                <option value="">
                  {s.ips.length ? 'Choisir une adresse' : 'Aucune adresse IPv4 privée'}
                </option>
                {s.ips.map((addr) => (
                  <option key={addr} value={addr}>
                    {addr}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                Adresse du professeur
                <input
                  required
                  placeholder="192.168.1.25"
                  maxLength={15}
                  autoCapitalize="none"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                />
              </label>
              <label>
                Code de séance
                <input
                  required
                  className="mono"
                  maxLength={32}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </label>
            </>
          )}
          {s.available && (
            <label>
              {host ? 'Accès des postes' : 'Prochaines séances'}
              <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                <option value="manual">Code uniquement</option>
                <option value="setup">
                  {host ? 'Préparer la salle' : 'Associer ce poste à ce professeur'}
                </option>
                {host && !!s.paired?.length && (
                  <option value="auto">Postes associés ({s.paired.length})</option>
                )}
              </select>
            </label>
          )}
        </fieldset>
        <div className="info">
          <LockKeyhole />
          <span>
            {mode === 'setup'
              ? 'Choisissez la préparation des deux côtés. Un même nom remplace l’ancienne association. Aucun partage automatique.'
              : mode === 'auto'
                ? 'Tous les postes associés pourront rejoindre ce cours. Le code reste disponible.'
                : host
                  ? 'Les postes doivent présenter un code unique. Vous validez chaque entrée.'
                  : 'Votre nom de poste et votre adresse seront visibles. Le partage de l’écran et de Live reste désactivé.'}
          </span>
        </div>
        {waiting ? (
          <div className="waiting">
            <Loader className="spin" />
            {s.phase === 'waiting' ? 'En attente du professeur…' : 'Connexion sécurisée…'}
          </div>
        ) : (
          <button
            className="btn primary full"
            disabled={busy || !name.trim() || !ip.trim() || (!host && !code.trim())}
          >
            {host ? 'Ouvrir la salle' : 'Demander l’accès'}
            <ArrowRight />
          </button>
        )}
      </form>
    </div>
  )
}
export function Welcome({ launch }: { launch: () => void }) {
  const { modal, s, act } = useStudio()
  const [form, showForm] = useState(false)
  const home = useRef<HTMLElement>(null)
  const { quiet, replay } = useEntrance(home, form)
  const [paused, pause] = useState(false)
  const motionLabel = paused ? 'Animer l’onde' : 'Mettre l’onde en pause'
  const student = native?.role === 'student'
  return (
    <main ref={home} className={delivery ? 'welcome delivery' : 'welcome'}>
      <header className="row spread">
        <Brand />
        <div className="row">
          <button className="btn ghost" onClick={() => modal('audio')}>
            <Headphones />
            Guide Link Audio
          </button>
          {student && (
            <button
              className="icon"
              aria-label="Réglages"
              title="Réglages"
              onClick={() => modal('settings')}
            >
              <Settings />
            </button>
          )}
        </div>
      </header>
      {form ? (
        <div className="form-area">
          <Form host={!student} back={() => showForm(false)} />
        </div>
      ) : (
        <div className="start">
          <div className="splash">
            <Wave paused={quiet || paused} />
            {quiet ? (
              <AppIcon />
            ) : (
              <button
                type="button"
                className="replay"
                onClick={replay}
                title="Rejouer l’animation"
                aria-label="Rejouer l’animation"
              >
                <AppIcon />
              </button>
            )}
          </div>
          {delivery ? (
            <Downloads />
          ) : (
            <div className="identity">
              <h1>Studio Link</h1>
              <div className={'edition' + (student ? ' violet' : '')}>
                {student ? <Monitor /> : <Presentation />}
                {student ? 'Élève' : native ? 'Professeur' : 'Aperçu professeur'}
              </div>
              <p>
                {student
                  ? 'Partagez votre travail dans Ableton Live et demandez de l’aide.'
                  : 'Accompagnez vos élèves en direct dans Ableton Live.'}
              </p>
            </div>
          )}
          {!!s.paired?.length && (
            <p className="hint">
              {student
                ? s.paired[0] + ' · Détection du professeur activée'
                : s.paired.length + ' poste(s) associé(s)'}{' '}
              <button
                className="btn ghost"
                style={{ display: 'inline-flex' }}
                onClick={() => act({ type: 'unpair' })}
              >
                Oublier
              </button>
            </p>
          )}
          <div className="launch-actions">
            {native && (
              <button
                className="btn primary launch"
                disabled={!s.native}
                onClick={() => {
                  showForm(true)
                  void act({ type: 'refresh' })
                }}
              >
                {student ? 'Rejoindre une séance' : 'Créer une séance'}
                <ArrowRight />
              </button>
            )}
            {!student && (
              <button
                className={'btn ' + (native || delivery ? 'demo-link' : 'primary launch')}
                onClick={launch}
              >
                <PanelsTopLeft />
                Explorer la démo
                {!native && <ArrowRight />}
              </button>
            )}
          </div>
          {!native && !delivery && (
            <p className="hint">Les séances réelles nécessitent l’application de bureau.</p>
          )}
        </div>
      )}
      <footer className="row spread">
        <span className="row">
          <ShieldCheck />
          Partage sur autorisation
        </span>
        <span className="row">
          {!form && !quiet && (
            <button
              className="icon small ghost motion-control"
              title={motionLabel}
              aria-label={motionLabel}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          )}
          <Wifi />
          Réseau local <i /> <span className="mono">v{version}</span>
        </span>
      </footer>
    </main>
  )
}
