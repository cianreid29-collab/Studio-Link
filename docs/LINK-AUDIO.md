# Écouter le PC de l’élève depuis le Mac

L’écoute se règle directement dans **Ableton Live 12.4 ou plus récent sur les deux ordinateurs**. Ableton inclut Link Audio dans Live 12 Lite et Suite. Link seul synchronise le tempo et la phase. Pour entendre le mixage, il faut aussi activer Link Audio et choisir une entrée sur le Mac.

> **Confidentialité.** L’appairage et les autorisations de Studio Link ne protègent pas les flux de Live. Avec Link Audio, les autres participants du réseau peuvent sélectionner et enregistrer les pistes qui ont une sortie audio, y compris le mixage principal, sur les deux ordinateurs. Une piste est transmise lorsqu’un participant la reçoit. Un nom de poste ne garantit aucune identité. **Quitter Studio Link ne coupe pas le son.** Pour arrêter, désactiver Link Audio puis Link dans Live sur les deux postes.

Faire le premier essai entre deux personnes informées et d’accord, sur un réseau privé réservé aux deux machines. Si le réseau est partagé avec des tiers, reporter l’essai audio. Utiliser des noms de poste sans nom d’élève et un Set d’essai sans micro ni source privée. Studio Link ne demande aucun accès au micro pour cette écoute. L’application ne peut ni confirmer que quelqu’un écoute ni révoquer l’écoute dans Live. L’élève peut couper la diffusion directement dans son Live à tout moment.

## Préparer Live

1. Vérifier la version dans **À propos de Live** sur chaque poste. Si nécessaire, installer le dernier correctif stable de Live 12 depuis le [compte Ableton](https://www.ableton.com/en/account/) et relancer Live. Ableton propose aux propriétaires d’une ancienne édition Lite la [mise à niveau gratuite vers Live 12 Lite](https://www.ableton.com/en/products/live-lite/). Sauvegarder une copie des Sets avant toute mise à niveau.
2. Sur le PC Windows x64, dans **Réglages → Audio**, choisir **ASIO** et le pilote de l’interface audio. Avec MME/DirectX, Live masque Link. Sur le Mac Apple Silicon, sélectionner la sortie casque dans Core Audio et commencer à faible volume.
3. Relier les deux postes au même routeur. Préférer Ethernet. Un Wi-Fi privé stable fonctionne si la découverte multicast et les communications entre postes sont permises. Éviter les réseaux invités qui isolent les clients.
4. Sur le PC, ouvrir une copie du Set, lancer une boucle et vérifier que le vumètre **Main** réagit. Arrêter la lecture. Sur le Mac, ouvrir un Set vide. Dans **Réglages → Link**, nommer les postes par exemple **PC-01** et **Prof-Mac**. Pour cet essai, laisser **Start Stop Sync** et **Sync to Incoming Audio** désactivés sur les deux.

## Écouter sans enregistrer

1. Activer d’abord **Link** dans la barre de contrôle du PC, puis dans celle du Mac. Le premier participant donne le tempo initial. Chacun peut ensuite le changer pour les deux, y compris au détriment d’une automation de tempo. Utiliser un Set de test.
2. Avec l’accord des deux personnes, sur chaque poste, ouvrir le menu du bouton **Link** et activer **Link Audio**. On peut aussi activer **Audio** dans **Réglages → Link**. Vérifier la présence de l’autre appareil dans **Peers**. En cas de participant inconnu, désactiver immédiatement Link Audio et Link.
3. Sur le Mac, créer une **piste audio** avec **⌘T**. Afficher les entrées/sorties du mixeur. Dans le premier sélecteur **Audio From** (type d’entrée), choisir le participant Link Audio **PC-01**. Dans le second (canal d’entrée), choisir **Main** pour le mix complet, ou la piste convenue.
4. Régler **Monitor** sur **In**, garder la piste désarmée et sa sortie sur **Main**. Ne pas lancer l’enregistrement. Ne jamais renvoyer le Main du Mac vers le PC en sens inverse, afin d’éviter une boucle de retour.
5. Relancer la boucle sur le PC. Vérifier le vumètre de la piste du Mac, puis remonter doucement le niveau du casque. Pour éviter l’écho, baisser le volume physique des enceintes du PC sans couper le signal du Set. Pas besoin de lancer le transport du Mac.

## Couper et vérifier

Sur le PC, **désactiver Link Audio** en laissant la boucle jouer quelques secondes. Le signal reçu sur le Mac doit s’éteindre après vidage du tampon. Sur le Mac, mettre **Monitor** sur **Off** et désactiver Link Audio. Désactiver **Link** des deux côtés pour sortir aussi de la synchronisation. Fermer le Set d’essai sans enregistrer les modifications inutiles. Répéter cette procédure même après une déconnexion, une panne ou la fin de la séance Studio Link.

## Diagnostic

| Symptôme | Vérification |
| --- | --- |
| Link absent | Sur Windows, sélectionner ASIO. Vérifier l’option d’affichage de Link dans les réglages de Live. |
| Tempo synchronisé, option audio absente | Vérifier indépendamment les versions des deux Live. Il faut au moins la version 12.4. |
| Aucun participant audio | Vérifier Link **et** Link Audio, le réseau local de Live sur macOS, les autorisations du pare-feu pour Live sur le réseau privé et la découverte multicast. Un VPN ou l’isolation des postes peut empêcher la découverte. Ne pas désactiver le pare-feu. La connexion Studio Link seule ne valide pas ce trajet. |
| Participant visible, silence | Contrôler successivement le vumètre Main du PC, le participant, le canal Main, le mode In, la piste active, sa sortie et la sortie casque du Mac. |
| Son haché | Passer sur Ethernet. Dans **Réglages → Link**, surveiller le tampon des participants et augmenter progressivement **Latency** sur le Mac. Réduire la charge réseau, par exemple en suspendant le partage d’écran pour isoler le problème. |
| Écho ou décalage avec des clips du Mac | Écouter à un seul endroit. Pour aligner le son reçu avec les clips du Mac, activer **Sync to Incoming Audio** sur le Mac uniquement. Cette option retarde sa lecture. Si les deux postes l’activent, Link Audio ne fonctionne pas correctement. |

## Sources et portée

Vérification documentaire du 13 décembre 2026. **L’essai sonore PC → Mac reste à effectuer** avec les pilotes et le réseau réels. Relever les versions de Live, le type de liaison, la présence du pair, le résultat de l’écoute et celui du test d’arrêt sans enregistrer de contenu sonore.

- [Tableau officiel des éditions, y compris Lite](https://www.ableton.com/en/products/live-lite/features/) et [notes de version de Live 12](https://www.ableton.com/en/release-notes/live-12/) pour la disponibilité de Link Audio et les correctifs.
- [Manuel Live 12, synchronisation et écoute](https://www.ableton.com/en/live-manual/12/synchronizing-with-link-tempo-follower-and-midi/#using-link-audio) pour le routage et le mode In sans armement.
- [FAQ Link Audio](https://help.ableton.com/hc/en-us/articles/25425913328924-Link-Audio-FAQ) pour les flux visibles, la latence, les boucles et le réseau.
- [FAQ Link](https://help.ableton.com/hc/en-us/articles/209776125) pour les pilotes Windows et la synchronisation.
