# Appairer le PC et le Mac sur le réseau local

## Premier essai à domicile

Utilisez **Studio Link Professeur** sur le Mac Apple Silicon et **Studio Link Élève** sur le PC Windows x64, tous deux en version 0.1.3. Le rôle ne se choisit plus dans l’application. Si le professeur utilise un PC Windows x64, installez-y l’édition Professeur et remplacez l’adresse du Mac par celle de ce PC pour toutes les étapes.

1. Reliez les deux machines au même réseau privé de confiance. Évitez les réseaux invités qui isolent les appareils. Fermez les fenêtres contenant des informations personnelles avant de partager un écran.
2. Sur le Mac professeur, ouvrez une séance en choisissant l’adresse IPv4 de l’interface Wi-Fi ou Ethernet reliée au PC. Si macOS demande l’accès au réseau local, autorisez Studio Link Professeur sur ce réseau. La réception des images du PC ne nécessite aucune permission de capture sur le Mac.
3. Communiquez directement à l’élève l’adresse du Mac et le code affiché. Gardez le code privé. Il est valable cinq minutes et pour une seule tentative correctement authentifiée. Il change dès que la preuve de l’élève est validée, avant la décision du professeur.
4. Sur le PC, indiquez un nom de poste non nominatif, l’adresse IPv4 du Mac et les 16 caractères du code. Majuscules et minuscules sont acceptées. Espaces et tirets sont facultatifs. Les caractères 0, 1, I et O sont exclus.
5. Sur le Mac, vérifiez avec l’élève le nom du poste et l’adresse du PC. Acceptez uniquement la demande attendue dans les 60 secondes. En cas de doute, refusez la demande et renouvelez le code.
6. Sur le PC, vérifiez que les partages sont désactivés à l’entrée. Essayez d’abord la demande d’aide. Autorisez ensuite chaque partage voulu depuis le PC. Vous pouvez quitter la séance à tout moment. En mode manuel, une nouvelle connexion exige un nouveau code. Dans tous les modes, les partages exigent de nouvelles autorisations.

Pour chaque autre poste, recommencez avec le code en cours. Renouveler le code prévient de nouvelles demandes avec l’ancien code. Les demandes déjà authentifiées et les connexions acceptées restent valides. Refusez ou retirez séparément tout poste indésirable, ou fermez la séance.

## Détection facultative

Lors de la [préparation](SALLE.md), les deux profils conservent une clé individuelle dérivée de la connexion TLS authentifiée, chiffrée avec safeStorage. En mode associé, le professeur diffuse sur UDP 47382 toutes les quatre secondes une annonce par association, sans nom. Le poste vérifie la preuve HMAC et l’adresse source puis utilise un secret lié à la nouvelle séance pour la connexion TLS. La première association exige toujours une admission. En cas de perte du profil, refaire la préparation. Les horaires et le nombre d’annonces restent observables.

Le [service mobile](MOBILE.md) utilise séparément HTTPS sur TCP 47383. Il est désactivé au démarrage. L’assistance RustDesk, si autorisée, a ses propres règles réseau et doit être arrêtée séparément.

## Diagnostic

| Symptôme | Vérification |
| --- | --- |
| L’application propose de rejoindre au lieu de créer une séance, ou inversement | Vérifiez le nom du programme et [lancez l’édition correspondant au poste](../README.md). |
| Aucune adresse proposée | Vérifiez la connexion IPv4. Les adresses acceptées appartiennent à `10.0.0.0/8`, `172.16.0.0/12` ou `192.168.0.0/16`. La boucle locale `127.0.0.1` est réservée aux essais sur une seule machine. |
| Le PC ne rejoint pas la séance | Vérifiez que le Mac héberge toujours la salle et que le PC utilise l’adresse de cette interface. Sur le Mac, vérifiez les autorisations relatives au réseau local et aux connexions entrantes de l’application. Le PC ouvre la connexion vers le port TCP 47381 du Mac. |
| Plusieurs adresses possibles | Choisissez le réseau domestique. Une interface VPN ou virtuelle peut aussi avoir une IPv4 privée. L’application ne choisit pas le chemin réseau à votre place. |
| Le code a changé | Utilisez le dernier code affiché. Un code consommé reste inutilisable après refus, annulation ou expiration de la demande. |
| L’image disparaît ou reste indisponible | Vérifiez le partage sur le PC et ses autorisations système. Une connexion lente peut faire sauter des images. Une perte de connexion met fin à la séance du poste. |
| La connexion fonctionne mais Live reste indisponible | Consultez [le guide du pont Live](BRIDGE.md). Le pont écoute exclusivement sur la boucle locale du poste élève. |
| L’image et les commandes fonctionnent mais aucun son ne passe | Configurez et arrêtez [Link Audio](LINK-AUDIO.md) directement dans Live. Ce flux indépendant ne bénéficie pas du chiffrement, de l’admission ou de l’arrêt de Studio Link. |

N’ouvrez aucun port sur le routeur et ne désactivez pas le pare-feu. Un filtrage par adresse privée ne garantit pas la proximité physique. Le routage, les VPN et les redirections peuvent exposer des hôtes privés. Limitez les essais au réseau domestique maîtrisé. Une personne qui possède le code peut se présenter sous un nom arbitraire ou se faire passer pour le professeur. En cas de divulgation, fermez la salle et recréez une invitation par un canal de confiance.

## Propriétés du transport

- Le professeur ouvre un serveur sur une seule IPv4 locale. Le client accepte une adresse numérique privée, sans résolution de nom. Aucun serveur relais. Le mode manuel fonctionne sans découverte.
- Chaque ouverture génère en mémoire une clé EC P-256 et un certificat autosigné SHA-256. Seul TLS 1.3 est accepté. Le certificat n’est rattaché à aucune autorité publique et n’est pas installé dans le système.
- L’authentification mutuelle repose sur le code aléatoire de 80 bits. Chaque extrémité vérifie une preuve HMAC-SHA-256 calculée avec ce code et 32 octets de matériau exporté par TLS. Les libellés des deux rôles sont distincts et incluent la version du protocole. Une preuve copiée vers un autre canal TLS ne correspond plus. Le code lui-même ne passe pas sur le réseau. Une extrémité malveillante peut tenter des essais hors ligne sur une preuve. Il est important de conserver la génération aléatoire intégrale.
- L’élève n’envoie le nom de poste qu’après vérification de la preuve du professeur. Les données applicatives sont bloquées jusqu’à acceptation. Aucun droit de partage ne reprend automatiquement.
- Les délais de négociation TLS et d’authentification applicative sont respectivement de 8 et 10 secondes côté serveur. Les deux postes envoient un signal de présence toutes les 3 secondes après admission. L’absence de signal pendant 10 secondes déclenche la fermeture lors du contrôle suivant. Le contrôle périodique s’exécute toutes les 500 ms lorsque la boucle d’événements est disponible.
- Chaque trame contient un type sur un octet puis une longueur non signée sur quatre octets en ordre réseau. La direction, l’état, la taille et le débit sont vérifiés avant allocation du corps. JSON UTF-8 est limité à 512 Kio par trame. Les JPEG, uniquement de l’élève vers le professeur, sont limités à 2 Mio, 3 840 pixels par côté et 8 294 400 pixels au total. L’analyse des en-têtes borne les dimensions, le décodage reste confié à Chromium.
- Chaque connexion dispose de plafonds de réception de 150 trames, 4 Mio de JSON, 20 images et 24 Mio de JPEG par seconde, avec une réserve initiale d’une seconde. En cas de saturation du tampon d’écriture, l’émetteur abandonne les images en excès. Un dépassement de débit à la réception ferme la connexion. Le serveur limite les connexions TCP simultanées à 24, y compris les négociations en attente.
- Les adresses IP, horaires et volumes de trafic restent observables sur le réseau. L’application ne peut empêcher un destinataire autorisé de conserver ce qu’il voit. Le dispositif suppose des machines de confiance. Il ne garantit pas la disponibilité face à un déni de service. Ce protocole applicatif n’a pas fait l’objet d’un audit cryptographique indépendant.

## Reproduire les vérifications

Après `npm ci --ignore-scripts`, exécutez depuis la racine du dépôt la commande suivante.

```sh
npx --no-install tsx --test tests/lan.test.ts
```

La suite ouvre de vraies connexions TCP et TLS sur la boucle locale. Elle couvre notamment l’admission de 16 postes avec de petits messages, la rotation du code, deux tentatives simultanées, le rejet des preuves rejouées ou réfléchies, les trames incorrectes et la saturation du tampon. Les tests de délais applicatifs avancent l’horloge du processus. Les images sont synthétiques. Ces contrôles ne mesurent ni la capacité réelle d’un réseau scolaire ni la charge de décodage de 16 écrans.

La procédure de validation physique doit encore confirmer le trajet Mac–PC, l’affichage du véritable écran, la révocation locale, les commandes dans Live et les effets d’une interruption Wi-Fi. Après coupure, contrôlez la disparition du poste et l’arrêt des partages. Rétablissez le réseau et vérifiez qu’aucun partage ne reprend sans intervention sur les deux ordinateurs.
