import React from 'react'
import {
  Monitor,
  AudioLines,
  Settings,
  Hand,
  Check,
  LockKeyhole,
  Headphones,
  LogOut,
  SlidersHorizontal,
  ShieldCheck,
  Square,
  Clock3,
} from 'lucide-react'
import { Brand, Dot, Timer, useStudio } from './common'
import type { DisplayOption } from '../shared/model'

export function Student({ choose }: { choose: (items: DisplayOption[]) => void }) {
  const { s, modal, act } = useStudio()
  const active = s.screen || s.live
  return (
    <main className="student">
      <header className="row spread">
        <Brand />
        <div className="row">
          <button className="btn ghost" onClick={() => modal('audio')}>
            <Headphones />
            Guide Link Audio
          </button>
          <button className="icon" aria-label="Réglages" onClick={() => modal('settings')}>
            <Settings />
          </button>
          <button className="btn" onClick={() => modal('leave')}>
            <LogOut />
            Quitter
          </button>
        </div>
      </header>
      <div className="student-body">
        <div className="row spread student-head">
          <div>
            <h1>{s.name}</h1>
            <p className="row">
              <Dot />
              Connecté au professeur <code>{s.ip}</code>
              {!!s.mobileCount && <span> + {s.mobileCount} appareil(s) mobile(s)</span>}
            </p>
          </div>
          <div className="row">
            <Clock3 />
            Fin dans <Timer end={s.expires} />
          </div>
        </div>
        <section className={'row spread summary glass ' + (active ? 'on' : '')}>
          <div className="row">
            {active ? <ShieldCheck /> : <LockKeyhole />}
            <div>
              <h2>{active ? 'Partage en cours' : 'Aucun partage actif'}</h2>
              <p>
                {active
                  ? 'Vous pouvez retirer chaque autorisation à tout moment.'
                  : 'Vous choisissez ce que le professeur peut voir et modifier.'}
              </p>
            </div>
          </div>
          {active && (
            <button className="btn danger" onClick={() => act({ type: 'stop' })}>
              <Square />
              Arrêter les partages
            </button>
          )}
        </section>
        <div className="controls glass">
          <section>
            <div className="role-icon">
              <Monitor />
            </div>
            <div>
              <h3>
                Mon écran{' '}
                {s.screen && (
                  <span className="tag">
                    <Dot color="blue" />
                    Visible
                  </span>
                )}
              </h3>
              <p>
                {s.screen
                  ? 'Tout l’écran choisi est visible, notifications comprises.'
                  : 'Partagez un écran entier, sans son ni contrôle à distance.'}
              </p>
            </div>
            {s.screen ? (
              <button className="btn" onClick={() => act({ type: 'screenOff' })}>
                Masquer l’écran
              </button>
            ) : (
              <button
                className="btn"
                onClick={async () => {
                  const r = await act({ type: 'screens' })
                  if (r.ok && r.displays) choose(r.displays)
                }}
              >
                Choisir un écran
              </button>
            )}
          </section>
          <section>
            <div className="role-icon">
              <AudioLines />
            </div>
            <div>
              <h3>Ma session Live</h3>
              <p>
                {!s.installed
                  ? 'Installez le pont local pour afficher vos pistes.'
                  : s.live
                    ? s.data
                      ? s.data.name + ' · ' + s.data.tracks.length + ' pistes · ' + s.data.tempo + ' BPM'
                      : 'En attente de Live. Vérifiez la surface de contrôle StudioLink.'
                    : 'Transmettez le nom du Set, le tempo et les pistes en lecture seule.'}
              </p>
            </div>
            {!s.installed ? (
              <button className="btn" onClick={() => modal('settings')}>
                Configurer le pont
              </button>
            ) : (
              <button className="btn" onClick={() => act({ type: 'live', enabled: !s.live })}>
                {s.live ? 'Masquer Live' : 'Partager Live'}
              </button>
            )}
          </section>
          <section>
            <div className="role-icon violet">
              <SlidersHorizontal />
            </div>
            <div>
              <h3>
                Réglage des volumes{' '}
                {s.writeUntil > 0 && (
                  <span className="tag purple">
                    <Timer end={s.writeUntil} />
                  </span>
                )}
              </h3>
              <p>
                {s.writeUntil
                  ? 'Le professeur peut déplacer les faders de votre Set.'
                  : s.data
                    ? 'Accès temporaire aux faders. Commencez à faible volume.'
                    : 'Disponible après connexion et partage de Live.'}
              </p>
            </div>
            <button
              className="btn"
              disabled={!s.data}
              onClick={() => act({ type: 'write', enabled: !s.writeUntil })}
            >
              {s.writeUntil ? 'Retirer l’accès' : 'Autoriser 5 min'}
            </button>
          </section>
        </div>
        <section className="help glass row spread">
          <div className="row">
            {s.help === 'seen' ? <Check /> : <Hand />}
            <div>
              <h3>
                {s.help === 'asked'
                  ? 'Demande envoyée'
                  : s.help === 'seen'
                    ? 'Le professeur a vu votre demande'
                    : 'Besoin d’aide ?'}
              </h3>
              <p>
                {s.help === 'none'
                  ? 'Prévenez le professeur, même sans partager votre écran.'
                  : 'Vous pouvez retirer la demande quand vous le souhaitez.'}
              </p>
            </div>
          </div>
          <button
            className={'btn ' + (s.help === 'none' ? 'primary' : '')}
            onClick={() => act({ type: 'help', enabled: s.help === 'none' })}
          >
            {s.help === 'none' ? 'Demander de l’aide' : 'Retirer la demande'}
          </button>
        </section>
        <p className="foot-note">
          <Headphones />
          Link Audio est indépendant. Pour couper le son, désactivez-le dans Live.
        </p>
      </div>
    </main>
  )
}
