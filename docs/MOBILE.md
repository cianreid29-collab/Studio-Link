# Studio Link sur iPad et téléphone · 0.1.3

L’application web s’ajoute à l’écran d’accueil. Le Mac ou PC professeur reste allumé avec la salle ouverte. L’iPad et le téléphone peuvent consulter deux postes différents en même temps. Prévenir les élèves et utiliser uniquement des appareils autorisés et verrouillables. Un compteur côté élève signale les appareils mobiles associés.

## Première installation

Le service informatique doit d’abord préparer le certificat décrit plus bas. Utiliser la version 0.1.3 sur tous les postes.

1. Sur le professeur, ouvrir une séance. Dans la barre latérale, choisir **Tablette et téléphone → Code commandes**. Garder cette fenêtre privée et hors vidéoprojecteur.
2. Sur l’iPad, ouvrir dans Safari l’adresse HTTPS affichée, port compris. En cas d’alerte de certificat, arrêter et contacter le service informatique.
3. Avant de saisir un code, toucher **Partager → Sur l’écran d’accueil** et confirmer **Ajouter**. Si proposé, activer **Ouvrir comme app web**. Sur Android dans Chrome, utiliser le menu **Ajouter à l’écran d’accueil**.
4. Ouvrir la nouvelle icône. Saisir le code mobile du professeur et toucher **Se connecter**. Si le code a expiré, en créer un nouveau. Ne pas utiliser le code destiné aux PC élèves.
5. Pour le téléphone, générer maintenant un **Code consultation** et répéter la procédure. Chaque nouveau code remplace le précédent code non utilisé. Validité de deux minutes pour un appareil.

## Pendant le cours

- Toucher le nom d’un poste pour voir son écran partagé et ses pistes. L’affichage est une suite d’images, environ trois par seconde au mieux. Le son reste dans Live. Le mode consultation ne change pas la sélection sur le Mac.
- En mode commandes, le choix du poste ouvre aussi sa fiche sur le Mac. **Accuser réception** répond à la demande d’aide. Si l’élève autorise les volumes, glisser un curseur et relâcher. Si la sélection a changé sur le Mac, retoucher le nom du poste.
- Utiliser le doigt ou un stylet capacitif reconnu par la tablette comme un doigt. Aucun Apple Pencil requis. La pression, le rejet de paume et les stylets actifs dépendent du matériel. L’image du PC est en lecture seule. La tablette ne pilote ni la souris ni le clavier Windows.
- **Quitter** déconnecte l’appareil. Le passage en arrière-plan efface la vue et tente de libérer l’accès. Pour reprendre, générer un nouveau code. Si un appareil a perdu le réseau et occupe encore une place, choisir **Mobiles → Couper les accès** puis réassocier les appareils. Cette commande coupe le serveur HTTPS. La fin de séance le coupe aussi.
- Au prochain cours, rouvrir le service mobile depuis le professeur et utiliser l’icône existante. Il n’y a pas de mode hors ligne.

## Note pour le service informatique

Prévoir une adresse IPv4 privée stable du professeur et l’accès TCP 47383 depuis les seuls appareils autorisés du réseau local. Aucun port Internet. Le professeur doit choisir cette adresse pour sa salle. Si elle change, le certificat et le raccourci doivent suivre.

Fournir un certificat serveur TLS reconnu par les appareils gérés, avec cette IPv4 en **SAN de type IP**. Déposer la chaîne PEM dans `mobile.crt` et la clé privée PEM correspondante dans `mobile.key` dans le profil professeur après le premier démarrage.

- macOS · `~/Library/Application Support/studio-link-teacher/`
- Windows · `%APPDATA%\studio-link-teacher\`

Le processus lit la clé sans dialogue de mot de passe. Réserver la lecture au seul compte professeur, sur stockage local sécurisé, hors synchronisation. Ne jamais copier la clé vers les tablettes ni dans Git. Si la politique interdit cette configuration, garder le service désactivé. Ne jamais contourner un avertissement TLS.

Le service optionnel exige TLS 1.3. Les codes sont porteurs de droits, à communiquer uniquement au professeur. Deux jetons maximum, en mémoire. Aucun cache applicatif ni stockage persistant des images. Les systèmes et navigateurs peuvent conserver des aperçus. Les commandes acceptées se limitent à la sélection, l’accusé de réception et au volume, soumis aux contrôles de la séance. Vérifier la déconnexion et le retrait des droits sur un poste pilote.
