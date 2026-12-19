# Studio Link 0.1.4

**Mise à jour** · Sur le PC, désactiver le lancement automatique de l’ancienne version avant de la quitter. Installer la nouvelle version, puis réactiver le lancement automatique. Conserver le même compte pour retrouver les associations.

Choisir son application dans le tableau. **Code → Download ZIP** sert à récupérer les sources. Si vous avez déjà décompressé ce dossier, ouvrez **TELECHARGER.html** pour obtenir l’application.

| Poste | Téléchargement direct | Accueil |
| --- | --- | --- |
| Mac Apple Silicon du professeur | [Studio-Link-0.1.4-professeur-mac.zip](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Mac/Studio-Link-0.1.4-professeur-mac.zip) | Créer une séance ou explorer la démo |
| PC Windows x64 de l’élève | [Studio-Link-0.1.4-student-win32-x64.zip](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Eleve-Windows/Studio-Link-0.1.4-student-win32-x64.zip) | Rejoindre une séance et configurer le pont Live |
| PC Windows x64 du professeur | [Studio-Link-0.1.4-teacher-win32-x64.zip](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Windows/Studio-Link-0.1.4-teacher-win32-x64.zip) | Créer une séance ou explorer la démo |

**[Préparer la salle et le démarrage automatique](docs/SALLE.md)** · **[Installer sur iPad et téléphone](docs/MOBILE.md)**

Studio Link relie le professeur et les élèves d’une salle de MAO sur un réseau privé. L’élève peut demander de l’aide sans partager son écran. Il autorise séparément l’affichage de l’écran, la consultation de son Set Ableton Live et le réglage temporaire des volumes.

**Deux applications distinctes.** Le rôle est fixé dès le lancement. Pour un premier essai, installer **Studio Link Professeur** sur le Mac et **Studio Link Élève** sur le PC. L’ouverture du paquet a été testée sur Mac Apple Silicon. Le test entre deux postes avec Windows et Ableton Live reste à effectuer. Consulter le [bilan de la version](docs/BILAN-0.1.4.md) et la [fiche d’essai](docs/ESSAI-DEUX-POSTES.md).

**Prise en main** · Ouvrir la fiche du PC en séance réelle, quitter le plein écran si nécessaire et cliquer sur **Demander le contrôle** sous l’image. [Accord de l’élève et installation distincte de RustDesk](docs/SALLE.md#assistance-au-clavier-et-à-la-souris).

**Mise à jour depuis la 0.1.0** · Avant de quitter l’ancienne application, y désactiver le démarrage automatique s’il était actif. Les nouvelles éditions n’importent pas l’ancien profil. Si le pont était déjà installé, [le rattacher à l’édition Élève](docs/BRIDGE.md#passer-de-la-010-à-la-011).

## Accueil animé

À l’ouverture de chaque application, le logo apparaît au centre et remonte avec l’onde. Un clic sur la grande icône rejoue l’entrée. La touche Échap permet de la passer. La commande de pause en bas de l’accueil fige l’onde. La préférence système de réduction des animations désactive ces mouvements. L’onde est dessinée localement sans utiliser de microphone ni écouter Live.

Si vous avez ouvert `index.html` dans un navigateur, fermez cet onglet et suivez le lancement de votre édition ci-dessous.

## Préparer l’essai

- Utiliser un Mac Apple Silicon sous macOS 13 minimum et un PC Windows x64 à jour. Pour l’écoute, prévoir **Live Suite et Live Lite en version 12.4 ou ultérieure** et un pilote **ASIO** sur le PC. Vérifier les exigences propres à chaque version de Live.
- Relier les deux machines à un réseau privé réservé aux participants, sans isolation des clients. Préférer Ethernet. Autoriser les connexions locales demandées sur ce réseau privé. Garder le pare-feu actif et ne rediriger aucun port sur le routeur.
- Obtenir l’accord des deux personnes. Utiliser une copie d’un Set simple sans entrée micro, avec un casque à faible volume. Masquer les notifications et les données personnelles avant de partager un écran entier.
- Vérifier les empreintes des archives avec les valeurs fournies par un canal de confiance. Extraire les fichiers dans des dossiers locaux, privés et non synchronisés, en compte standard.

## 1. Lancer l’édition Professeur sur le Mac

[Télécharger le ZIP de l’application Mac](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Mac/Studio-Link-0.1.4-professeur-mac.zip). Dans **Téléchargements**, ouvrir le ZIP puis glisser **Studio Link Professeur.app** dans **Applications**. Lancer l’application depuis le Finder. Node.js n’est pas nécessaire pour cette installation.

La signature est ad hoc et l’application n’est pas notariée par Apple. macOS peut bloquer le premier lancement. Consulter le [guide Mac](Applications/Professeur-Mac/) et vérifier les [empreintes](Applications/SHA256SUMS.txt).

### Option pour le développement depuis les sources

Installer [Node.js 24 LTS](https://nodejs.org/) pour macOS ARM64. Dans Terminal, ouvrir le dossier des sources décompressées contenant `package.json`, puis exécuter les commandes suivantes.

```sh
node -p "process.version + ' ' + process.arch"
npm ci --ignore-scripts
npm run start:teacher
```

La première commande doit afficher `v24.… arm64`. L’installation et le premier démarrage téléchargent les dépendances et Electron. Laisser le terminal ouvert. Pour relancer, utiliser `npm run start:teacher` ou son alias `npm start`. Aucun pont à installer sur le poste professeur.

Pour construire une application autonome signée localement, exécuter `npm run pack:teacher:mac` sur le Mac après l’installation des dépendances. Suivre le [guide de construction](docs/PACKAGING.md) pour la vérification.

## 2. Lancer l’édition Élève sur le PC

Extraire **tout** le ZIP Windows de l’édition Élève dans un emplacement stable. Ouvrir `Studio Link Élève-win32-x64\Studio Link Élève.exe`. Garder les DLL et le dossier `resources` à côté du programme. Le paquet se lance sans Node.js ni Python système.

Pour héberger la salle sur un autre PC Windows, extraire le ZIP Professeur et ouvrir `Studio Link Professeur-win32-x64\Studio Link Professeur.exe`.

**Lancement depuis les sources sous Windows** · Les applications Windows ne sont pas signées. Respecter les décisions du système. Si le développement local est autorisé, installer Node.js 24 LTS x64 et extraire l’archive des sources. Dans PowerShell, depuis le dossier contenant `package.json`, lancer l’édition Élève.

```powershell
node -p "process.version + ' ' + process.arch"
npm.cmd ci --ignore-scripts
npm.cmd run start:student
```

Sur un PC professeur, remplacer la dernière commande par `npm.cmd run start:teacher`. Pour construire les paquets Windows, utiliser `npm.cmd run pack:student:win` ou `npm.cmd run pack:teacher:win` selon le rôle.

## 3. Installer le pont dans Live Lite sur le PC élève

**Méthode rapide** · Quitter Live puis choisir **Réglages → Installation rapide** dans Studio Link Élève. En cas de succès, passer à l’étape 4. Sinon utiliser la méthode manuelle ci-dessous.

1. Repérer l’emplacement de la **Bibliothèque utilisateur** dans les réglages de Live. Sauvegarder le travail et quitter Live.
2. Dans cette bibliothèque, créer le dossier `Remote Scripts` s’il manque. L’emplacement par défaut est généralement `%USERPROFILE%\Documents\Ableton\User Library\Remote Scripts`. Vérifier que le dossier n’est pas synchronisé avec OneDrive. Une clé privée sera créée sur le PC.
3. Dans Studio Link Élève, ouvrir **Réglages** puis **Installer le pont**. Sélectionner le dossier **Remote Scripts** lui-même. Ne jamais transmettre de clé au professeur.
4. Redémarrer Live Lite. Dans **Réglages → Tempo & MIDI** (ou **Link, Tempo & MIDI**), choisir **StudioLink** comme **Surface de contrôle** sur une ligne libre, avec entrée et sortie **Aucune**. Utiliser une seule ligne.
5. Ouvrir la copie du Set de test. Prévoir une piste audio non gelée sans automation de volume. Arrêter tout enregistrement. En cas de difficulté, consulter [le guide du pont](docs/BRIDGE.md).

## 4. Connecter les postes

1. Sur le Mac, cliquer sur **Créer une séance**. Choisir l’adresse IPv4 privée de la carte reliée au PC, nommer la salle et cliquer sur **Ouvrir la salle**.
2. Sur le PC, cliquer sur **Rejoindre une séance**. Saisir un nom de poste non nominatif, par exemple `PC 01`, l’adresse IPv4 affichée sur le Mac et le code à 16 caractères. Cliquer sur **Demander l’accès**.
3. Sur le Mac, comparer le nom et l’adresse du PC à la demande affichée. Utiliser **Admettre** uniquement si les deux correspondent. Le code est remplacé dès son utilisation, même en cas de refus. Un autre code est disponible via **Inviter un poste**.
4. Le PC doit afficher **Aucun partage actif**. Sur le Mac, l’écran et les pistes doivent être absents. Aucune caméra, aucun microphone ni accès distant au clavier ou à la souris ne sont requis.

Le code est valable au maximum cinq minutes. Le professeur dispose d’une minute pour valider la demande. La salle se ferme après 90 minutes. Si l’appairage échoue, consulter [le diagnostic réseau](docs/RESEAU.md). La démo de l’édition Professeur illustre 16 postes fictifs, sans connexion à une séance.

## 5. Effectuer l’essai

| Action | Résultat à vérifier |
| --- | --- |
| PC → **Demander de l’aide** | Le Mac signale le poste. Ouvrir sa tuile et accuser réception. Le PC affiche la confirmation. |
| PC → **Choisir un écran** → **Partager cet écran** | Le bandeau d’arrêt reste visible sur le PC. Vérifier le bon écran sur le Mac en déplaçant une fenêtre anodine. Essayer le double-clic, le zoom et Échap. |
| PC → **Partager Live** → confirmer | Le bon Set et ses pistes apparaissent. Le professeur peut lire les positions des faders, sans pouvoir les régler. |
| PC → **Autoriser 5 min** → confirmer | Sur le Mac, baisser légèrement un fader déverrouillé et relâcher. Vérifier la modification dans Live sur le PC. Le pourcentage indique la position du fader. |
| PC → **Retirer l’accès** | Les volumes deviennent inaccessibles en écriture et la consultation revient. Toute modification déjà appliquée subsiste dans le Set. |
| PC → **Arrêter** dans le bandeau | Le Mac perd l’écran, le Set et les contrôles. La demande d’aide reste disponible. |
| Interrompre la connexion puis la rétablir | Après détection de coupure, la séance du poste doit être fermée. Aucun partage ne doit reprendre spontanément. |

**En cas de doute**, couper les partages sur le PC, quitter Studio Link, désactiver Link Audio dans Live et fermer la copie du Set sans enregistrer.

## 6. Écouter via Link Audio

**Les autres participants Link Audio peuvent écouter ou enregistrer les pistes disponibles des deux postes.** Ne pas activer ce mode sur un réseau partagé avec des tiers. Le tempo est également synchronisé.

Sur les deux postes, activer **Link**, puis **Link Audio** dans Live. Vérifier la liste des participants. Sur le Mac, créer une piste audio avec **⌘T**. Dans **Audio From**, choisir le PC puis **Main**. Régler **Monitor** sur **In**, piste désarmée. Lancer une boucle sur le PC. Vérifier le vumètre du Mac avant de monter le casque.

**Quitter Studio Link ne coupe pas Link Audio.** Pour arrêter, désactiver Link Audio puis Link sur les deux postes et mettre Monitor sur Off. Suivre le [guide audio complet](docs/LINK-AUDIO.md).

## 7. Fermer et vérifier

Sur le Mac, terminer la séance. Vérifier la disparition des partages et de l’indicateur côté PC. Tester le démarrage automatique uniquement après ces vérifications, par choix explicite dans les réglages de l’édition Élève extraite du ZIP Windows. Pour quitter complètement le programme, utiliser le menu de l’icône ou fermer sa fenêtre principale.

Les [choix d’architecture et licences](docs/ARCHITECTURE.md) accompagnent les sources. L’adoption d’une licence pour Studio Link et tout usage en établissement restent à valider.
