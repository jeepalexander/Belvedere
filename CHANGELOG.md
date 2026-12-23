# Changelog - Belvédère

Format basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/), versions selon [Semantic Versioning](https://semver.org/lang/fr/).

---

## [0.7.35] - 2026-12-23
### Vue caméra : effet givré et icônes noires (co-auteur : Claude)
- Boutons de la vue caméra : icônes noires simples sur rond blanc ; bouton activé (jumelles, caméra avant, tracé GPX, cadenas ouvert) = rond noir cerclé de blanc.
- Effet givré : le paysage se floute de plus en plus vers les boutons (en bas, ou à droite téléphone couché) ; les noms des sommets, la crête et le tracé restent nets. Une seule couche de flou en mode sobre.
- Cadenas ouvert : les autres boutons disparaissent, il reste le cadenas, les flèches et le réglage du champ.
- Données : pastille verte quand tout est prêt, orange sinon ; pastille bleue quand une mise à jour attend.

---

## [0.7.34] - 2026-12-17
### Sommets qui suivent tes déplacements (co-auteur : Claude)
- Le relief suivait déjà ta position, mais les sommets n'étaient chargés qu'au lancement. Maintenant, quand il reste moins de 45 km de zone chargée devant toi, les sommets du nouveau secteur (60 km autour) sont demandés en arrière-plan, une seule fois.
- Sans réseau ou serveur occupé : nouvel essai 10 minutes plus tard, rien ne bloque la vue.

---

## [0.7.33] - 2026-12-17
### Démonstration : caméra avant (co-auteur : Claude)
- Le bouton caméra avant/arrière montre en démo le relief derrière soi (silhouette du vrai relief, sommets alignés), au lieu de laisser la photo devant.
- Relief et sommets des démos photo sur tout le tour (60 km).

---

## [0.7.32] - 2026-12-17
### Corrigé (co-auteur : Claude)
- Boussole : le cap écrit suit le plan (téléphone à plat, c'est le haut de l'écran qui compte, pas l'axe de la caméra).

---

## [0.7.31] - 2026-12-17
### Annoter une photo (co-auteur : Claude)
- Bouton « Annoter une photo » sur l'accueil et dans l'album : une photo de montagne prise avec n'importe quel appareil est calée automatiquement sur la crête calculée (cap, visée, horizon, champ de vision), puis les sommets, refuges, cols, lacs et repères visibles y sont nommés.
- Lieu de la prise de vue lu dans les données EXIF de la photo (GPS) ; sinon choisi : ma position, recherche d'un refuge, sommet ou village (données hors ligne, puis Nominatim d'OpenStreetMap), coordonnées, lieux déjà utilisés.
- Réglage au doigt : glisser (cap et visée), pincer (focale), tourner à deux doigts (horizon) ; « Autre calage » propose la piste suivante.
- Carte postale de la photo entière, datée du jour de la prise de vue, avec du ciel ajouté au-dessus si un nom manque de place.
- La photo n'est jamais envoyée ; pages Confidentialité et Crédits complétées (Nominatim).

---

## [0.7.30] - 2026-12-17
### Modifié (co-auteur : Claude)
- Tri de la boussole : chaque texte du côté de son image (Plus haut à gauche, Plus proche à droite).
- Suivi : la flèche reste affichée quand l'objet suivi est dans la vue, sous son cercle et pointée sur lui.

---

## [0.7.29] - 2026-12-17
### Démonstration sur de vraies photos (co-auteur : Claude)
- Le bouton « Démonstration » propose trois points de vue : mont Blanc depuis le Brévent, mont Viso depuis le pic de Caramantran (Queyras), montagne imaginaire.
- Panoramas libres de Wikimedia Commons (Tangopaso, domaine public ; Marc Mongenet, CC BY-SA 4.0), calés sur le relief réel (direction de chaque colonne et hauteur de l'horizon) ; vrai relief (fin près du point de vue) et vrais sommets, cols, lacs et villages d'OpenStreetMap rangés dans `demo/`.
- La vue reste dans la photo, le recalage n'a rien à corriger, l'auteur de la photo est affiché ; fichiers gardés hors ligne après le premier essai (cache `belvedere-demo`).
- Crédits mis à jour ; 16 nouveaux tests.

---

## [0.7.28] - 2026-12-17
### Tracé en 3D (co-auteur : Claude)
- Glisser à un doigt : le bloc tourne dans le sens du doigt (le sens gauche-droite était inversé). Déplacement à deux doigts : la carte suit les doigts.

---

## [0.7.27] - 2026-12-17
### Tracé en 3D (co-auteur : Claude)
- « Voir le tracé en 3D » (panneau Tracé GPX, bouton « 3D » de la vue de haut) : bloc de relief incliné (WebGL 2), photo aérienne IGN, tracé en pointillés, pastilles départ/arrivée, socle sombre. Glisser = tourner, pincer = zoom et déplacement, double toucher = vue de départ, bouton carte = vue à plat.
- Téléchargement unique à l'import du GPX (photo IGN plafonnée à 2048 px ≈ 2 Mo + relief Terrarium fin), cache `belvedere-trace3d` vidé au changement ou à la suppression du tracé. Hors France ou sans photo : relief ombré teinté.
- Six interrupteurs illustrés (`#b3o_*`, retenus dans `bv.b3opt`) : points de vue, repères, ma position, heures de passage, marche de nuit (tracé violet, « Nuit dès … »), noms des sommets.
- CSP : `data.geopf.fr` ajouté à connect-src ; IGN mentionné dans Confidentialité et Crédits.

---

## [0.7.26] - 2026-12-16
### Modifié (co-auteur : Claude)
- Zoom : boutons + et − juste au-dessus du bouton lunette (à sa gauche en paysage).
- Page boussole : petite flèche rouge vers le nord, cap en grand centré dans l'axe de la boussole, état du gyroscope sous la boussole, tri par un interrupteur illustré à deux images (Plus proche / Plus haut).
- Coupe du relief : interrupteur illustré « Suivre ce sommet » au-dessus de « Fiche du sommet ».
- Interrupteurs : plus d'anneaux autour du rond, l'image se lit mieux.
- Repères : pastilles illustrées lisibles sur la photo, panneau « Enregistrer un repère », toucher un repère de la liste pour le suivre, nom du repère affiché dans la vue caméra.

---

## [0.7.25] - 2026-12-16
### Modifié (co-auteur : Claude)
- Icône du zoom : lunette monoculaire verte en 3D (objectif enfoncé dans son bord, bosse et molette couchée), à la place des jumelles.
- Bouton soleil : rond coupé en biais, moitié soleil, moitié pleine lune.
- Position GPS du moment (latitude, longitude, altitude, précision) déplacée du panneau des données vers le bas de la vue caméra, sous les boutons ; barre du bas, cadenas et réglages remontés d'autant.

---

## [0.7.24] - 2026-12-16
### Modifié (co-auteur : Claude)
- Interrupteurs illustrés : la scène glisse avec le rond comme une tirette, sans se tasser.
- Bouton soleil coupé en deux (soleil orange à veines de plasma / lune et étoiles) ; nouveau soleil aussi dans le panneau.
- Vue caméra : bouton jumelles (image réaliste verte) dans le bloc givré ; bascule caméra avant/arrière au-dessus du bouton photo (à gauche en paysage).
- Cap et état du recalage déplacés dans la page boussole ; les messages de chargement s'affichent quelques secondes sur la vue.
- Bloc givré du bas et bloc de l'accueil sans liseré.

---

## [0.7.23] - 2026-12-16
### Modifié (co-auteur : Claude)
- Panneau Soleil, lune et planètes : trois blocs (soleil, lune, planètes et Voie lactée) avec images réalistes, phase réelle de la lune ; date, heure et position du soleil et de la lune dans une sous-page ouverte par une icône calendrier.
- Sous-page : solstices d'hiver et d'été (instant, durée du jour, soleil au-dessus de ta crête, hauteur à midi, directions du lever et du coucher) et comparaison du jour choisi.
- Interrupteurs illustrés (tracé GPX, profil, soleil dans la vue, ciel de nuit) : petite scène quand c'est allumé, piste vide quand c'est éteint.
- Vue caméra : boutons du bas dans un bloc en verre givré percé d'un rond sous le bouton photo ; cadenas plus petit ; boutons soleil, boussole et cadenas en images réalistes sur fond noir sans contour.

---

## [0.7.22] - 2026-12-16
### Changé (co-auteur : Claude)
- L'application s'appelle maintenant CimeAvue : titre, appli installée, pages Conditions, Confidentialité et Crédits, titre des partages et des cartes postales.
- Nouvelle icône (sommet en deux facettes de roche) : icon.svg, icônes PNG 180, 192 et 512 px dans le manifeste et le service worker, icône Apple en PNG.
- Les caches de données, IndexedDB et les réglages enregistrés ne changent pas.

---

## [0.7.21] - 2026-12-16
### Accueil en verre givré (co-auteur : Claude)
- Le titre, le texte et les boutons de l'accueil sont réunis dans un bloc arrondi en verre givré (flou d'arrière-plan, liseré clair), avec le logo CimeAvue.
- Boutons « Commencer », « Démonstration » et « Quitter » dans le bloc ; Quitter est creusé dans le verre (photo nette derrière).
- En paysage, le même bloc est calé à gauche pour laisser la photo et ses étiquettes visibles.

---

## [0.7.20] - 2026-12-15
### Ciel de nuit (co-auteur : Claude)
- Ciel de nuit : nom de chaque étoile (sans chevauchement, les plus brillantes d'abord) et des constellations au milieu de leurs étoiles visibles ; dix lignes de figures en plus (Gémeaux, Scorpion, Lion, Grand Chien, Petite Ourse…).
- Planètes de jour : cercle à leur vraie place au-dessus de la crête (plus pâles à moins de 10° du soleil), avec le soleil affiché et « ciel de nuit » coché.

---

## [0.7.19] - 2026-12-15
### Ajouté (co-auteur : Claude)
- Jumelles : zoom de la vue caméra jusqu'à ×6, en pinçant à deux doigts, avec le bouton jumelles (×2 d'un toucher, retour à ×1 au toucher suivant) et les boutons + et −, ou la molette sur ordinateur. La crête, les sommets, leurs noms, le tracé GPX, le soleil et les étoiles restent posés au même endroit du paysage agrandi. Si la caméra sait zoomer (Chrome Android), l'image vient du zoom de la caméra, plus nette. Recalage auto plus précis quand on zoome ; flèches du cadenas plus fines ; cône de la boussole rétréci selon le zoom.
- Panneau des données hors ligne : position GPS du moment (latitude, longitude, altitude, précision) sous les boutons, mise à jour tant que le panneau est ouvert.

### Modifié (co-auteur : Claude)
- Panneau Tracé GPX simplifié : deux interrupteurs (tracé sur la caméra, profil altimétrique), départ et rythme seulement avec le profil, belvédères écrits « Au km 2,6 : 6 sommets visibles ». À l'import, le relief et les sommets autour se téléchargent tout seuls ; « Retirer » devient « Supprimer ce tracé ».
- Cols, lacs et refuges toujours affichés dans la vue : le bouton pour les masquer est retiré.
- Vue boussole : tri « Direction » retiré (restent Distance et Altitude), fond plein derrière la liste.

### Corrigé (co-auteur : Claude)
- Étiquettes de la vue caméra qui se chevauchaient (lever, coucher, soleil, heures, repères, sommet suivi) : elles se rangent les unes à côté des autres, avec un peu plus d'espace entre les noms des sommets.

---

## [0.7.18] - 2026-12-14
### Fonctions uniques (co-auteur : Claude)
- Ciel de nuit : 61 étoiles brillantes (noms français), figures (Grande Ourse, Cassiopée, Orion, Cygne, Pégase, triangle d'été), planètes de Mercure à Saturne (éléments de Kepler approchés, vérifiés sur les oppositions de Jupiter, Saturne et Mars), Voie lactée effacée sous la crête ; affiché quand le soleil est sous -3°, Voie lactée en nuit noire ; bouton « Ciel de nuit » (`bv.sky`) ; panneau : heures de visibilité en nuit noire au-dessus de ta crête.
- Repères à retrouver : voiture, refuge, source, bivouac ou autre, gardés dans le téléphone (`bv.marks`) ; posés à ta position (mode guide › Repères) ou au viseur de la vue de haut ; dans la caméra avec distance, dénivelé et « derrière X » s'ils sont cachés ; dans le mode guide et sur la vue de haut ; toucher = coupe du relief, fiche, suivre, d'où le voit-on, montrer au groupe.
- Sommet à voix haute : appui long (600 ms, cadenas fermé) sur la vue : le sommet sous le doigt, sinon le plus proche, dit par la synthèse vocale du téléphone (fr-FR, hors ligne si la voix est installée) et affiché en grand ; bouton « Écouter » dans la fiche ; marche aussi pour les repères.
- Cols (col ou selle nommés), lacs (surface d'eau nommée) et refuges d'OpenStreetMap dans la vue caméra, téléchargés avec les sommets, dessinés seulement s'ils se voient depuis ta position (refuges jusqu'à 25 km, cols 20 km, lacs 15 km).
- Les toucher ouvre la coupe et la fiche ; option « Cols, lacs, refuges » pour les masquer.

---

## [0.7.17] - 2026-12-14
### Ajouté (co-auteur : Claude)
- Soleil et ombre sur le tracé GPX : heure de passage estimée (méthode des guides : 4 km/h, 300 m/h en montée, 500 m/h en descente, rythme tranquille/normal/rapide ou rythme mesuré sur le terrain), portions au soleil, à l'ombre du relief (calcul vers le soleil sur le relief jusqu'à 30 km) ou après le coucher, heures pleines sur le profil, phrase qui annonce le prochain changement.
- Panneau Tracé GPX : heure de départ et rythme.
- Belvédères du tracé : visibilité des 80 plus hauts sommets calculée en arrière-plan le long du tracé (même calcul que la vue caméra), jusqu'à 3 belvédères marqués sur le profil et la vue de haut, liste dans le panneau Tracé GPX, annonce « X apparaît dans 1,2 km » et « Belvédère dans … ».
- D'où voit-on ce sommet : visibilité réciproque calculée depuis le sommet (720 directions, 50 km, pas de 100 m), zone verte sur la vue de haut, parties du tracé en vert (calcul exact, celui de la vue caméra), visible ou caché depuis ta position ; bouton dans la fiche du sommet, toucher un sommet sur la vue de haut ; la vue de haut s'ouvre aussi sans tracé.
- Montrer au groupe : code QR (encodeur écrit dans app.js, octets, correction M, versions 1 à 10, vérifié par un décodeur OpenCV) du lien `?voir=lat,lon,altitude,nom` ; à l'ouverture, le sommet est suivi (cercle jaune ou flèche), ajouté s'il n'est pas dans les données du téléphone ; bouton « Envoyer le lien » (partage ou copie).

---

## [0.7.16] - 2026-12-14
### Tracé GPX (co-auteur : Claude)
- Tracé GPX recalé sous tes pieds : quand tu es à moins de 40 à 100 m du tracé (selon la précision du GPS), ses points proches sont décalés (complètement près de toi, plus du tout au-delà de 400 m) et un point « à tes pieds » s'intercale ; le départ ne s'arrête plus en l'air quand le GPS te place à côté.
- Test Chromium : départ du tracé à 30 m de la position GPS.

---

## [0.7.15] - 2026-12-14
### Ajouté (co-auteur : Claude)
- Vue de haut : la boussole en haut à gauche fait tourner la carte avec ta direction (ce qui est devant toi en haut), centrée sur toi ; la retoucher remet le nord en haut. Le choix est gardé.
- Vue de haut : refuges (maison brune, nom et altitude ; la maison seule si un sommet est tout près).

---

## [0.7.14] - 2026-12-14
### Corrigé (co-auteur : Claude)
- « Quitter » ferme l'app même après un aller-retour dans la vue caméra : la touche retour d'Android passe par CloseWatcher et n'ajoute plus d'entrée à l'historique (Chrome ne laisse une app se fermer seule que si son historique n'a qu'une entrée).

---

## [0.7.13] - 2026-12-14
### Ajouté (co-auteur : Claude)
- Vue de haut du tracé GPX : bouton « Vue de haut » sur le profil du tracé et dans le panneau Tracé GPX. Carte plein écran nord en haut : relief ombré et courbes de niveau calculés depuis le relief déjà en mémoire (rien de nouveau à télécharger, fonctionne hors ligne), tracé (partie parcourue en blanc), flèches de sens, départ et arrivée, sommets, ta position avec ta direction. Zoom à deux doigts ou boutons, déplacement au doigt, bouton pour te suivre, « Vue caméra » pour revenir. Message si le relief de la zone n'est pas téléchargé.

---

## [0.7.12] - 2026-12-14
### Soleil (co-auteur : Claude)
- Boussole : soleil du moment sur sa course (halo, heure), lune la nuit.

---

## [0.7.11] - 2026-12-14
### Ajouté (co-auteur : Claude)
- Bouton retour (flèche en haut à gauche) dans la vue caméra : revient à l'accueil et arrête caméra, GPS et boussole ; la touche retour d'Android fait de même (elle ferme d'abord un panneau ouvert).
- Bouton « Quitter » sur l'accueil : arrête caméra, GPS et boussole, ferme l'app quand le navigateur le permet, sinon explique comment la fermer.

---

## [0.7.10] - 2026-12-14
### Soleil (co-auteur : Claude)
- Soleil plus réaliste dans la vue : disque lumineux avec halo, plus orangé près de l'horizon.
- Lune avec halo, phase et taches sombres.
- Affichage par défaut : le soleil et sa course le jour, la lune la nuit ; le bouton « Afficher dans la vue » les masque et le choix est retenu (`bv.sun`).

---

## [0.7.9] - 2026-12-14
### Téléchargement des sommets (co-auteur : Claude)
- Réessais automatiques avec attente croissante (0 s, 0 s, 3 s, 8 s) en alternant le serveur principal (overpass-api.de) et un miroir public (overpass.private.coffee), sur 502/503/504/429, délai dépassé ou réseau coupé ; pas de réessai sur une requête refusée (400).
- Message final en français clair (« Relief prêt, mais sommets non téléchargés : le serveur des sommets est surchargé… ») au lieu de « Overpass 502 ».
- CSP (connect-src) et page de confidentialité mises à jour pour le miroir.
- Test Chromium : bascule sur le secours quand le principal renvoie 502, et 4 essais puis message clair quand tout est occupé.

---

## [0.7.8] - 2026-12-13
### Soleil (co-auteur : Claude)
- Course du soleil du jour tracée dans la vue (bouton soleil, « Afficher dans la vue ») : trait plein au-dessus de la crête, pointillé quand le soleil est caché, repère à chaque heure pleine.
- Lever et coucher réels (au-dessus de la crête) posés sur la crête, avec l'heure et la direction.
- Boussole : arc du soleil entre le lever et le coucher (plus le soleil est haut, plus il est proche du centre), heures du lever et du coucher sur le bord.
- Réfraction prolongée sans saut sous l'horizon : la course ne fait plus de coude.

---

## [0.7.7] - 2026-12-13
### Modifié (co-auteur : Claude)
- Fermeture du cadenas animée à l'inverse de l'ouverture : les flèches et le point central disparaissent, puis le trait coudé se replie vers le cadenas (classe `closing`, 480 ms ; rien si le téléphone demande moins d'animations).
- Test : animation inverse à la fermeture, puis flèches et trait cachés.

---

## [0.7.6] - 2026-12-13
### Modifié (co-auteur : Claude)
- Cadenas ouvert : le cadenas garde sa place et sa taille ; les 4 flèches de recalage passent à 64 px (la taille du cadenas) et forment une croix au-dessus de lui (à sa gauche en paysage, la barre occupant le côté droit).
- Animation d'ouverture : un trait pointillé jaune coudé (SVG, coin arrondi) part du bord du cadenas, se glisse entre les flèches du bas et de droite et finit par un point au centre de la croix, puis les flèches apparaissent (désactivée si le téléphone demande moins d'animations).
- Réglage du champ organisé à la verticale, en bas à gauche, à côté des flèches ; en paysage, la consigne du cadenas passe à sa droite.
- Tests : cadenas immobile à l'ouverture, flèches au-dessus, trait coudé du cadenas au centre de la croix sans passer sous une flèche, réglage du champ à gauche des flèches.

---

## [0.7.5] - 2026-12-13
### Corrigé (co-auteur : Claude)
- Décalage du cap enregistré (`bv.manYaw`, `bv.manPitch`) remis à zéro une seule fois (`bv.offClean`) : jusqu'à 0.7.3, le recalage auto y était ajouté à chaque ouverture du cadenas et à chaque mise à jour, et 0.7.4 arrêtait le cumul sans effacer ce qui était déjà gardé.
- « Remettre à zéro » efface aussi le réglage enregistré, pas seulement celui de la séance.
### Ajouté (co-auteur : Claude)
- Cadenas ouvert : le décalage du cap est affiché en degrés.
- Vue boussole : la boussole et les tris restent en haut, seule la liste défile, Fermer est fixé en bas comme un menu ; en paysage, boussole à gauche et liste à droite.
- Tests : ancien décalage effacé une fois, réglage ensuite gardé, affichage et remise à zéro ; liste qui défile sous la boussole fixe.

---

## [0.7.4] - 2026-12-13
### Corrigé (co-auteur : Claude)
- Recalage auto par l'image : à coût égal (horizon plat ou flou), le plus petit décalage est gardé, et l'app ne tourne que si la crête colle nettement mieux. Avant, le décalage le plus à gauche était choisi et les points glissaient vers la gauche, téléphone immobile.
- Le recalage auto n'est plus ajouté au réglage manuel enregistré (ouverture du cadenas, installation d'une mise à jour) : le décalage ne grandit plus d'une séance à l'autre.
- Test : horizon plat, pas de dérive du recalage auto.

---

## [0.7.3] - 2026-12-13
### Corrigé (co-auteur : Claude)
- Rotation libre demandée au démarrage (`screen.orientation.lock('any')`) : une app installée avant 0.7.2 gardait le portrait imposé par l'ancien manifeste.

---

## [0.7.2] - 2026-12-13
### Ajouté (co-auteur : Claude)
- Mode paysage : la projection suit la rotation de l'écran (axes du téléphone tournés selon `screen.orientation.angle`), le champ de vision est compté sur le grand côté de l'image, la boussole de l'iPhone est corrigée de la rotation.
- Disposition en paysage (téléphone couché) : barre des boutons sur le côté droit, flèches de recalage à sa gauche, profil GPX en bas, accueil en deux colonnes de boutons sous la crête.
- Carte postale en largeur quand elle est prise en paysage ; cône de la vue boussole à la bonne largeur.
- Manifeste : orientation libre (`any`).
- Tests Chromium en paysage.

---

## [0.7.1] - 2026-12-12
### Accueil (co-auteur : Claude)
- Quand une mise à jour est disponible, l'accueil l'annonce par un bouton jaune « Nouvelle version x.y.z disponible », même après « Plus tard » ; le toucher rouvre la fenêtre « Nouvelle version ».
- Deux tests Chromium ajoutés.

---

## [0.7.0] - 2026-12-12
### Accueil (co-auteur : Claude)
- L'écran d'accueil a pour fond une photo de l'autrice, prise depuis le Refuge de la Valette (Pralognan-la-Vanoise).
- La ligne de crête, l'Aiguille du Fruit et Le Grand Coin (caché derrière) y sont tracés par le moteur de Belvédère, recalé sur la photo.
- Image allégée pour la PWA (WebP 900 × 1200, environ 65 Ko, sans métadonnées), gardée pour le hors ligne.

---

## [0.6.9] - 2026-12-12
### Mode guide (co-auteur : Claude)
- Vue boussole : numéros fixes (ordre des distances), quel que soit le tri ; seul l'ordre de la liste change.
- Boutons de tri avec flèche (↑ du plus petit au plus grand, ↓ l'inverse) ; retoucher le bouton choisi inverse le sens.
- Toucher une ligne met le sommet en évidence sur la boussole (point jaune agrandi) ; retoucher la ligne ouvre la fiche.
- Tests Chromium : numéros fixes, sens du tri, mise en évidence.

---

## [0.6.8] - 2026-12-12
### Sécurité (co-auteur : Claude)
- CSP stricte sur les quatre pages : plus aucun script écrit dans la page ('unsafe-inline' retiré), seuls Overpass et le relief (Amazon S3) restent joignables. Le code de l'app est sorti de index.html dans app.js.
### Mises à jour (co-auteur : Claude)
- Adresse du script versionnée (app.js?v=…) : après « Installer », le rechargement prend bien le nouveau code.

---

## [0.6.7] - 2026-12-12
### Mode guide (co-auteur : Claude)
- Mode guide (vue boussole) : ta direction toujours en haut. Le cône du champ de vision reste fixe vers le haut ; le plan (N, E, S, O et sommets) tourne en dessous selon le cap du téléphone.
- Test Chromium : le cône reste pointé vers le haut, le plan tourne quand le cap change.

---

## [0.6.6] - 2026-12-12
### Mode guide (co-auteur : Claude)
- Mode guide (vue boussole) : le plan est redessiné en continu tant qu'il est ouvert ; le cône du champ de vision suit le cap du téléphone au lieu de rester figé sur le cap du moment de l'ouverture.
- Téléphone tenu à plat : le cap du plan vient du haut du téléphone (l'axe de la caméra, vertical, ne donne plus de direction).
- Deux tests Chromium ajoutés (cône qui tourne, téléphone à plat).

---

## [0.6.5] - 2026-12-12
### Ajouté (co-auteur : Claude)
- Profil du tracé GPX en bas de l'écran : altitude le long du tracé, position marquée, distance restante, montée et descente restantes, altitude d'arrivée. Masquable depuis le panneau GPX (choix mémorisé). Caché quand le cadenas est ouvert.
- Coupe du relief vers un sommet : toucher un nom ouvre un volet avec le relief entre toi et lui, le point bas, la ligne de visée (dégagée ou coupée) et les dénivelés ; le nom choisi est surligné. Le bouton « Fiche du sommet » ouvre la fiche habituelle.

---

## [0.6.4] - 2026-12-12
### Tracé GPX (co-auteur : Claude)
- Tracé GPX : chaque segment est coupé au bord de l'écran (plan de la caméra) au lieu d'être effacé quand un de ses points est à côté de toi ou derrière toi ; le tracé rejoint le bas de l'écran.
- Test Chromium : tracé passant sous tes pieds sans point tout près.

---

## [0.6.3] - 2026-12-12
### Tracé GPX et boutons (co-auteur : Claude)
- Tracé GPX posé sur le même relief que celui qui donne l'altitude des yeux : un tracé parti de ta position commence à tes pieds, sous l'horizon, au lieu de flotter à hauteur des yeux.
- Suppression du décalage de +2 m et de la distance minimale de 30 m qui plaçaient le début du tracé à hauteur des yeux.
- Altitudes du fichier GPX utilisées seulement à défaut de relief téléchargé, recalées sur ta position.
- Pointillés : le tracé n'est en pointillés que si un relief s'interpose vraiment (ligne de vue), et non dès qu'il passe sous la ligne de crête.
- Test Chromium : tracé parti de la position avec altitudes décalées de 40 m.
- Nouvelle disposition des boutons : lumière et boussole à gauche du bouton photo, changement de caméra à sa droite, cadenas de recalage en bas à droite ; en haut à droite : album, tracé GPX, données (flèche verte).
- Réouverture : le relief et le tracé s'affichent dès que le relief en cache est chargé, sans attendre les sommets ni les villes du réseau ; la dernière position (moins de 30 min) sert en attendant le premier point GPS ; le tracé revient affiché ou masqué comme tu l'avais laissé.

---

## [0.6.2] - 2026-12-11
### Divers (co-auteur : Claude)
- Plus aucune mention du dépôt privé de documentation dans le dépôt public

---

## [0.6.1] - 2026-12-11
### Mises à jour (co-auteur : Claude)
- Correction : le site publié oubliait les pages Conditions, Confidentialité et Crédits, ce qui bloquait le téléchargement de la mise à jour
- Vérification automatique que tous les fichiers du service worker sont publiés

---

## [0.6.0] - 2026-12-11
### Nouvelles fonctions (co-auteur : Claude)
- Sommets cachés en pointillé « derrière X »
- Fiche d'un sommet (altitude, distance, refuge proche) et suivi par cercle ou flèche
- Soleil et lune derrière la crête, avec les heures de passage
- Mode guide : plan et liste des sommets
- Pastille de fiabilité avec le détail des raisons
- Carte postale : caméra avant et panorama 360°
- Mode sobre pour économiser la batterie

---

## [0.5.1] - 2026-12-11
### Divers (co-auteur : Claude)
- Outil de publication : envoi sur dev puis production dans la foulée (règle actuelle)

---

## [0.5.0] - 2026-12-11
### Légal (co-auteur : Claude)
- Licence PolyForm Strict 1.0.0, NOTICE, en-têtes SPDX
- Pages Conditions, Confidentialité et Crédits (disponibles hors ligne), liées depuis le panneau des données
- Section Licence et confidentialité du README

---

## [0.4.3] - 2026-12-11
### Divers (co-auteur : Claude)
- Tests Chromium automatiques (local, avant publication, et workflow GitHub)
- Site de test /dev/ publié par GitHub Actions
- Cahier des charges déplacé hors du dépôt public

---

## [0.4.2] - 2026-12-10
### Divers (co-auteur : Claude)
- Outil de publication : tolère une production sans numéro dans le manifeste

---

## [0.4.1] - 2026-12-10
### Divers (co-auteur : Claude)
- Outil de publication tools/release.py et règles de versionnement (branche dev, production après accord)

---

## [0.4.0] - 2026-12-10
### Général (co-auteur : Claude)
- Mises à jour comme dans Mon Carnet de Salle : « Vérifier » devient « Installer », fenêtre « Nouvelle version », rien ne s'installe sans ton accord

---

## [0.3.0] - 2026-12-10
### Général (co-auteur : Claude)
- Numéro de version affiché

---

## [0.2.0] - 2026-12-10
### Général (co-auteur : Claude)
- Villes et villages proches, sommets en vue derrière un relief
- Carte postale : image figée pendant le choix des options
- Panneaux séparés pour le tracé GPX et les données hors ligne

---

## [0.1.0] - 2026-12-10
### Général (co-auteur : Claude)
- Premier prototype : crête, sommets, recalage, cadenas, GPX, carte postale, hors ligne

---
