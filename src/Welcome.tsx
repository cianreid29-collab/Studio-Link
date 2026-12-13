import React, { useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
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
import { AppIcon, Brand, useStudio } from './common'

import { Downloads, delivery } from './Delivery'

function Wave() {
  return (
    <svg className="wave" aria-hidden viewBox="0 0 1200 250" preserveAspectRatio="none">
      <defs>
        <linearGradient id="waveGradient">
          <stop stopColor="#00d6b0" stopOpacity="0" />
          <stop offset=".23" stopColor="#19efd5" />
          <stop offset=".5" stopColor="#8cffe5" />
          <stop offset=".75" stopColor="#a693ff" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={`M-20 ${120 - i} C 130 ${120 + 5 * i} 205 ${-55 + 2 * i} 358 ${132 - i * 0.2} S 520 ${110 - i * 2.4} 608 124 S 740 ${185 + 1.4 * i} 862 ${112 - i * 0.6} S 1040 ${84 + i * 5} 1230 116`}
          fill="none"
          stroke="url(#waveGradient)"
          opacity={0.15 + i * 0.007}
          strokeWidth={0.85}
        />
      ))}
    </svg>
  )
}
function Form({ host, back }: { host: boolean; back: () => void }) {
  const { s, act, notice } = useStudio()
  const [name, setName] = useState(host ? 'Salle de musique' : 'PC 01')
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
          ? { type: 'host', ip, room: name.trim() }
          : { type: 'join', ip: ip.trim(), name: name.trim(), code: code.trim() },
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
        </fieldset>
        <div className="info">
          <LockKeyhole />
          <span>
            {host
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
  const [mode, set] = useState<'host' | 'join' | null>(null)
  return (
    <main className={delivery ? 'welcome delivery' : 'welcome'}>
      <header className="row spread">
        <Brand />
        <div className="row">
          <button className="btn ghost" onClick={() => modal('audio')}>
            <Headphones />
            Guide Link Audio
          </button>
          {!delivery && (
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
      {mode ? (
        <div className="form-area">
          <Form host={mode === 'host'} back={() => set(null)} />
        </div>
      ) : (
        <div className="start">
          <div className="splash">
            <Wave />
            <AppIcon />
          </div>
          {delivery ? (
            <Downloads />
          ) : (
            <>
              <h1>Bienvenue dans Studio Link</h1>
              <p>Choisissez votre rôle pour cette séance.</p>
              <div className="roles">
                <button
                  aria-label="Professeur"
                  className="role glass"
                  disabled={!s.native}
                  onClick={() => {
                    set('host')
                    void act({ type: 'refresh' })
                  }}
                >
                  <span className="role-icon">
                    <Presentation />
                  </span>
                  <span className="arr">
                    <ArrowRight />
                  </span>
                  <strong>Professeur</strong>
                  <span>
                    Créer une séance et accompagner <br />
                    les élèves dans Ableton Live.
                  </span>
                </button>
                <button
                  aria-label="Élève"
                  className="role violet glass"
                  disabled={!s.native}
                  onClick={() => set('join')}
                >
                  <span className="role-icon violet">
                    <Monitor />
                  </span>
                  <span className="arr">
                    <ArrowRight />
                  </span>
                  <strong>Élève</strong>
                  <span>
                    Rejoindre une séance et partager <br />
                    mon travail avec le professeur.
                  </span>
                </button>
              </div>
            </>
          )}
          <button className="btn demo-link" onClick={launch}>
            <PanelsTopLeft />
            Explorer la démo
            <ArrowRight />
          </button>
          {!s.native && !delivery && (
            <p className="hint">Aperçu web · Les séances réelles nécessitent l’application de bureau.</p>
          )}
        </div>
      )}
      <footer className="row spread">
        <span className="row">
          <ShieldCheck />
          Partage sur autorisation
        </span>
        <span className="row">
          <Wifi />
          Réseau local <i /> <span className="mono">v0.1.0</span>
        </span>
      </footer>
    </main>
  )
}
