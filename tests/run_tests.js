// Tests Chromium de Belvédère (mode démo) : node tests/run_tests.js   (nécessite : npm i playwright)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const SRC = path.resolve(__dirname, '..');
const types = { html: 'text/html', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m); if (!c) fails++; };

// copie du site dans un dossier temporaire (le test de mise à jour y change la version)
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bv-'));
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'nouveautes.json', 'conditions.html', 'confidentialite.html', 'credits.html']) fs.copyFileSync(path.join(SRC, f), path.join(root, f));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const version = (read('sw.js').match(/APP_VERSION = '([\d.]+)'/) || [])[1];

const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0]; const f = path.join(root, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('Content-Type', types[f.split('.').pop()] || 'application/octet-stream'); r.setHeader('Cache-Control', 'max-age=600'); r.end(d); } });
}).listen(0, async () => {
  const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch();
  try {
    // ---------- 1. démo : relief, sommets, villes, recalage, panneaux, carte figée
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 })).newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(base + '?demo=1');
    await p.waitForFunction(() => window.__bv && window.__bv.prof, null, { timeout: 20000 });
    await p.waitForTimeout(2500);
    ok(await p.evaluate(() => __bv.vis.length) >= 3, 'sommets visibles en démo (≥ 3)');
    ok(await p.evaluate(() => !!__bv.nearPlace), 'ville la plus proche trouvée');
    await p.evaluate(() => { __bv.manYaw = 2.5; });
    await p.waitForTimeout(500);
    await p.click('#gpxBtn'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector('#gpxPanel').hidden && document.querySelector('#dataPanel').hidden), 'bouton GPX : seul le panneau GPX s\'ouvre');
    await p.click('#closeGpx');
    await p.click('#dataBtn'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('#gpxPanel').hidden && !document.querySelector('#dataPanel').hidden), 'bouton données : seul le panneau données s\'ouvre');
    await p.click('#closeData');
    await p.click('#shutter'); await p.waitForTimeout(400);
    const d1 = await p.evaluate(() => document.querySelector('#cardPrev').toDataURL('image/jpeg', .5));
    await p.evaluate(() => { __bv.manYaw += 5; });
    await p.waitForTimeout(800);
    await p.click('#optBw'); await p.waitForTimeout(300); await p.click('#optBw'); await p.waitForTimeout(300);
    const d2 = await p.evaluate(() => document.querySelector('#cardPrev').toDataURL('image/jpeg', .5));
    ok(d1 === d2, 'carte postale figée pendant le choix des options');
    const sw = await p.evaluate(async () => { const r = []; for (const f of ['conditions.html', 'confidentialite.html', 'credits.html']) r.push((await fetch(f)).ok); return r; });
    ok(sw.every(Boolean), 'pages Conditions, Confidentialité et Crédits accessibles');
    await p.click('#closeSheet'); await p.waitForTimeout(300);
    // caméra avant : bascule, cap opposé, carte postale, retour
    const cap = () => p.evaluate(() => +document.querySelector('#chipPos').textContent.match(/Cap (\d+)/)[1]);
    await p.waitForTimeout(500); const cap0 = await cap(), fov0 = await p.evaluate(() => __bv.fov);
    await p.click('#flipBtn'); await p.waitForTimeout(700);
    const cap1 = await cap();
    ok(await p.evaluate(() => __bv.front === true && document.querySelector('#flipBtn').getAttribute('aria-pressed') === 'true'), 'caméra avant activée');
    ok(Math.abs(((cap1 - cap0 - 180 + 540) % 360) - 180) <= 3, `cap opposé en caméra avant (${cap0}° -> ${cap1}°)`);
    ok(await p.evaluate(() => __bv.fov) !== fov0, 'champ de vision propre à la caméra avant');
    await p.screenshot({ path: process.env.BV_SHOTS ? process.env.BV_SHOTS + '/front.png' : os.tmpdir() + '/front.png' });
    await p.click('#shutter'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector('#sheet').hidden), 'carte postale créée en caméra avant');
    await p.click('#closeSheet');
    await p.click('#flipBtn'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => __bv.front === false) && Math.abs(await cap() - cap0) <= 3, 'retour à la caméra arrière, cap retrouvé');
    ok(errs.length === 0, 'aucune erreur dans la console' + (errs.length ? ' : ' + errs.join(' | ') : ''));

    // ---------- 2. mises à jour : rien ne s'installe sans accord
    const q = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const st = () => q.evaluate(() => ({ ver: document.querySelector('#ver').textContent, btn: document.querySelector('#updBtn').textContent, dot: document.querySelector('#dataBtn').classList.contains('has-update'), news: !document.querySelector('#news').hidden }));
    await q.goto(base); await q.waitForTimeout(1500); await q.reload(); await q.waitForTimeout(1500);
    ok((await st()).ver.includes(version), 'version installée affichée : ' + version);
    const [a, bb, c] = version.split('.').map(Number); const next = `${a}.${bb}.${c + 1}`;
    for (const f of ['sw.js', 'index.html']) fs.writeFileSync(path.join(root, f), read(f).replace(/APP_VERSION\s*=\s*'[\d.]+'/, `APP_VERSION='${next}'`));
    const nj = JSON.parse(read('nouveautes.json')); nj[next] = ['Phrase de test.']; fs.writeFileSync(path.join(root, 'nouveautes.json'), JSON.stringify(nj));
    await q.click('#demoBtn'); await q.waitForTimeout(400);
    await q.click('#dataBtn'); await q.click('#updBtn'); await q.waitForTimeout(3500);
    if ((await st()).news) await q.click('#newsLater');
    let s = await st();
    ok(s.btn.includes('Installer') && s.dot, 'nouvelle version détectée : bouton « Installer » et point');
    await q.reload(); await q.waitForTimeout(2500);
    if ((await st()).news) await q.click('#newsLater');
    ok((await st()).ver.includes(version) && !(await st()).ver.includes(next), 'après rechargement sans accord : ancienne version toujours servie');
    await q.click('#demoBtn'); await q.click('#dataBtn'); await q.click('#updBtn'); await q.waitForTimeout(400);
    await q.click('#newsOk'); await q.waitForTimeout(2500);
    ok((await st()).ver.includes(next), 'après « Installer maintenant » : ' + next);
  } catch (e) { console.log('ÉCHEC  exception : ' + e.message); fails++; }
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} échec(s)` : '\nTous les tests passent');
  process.exit(fails ? 1 : 0);
});
