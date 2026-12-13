# Créer et vérifier les applications Studio Link 0.1.1

**Studio Link Professeur** ouvre la salle. **Studio Link Élève** permet de rejoindre la salle, de demander de l’aide et d’autoriser les partages. Chaque application possède son propre profil. Les trois paquets contiennent Electron et les ressources visuelles. Seule l’édition Élève comprend les scripts Python du pont Ableton Live.

| Poste | ZIP créé dans `release/` | Application dans le dossier décompressé |
| --- | --- | --- |
| Professeur sur Mac Apple Silicon | `Studio-Link-0.1.1-teacher-darwin-arm64.zip` | `Studio Link Professeur-darwin-arm64/Studio Link Professeur.app` |
| Professeur sur Windows x64 | `Studio-Link-0.1.1-teacher-win32-x64.zip` | `Studio Link Professeur-win32-x64\Studio Link Professeur.exe` |
| Élève sur Windows x64 | `Studio-Link-0.1.1-student-win32-x64.zip` | `Studio Link Élève-win32-x64\Studio Link Élève.exe` |

Ces versions d’essai privé n’ont ni certificat d’éditeur Windows, ni signature Apple Developer ID, ni notarisation. Respecter les décisions de sécurité de chaque système. Pour le Mac, [télécharger le ZIP vérifié sur macOS](../Applications/Professeur-Mac/) ou construire localement depuis les sources. Sous Windows, si l’exécution du ZIP extrait est bloquée, le [démarrage depuis les sources](../README.md) est possible si la politique du poste l’autorise.

## Installer le ZIP Mac fourni

Le [ZIP du dossier Professeur-Mac](../Applications/Professeur-Mac/) s’ouvre directement sur **Studio Link Professeur.app**. Glisser cette application dans **Applications**. Le [workflow macOS](../.github/workflows/mac-professeur.yml) prépare cette archive avec `ditto`, la décompresse, vérifie sa signature et teste le lancement de la copie extraite. La version d’essai n’est pas notariée. Le contrôle de signature ne garantit pas l’acceptation par Gatekeeper après téléchargement.

La commande de fabrication locale produit le dossier et le ZIP intermédiaire indiqués dans le tableau. Le ZIP destiné au Finder ne contient que le paquet .app, avec les licences à l’intérieur.

## Lancer directement l’application sur Windows

1. Choisir le ZIP correspondant au rôle du poste et vérifier son empreinte SHA-256 avec une valeur obtenue par un canal de confiance. La commande PowerShell suivante donne l’empreinte de l’édition Élève. Adapter le nom du fichier pour le professeur.

   ```powershell
   Get-FileHash ".\Studio-Link-0.1.1-student-win32-x64.zip" -Algorithm SHA256
   ```

2. Dans l’Explorateur, utiliser **Extraire tout** vers un dossier stable et privé du compte. Conserver les DLL et `resources` à côté du programme. Ouvrir le dossier du rôle choisi, puis double-cliquer sur **Studio Link Élève.exe** ou **Studio Link Professeur.exe**. Le nom de l’édition Élève comporte deux accents. Aucun paramètre de lancement, installation Node.js ou Python système n’est requis.
3. Sur le PC élève uniquement, suivre [l’installation du pont](BRIDGE.md). Live utilise son Python intégré. La clé du pont est créée sur ce poste lors de l’installation et reste hors des archives.

## Construire depuis les sources

Utiliser Node.js 24 LTS et npm dans une copie locale du projet, en compte standard, à la racine contenant `package.json`. Fermer toute application lancée depuis `release/` avant de reconstruire. Les commandes remplacent le dossier généré de la cible et son archive de même version. Conserver les données personnelles hors de ces dossiers.

`npm ci --ignore-scripts` installe les versions du verrou, y compris les dépendances de développement. Garder les dépendances facultatives propres au système. Le premier téléchargement utilise le registre npm et les [versions officielles d’Electron](https://github.com/electron/electron/releases/tag/v45.7.0). Le cache des binaires pour la fabrication reste dans `work/cache/electron/`.

### Professeur sur Mac Apple Silicon

Electron 45.7.0 déclare macOS 13 au minimum. Dans Terminal, sur le Mac de test, utiliser les commandes suivantes.

```sh
npm ci --ignore-scripts
npm run pack:teacher:mac
codesign --verify --deep --strict --verbose=2 "release/Studio Link Professeur-darwin-arm64/Studio Link Professeur.app"
(cd release && shasum -a 256 -c Studio-Link-0.1.1-teacher-darwin-arm64.zip.sha256)
```

Le script appelle les outils macOS `codesign` et `ditto`. Il signe les exécutables imbriqués, les frameworks, les assistants et l’application avec une signature ad hoc locale, sans certificat personnel, puis vérifie la signature. Dans le Finder, copier `Studio Link Professeur.app` dans un emplacement stable et l’ouvrir. Autoriser le réseau local pour la séance. La réception de l’écran du PC ne nécessite aucune capture de l’écran du Mac.

Une archive Mac construite sous Linux sert au contrôle des fichiers. Le framework ne reçoit alors pas l’empreinte ASAR intégrée par l’outil macOS et l’application n’a pas de signature locale complète. **Relancer `npm run pack:teacher:mac` sur le Mac** pour l’essai. L’avertissement de Packager concernant le format facultatif `.icon` se rapporte à Icon Composer. Le projet fournit une icône `.icns`.

### Professeur ou élève sur Windows x64

Utiliser PowerShell et `tar.exe` fourni par Windows. Installer les dépendances une fois, puis lancer la commande de l’édition souhaitée.

```powershell
npm.cmd ci --ignore-scripts
# Poste élève
npm.cmd run pack:student:win
# Poste professeur
npm.cmd run pack:teacher:win
```

## Vérifier l’agent et le retrait

1. Avant de quitter la version 0.1.0, désactiver son démarrage automatique s’il était actif. Les nouvelles éditions utilisent des profils distincts. Pour un pont existant, suivre [les indications de migration](BRIDGE.md#passer-de-la-010-à-la-011).
2. Sur le PC élève, vérifier l’icône dans la zone de notification et la garder visible. N’activer le lancement à l’ouverture de session que dans **Studio Link Élève**, avec l’accord de la personne concernée.
3. Après déconnexion et reconnexion du compte, vérifier la présence de l’icône, l’absence de fenêtre principale et l’absence de partage. Afficher l’application et rejoindre volontairement la séance.
4. Vérifier l’indicateur de partage et l’arrêt depuis le poste élève. [Link Audio](LINK-AUDIO.md) se coupe séparément dans Live.
5. Avant de déplacer ou retirer l’application, désactiver son démarrage automatique et quitter Studio Link. Si le pont était installé, suivre sa procédure de retrait. La suppression de l’application laisse les données locales du compte en place.

## Contrôles de fabrication

Les commandes `pack:teacher:mac`, `pack:teacher:win` et `pack:student:win` compilent le projet, appellent `scripts/pack.mjs`, puis écrivent dans `release/` le dossier de l’application, le ZIP et son empreinte `.zip.sha256`. Aucune publication n’est déclenchée.

| Manifeste de l’application | Professeur | Élève |
| --- | --- | --- |
| `studioRole` | `teacher` | `student` |
| `name` | `studio-link-teacher` | `studio-link-student` |
| `appId` | `org.studiolink.classroom.teacher` | `org.studiolink.classroom.student` |
| Pont dans les ressources | Aucun | `StudioLink/__init__.py` et `StudioLink/server.py` |

Le rôle provient du manifeste inclus dans `app.asar`. Un argument de démarrage ne change pas le rôle de l’application distribuée. Les deux éditions partagent le code compilé. Les droits sont contrôlés par le processus principal. Le manifeste ne remplace ni l’appairage réseau ni les autorisations de l’élève.

Les archives Electron sont vérifiées avec les empreintes du paquet npm verrouillé. La fabrication contrôle les entrées de démarrage, le manifeste, les versions des modules de production, la présence du pont côté élève et son absence côté professeur, les icônes et les notices. Les dossiers de travail, profils, fichiers `.env`, clés de poste et tests sont exclus.

Sous Linux, pour contrôler les trois paquets à partir de la même compilation, utiliser `zip`, `file`, `sha256sum` et Python 3, puis exécuter après l’installation des dépendances les commandes suivantes.

```sh
npm run build
node scripts/pack.mjs darwin teacher
node scripts/pack.mjs win32 teacher
node scripts/pack.mjs win32 student
npm run test:packages
```

`resources/NOTICES.txt` sous Windows et `Studio Link Professeur.app/Contents/Resources/NOTICES.txt` sous macOS décrivent les composants intégrés. Les fichiers `LICENSE` et `LICENSES.chromium.html` accompagnent Electron dans le dossier du paquet.

Les outils de construction locaux viennent du registre npm. [@electron/packager 20.3.1](https://www.npmjs.com/package/@electron/packager/v/20.3.1) est sous BSD-2-Clause, [@electron/asar 4.3.4](https://www.npmjs.com/package/@electron/asar/v/4.3.4) et [plist 3.1.0](https://www.npmjs.com/package/plist/v/3.1.0) sous MIT. Les URL, versions et empreintes des dépendances sont dans `package-lock.json`.

## Vérifications faites sous Linux

Le 13 décembre 2026, Node.js 24.22.3 et npm 11.19.1 ont installé le verrou en répertoire isolé avec les scripts d’installation désactivés. `npm audit` a signalé zéro vulnérabilité connue. `npm audit signatures` a vérifié les signatures du registre pour les 108 paquets Linux installés.

Deux autres installations isolées, avec les options npm `--os=darwin --cpu=arm64` et `--os=win32 --cpu=x64`, ont sélectionné les modules natifs attendus pour esbuild, resvg, Rolldown et Lightning CSS. Les 109 paquets de chaque sélection avaient une signature de registre vérifiée. Ces contrôles portent sur le téléchargement et la sélection des dépendances. Aucun de ces modules natifs Mac ou Windows n’a été exécuté sous Linux.

Les archives amont d’Electron 45.7.0 ont été comparées à `node_modules/electron/checksums.json`. Les empreintes suivantes concernent uniquement Electron, avant l’ajout de Studio Link.

| Archive amont | SHA-256 vérifié |
| --- | --- |
| `electron-v45.7.0-darwin-arm64.zip` | `6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3` |
| `electron-v45.7.0-win32-x64.zip` | `911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82` |

Les trois ZIP 0.1.1 contrôlés sous Linux ont passé la vérification CRC et SHA-256. La lecture des paquets a confirmé les architectures PE x64 et Mach-O arm64, les sept images de l’ICO intégrées aux exécutables Windows et l’ICNS du bundle Mac. Les noms de dossier et d’exécutable de l’édition Élève, y compris les accents, ont été vérifiés dans les métadonnées Windows et dans l’archive UTF-8. Le paquet Mac déclare uniquement l’accès au réseau local parmi les descriptions d’usage.

Les deux éditions Professeur ont le même ASAR et ne contiennent aucun script Python. Le paquet Élève a son propre manifeste et les deux scripts du pont. Sous Node.js, les contrôles ont chargé la logique de séance depuis chaque ASAR extrait, dans un répertoire isolé. Le rôle du manifeste a prévalu sur un argument de démarrage contradictoire. Les droits d’hébergement, d’installation, de capture et de lancement automatique ont été comparés au rôle prévu.

Le lancement des exécutables, l’affichage des icônes dans les systèmes cibles, les dialogues d’autorisation, la signature ad hoc locale sur Mac et la reconnexion du compte Windows restent à vérifier sur les machines réelles.
