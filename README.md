# Belvédère (prototype)

[![Licence](https://img.shields.io/badge/licence-PolyForm%20Strict%201.0.0-lightgrey)](LICENSE)
![version](https://img.shields.io/badge/version-0.6.0-blue)

Application web (PWA) : la caméra du téléphone s'ouvre, la ligne de crête calculée à partir du relief est tracée par-dessus, et les sommets visibles sont nommés avec leur altitude et leur distance.

## Essayer

Le navigateur n'autorise caméra, GPS et boussole que sur une page en **HTTPS**. Il faut donc héberger ces fichiers, par exemple :

- GitHub Pages, Netlify ou Cloudflare Pages : envoyer le dossier tel quel, c'est un site statique sans étape de construction.
- Test rapide : lancer `npx serve` dans le dossier puis l'exposer en HTTPS (par exemple avec `cloudflared tunnel --url http://localhost:3000`).

Ouvrir ensuite l'adresse sur le téléphone, appuyer sur « Commencer », puis « Ajouter à l'écran d'accueil » pour l'installer et l'utiliser hors ligne.
`?demo=1` ou le bouton « Voir la démo » lance un relief fictif sans caméra, utile pour voir le principe sur un ordinateur.

## Ce qui est en place

- Vue caméra, GPS, boussole et gyroscope (Android : boussole absolue ; iOS : cap `webkitCompassHeading`).
- Profil de crête sur 360° calculé sur le téléphone (courbure terrestre et réfraction comprises, jusqu'à 80 km) à partir des tuiles d'altitude Terrarium (AWS), maille d'environ 100 m.
- Sommets OpenStreetMap (nom et altitude) via Overpass : ceux de la ligne de crête et ceux réellement en vue (test de ligne de visée sur le relief), sans chevauchement d'étiquettes.
- Villes et villages OpenStreetMap (jusqu'à 45 km) affichés quand ils sont visibles, avec leur distance ; le plus proche sert de lieu par défaut sur la carte postale (« Près de … »).
- Recalage automatique par l'image : la frontière ciel/relief détectée dans la vidéo est comparée au profil calculé ; l'orientation est corrigée en douceur. Sans contraste net, le gyroscope garde la dernière orientation.
- Cadenas : ouvert, on fait glisser le profil ou on utilise les flèches (0,2° par appui) et le réglage du champ de vision ; fermé, tout est figé. Le décalage est mémorisé.
- Tracé GPX : bouton dédié avec son propre panneau (importer, afficher ou masquer, télécharger les données du tracé, retirer) ; pointillés quand le chemin passe derrière un relief.
- Données hors ligne : bouton de téléchargement, « Mettre à jour ici » (60 km autour de la position) ; indicateur vert si les données couvrent la position.
- Carte postale : au déclenchement, l'image est figée (la caméra se met en pause) ; les options noir et blanc, noms et lieu s'appliquent à cette image fixe ; altitude, cap et date en bas ; partage direct, album intégré.
- Sommets cachés : ceux qui existent mais sont masqués par un relief proche s'affichent en pointillé avec « derrière X » (option dans le panneau des données).
- Fiche d'un sommet (toucher son nom) : altitude, distance, direction, hauteur dans la vue, refuge OpenStreetMap proche si connu ; bouton « Suivre » qui affiche un cercle, ou une flèche quand il est hors champ.
- Soleil et lune : position à n'importe quelle heure, heures où ils passent derrière ta vraie crête, affichage dans la vue.
- Mode guide : plan vu de dessus et liste triable (distance, altitude, direction) des sommets visibles et cachés.
- Pastille de fiabilité (en haut à gauche, toucher pour le détail) : relief, GPS, boussole, recalage, inclinaison.
- Carte postale : caméra avant (bouton en haut) et option panorama 360° dessiné.
- Mode sobre (panneau des données) : moins d'images par seconde et vidéo en 720p pour économiser la batterie.

## Limites connues

- Pas encore testé sur un vrai téléphone : le champ de vision (65° par défaut) et le comportement de la boussole iOS sont à ajuster sur place avec le cadenas ouvert.
- Mode portrait uniquement.
- Les sommets complètement cachés ne sont pas affichés.
- Une seule résolution de relief (pas de maille plus fine au premier plan).
- Le recalage par l'image dépend d'un ciel net : nuages ou contre-jour le désactivent.

## Versions et mises à jour

Même principe que Mon Carnet de Salle : rien ne s'installe sans ton accord.

- Le numéro de version et le bouton « Vérifier » sont dans le panneau des données (bouton de téléchargement). L'application cherche une nouvelle version à chaque lancement et au retour au premier plan (au plus toutes les 30 minutes).
- La nouvelle version se télécharge toute seule en arrière-plan, mais l'ancienne reste servie, même après une fermeture. Une pastille jaune apparaît sur le bouton des données et « Vérifier » devient « Installer ».
- Une fenêtre « Nouvelle version » liste ce qui change (phrases de `nouveautes.json`) avec « Installer maintenant » ou « Plus tard ». Elle s'ouvre d'elle-même une seule fois par version, seulement sur l'écran d'accueil, jamais pendant une observation.
- Relief, sommets, tracé, réglages et album sont conservés d'une version à l'autre.
- Pour publier : `python3 tools/release.py --titre … --notes notes.md --nouveautes phrases.txt` (met à jour `index.html`, `sw.js`, `manifest.webmanifest`, le badge, `nouveautes.json` et `CHANGELOG.md`, puis envoie sur la branche `dev`). La production (`main`, servie par GitHub Pages) n'est mise à jour qu'après accord explicite : `python3 tools/release.py --production --confirme`. Voir `CLAUDE.md`. Tests : `npm i playwright && node tests/run_tests.js`. Site de test : `/dev/` (une fois la source Pages réglée sur « GitHub Actions »). Le numéro dans `sw.js` est ce qui déclenche la proposition d'installation sur les téléphones.

## ⚖️ Licence et confidentialité

Copyright (c) 2026 Jean-Philippe Alexander. Code publié sous la licence **[PolyForm Strict 1.0.0](LICENSE)** : lecture, étude et usage personnel non commercial autorisés ; redistribution, modification, version dérivée et usage commercial interdits sans accord écrit.

- Le nom « Belvédère » et l'icône ne sont concédés sous aucune licence.
- Les données de relief (Terrarium / SRTM) et de sommets (© contributeurs d'OpenStreetMap, ODbL) viennent de sources tierces et restent sous leur licence : voir [NOTICE](NOTICE) et [Crédits](credits.html).
- L'application n'a ni compte, ni publicité, ni statistiques : voir [Conditions](conditions.html) et [Confidentialité](confidentialite.html).
- La documentation du projet (cahier des charges, état, journal) est dans un dépôt privé.

Seul le texte du fichier [LICENSE](LICENSE) fait foi. Pour toute autre utilisation, contacter l'auteur via le dépôt.
