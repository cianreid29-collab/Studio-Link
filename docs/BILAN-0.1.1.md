# Studio Link 0.1.1 · Bilan de développement

13 décembre 2026 · Code applicatif 48731ee · Essais Linux x64 et contrôle de démarrage sur Mac ARM64

## Complément de validation sur Mac

Le [test GitHub Actions sur Mac Apple Silicon](https://github.com/cianreid29-collab/Studio-Link/actions/runs/49119371591) a construit le paquet depuis le commit e957d02. Le premier essai avait détecté une signature incomplète du framework Mantle. La procédure corrigée signe les composants imbriqués avant leurs conteneurs. La vérification stricte de la signature ad hoc a réussi sur le .app d’origine, puis sur celui extrait du ZIP. Playwright a démarré le programme empaqueté, confirmé le rôle Professeur et ouvert le formulaire de création de salle. Ce contrôle ne teste ni Gatekeeper après un téléchargement dans Safari, ni une séance sur le réseau de l’utilisateur.

L’archive destinée au Finder est **Studio-Link-0.1.1-professeur-mac.zip**. Son empreinte SHA-256 est `b86693c5c6f35145c316ec1c137d037193bbc6756d752a5696ae22c2ee77aaa9`.

## Ce qui change

- **Studio Link Professeur** ouvre les séances et propose une démo à 16 postes fictifs. Cibles Mac Apple Silicon et Windows x64.
- **Studio Link Élève** rejoint les séances, gère les demandes d’aide, les autorisations et le pont Live. Cible Windows x64.
- Les deux applications ont chacune leur nom, leur exécutable, leur profil et leur verrou d’instance. Le paquet fixe l’édition. Le processus principal vérifie les actions autorisées. Seule l’édition Élève inclut le pont Python et crée le bandeau de partage. Le lancement automatique reste facultatif et réservé à cette édition.
- À la première ouverture, le logo fourni apparaît au centre et remonte en se réduisant. Les commandes apparaissent progressivement. L’ensemble dure 1,66 seconde. Cliquer sur la grande icône pour rejouer l’entrée, ou utiliser Échap pour la passer. Un retour de séance ne la relance pas.
- L’onde turquoise et violette est dessinée en continu sur l’accueil avec 38 lignes de Bézier, sans utiliser le son. Elle s’arrête lorsque la page est masquée ou quittée. Une pause est disponible en bas de l’accueil. La réduction des animations du système donne un accueil fixe.

## Premier essai

**Mac professeur** · Ouvrir le ZIP Mac et glisser Studio Link Professeur.app dans Applications. Double-cliquer sur cette application. Pour les sources, voir docs/PACKAGING.md.

**Windows x64** · Extraire tout le ZIP du rôle choisi. Lancer Studio Link Professeur.exe ou Studio Link Élève.exe depuis le dossier extrait. Les versions Windows ne sont pas signées. Respecter les décisions du système. Le README donne aussi les commandes pour un lancement depuis les sources.

**Mise à jour** · Désactiver l’ancien démarrage automatique dans la 0.1.0 s’il était actif. Aucun profil n’est importé. Sur le PC élève, suivre docs/BRIDGE.md pour rattacher le pont existant. Ne pas transmettre sa clé.

**Séance** · Sur le même réseau privé, créer la salle chez le professeur puis saisir l’adresse et le code dans l’application Élève. Admettre le poste attendu. Tester l’aide avant tout partage. Le partage de l’écran, la consultation de Live et le droit de modifier les volumes exigent des actions distinctes de l’élève. L’écoute via Link Audio se configure et se coupe séparément dans Live. Utiliser une copie de travail et un casque à faible volume.

## Tests réalisés

Node.js 24.22.3, Electron 45.7.0 et Chromium 156.0.8078.79. Les contrôles ci-dessous ont réussi sur Linux.

| Vérification | Résultat observé |
| --- | --- |
| npm run typecheck et npm run build | Typage strict et compilation réussis. Formatage Prettier vérifié. |
| npm test | 30 tests réussis, dont le choix d’édition, la liste des actions autorisées et le tracé de l’onde échantillonné sur une période complète de ses fréquences. |
| python3 -B -m unittest discover -s bridge/tests | 20 tests réussis du pont avec objets Live de test. |
| npm run test:ui | 7 résultats positifs, suite parente comprise. Entrée et mouvement en 1 370 × 890 et 390 × 844. Pause, reprise, rejeu, redimensionnement, Échap, préférence système et retour de démo. Démo également en 920 × 625 et 1 920 × 1 080. |
| npm run test:native | Deux instances Electron dans un bureau virtuel Xvfb avec bac à sable actif. Profils et stockage séparés sous une racine commune. Les 19 types d’actions réservées à l’autre édition ont été rejetés. Aide, capture réelle du bureau virtuel en 1 600 × 1 000, arrêt par bandeau, révocation prioritaire et événement de verrouillage simulé validés. Installation du pont dans un dossier temporaire, confirmations pilotées et fader factice de 50 à 40 %. |
| npm run test:classroom | Deux contextes Chromium, admission par TLS, aide, images de test vérifiées par pixel, zoom et retrait des droits. Serveur Python réel sur un Set factice, fader de 50 à 40 puis 24,1 %. |
| npm run test:packages | Trois ZIP reconstruits. Contrôle du format des exécutables, des identifiants, des icônes, de la présence du pont côté élève uniquement, des dépendances, de 22 fichiers compilés par paquet, des rôles et des empreintes. |

La revue visuelle a mis en évidence des creux de l’onde qui pouvaient sortir du cadre. Les tangentes et la marge verticale ont été ajustées, puis le tracé a fait l’objet d’un test de régression.

## À confirmer sur les ordinateurs réels

La construction croisée vérifie les archives, sans exécuter de programme Windows ou macOS. L’archive Mac créée sous Linux ne bénéficie pas de la signature locale complète. Pour l’essai, utiliser le ZIP construit et vérifié sur Mac avec une signature ad hoc. Aucun certificat d’éditeur Windows, aucune signature Apple Developer ID et aucune notarisation.

Le premier lancement depuis le Finder après téléchargement, le lancement Windows, la capture Windows avec Live au premier plan, le démarrage automatique, le chargement du pont dans Live Lite, les faders d’un vrai Set et le son dans Live Suite restent à essayer. Pour Link Audio, prévoir Live 12.4 ou ultérieur et ASIO côté Windows. Le contrôle est limité aux volumes autorisés pendant cinq minutes. Aucun accès distant à la souris ou au clavier.

Les quatre cahiers de référence annoncés et les tokens originaux n’étaient pas présents dans les sources accessibles. L’identité s’appuie sur les SVG, ICO et ICNS fournis et la planche visible dans la demande. Voir README.md, docs/ESSAI-DEUX-POSTES.md et docs/ARCHITECTURE.md pour les vérifications, la confidentialité et les limites de confiance.
