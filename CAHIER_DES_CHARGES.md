# Belvédère : cahier des charges

## Objectif

Répondre à la question que se pose tout randonneur : « Qu'est-ce que je vois autour de moi, et comment ça s'appelle ? » Public : randonneurs et guides de montagne.

## Plateforme

- PWA (iPhone et Android), accès caméra, GPS et capteurs d'orientation depuis le navigateur.
- Attention : la boussole est plus capricieuse sur iPhone.
- Fonctionnement hors ligne indispensable (réseau rare en montagne).

## Fonctions principales

1. **Vue caméra automatique** : la caméra s'ouvre au lancement.
2. **Ligne de crête surlignée** : profil du relief calculé à partir des données d'altitude, dessiné en transparence sur l'image.
3. **Sommets annotés** : nom et altitude, y compris les sommets masqués par un premier plan (ex. le Mont Blanc derrière le sommet d'en face). Toucher un sommet ouvre sa fiche (altitude, distance).
4. **Recalage automatique par l'image** : détection de la frontière ciel/roche colonne par colonne, comparée au profil calculé, pour corriger la dérive de la boussole. Actif seulement quand le contraste est net ; sinon on garde la dernière orientation et le gyroscope assure la stabilité.
5. **Recalage manuel par cadenas** : un bouton à deux états.
   - Cadenas ouvert : glisser du doigt (gros réglage) ou 4 flèches (réglage fin, au dixième de degré). Le recalage automatique est suspendu.
   - Cadenas fermé : tout est figé, pas de dérive à l'usage.
   - Le décalage est mémorisé entre les sorties ; au lancement, on repart du dernier réglage.
6. **Carte postale** : photo figée avec crête et noms en superposition.
   - Style sobre : trait fin, noms discrets, ligne en bas avec lieu, altitude et date.
   - Option noir et blanc, réglages de couleur et d'épaisseur du trait, noms affichables ou masquables.
   - Tout dans l'appli : création, album intégré, bouton partager (menu du téléphone) sans passer par l'appli photo.

## Fonction bonus

- **Tracé GPX** (GR, etc.) : importé, stocké hors ligne, projeté dans la vue. Activable à la demande par un bouton afficher/masquer. L'import peut déclencher le téléchargement des seules zones traversées, plus une marge.

## Données

- **Relief** : SRTM (NASA) ou Copernicus, maille d'environ 30 m. IGN possible pour des zones plus fines, mais volumineux.
- **Sommets** : OpenStreetMap (nom, altitude), à nettoyer (noms absents ou multilingues).
- **Découpage en tuiles** par massif, avec marge pour la vue lointaine : fin près de soi, plus grossier au loin. Ordre de grandeur : quelques dizaines de Mo pour un massif avec marge.
- **Deux modes de téléchargement** :
  - Préparation à la maison : choix d'un massif ou import d'un GPX.
  - Sur place : bouton « mettre à jour ici » autour de la position, quand il y a du réseau.
- Indicateur « données disponibles ici : oui / non ».

## Sources d'erreur à gérer

- Boussole décalée de plusieurs degrés (métal, absence d'étalonnage).
- Altitude GPS moins fiable que la position horizontale.
- Lissage des arêtes fines par les données de relief.
- L'erreur d'angle gêne surtout les premiers plans ; peu sur les sommets lointains.

## Points à trancher plus tard

- Autonomie de la batterie en usage continu (mode sobre ?).
- Calcul du profil sur le téléphone (WebGL ou WebAssembly) et format des tuiles.
- Détection de crête quand les sommets sont dans les nuages (désactivation automatique).
