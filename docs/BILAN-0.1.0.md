# Studio Link 0.1.0 — Bilan de développement

13 décembre 2026 · Essai privé · Code applicatif du jalon local e3d603d

## Conclusion pour le premier essai

Le logiciel de bureau a fonctionné sur une machine Linux avec deux processus Electron distincts. L’élève a transmis l’image de son écran virtuel à la fenêtre professeur et a pu la retirer depuis le bandeau flottant. L’aide et la commande de volume ont traversé le transport chiffré. Le véritable serveur Python a modifié puis relu un fader sur un objet de test.

Le trajet physique entre un PC Windows et un Mac Apple Silicon, le chargement dans Live Lite, les faders d’un vrai Set et l’écoute dans Live Suite restent à valider. Commencer sur une copie de travail, à faible volume, entre personnes informées. Les procédures complètes sont dans README.md et docs/ESSAI-DEUX-POSTES.md.

## Ce qui a été développé

- Application Electron en français. Choix Professeur ou Élève, salle locale, invitation individuelle à usage unique, décision du professeur et fin de séance. Démo explicite avec 15 postes et un studio annexe fictifs.
- Mosaïque redimensionnable, recherche, liste, filtre d’aide, accusé de réception, détail du poste, agrandissement et zoom jusqu’à 300 %. Le professeur voit les droits du poste et l’état du partage.
- Écran sélectionné par l’élève, vidéo sans son, adaptation de la taille des images, bandeau d’arrêt déplaçable et icône de statut. Option de lancement sans fenêtre sur les versions empaquetées. Aucun partage à l’ouverture.
- Installateur du pont pour la bibliothèque utilisateur de Live. Vue du Set, tempo, lecture, pistes ordinaires, états mute et solo, faders. Autorisation temporaire de cinq minutes pour les volumes, modifiables au relâchement. Aucun accès souris ou clavier distant.
- Guide Link Audio intégré et documentation séparée. Live 12.4 ou ultérieur sur les deux postes et ASIO côté Windows sont à prévoir. Le routage, la réception, l’écoute et la coupure du son relèvent de Live. Aucun flux audio n’est traité par Studio Link.

## Résultats effectivement observés

Environnement de validation Linux x64, Node 24.22.3, npm 11.19.1, Python 3.12.14, Electron 45.7.0, Chromium 156.0.8078.79. Aucun test matériel Windows ou macOS n’a été mené.

| Contrôle | Résultat et portée |
| --- | --- |
| npm run typecheck et npm run build | Typage strict de l’interface, du processus principal et des tests TypeScript. Compilation réussie. Une copie neuve issue de Git, installée depuis le cache avec npm ci --ignore-scripts --offline, a reproduit les mêmes fichiers dist octet pour octet. |
| npm test | 26 tests réussis, aucun ignoré. Installation du pont, contrôles d’accès, TLS, authentification, délais, erreurs, trames invalides, révocation, réadmission, refus d’un droit inventé et d’un ancien jeton. L’expiration à cinq minutes utilise une horloge de test. |
| python3 -B -m unittest discover -s bridge/tests -v | 20 tests réussis. TCP réel en boucle locale, objets Live de substitution. Contrôle du cycle de surface, refus avant authentification, rejeu, pistes remplacées, protections de volume et absence de chemin dans les noms. |
| npm run test:ui | Quatre parcours de démo aux formats 920 × 625, 1 370 × 890, 1 920 × 1 080 et 390 × 844. Recherche, aides, liste, mosaïque, fader fictif, zoom, guide, sortie et remise à zéro. 24 captures de contrôle. Aucun débordement horizontal détecté dans ces parcours. |
| npm run test:classroom | Deux contextes Chromium indépendants, API Electron et écran synthétiques, véritables séances TLS et serveur Python. Les pixels et dimensions JPEG ont été vérifiés en 560 × 315 puis 1 280 × 720. Volume normalisé de 0,500 à 0,400 au clavier puis à 0,241 au glisser-relâcher. La deuxième piste est restée à 0,600. Les pistes vidéo se sont arrêtées. |
| npm run test:native | Deux instances Electron dans un bureau Xvfb dédié, bac à sable Chromium actif. Vraies interfaces et capture de ce bureau en 1 600 × 1 000, transmission chiffrée, décodage, aide, installation dans un dossier temporaire, accès Live d’abord refusé puis accordé, volume de 50 à 40 %, arrêt par le bandeau. Les dialogues natifs, le Set et l’événement de verrouillage ont été simulés pour ce test. |
| Connexions simultanées | 16 postes de test sur la même machine. Essai complémentaire de 5,089 s, 100 JPEG synthétiques reçus sur 100 et 400 messages reçus sur 400. Environ 17,7 Mo d’images. Aucun encodage de 16 écrans réels ni test de réseau scolaire. |
| npm audit et npm audit signatures | Aucune vulnérabilité connue signalée et aucune signature manquante ou invalide au moment de la vérification. Vérification des dépendances sélectionnées pour Linux, Windows x64 et Mac ARM64. |
| Fabrication croisée et node tests/packages.mjs | Exécutables Windows PE x64 et macOS Mach-O ARM64, archives ZIP, CRC, SHA-256, 21 fichiers compilés, contenu ASAR, ressources du pont, notices, sept images ICO et ICNS contrôlés. Chargement isolé du code de séance sous Node réussi. Aucun lancement des binaires cibles. |

Pour rejouer les contrôles d’interface, compiler d’abord le projet. Les tests navigateur utilisent Chromium installé localement, par défaut /usr/bin/chromium sous Linux, ou la variable CHROMIUM_PATH. Le scénario natif nécessite Linux, xvfb-run, xauth, Python 3, Electron, une IPv4 privée et les ports 47381 et 39171 libres. Le test démarre un écran virtuel isolé et un profil éphémère. Le contrôle des paquets se lance sous Linux après construction des deux cibles, avec file, unzip et sha256sum.

## Corrections issues de la revue

- Une confirmation Live affichée avant un arrêt ne peut plus rétablir les droits. Le scénario natif reproduit cette concurrence et confirme que l’arrêt l’emporte.
- Après la perte du pont qui avait déjà fourni un instantané, les pistes disparaissent et l’élève doit réautoriser Live. Un nouvel objet Set entraîne une déconnexion du pont. Les identifiants de piste précédents deviennent inutilisables.
- Le premier démarrage vidéo et les images qui ne se renouvellent plus sont bornés dans le temps. Un écran indisponible ne bascule jamais sur une illustration.
- La salle limite le temps restant annoncé aux élèves. Le professeur distant ne peut pas prolonger la limite locale. Une connexion TCP qui ne termine pas sa négociation est fermée.
- Si l’état d’automation d’une piste est inconnu, la piste reste visible et son volume est verrouillé. La lecture a été vérifiée sur l’hôte de test.
- Correction du retour de navigation et du centrage du zoom sur petit écran. Remplacement de l’outil de fabrication initial à la suite d’alertes d’audit des dépendances de développement.

## Limites et décisions à valider

1. Les fichiers AGENTS.md, PROMPT-CODEX.md, README-DEMARRAGE.md et les ressources SVG, ICO et ICNS ont été retrouvés. Les images visibles de la demande ont servi de référence. Les documents CAHIER-DES-CHARGES-V0.1.md, CHARTE-GRAPHIQUE.md, AGENT-ET-SEANCES.md, VALIDATION-INITIALE.md, les tokens originaux et la planche PNG comme fichier exploitable étaient absents. Aucune conformité complète au référentiel V3, à son périmètre P0 ou à T01–T36 ne peut être attestée. Les tokens locaux proviennent de la palette visible. Electron, les limites de séance, les débits et le protocole sont des choix provisoires.
2. Essai domestique uniquement. Les autorisations natives, le chargement du Remote Script dans Live, les écrans multiples, la mise à l’échelle haute densité, les pilotes, la latence et le démarrage automatique restent à vérifier sur les machines réelles. Un partage à faible cadence convient à l’observation pédagogique. Le mixage audio et la synchronisation sont assurés par Live.
3. Le paquet Windows n’est pas signé. L’application Mac assemblée sous Linux n’a pas de signature ad hoc locale complète, ni de notarisation. Le premier lancement sur Mac passe par les sources. La construction sur macOS permet d’ajouter une signature ad hoc. Respecter les décisions des protections système.
4. Appairage par IPv4 privée et code à usage unique. Pas de découverte automatique, de comptes, de gestion institutionnelle ou de contrôle d’identité autre que la vérification des deux postes. La démo à 16 postes n’établit pas la capacité d’une salle réelle. Aucun audit cryptographique indépendant.
5. Le pont cible les 64 premières pistes ordinaires. Seul leur volume autorisé est modifiable. Aucun lancement de clip, pilotage du transport, enregistrement, accès au système de fichiers du projet ou prise en main du poste. Les modifications appliquées dans Live ne sont pas annulées en fin de séance.
6. L’écoute via Link Audio exige son propre accord et un réseau réservé. Chaque autre participant Link Audio peut écouter ou enregistrer des pistes. Couper Link Audio dans Live sur les deux postes, même après un arrêt de Studio Link.
7. Le nom et le choix final de la licence, dont la proposition EUPL-1.2, restent à confirmer avant publication. Le code est conservé dans des commits locaux. Aucun push, dépôt de version publique ou envoi à un tiers. Un déploiement scolaire exige une validation institutionnelle et une revue de confidentialité.
