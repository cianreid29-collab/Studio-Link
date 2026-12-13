# Télécharger Studio Link 0.1.3

**Prise en main** · Ouvrir la fiche du PC en séance réelle, quitter le plein écran si nécessaire et cliquer sur **Demander le contrôle** sous l’image. [Accord de l’élève et installation distincte de RustDesk](../docs/SALLE.md#assistance-au-clavier-et-à-la-souris).

**[Préparer la salle et le démarrage automatique](../docs/SALLE.md)** · **[Installer sur iPad et téléphone](../docs/MOBILE.md)**

Choisissez le poste. Pour le premier essai entre un Mac et un PC, prenez le premier et le troisième téléchargement.

| Poste | Téléchargement | Démarrage |
| --- | --- | --- |
| Mac Apple Silicon · Professeur | [Application .app · 117 Mio](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Mac/Studio-Link-0.1.3-professeur-mac.zip) | Décompresser puis glisser **Studio Link Professeur.app** dans **Applications**. [Guide Mac](Professeur-Mac/) |
| Windows x64 · Professeur | [Application · 153 Mio](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Windows/Studio-Link-0.1.3-teacher-win32-x64.zip) | Extraire tout, puis ouvrir **Studio Link Professeur.exe** |
| Windows x64 · Élève | [Application · 153 Mio](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Eleve-Windows/Studio-Link-0.1.3-student-win32-x64.zip) | Extraire tout, puis ouvrir **Studio Link Élève.exe** |

Les exécutables Windows sont des versions d’essai non signées. L’application Mac a une signature ad hoc et n’est pas notariée par Apple. macOS peut en bloquer le premier lancement. Le [bilan des tests](../docs/BILAN-0.1.3.md) précise les limites de validation sur les machines réelles.

## Première séance

Ouvrir **Créer une séance** sur le poste professeur. Sur le PC élève, choisir **Rejoindre une séance** et saisir l’adresse et le code affichés par le professeur. Valider l’entrée sur le poste professeur. Les partages sont désactivés à l’arrivée.

[Installation et essai à deux postes](../README.md) · [Pont Ableton Live](../docs/BRIDGE.md) · [Link Audio](../docs/LINK-AUDIO.md) · [Empreintes SHA-256](SHA256SUMS.txt)

## Si le fichier est minuscule

Les grandes archives utilisent Git LFS. Utiliser les liens du tableau ou ouvrir le ZIP sur GitHub puis choisir **Download raw file**. Le ZIP global du dépôt peut contenir des pointeurs de quelques octets. Avec Git LFS installé, la commande `git lfs pull` récupère les archives dans une copie locale de la branche `dev`.
