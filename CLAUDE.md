# Belvédère : règles de travail pour Claude

Mêmes règles de versionnement que Mon Carnet de Salle (suivi-fitness). Ce fichier ne reprend que les règles, jamais les documents privés de ce projet.

## Branches
- `dev` : où l'on publie chaque version. `main` : production, servie par GitHub Pages (https://jeepalexander.github.io/Belvedere/).
- **Règle actuelle (décidée par l'autrice le 11/12/2026) : publier systématiquement sur `dev` ET `main`** (`tools/release.py` fait les deux ; `--dev-seulement` pour s'abstenir, seulement si elle le demande). Elle pourra revenir à « production après un oui » : suivre alors sa consigne.
- Plusieurs conversations peuvent travailler en même temps : `git fetch` avant de commencer ; `tools/release.py` repart toujours de `origin/dev`.

## À chaque version
- Utiliser `python3 tools/release.py` (voir `--help`) : il augmente le numéro dans `sw.js` (`APP_VERSION`), `index.html`, `manifest.webmanifest` et le badge du README, complète `CHANGELOG.md` (Keep a Changelog), ajoute les phrases à `nouveautes.json`, fait le commit et l'envoie sur `dev`.
- Regrouper les petites demandes dans une seule version.
- Commits signés : `Co-Authored-By: Claude …` et ligne `Claude-Session:`. Rubriques du CHANGELOG suffixées « (co-auteur : Claude) ».
- `--nouveautes` : phrases simples, une par ligne, au tutoiement. **Les montrer à l'usager avant de publier.**
- Ne prototyper que les changements visibles.
- Tests Chromium (`tests/run_tests.js`, mode démo) lancés par `tools/release.py` avant publication, et par le workflow GitHub « Tests ». Ajouter un test pour toute nouvelle fonction.
- Le cahier des charges et les documents du projet vivent ailleurs, dans un dépôt privé dont le nom n'est volontairement écrit nulle part ici. Ne jamais citer son nom, son adresse ni son contenu dans ce dépôt public (code, README, CHANGELOG, commits, workflows).

## Mises à jour dans l'app
- Une version ne s'installe jamais toute seule : le service worker garde l'ancienne version servie jusqu'à « Installer » (voir `sw.js`, `nouveautes.json`).
- Ne jamais toucher aux caches `belvedere-data`, `belvedere-peaks` ni à IndexedDB lors d'une mise à jour.

## Usage
- Répondre en français ; textes de l'app au tutoiement.
- Constantes globales JS préfixées pour éviter les collisions.
- Les notes de travail restent hors du dépôt.
- En fin de tâche, proposer les suites utiles sous forme de choix multiples.
