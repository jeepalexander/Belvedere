"""Publication d'une version de Belvédère (mêmes règles que Mon Carnet de Salle, adaptées).

  python3 tools/release.py --titre "Texte court" --notes notes.md --nouveautes phrases.txt
      1. récupère dev sur GitHub ; si une autre conversation a publié entre-temps, repart de sa version
      2. version suivante dans manifest.webmanifest, sw.js, index.html (APP_VERSION) et le badge du README
      3. ajoute l'entrée du CHANGELOG (les rubriques « ### » reçoivent « (co-auteur : Claude) »)
      4. ajoute les phrases de --nouveautes dans nouveautes.json (fenêtre « Nouvelle version »)
      5. commit « Claude <version> : <titre> » signé co-auteur, envoi sur dev, puis fusion dans main (production)
         (règle actuelle voulue par l'autrice : publier sur les deux systématiquement ; --dev-seulement pour s'en abstenir)

  python3 tools/release.py --etat                   versions de dev et de main
  python3 tools/release.py --production --confirme  dev -> main (seulement avec l'accord explicite de l'usager)

Options : --essai (montre sans rien écrire ni envoyer), --sans-envoi, --version 0.5.0, --rubrique "Carte postale",
--session <URL de la conversation>, --coauteur "Claude Sonnet 5.5 <noreply@anthropic.com>".

Nouveautés : une phrase simple par ligne, au tutoiement, montrées à l'usager AVANT la publication.
--sans-nouveautes pour une version sans rien de visible (la fenêtre dira « Petites corrections et améliorations. »).
Les tests Chromium (tests/run_tests.js, mode démo) sont lancés avant la publication ; --sans-tests pour les passer (à éviter).
"""
import argparse, datetime, json, os, re, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
REFS = {b: f'+refs/heads/{b}:refs/remotes/origin/{b}' for b in ('dev', 'main')}


def sh(*cmd, check=True):
    r = subprocess.run(cmd, cwd=REPO, text=True, capture_output=True)
    if check and r.returncode:
        sys.exit(f'ÉCHEC : {" ".join(cmd)}\n{r.stdout}{r.stderr}')
    return (r.stdout or '').strip()


def git(*a, check=True):
    return sh('git', *a, check=check)


def etape(t):
    print(f'\n== {t}', flush=True)


def vtuple(s):
    return tuple(int(x) for x in s.split('.'))


def vstr(v):
    return '.'.join(map(str, v))


def version_manifeste(texte):
    v = json.loads(texte).get('version')
    return vtuple(v) if v else (0, 0, 0)  # main d'avant le versionnement : pas de numéro dans le manifeste


def recuperer_dev():
    if subprocess.run(['git', 'fetch', '--depth=50', 'origin', REFS['dev']], cwd=REPO, capture_output=True).returncode:
        return 'dev n\'existe pas encore sur GitHub : il sera créé par cet envoi'
    def anc(a, b):
        return subprocess.run(['git', 'merge-base', '--is-ancestor', a, b], cwd=REPO).returncode == 0
    if anc('origin/dev', 'HEAD'):
        return 'à jour'
    if anc('HEAD', 'origin/dev'):
        r = subprocess.run(['git', 'rebase', '--autostash', 'origin/dev'], cwd=REPO, text=True, capture_output=True)
        if r.returncode:
            sys.exit('ÉCHEC : conflit avec une autre conversation.\n' + r.stdout + r.stderr)
        return 'rattrapé (' + git('log', '-1', '--format=%s', 'origin/dev') + ')'
    sys.exit('ÉCHEC : la branche locale et dev ont divergé. Faire « git rebase origin/dev » puis relancer.')


def entree_changelog(version, notes, rubrique):
    lignes = notes.strip().splitlines()
    if not any(l.startswith('### ') for l in lignes):
        if not rubrique:
            sys.exit('ÉCHEC : notes sans rubrique « ### … » : ajouter --rubrique "Carte postale" (par exemple).')
        lignes = [f'### {rubrique}'] + lignes
    lignes = [l + ' (co-auteur : Claude)' if l.startswith('### ') and 'co-auteur' not in l else l for l in lignes]
    return f'## [{version}] - {datetime.date.today().isoformat()}\n' + '\n'.join(lignes) + '\n\n---\n\n'


def ecrire_versions(v, a, notes, rubrique):
    def sub(fichier, motif, rempl):
        p = REPO / fichier
        t = p.read_text(encoding='utf-8')
        t2, n = re.subn(motif, rempl, t, count=1)
        if n != 1:
            sys.exit(f'ÉCHEC : version introuvable dans {fichier}')
        p.write_text(t2, encoding='utf-8')
    sub('manifest.webmanifest', r'("version"\s*:\s*")[\d.]+(")', r'\g<1>' + v + r'\g<2>')
    sub('sw.js', r"const APP_VERSION = '[\d.]+';", f"const APP_VERSION = '{v}';")
    sub('index.html', r"const APP_VERSION\s*=\s*'[\d.]+';", f"const APP_VERSION='{v}';")
    sub('README.md', r'badge/version-[\d.]+-', f'badge/version-{v}-')
    cl = REPO / 'CHANGELOG.md'
    c = cl.read_text(encoding='utf-8')
    if f'## [{v}]' in c:
        sys.exit(f'ÉCHEC : le CHANGELOG a déjà une entrée {v}')
    i = c.index('## [')
    cl.write_text(c[:i] + entree_changelog(v, notes, rubrique) + c[i:], encoding='utf-8')
    print(f'  {a} -> {v} : manifest.webmanifest, sw.js, index.html, badge du README, CHANGELOG')


def ecrire_nouveautes(version, phrases):
    p = REPO / 'nouveautes.json'
    d = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
    d[version] = phrases
    corps = [f'  {json.dumps(k)}: {json.dumps(x, ensure_ascii=False)}' for k, x in d.items()]
    p.write_text('{\n' + ',\n'.join(corps) + '\n}\n', encoding='utf-8')
    print(f'  nouveautes.json : {len(phrases)} phrase(s) pour {version}')


def trailers(args):
    t = f'Co-Authored-By: {args.coauteur}'
    session = args.session or os.environ.get('CLAUDE_SESSION_URL', '')
    return t + (f'\nClaude-Session: {session}' if session else '')


def etat():
    git('fetch', '--depth=50', 'origin', REFS['dev'], REFS['main'])
    for b in ('dev', 'main'):
        try:
            v = vstr(version_manifeste(git('show', f'origin/{b}:manifest.webmanifest')))
        except SystemExit:
            v = '?'
        print(f'{b:5} {v:8} {git("log", "-1", "--format=%cd  %s", "--date=format:%d/%m %H:%M", f"origin/{b}")}')


def production(args):
    if not args.confirme:
        sys.exit("La production demande l'accord explicite de l'usager : relancer avec --confirme une fois qu'il a dit oui.")
    if git('status', '--porcelain'):
        sys.exit('ÉCHEC : modifications non enregistrées ; publier d\'abord sur dev.')
    git('fetch', '--depth=200', 'origin', REFS['dev'], REFS['main'])
    v = vstr(version_manifeste(git('show', 'origin/dev:manifest.webmanifest')))
    vm = vstr(version_manifeste(git('show', 'origin/main:manifest.webmanifest')))
    print(f'production : {vm} -> {v}')
    if args.essai:
        return
    avant = git('rev-parse', '--abbrev-ref', 'HEAD')
    git('checkout', '-B', 'main', 'origin/main')
    r = subprocess.run(['git', 'merge', '--no-ff', 'origin/dev', '-m', f'Production {v}\n\n' + trailers(args)],
                       cwd=REPO, text=True, capture_output=True)
    if r.returncode:
        git('merge', '--abort', check=False); git('checkout', avant, check=False)
        sys.exit('ÉCHEC de la fusion dev -> main :\n' + r.stdout + r.stderr)
    git('push', 'origin', 'main')
    git('checkout', avant)
    print(f'main est en {v} : GitHub Pages republie le site (1 à 2 minutes).')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--titre'); ap.add_argument('--notes'); ap.add_argument('--rubrique')
    ap.add_argument('--version'); ap.add_argument('--session')
    ap.add_argument('--coauteur', default='Claude Sonnet 5.5 <noreply@anthropic.com>')
    ap.add_argument('--essai', action='store_true'); ap.add_argument('--sans-envoi', action='store_true')
    ap.add_argument('--etat', action='store_true'); ap.add_argument('--sans-tests', action='store_true'); ap.add_argument('--dev-seulement', action='store_true')
    ap.add_argument('--production', action='store_true'); ap.add_argument('--confirme', action='store_true')
    ap.add_argument('--nouveautes'); ap.add_argument('--sans-nouveautes', action='store_true')
    args = ap.parse_args()
    if args.etat:
        return etat()
    if args.production:
        return production(args)
    if not args.titre or not args.notes:
        ap.error('--titre et --notes sont nécessaires (voir --help)')
    if not args.nouveautes and not args.sans_nouveautes:
        ap.error("--nouveautes fichier.txt (phrases simples, relues par l'usager) ou --sans-nouveautes est nécessaire")
    notes = Path(args.notes).read_text(encoding='utf-8')
    phrases = [l.strip().lstrip('-• ').strip() for l in Path(args.nouveautes).read_text(encoding='utf-8').splitlines()
               if l.strip()] if args.nouveautes else []

    etape('Récupération de dev sur GitHub')
    if git('rev-parse', '--abbrev-ref', 'HEAD') != 'dev':
        sys.exit('ÉCHEC : se placer sur la branche dev (git checkout dev).')
    print('  ' + recuperer_dev())
    ancienne = version_manifeste((REPO / 'manifest.webmanifest').read_text(encoding='utf-8'))
    nouvelle = vtuple(args.version) if args.version else ancienne[:2] + (ancienne[2] + 1,)
    if nouvelle <= ancienne:
        sys.exit(f'ÉCHEC : {vstr(nouvelle)} n\'est pas après {vstr(ancienne)}')
    print(f'  nouvelle version : {vstr(nouvelle)}')

    etape('Tests Chromium')
    if args.sans_tests or args.essai:
        print('  non lancés')
    else:
        env = dict(os.environ)
        if 'NODE_PATH' not in env:
            env['NODE_PATH'] = sh('npm', 'root', '-g', check=False)
        if subprocess.run(['node', 'tests/run_tests.js'], cwd=REPO, env=env).returncode:
            sys.exit('ÉCHEC : des tests échouent, rien n\'est publié.')

    etape('Versions, CHANGELOG, nouveautés')
    if args.essai:
        print(entree_changelog(vstr(nouvelle), notes, args.rubrique))
        print("Nouveautés pour l'usager :", phrases or '(aucune : « Petites corrections et améliorations. »)')
        print('Essai seulement : rien n\'a été écrit ni envoyé.'); return 0
    if phrases:
        ecrire_nouveautes(vstr(nouvelle), phrases)
    ecrire_versions(vstr(nouvelle), vstr(ancienne), notes, args.rubrique)

    etape('Commit')
    git('add', '-A')
    git('commit', '-q', '-m', f'Claude {vstr(nouvelle)} : {args.titre}\n\n' + trailers(args))
    print('  ' + git('log', '-1', '--format=%h %s'))
    if args.sans_envoi:
        print('Commit local seulement (--sans-envoi).'); return 0

    etape('Envoi sur dev')
    git('push', 'origin', 'HEAD:dev')
    print(f'  {vstr(nouvelle)} envoyée sur dev.')
    if args.dev_seulement:
        print('  production (main) non touchée (--dev-seulement).')
        return 0
    etape('Production (règle actuelle : dev et main systématiquement)')
    args.confirme = True
    production(args)
    return 0


if __name__ == '__main__':
    sys.exit(main())
