# Studio Link Professeur · Mac Apple Silicon

**[Télécharger les sources 0.1.1 et les guides](https://raw.githubusercontent.com/cianreid29-collab/Studio-Link/dev/Applications/Professeur-Mac/Studio-Link-0.1.1-sources.zip)**

1. Installer [Node.js 24 LTS](https://nodejs.org/) pour macOS ARM64 sur un Mac Apple Silicon sous macOS 13 ou ultérieur.
2. Décompresser le ZIP. Dans le Finder, ouvrir un terminal dans le dossier contenant `package.json`.
3. Exécuter les deux commandes suivantes pour un premier lancement.

```sh
npm ci --ignore-scripts
npm run start:teacher
```

Pour obtenir **Studio Link Professeur.app**, quitter la fenêtre de test, puis exécuter dans le même dossier la commande suivante.

```sh
npm run pack:teacher:mac
```

L’application se trouve dans `release/Studio Link Professeur-darwin-arm64/`. Sa signature locale est vérifiée pendant la construction. Voir le [guide de construction](../../docs/PACKAGING.md).

Le sous-dossier `Verification` contient uniquement l’assemblage macOS produit sous Linux pour vérifier les fichiers. Il lui manque la signature locale complète. Utiliser les sources ci-dessus pour l’essai sur Mac.
