import React, { useState } from 'react'
import {
  Download,
  BookOpen,
  Laptop,
  Monitor,
  FileText,
  FolderGit2,
  ShieldCheck,
  Presentation,
} from 'lucide-react'
import { version } from '../package.json'
import { Dialog } from './common'

export const delivery = !window.studio && !!document.querySelector('meta[name="studio-distribution"]')
const prefix = './Studio-Link-' + version
const apps = [
  {
    title: 'Mac · Professeur',
    file: 'professeur-mac',
    Icon: Laptop,
    label: 'Application .app',
    info: 'Apple Silicon · macOS 13 et +',
  },
  {
    title: 'Windows · Professeur',
    file: 'teacher-win32-x64',
    Icon: Presentation,
    label: 'Application x64',
    info: 'Version de test non signée',
  },
  {
    title: 'Windows · Élève',
    file: 'student-win32-x64',
    Icon: Monitor,
    label: 'Application x64',
    info: 'Version de test non signée',
  },
]
export function Downloads() {
  const [show, set] = useState(false)
  return (
    <>
      <h1>
        Studio Link <span className="version">{version}</span>
      </h1>
      <p>Téléchargez l’application de chaque poste.</p>
      <div className="roles">
        {apps.map(({ title, file, Icon, label, info }) => {
          const accent = file.startsWith('student') ? ' violet' : ''
          return (
            <a key={file} className={'role glass' + accent} href={prefix + '-' + file + '.zip'} download>
              <span className={'role-icon' + accent}>
                <Icon />
              </span>
              <span className="arr">
                <Download />
              </span>
              <strong>{title}</strong>
              <span>
                {label} · ZIP
                <br />
                {info}
              </span>
            </a>
          )
        })}
      </div>
      <div className="row delivery-links">
        <button className="btn ghost" onClick={() => set(true)}>
          <BookOpen />
          Installation
        </button>
        <a className="btn ghost" href="./BILAN.txt" target="_blank" rel="noopener">
          <FileText />
          Bilan et tests
        </a>
        <a className="btn ghost" href="./SHA256SUMS.txt" target="_blank" rel="noopener">
          <ShieldCheck />
          Empreintes
        </a>
      </div>
      {show && (
        <Dialog close={() => set(false)} title="Préparer le premier essai">
          <div className="steps">
            <section>
              <Laptop />
              <div>
                <h3>Professeur sur Mac Apple Silicon</h3>
                <p>
                  Ouvrez le ZIP Mac puis glissez <strong>Studio Link Professeur.app</strong> dans le dossier{' '}
                  <strong>Applications</strong> du Finder. Lancez-la depuis ce dossier. Node.js n’est pas
                  requis.
                </p>
                <p>
                  Cette version d’essai possède une signature locale et n’est pas notariée par Apple. Si
                  macOS la bloque, vérifiez l’empreinte du ZIP et respectez les règles de sécurité du poste.
                </p>
              </div>
            </section>
            <section>
              <Monitor />
              <div>
                <h3>Professeur ou élève sur Windows x64</h3>
                <p>
                  Extrayez le ZIP complet du rôle choisi. Lancez <strong>Studio Link Professeur.exe</strong>{' '}
                  ou <strong>Studio Link Élève.exe</strong>. Si Windows bloque le programme non signé,
                  consultez le guide de lancement depuis les sources dans README.md.
                </p>
              </div>
            </section>
            <section>
              <ShieldCheck />
              <div>
                <h3>Connexion des deux postes</h3>
                <p>
                  Sur le PC élève, fermez Live puis utilisez Réglages → Installer le pont. Sélectionnez le
                  dossier Remote Scripts de la bibliothèque utilisateur. Relancez Live et choisissez
                  StudioLink comme surface de contrôle.
                </p>
                <p>
                  Dans l’application Professeur, créez une séance sur le réseau privé. Dans l’application
                  Élève, rejoignez-la avec l’adresse et le code affichés. Validez la demande côté
                  professeur.
                </p>
              </div>
            </section>
            <section>
              <BookOpen />
              <div>
                <h3>Essai privé</h3>
                <p>
                  Les autorisations d’écran, de Live et de volume sont distinctes. L’écoute via Link Audio
                  se règle et se coupe dans Live. Consultez le bilan avant l’essai sur matériel.
                </p>
              </div>
            </section>
          </div>
          <a className="btn" href={prefix + '-sources.zip'} download>
            <Download /> Sources et guides
          </a>
          <a className="btn" href={prefix + '.bundle'} download>
            <FolderGit2 />
            Historique Git local
          </a>
        </Dialog>
      )}
    </>
  )
}
