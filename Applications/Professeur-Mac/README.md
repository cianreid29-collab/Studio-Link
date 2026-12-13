# Studio Link Professeur pour Mac Apple Silicon

**[Préparer la salle et le démarrage automatique](../../docs/SALLE.md)** · **[Installer sur iPad et téléphone](../../docs/MOBILE.md)**

**[Télécharger Studio Link Professeur.app · ZIP pour Mac](https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Mac/Studio-Link-0.1.3-professeur-mac.zip)**

## Installation dans le Finder

1. Télécharger le ZIP ci-dessus. L’archive globale **Code → Download ZIP** sur GitHub peut ne contenir que des pointeurs Git LFS.
2. Dans **Téléchargements**, ouvrir `Studio-Link-0.1.3-professeur-mac.zip` si Safari ne l’a pas déjà décompressé. Le ZIP contient directement **Studio Link Professeur.app**. Le Finder peut masquer l’extension `.app`.
3. Faire glisser **Studio Link Professeur** dans **Applications**. Ouvrir le dossier avec **⇧⌘A** depuis le Finder, puis ouvrir l’application.
4. Choisir **Explorer la démo** ou **Créer une séance**. Autoriser l’accès au réseau local pour une séance avec un PC élève.

Mac Apple Silicon (M1 ou plus récent), macOS 13 minimum. Node.js, Terminal et Ableton Live ne sont pas nécessaires pour ouvrir l’accueil.

## Sécurité du premier lancement

Cette version de test a une signature ad hoc. Elle n’est pas signée avec un certificat Developer ID et n’a pas été notariée par Apple. macOS peut bloquer son ouverture après téléchargement. Vérifier la provenance et [l’empreinte SHA-256](../SHA256SUMS.txt). Si l’ouverture reste bloquée, suivre les règles de votre établissement et consulter la [documentation Apple sur les alertes d’ouverture](https://support.apple.com/fr-fr/102445). Ne désactivez pas les protections du Mac.

## Pour le développement uniquement

Le fichier `Studio-Link-0.1.3-sources.zip` contient le code source. Le sous-dossier `Verification` conserve l’ancien assemblage technique sous Linux. Pour reconstruire l’application, suivre [le guide de construction](../../docs/PACKAGING.md) avec le code à jour de la branche `dev`.
