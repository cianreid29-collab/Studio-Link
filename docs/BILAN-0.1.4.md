# Studio Link 0.1.4 · Bilan d’essai

[Applications](../Applications/) · [Essai en salle](SALLE.md) · [iPad et téléphone](MOBILE.md)

## Ce qui change

- La fiche professeur distingue le poste connecté dont le partage a été arrêté pour RustDesk d’un départ de la salle. Lors d’une déconnexion, elle relaie le motif disponible.
- L’ouverture de RustDesk reste une décision locale. Une invitation acceptée rend **Connecter RustDesk** disponible pendant une minute. L’adresse IP privée provient de la connexion du poste sélectionné. Studio Link demande une approbation à RustDesk et ne fournit aucun mot de passe. Une invitation refusée s’efface après quinze secondes.
- Au démarrage Windows, l’association automatique conserve le bandeau visible sans ramener la fenêtre principale au premier plan. Lors de la première association, vérifier le nom proposé à partir du nom de la machine.
- Le script de déploiement Windows peut utiliser une archive locale ou télécharger l’édition Élève avec l’option `-Telecharger`. Il vérifie l’empreinte avant extraction.

## Vérifications

- Compilation de production et vérification TypeScript réussies. Les 35 tests automatisés sont passés. La simulation d’acceptation sur une vraie connexion TLS locale a conservé le même poste, la sélection, la demande d’aide, sa réponse et la possibilité de partager l’écran à nouveau. Le test de sélection de la cible refuse les adresses hors réseau privé, les paramètres invalides et les postes sans accord.
- Deux processus Electron sous Linux, capture d’un écran virtuel Xvfb 1600 × 1000, refus de contrôle, demande d’aide, arrêt depuis le bandeau et verrouillage simulé. Le Set et les dialogues de Live sont simulés.
- Deux interfaces Chromium avec image synthétique et pont Python de test. Vérification mobile avec deux vues Chromium tactiles et un certificat HTTPS de test.
- [Construction et ouverture du ZIP Mac ARM64](https://github.com/cianreid29-collab/Studio-Link/actions/runs/50503454136) sur macOS 15 et contrôle de la signature ad hoc.
- [Test des exécutables Windows](https://github.com/cianreid29-collab/Studio-Link/actions/runs/50503735940) sur un même hôte de test. Le scénario vérifie l’installation avec le ZIP local, l’association initiale, la réouverture de l’édition Élève, la détection d’une nouvelle séance, la demande d’aide, le refus et l’accusé de réception.

## Limites

Aucune déconnexion complète reproduite sur le banc de test. L’arrêt de l’image et du partage du Set avant l’ouverture de RustDesk est volontaire. Une nouvelle autorisation est nécessaire pour les reprendre.

L’assistance reste externe. Le lancement et la connexion de RustDesk entre deux machines réelles, les réglages de sécurité de RustDesk, le démarrage de session Windows, le téléchargement PowerShell, le réseau du collège, Live, Link Audio et Safari sur iPad restent à vérifier. La commande de lancement dépend de la version de RustDesk. Son ouverture ne prouve pas qu’une prise en main a été acceptée. Fermer impérativement la connexion dans RustDesk.

Les exécutables Windows sont non signés et le Mac n’est pas notarié. Les références manquantes du kit initial et l’absence d’audit indépendant empêchent de certifier la conformité de l’ensemble.
