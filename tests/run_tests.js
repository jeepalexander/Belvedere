// Tests Chromium de CimeAvue (ex-Belvédère) (mode démo) : node tests/run_tests.js   (nécessite : npm i playwright)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const SRC = path.resolve(__dirname, '..');
const types = { html: 'text/html', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', webmanifest: 'application/manifest+json' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m); if (!c) fails++; };

const swAssets = (fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8').match(/const ASSETS = \[(.*?)\]/) || [, ''])[1].split(',').map(x => x.trim().replace(/['"]/g, '')).filter(x => x && x !== './');
ok(swAssets.length >= 5 && swAssets.every(f => fs.existsSync(path.join(SRC, f))), 'tous les fichiers du service worker existent : ' + swAssets.join(', '));
// copie du site dans un dossier temporaire (le test de mise à jour y change la version)
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bv-'));
if (!swAssets.includes('index.html')) swAssets.push('index.html');
for (const f of ['sw.js', ...swAssets, ...fs.readdirSync(path.join(SRC, 'demo')).map(n => 'demo/' + n)]) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.copyFileSync(path.join(SRC, f), path.join(root, f)); }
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
    // nouveau nom et icônes (CimeAvue)
    const brand = await p.evaluate(async () => { const im = document.querySelector('#startCard h1 img'); if (im && !im.complete) await new Promise(r => { im.onload = im.onerror = r; }); const m = await (await fetch('manifest.webmanifest')).json(); return { t: document.title, alt: im && im.alt, w: im ? im.naturalWidth : 0, n: m.name, sn: m.short_name, ic: m.icons.map(i => i.src), at: document.querySelector('link[rel=apple-touch-icon]').getAttribute('href') }; });
    ok(brand.t === 'CimeAvue' && brand.alt === 'CimeAvue' && brand.w > 0 && brand.n === 'CimeAvue' && brand.sn === 'CimeAvue' && brand.ic.includes('icon-512.png') && brand.at === 'icon-180.png', `nom CimeAvue, logo de l'accueil et icônes (${brand.t}, icônes ${brand.ic.join(', ')}, ${brand.at})`);
    ok(await p.evaluate(() => !!__bv.nearPlace), 'ville la plus proche trouvée');
    // horizon plat (rien pour se repérer de gauche à droite) : le recalage auto ne doit pas faire glisser les points
    const flat = await p.evaluate(async () => {
      const S = __bv, sv = S.prof, svY = S.autoYaw; S.prof = sv.map(() => 1.5); S.autoYaw = 0;
      await new Promise(r => setTimeout(r, 6000));
      const y = S.autoYaw; S.prof = sv; S.autoYaw = svY; return y;
    });
    ok(Math.abs(flat) < 0.5, `horizon plat : pas de dérive du recalage auto (${flat.toFixed(2)}° en 6 s)`);
    await p.evaluate(() => { __bv.manYaw = 2.5; });
    await p.waitForTimeout(500);
    await p.click('#gpxBtn'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector('#gpxPanel').hidden && document.querySelector('#dataPanel').hidden), 'bouton GPX : seul le panneau GPX s\'ouvre');
    await p.click('#closeGpx');
    // disposition des boutons : lumière et boussole à gauche de la photo, caméra à sa droite, cadenas en bas à droite, données et GPX en haut à droite
    const lay = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return { sh: r('shutter'), sun: r('sunBtn'), gd: r('guideBtn'), fl: r('flipBtn'), zm: r('zoomVal'), lk: r('lock'), da: r('dataBtn'), gp: r('gpxBtn'), W: innerWidth, H: innerHeight }; });
    ok(lay.sun.right < lay.sh.left && lay.gd.right < lay.sh.left && lay.zm.left > lay.sh.right && lay.lk.left > lay.zm.right && lay.lk.bottom > lay.H - 120 && Math.abs((lay.lk.top + lay.lk.bottom) / 2 - (lay.sh.top + lay.sh.bottom) / 2) < 4, 'barre du bas : soleil, boussole, photo, jumelles, cadenas');
    ok(lay.fl.bottom < lay.sh.top && Math.abs((lay.fl.left + lay.fl.right) / 2 - (lay.sh.left + lay.sh.right) / 2) < 2, 'caméra avant/arrière au-dessus du bouton photo');
    const blk = await p.evaluate(() => { const f = document.getElementById('fog'), r = f.getBoundingClientRect(), ls = [...f.children].map(i => getComputedStyle(i)), px = c => parseFloat(((c.backdropFilter || c.webkitBackdropFilter || '').match(/blur\(([\d.]+)px/) || [])[1] || 0); return { px: ls.map(px), top: r.top, bot: r.bottom, H: innerHeight, sh: document.getElementById('shutter').getBoundingClientRect().top, under: !!(f.compareDocumentPosition(document.getElementById('ov')) & 4), pe: getComputedStyle(f).pointerEvents }; });
    ok(blk.px.length === 3 && blk.px[0] > 0 && blk.px[0] < blk.px[1] && blk.px[1] < blk.px[2] && blk.bot === blk.H && blk.top < blk.sh - 80 && blk.under && blk.pe === 'none', `effet givré : flou croissant vers le bas, sous les noms des sommets (${blk.px.join(' < ')} px, à partir de ${blk.top.toFixed(0)})`);
    const pho = await p.evaluate(() => ['#homeBtn', '#albumBtn', '#dataBtn', '#sunBtn', '#guideBtn', '#zoomVal', '#lock', '#flipBtn'].map(q => { const e = document.querySelector(q), c = getComputedStyle(e); return { q, ok: c.backgroundColor === 'rgb(255, 255, 255)' && c.color === 'rgb(10, 10, 10)' && !!e.querySelector('svg') && !e.querySelector('img') }; }));
    ok(pho.every(b => b.ok), 'boutons de la vue caméra : icônes noires sur rond blanc ' + pho.filter(b => !b.ok).map(b => b.q).join(', '));
    ok(lay.da.right > lay.W - 20 && lay.da.top < 80 && lay.gp.right <= lay.da.left && lay.gp.top < 80, 'en haut à droite : tracé GPX puis données');
    // tracé GPX parti de ta position : il commence à tes pieds (sous l'horizon), même si ses altitudes sont décalées
    const gx = await p.evaluate(() => {
      const S = __bv, pts = [];
      for (let i = 0; i <= 150; i++) { const lat = S.lat + i * 20 / 111200; pts.push(`<trkpt lat="${lat}" lon="${S.lon}"><ele>${(__bvx.elev(lat, S.lon) + 40).toFixed(1)}</ele></trkpt>`); }
      const t0 = performance.now();
      __bvx.setGpx(`<gpx><trk><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      const ms = performance.now() - t0, g = S.gpxProj, r = { a0: g[0].ang, a5: g[5].ang, hid0: g[0].hid, ms };
      S.gpxPts = null; S.gpxProj = null; S.showGpx = false; __bvx.refreshGpxPanel();
      return r;
    });
    ok(gx.a0 < -20 && gx.a5 < -0.5 && !gx.hid0, `tracé GPX posé au sol : départ à ${gx.a0.toFixed(1)}°, à 100 m ${gx.a5.toFixed(1)}° (sous l'horizon), calcul ${gx.ms.toFixed(0)} ms`);
    // profil du tracé : nom, position marquée, ce qui reste ; masqué au choix
    const pf = await p.evaluate(async () => {
      const S = __bv, pts = [];
      for (let i = -40; i <= 120; i++) { const lat = S.lat + i * 25 / 111200; pts.push(`<trkpt lat="${lat}" lon="${S.lon}"></trkpt>`); }
      __bvx.setGpx(`<gpx><trk><name>Boucle d'essai</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      await new Promise(r => setTimeout(r, 700));
      const q = id => document.getElementById(id), r = { vis: !q('gpxProf').hidden, name: q('gpName').textContent, km: q('gpKm').textContent, st: q('gpSt').textContent, dot: !!q('gpSvg').querySelector('circle'), path: q('gpSvg').querySelectorAll('path').length };
      document.getElementById('gpxBtn').click(); await new Promise(r => setTimeout(r, 100));
      r.info = q('gpxInfo').textContent; r.sw = q('gpxToggle').getAttribute('aria-checked') + q('gpxProfBtn').getAttribute('aria-checked'); r.sunBox = !q('gpxSunBox').hidden;
      r.imp = q('impGpx').textContent; r.dl = q('dlGpx').hidden;
      document.getElementById('gpxProfBtn').click(); await new Promise(r => setTimeout(r, 500));
      r.off = q('gpxProf').hidden; r.sw2 = q('gpxProfBtn').getAttribute('aria-checked'); r.sunOff = q('gpxSunBox').hidden;
      document.getElementById('gpxToggle').click(); r.open = !q('gpxPanel').hidden; r.sw3 = q('gpxToggle').getAttribute('aria-checked');
      document.getElementById('gpxToggle').click(); document.getElementById('closeGpx').click();
      document.getElementById('gpxProfBtn').click();
      S.gpxPts = null; S.gpxProj = null; S.gpxProf = null; S.showGpx = false; __bvx.refreshGpxPanel();
      return r;
    });
    ok(pf.vis && pf.name === "Boucle d'essai" && /^1,0 \/ 4,0 km$/.test(pf.km) && /Reste 3,0 km/.test(pf.st) && pf.dot && pf.path >= 3 && pf.off, `profil du tracé affiché en bas, position marquée (${pf.km} ; ${pf.st}), masquable`);
    ok(pf.info === "Boucle d'essai · 4,0 km" && pf.sw === 'truetrue' && pf.sunBox && pf.sw2 === 'false' && pf.sunOff && pf.open && pf.sw3 === 'false' && pf.imp === 'Changer de tracé' && pf.dl, `panneau Tracé GPX simplifié : « ${pf.info} », deux interrupteurs (tracé, profil), réglages du départ seulement avec le profil, le panneau reste ouvert`);
    // soleil et ombre sur le tracé : l'ombre suit la vraie crête ; heure de passage, couleurs et phrase sous le profil ; rythme
    const ss = await p.evaluate(async () => {
      const S = __bv, X = __bvx, r = { shade: null, sun: null };
      for (let m = 6 * 60; m < 18 * 60 && (r.shade == null || r.sun == null); m += 2) {
        const t = new Date(2026, 11, 15, 0, m), sp = X.AS.sunPos(t, S.lat, S.lon); if (sp.alt < 0.5) continue;
        const hz = S.prof[Math.round(sp.az * 4) % 1440];
        if (r.shade == null && sp.alt < hz - 1) r.shade = X.sunState(S.lat, S.lon, S.h0 - 1.7, t);
        if (r.sun == null && sp.alt > hz + 1) r.sun = X.sunState(S.lat, S.lon, S.h0 - 1.7, t);
      }
      r.night = X.sunState(S.lat, S.lon, S.h0 - 1.7, new Date(2026, 11, 15, 1, 0));
      const pts = [];
      for (let i = 0; i <= 300; i++) pts.push(`<trkpt lat="${S.lat + 0.004 + i * 35 / 111200}" lon="${S.lon + Math.sin(i / 50) * 900 / 78000}"></trkpt>`);
      X.setGpx(`<gpx><trk><name>Soleil</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      S.gpxDep = new Date(2026, 11, 15, 11, 0); await new Promise(q => setTimeout(q, 600));
      const q = id => document.getElementById(id);
      r.txt = q('gpSun').textContent; r.st = q('gpSt').textContent; r.cols = [...new Set([...q('gpSvg').querySelectorAll('path[data-st]')].map(e => e.dataset.st))].join(',');
      r.hours = q('gpSvg').querySelectorAll('.gpH').length; r.arrN = S.gpxSun.arr - S.gpxDep;
      document.getElementById('gpxPace_rapide').click(); await new Promise(q => setTimeout(q, 600));
      r.arrR = S.gpxSun.arr - S.gpxDep; document.getElementById('gpxPace_normal').click();
      S.gpxDep = null; S.gpxPts = null; S.gpxProj = null; S.gpxProf = null; S.showGpx = false; X.refreshGpxPanel();
      return r;
    });
    ok(ss.shade === 'shade' && ss.sun === 'sun' && ss.night === 'night', `soleil sur le tracé : ombre quand la crête cache le soleil, soleil sinon, nuit (${ss.shade}, ${ss.sun}, ${ss.night})`);
    ok(/Arrivée .* vers \d+ h \d\d/.test(ss.st) && /\d+ h \d\d/.test(ss.txt) && /Départ à 11 h 00/.test(ss.txt) && ss.cols.includes('sun') && ss.hours >= 3, `soleil sur le tracé : heure d'arrivée, heures de passage, couleurs (${ss.cols}) et phrase : « ${ss.txt} »`);
    ok(ss.arrR < ss.arrN * 0.85, `soleil sur le tracé : rythme rapide, arrivée plus tôt (${Math.round(ss.arrN / 60000)} → ${Math.round(ss.arrR / 60000)} min)`);
    // belvédères du tracé : même visibilité que la vue caméra, points les plus riches en sommets, annonce et liste
    const bv = await p.evaluate(async () => {
      const S = __bv, X = __bvx, vis = new Set(S.vis.map(v => v.key)); let agree = 0, tot = 0;
      for (const pk of S.peaks.values()) { const b = X.seesPeak(S.lat, S.lon, S.h0, pk); tot++; if (b === vis.has(pk.id)) agree++; }
      const pts = [];
      for (let i = -60; i <= 300; i++) pts.push(`<trkpt lat="${S.lat + i * 35 / 111200}" lon="${S.lon + Math.sin(i / 50) * 900 / 78000 + i * 10 / 78000}"></trkpt>`);
      X.setGpx(`<gpx><trk><name>Belvédères</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      const t0 = performance.now(); while (!S.gpxBelv && performance.now() - t0 < 8000) await new Promise(q => setTimeout(q, 50));
      const ms = performance.now() - t0; await new Promise(q => setTimeout(q, 600));
      document.getElementById('gpxBtn').click(); await new Promise(q => setTimeout(q, 200));
      const r = { agree, tot, ms, tops: S.gpxBelv ? S.gpxBelv.tops.length : 0, best: S.gpxBelv ? S.gpxBelv.best : 0, eyes: document.querySelectorAll('#gpSvg .gpBv').length,
        txt: document.getElementById('gpBelv').textContent, list: document.querySelectorAll('#gpxBelvList li').length };
      document.getElementById('closeGpx').click();
      S.gpxDep = null; S.gpxPts = null; S.gpxProj = null; S.gpxProf = null; S.gpxBelv = null; S.showGpx = false; X.refreshGpxPanel();
      return r;
    });
    ok(bv.agree >= bv.tot - 1, `belvédères : même visibilité des sommets que la vue caméra (${bv.agree}/${bv.tot})`);
    ok(bv.tops >= 1 && bv.best >= 3 && bv.eyes >= 1 && bv.list === bv.tops && bv.ms < 4000, `belvédères du tracé : ${bv.tops} trouvé(s), jusqu'à ${bv.best} sommets, calcul ${Math.round(bv.ms)} ms`);
    ok(/Belvédère dans [\d,]+ km : \d+ sommets visibles \(\d+ ici\)/.test(bv.txt), `belvédères : annonce sous le profil « ${bv.txt} »`);
    // d'où voit-on ce sommet : bouton de la fiche, carte verte (même calcul que la vue caméra, au pas de 100 m), ta position, effacer
    const dv = await p.evaluate(async () => {
      const S = __bv, X = __bvx, pk = [...S.peaks.values()].find(q => q.name === "Pic de l'Aube"), seen = S.vis.some(v => v.key === pk.id);
      X.openPeak(S.vis.find(v => v.key === pk.id)); document.getElementById('pkSeen').click(); await new Promise(q => setTimeout(q, 400));
      const r = { open: !document.getElementById('topView').hidden, name: document.getElementById('tvName').textContent, info: document.getElementById('tvSeenInfo').textContent, seen, ms: X.TV.seen.ms };
      let agree = 0, tot = 0;
      for (let i = 0; i < 160; i++) {
        const a = i * 2.4, dd = 1500 + (i * 137) % 15000, la = pk.lat + Math.cos(a) * dd / 111200, lo = pk.lon + Math.sin(a) * dd / (111200 * Math.cos(pk.lat * Math.PI / 180));
        const v = X.seenAt(la, lo); if (v < 0) continue; tot++; if ((v === 1) === X.seesPeak(la, lo, X.elev(la, lo) + 1.7, pk)) agree++;
      }
      r.agree = agree; r.tot = tot;
      const cv = document.getElementById('tvMap'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let g = 0;
      for (let i = 0; i < d.length; i += 16) if (d[i + 1] > d[i] + 40 && d[i + 1] > d[i + 2] + 25) g++;
      r.green = g;
      document.getElementById('tvSeenX').click(); await new Promise(q => setTimeout(q, 200));
      r.closed = document.getElementById('topView').hidden && !X.TV.seen;
      return r;
    });
    ok(dv.open && /D’où voit-on Pic de l'Aube/.test(dv.name) && dv.info.includes(dv.seen ? 'visible d’ici' : 'caché d’ici') && dv.green > 500 && dv.closed, `d'où voit-on ce sommet : carte verte depuis la fiche, « ${dv.info} », calcul ${Math.round(dv.ms)} ms, effacé par ×`);
    ok(dv.tot > 100 && dv.agree / dv.tot > 0.9, `d'où voit-on ce sommet : carte d'accord avec le calcul de la vue caméra (${dv.agree}/${dv.tot})`);
    // montrer au groupe : code QR du sommet (lien ?voir=…) ; le téléphone qui l'ouvre suit ce sommet
    const qr = await p.evaluate(async () => {
      const S = __bv, X = __bvx, pk = [...S.peaks.values()].find(q => q.name === "Pic de l'Aube");
      X.openPeak(S.vis.find(v => v.key === pk.id)); document.getElementById('pkShare').click(); await new Promise(q => setTimeout(q, 200));
      const cv = document.getElementById('qrCv'), M = X.QR.make(S.shareUrl), n = M.length;
      const finder = [[0, 0], [n - 7, 0], [0, n - 7]].every(([x, y]) => M[y][x] && M[y][x + 6] && M[y + 6][x] && !M[y + 1][x + 1] && M[y + 3][x + 3]);
      const r = { open: !document.getElementById('qrPanel').hidden, url: S.shareUrl, w: cv.width, n, finder, name: document.getElementById('qrName').textContent };
      document.getElementById('qrClose').click(); return r;
    });
    ok(qr.open && /\?voir=\d+\.\d{5},\d+\.\d{5},\d+,Pic%20de%20l'Aube$/.test(qr.url) && qr.w === (qr.n + 8) * 6 && qr.finder && (qr.n - 17) % 4 === 0, `montrer au groupe : code QR ${qr.n}×${qr.n} du lien ${qr.url.replace(/^.*\?/, '?')}`);
    {
      const g = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
      await g.goto(base + qr.url.replace(/^.*\?/, '?demo=1&'));
      await g.waitForFunction(() => window.__bv && window.__bv.prof, null, { timeout: 20000 });
      const r1 = await g.evaluate(() => { const S = __bv, t = S.peaks.get(S.track); return { name: t && t.name, url: location.search }; });
      await g.goto(base + '?demo=1&voir=45.95000,6.95000,2222,Sommet%20du%20guide');
      await g.waitForFunction(() => window.__bv && window.__bv.prof, null, { timeout: 20000 }); await g.waitForTimeout(400);
      const r2 = await g.evaluate(() => { const S = __bv, t = S.peaks.get(S.track); return { name: t && t.name, ele: t && t.ele, info: S.trackInfo && S.trackInfo.name }; });
      await g.context().close();
      ok(r1.name === "Pic de l'Aube" && r1.url === '?demo=1' && r2.name === 'Sommet du guide' && r2.ele === 2222 && r2.info === 'Sommet du guide', `code QR ouvert : le sommet montré est suivi (${r1.name} ; sommet inconnu ajouté : ${r2.name})`);
    }
    // ciel de nuit : planètes à l'opposition à 12 h du Soleil, cœur de la Voie lactée, étoiles dessinées la nuit seulement, au-dessus de la crête
    const ns = await p.evaluate(async () => {
      const S = __bv, X = __bvx, h = c => ((c.ra * 12 / Math.PI) + 24) % 24, sunRa = d => h(X.AS.sun(X.AS.days(d)));
      const opp = [['Jupiter', Date.UTC(2026, 0, 10)], ['Saturne', Date.UTC(2025, 8, 21)], ['Mars', Date.UTC(2025, 0, 16)]].map(([n, t]) => { const d = new Date(t), e = Math.abs(((h(X.planetRaDec(n, d)) - sunRa(d) + 24) % 24) - 12); return e; });
      const gc = X.galEq(0, 0), h0 = S.demoHeading, p0 = S.demoPitch;
      S.demoHeading = 120; S.demoPitch = 18; S.sunAt = new Date(Date.UTC(2026, 11, 15, 21, 0)); await new Promise(q => setTimeout(q, 400)); const night = S.skyDrawn;
      S.sunAt = new Date(Date.UTC(2026, 11, 15, 11, 0)); await new Promise(q => setTimeout(q, 400)); const day = S.skyDrawn;
      S.demoHeading = 215; S.demoPitch = 14; await new Promise(q => setTimeout(q, 400)); const dayP = (S.dayPlanets || []).join(',');
      S.sunAt = null; S.demoHeading = h0; S.demoPitch = p0;
      const ev = X.nightEvents(new Date(2026, 6, 15)).map(e => e.name);
      return { opp: Math.max(...opp), gcRa: h(gc), gcDec: gc.dec * 180 / Math.PI, night, day, dayP, ev };
    });
    ok(ns.opp < 0.4 && Math.abs(ns.gcRa - 17.76) < 0.05 && Math.abs(ns.gcDec + 28.94) < 0.1, `ciel de nuit : planètes à l'opposition (écart ${ns.opp.toFixed(2)} h), cœur de la Voie lactée ${ns.gcRa.toFixed(2)} h ${ns.gcDec.toFixed(1)}°`);
    {
      const nm = await p.evaluate(async () => { const S = __bv, h0 = S.demoHeading, p0 = S.demoPitch, at = S.sunAt; S.sunAt = new Date(Date.UTC(2026, 11, 15, 21, 0)); S.demoHeading = 120; S.demoPitch = 18;
        await new Promise(r => setTimeout(r, 600)); const n = (S.skyNames || []).slice(); S.sunAt = at; S.demoHeading = h0; S.demoPitch = p0; await new Promise(r => setTimeout(r, 300)); return n; });
      ok(nm.includes('Orion') && nm.includes('Bételgeuse') && nm.includes('Sirius'), `ciel de nuit : noms des étoiles et des constellations (${nm.slice(0, 6).join(', ')}…)`);
    }
    ok(ns.dayP === 'Vénus', `planètes de jour : ${ns.dayP} dessinée en plein jour (15 décembre, 12 h)`);
    ok(ns.night >= 5 && !ns.day && ns.ev.includes('Cœur de la Voie lactée'), `ciel de nuit : ${ns.night} astres dessinés la nuit, aucun le jour ; nuit du 15 juillet : ${ns.ev.join(', ')}`);
    // repère enregistré : posé à ta position ou au loin, gardé dans le téléphone, vu dans la caméra (même caché), dans le mode guide ; retiré
    const mk = await p.evaluate(async () => {
      const S = __bv, X = __bvx, cos = Math.cos(S.lat * Math.PI / 180), h0 = S.demoHeading, p0 = S.demoPitch;
      document.getElementById('guideBtn').click(); await new Promise(q => setTimeout(q, 100));
      document.getElementById('guideMark').click(); await new Promise(q => setTimeout(q, 100));
      document.getElementById('markOk').click(); // voiture, à ta position
      X.openMarks({ lat: S.lat + 1200 / 111200, lon: S.lon + 250 / (111200 * cos) });
      document.querySelector('#markKinds [data-k="water"]').click(); document.getElementById('markName').value = 'Source du test'; document.getElementById('markOk').click();
      const saved = JSON.parse(localStorage.getItem('bv.marks') || '[]').map(m => m.name);
      const src = S.markVis.find(m => m.name === 'Source du test');
      S.demoHeading = src.az; S.demoPitch = 0; await new Promise(q => setTimeout(q, 500));
      const hit = S.hits.find(h => h.p.key === src.key), guide = X.guideItems().some(g => g.key === src.key);
      document.getElementById('markClose').click(); document.getElementById('closeGuide').click();
      window.__mk = { h0, p0, key: src.key, xy: hit ? [(hit.box[0] + hit.box[2]) / 2, (hit.box[1] + hit.box[3]) / 2] : null };
      return { saved, hidden: src.hidden, d: src.d, hit: !!hit, guide };
    });
    if (mk.hit) { const xy = await p.evaluate(() => __mk.xy); await p.mouse.click(xy[0], xy[1]); await p.waitForTimeout(250); mk.coupe = await p.evaluate(() => { const t = document.getElementById('cpName').textContent; document.getElementById('cpClose').click(); return t; }); }
    mk.left = await p.evaluate(async () => {
      const S = __bv, X = __bvx, { h0, p0 } = __mk, r = {};
      X.openMarks(); [...document.querySelectorAll('#markList .mkGo')].find(b => b.textContent.startsWith('Source du test')).click();
      r.follow = S.track === __mk.key && document.getElementById('markPanel').hidden;
      X.openMarks(); const on = document.querySelector('#markList .mkGo.on'); r.tag = !!on && on.textContent.includes('Suivi'); on.click(); r.unfollow = S.track == null;
      r.title = document.querySelector('#markPanel h2').textContent;
      for (const b of [...document.querySelectorAll('#markList .mkDel')]) b.click();
      r.left = S.marks.length + JSON.parse(localStorage.getItem('bv.marks') || '[]').length; document.getElementById('markClose').click();
      S.demoHeading = h0; S.demoPitch = p0; return r;
    });
    ok(mk.saved.join() === 'Voiture,Source du test' && Math.abs(mk.d - 1226) < 5 && mk.hit && mk.guide && mk.coupe === 'Coupe vers Source du test' && mk.left.left === 0 && mk.left.follow && mk.left.tag && mk.left.unfollow && mk.left.title === 'Enregistrer un repère',
      `repères : posés et gardés (${mk.saved.join(', ')}), vus dans la caméra à ${Math.round(mk.d)} m${mk.hidden ? ' (caché)' : ''}, dans le mode guide, coupe au toucher, suivi en touchant la liste, retirés`);
    // sommet à voix haute : appui long sur un nom (sans ouvrir la coupe), bouton « Écouter » de la fiche
    {
      const box = await p.evaluate(() => { const S = __bv, said = []; window.__said = said; window.__speak = window.speechSynthesis && window.speechSynthesis.speak; if (window.speechSynthesis) window.speechSynthesis.speak = u => said.push(u.text + '|' + u.lang); const pk = S.vis.find(v => v.name === "Pic de l'Aube"); const h = S.hits.find(x => x.p.key === pk.key); return h && h.box; });
      await p.mouse.move((box[0] + box[2]) / 2, (box[1] + box[3]) / 2); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); await p.waitForTimeout(200);
      const vs = await p.evaluate(() => { const r = { said: window.__said.slice(), coupe: !document.getElementById('coupe').hidden, toast: !document.getElementById('sayToast').hidden };
        __bvx.openPeak(__bv.vis.find(v => v.name === 'Aiguille Rouge')); document.getElementById('pkSay').click(); r.said2 = window.__said[window.__said.length - 1]; document.getElementById('pkClose').click(); return r; });
      ok(/^[^,]+, \d+ mètres, à [\d,]+ kilomètres, vers le [a-z-]+\.\|fr-FR$/.test(vs.said[0] || '') && !vs.coupe && vs.toast && /^Aiguille Rouge, /.test(vs.said2 || ''), `sommet à voix haute : « ${(vs.said[0] || '').split('|')[0]} », la coupe ne s'ouvre pas, bouton Écouter de la fiche`);
    }
    // jumelles : boutons, pincer à deux doigts ; la vue s'agrandit autour du centre et les sommets restent posés au même endroit du paysage
    {
      const z = await p.evaluate(async () => {
        const S = __bv, X = __bvx, W = innerWidth, H = innerHeight, r = {}, wait = ms => new Promise(f => setTimeout(f, ms));
        const pr1 = X.projector(W, H), dc = q => { const t = pr1.P(q.az, q.ang); return t ? Math.hypot(t[0] - W / 2, t[1] - H / 2) : 1e9; };
        const pk = S.vis.slice().sort((a, b) => dc(a) - dc(b))[0], p1 = pr1.P(pk.az, pk.ang);
        const v = document.getElementById('zoomVal'); r.btn1 = !document.getElementById('zoomIn').offsetParent;
        v.click(); r.z2 = S.zoom; document.getElementById('zoomIn').click(); r.z3 = S.zoom;
        const p3 = X.projector(W, H).P(pk.az, pk.ang);
        r.err = Math.hypot(p3[0] - (W / 2 + 3 * (p1[0] - W / 2)), p3[1] - (H / 2 + 3 * (p1[1] - H / 2)));
        r.bg = document.getElementById('bg').style.transform; r.txt = v.textContent;
        await wait(300); const pr3 = X.projector(W, H), hs = S.hits.filter(x => S.vis.includes(x.p));
        r.lab = hs.length; r.labOk = hs.every(x => { const q = pr3.P(x.p.az, x.p.ang); return q && q[0] >= x.box[0] - 1 && q[0] <= x.box[2] + 1 && q[1] > x.box[3]; }); // chaque nom au-dessus de son sommet
        document.getElementById('zoomOut').click(); r.zOut = S.zoom; v.click(); r.z1 = S.zoom; r.bg1 = document.getElementById('bg').style.transform;
        // pincer : deux doigts qui s'écartent du simple au double
        const ov = document.getElementById('ov'), ev = (type, id, x) => ov.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: H / 2, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }));
        const y0 = S.manYaw, spc = ov.setPointerCapture; ov.setPointerCapture = () => {}; S.locked = false;
        ev('pointerdown', 1, W / 2 - 50); ev('pointerdown', 2, W / 2 + 50); ev('pointermove', 1, W / 2 - 100); ev('pointermove', 2, W / 2 + 100); ev('pointerup', 1, W / 2 - 100); ev('pointerup', 2, W / 2 + 100);
        r.pinch = S.zoom; r.yaw = S.manYaw - y0; ov.setPointerCapture = spc; S.locked = true; S.manYaw = y0; X.setZoom(1); await wait(400);
        return r;
      });
      ok(z.btn1 && z.z2 === 2 && z.z3 === 3 && z.zOut === 2 && z.z1 === 1 && z.txt === '×3' && z.bg === 'scale(3)' && z.bg1 === '' && z.err < 0.01 && z.lab > 0 && z.labOk,
        `jumelles : ×2, ×3 (« ${z.txt} »), retour ×1 ; sommets au même endroit du paysage agrandi (écart ${z.err.toFixed(3)} px), ${z.lab} nom(s) au-dessus de leur sommet`);
      ok(Math.abs(z.pinch - 2) < 0.05 && Math.abs(z.yaw) < 1e-9, `jumelles : pincer à deux doigts (×${z.pinch.toFixed(2)}), sans faire glisser le profil`);
    }
    // cols, lacs et refuges dans la vue caméra (OpenStreetMap) : dessinés s'ils se voient, touchables, masquables
    {
      const r0 = await p.evaluate(() => { const S = __bv; return { kinds: [...new Set(S.visPoi.map(v => v.poi))].sort().join(','), drawn: S.hits.filter(h => h.p.poi).map(h => h.p.name) }; });
      ok(r0.kinds === 'col,hut,lake' && r0.drawn.includes("Lac de l'Aube"), `cols, lacs et refuges visibles dans la vue (${r0.drawn.join(', ')})`);
      const box = await p.evaluate(() => __bv.hits.find(h => h.p.name === "Lac de l'Aube").box);
      await p.mouse.click((box[0] + box[2]) / 2, (box[1] + box[3]) / 2); await p.waitForTimeout(300);
      const r1 = await p.evaluate(() => { const r = { coupe: !document.getElementById('coupe').hidden };
        __bvx.openPeak(__bv.visPoi.find(v => v.name === 'Col de la Combe')); r.sub = document.getElementById('pkSub').textContent; document.getElementById('pkClose').click();
        document.getElementById('cpClose').click();
        // toujours affichés : plus de bouton pour les masquer ; position GPS en bas de la vue caméra, sous les boutons
        r.gps = document.getElementById('gpsBar').textContent; const gb = document.getElementById('gpsBar').getBoundingClientRect(), sb = document.getElementById('shutter').getBoundingClientRect(); r.gpsUnder = gb.top >= sb.bottom - 1 && gb.bottom <= innerHeight;
        return r; });
      const r2 = await p.evaluate(() => document.getElementById('optPoi') ? 'bouton' : 'sans bouton');
      // lecture de la réponse Overpass : col, selle, lac (centre d'un chemin), refuge
      const r3 = await p.evaluate(() => { const S = __bv, c = new Map(S.cols), l = new Map(S.lakes);
        __bvx.addPeaks([{ type: 'node', id: 91, lat: 45.95, lon: 6.9, tags: { mountain_pass: 'yes', name: 'Col Test', ele: '2 101' } }, { type: 'node', id: 92, lat: 45.96, lon: 6.9, tags: { natural: 'saddle', name: 'Selle Test' } }, { type: 'way', id: 93, center: { lat: 45.97, lon: 6.91 }, tags: { natural: 'water', water: 'lake', name: 'Lac Test' } }]);
        const r = [S.cols.has(91) && S.cols.get(91).ele === 2101, S.cols.has(92), S.lakes.has('way93')]; S.cols = c; S.lakes = l; __bvx.computePoi(); return r.join(','); });
      ok(r1.coupe && /^Col · /.test(r1.sub) && r2 === 'sans bouton' && /^\d+,\d{5}° N · \d+,\d{5}° E \(démo\)$/.test(r1.gps) && r1.gpsUnder && r3 === 'true,true,true', `toucher un lac ouvre la coupe, fiche « ${r1.sub} », toujours affichés (${r2}), « ${r1.gps} », lecture OpenStreetMap (${r3})`);
    }
    // tracé qui passe sous tes pieds sans point tout près (8 m derrière, 7 m devant), téléphone incliné vers le sol :
    // il rejoint quand même le bas de l'écran (segment coupé au plan de la caméra au lieu d'être effacé)
    const low = await p.evaluate(async () => {
      const S = __bv, pts = [], k = 0;
      for (let i = -3; i <= 200; i++) pts.push(`<trkpt lat="${S.lat + (i * 15 + 7) / 111200}" lon="${S.lon}"></trkpt>`);
      const h0 = S.demoHeading, p0 = S.demoPitch; S.demoHeading = 0; S.demoPitch = -30;
      __bvx.setGpx(`<gpx><trk><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      await new Promise(r => setTimeout(r, 400));
      const cv = document.querySelector('#ov'), c = cv.getContext('2d'), y0 = Math.round(cv.height * 0.72), d = c.getImageData(0, y0, cv.width, Math.round(cv.height * 0.14)).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140 && d[i + 3] > 200) n++;
      S.gpxPts = null; S.gpxProj = null; S.showGpx = false; __bvx.refreshGpxPanel(); S.demoHeading = h0; S.demoPitch = p0;
      return n;
    });
    ok(low > 30, `tracé passant sous tes pieds : il descend jusqu'en bas de l'écran (${low} pixels jaunes)`);
    // vue de haut du tracé : bascule depuis le profil, carte nord en haut avec relief, tracé, départ, position ; zoom, me suivre, retour caméra
    {
      await p.evaluate(async () => {
        const S = __bv, pts = [];
        for (let i = -40; i <= 160; i++) { const a = i / 60; pts.push(`<trkpt lat="${S.lat + Math.sin(a) * 1500 / 111200 + i * 8 / 111200}" lon="${S.lon + i * 20 / (111200 * Math.cos(S.lat * Math.PI / 180))}"></trkpt>`); }
        __bvx.setGpx(`<gpx><trk><name>Tour d'essai</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
        await new Promise(r => setTimeout(r, 600));
      });
      ok(await p.evaluate(() => { const b = document.getElementById('gpTop').getBoundingClientRect(); return !document.getElementById('gpxProf').hidden && b.width > 40; }), 'vue de haut : bouton « Vue de haut » sur le profil du tracé');
      await p.click('#gpTop'); await p.waitForTimeout(500);
      const tv = await p.evaluate(() => {
        const cv = document.getElementById('tvMap'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let yel = 0, blue = 0, green = 0, tint = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r > 240 && g > 190 && g < 215 && b < 110) yel++;
          if (r < 70 && g > 120 && g < 160 && b > 240) blue++;
          if (r < 100 && g > 180 && b > 120 && b < 160) green++;
          if (Math.abs(r - g) < 40 && r > 60) tint++;
        }
        return { open: !document.getElementById('topView').hidden, yel, blue, green, tint, n: d.length / 4, name: document.getElementById('tvName').textContent, info: document.getElementById('tvInfo').textContent, sc: document.getElementById('tvScTxt').textContent };
      });
      ok(tv.open && tv.yel > 300 && tv.blue > 30 && tv.green > 30 && tv.tint > tv.n * 0.3 && tv.name === "Tour d'essai", `vue de haut : relief ombré, tracé jaune, départ et ta position (${tv.yel} px jaunes, ${tv.blue} px bleus, « ${tv.info} », échelle ${tv.sc})`);
      const m0 = await p.evaluate(() => __bvx.TV.mpp);
      await p.click('#tvPlus'); await p.waitForTimeout(200);
      ok(await p.evaluate(m => __bvx.TV.mpp < m * 0.7, m0), 'vue de haut : le bouton + zoome');
      await p.click('#tvMe'); await p.waitForTimeout(300);
      const me = await p.evaluate(() => { const T = __bvx.TV, S = __bv, y = (S.lat - T.ref.lat) * Math.PI / 180 * 6371000; return T.follow && Math.abs(T.cy - y) < 1; });
      ok(me, 'vue de haut : « me centrer » suit ta position');
      await p.mouse.move(200, 500); await p.mouse.down(); await p.mouse.move(260, 560, { steps: 4 }); await p.mouse.up();
      ok(await p.evaluate(() => !__bvx.TV.follow), 'vue de haut : déplacer la carte du doigt arrête le suivi');
      // refuges sur la carte (maisons brunes)
      const hut = await p.evaluate(async () => {
        const T = __bvx.TV, h = [...__bv.huts.values()][0]; T.follow = false; T.cx = 0; T.cy = 0; T.mpp = 15; T.ref = { lat: h.lat, lon: h.lon };
        await new Promise(r => setTimeout(r, 500));
        const cv = document.getElementById('tvMap'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] === 160 && d[i + 1] === 82 && d[i + 2] === 45) n++;
        return n;
      });
      ok(hut > 20, `vue de haut : refuges dessinés (${hut} px)`);
      // boussole de la carte : ta direction en haut, choix gardé
      await p.evaluate(() => { __bv.demoHeading = 90; });
      await p.click('#tvN'); await p.waitForTimeout(1500);
      const rot = await p.evaluate(() => ({ on: __bvx.TV.rot, th: __bvx.TV.th, ls: localStorage.getItem('bv.tvRot'), pr: document.getElementById('tvN').getAttribute('aria-pressed'), f: __bvx.TV.follow }));
      ok(rot.on && Math.abs(rot.th - 90) < 6 && rot.ls === '1' && rot.pr === 'true' && rot.f, `vue de haut : carte tournée selon ta direction (cap ${rot.th.toFixed(1)}°), choix gardé`);
      await p.click('#tvN'); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !__bvx.TV.rot && __bvx.TV.th === 0 && localStorage.getItem('bv.tvRot') === '0'), 'vue de haut : retour au nord en haut');
      await p.evaluate(() => { __bv.demoHeading = 0; });
      await p.click('#tvBack'); await p.waitForTimeout(200);
      ok(await p.evaluate(() => document.getElementById('topView').hidden && __bv.started), 'vue de haut : « Vue caméra » revient à la caméra');
      await p.evaluate(() => { const S = __bv; S.gpxPts = null; S.gpxProj = null; S.gpxProf = null; S.showGpx = false; __bvx.refreshGpxPanel(); });
    }
    // tracé créé depuis ta position, mais le GPS te place 30 m à côté de son départ (intérieur) :
    // le tracé est recalé pour partir de tes pieds, donc du bas de l'écran
    const glue = await p.evaluate(async () => {
      const S = __bv, pts = [], k = 111200 * Math.cos(S.lat * Math.PI / 180);
      for (let i = 0; i <= 200; i++) pts.push(`<trkpt lat="${S.lat + i * 15 / 111200}" lon="${S.lon + 30 / k}"></trkpt>`);
      const h0 = S.demoHeading, p0 = S.demoPitch; S.demoHeading = 0; S.demoPitch = -30;
      __bvx.setGpx(`<gpx><trk><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
      await new Promise(r => setTimeout(r, 400));
      const cv = document.querySelector('#ov'), c = cv.getContext('2d'), y0 = Math.round(cv.height * 0.72), d = c.getImageData(0, y0, cv.width, Math.round(cv.height * 0.14)).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140 && d[i + 3] > 200) n++;
      const far = S.gpxProj[100], feet = S.gpxFeet;
      S.gpxPts = null; S.gpxProj = null; S.showGpx = false; __bvx.refreshGpxPanel(); S.demoHeading = h0; S.demoPitch = p0;
      return { n, feet: !!feet, farD: far.d };
    });
    ok(glue.n > 30 && glue.feet && Math.abs(glue.farD - Math.hypot(1500, 30)) < 2, `départ du tracé à 30 m (GPS) : recalé sous tes pieds (${glue.n} pixels jaunes en bas), le tracé lointain ne bouge pas`);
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
    // ---------- sommets cachés, fiche, suivi, refuges
    await p.evaluate(() => { __bv.demoHeading = 346; __bv.autoAt = performance.now() + 1e9; }); // figé : les étiquettes ne bougent plus
    await p.waitForTimeout(800);
    ok(await p.evaluate(() => __bv.hid.length >= 1 && __bv.hid.every(h => h.hidden)), 'sommets cachés détectés en démo : ' + await p.evaluate(() => __bv.hid.map(h => h.name + ' (derrière ' + h.behind + ')').join(', ')));
    ok(await p.evaluate(() => __bv.hits.some(h => h.p.hidden)), 'un sommet caché est dessiné et touchable');
    await p.screenshot({ path: (process.env.BV_SHOTS || os.tmpdir()) + '/hidden.png' });
    const hit = await p.evaluate(() => { const free = x => { const e = document.elementFromPoint((x.box[0] + x.box[2]) / 2, (x.box[1] + x.box[3]) / 2); return e && e.id === 'ov'; }; const h = __bv.hits.find(x => !x.p.hidden && free(x)) || __bv.hits.find(free); return { x: (h.box[0] + h.box[2]) / 2, y: (h.box[1] + h.box[3]) / 2, name: h.p.name, key: h.p.key }; });
    await p.mouse.click(hit.x, hit.y); await p.waitForTimeout(300);
    const cp = await p.evaluate(k => ({ open: !document.querySelector('#coupe').hidden, t: document.querySelector('#cpName').textContent, pts: (document.querySelector('#cpSvg path') || { getAttribute: () => '' }).getAttribute('d').split('L').length, info: document.querySelector('#cpInfo').textContent, sel: __bv.sel === k, prof: document.querySelector('#gpxProf').hidden }), hit.key);
    ok(cp.open && cp.t === 'Coupe vers ' + hit.name.split(' / ')[0] && cp.pts > 50 && /Sommet/.test(cp.info) && cp.sel, 'toucher un nom ouvre la coupe du relief vers lui, nom surligné : ' + hit.name);
    await p.screenshot({ path: (process.env.BV_SHOTS || os.tmpdir()) + '/coupe.png' });
    await p.click('#cpTrack'); await p.waitForTimeout(200);
    ok(await p.evaluate(k => __bv.track === k && document.querySelector('#cpTrack').getAttribute('aria-checked') === 'true' && !document.querySelector('#coupe').hidden && getComputedStyle(document.querySelector('#cpTrack i'), '::before').opacity === '1', hit.key), 'coupe : interrupteur « Suivre ce sommet » allumé (scène visible), la coupe reste ouverte');
    await p.click('#cpTrack'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => __bv.track === null && document.querySelector('#cpTrack').getAttribute('aria-checked') === 'false'), 'coupe : interrupteur éteint, plus de suivi');
    await p.click('#cpFiche'); await p.waitForTimeout(300);
    ok(await p.evaluate(n => !document.querySelector('#peakSheet').hidden && document.querySelector('#pkName').textContent === n, hit.name), 'la coupe ouvre la fiche du sommet : ' + hit.name);
    ok(await p.evaluate(() => /Altitude/.test(document.querySelector('#pkInfo').textContent) && /Distance/.test(document.querySelector('#pkInfo').textContent)), 'la fiche donne altitude et distance');
    await p.click('#pkTrack'); await p.waitForTimeout(300);
    ok(await p.evaluate(k => __bv.track === k && document.querySelector('#peakSheet').hidden && document.querySelector('#cpTrack').getAttribute('aria-checked') === 'true', hit.key), 'suivi activé depuis la fiche (interrupteur de la coupe à jour)');
    await p.click('#cpClose'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('#coupe').hidden && __bv.sel === null), 'la coupe se ferme');
    await p.evaluate(() => { __bv.demoHeading = (__bv.demoHeading + 180) % 360; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => __bv.trackInfo && __bv.trackInfo.on === false && __bv.trackInfo.off > 60), 'flèche de suivi quand le sommet est hors champ');
    await p.screenshot({ path: (process.env.BV_SHOTS || os.tmpdir()) + '/track.png' });
    await p.evaluate(() => { const t = __bvx.trackTarget(); __bv.demoHeading = t.az; __bv.manYaw = 0; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => __bv.trackInfo && __bv.trackInfo.on === true && __bv.trackInfo.arrow === true), 'cercle de suivi quand le sommet est dans la vue, et la flèche reste affichée au-dessus');
    await p.evaluate(() => { __bv.track = null; });
    await p.evaluate(() => { __bvx.openPeak(__bv.vis.find(v => v.name === 'Aiguille Rouge')); });
    ok(await p.evaluate(() => /Refuge de l'Aube/.test(document.querySelector('#pkInfo').textContent)), 'refuge proche indiqué sur la fiche');
    await p.click('#pkClose');

    // ---------- soleil et lune
    const astro = await p.evaluate(() => {
      const A = __bvx.AS, pa = (y, m, d, h, mi) => { const dt = new Date(Date.UTC(y, m, d, h, mi)); return A.pos(A.sun(A.days(dt)), A.days(dt), 48.85, 2.35); };
      return { jun: pa(2026, 5, 21, 11, 50), dec: pa(2026, 11, 21, 11, 50), newM: A.moonFrac(new Date(Date.UTC(2026, 11, 9, 23, 52))).frac, fullM: A.moonFrac(new Date(Date.UTC(2026, 11, 24, 12, 0))).frac };
    });
    ok(Math.abs(astro.jun.alt - 64.6) < 1.2 && Math.abs(astro.jun.az - 180) < 4, `soleil au solstice d'été à Paris : ${astro.jun.alt.toFixed(1)}° (attendu 64,6°)`);
    ok(Math.abs(astro.dec.alt - 17.7) < 1.2, `soleil au solstice d'hiver à Paris : ${astro.dec.alt.toFixed(1)}° (attendu 17,7°)`);
    ok(astro.newM < 0.06 && astro.fullM > 0.94, `phases de la lune : nouvelle ${astro.newM.toFixed(2)}, pleine ${astro.fullM.toFixed(2)}`);
    const evs = await p.evaluate(() => __bvx.dayEvents('sun', new Date(2026, 5, 21)).map(e => e.text));
    ok(evs.some(e => /crête/.test(e)), 'le soleil passe derrière la crête dans la journée : ' + evs.join(' | '));
    await p.click('#sunBtn'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('#sunPanel').hidden && document.querySelectorAll('#sunEv .astro').length === 3 && document.querySelectorAll('#sunEv li').length >= 4 && document.querySelectorAll('#sunEv .astro header img, #sunEv .astro header canvas').length === 3 && /Soleil/.test(document.querySelector('#sunNow').textContent)), 'panneau soleil, lune et planètes : trois blocs avec icônes');
    ok(await p.evaluate(() => document.querySelector('#sunDate').offsetParent === null && document.querySelector('#sunT').offsetParent === null), 'date et heure rangées dans la sous-page');
    ok(await p.evaluate(() => __bv.showSun === true && document.querySelector('#sunShow').getAttribute('aria-checked') === 'true' && document.querySelector('#sunShow').getAttribute('role') === 'switch'), 'soleil (ou lune la nuit) affiché par défaut, interrupteur allumé');
    await p.click('#sunShow'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => __bv.showSun === false && localStorage.getItem('bv.sun') === '0' && document.querySelector('#sunShow').getAttribute('aria-checked') === 'false'), 'affichage du soleil coupé et retenu');
    await p.click('#sunShow'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => __bv.showSun === true && !document.querySelector('#sunPanel').hidden), 'soleil et lune affichés dans la vue, le panneau reste ouvert');
    const skyWas = await p.evaluate(() => __bv.showSky);
    await p.click('#skyShow'); await p.waitForTimeout(150);
    ok(await p.evaluate(w => __bv.showSky === !w && document.querySelector('#skyShow').getAttribute('aria-checked') === String(!w), skyWas), 'interrupteur du ciel de nuit');
    await p.click('#skyShow'); await p.waitForTimeout(150);
    // sous-page : icône calendrier, date, heure et solstices
    await p.click('#sunCal'); await p.waitForTimeout(300);
    const sols = await p.evaluate(() => { const X = __bvx, w = X.solsticeAt(2026, false), j = X.solsticeAt(2026, true), j7 = X.solsticeAt(2027, true); return { w: w.getTime(), j: j.getTime(), j7: j7.getTime(), cards: [...document.querySelectorAll('#solsList .astro b')].map(b => b.textContent), open: !document.querySelector('#sunDay').hidden && document.querySelector('#sunDate').offsetParent !== null }; });
    const off = (t, ref) => Math.abs(t - ref) / 60000;
    ok(off(sols.w, Date.UTC(2026, 11, 21, 20, 50)) < 15 && off(sols.j, Date.UTC(2026, 5, 21, 8, 24)) < 15 && off(sols.j7, Date.UTC(2027, 5, 21, 14, 11)) < 15, `instants des solstices (écarts ${off(sols.w, Date.UTC(2026, 11, 21, 20, 50)).toFixed(0)}, ${off(sols.j, Date.UTC(2026, 5, 21, 8, 24)).toFixed(0)}, ${off(sols.j7, Date.UTC(2027, 5, 21, 14, 11)).toFixed(0)} min)`);
    ok(sols.open && sols.cards.includes("Solstice d'hiver") && sols.cards.includes("Solstice d'été"), 'sous-page ouverte avec les deux solstices : ' + sols.cards.join(' | '));
    const sst = await p.evaluate(() => { const X = __bvx, w = X.sunDayStats(new Date(2026, 11, 21)), s = X.sunDayStats(new Date(2027, 5, 21)); return { wf: w.flat, sf: s.flat, wt: w.top.alt, st: s.top.alt }; });
    ok(sst.sf > sst.wf + 120 && sst.st > sst.wt + 40, `solstices : jour d'été ${sst.sf} min contre ${sst.wf} min l'hiver, soleil à ${sst.st.toFixed(1)}° contre ${sst.wt.toFixed(1)}°`);
    await p.click('#sunDayBack'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('#sunDay').hidden && !document.querySelector('#sunPanel').hidden), 'retour de la sous-page vers le panneau');
    await p.click('#closeSun'); await p.waitForTimeout(150);
    const spth = await p.evaluate(() => { const r = __bvx.sunPath(new Date(2026, 5, 21, 12)), e = __bvx.dayEvents('sun', new Date(2026, 5, 21)).filter(x => /crête/.test(x.text)); return { n: r.pts.length, rise: r.rise && r.rise.t.getHours() * 60 + r.rise.t.getMinutes(), set: r.set && r.set.t.getHours() * 60 + r.set.t.getMinutes(), riseAz: r.rise && r.rise.az, setAz: r.set && r.set.az, ev: e.map(x => x.at.getHours() * 60 + x.at.getMinutes()) }; });
    ok(spth.n > 300 && spth.rise != null && spth.set != null && spth.rise < spth.set && spth.riseAz < 180 && spth.setAz > 180 && spth.ev.some(m => Math.abs(m - spth.rise) <= 2) && spth.ev.some(m => Math.abs(m - spth.set) <= 2), `course du soleil : lever réel ${spth.rise} min, coucher réel ${spth.set} min, d'accord avec le panneau`);
    // étiquettes du lever, du soleil et des heures quand le soleil vient de se lever : aucune ne se chevauche
    const lab = await p.evaluate(async () => {
      const S = __bv, h0 = S.demoHeading, p0 = S.demoPitch, d = new Date(2026, 11, 15), r = __bvx.sunPath(new Date(2026, 11, 15, 12)).rise;
      S.sunAt = new Date(r.t.getTime() + 8 * 60000); S.demoHeading = r.az; S.demoPitch = r.alt; S.manYaw = 0; await new Promise(q => setTimeout(q, 600));
      const b = S.labelBoxes || [], bad = [];
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i], B = b[j]; if (A[0] < B[2] && A[2] > B[0] && A[1] < B[3] && A[3] > B[1]) bad.push(i + '/' + j); }
      S.demoHeading = h0; S.demoPitch = p0; return { n: b.length, bad };
    });
    ok(lab.n >= 3 && !lab.bad.length, `étiquettes espacées au lever du soleil : ${lab.n} étiquettes, chevauchements ${lab.bad.join(' ') || 'aucun'}`);
    await p.evaluate(() => { __bv.showSun = false; __bv.sunAt = null; });

    // ---------- mode guide
    await p.click('#guideBtn'); await p.waitForTimeout(300);
    const nGuide = await p.evaluate(() => document.querySelectorAll('#guideList li').length);
    ok(nGuide >= 5 && nGuide === await p.evaluate(() => __bvx.guideItems().length), `mode guide : ${nGuide} sommets listés`);
    // la boussole reste en haut, seule la liste défile dessous, Fermer reste en bas de l'écran
    const gs = await p.evaluate(() => { const l = document.querySelector('#guideList'), pn = document.querySelector('#guidePanel'), pl = document.querySelector('#guidePlan'); const t0 = pl.getBoundingClientRect().top; l.scrollTop = 9999; pn.scrollTop = 9999; const r = { lst: l.scrollTop, pst: pn.scrollTop, dt: pl.getBoundingClientRect().top - t0, cb: document.querySelector('#closeGuide').getBoundingClientRect().bottom, H: innerHeight }; l.scrollTop = 0; return r; });
    ok(gs.lst > 0 && gs.pst === 0 && gs.dt === 0 && gs.cb <= gs.H && gs.cb > gs.H - 80, `vue boussole : la liste défile sous la boussole fixe, Fermer en bas (${JSON.stringify(gs)})`);
    ok(await p.evaluate(() => { const c = document.querySelector('#guidePlan'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0); }), 'plan du mode guide dessiné');
    // la vue boussole suit le téléphone : le cône du champ de vision tourne quand le cap change
    const planSig = () => p.evaluate(() => { const c = document.querySelector('#guidePlan'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4 * 37) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 3] * 7) % 1000000007; return h; });
    const sig0 = await planSig();
    await p.evaluate(() => { __bv.demoHeading = (__bv.demoHeading + 90) % 360; }); await p.waitForTimeout(400);
    ok(await planSig() !== sig0, 'vue boussole : le plan tourne quand le téléphone tourne');
    // le cône reste fixe, pointé vers le haut, quel que soit le cap
    ok(await p.evaluate(() => { const c = document.querySelector('#guidePlan'), C = c.width / 2, d = c.getContext('2d').getImageData(C, 40, 1, 1).data, e = c.getContext('2d').getImageData(40, C, 1, 1).data; return d[3] > 0 && d[0] > d[2] && e[3] === 0; }), 'vue boussole : le cône reste pointé vers le haut');
    await p.evaluate(() => { __bv.demoHeading = (__bv.demoHeading + 270) % 360; }); await p.waitForTimeout(300);
    // téléphone tenu à plat, haut vers l'est : le plan prend le haut du téléphone comme direction
    ok(await p.evaluate(() => { const sv = __bv.basis; __bv.basis = { r: [0, -1, 0], u: [1, 0, 0], f: [0, 0, -1] }; const m = __bv.manYaw + __bv.autoYaw + __bv.iosYaw; const h = __bvx.planHeading(); __bv.basis = sv; return Math.abs(((h - 90 - m) % 360 + 540) % 360 - 180) < 1; }), 'téléphone à plat : la boussole suit le haut du téléphone');
    const numsOf = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#guideList li')].map(li => [li.children[1].firstChild.textContent, li.children[0].textContent])));
    const nums0 = await numsOf();
    ok(await p.evaluate(() => document.querySelector('#gSort').getAttribute('aria-checked') === 'false' && document.querySelector('#gsNear').classList.contains('on') && !document.querySelector('#gsHigh').classList.contains('on')) && await p.evaluate(() => { const a = __bvx.guideItems(); return a.every((x, i) => i === 0 || a[i - 1].d <= x.d); }), 'tri : le plus proche d\'abord');
    await p.click('#gSort'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const a = __bvx.guideItems(); return a.every((x, i) => i === 0 || a[i - 1].ele >= x.ele); }) && await p.evaluate(() => document.querySelector('#gSort').getAttribute('aria-checked') === 'true' && document.querySelector('#gsHigh').classList.contains('on') && getComputedStyle(document.querySelector('#gsNear')).color !== getComputedStyle(document.querySelector('#gsHigh')).color), 'interrupteur de tri : bascule sur le plus haut, texte actif en blanc, l\'autre grisé');
    ok(await p.evaluate(() => !document.querySelector('#gSortZ') && !document.querySelector('#gSortA') && getComputedStyle(document.querySelector('#guidePanel')).backgroundColor === 'rgb(6, 10, 18)'), 'vue boussole : un seul bouton de tri, fond plein sans image de la caméra derrière');
    ok(await p.evaluate(() => { const c = document.querySelector('#guidePlan'), b = c.getBoundingClientRect(), q = document.querySelector('#chipPos').getBoundingClientRect(), g = document.querySelector('#chipAuto').getBoundingClientRect(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] < 90 && d[i + 2] < 80) red++; return red > 200 && Math.abs((q.left + q.right) / 2 - (b.left + b.right) / 2) < 3 && q.bottom <= b.top + 2 && g.top >= b.bottom - 2 && parseFloat(getComputedStyle(document.querySelector('#chipPos')).fontSize) >= 24; }), 'boussole : flèche rouge vers le nord, cap en grand dans son axe, gyroscope dessous');
    await p.click('#gSort'); await p.waitForTimeout(200);
    const nums1 = await numsOf();
    ok(JSON.stringify(Object.keys(nums0).sort().map(k => nums0[k])) === JSON.stringify(Object.keys(nums0).sort().map(k => nums1[k])) && Object.keys(nums0).length > 4, 'les numéros des sommets ne changent pas avec le tri');
    const before = await planSig();
    await p.click('#guideList li >> nth=0'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('#peakSheet').hidden && document.querySelectorAll('#guideList li.sel').length === 1) && await planSig() !== before, 'toucher une ligne met le point en évidence sur la boussole');
    await p.click('#guideList li >> nth=0'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector('#peakSheet').hidden), 'retoucher la ligne ouvre la fiche');
    await p.click('#pkClose'); await p.click('#closeGuide');

    // ---------- fiabilité, options, mode sobre
    await p.click('#guideBtn'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !!document.querySelector('#guidePanel #chipPos') && /Cap \d+/.test(document.querySelector('#chipPos').textContent) && !!document.querySelector('#guidePanel #chipAuto')), 'cap et recalage dans la page boussole');
    ok(await p.evaluate(async () => { const sv = __bv.basis; __bv.basis = { r: [0, -1, 0], u: [1, 0, 0], f: [0, 0, -1] }; await new Promise(r => setTimeout(r, 400)); const c = +document.querySelector('#chipPos').textContent.match(/Cap (\d+)/)[1], h = Math.round(__bvx.planHeading()) % 360; __bv.basis = sv; return c === h; }), 'téléphone à plat : le cap écrit est celui du plan de la boussole');
    await p.click('#chipAuto'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector('#relPanel').hidden && document.querySelectorAll('#relList li').length >= 3), 'pastille de fiabilité : détail ouvert');
    await p.click('#closeRel'); await p.click('#closeGuide');
    await p.click('#dataBtn');
    await p.click('#optHidden'); ok(await p.evaluate(() => __bv.showHidden === false && localStorage.getItem('bv.hidden') === '0'), 'option sommets cachés : désactivée et mémorisée');
    await p.click('#optHidden');
    await p.click('#optEco'); ok(await p.evaluate(() => __bv.eco === true && localStorage.getItem('bv.eco') === '1'), 'mode sobre activé et mémorisé');
    await p.waitForTimeout(600);
    await p.click('#optEco'); ok(await p.evaluate(() => __bv.eco === false), 'mode sobre désactivé');
    await p.click('#closeData');

    // ---------- carte panorama
    await p.click('#shutter'); await p.waitForTimeout(400);
    await p.click('#optPano'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const c = document.querySelector('#cardPrev'); return c.width >= 2 * c.height * 0.9 && c.width >= 2000; }), 'carte panorama 360° : image large');
    await p.screenshot({ path: (process.env.BV_SHOTS || os.tmpdir()) + '/pano.png' });
    await p.evaluate(() => document.querySelector('#cardPrev').toDataURL('image/jpeg', .5).length > 5000 || (() => { throw new Error('panorama vide'); })());
    await p.click('#optPano');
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
    // CSP stricte : aucun script écrit dans les pages, script-src sans 'unsafe-inline' (les violations arrivent aussi en erreurs de console)
    for (const f of ['index.html', 'conditions.html', 'confidentialite.html', 'credits.html']) {
      const h = read(f), csp = (h.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
      ok(csp && !/script-src[^;]*'unsafe-(inline|eval)'/.test(csp) && !/<script(?![^>]*\bsrc=)[^>]*>/.test(h) && !/\son[a-z]+=["']/.test(h), f + ' : CSP stricte, aucun script dans la page');
    }

    // cadenas ouvert : le cadenas garde sa place et sa taille, les 4 flèches (taille du cadenas) sont au-dessus de lui
    {
      const rr = id => p.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width }; }, id);
      const c0 = await rr('lock'); await p.click('#lock'); await p.waitForTimeout(800);
      const c1 = await rr('lock'), ar = await Promise.all(['aUp', 'aDown', 'aLeft', 'aRight'].map(rr)), tu = await rr('tune');
      ok(JSON.stringify(c0) === JSON.stringify(c1), 'cadenas ouvert : le cadenas ne bouge pas et garde sa taille');
      ok(ar.every(a => a.w === 64 && a.b <= c1.t && a.l >= 0 && a.r <= 390 && a.t >= 0) && ar.every(a => a.t >= tu.b || a.r <= tu.l || a.l >= tu.r), 'cadenas ouvert : 4 flèches de 64 px au-dessus du cadenas, sans toucher le réglage du champ');
      // trait pointillé du cadenas jusqu'au centre de la croix des flèches
      const ln = await p.evaluate(() => {
        const g = [...document.querySelectorAll('#lockLine .bvDash')].find(e => e.getBoundingClientRect().width > 0), M = g.getScreenCTM(), L = g.getTotalLength();
        const pt = d => { const q = g.getPointAtLength(d); return { x: M.a * q.x + M.c * q.y + M.e, y: M.b * q.x + M.d * q.y + M.f }; };
        const c = id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
        const k = c('lock'), ar = ['aUp', 'aDown', 'aLeft', 'aRight'].map(c), cx = (ar[2].x + ar[3].x) / 2, cy = (ar[0].y + ar[1].y) / 2;
        let clear = Infinity; for (let d = 0; d <= L; d += 2) { const q = pt(d); for (const a of ar) clear = Math.min(clear, Math.hypot(q.x - a.x, q.y - a.y)); }
        const s = pt(0), e = pt(L);
        return { end: Math.hypot(e.x - cx, e.y - cy), start: Math.hypot(s.x - k.x, s.y - k.y), r: document.getElementById('lock').getBoundingClientRect().width / 2, clear };
      });
      const ctl = () => p.evaluate(() => ['#homeBtn', '#albumBtn', '#gpxBtn', '#dataBtn', '#sunBtn', '#guideBtn', '#shutter', '#flipBtn', '#zoomVal'].filter(q => getComputedStyle(document.querySelector(q)).visibility === 'visible').length);
      ok(await ctl() === 0 && await p.evaluate(() => ['#lock', '#aUp', '#aDown', '#aLeft', '#aRight', '#fovPlus', '#resetOff'].every(q => getComputedStyle(document.querySelector(q)).visibility === 'visible')), 'cadenas ouvert : seuls le cadenas, les flèches et le champ restent affichés');
      ok(await p.evaluate(() => { const v = q => getComputedStyle(document.querySelector('#lock ' + q)).display !== 'none'; return v('.lkOpen') && !v('.lkShut') && getComputedStyle(document.querySelector('#lock')).backgroundColor === 'rgb(10, 10, 10)'; }), 'cadenas ouvert : anse ouverte, bouton noir');
      ok(ln.end < 3 && ln.start > ln.r && ln.start < ln.r + 8 && ln.clear > 34, `cadenas ouvert : trait coudé du bord du cadenas au centre des flèches, sans passer sous une flèche (${JSON.stringify(ln)})`);
      ok(tu.l < 20 && tu.r <= Math.min(...ar.map(a => a.l)) && tu.b > 600, 'cadenas ouvert : réglage du champ à la verticale, à gauche des flèches');
      // fermeture : animation inverse, puis flèches et trait cachés
      await p.click('#lock');
      const mid = await p.evaluate(() => document.getElementById('lockWrap').classList.contains('closing') && getComputedStyle(document.getElementById('lockLine')).display !== 'none');
      await p.waitForTimeout(700);
      const fin = await p.evaluate(() => !document.getElementById('lockWrap').classList.contains('closing') && ['lockLine', 'aUp', 'aDown', 'aLeft', 'aRight'].every(id => getComputedStyle(document.getElementById(id)).display === 'none'));
      ok(mid && fin, 'cadenas refermé : animation inverse, puis flèches et trait cachés');
      ok(await ctl() === 9, 'cadenas refermé : tous les boutons reviennent');
    }

    // ---------- tracé en 3D : bloc de relief (démo : relief fictif teinté, sans photo), pastilles, interrupteurs illustrés
    {
      await p.evaluate(() => {
        const S = __bv, pts = [];
        for (let i = 0; i <= 120; i++) { const t = i / 120; pts.push(`<trkpt lat="${S.lat + t * 0.02}" lon="${S.lon + t * 0.025 + Math.sin(t * 9) * 0.002}"></trkpt>`); }
        __bvx.setGpx(`<gpx><trk><name>Essai 3D</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`, false);
        S.gpxDep = new Date(Date.UTC(2026, 11, 16, 15, 0));
        S.marks.push({ id: 'b3t', key: 'b3t', kind: 'hut', name: 'Refuge 3D', lat: S.lat + 0.01, lon: S.lon + 0.0125 });
      });
      await p.evaluate(() => __bvx.openB3());
      await p.waitForFunction(() => __bvx.B3.built || /WebGL|Échec|Relief/.test(document.querySelector('#b3Msg').textContent), null, { timeout: 20000 });
      await p.waitForTimeout(400);
      const r3 = await p.evaluate(() => {
        const B = __bvx.B3.built, ov = document.querySelector('#b3Ov'), d = ov.getContext('2d').getImageData(0, 0, ov.width, ov.height).data;
        let ink = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) ink++;
        return { built: !!B, msg: document.querySelector('#b3Msg').textContent, vis: !document.querySelector('#b3View').hidden, info: document.querySelector('#b3Info').textContent, ink, night: B && B.times && B.times.nightRuns.length, tex: B && B.T };
      });
      if (r3.built) {
        ok(r3.vis && /km · ↗ \d+ m/.test(r3.info) && r3.ink > 200 && r3.tex <= 2048, `vue 3D : bloc construit, distance et dénivelé en tête, pastilles dessinées (${r3.info}, ${r3.ink} points)`);
        ok(r3.night >= 1, 'vue 3D : départ à 16 h en décembre, la fin du tracé est de nuit (en violet)');
        await p.click('#b3Layers');
        const sw = await p.evaluate(() => [...document.querySelectorAll('#b3Opts .tgl')].map(b => ({ r: b.getAttribute('role'), on: b.getAttribute('aria-checked'), sc: getComputedStyle(b.querySelector('i'), '::before').backgroundImage.startsWith('url("data:image/svg+xml') })));
        ok(sw.length === 6 && sw.every(s => s.r === 'switch' && s.on === 'true' && s.sc), 'vue 3D : six interrupteurs illustrés (points de vue, repères, position, heures, nuit, sommets)');
        await p.click('#b3o_time');
        ok(await p.evaluate(() => document.querySelector('#b3o_time').getAttribute('aria-checked') === 'false' && JSON.parse(localStorage.getItem('bv.b3opt')).time === false), 'vue 3D : interrupteur « Heures de passage » éteint et retenu');
        await p.click('#b3o_time'); await p.click('#b3OptsOk');
      } else ok(/WebGL/.test(r3.msg), 'vue 3D : sans WebGL 2, message clair (' + r3.msg + ')');
      await p.click('#b3Back');
      ok(await p.evaluate(() => document.querySelector('#b3View').hidden), 'vue 3D : « Vue caméra » la referme');
      await p.evaluate(() => { __bv.marks = __bv.marks.filter(m => m.id !== 'b3t'); });
    }

    // ---------- photo importée : EXIF (lieu, focale, date), calage automatique sur la crête, noms, carte postale, retour à la vue caméra
    {
      const ph = await p.evaluate(async () => {
        const S = __bv, X = __bvx, lat0 = S.lat, lon0 = S.lon;
        // photo fictive prise depuis le point de la démo : cap 8°, visée +2°, horizon penché de 1°, 37 mm (≈ 50° sur le grand côté)
        const W = 1200, H = 900, cam = { h: 8, t: 2, r: 1, F: X.phFov35(37, 1200, 900) };
        const hz = az => { const N = S.prof.length, f = ((az % 360) + 360) % 360 / 360 * N, i = Math.floor(f) % N; return S.prof[i] + (S.prof[(i + 1) % N] - S.prof[i]) * (f - Math.floor(f)); };
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
        const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6fa6dc'); g.addColorStop(1, '#cfe3f3'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        const pr = X.projector(W, H, { basis: X.phBasis(cam), c: 0, p: 0, dims: { w: W, h: H }, fov: cam.F });
        c.beginPath(); c.moveTo(-10, H + 10);
        for (let a = cam.h - 45; a <= cam.h + 45; a += 0.05) { const q = pr.P(a, hz(a)); if (q) c.lineTo(q[0], q[1]); }
        c.lineTo(W + 10, H + 10); c.closePath(); c.fillStyle = '#4a5568'; c.fill();
        const jpg = new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
        // bloc EXIF : date, focale 24×36, position GPS 45°54' N 6°54' E
        const t = new Uint8Array(190), v = new DataView(t.buffer), ent = (o, tag, type, cnt, val) => { v.setUint16(o, tag, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, cnt, true); v.setUint32(o + 8, val, true); };
        t.set([0x49, 0x49, 42, 0], 0); v.setUint32(4, 8, true);
        v.setUint16(8, 2, true); ent(10, 0x8769, 4, 1, 38); ent(22, 0x8825, 4, 1, 68);
        v.setUint16(38, 2, true); ent(40, 0x9003, 2, 20, 122); ent(52, 0xA405, 3, 1, 37);
        v.setUint16(68, 4, true); ent(70, 1, 2, 2, 78); ent(82, 2, 5, 3, 142); ent(94, 3, 2, 2, 69); ent(106, 4, 5, 3, 166);
        [...'2026:08:14 07:30:00'].forEach((ch, i) => { t[122 + i] = ch.charCodeAt(0); });
        [[45, 1], [54, 1], [0, 1], [6, 1], [54, 1], [0, 1]].forEach(([a, b], i) => { v.setUint32(142 + i * 8, a, true); v.setUint32(146 + i * 8, b, true); });
        const app1 = new Uint8Array(4 + 6 + t.length); app1.set([0xFF, 0xE1, (app1.length - 2) >> 8, (app1.length - 2) & 255, 0x45, 0x78, 0x69, 0x66, 0, 0], 0); app1.set(t, 10);
        const out = new Uint8Array(jpg.length + app1.length); out.set(jpg.subarray(0, 2), 0); out.set(app1, 2); out.set(jpg.subarray(2), 2 + app1.length);
        const ex = X.phExif(out.buffer);
        const t0 = performance.now();
        await X.phLoad(new File([out], 'essai.jpg', { type: 'image/jpeg' }));
        for (let i = 0; i < 100 && !X.PH.cam; i++) await new Promise(r => setTimeout(r, 100));
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
        const P = X.PH, k = P.cam || {};
        const r = { ex, ms: performance.now() - t0, h: k.h, t: k.t, r: k.r, F: k.F, Fx: cam.F, open: !document.querySelector('#photoView').hidden, where: !document.querySelector('#phWhere').hidden, hits: P.hits.map(h => h.p.name), msg: document.querySelector('#phMsg').textContent, info: document.querySelector('#phInfo').textContent };
        X.phCard(); r.card = !document.querySelector('#sheet').hidden && document.querySelector('#cardPrev').width > 1000 && /14 août 2026/.test(document.querySelector('#placeIn').placeholder + new Date(X.PH.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));
        document.querySelector('#closeSheet').click();
        r.coords = [X.phCoords('45.35336, 6.72410'), X.phCoords('45,3534, 6,7241'), X.phCoords('https://maps.example/@45.35,6.72,15z'), X.phCoords('Pralognan')].map(c => c ? c.lat.toFixed(2) + '/' + c.lon.toFixed(2) : '-').join(' ');
        r.find = X.phLocal('l aube').map(p => p.name).join(', ');
        document.querySelector('#phClose').click();
        r.back = document.querySelector('#photoView').hidden && S.lat === lat0 && S.lon === lon0 && !!S.prof && document.querySelector('#start').hidden;
        return r;
      });
      ok(ph.ex.lat > 45.89 && ph.ex.lat < 45.91 && ph.ex.lon > 6.89 && ph.ex.lon < 6.91 && ph.ex.f35 === 37 && ph.ex.date === '2026:08:14 07:30:00', `photo importée : EXIF lu (position ${ph.ex.lat && ph.ex.lat.toFixed(3)}, ${ph.ex.lon && ph.ex.lon.toFixed(3)}, ${ph.ex.f35} mm, ${ph.ex.date})`);
      const dh = Math.abs(((ph.h - 8) % 360 + 540) % 360 - 180);
      ok(ph.open && !ph.where && dh < 0.4 && Math.abs(ph.t - 2) < 0.4 && Math.abs(ph.r - 1) < 0.6 && Math.abs(ph.F - ph.Fx) < 1.5, `photo importée : calée seule sur la crête (cap ${ph.h && ph.h.toFixed(2)}° pour 8°, visée ${ph.t && ph.t.toFixed(2)}° pour 2°, horizon ${ph.r && ph.r.toFixed(2)}° pour 1°, champ ${ph.F && ph.F.toFixed(1)}° pour ${ph.Fx.toFixed(1)}°, ${Math.round(ph.ms)} ms)`);
      ok(ph.hits.length >= 2 && /calée/.test(ph.msg) && /^Cap [0-9]+° /.test(ph.info), `photo importée : noms posés sur la photo (${ph.hits.join(', ')}), « ${ph.info} »`);
      ok(ph.card, 'photo importée : carte postale de la photo entière, datée du jour de la prise de vue');
      ok(ph.coords === '45.35/6.72 45.35/6.72 45.35/6.72 -' && /Refuge de l'Aube/.test(ph.find) && /Pic de l'Aube/.test(ph.find), `photo importée : lieu par coordonnées (${ph.coords}) ou par nom (${ph.find})`);
      ok(ph.back, 'photo importée : « Fermer » rend la vue caméra et sa position');
    }

    // ---------- 1 ter. ancien décalage enregistré (recalage auto cumulé jusqu'à 0.7.3) : remis à zéro une seule fois
    {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
      await ctx.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('bv.manYaw', '37.5'); localStorage.setItem('bv.manPitch', '-4'); } });
      const P = await ctx.newPage();
      await P.goto(base + '?demo=1'); await P.waitForFunction(() => window.__bv, null, { timeout: 20000 });
      ok(await P.evaluate(() => __bv.manYaw === 0 && __bv.manPitch === 0 && localStorage.getItem('bv.manYaw') === '0'), 'ancien décalage de 37,5° remis à zéro au premier lancement');
      await P.evaluate(() => localStorage.setItem('bv.manYaw', '2.5'));
      await P.reload(); await P.waitForFunction(() => window.__bv, null, { timeout: 20000 });
      ok(await P.evaluate(() => __bv.manYaw === 2.5), 'un réglage manuel fait ensuite est gardé');
      await P.waitForFunction(() => window.__bv && __bv.prof, null, { timeout: 20000 });
      await P.click('#lock'); await P.waitForTimeout(400);
      ok(/Décalage du cap \+2,5°/.test(await P.textContent('#offVal')), 'cadenas ouvert : le décalage est affiché (' + await P.textContent('#offVal') + ')');
      await P.click('#resetOff'); await P.waitForTimeout(400);
      ok(await P.evaluate(() => __bv.manYaw === 0 && localStorage.getItem('bv.manYaw') === '0'), 'Remettre à zéro efface aussi le réglage enregistré');
      await ctx.close();
    }

    // ---------- 1 bis. paysage : capteurs tournés avec l'écran, boutons sur le côté droit
    const L = await (await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage();
    const errsL = []; L.on('pageerror', e => errsL.push(e.message));
    await L.goto(base + '?demo=1');
    await L.waitForFunction(() => window.__bv && window.__bv.prof, null, { timeout: 20000 });
    await L.waitForTimeout(1500);
    const ori = await L.evaluate(() => {
      // téléphone debout, tourné d'un quart de tour vers la gauche (haut du téléphone vers l'ouest), caméra vers le nord
      const near = (v, w) => Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]) < 0.05;
      let found = null;
      for (let a = 0; a < 360 && !found; a += 5) for (let be = -180; be < 180 && !found; be += 5) for (let g = -90; g <= 90 && !found; g += 5) {
        const raw = __bvx.basisFromOri({ a, b: be, g });
        if (near(raw.r, [0, 0, 1]) && near(raw.u, [-1, 0, 0])) found = raw;
      }
      if (!found) return null;
      const s = __bvx.screenBasis(found, 90);
      return { r: s.r.map(Math.round), u: s.u.map(Math.round), f: s.f.map(Math.round) };
    });
    ok(ori && ori.r.join() === '1,0,0' && ori.u.join() === '0,0,1' && ori.f.join() === '0,1,0', 'paysage : droite de l\'écran à l\'est, haut vers le ciel, caméra au nord ' + JSON.stringify(ori));
    const fl = await L.evaluate(() => { const pr = __bvx.projector(844, 390, { dims: { w: 1920, h: 1080 }, basis: { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] }, c: 0, p: 0, fov: 65 }), q = pr.P(32.5, 0); return q && q[0]; });
    ok(Math.abs(fl - 844) < 3, `paysage : le champ de vision couvre la largeur de l'écran (bord à ${Math.round(fl)} px)`);
    const lyL = await L.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return { sh: r('shutter'), sun: r('sunBtn'), fl: r('flipBtn'), zm: r('zoomVal'), lk: r('lock'), da: r('dataBtn'), W: innerWidth, H: innerHeight }; });
    ok(lyL.sh.left > lyL.W - 100 && lyL.sun.bottom < lyL.sh.top && lyL.zm.top > lyL.sh.bottom && lyL.lk.top > lyL.zm.bottom && lyL.lk.bottom <= lyL.H && lyL.da.right < lyL.sh.left && lyL.fl.right < lyL.sh.left && Math.abs((lyL.fl.top + lyL.fl.bottom) / 2 - (lyL.sh.top + lyL.sh.bottom) / 2) < 3, 'paysage : barre sur le côté droit (soleil, photo, jumelles, cadenas), caméra avant/arrière à gauche de la photo');
    await L.click('#lock'); await L.waitForTimeout(300);
    const arrL = await L.evaluate(() => ['aUp', 'aDown', 'aLeft', 'aRight', 'tune'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
    ok(arrL, 'paysage : flèches de recalage et champ de vision entièrement à l\'écran');
    await L.click('#lock');
    await L.click('#shutter'); await L.waitForTimeout(600);
    ok(await L.evaluate(() => { const c = document.querySelector('#cardPrev'); return !document.querySelector('#sheet').hidden && c.width > c.height; }), 'paysage : carte postale en largeur');
    await L.click('#closeSheet');
    ok(errsL.length === 0, 'paysage : aucune erreur' + (errsL.length ? ' : ' + errsL.join(' | ') : ''));

    // ---------- serveur des sommets : réessai, serveur de secours, message clair
    {
      const o = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
      const hits = [];
      let mode = 'main502';
      await o.route(/overpass/, r => {
        const u = r.request().url(); hits.push(u.includes('private.coffee') ? 'secours' : 'principal');
        if (mode === 'main502' && !u.includes('private.coffee')) return r.fulfill({ status: 502, body: 'busy' });
        if (mode === 'all504') return r.fulfill({ status: 504, body: 'busy' });
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [{ id: 1, lat: 45, lon: 6, tags: { name: 'Test', ele: '2000' } }] }) });
      });
      await o.goto(base + '?demo=1');
      await o.waitForFunction(() => window.__bvx && window.__bvx.overpassQuery, null, { timeout: 20000 });
      const fast = { plan: [[0, 0], [1, 0], [0, 50], [1, 50]] };
      const r1 = await o.evaluate(async f => { try { const j = await __bvx.overpassQuery('[out:json];out;', f); return j.elements.length; } catch (e) { return e.message; } }, fast);
      ok(r1 === 1 && hits.join(',') === 'principal,secours', `serveur principal en 502 : bascule sur le serveur de secours (${hits.join(', ')})`);
      hits.length = 0; mode = 'all504';
      const r2 = await o.evaluate(async f => { try { await __bvx.overpassQuery('[out:json];out;', f); return 'ok'; } catch (e) { return e.message; } }, fast);
      ok(hits.length === 4 && /surchargé/.test(r2) && !/\d{3}/.test(r2), `tous les serveurs occupés : 4 essais puis message clair (« ${r2} »)`);
      // déplacement de 20 km : les sommets du nouveau secteur se chargent seuls, une seule fois
      hits.length = 0; mode = 'ok';
      const fol = await o.evaluate(async () => {
        const S = __bv, x = __bvx, sv = { demo: S.demo, lat: S.lat, lon: S.lon };
        const c = await caches.open('belvedere-peaks');
        await c.put(new Request('https://belvedere.local/peaks/44.460_5.237_45.540_6.763'), new Response('{"elements":[]}'));
        S.demo = false; S.lat = 45; S.lon = 6;
        const a = await x.peaksFollow();          // au centre de la zone chargée : rien à demander
        S.lat = 45.18;                            // 20 km plus au nord : il ne reste que 40 km de zone au nord (marge : 45 km)
        const b = await x.peaksFollow();
        const c2 = await x.peaksFollow();         // même endroit : la nouvelle zone est connue
        const n = (await x.peakBoxes()).length;
        Object.assign(S, sv); return { a, b, c: c2, n };
      });
      ok(fol.a === false && fol.b === true && fol.c === false && fol.n >= 2 && hits.length >= 1, `déplacement de 20 km : sommets du nouveau secteur chargés seuls, une fois (${JSON.stringify(fol)}, ${hits.length} requête(s))`);
      await o.context().close();
    }

    // ---------- 1 sexies. démonstration sur une vraie photo : la ligne de crête et les sommets tombent sur la photo
    for (const [id, name, px, py] of [['montblanc', 'Mont Blanc / Monte Bianco', 2541, 104], ['viso', 'Monviso', 892, 328]]) {
      for (const [w, h] of [[844, 390], [390, 844]]) {
        const V = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, deviceScaleFactor: 2 })).newPage();
        const errsV = []; V.on('pageerror', e => errsV.push(e.message)); V.on('console', m => { if (m.type() === 'error') errsV.push(m.text()); });
        await V.goto(base + '?demo=' + id);
        await V.waitForFunction(() => window.__bv && __bv.started && __bv.prof && __bv.vis.length, null, { timeout: 30000 });
        await V.waitForTimeout(1200);
        const r = await V.evaluate(async ([name, px, py]) => {
          const S = __bv, X = __bvx, v = S.vis.find(q => q.name === name);
          S.demoHeading = v.az; await new Promise(q => setTimeout(q, 400));
          const pr = X.projector(innerWidth, innerHeight), po = X.projector(innerWidth, innerHeight, { c: 0, p: 0 });
          const a = pr.P(v.az, v.ang), bb = po.P(X.scAz(px), X.scEl(px, py));
          // la ligne de crête au-dessus du sommet sur la photo
          const ridge = pr.P(v.az, (S.prof[Math.round(v.az * 4) % 1440] + S.prof[Math.ceil(v.az * 4) % 1440]) / 2);
          // la vue reste dans la photo : tourner loin derrière ramène au bord
          S.demoHeading = (X.scAz(0) + 200) % 360; await new Promise(q => setTimeout(q, 300));
          const h = S.demoHeading, a0 = X.scAz(X.SC.def.photo.ox), a1 = X.scAz(X.SC.def.photo.ox + X.SC.def.photo.w), inside = ((h - a0) % 360 + 360) % 360 <= ((a1 - a0) % 360 + 360) % 360;
          return { a, b: bb, ridge, inside, h, auto: S.autoOk, credit: document.querySelector('#sceneCredit').textContent, url: location.search };
        }, [name, px, py]);
        const d = Math.hypot(r.a[0] - r.b[0], r.a[1] - r.b[1]), dr = Math.abs(r.ridge[1] - r.b[1]);
        const T = ` (${id}, ${w > h ? 'paysage' : 'portrait'})`;
        ok(d < 14 && dr < 14, `${name} : l'étiquette et la ligne de crête tombent sur le sommet de la photo (écart ${d.toFixed(1)} px, crête ${dr.toFixed(1)} px)` + T);
        ok(r.inside, `la vue reste dans la photo quand on tourne trop loin (cap ${r.h.toFixed(1)}°)` + T);
        ok(r.auto && /Photo/.test(r.credit) && r.url === '?demo=' + id, `recalage affiché actif, auteur de la photo affiché, adresse ?demo=${id}` + T);
        // caméra avant : la démo montre ce qu'il y a derrière (silhouette du vrai relief alignée sur la ligne de crête)
        await V.click('#flipBtn'); await V.waitForTimeout(500);
        const fr = await V.evaluate(() => {
          const S = __bv, X = __bvx, cv = document.querySelector('#bg'), W = cv.width, H = cv.height, k = W / innerWidth;
          const head = (Math.atan2(S.basis.f[0], S.basis.f[1]) * 180 / Math.PI + 180 + 360) % 360;
          const pr = X.projector(innerWidth, innerHeight), y = pr.P(head, S.prof[Math.round(head * 4) % 1440])[1];
          const d = cv.getContext('2d').getImageData(Math.round(W / 2), 0, 1, H).data; let edge = -1;
          for (let i = 1; i < H; i++) { const dl = Math.abs(d[4 * i] - d[4 * i - 4]) + Math.abs(d[4 * i + 2] - d[4 * i - 2]); if (dl > 25) { edge = i / k; break; } }
          return { front: S.front, y, edge, credit: document.querySelector('#sceneCredit').hidden };
        });
        ok(fr.front && Math.abs(fr.edge - fr.y) < 6 && fr.credit, `caméra avant : on voit le relief derrière soi, aligné sur la crête (écart ${Math.abs(fr.edge - fr.y).toFixed(1)} px)` + T);
        await V.click('#flipBtn'); await V.waitForTimeout(300);
        ok(errsV.length === 0, 'démonstration sur photo : aucune erreur' + T + (errsV.length ? ' : ' + errsV.join(' | ') : ''));
        await V.close();
      }
    }

    // ---------- 1 quinquies. retour à l'accueil (bouton et touche retour) et Quitter
    // avec CloseWatcher (Chrome : la touche Échap joue le rôle de la touche retour d'Android), puis sans (Safari, Firefox : historique)
    for (const cw of [true, false]) {
      const H = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
      if (!cw) await H.addInitScript(() => { delete window.CloseWatcher; });
      const T = cw ? '' : ' (sans CloseWatcher)';
      const back = async () => { if (cw) await H.keyboard.press('Escape'); else await H.goBack(); await H.waitForTimeout(300); };
      const errsH = []; H.on('pageerror', e => errsH.push(e.message));
      const home = () => H.evaluate(() => !document.querySelector('#start').hidden && !__bv.started);
      await H.goto(base); await H.waitForTimeout(800);
      if (await H.evaluate(() => !document.querySelector('#news').hidden)) await H.click('#newsLater');
      ok(await H.evaluate(() => typeof CloseWatcher === 'function') === cw, 'CloseWatcher ' + (cw ? 'présent' : 'absent') + T);
      const len0 = await H.evaluate(() => history.length);
      await H.click('#demoBtn'); await H.waitForTimeout(200);
      ok(await H.evaluate(() => !document.querySelector('#demoPick').hidden && document.querySelectorAll('#demoList .scn').length === 3), 'Démonstration : choix du point de vue (Mont Blanc, Mont Viso, montagne imaginaire)' + T);
      await H.click('#demoList [data-scene=montblanc]');
      await H.waitForFunction(() => __bv.started && __bv.vis.length > 0, null, { timeout: 20000 }); await H.waitForTimeout(300);
      const hb = await H.evaluate(() => { const r = document.getElementById('homeBtn').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width }; });
      ok(hb.w === 44 && hb.l < 20 && hb.t < 80, 'vue caméra : bouton retour en haut à gauche' + T);
      await H.click('#gpxBtn'); await H.waitForTimeout(150);
      await back();
      ok(await H.evaluate(() => document.querySelector('#gpxPanel').hidden && __bv.started && document.querySelector('#start').hidden), 'touche retour avec un panneau ouvert : le panneau se ferme, la vue reste' + T);
      await back();
      ok(await home(), 'touche retour : retour à l\'accueil' + T);
      ok(await H.evaluate(() => __bv.lat == null && __bv.peaks.size === 0 && __bv.places.size === 0 && !__bvx.SC.def && document.querySelector('#sceneCredit').hidden), 'en quittant la démo, ses sommets, sa photo et sa position sont oubliés' + T);
      await H.click('#demoBtn'); await H.click('#demoList [data-scene=imag]'); await H.waitForTimeout(600);
      ok(await H.evaluate(() => __bv.started && __bv.vis.length >= 3), 'la démo se relance depuis l\'accueil' + T);
      await H.click('#homeBtn'); await H.waitForTimeout(300);
      ok(await home(), 'bouton retour : retour à l\'accueil' + T);
      // Chrome ne laisse window.close() fermer l'app que si l'historique n'a qu'une entrée
      if (cw) ok(await H.evaluate(() => history.length) === len0, `aller-retour vue/accueil sans entrée d'historique en plus (${len0}) : « Quitter » peut fermer l'app`);
      await H.click('#quitBtn'); await H.waitForTimeout(600);
      ok(/arrêtés/.test(await H.textContent('#msg')), 'Quitter : capteurs arrêtés et explication si la page ne peut pas se fermer' + T);
      ok(errsH.length === 0, 'retour et Quitter : aucune erreur' + T + (errsH.length ? ' : ' + errsH.join(' | ') : ''));
      await H.close();
    }

    // ---------- 2. mises à jour : rien ne s'installe sans accord
    const q = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const st = () => q.evaluate(() => ({ ver: document.querySelector('#ver').textContent, btn: document.querySelector('#updBtn').textContent, dot: document.querySelector('#dataBtn').classList.contains('has-update'), news: !document.querySelector('#news').hidden }));
    await q.goto(base); await q.waitForTimeout(1500); await q.reload(); await q.waitForTimeout(1500);
    ok((await st()).ver.includes(version), 'version installée affichée : ' + version);
    const [a, bb, c] = version.split('.').map(Number); const next = `${a}.${bb}.${c + 1}`;
    for (const f of ['sw.js', 'app.js']) fs.writeFileSync(path.join(root, f), read(f).replace(/APP_VERSION\s*=\s*'[\d.]+'/, `APP_VERSION='${next}'`));
    fs.writeFileSync(path.join(root, 'index.html'), read('index.html').replace(/app\.js\?v=[\d.]+/, `app.js?v=${next}`));
    const nj = JSON.parse(read('nouveautes.json')); nj[next] = ['Phrase de test.']; fs.writeFileSync(path.join(root, 'nouveautes.json'), JSON.stringify(nj));
    await q.click('#demoBtn'); await q.click('#demoList [data-scene=imag]'); await q.waitForTimeout(400);
    await q.click('#dataBtn'); await q.click('#updBtn'); await q.waitForTimeout(3500);
    if ((await st()).news) await q.click('#newsLater');
    let s = await st();
    ok(s.btn.includes('Installer') && s.dot, 'nouvelle version détectée : bouton « Installer » et point');
    await q.reload(); await q.waitForTimeout(2500);
    if ((await st()).news) await q.click('#newsLater');
    ok((await st()).ver.includes(version) && !(await st()).ver.includes(next), 'après rechargement sans accord : ancienne version toujours servie');
    ok(await q.evaluate(n => { const e = document.querySelector('#startUpd'); return !e.hidden && e.offsetHeight > 0 && e.textContent.includes(n); }, next), 'accueil : nouvelle version annoncée après « Plus tard »');
    await q.click('#startUpd'); await q.waitForTimeout(600);
    ok((await st()).news, 'accueil : toucher l\'annonce rouvre « Nouvelle version »');
    await q.click('#newsLater');
    await q.click('#demoBtn'); await q.click('#demoList [data-scene=imag]'); await q.click('#dataBtn'); await q.click('#updBtn'); await q.waitForTimeout(400);
    await q.click('#newsOk'); await q.waitForTimeout(2500);
    ok((await st()).ver.includes(next), 'après « Installer maintenant » : ' + next);
  } catch (e) { console.log('ÉCHEC  exception : ' + e.message); fails++; }
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} échec(s)` : '\nTous les tests passent');
  process.exit(fails ? 1 : 0);
});
