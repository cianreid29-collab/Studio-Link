# Studio Link 0.1.0

Application de bureau pour superviser une séance de musique assistée par ordinateur sur un réseau privé. Le professeur peut ouvrir la vue d’un poste, traiter une demande d’aide, consulter un Set Live et régler les volumes autorisés. L’élève décide de chaque partage.

**Version d’essai privé.** Le parcours a été exécuté sous Linux avec deux instances Electron et un bureau virtuel. Le pont a été testé avec des objets Live factices. Le premier essai Mac–Windows avec Live et Link Audio reste à faire. Lire le [bilan et les limites](docs/BILAN-0.1.0.md) avant l’essai. Aucune publication GitHub de cette version.

## Préparer les deux ordinateurs

- Mac Apple Silicon, macOS 13 minimum pour Electron 45, Live Suite. PC Windows x64, de préférence Windows 11 à jour, Live Lite et pilote ASIO. Vérifier également les exigences de la version de Live utilisée.
- Pour **Link Audio**, installer **Live 12.4 ou plus récent sur les deux postes**. Vérifier le numéro complet dans À propos de Live. Si l’un des deux est plus ancien, procéder aux autres essais sans écoute.
- Utiliser un réseau domestique privé réservé aux deux machines consentantes, sans isolation des clients. Préférer Ethernet. Autoriser les connexions locales de l’application quand le système le demande, uniquement sur le réseau privé. Aucun transfert de port sur le routeur.
- Travailler avec deux personnes informées, une **copie** d’un Set simple, aucune entrée micro et un casque à faible volume. Masquer les notifications et les données personnelles. Le partage porte sur un écran entier.
- Décompresser les archives dans des dossiers locaux, privés et non synchronisés. Comparer les empreintes des fichiers avec celles fournies avant le transfert. Aucun besoin d’utiliser un compte administrateur pour Studio Link.

## 1. Lancer Studio Link sur le Mac

Télécharger le ZIP des sources contenant ce README. Installer [Node.js 24 LTS](https://nodejs.org/) pour macOS ARM64. Dans Terminal, se placer dans le dossier décompressé qui contient `package.json`. Si le dossier est dans Téléchargements sous son nom initial, utiliser les commandes suivantes.

```sh
cd "$HOME/Downloads/Studio-Link-0.1.0"
node -p "process.version + ' ' + process.arch"
npm ci --ignore-scripts
npm start
```

La commande de diagnostic doit afficher `v24.… arm64`. L’installation et le premier démarrage téléchargent les dépendances et Electron. Laisser le terminal ouvert. Pour les lancements suivants, utiliser `npm start` dans le même dossier. **Aucun pont à installer sur le Mac professeur.**

Pour créer une application autonome signée localement, exécuter `npm run pack:mac` sur le Mac après l’installation des dépendances. Les étapes de vérification figurent dans [le guide de construction](docs/PACKAGING.md). Le paquet Mac assemblé sous Linux est réservé aux vérifications de structure.

## 2. Lancer Studio Link sur le PC

**Avec le ZIP Windows x64** · Extraire tout le contenu de `Studio-Link-0.1.0-win32-x64.zip` dans un emplacement stable du compte. Ouvrir `Studio Link-win32-x64` puis `Studio Link.exe`. Garder les DLL et le dossier `resources` à côté du programme. Ni Node.js ni Python système ne sont requis avec ce paquet.

**Depuis les sources** · Le ZIP de l’application est non signé. Si le système bloque son lancement, respecter cette protection. Si les règles du poste autorisent le développement local, installer Node.js 24 LTS x64 et extraire le même ZIP de sources que sur le Mac. Dans PowerShell, depuis le dossier contenant `package.json`, exécuter les commandes suivantes.

```powershell
node -p "process.version + ' ' + process.arch"
npm.cmd ci --ignore-scripts
npm.cmd start
```

Le lancement à l’ouverture de session nécessite la version empaquetée. Le laisser désactivé pour ce premier essai.

## 3. Installer le pont dans Live Lite sur le PC

1. Repérer l’emplacement de la **Bibliothèque utilisateur** dans les réglages de Live. Sauvegarder le travail et quitter Live.
2. Dans cette bibliothèque, créer le dossier `Remote Scripts` s’il manque. L’emplacement par défaut est généralement `%USERPROFILE%\Documents\Ableton\User Library\Remote Scripts`. Vérifier que le dossier n’est pas synchronisé avec OneDrive. Une clé privée sera créée sur le PC.
3. Dans Studio Link, ouvrir la roue dentée **Réglages** puis **Installer le pont**. Sélectionner le dossier **Remote Scripts** lui-même. Ne pas envoyer de clé au Mac. Le programme refuse d’écraser une autre installation.
4. Redémarrer Live Lite. Dans **Réglages → Tempo & MIDI** (ou **Link, Tempo & MIDI**), choisir **StudioLink** comme **Surface de contrôle** sur une ligne libre, avec entrée et sortie **Aucune**. Utiliser une seule ligne.
5. Ouvrir une copie du Set de test. Prévoir une piste audio non gelée sans automation de volume. Arrêter tout enregistrement. En cas de difficulté, consulter [le guide du pont](docs/BRIDGE.md).

## 4. Créer la séance

1. Sur le Mac, choisir **Professeur**. Sélectionner l’adresse IPv4 privée de la carte connectée au PC, nommer la salle et cliquer sur **Ouvrir la salle**.
2. Sur le PC, choisir **Élève**. Saisir un nom de poste non nominatif, par exemple `PC 01`, l’adresse IPv4 affichée sur le Mac et le code à 16 caractères. Cliquer sur **Demander l’accès**.
3. Sur le Mac, comparer le nom et l’adresse du PC à la demande affichée. Utiliser **Admettre** uniquement si les deux correspondent. Le code est remplacé dès son utilisation, même en cas de refus. Un autre code est disponible via **Inviter un poste**.
4. Le PC doit afficher **Aucun partage actif**. Sur le Mac, l’écran et les pistes doivent être absents. Aucune caméra, aucun microphone ni accès distant au clavier ou à la souris ne sont requis.

Le code est valable au maximum cinq minutes. Le professeur dispose d’une minute pour valider la demande. La salle se ferme après 90 minutes. Si l’appairage échoue, consulter [le diagnostic réseau](docs/RESEAU.md). En mode **Explorer la démo**, les 16 postes et leurs écrans sont des exemples fictifs isolés de toute séance.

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

L’écoute est indépendante de Studio Link. Sur un réseau réservé aux deux postes, activer **Link**, puis **Link Audio** dans les deux Live. Vérifier la liste des participants. Sur le Mac, créer une piste audio avec **⌘T**. Dans **Audio From**, choisir le PC puis **Main**. Régler **Monitor** sur **In**, piste désarmée. Lancer une boucle sur le PC. Vérifier le vumètre du Mac avant de monter le casque.

**Les autres participants Link Audio peuvent écouter ou enregistrer les pistes disponibles des deux postes.** Ne pas activer ce mode sur un réseau partagé avec des tiers. Le tempo est également synchronisé. **Quitter Studio Link ne coupe pas Link Audio.** Pour arrêter, désactiver Link Audio puis Link sur les deux postes et mettre Monitor sur Off. Suivre le [guide audio complet](docs/LINK-AUDIO.md).

## 7. Fermer et vérifier

Sur le Mac, terminer la séance. Vérifier la disparition des partages et de l’indicateur côté PC. Tester le démarrage automatique uniquement après ces vérifications, sur une version empaquetée, par choix explicite dans les réglages du poste élève. Pour quitter complètement le programme, utiliser le menu de l’icône ou fermer sa fenêtre principale.

Les [résultats du développement](docs/BILAN-0.1.0.md), la [fiche d’essai à deux postes](docs/ESSAI-DEUX-POSTES.md) et les [choix d’architecture et licences](docs/ARCHITECTURE.md) accompagnent les sources. L’adoption d’une licence pour Studio Link et tout usage en établissement restent à valider.
