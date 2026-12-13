# Créer les applications de test

Pour le premier essai, construire **Studio Link sur le Mac professeur** et décompresser **le dossier Windows entier sur le PC élève**. Chaque paquet comprend Electron. L’exécution d’un paquet ne nécessite ni Node.js ni Python système. Le pont utilise le Python intégré à Live.

Les paquets sont destinés à un essai privé. Ils n’ont ni certificat d’éditeur Windows, ni signature Apple Developer ID, ni notarisation. Respecter les décisions de sécurité de chaque système. En cas de blocage, tester depuis les sources vérifiées avec `npm start` si la politique du poste l’autorise. L’option de démarrage automatique nécessite l’application empaquetée.

## Préparer une copie source

Pour construire, utiliser Node.js 24 LTS et npm, dans une copie locale du projet, en compte standard. Fermer toute application lancée depuis `release/` avant de reconstruire. Les commandes remplacent le dossier généré de la cible et son archive de même version. Conserver toute autre donnée hors de ces dossiers.

`npm ci --ignore-scripts` installe les versions du verrou, y compris les dépendances de développement. Garder les dépendances facultatives propres au système. Le premier téléchargement utilise le registre npm et les [versions officielles d’Electron](https://github.com/electron/electron/releases/tag/v45.7.0). Le cache du conditionnement reste dans `work/cache/electron/`.

## Mac professeur · Apple Silicon

Electron 45.7.0 déclare macOS 13 au minimum. Dans Terminal, à la racine du projet, sur le Mac de test, utiliser les commandes suivantes.

```sh
npm ci --ignore-scripts
npm run pack:mac
codesign --verify --deep --strict --verbose=2 "release/Studio Link-darwin-arm64/Studio Link.app"
(cd release && shasum -a 256 -c Studio-Link-0.1.0-darwin-arm64.zip.sha256)
```

Le script appelle les outils macOS `codesign` et `ditto`. Il applique une signature ad hoc locale, sans certificat personnel, puis vérifie la signature. Dans le Finder, copier `Studio Link.app` dans un emplacement stable et l’ouvrir. Autoriser le réseau local pour la séance. La réception de l’écran du PC ne nécessite aucune capture de l’écran du Mac.

Une archive Mac construite sous Linux sert au contrôle des fichiers. Le framework ne reçoit alors pas l’empreinte ASAR intégrée par l’outil macOS et l’application n’a pas de signature locale complète. **Relancer `npm run pack:mac` sur le Mac** pour l’essai. L’avertissement de Packager concernant le format facultatif `.icon` se rapporte à Icon Composer. Le projet fournit une icône `.icns`.

## PC élève · Windows x64

Si l’archive Windows vérifiée est disponible, passer directement à l’extraction. Pour en créer une depuis les sources sous Windows, utiliser PowerShell avec `tar.exe` fourni par Windows.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run pack:win
```

Pour vérifier l’archive, ouvrir PowerShell dans le dossier contenant le ZIP et le fichier `.sha256`.

```powershell
$zip = "Studio-Link-0.1.0-win32-x64.zip"
$expected = (Get-Content "$zip.sha256" -Raw).Split(" ")[0]
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $expected) {
    throw "Empreinte invalide. Ne pas ouvrir cette archive."
}
```

Extraire entièrement le ZIP dans un emplacement stable et inscriptible du compte, puis lancer `Studio Link-win32-x64\Studio Link.exe`. Garder les DLL et `resources` à côté de l’exécutable. Pour utiliser Live, suivre [l’installation du pont](BRIDGE.md). La clé propre au PC est créée à cette étape.

## Vérifier l’agent et le retrait

1. Vérifier l’icône dans la zone de notification du PC ou dans la barre des menus du Mac. Sous Windows, la garder visible. N’activer le lancement à l’ouverture de session que sur le poste concerné, avec son accord.
2. Après déconnexion et reconnexion du compte, vérifier la présence de l’icône, l’absence de fenêtre principale et l’absence de partage. Afficher l’application et rejoindre volontairement la séance.
3. Vérifier l’indicateur de partage, puis l’arrêt immédiat depuis le poste élève. [Link Audio](LINK-AUDIO.md) se coupe séparément dans Live.
4. Avant de déplacer ou retirer l’application, désactiver son démarrage automatique et quitter Studio Link. Si le pont était installé, suivre sa procédure de retrait. La suppression de l’application laisse les données locales du compte en place.

## Contrôles de fabrication

- Les scripts `pack:mac` et `pack:win` compilent le projet, appellent `scripts/pack.mjs`, puis écrivent dans `release/` le dossier de l’application, le ZIP et son empreinte SHA-256. Aucune publication n’est déclenchée. L’empreinte détecte une corruption lors du transfert. Pour authentifier la provenance, comparer avec une valeur obtenue par un canal de confiance.
- L’outil vérifie l’archive d’Electron avec les empreintes du paquet npm verrouillé. Il contrôle les entrées de démarrage dans `app.asar`, les versions des modules de production, le pont Python, les icônes et les notices. Les dossiers de travail, profils, fichiers `.env`, clés de poste et tests sont exclus.
- `resources/NOTICES.txt` sous Windows et `Studio Link.app/Contents/Resources/NOTICES.txt` sous macOS décrivent les composants intégrés. Les fichiers `LICENSE` et `LICENSES.chromium.html` accompagnent Electron dans le dossier du paquet.
- Les outils de construction locaux viennent du registre npm. [@electron/packager 20.3.1](https://www.npmjs.com/package/@electron/packager/v/20.3.1) est sous BSD-2-Clause, [@electron/asar 4.3.4](https://www.npmjs.com/package/@electron/asar/v/4.3.4) et [plist 3.1.0](https://www.npmjs.com/package/plist/v/3.1.0) sous MIT. Les URL, versions et empreintes des dépendances sont dans `package-lock.json`.
- Les essais de démarrage, d’icônes à l’écran, de permissions, de signature locale Mac et de reconnexion sur les deux systèmes cibles restent à effectuer.

## Vérifications faites sous Linux

Le 13 décembre 2026, Node.js 24.22.3 et npm 11.19.1 ont installé le verrou en répertoire isolé avec les scripts d’installation désactivés. `npm audit` a signalé zéro vulnérabilité connue. `npm audit signatures` a vérifié les signatures du registre pour les 107 paquets Linux installés.

Deux autres installations isolées, avec les options npm `--os=darwin --cpu=arm64` et `--os=win32 --cpu=x64`, ont sélectionné les modules natifs attendus pour esbuild, resvg, Rolldown et Lightning CSS. Les 108 paquets de chaque sélection avaient une signature de registre vérifiée. Ces contrôles portent sur le téléchargement et la sélection des dépendances. Aucun de ces modules natifs Mac ou Windows n’a été exécuté sous Linux.

Les archives amont d’Electron 45.7.0 ont été comparées à `node_modules/electron/checksums.json`. Les empreintes suivantes concernent uniquement Electron, avant l’ajout de Studio Link.

| Archive amont | SHA-256 vérifié |
| --- | --- |
| `electron-v45.7.0-darwin-arm64.zip` | `6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3` |
| `electron-v45.7.0-win32-x64.zip` | `911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82` |

Les deux ZIP de contrôle ont passé la vérification CRC et SHA-256. La lecture des paquets a confirmé les architectures PE x64 et Mach-O arm64, les sept images de l’ICO intégrées à l’exécutable Windows et l’ICNS du bundle Mac. Les fichiers compilés, notices et scripts du pont ont été comparés aux originaux. Les deux ASAR contenaient les mêmes données. Sous Node.js, une copie extraite, isolée des modules de développement, a permis de charger la logique de séance, de valider une chaîne avec Zod et de créer un certificat éphémère avec selfsigned.
