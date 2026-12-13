import React, { useState } from 'react'
import { Download, BookOpen, Laptop, Monitor, FileText, FolderGit2, ShieldCheck } from 'lucide-react'
import { Dialog } from './common'

export const delivery = !window.studio && !!document.querySelector('meta[name="studio-distribution"]')
export function Downloads() {
  const [show, set] = useState(false)
  return (
    <>
      <h1>
        Studio Link <span className="version">0.1.0</span>
      </h1>
      <p>Installez la version de test sur les deux postes.</p>
      <div className="roles">
        <a className="role glass" href="./Studio-Link-0.1.0-sources.zip" download>
          <span className="role-icon">
            <Laptop />
          </span>
          <span className="arr">
            <Download />
          </span>
          <strong>Mac · Professeur</strong>
          <span>
            Sources et guides · ZIP
            <br />
            Apple Silicon · Node.js 24 requis
          </span>
        </a>
        <a className="role violet glass" href="./Studio-Link-0.1.0-win32-x64.zip" download>
          <span className="role-icon violet">
            <Monitor />
          </span>
          <span className="arr">
            <Download />
          </span>
          <strong>Windows · Élève</strong>
          <span>
            Application x64 · ZIP
            <br />
            Version de test non signée
          </span>
        </a>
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
                <h3>Mac Apple Silicon</h3>
                <p>
                  Installez Node.js 24 LTS. Décompressez les sources, ouvrez Terminal dans le dossier
                  contenant package.json et exécutez ces deux commandes.
                </p>
                <pre>npm ci --ignore-scripts{'\n'}npm start</pre>
                <p>
                  Dans Studio Link, choisissez Professeur puis l’adresse du réseau privé et ouvrez la salle.
                </p>
              </div>
            </section>
            <section>
              <Monitor />
              <div>
                <h3>PC Windows x64</h3>
                <p>
                  Extrayez le ZIP complet et lancez Studio Link.exe. Si le système refuse le paquet non
                  signé, utilisez les sources avec Node.js 24 et les commandes{' '}
                  <code>npm.cmd ci --ignore-scripts</code> puis <code>npm.cmd start</code>.
                </p>
              </div>
            </section>
            <section>
              <ShieldCheck />
              <div>
                <h3>Pont Live et appairage</h3>
                <p>
                  Sur le PC, fermez Live puis utilisez Réglages → Installer le pont. Sélectionnez le dossier
                  Remote Scripts de la bibliothèque utilisateur. Relancez Live et choisissez StudioLink
                  comme surface de contrôle. Passez en mode Élève, saisissez l’adresse et le code du Mac
                  puis validez sur le Mac.
                </p>
              </div>
            </section>
            <section>
              <BookOpen />
              <div>
                <h3>Essai privé</h3>
                <p>
                  Les instructions complètes sont dans README.md. Activez les partages séparément et coupez
                  Link Audio dans Live. Vérifiez le bilan avant l’essai sur matériel.
                </p>
              </div>
            </section>
          </div>
          <a className="btn" href="./Studio-Link-0.1.0.bundle" download>
            <FolderGit2 />
            Historique Git local
          </a>
        </Dialog>
      )}
    </>
  )
}
