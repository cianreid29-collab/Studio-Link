# Préparer une salle de musique · 0.1.4

[Les trois téléchargements](../Applications/) · [iPad et téléphone](MOBILE.md)

## Une fois, avant le premier cours

Commencer avec un seul PC. Installer la même version des deux côtés. Avant de déplacer une ancienne édition Élève, désactiver son démarrage automatique, puis la quitter.

1. **Sur le Mac**, ouvrir Studio Link Professeur, choisir **Créer une séance → Accès des postes → Préparer la salle**. Choisir le réseau du collège et ouvrir la salle.
2. **Sur le PC**, ouvrir Studio Link Élève. Dans **Réglages**, activer **Agent élève au démarrage**. Pour voir l’écran et recevoir les demandes d’aide, cela suffit côté réglages.
3. Toujours sur le PC, choisir **Rejoindre une séance**. Vérifier le nom proposé à partir du compte associé ou du nom Windows. Le remplacer si nécessaire par un nom unique et non nominatif comme **PC 01**, saisir l’adresse et le code affichés sur le Mac. Dans **Prochaines séances**, choisir **Associer ce poste à ce professeur**. Cliquer sur **Demander l’accès**.
4. Sur le Mac, vérifier le poste et cliquer sur **Admettre**. Vérifier **Association enregistrée** sur le PC. Pour le suivant, utiliser **Inviter un poste** et le nouveau code. Réutiliser un nom remplace son association.
5. Terminer la séance, puis tester une nouvelle ouverture après redémarrage de l’application Élève.

**Seulement pour voir les pistes et régler les volumes** · Ouvrir Live une première fois, le quitter, puis dans Studio Link Élève choisir **Réglages → Installation rapide**. Relancer Live. Dans **Réglages → Tempo & MIDI** ou **Link, Tempo & MIDI**, choisir **StudioLink** sur une ligne libre de **Surface de contrôle**. Laisser entrée et sortie sur **Aucune**. Si la bibliothèque est personnalisée, suivre le [guide manuel](BRIDGE.md). [Link Audio](LINK-AUDIO.md) se configure séparément.

## À chaque cours

Sur le Mac, choisir **Créer une séance**, nommer le cours et garder **Postes associés**. Ouvrir la salle. Les profils déjà préparés sur le même réseau la rejoignent, même après l’ouverture. Il existe une liste par profil professeur. Le nom du cours ne filtre pas les élèves. Pour limiter les entrées, choisir **Code uniquement**.

L’élève retrouve **Options pour Studio Link** en bas à droite, même sans partage. **Aide** signale le poste au professeur. Pour montrer son écran, ouvrir le bandeau, choisir **Partager mon écran…**, puis confirmer l’écran. **Arrêter** reste disponible et coupe les partages Studio Link. L’association ne donne aucun droit de capture ou de modification automatique. Il n’y a pas d’enregistrement.

Si le poste manque, utiliser **Inviter un poste**, puis l’adresse et le code comme lors du premier essai, sans refaire l’association. **Oublier** sur l’accueil retire l’association de ce profil élève ou toutes les associations côté professeur.

## Assistance au clavier et à la souris

Facultative, séparée de Studio Link. Le service informatique doit valider et installer RustDesk sur les deux postes et le configurer pour les connexions directes sur le réseau local uniquement, avec approbation par clic à chaque fois. Aucun accès permanent. Studio Link ne configure ni ne vérifie la politique réseau de RustDesk. Emplacements attendus dans cette version : `/Applications/RustDesk.app` et `C:\Program Files\RustDesk\rustdesk.exe`.

1. Sur le Mac, ouvrir la fiche du PC et cliquer sur **Demander le contrôle**. L’élève peut refuser. Le libellé « M. Reid » n’authentifie personne. Confirmer verbalement la demande ensemble.
2. Dans le bandeau Élève, choisir **Assistance avec M. Reid…**, puis confirmer l’ouverture de RustDesk. L’image et Live s’arrêtent pour protéger les informations affichées par RustDesk. Le poste reste dans la salle et le bouton Aide reste disponible. Ne communiquer aucun mot de passe.
3. Sur la fiche professeur, cliquer sur **Connecter RustDesk** dans la minute qui suit, vérifier le poste et confirmer. Studio Link fournit son adresse IP privée à RustDesk automatiquement. L’élève doit encore accepter dans RustDesk. L’état affiché dans Studio Link indique seulement le lancement du logiciel.
4. **Couper la connexion dans RustDesk** dès la fin de l’intervention. Arrêter Studio Link, fermer la séance ou verrouiller Windows ne garantit pas la fin de cette assistance externe. Sur le Mac, revenir à Studio Link puis choisir **Retour à la salle**. Pour retrouver l’image, l’élève doit partager son écran à nouveau. Sans RustDesk, la consultation et l’aide restent disponibles.

**Si le poste semble déconnecté**, envoyer une demande d’aide depuis le PC. Si elle arrive, la séance fonctionne. Si le PC disparaît de la mosaïque, relever le message sur les deux postes et vérifier le réseau. L’expiration de l’invitation Studio Link au bout de 60 secondes et son retrait ne ferment pas une connexion RustDesk en cours.

## Déploiement informatique

Le ZIP Élève et [Installer-Eleve.ps1](../Applications/Eleve-Windows/Installer-Eleve.ps1) peuvent être diffusés ensemble par l’outil de gestion du collège. Utiliser le contexte utilisateur, sans élévation. Dans le dossier des deux fichiers, lancer `./Installer-Eleve.ps1` avec PowerShell si la politique de l’établissement l’autorise. Le script contrôle le SHA-256 avant extraction, installe dans `%LOCALAPPDATA%\StudioLink\Eleve-0.1.4` et crée le raccourci du menu Démarrer. Il ne modifie ni les protections Windows ni les préférences Live.

Pour distribuer le script seul, utiliser `./Installer-Eleve.ps1 -Telecharger`. Le script récupère le ZIP Élève depuis GitHub et contrôle son empreinte avant extraction. Pour une salle entière, privilégier la distribution du ZIP local pour éviter les téléchargements répétés. Le service informatique peut regrouper Studio Link et [RustDesk officiel](https://rustdesk.com/) dans une même tâche de déploiement. RustDesk reste à installer et à configurer séparément.

Le démarrage, l’association et le pont sont propres au **profil Windows**. Si chaque élève change de compte ou si les profils sont effacés chaque soir, cette préparation ne vaut pas pour toute la machine. Ne jamais cloner les clés. Un profil élève est lié à un seul professeur. Le déploiement du logiciel peut être centralisé, l’association reste individuelle.

Le réseau de confiance doit permettre la diffusion UDP 47382 du professeur vers les élèves et les connexions TCP 47381 des élèves vers le professeur. En cas de filtrage de la diffusion, tester l’adresse et le code. Respecter les restrictions de l’établissement et effectuer un essai encadré avant déploiement.
