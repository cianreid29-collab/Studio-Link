# Relier Live au poste élève

Seule l’application **Studio Link Élève** pour Windows x64 inclut le *Remote Script* **StudioLink**. Installer ce script dans Live sur le PC élève. **Studio Link Professeur** reçoit les données via la séance, sur Mac comme sur Windows. L’écoute dans Live Suite suit la [procédure Link Audio](LINK-AUDIO.md), indépendante des permissions de ce pont.

Le pont cible **Live 12 Lite ou Suite**, avec le Python intégré à Live. Aucun Python système, périphérique MIDI virtuel ou Max for Live n’est requis pour l’utiliser. Prévoir Live 12.4 ou ultérieur sur les deux postes pour Link Audio. Le chargement du script par ces éditions de Live, le rythme des mises à jour et l’action sur un vrai fader restent à valider sur matériel.

## Passer de la 0.1.0 à la 0.1.1

Si le pont est déjà installé, désactiver le démarrage automatique dans l’ancienne application s’il était actif. Dans ses réglages, utiliser **Oublier la clé** pour retirer sa copie locale, puis quitter l’application et Live. Cette action laisse le pont et sa clé dans la bibliothèque de Live.

Ouvrir **Studio Link Élève → Réglages → Installer le pont** et sélectionner le même dossier **Remote Scripts**. Le nouveau profil `studio-link-student` n’importe aucune donnée de l’ancien profil. Si les deux scripts sont identiques aux fichiers fournis et que le dossier et la clé sont valides, le programme réutilise la clé existante. En cas de conflit, suivre la ligne **Installation différente détectée** du tableau de dépannage. Relancer Live et vérifier qu’une seule ligne de surface de contrôle utilise StudioLink.

## Installation rapide en 0.1.4

1. Ouvrir Live une fois pour initialiser la bibliothèque, puis le fermer.
2. Sur le PC, ouvrir **Studio Link Élève → Réglages → Installation rapide**. Cette option recherche la bibliothèque locale par défaut et prépare le dossier Remote Scripts. Si elle est absente, déplacée ou synchronisée, suivre la méthode manuelle avec un emplacement privé.
3. Relancer Live. Dans **Réglages → Tempo & MIDI** ou **Link, Tempo & MIDI**, choisir **StudioLink** comme **Surface de contrôle**. Laisser **Entrée** et **Sortie** sur **Aucune**.

## Première installation manuelle

1. Dans Live, repérer l’emplacement réel de la **Bibliothèque utilisateur** dans les réglages de bibliothèque. Enregistrer ses projets et fermer Live.
2. Dans cette bibliothèque, créer le dossier **Remote Scripts** s’il manque. Choisir un emplacement privé, local, non synchronisé. Vérifier notamment si *Documents* est redirigé vers OneDrive. Une clé individuelle sera écrite dans ce dossier. Ne jamais synchroniser, envoyer ou versionner cette clé.
3. Dans **Studio Link Élève → Réglages → Installer le pont**, sélectionner précisément **Remote Scripts**. Autoriser uniquement cet emplacement. La copie inclut les deux scripts Python. La clé de 32 octets est créée sur la machine. Une copie manuelle du code seul ne suffit pas.
4. Relancer Live. Ouvrir les réglages avec **Ctrl + ,**, puis **Tempo & MIDI**, ou **Link, Tempo & MIDI** selon la version. Dans une ligne libre de la colonne **Surface de contrôle**, choisir **StudioLink**. Laisser **Entrée** et **Sortie** sur **Aucune** (*None*). Garder les autres contrôleurs inchangés. Activer StudioLink sur une seule ligne.
5. Le message attendu dans la barre d’état de Live est « Studio Link | Pont local prêt. ». Rejoindre la séance et autoriser la lecture de Live. C’est l’apparition des pistes du bon Set sur le Mac qui confirme la liaison de bout en bout.

Sous Windows, le chemin par défaut est généralement `%USERPROFILE%\Documents\Ableton\User Library\Remote Scripts`.

Le dossier résultant doit contenir exactement cette arborescence avant le premier démarrage de Live.

```text
Remote Scripts/
└── StudioLink/
    ├── __init__.py
    ├── server.py
    └── studio-link.key
```

## Essai à deux postes

- Utiliser une **copie** d’un Set simple. Préparer une piste audio identifiable, avec une sortie audio, sans gel ni automation de volume. Arrêter tout enregistrement. Baisser le niveau physique d’écoute.
- Avant d’autoriser Live sur le PC, vérifier que le Mac ne reçoit aucune piste. Activer la lecture seule et comparer le nom du Set, le tempo, la lecture et les pistes. Bouger un fader sur le PC et vérifier le retour sur le Mac. La modification depuis le Mac doit rester impossible.
- Accorder séparément l’autorisation temporaire de modifier les volumes. Sur la fiche de ce poste côté professeur, **baisser légèrement** le fader choisi. Vérifier dans Live sur le PC que seule la bonne piste a changé. La valeur indique la position normalisée du fader. **50 % ne signifie pas −6 dB**.
- Retirer l’autorisation d’écriture côté élève. Vérifier que la lecture revient seule, puis retirer aussi le partage Live. Vérifier que le Mac n’a plus les données du Set. Une commande déjà effectuée dans Live reste appliquée. Fermer la copie sans l’enregistrer si nécessaire.
- Terminer la séance et couper séparément **Link Audio** et **Link** dans Live sur les deux machines.

## Périmètre et sécurité

Le script attend une connexion sur **127.0.0.1 TCP 39171** dès son chargement. Aucune règle entrante LAN n’est nécessaire pour ce port. L’agent Studio Link du PC décide de l’accès du professeur. Il doit garder la clé locale secrète et vérifier la séance, l’autorisation de lecture et les droits d’écriture à chaque commande. Le script local authentifie l’agent. Il ne voit ni la personne ni son autorisation dans l’interface.

- Authentification mutuelle HMAC-SHA-256 avec deux aléas de 32 octets par connexion. Aucun accès au Set avant authentification. Une seule connexion, délai de 3 secondes pour s’authentifier et de 6 secondes sans message ensuite. Le protocole local n’est pas chiffré. Un programme local capable de lire la clé peut agir comme l’agent, d’où la nécessité de protéger le compte du poste et le dossier.
- Interrogation non bloquante dans `update_display` sur le thread Live, sans thread de fond. Les instantanés sont espacés d’au moins 500 ms. Une surcharge, un chargement ou une boîte de dialogue bloquante dans Live peuvent interrompre les mises à jour.
- Le pont expose le titre sans chemin, le tempo, l’état de lecture et les 64 premières pistes de `Song.tracks`, hors retours et Main. Pour chaque piste sont transmis un identifiant éphémère, le nom, la couleur, le volume, le panoramique, les états mute et solo et la disponibilité du fader. Les noms peuvent contenir des informations personnelles. Les anonymiser avant l’essai.
- Seule l’écriture de volume normalisée entre 0 et 1 est admise. Une piste gelée, sans sortie audio, un fader désactivé, automatisé ou à automation remplacée, ainsi que l’enregistrement Session ou Arrangement bloquent la modification. Les contrôles sont répétés au moment de l’écriture. Une piste déplacée ou remplacée invalide son ancien identifiant. Après un premier instantané, une déconnexion du pont ou un changement d’objet Set interrompt la lecture et la modification. Une nouvelle autorisation est nécessaire. Le partage d’écran reste indépendant.
- Chaque commande doit avoir une séquence croissante et un horodatage local à deux secondes près. Limite de 10 écritures par seconde avec une rafale initiale de 3. La réponse est contrôlée par relecture du paramètre. Le protocole ne propose ni accès aux fichiers du Set ni pilotage du transport, du clavier ou de la souris. Le script ne transporte aucun son, ne journalise pas les données et ne capture pas l’écran.

## Dépannage et retrait

| Symptôme | Action |
| --- | --- |
| StudioLink absent de la liste | Confirmer la bibliothèque utilisée, l’orthographe et l’absence de sous-dossier en double. Quitter entièrement Live puis relancer. Ne pas utiliser le dossier « User Remote Scripts » des préférences. |
| Clé ou port refusé | Vérifier qu’aucune autre instance de Live ou seconde ligne StudioLink n’utilise le port. Réinstaller depuis le même profil Studio Link. Garder la clé privée. |
| Pistes indisponibles | Vérifier séance, permission de lecture, surface sélectionnée et disponibilité de Live. Attendre la fin du chargement. Relever les versions de Live et du système. Ne pas joindre de Set, clé ou journal complet à un rapport. |
| Fader bloqué | Vérifier les droits temporaires, la sortie audio, le gel, l’automation et l’enregistrement. Après une réorganisation des pistes, attendre le prochain retour d’état. |
| Installation différente détectée | L’installateur refuse d’écraser des scripts modifiés. Fermer Live. Déplacer uniquement l’ancienne copie de **StudioLink** hors de *Remote Scripts* vers un emplacement privé, puis relancer l’installation pour générer une nouvelle clé. |

Pour désinstaller, arrêter le partage et utiliser **Réglages → Oublier la clé** dans Studio Link Élève. Dans Live, remettre **Surface de contrôle** sur **Aucune**, fermer Live et retirer uniquement le sous-dossier `Remote Scripts/StudioLink` avec sa clé. Ne pas toucher aux autres scripts. Le retrait du pont ne désactive pas Link Audio.

## Validation logicielle

Depuis la racine du projet, avec Python 3 disponible pour les tests uniquement, exécuter `python3 -B -m unittest discover -s bridge/tests -v` ou `py -3 -B -m unittest discover -s bridge/tests -v` sous Windows. Les tests emploient des sockets TCP locales réelles sur des ports éphémères. Les objets de Live sont des doublures explicites. Le programme `bridge/tests/fake_host.py` est une fixture d’intégration réservée aux tests du client TypeScript. Il n’est pas à installer dans Live.

### Références

- [Installation officielle de scripts tiers](https://help.ableton.com/hc/fr-fr/articles/209072009-Installer-des-scripts-distants-tiers) et [réglages MIDI de Live 12](https://www.ableton.com/en/live-manual/12/first-steps/). Ableton ne fournit pas d’assistance pour les scripts tiers.
- Modèle d’objets de Live documenté par Cycling ’74 pour [Song](https://docs.cycling74.com/apiref/lom/song/), [Track](https://docs.cycling74.com/apiref/lom/track/), [MixerDevice](https://docs.cycling74.com/apiref/lom/mixerdevice/) et [DeviceParameter](https://docs.cycling74.com/apiref/lom/deviceparameter/).
- Les [annotations communautaires de l’API Python 12.3.6](https://pypi.org/project/ableton-live-stubs/12.3.6.post8/) ont servi à recouper les attributs du modèle. Elles ne sont ni installées ni distribuées. L’API Python embarquée, dont `ableton.v2`, reste susceptible de changer.
