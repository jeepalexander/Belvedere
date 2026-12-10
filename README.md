# Belvédère (prototype)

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
- Sommets OpenStreetMap (nom et altitude) via Overpass, uniquement ceux réellement visibles, sans chevauchement d'étiquettes.
- Recalage automatique par l'image : la frontière ciel/relief détectée dans la vidéo est comparée au profil calculé ; l'orientation est corrigée en douceur. Sans contraste net, le gyroscope garde la dernière orientation.
- Cadenas : ouvert, on fait glisser le profil ou on utilise les flèches (0,2° par appui) et le réglage du champ de vision ; fermé, tout est figé. Le décalage est mémorisé.
- Tracé GPX : import, affichage à la demande (pointillés quand le chemin est derrière un relief).
- Données hors ligne : « Mettre à jour ici » (60 km autour de la position) ou « Télécharger autour du tracé » ; indicateur vert si les données couvrent la position.
- Carte postale : image figée avec crête et noms, option noir et blanc, lieu, altitude et date ; partage direct, album intégré.

## Limites connues

- Pas encore testé sur un vrai téléphone : le champ de vision (65° par défaut) et le comportement de la boussole iOS sont à ajuster sur place avec le cadenas ouvert.
- Mode portrait uniquement.
- Les sommets complètement cachés ne sont pas affichés.
- Une seule résolution de relief (pas de maille plus fine au premier plan).
- Le recalage par l'image dépend d'un ciel net : nuages ou contre-jour le désactivent.
