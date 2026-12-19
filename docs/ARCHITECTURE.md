# Architecture de Studio Link 0.1.4

Les deux applications partagent le même code. Leurs rôles, leurs profils et leurs actions autorisées sont distincts. Les quatre documents de référence annoncés et les tokens originaux n’étaient pas accessibles. Les limites de temps et de débit sont des choix de cette version.

## Séparation des éditions

| Application | Cibles | Actions |
| --- | --- | --- |
| Studio Link Professeur | macOS Apple Silicon et Windows x64 | Créer la salle, admettre les postes, consulter les partages, répondre aux demandes d’aide, régler les faders autorisés et explorer la démo. |
| Studio Link Élève | Windows x64 | Rejoindre la séance, demander de l’aide, gérer ses partages et ses autorisations, installer le pont et régler le démarrage automatique. |

Dans les paquets, `studioRole` dans le manifeste fixe le rôle. Seuls les lancements depuis les sources utilisent les arguments de `start:teacher` et `start:student`. Le processus principal vérifie les actions de la fenêtre avec la liste de permissions de `electron/edition.ts`. Un rôle invalide bloque le démarrage. Seul le paquet Élève contient les scripts Python. La vérification du rôle local complète l’authentification réseau et l’admission manuelle.

Chaque édition a son propre profil Electron, `studio-link-teacher` ou `studio-link-student`, et son propre verrou d’instance. Les données de la 0.1.0 ne sont pas importées. Voir [le rattachement du pont](BRIDGE.md#passer-de-la-010-à-la-011).

## Chemin des données

```text
Mac professeur                                     PC élève
Vue React  ↔  processus Electron  ←── TLS 1.3 ──→  processus Electron  ↔  vue React
                                                          ↕             ↓ choix de l’écran
                                                   TCP local 39171      images JPEG
                                                          ↕
                                                   StudioLink dans Live

Live Suite ←── Link Audio géré par Ableton sur le réseau local ──→ Live Lite
```

- **Interface** · React 19 et TypeScript, fichiers locaux construits avec Vite. Les fenêtres Electron isolent le contexte, gardent le bac à sable Chromium et n’exposent pas Node.js. Le préchargement présente des fonctions précises. Aucun mécanisme de navigation libre, de script distant, de ressource typographique distante ou de lecture arbitraire de fichiers.
- **Système** · Le processus principal gère la séance et le menu de l’icône. Côté élève, il gère aussi l’installation du pont, les confirmations pour Live, le partage vidéo et le bandeau flottant. Il refuse les messages IPC provenant d’une autre page ou d’une sous-fenêtre. Le bandeau reçoit les états de partage, d’aide, de demande de contrôle et le nombre de mobiles, sans données de piste, noms ou images. Fermer la fenêtre principale ferme le programme. Réduire cette fenêtre permet de travailler dans Live.
- **Communication** · Le serveur est hébergé par le professeur, sur l’interface IPv4 qu’il choisit. Les rôles s’authentifient au moyen d’un code à usage unique et d’une preuve liée au canal TLS. Le professeur admet la première demande. Une association facultative autorise les séances suivantes. Les commandes sont validées par des schémas stricts, selon leur origine et le rôle du destinataire. Voir [RESEAU.md](RESEAU.md).
- **Écran** · La liste des écrans est demandée sans miniatures. Le choix de l’élève et le clic d’autorisation permettent une seule demande vidéo. Aucun son système. Un seul JPEG est préparé à la fois, sans écriture sur disque. La mosaïque demande au plus 560 × 350 pixels avec une pause d’une seconde entre images. La vue détaillée demande au plus 1 600 × 1 000, avec une pause de 205 ms. La cadence réelle dépend de la capture, de la compression et du réseau. Le zoom agrandit l’image reçue. Le professeur ne peut pas choisir l’écran de l’élève.
- **Ableton** · Le pont cible le Python embarqué de Live 12. Il traite les requêtes locales dans la boucle de la surface de contrôle et interroge le Set seulement après authentification. Les accès en lecture et en écriture sont indépendants du partage d’écran. Le droit d’écriture nécessite déjà la lecture. Chaque commande porte le jeton temporaire du droit et l’identifiant éphémère d’une piste. Le pont contrôle l’objet visé et relit le résultat. Voir [BRIDGE.md](BRIDGE.md).
- **Son** · L’application fournit un guide de routage. Live possède sa propre découverte, ses propres autorisations et ses propres flux. Aucun contrôle de confidentialité de Studio Link ne couvre ces flux. Voir [LINK-AUDIO.md](LINK-AUDIO.md).
- **Démo** · L’édition Professeur génère localement les données fictives de 16 postes et les illustrations SVG, sans ouvrir de séance. Elles ne servent jamais de secours à une image ou à un Set indisponible. Quitter la démo efface ses changements.

## Ordre et retrait des autorisations

L’ouverture d’une salle ne lance aucune capture. Un poste associé peut rejoindre automatiquement la séance du professeur connu. L’accès initial se limite au nom du poste, à l’adresse et aux états de séance. La demande d’aide ne confère aucun droit supplémentaire.

Le bouton **Arrêter** révoque les partages Studio Link et les confirmations en attente. L’élève reste connecté pour l’aide. L’arrêt du seul écran laisse la lecture Live inchangée. Un fader se règle au relâchement du pointeur ou de la touche. Le retrait des droits d’écriture ferme la connexion au pont puis la rouvre en lecture seule. La liaison initiale avec le pont attend son apparition tant que l’élève partage Live. Si le pont se perd après le premier instantané, le partage Live s’arrête. La perte d’un appareil, le verrouillage, une mise en veille signalée, la fermeture ou l’expiration de la séance entraînent la révocation. Une association enregistrée survit à la fin de séance.

Le premier démarrage de capture est limité à 10 secondes. Le professeur retire de la vue une image non renouvelée depuis 4,2 secondes. L’agent coupe les partages si les images cessent de lui parvenir pendant plus de 7,5 secondes, avec contrôle chaque seconde. Le délai de détection d’une coupure réseau silencieuse est distinct. Une commande déjà effectuée dans Live ou une image déjà remise au destinataire ne peut pas être reprise.

## Conservation et modèle de confiance

- Aucun compte Studio Link. L’application n’implémente ni télémétrie, ni journal des images, du son ou des Sets, ni enregistrement de séance. Les codes et les droits restent en mémoire. Les images reçues sont remplacées et leurs URL locales révoquées. Chromium et le système peuvent conserver des caches techniques, des fichiers d’incident ou des données en mémoire virtuelle.
- L’installation du pont crée une clé dans le dossier utilisateur de Live. Studio Link Élève conserve sa copie chiffrée via Electron safeStorage dans `%APPDATA%\studio-link-student\live-key.bin` par défaut. En cas d’indisponibilité, elle reste en mémoire pour le lancement courant. **Oublier la clé** ne supprime pas le pont ni sa clé dans le dossier utilisateur. La désinstallation est décrite dans le guide du pont. Sous Windows, les droits du compte et les ACL du dossier restent déterminants.
- Le lancement automatique est facultatif et réservé à l’édition Élève empaquetée sous Windows. Il inscrit l’application dans les éléments de connexion du compte. L’icône apparaît à la connexion et le bandeau signale la séance sans ramener la fenêtre principale au premier plan. Les associations chiffrées résident dans classroom.bin. Voir [SALLE.md](SALLE.md) pour le bandeau, les prérequis et les limites de RustDesk. Le service [mobile](MOBILE.md) est facultatif et local.
- Le système suppose des postes et un réseau de confiance. Les noms et les adresses IP ne prouvent pas l’identité civile. Un professeur admis peut photographier ce qu’il voit. Un autre logiciel ayant accès à la clé locale peut communiquer avec le pont. Le protocole local du pont est authentifié sans chiffrement. Le protocole applicatif sur TLS n’a pas bénéficié d’un audit indépendant.
- L’aperçu privé de livraison est un service séparé et facultatif. Il ne fait pas partie du programme empaqueté. Il expose une liste fixe de livrables et la démo, sans connexion à une séance, sans capture et sans accès à un dossier arbitraire. Ne pas le mettre sur un serveur public.

## Provenance et licences

| Ressource | Provenance et statut |
| --- | --- |
| Symboles, wordmarks, icônes de barre et d’application | Fichiers SVG, ICO et ICNS remis par le porteur, copiés sans modification dans `assets/brand/`. Deux ICNS identiques ont été dédupliqués. Les PNG de barre sont générés par resvg. Droits de redistribution à confirmer. |
| Couleurs et polices | Palette retranscrite depuis la planche Network Soft Glass visible dans la demande. `design/tokens.json` est une restitution locale et génère le CSS. Inter et JetBrains Mono en WOFF2 via Fontsource, SIL OFL 1.1. |
| Icônes de commande | Lucide React 1.91.0, licence ISC et mentions incluses dans sa notice. |
| Application | Electron 45.7.0 et React 19.3.1 sous MIT, TypeScript 6.0.3 sous Apache-2.0, Vite 8.4.2 sous MIT. Les notices Chromium accompagnent les binaires. |
| Transport et validation | API TLS et crypto de Node, selfsigned 5.5.0 et Zod 4.6.7 sous MIT. |
| Fabrication et essais | Electron Packager 20.3.1, resvg, tsx et Playwright Core. Les versions exactes, registres et empreintes d’intégrité figurent dans `package-lock.json`. Les archives Electron sont validées avec les empreintes du paquet npm verrouillé. |
| Script Python | Code du projet, bibliothèque standard et objets fournis par Live au chargement. Aucune copie de Live ni aucun SDK audio distribué. |

Les paquets proviennent de [npm](https://registry.npmjs.org/) et les binaires Electron des [versions officielles](https://github.com/electron/electron/releases/tag/v45.7.0). La compilation génère `dist/NOTICES.txt`. La mention `UNLICENSED` et le champ npm `private` conservent le statut privé du code avant décision sur la proposition EUPL-1.2. Aucun choix de licence libre définitif n’a été fait à la place du porteur. Le nom, les marques et les droits sur les ressources doivent aussi être confirmés avant diffusion.
