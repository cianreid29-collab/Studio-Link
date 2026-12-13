# Studio Link 0.1.3 · Bilan d’essai

[Applications](../Applications/) · [Préparer une salle](SALLE.md) · [iPad et téléphone](MOBILE.md)

Les fonctions de préparation de la 0.1.2 et les nouvelles commandes de la 0.1.3 sont regroupées dans cette livraison. Mettre à jour les deux éditions ensemble. Le protocole ajoute des messages pour l’assistance et la présence mobile. Un ancien poste peut couper la connexion en les recevant.

## Ce qui a été vérifié

| Essai | Résultat observé |
| --- | --- |
| TypeScript et production | `npm run typecheck` et `npm run build` réussis. |
| `npm test` | 33 tests passés. Appairage, annonces authentifiées injectées, refus des clés ou adresses incorrectes, connexions TLS locales, droits, arrêt, pont et animation. |
| `npm run test:ui` | 7 résultats positifs dont la suite parente. Accueil animé et démo dans Chromium, du format 390 × 844 au 1920 × 1080. |
| `npm run test:classroom` | Parcours de deux interfaces dans Chromium, écran synthétique et Live simulé. |
| `npm run test:native` | Deux processus Electron sur Linux. Aide par le bandeau, demande de contrôle refusée, capture réelle d’un bureau virtuel Xvfb 1600 × 1000, réception, modification d’un volume sur un faux Set, arrêt et simulation de verrouillage. Les dialogues Live sont simulés. |
| `npm run test:mobile` après compilation | Deux vues tactiles Chromium 390 × 844 et 1024 × 768 sur HTTPS local avec certificat de test épinglé. Image de test, code à usage unique, refus des commandes en consultation, sélection, accusé de réception, curseur tactile et retrait de l’image. État de séance et commandes simulés côté serveur. |
| `npm run test:packages` | Trois paquets produits sous Linux, contrôles des exécutables, rôles, ressources, archives et empreintes réussis. |
| [Mac ARM64](https://github.com/cianreid29-collab/Studio-Link/actions/runs/49125470339) | Construction sur macOS 15, signature ad hoc vérifiée après extraction, ouverture de l’application et sélection des modes de préparation et manuel. Le ZIP distribué provient de ce test. |
| [Windows](https://github.com/cianreid29-collab/Studio-Link/actions/runs/49125663802) | Empreintes des ZIP, script Élève exécuté deux fois sur le même compte, ouverture des deux exécutables, association avec validation, relance de l’application Élève, nouvelle séance détectée, aucun partage actif, demande d’aide depuis le bandeau, demande de contrôle et refus reçu. |

## À vérifier avant un usage en classe

- Les deux exécutables Windows ont fonctionné sur un seul hôte de test. L’ouverture de session Windows, les stratégies du collège, la disposition multiécran, les réseaux séparés et la charge d’une classe entière restent à tester.
- Le programme Windows n’est pas signé. Le Mac n’a pas de signature Developer ID ni de notarisation Apple. Demander une validation informatique avant diffusion.
- Aucune prise en main clavier/souris n’a été effectuée. **Demander le contrôle** transmet une demande. RustDesk est une application tierce non fournie. Son lancement réel, sa configuration réseau, l’acceptation et la fermeture de l’assistance sont à valider séparément. Il n’existe pas de verrou empêchant l’élève d’arrêter le partage.
- Aucun test sur iPad, téléphone physique, Safari, stylet, Live Lite, Live Suite ou Link Audio. Le certificat HTTPS du service mobile doit être provisionné par l’établissement. L’iPad ne prend pas le contrôle du bureau Windows.
- Les documents de référence absents du dépôt initial et l’absence d’audit indépendant ne permettent pas de certifier la conformité de l’ensemble. Suivre la [fiche d’essai](ESSAI-DEUX-POSTES.md) avec un Set de test et sans données personnelles.
