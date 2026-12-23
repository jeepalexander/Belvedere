// Copyright (c) 2026 Jean-Philippe Alexander. SPDX-License-Identifier: PolyForm-Strict-1.0.0 (voir LICENSE et NOTICE)
// Code de l'application CimeAvue (ex-Belvédère), sorti tel quel de index.html (co-auteur : Claude) : la CSP de la page n'autorise plus
// aucun script écrit dans la page ('unsafe-inline' absent de script-src). APP_VERSION est mis à jour ici par tools/release.py.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const D2R = Math.PI / 180, RE = 6371000;
const qs = new URLSearchParams(location.search);
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

/* ---------- état ---------- */
// 0.7.5 : jusqu'à 0.7.3, le recalage auto était ajouté au réglage manuel enregistré à chaque ouverture du cadenas et à chaque mise à jour.
// Le décalage gardé dans le téléphone pouvait donc atteindre des dizaines de degrés : on le remet à zéro une fois.
if (lsGet('bv.offClean') !== '1') { lsSet('bv.manYaw', 0); lsSet('bv.manPitch', 0); lsSet('bv.offClean', '1'); }
const S = {
  demo: false, started: false,
  lat: null, lon: null, gpsAlt: null, h0: null, moved: null,
  ori: null, haveAbs: false, compass: null, iosYaw: 0, rawBasis: null,
  basis: { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] },
  manYaw: +(lsGet('bv.manYaw') || 0), manPitch: +(lsGet('bv.manPitch') || 0),
  autoYaw: 0, autoPitch: 0, autoOk: false, autoAt: 0,
  fov: +(lsGet('bv.fov') || 65), fovOther: +(lsGet('bv.fovFront') || 75), front: false, zoom: 1, hwZoom: 1,
  locked: true, showGpx: false, gpx: null, gpxPts: null, gpxName: '', gpxProf: null, showProf: lsGet('bv.gpxProf') !== '0', sel: null,
  hid: [], huts: new Map(), cols: new Map(), lakes: new Map(), visPoi: [], showPoi: true, track: null, hits: [], trackInfo: null, showHidden: lsGet('bv.hidden') !== '0', eco: lsGet('bv.eco') === '1', showSun: lsGet('bv.sun') !== '0', showSky: lsGet('bv.sky') !== '0', sunAt: null, gpsAcc: null, compassAcc: null,
  prof: null, peaks: new Map(), vis: [], places: new Map(), visPlaces: [], nearPlace: null, frozen: false, dataOk: false,
  demoHeading: 0, demoPitch: 2, demoTrueYaw: 2.5, demoTruePitch: -1.2
};
const N = 1440;

/* ---------- relief (MNT) ---------- */
const DEMZ = 10;
const DEM = {
  tiles: new Map(), demo: false, scene: false,
  xy(lat, lon) {
    const n = 2 ** DEMZ, s = Math.sin(lat * D2R);
    return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
  },
  px(gx, gy) {
    const t = this.tiles.get((gx >> 8) * 2048 + (gy >> 8));
    return t ? t[(gy & 255) * 256 + (gx & 255)] : NaN;
  },
  get(lat, lon) {
    if (this.scene) return sceneElev(lat, lon);
    if (this.demo) return demoElev(lat, lon);
    const [tx, ty] = this.xy(lat, lon);
    const px = tx * 256 - 0.5, py = ty * 256 - 0.5;
    const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const a = this.px(x0, y0), b = this.px(x0 + 1, y0), c = this.px(x0, y0 + 1), d = this.px(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
};

/* relief fictif pour la démo */
const DEMO_BASE = { lat: 45.9, lon: 6.9 };
const demoPeaksDef = [
  ["Dent des Corbeaux", 7.5, -2.7, 2590, 1.3],
  ["Aiguille Rouge", 15.8, -2.5, 3570, 2.0],
  ["Pic de l'Aube", 13.0, 0.7, 3300, 1.8],
  ["Grande Aiguille Bleue", 23.3, -5.8, 4260, 2.5],
  ["Mont Argentier", 37.4, 6.6, 4450, 3.0],
  ["Dôme du Levant", 19.1, 5.8, 3720, 2.4],
  ["Aiguille du Silence", 26.3, 12.3, 4290, 3.0],
  ["Pointe Cristal", 27.9, -13.6, 4240, 3.0],
  ["Pic des Ombres", 43.6, -10.9, 3900, 2.0]
];
function demoElev(lat, lon) {
  const ny = (lat - DEMO_BASE.lat) * 111.2, nx = (lon - DEMO_BASE.lon) * 111.2 * Math.cos(DEMO_BASE.lat * D2R);
  let h = 900;
  for (const p of demoPeaksDef) {
    const d = Math.hypot(nx - p[2], ny - p[1]);
    h += (p[3] - 900) * Math.exp(-Math.pow(d / p[4], 1.45));
  }
  const rg = (a, b, f) => 1 - Math.abs(Math.sin(nx * a + ny * b + f));
  const ridge = 0.5 * rg(2.1, 1.3, 0.4) + 0.3 * rg(5.3, -3.1, 1.7) + 0.2 * rg(11, 7.7, 0.9);
  return 700 + (h - 700) * (0.82 + 0.36 * ridge);
}
function demoPeakList() {
  return demoPeaksDef.map((p, i) => {
    const lat = DEMO_BASE.lat + p[1] / 111.2, lon = DEMO_BASE.lon + p[2] / (111.2 * Math.cos(DEMO_BASE.lat * D2R));
    return { id: 'd' + i, name: p[0], ele: Math.round(demoElev(lat, lon) / 10) * 10, lat, lon };
  });
}

const demoHutsDef = [["Refuge de l'Aube", 12.4, 0.2, 2480], ["Refuge des Lacs", 21.6, -5.0, 2750], ["Refuge Cristal", 26.2, -12.3, 2650]];
function demoHutList() {
  return demoHutsDef.map((p, i) => ({ id: 'h' + i, name: p[0], ele: p[3], lat: DEMO_BASE.lat + p[1] / 111.2, lon: DEMO_BASE.lon + p[2] / (111.2 * Math.cos(DEMO_BASE.lat * D2R)) }));
}
const demoColsDef = [["Col de la Combe", 13.5, -2.5], ["Col des Corbeaux", 6.6, -4.4], ["Col du Levant", 14.5, 6.0]];
const demoLakesDef = [["Lac Bleu", 6.0, -1.5], ["Lac de l'Aube", 7.0, -0.5], ["Lac Noir", 7.5, 5.5]];
const demoAt = (p, i, pre) => ({ id: pre + i, name: p[0], lat: DEMO_BASE.lat + p[1] / 111.2, lon: DEMO_BASE.lon + p[2] / (111.2 * Math.cos(DEMO_BASE.lat * D2R)) });
const demoPlacesDef = [["Val-Clair", 6, 1.5, "town"], ["Saint-Aubin", 9, -4, "village"], ["Les Moulins", 5, 8, "village"], ["Bourg-Rochefort", 12, 3, "town"], ["La Combe", 4, -6, "village"]];
function demoPlaceList() {
  return demoPlacesDef.map((p, i) => ({ id: 'p' + i, name: p[0], type: p[3], lat: DEMO_BASE.lat + p[1] / 111.2, lon: DEMO_BASE.lon + p[2] / (111.2 * Math.cos(DEMO_BASE.lat * D2R)) }));
}

/* ---------- démo sur une vraie photo : panorama calé sur le vrai relief et les vrais sommets ---------- */
// Chaque point de vue (dossier demo/) : photo panoramique libre de droits, relief réel autour (fin près de toi, plus grossier au loin),
// sommets, cols, lacs et villages d'OpenStreetMap, et le calage de la photo : direction de chaque colonne de pixels
// (az0 + dpp·x, plus une petite correction k2, k3 de l'assemblage du panorama) et hauteur de l'horizon (polynôme c en x).
const BV_SCENES = [
  { id: 'montblanc', name: 'Mont Blanc', sub: 'depuis le sommet du Brévent, 2 525 m' },
  { id: 'viso', name: 'Mont Viso', sub: 'depuis le pic de Caramantran, Queyras, 3 021 m' },
  { id: 'imag', name: 'Montagne imaginaire', sub: 'relief inventé, marche sans connexion' }
];
const SC = { def: null, img: null, fine: null, coarse: null, keys: [] };
async function bvGrid(g) {
  const im = new Image(); im.src = g.src; await im.decode();
  const cv = document.createElement('canvas'); cv.width = g.w; cv.height = g.h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
  const d = cx.getImageData(0, 0, g.w, g.h).data, a = new Float32Array(g.w * g.h);
  for (let i = 0; i < a.length; i++) { const v = d[4 * i] * 256 + d[4 * i + 1]; a[i] = v ? v - 32768 : NaN; } // 0 : pas de relief ici
  return Object.assign({}, g, { a });
}
function gridGet(g, lat, lon) {
  if (!g) return NaN;
  const n = 2 ** g.z * 256, s = Math.sin(lat * D2R);
  const px = (lon + 180) / 360 * n - 0.5 - g.x0, py = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - 0.5 - g.y0;
  const x0 = Math.floor(px), y0 = Math.floor(py);
  if (x0 < 0 || y0 < 0 || x0 >= g.w - 1 || y0 >= g.h - 1) return NaN;
  const fx = px - x0, fy = py - y0, i = y0 * g.w + x0, A = g.a;
  return (A[i] * (1 - fx) + A[i + 1] * fx) * (1 - fy) + (A[i + g.w] * (1 - fx) + A[i + g.w + 1] * fx) * fy;
}
function sceneElev(lat, lon) { const v = gridGet(SC.fine, lat, lon); return isFinite(v) ? v : gridGet(SC.coarse, lat, lon); }
// photo → direction : x, y en pixels de la photo d'origine
function scAz(x) { const P = SC.def.photo, t = x / P.W - 0.5; return P.az0 + P.dpp * x + (P.k2 * t * t + P.k3 * t * t * t) * P.W * P.dpp / 10; }
function scF(x) { const P = SC.def.photo, t = x / P.W - 0.5; return 1 / ((P.dpp + (2 * P.k2 * t + 3 * P.k3 * t * t) * P.dpp / 10) * D2R); }
function scHor(x) { const c = SC.def.photo.c, t = x / SC.def.photo.W - 0.5; return c[0] + c[1] * t + c[2] * t * t + c[3] * t * t * t; }
function scEl(x, y) { return Math.atan((scHor(x) - y) / scF(x)) / D2R; }
async function loadScene(id) {
  const r = await fetch('demo/' + id + '.json'); if (!r.ok) throw new Error('scène');
  const def = await r.json(), img = new Image(); img.src = def.photo.src;
  const [fine, coarse] = await Promise.all([bvGrid(def.fine), bvGrid(def.coarse), img.decode()]);
  SC.def = def; SC.img = img; SC.fine = fine; SC.coarse = coarse; SC.drawn = null;
  // couleur moyenne du haut de la photo, pour le ciel au-dessus
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const cx = cv.getContext('2d');
  cx.drawImage(img, 0, 0, img.width, 6, 0, 0, 64, 4); const d = cx.getImageData(0, 0, 64, 1).data;
  let rr = 0, gg = 0, bb = 0; for (let i = 0; i < 64; i++) { rr += d[4 * i]; gg += d[4 * i + 1]; bb += d[4 * i + 2]; }
  SC.sky = `rgb(${rr / 64 | 0},${gg / 64 | 0},${bb / 64 | 0})`;
  // première et dernière lignes de la photo, adoucies : étirées au-dessus et au-dessous de la photo sans faire de rayures
  const edge = y => {
    const sm = document.createElement('canvas'); sm.width = 40; sm.height = 1; sm.getContext('2d').drawImage(img, 0, y, img.width, 1, 0, 0, 40, 1);
    const big = document.createElement('canvas'); big.width = img.width; big.height = 1;
    const bx = big.getContext('2d'); bx.imageSmoothingEnabled = true; bx.drawImage(sm, 0, 0, 40, 1, 0, 0, img.width, 1); return big;
  };
  SC.top = edge(2); SC.bot = edge(img.height - 2);
}
function sceneAdd() {
  SC.keys = [];
  const before = new Set([...S.peaks.keys(), ...S.places.keys(), ...S.cols.keys(), ...S.lakes.keys(), ...S.huts.keys()].map(String));
  addPeaks(SC.def.elements);
  for (const m of [S.peaks, S.places, S.cols, S.lakes, S.huts]) for (const k of m.keys()) if (!before.has(String(k))) SC.keys.push([m, k]);
}
function sceneDrop() {
  for (const [m, k] of SC.keys) m.delete(k);
  SC.keys = []; SC.def = SC.img = SC.fine = SC.coarse = null; DEM.scene = false;
}
// la photo ne fait pas tout le tour : on garde la vue dans la photo
function sceneClamp(W, H) {
  if (!SC.def || S.front) return; // caméra avant : on regarde derrière, hors de la photo
  const P = SC.def.photo, f = projector(W, H, { c: 0, p: 0 }).f, hv = Math.atan(W / 2 / f) / D2R + 0.5;
  const a0 = scAz(P.ox + 4) + hv, a1 = scAz(P.ox + P.w - 4) - hv, c = 0;
  let h = S.demoHeading + c; while (h < a0 - 180) h += 360; while (h > a0 + 180) h -= 360;
  if (a1 > a0) h = Math.min(a1, Math.max(a0, h)); else h = (a0 + a1) / 2;
  S.demoHeading = ((h - c) % 360 + 360) % 360;
}
function drawPhotoScene(cv, cx, W, H) {
  const P = SC.def.photo, img = SC.img, pr = projector(W, H, { c: 0, p: 0, front: S.front }); // la photo est déjà calée : pas de décalage simulé
  const B = S.basis, key = [W, H, S.fov, S.front, B.f[0].toFixed(5), B.f[1].toFixed(5), B.f[2].toFixed(5), B.u[2].toFixed(5)].join('|');
  if (SC.drawn === key) return; // image fixe : on ne redessine que si la vue bouge
  SC.drawn = key;
  // hors de la photo (derrière toi avec la caméra avant) : le vrai relief en silhouette, sous un ciel de jour
  drawReliefFill(cx, W, H, pr, ['#3d78c2', '#79a9dc', '#b9d2ea'], ['#7d8a99', '#55606e', '#2c3440']);
  const head = Math.atan2(B.f[0], B.f[1]) / D2R + (S.front ? 180 : 0), half = Math.atan(W / 2 / pr.f) / D2R + 2;
  const step = Math.max(2, Math.round(0.4 / P.dpp)), NB = 10; // bandes d'environ 0,4° de large, coupées en 10 morceaux en hauteur (la perspective n'est pas linéaire)
  for (let xa = 0; xa < P.w; xa += step) {
    const xb = Math.min(P.w, xa + step), xo = P.ox + (xa + xb) / 2, az = scAz(xo);
    if (Math.abs(((az - head) % 360 + 540) % 360 - 180) > half) continue;
    const pa = pr.P(scAz(P.ox + xa), 0), pb = pr.P(scAz(P.ox + xb), 0);
    if (!pa || !pb) continue;
    const x0 = Math.min(pa[0], pb[0]), w = Math.abs(pb[0] - pa[0]) + 0.8;
    let prev = null;
    for (let k = 0; k <= NB; k++) {
      const ys = P.h * k / NB, q = pr.P(az, scEl(xo, P.oy + ys));
      if (!q) { prev = null; continue; }
      if (k === 0 && q[1] > 0) cx.drawImage(SC.top, xa, 0, xb - xa, 1, x0, 0, w, q[1] + 0.5); // ciel : la première ligne de la photo, adoucie, étirée vers le haut
      if (prev) cx.drawImage(img, xa, prev[0], xb - xa, ys - prev[0], x0, prev[1], w, q[1] - prev[1] + 0.6);
      if (k === NB && q[1] < H) cx.drawImage(SC.bot, xa, 0, xb - xa, 1, x0, q[1] - 0.5, w, H - q[1] + 1);
      prev = [ys, q[1]];
    }
  }
  const fg = cx.createLinearGradient(0, H * 0.82, 0, H); fg.addColorStop(0, 'rgba(15,22,32,0)'); fg.addColorStop(1, 'rgba(15,22,32,.55)');
  cx.fillStyle = fg; cx.fillRect(0, H * 0.82, W, H * 0.18);
}

function tileRange(lat, lon, km) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * D2R));
  const [x0, y0] = DEM.xy(lat + dLat, lon - dLon), [x1, y1] = DEM.xy(lat - dLat, lon + dLon);
  return { x0: Math.max(0, Math.floor(x0)), x1: Math.min(1023, Math.floor(x1)), y0: Math.max(0, Math.floor(y0)), y1: Math.min(1023, Math.floor(y1)) };
}
async function getResp(url, net) {
  let c = null;
  try { c = await caches.open('belvedere-data'); const m = await c.match(url); if (m) return m; } catch (e) { c = null; }
  if (!net) return null;
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) return null;
  if (c) { try { await c.put(url, r.clone()); } catch (e) {} }
  return r;
}
async function loadTile(x, y, net) {
  const k = x * 2048 + y;
  if (DEM.tiles.has(k)) return true;
  try {
    const r = await getResp(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${DEMZ}/${x}/${y}.png`, net);
    if (!r) return false;
    const bmp = await createImageBitmap(await r.blob());
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0);
    const d = cx.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) a[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768;
    DEM.tiles.set(k, a);
    return true;
  } catch (e) { return false; }
}
async function ensureTiles(r, net, onProg) {
  const todo = [];
  for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) if (!DEM.tiles.has(x * 2048 + y)) todo.push([x, y]);
  let done = 0, fail = 0;
  const worker = async () => {
    while (todo.length) {
      const [x, y] = todo.pop();
      if (!(await loadTile(x, y, net))) fail++;
      done++; if (onProg) onProg(done, done + todo.length);
    }
  };
  const total = todo.length;
  await Promise.all(Array.from({ length: 6 }, worker));
  return { total, fail };
}

/* ---------- sommets (OpenStreetMap) ---------- */
function addPeaks(list) {
  for (const e of list || []) {
    if (!e.tags || !e.tags.name) continue;
    if (e.tags.tourism) { S.huts.set(e.id, { id: e.id, name: e.tags.name, lat: e.lat, lon: e.lon, ele: parseFloat(String(e.tags.ele || '').replace(',', '.')) }); continue; }
    if (e.tags.place) { S.places.set(e.id, { id: e.id, name: e.tags.name, type: e.tags.place, lat: e.lat, lon: e.lon }); continue; }
    // cols (col ou selle nommés) et lacs (surface d'eau nommée : son centre)
    if (e.tags.mountain_pass === 'yes' || e.tags.natural === 'saddle') { S.cols.set(e.id, { id: e.id, name: e.tags.name, lat: e.lat, lon: e.lon, ele: parseFloat(String(e.tags.ele || '').replace(/\s/g, '').replace(',', '.')) }); continue; }
    if (e.tags.natural === 'water') { const c = e.center || e; if (c.lat != null) S.lakes.set(e.type + e.id, { id: e.type + e.id, name: e.tags.name, lat: c.lat, lon: c.lon }); continue; }
    const ele = parseFloat(String(e.tags.ele).replace(',', '.'));
    if (!isFinite(ele)) continue;
    S.peaks.set(e.id, { id: e.id, name: e.tags.name, ele, lat: e.lat, lon: e.lon });
  }
}
async function loadPeaksCache() {
  try {
    const c = await caches.open('belvedere-peaks');
    for (const k of await c.keys()) { const r = await c.match(k); addPeaks((await r.json()).elements); }
  } catch (e) {}
}
/* ---------- Overpass : réessais et serveur de secours ---------- */
// Serveur principal puis miroir public (tous deux dans connect-src de index.html) ; attente croissante entre les essais.
const BV_OVP_SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const BV_OVP_PLAN = [[0, 0], [1, 0], [0, 3000], [1, 8000]]; // [serveur, attente avant l'essai en ms]
const BV_OVP_TIMEOUT = 100000;
let bvOvpNote = null; // texte d'attente affiché pendant les nouveaux essais (posé par runDownload)
function ovpWait(ms) { return new Promise(r => setTimeout(r, ms)); }
async function overpassQuery(q, opt) {
  opt = opt || {};
  const plan = opt.plan || BV_OVP_PLAN, servers = opt.servers || BV_OVP_SERVERS, tmo = opt.timeout || BV_OVP_TIMEOUT;
  let last = null;
  for (let i = 0; i < plan.length; i++) {
    const [si, wait] = plan[i];
    if (i > 0 && bvOvpNote) bvOvpNote(`Serveur des sommets occupé, nouvel essai (${i + 1}/${plan.length})…`);
    if (wait) await ovpWait(wait);
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), tmo) : null;
    try {
      const r = await fetch(servers[si % servers.length], { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: ctl ? ctl.signal : undefined });
      if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.elements)) return j; last = 'bad'; continue; }
      last = r.status;
      if (r.status === 400) break; // requête refusée : inutile d'insister
    } catch (e) { last = e && e.name === 'AbortError' ? 'timeout' : 'net'; }
    finally { if (t) clearTimeout(t); }
  }
  const err = new Error(last === 'net' ? 'pas de réseau pour joindre le serveur des sommets. Vérifie ta connexion et réessaie.'
    : last === 'timeout' ? 'le serveur des sommets met trop de temps à répondre. Réessaie dans quelques minutes.'
    : 'le serveur des sommets est surchargé en ce moment. Réessaie dans quelques minutes.');
  err.code = last;
  throw err;
}
async function fetchPeaks(lat, lon, km) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * D2R));
  const b = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map(v => v.toFixed(3));
  const bb = b.join(',');
  const q = `[out:json][timeout:90];(node["natural"="peak"]["name"]["ele"~"^[0-9]{3,4}"](${bb});node["tourism"~"^(alpine_hut|wilderness_hut)$"]["name"](${bb});node["mountain_pass"="yes"]["name"](${bb});node["natural"="saddle"]["name"](${bb});way["natural"="water"]["name"](${bb});relation["natural"="water"]["name"](${bb}););out center;`;
  const j = await overpassQuery(q);
  addPeaks(j.elements);
  BV_PK_BOXES.push(b.map(Number));
  try { const c = await caches.open('belvedere-peaks'); await c.put(new Request('https://belvedere.local/peaks/' + b.join('_')), new Response(JSON.stringify({ elements: j.elements }))); } catch (e) {}
  try { await fetchPlaces(lat, lon, Math.min(km, 45)); } catch (e) {}
}
/* ---------- sommets qui suivent tes déplacements ---------- */
// Zones dont les sommets sont déjà chargés : celles du cache (nom = sud_ouest_nord_est) et celles de cette session.
// Quand il reste moins de BV_PK_EDGE km de zone chargée devant toi (soit environ 15 km de marche), les sommets du nouveau secteur (60 km autour) sont demandés.
const BV_PK_BOXES = [], BV_PK_EDGE = 45;
let bvPkBusy = false, bvPkFailAt = 0;
async function peakBoxes() {
  const out = BV_PK_BOXES.slice();
  try {
    const c = await caches.open('belvedere-peaks');
    for (const k of await c.keys()) { const m = /\/peaks\/(-?[\d.]+)_(-?[\d.]+)_(-?[\d.]+)_(-?[\d.]+)$/.exec(k.url); if (m) out.push(m.slice(1).map(Number)); }
  } catch (e) {}
  return out;
}
function boxCovers(b, lat, lon, km) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * D2R));
  return lat - dLat >= b[0] && lon - dLon >= b[1] && lat + dLat <= b[2] && lon + dLon <= b[3];
}
async function peaksFollow() {
  if (bvPkBusy || S.demo || S.lat == null || !navigator.onLine || Date.now() - bvPkFailAt < 10 * 60000) return false;
  bvPkBusy = true;
  try {
    const lat = S.lat, lon = S.lon;
    if ((await peakBoxes()).some(b => boxCovers(b, lat, lon, BV_PK_EDGE))) return false;
    setChip('Sommets du nouveau secteur…');
    await fetchPeaks(lat, lon, 60);
    computePeaks();
    return true;
  } catch (e) { bvPkFailAt = Date.now(); return false; } // sans réseau ou serveur occupé : nouvel essai dans 10 min
  finally { bvPkBusy = false; }
}
async function fetchPlaces(lat, lon, km) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * D2R));
  const b = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map(v => v.toFixed(3));
  const q = `[out:json][timeout:60];node["place"~"^(city|town|village)$"]["name"](${b.join(',')});out;`;
  const j = await overpassQuery(q);
  addPeaks(j.elements);
  try { const c = await caches.open('belvedere-peaks'); await c.put(new Request('https://belvedere.local/places/' + b.join('_')), new Response(JSON.stringify({ elements: j.elements }))); } catch (e) {}
}

/* ---------- profil de crête ---------- */
function computeSkyline() {
  if (S.lat == null) return;
  const g = DEM.get(S.lat, S.lon);
  S.h0 = (isFinite(g) ? g : (S.gpsAlt || 0)) + 1.7;
  if (S.demo && SC.def) S.h0 = SC.def.h0; // hauteur où la photo a été prise (le relief lisse le sommet)
  const cos0 = Math.cos(S.lat * D2R), prof = new Float32Array(N), maxM = 80000;
  for (let i = 0; i < N; i++) {
    const az = i * 2 * Math.PI / N, sa = Math.sin(az), ca = Math.cos(az);
    let best = -90;
    for (let d = 150; d <= maxM; d += Math.max(60, d * 0.015)) {
      const h = DEM.get(S.lat + ca * d / RE / D2R, S.lon + sa * d / (RE * cos0) / D2R);
      if (!isFinite(h)) continue;
      const a = Math.atan2(h - S.h0 - d * d / (2 * RE) * 0.87, d) / D2R;
      if (a > best) best = a;
    }
    prof[i] = best;
  }
  S.prof = prof;
  computePeaks();
  S.moved = { lat: S.lat, lon: S.lon };
  S.dataOk = isFinite(g);
}
function horizonAt(az) {
  const f = ((az % 360) + 360) % 360 / 360 * N, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
  return S.prof[i] * (1 - t) + S.prof[j] * t;
}
function bearing(lat, lon) {
  const cos0 = Math.cos(S.lat * D2R);
  const dy = (lat - S.lat) * D2R * RE, dx = (lon - S.lon) * D2R * RE * cos0;
  return { az: (Math.atan2(dx, dy) / D2R + 360) % 360, d: Math.hypot(dx, dy) };
}
function los(az, d, ang, tol) {
  const a = az * D2R, sa = Math.sin(a), ca = Math.cos(a), cos0 = Math.cos(S.lat * D2R);
  for (let r = 150; r < d - 150; r += Math.max(60, r * 0.015)) {
    const h = DEM.get(S.lat + ca * r / RE / D2R, S.lon + sa * r / (RE * cos0) / D2R);
    if (isFinite(h) && Math.atan2(h - S.h0 - r * r / (2 * RE) * 0.87, r) / D2R > ang + tol) return false;
  }
  return true;
}
function blocker(az, d, ang) {
  const a = az * D2R, sa = Math.sin(a), ca = Math.cos(a), cos0 = Math.cos(S.lat * D2R); let best = null;
  for (let r = 150; r < d - 150; r += Math.max(60, r * 0.015)) {
    const lat = S.lat + ca * r / RE / D2R, lon = S.lon + sa * r / (RE * cos0) / D2R, h = DEM.get(lat, lon);
    if (!isFinite(h)) continue;
    const an = Math.atan2(h - S.h0 - r * r / (2 * RE) * 0.87, r) / D2R;
    if (!best || an > best.ang) best = { r, lat, lon, ang: an };
  }
  return best && best.ang > ang + 0.3 ? best : null;
}
function behindName(bl, self) {
  let near = null, nd = 3500;
  for (const q of S.peaks.values()) {
    if (q === self) continue;
    const dd = approxDist(q, bl);
    if (dd < nd && approxDist(q, S) < bl.r + 1500) { near = q; nd = dd; }
  }
  return near ? near.name : null;
}
function computePeaks() {
  const out = [], cand = [];
  for (const p of S.peaks.values()) {
    const b = bearing(p.lat, p.lon);
    if (b.d < 400 || b.d > 100000) continue;
    const ang = Math.atan2(p.ele - S.h0 - b.d * b.d / (2 * RE) * 0.87, b.d) / D2R;
    if (ang < -4) continue;
    if (!(ang >= horizonAt(b.az) - 0.3 || los(b.az, b.d, ang, 0.3))) {
      if (b.d <= 75000 && ang > -3) cand.push({ p, b, ang, score: p.ele - 8 * b.d / 1000 });
      continue;
    }
    out.push({ key: p.id, name: p.name, ele: p.ele, az: b.az, d: b.d, ang, score: p.ele - 8 * b.d / 1000 });
  }
  out.sort((a, b) => b.score - a.score);
  S.vis = out.slice(0, 200);
  cand.sort((a, b) => b.score - a.score);
  S.hid = [];
  for (const c of cand.slice(0, 30)) {
    const bl = blocker(c.b.az, c.b.d, c.ang);
    if (!bl) continue;
    S.hid.push({ key: c.p.id, name: c.p.name, ele: c.p.ele, az: c.b.az, d: c.b.d, ang: c.ang, hidden: true, behind: behindName(bl, c.p), score: c.score });
    if (S.hid.length >= 12) break;
  }
  computePlaces();
  computePoi();
  computeMarks();
  if (S.gpxPts) computeGpx();
}
/* ---------- cols, lacs et refuges dans la vue (OpenStreetMap, téléchargés avec les sommets) ---------- */
const BV_POI = { hut: ['Refuge', '#d9803f', 25000, 8], col: ['Col', '#c9a6ff', 20000, 8], lake: ['Lac', '#5cc2ff', 15000, 6] };
function computePoi() {
  const out = [];
  for (const [kind, map] of [['hut', S.huts], ['col', S.cols], ['lake', S.lakes]]) {
    const [, , maxD, maxN] = BV_POI[kind], list = [];
    for (const q of map.values()) {
      const b = bearing(q.lat, q.lon); if (b.d < 150 || b.d > maxD) continue;
      const g = DEM.get(q.lat, q.lon), e = isFinite(g) ? g : isFinite(q.ele) ? q.ele : NaN; if (!isFinite(e)) continue;
      const ang = Math.atan2(e + (kind === 'lake' ? 0 : 3) - S.h0 - b.d * b.d / (2 * RE) * 0.87, b.d) / D2R;
      if (!los(b.az, b.d, ang, 0.3)) continue; // seulement ce qu'on voit vraiment
      list.push({ key: kind + ':' + q.id, poi: kind, name: q.name, ele: isFinite(q.ele) && kind !== 'lake' ? q.ele : e, az: b.az, d: b.d, ang });
    }
    list.sort((a, b) => a.d - b.d); out.push(...list.slice(0, maxN));
  }
  S.visPoi = out;
}
// étiquettes : une boîte touche une autre si elles sont à moins de BV_GAP (en unités d'écran) l'une de l'autre
const BV_GAP = 4;
function bvHit(boxes, box, u) { const m = BV_GAP * (u || 1); return boxes.some(b => box[0] < b[2] + m && box[2] > b[0] - m && box[1] < b[3] + m && box[3] > b[1] - m); }
// première place libre parmi les décalages verticaux proposés : renvoie le décalage choisi (et réserve la boîte), sinon null
function bvSpot(boxes, x, w, top, bot, dys, u, H) {
  for (const dy of dys) {
    const box = [x - w / 2, top + dy, x + w / 2, bot + dy];
    if (box[1] < 50 * u || (H && box[3] > H - 10 * u)) continue;
    if (!bvHit(boxes, box, u)) { boxes.push(box); return dy; }
  }
  return null;
}
function drawPoi(ctx, W, H, u, P, boxes, o) {
  ctx.save(); ctx.textAlign = 'center';
  let n = 0;
  for (const p of S.visPoi) {
    if (n >= 12) break;
    const pt = P(p.az, p.ang); if (!pt || pt[0] < 10 * u || pt[0] > W - 10 * u || pt[1] < 70 * u || pt[1] > H - 40 * u) continue;
    const [kn, col] = BV_POI[p.poi], [x, y] = pt;
    ctx.font = `italic 600 ${11 * u}px system-ui,sans-serif`;
    const l2 = `${kn === 'Lac' ? '' : fmtM(p.ele) + ' m · '}${km(p.d)}`, w = Math.max(ctx.measureText(p.name).width, ctx.measureText(l2).width) + 8 * u;
    const box = [x - w / 2, y + 7 * u, x + w / 2, y + 34 * u];
    if (bvHit(boxes, box, u)) continue;
    boxes.push(box); n++;
    // pictogramme : maison (refuge), selle (col), goutte (lac)
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(8,20,36,.85)'; ctx.lineWidth = 1.4 * u; ctx.beginPath();
    if (p.poi === 'hut') { ctx.moveTo(x - 6 * u, y - 1 * u); ctx.lineTo(x, y - 7 * u); ctx.lineTo(x + 6 * u, y - 1 * u); ctx.lineTo(x + 5 * u, y - 1 * u); ctx.lineTo(x + 5 * u, y + 5 * u); ctx.lineTo(x - 5 * u, y + 5 * u); ctx.lineTo(x - 5 * u, y - 1 * u); ctx.closePath(); }
    else if (p.poi === 'col') { ctx.moveTo(x - 8 * u, y - 5 * u); ctx.quadraticCurveTo(x, y + 6 * u, x + 8 * u, y - 5 * u); ctx.lineTo(x + 8 * u, y + 4 * u); ctx.lineTo(x - 8 * u, y + 4 * u); ctx.closePath(); }
    else { ctx.ellipse(x, y, 8 * u, 4 * u, 0, 0, 7); }
    ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.75)';
    ctx.strokeText(p.name, x, y + 19 * u); ctx.fillStyle = o.mono ? '#fff' : col; ctx.fillText(p.name, x, y + 19 * u);
    ctx.font = `${9.5 * u}px system-ui,sans-serif`; ctx.strokeText(l2, x, y + 31 * u); ctx.fillStyle = '#dbe6f2'; ctx.fillText(l2, x, y + 31 * u);
    if (o.hits) o.hits.push({ box: [x - w / 2, y - 10 * u, x + w / 2, y + 34 * u], p });
  }
  ctx.restore();
}
/* ---------- repères enregistrés (voiture, refuge, source…) : vus dans la caméra même cachés ---------- */
const BV_MK = { car: ['Voiture', '#2f8cf0', 'P'], hut: ['Refuge', '#d4702a', 'R'], water: ['Source', '#1aa6c4', 'S'], tent: ['Bivouac', '#3aa24a', 'B'], other: ['Repère', '#f0603a', '★'] };
// pictos des repères (carré de 64) : [tracé SVG, 1 = blanc, 0 = découpe de la couleur du repère]
const mkO = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const BV_MKPIC = {
  car: [['M8 42v-8c0-3 2-5 5-6l5-1 6-8c1-2 3-3 5-3h11c2 0 4 1 5 3l5 8 2 0c3 1 4 3 4 6v9z', 1], ['M23 27l4.5-6.5h5.5v6.5zM36 20.5h4.5l4 6.5H36z', 0], [mkO(19, 43, 7) + mkO(45, 43, 7), 0], [mkO(19, 43, 5) + mkO(45, 43, 5), 1]],
  hut: [['M32 8L4 32l4 4 24-20 24 20 4-4z', 1], ['M13 32l19-15 19 15v22H13z', 1], ['M27 40h10v14H27z', 0]],
  water: [['M32 5S13 28 13 40a19 19 0 0 0 38 0C51 28 32 5 32 5z', 1], ['M23 41c0-5 3-10 6-14', 0, 4]],
  tent: [['M32 8L4 54h56z', 1], ['M32 28L21 54h22z', 0]],
  other: [['M17.5 6a2.5 2.5 0 0 1 2.5 2.5v47a2.5 2.5 0 0 1-5 0v-47A2.5 2.5 0 0 1 17.5 6zM20 8h30l-7 10 7 10H20z', 1]]
};
const mkPaths = {};
// pastille d'un repère : rond plein de sa couleur, picto blanc, liseré blanc (pointillés s'il est caché), ombre sombre, lisible sur une vraie photo
function drawMkPin(ctx, kind, x, y, r, hidden) {
  const k = BV_MK[kind] ? kind : 'other', col = BV_MK[k][1];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = r * 0.35; ctx.shadowOffsetY = r * 0.1;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x, y, r + r * 0.08, 0, 7); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.14; if (hidden) ctx.setLineDash([r * 0.32, r * 0.24]);
  ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth / 2, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  const s = r * 1.25 / 64; ctx.translate(x - 32 * s, y - 32 * s); ctx.scale(s, s);
  for (const [d, w, lw] of BV_MKPIC[k]) {
    const p = mkPaths[d] || (mkPaths[d] = new Path2D(d));
    if (lw) { ctx.strokeStyle = w ? '#fff' : col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke(p); }
    else { ctx.fillStyle = w ? '#fff' : col; ctx.fill(p); }
  }
  ctx.restore();
}
// la même pastille en image, pour les boutons et les listes
function mkPinURL(kind) {
  const k = BV_MK[kind] ? kind : 'other', col = BV_MK[k][1];
  const pic = BV_MKPIC[k].map(([d, w, lw]) => lw ? `<path d="${d}" stroke="${w ? '#fff' : col}" stroke-width="${lw}" stroke-linecap="round" fill="none"/>` : `<path d="${d}" fill="${w ? '#fff' : col}"/>`).join('');
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${col}" stroke="#fff" stroke-width="3.5"/><g transform="translate(32 32) scale(.62) translate(-32 -32)">${pic}</g></svg>`);
}
S.marks = (() => { try { const a = JSON.parse(lsGet('bv.marks') || '[]'); return Array.isArray(a) ? a.filter(m => m && isFinite(m.lat) && isFinite(m.lon)) : []; } catch (e) { return []; } })();
S.markVis = [];
function saveMarks() { lsSet('bv.marks', JSON.stringify(S.marks)); if (S.prof) computeMarks(); }
function computeMarks() {
  if (S.lat == null || S.h0 == null) { S.markVis = []; return; }
  S.markVis = S.marks.map(m => {
    const b = bearing(m.lat, m.lon), g = DEM.get(m.lat, m.lon), e = isFinite(g) ? g : isFinite(m.ele) ? m.ele : S.h0 - 1.7, d = Math.max(b.d, 1);
    const ang = Math.atan2(e + 1.5 - S.h0 - d * d / (2 * RE) * 0.87, d) / D2R;
    const hidden = b.d > 300 && !los(b.az, b.d, ang, 0.3);
    const bl = hidden ? blocker(b.az, b.d, ang) : null;
    return { key: m.id, mark: m, kind: m.kind, name: m.name, ele: e, az: b.az, d: b.d, ang, hidden, behind: bl ? behindName(bl, null) : null };
  });
}
// un point par sa clé : sommet téléchargé ou repère
function bvPoint(k) {
  const q = S.peaks.get(k); if (q) return q;
  const pk = /^(hut|col|lake):(.*)$/.exec(k || ''); if (pk) { const r = { hut: S.huts, col: S.cols, lake: S.lakes }[pk[1]].get(isNaN(pk[2]) || pk[1] === 'lake' ? pk[2] : +pk[2]); if (r) { const g = DEM.get(r.lat, r.lon); return { id: k, name: r.name, lat: r.lat, lon: r.lon, ele: (isFinite(r.ele) ? r.ele : isFinite(g) ? g : 0) + 2 }; } }
  const m = S.marks.find(x => x.id === k); if (!m) return null;
  const g = DEM.get(m.lat, m.lon);
  return { id: m.id, name: m.name, lat: m.lat, lon: m.lon, ele: (isFinite(g) ? g : m.ele || 0) + 1.5 };
}
const mkDiff = m => { const r = Math.round(m.ele - (S.h0 - 1.7)); return Math.abs(r) < 5 ? 'même altitude' : (r > 0 ? '↑ ' : '↓ ') + fmtM(Math.abs(r)) + ' m'; };
function drawMarks(ctx, W, H, u, pr, o, boxes = []) {
  ctx.save(); ctx.textAlign = 'center';
  for (const m of S.markVis) {
    const pt = pr.P(m.az, m.ang); if (!pt || pt[0] < -30 * u || pt[0] > W + 30 * u || pt[1] < 60 * u || pt[1] > H + 30 * u) continue;
    const [, col] = BV_MK[m.kind] || BV_MK.other, [x, y] = pt, r = 16 * u, cy = y - 30 * u;
    // tige : liseré sombre puis couleur du repère (pointillés s'il est caché)
    ctx.lineCap = 'butt'; ctx.setLineDash(m.hidden ? [3 * u, 3 * u] : []);
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 4.5 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, cy + r); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, cy + r); ctx.stroke(); ctx.setLineDash([]);
    drawMkPin(ctx, m.kind, x, cy, r, m.hidden);
    ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.75)';
    const l1 = m.name, l2 = `${km(m.d)} · ${mkDiff(m)}${m.hidden ? ' · derrière ' + (m.behind || 'le relief') : ''}`;
    ctx.font = `700 ${12 * u}px system-ui,sans-serif`; let w = ctx.measureText(l1).width; ctx.font = `${10.5 * u}px system-ui,sans-serif`; w = Math.max(w, ctx.measureText(l2).width) + 8 * u;
    // l'étiquette cherche sa place avant que le rond soit réservé : sinon elle se heurtait à son propre rond et le nom n'était jamais écrit
    const ly = cy - r - 5 * u, dy = bvSpot(boxes, x, w, ly - 26 * u, ly + 2 * u, [0, -38 * u, -76 * u, y + 30 * u - ly], u, H); // en dernier recours : sous le pied de la tige
    boxes.push([x - r - 2 * u, cy - r - 2 * u, x + r + 2 * u, y]); // le rond et sa tige
    if (o.hits) o.hits.push({ box: [x - 40 * u, Math.min(cy - r - 2 * u, ly + (dy || 0) - 26 * u), x + 40 * u, Math.max(y + 4 * u, ly + (dy || 0) + 4 * u)], p: m });
    if (dy == null) continue; // pas de place libre : le rond reste, sans étiquette
    if (dy < 0) { ctx.strokeStyle = col; ctx.lineWidth = u; ctx.beginPath(); ctx.moveTo(x, cy - r); ctx.lineTo(x, ly + dy + 5 * u); ctx.stroke(); ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.75)'; }
    ctx.font = `700 ${12 * u}px system-ui,sans-serif`; ctx.strokeText(l1, x, ly + dy - 14 * u); ctx.fillStyle = '#fff'; ctx.fillText(l1, x, ly + dy - 14 * u);
    ctx.font = `${10.5 * u}px system-ui,sans-serif`; ctx.strokeText(l2, x, ly + dy); ctx.fillStyle = m.hidden ? '#ffe3a3' : '#dbe6f2'; ctx.fillText(l2, x, ly + dy);
  }
  ctx.restore();
}
function computePlaces() {
  const out = []; let near = null;
  for (const p of S.places.values()) {
    const b = bearing(p.lat, p.lon);
    if (b.d < 25000 && (!near || b.d < near.d)) near = { name: p.name, d: b.d };
    if (b.d < 600 || b.d > 45000) continue;
    const g = DEM.get(p.lat, p.lon), e = (isFinite(g) ? g : S.h0 - 50) + 8;
    const ang = Math.atan2(e - S.h0 - b.d * b.d / (2 * RE) * 0.87, b.d) / D2R;
    if (!los(b.az, b.d, ang, 0.3)) continue;
    out.push({ name: p.name, az: b.az, d: b.d, ang, score: (p.type === 'city' ? 3 : p.type === 'town' ? 2 : 1) * 12000 - b.d });
  }
  out.sort((a, b) => b.score - a.score);
  S.visPlaces = out.slice(0, 40);
  S.nearPlace = near;
}
function computeGpx() {
  // Le tracé est posé sur le même relief que celui qui donne l'altitude des yeux (S.h0 = sol + 1,7 m) :
  // un point du tracé à tes pieds se retrouve donc 1,7 m sous tes yeux, et non à leur hauteur.
  // Les altitudes du fichier (GPS, autre relief) ne servent qu'à défaut de relief, recalées sur ta position.
  let bias = 0, nd = 300;
  for (const p of S.gpxPts) {
    if (!isFinite(p.ele)) continue;
    const b = bearing(p.lat, p.lon);
    if (b.d < nd) { nd = b.d; bias = S.h0 - 1.7 - p.ele; }
  }
  // Tracé tout proche (départ, ou tu marches dessus) : le GPS se trompe de quelques dizaines de mètres, surtout
  // en intérieur. On fait passer le tracé exactement sous tes pieds, en déplaçant ses points proches
  // (décalage complet près de toi, nul au-delà de 400 m) ; le reste du tracé ne bouge pas.
  const cos0 = Math.cos(S.lat * D2R), loc = p => [(p.lon - S.lon) * D2R * RE * cos0, (p.lat - S.lat) * D2R * RE];
  let best = null;
  for (let i = 0; i < S.gpxPts.length; i++) {
    const a = loc(S.gpxPts[i]), b = i + 1 < S.gpxPts.length ? loc(S.gpxPts[i + 1]) : a;
    const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy;
    const t = L ? Math.min(1, Math.max(0, -(a[0] * vx + a[1] * vy) / L)) : 0;
    const qx = a[0] + vx * t, qy = a[1] + vy * t, dq = Math.hypot(qx, qy);
    if (!best || dq < best.dq) best = { k: i, t, qx, qy, dq };
  }
  const tol = Math.min(100, Math.max(40, 2 * (S.gpsAcc || 0)));
  const glue = best && best.dq <= tol ? best : null;
  S.gpxFeet = glue ? { k: glue.k, t: glue.t } : null;
  const pts = !glue ? S.gpxPts : S.gpxPts.map(p => {
    const [x, y] = loc(p), w = Math.max(0, 1 - Math.hypot(x, y) / 400);
    if (!w) return p;
    return { lat: p.lat - glue.qy * w / RE / D2R, lon: p.lon - glue.qx * w / (RE * cos0) / D2R, ele: p.ele };
  });
  S.gpxProj = pts.map(p => {
    const b = bearing(p.lat, p.lon), g = DEM.get(p.lat, p.lon);
    const e = isFinite(g) ? g : isFinite(p.ele) ? p.ele + bias : S.h0 - 1.7;
    const d = Math.max(b.d, 0.05); // un point sous tes pieds : direction presque verticale
    const ang = Math.atan2(e - S.h0 - d * d / (2 * RE) * 0.87, d) / D2R;
    // caché si un relief s'interpose entre toi et le point (et non s'il est sous la ligne de crête)
    const hid = b.d > 300 && b.d <= 25000 && !los(b.az, b.d, ang, 0.4);
    return { az: b.az, d: b.d, ang, hid, r: Math.hypot(d, e - S.h0), e };
  });
  // profil du tracé : distance cumulée et altitude (même relief que ci-dessus)
  const n = S.gpxPts.length, pd = new Float64Array(n), pe = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pe[i] = S.gpxProj[i].e;
    if (i) pd[i] = pd[i - 1] + approxDist(S.gpxPts[i], S.gpxPts[i - 1]);
  }
  // temps de marche cumulé (s) selon la méthode des guides : 4 km/h à plat, 300 m/h en montée, 500 m/h en descente
  const pt = new Float64Array(n);
  for (let i = 1; i < n; i++) { const dv = pe[i] - pe[i - 1]; pt[i] = pt[i - 1] + walkSec(pd[i] - pd[i - 1], Math.max(dv, 0), Math.max(-dv, 0)); }
  S.gpxProf = { d: pd, e: pe, t: pt };
  gpKey = '';
  belvMaybe();
}

/* ---------- orientation / projection ---------- */
function basisFromOri(o) {
  const a = o.a * D2R, b = o.b * D2R, g = o.g * D2R;
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  return {
    r: [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG],
    u: [-cB * sA, cA * cB, sB],
    f: [-(cG * sA * sB + cA * sG), -(sA * sG - cA * cG * sB), -(cB * cG)]
  };
}
function basisDemo() {
  const h = S.demoHeading * D2R, p = (S.demoPitch + (innerWidth > innerHeight && !SC.def ? 5 : 0)) * D2R; // en paysage, la démo lève un peu le téléphone pour garder les noms
  return {
    r: [Math.cos(h), -Math.sin(h), 0],
    u: [-Math.sin(h) * Math.sin(p), -Math.cos(h) * Math.sin(p), Math.cos(p)],
    f: [Math.sin(h) * Math.cos(p), Math.cos(h) * Math.cos(p), Math.sin(p)]
  };
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
// rotation de l'écran (0 en portrait, 90 ou 270 en paysage) : les capteurs restent liés au téléphone, l'image tourne avec l'écran
function screenAngle() {
  const a = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : typeof window.orientation === 'number' ? window.orientation : 0;
  return ((a % 360) + 360) % 360;
}
function screenBasis(raw, ang) { // droite et haut de l'écran à partir des axes du téléphone ; « devant » (la caméra) ne change pas
  if (!ang) return raw;
  const t = ang * D2R, c = Math.cos(t), s = Math.sin(t);
  return { r: raw.r.map((v, i) => v * c - raw.u[i] * s), u: raw.r.map((v, i) => v * s + raw.u[i] * c), f: raw.f };
}
function updateBasis() {
  let raw = null;
  if (S.demo) raw = basisDemo();
  else if (S.ori) raw = screenBasis(basisFromOri(S.ori), screenAngle());
  if (!raw) return;
  if (!S.demo && S.compass != null) {
    const hRel = Math.atan2(raw.f[0], raw.f[1]) / D2R;
    if (Math.abs(raw.f[2]) < 0.85) {
      const diff = ((S.compass + screenAngle() - hRel) % 360 + 540) % 360 - 180; // boussole iPhone : cap du haut du téléphone, sans tenir compte de la rotation de l'écran
      if (!S.iosYawInit) { S.iosYaw = diff; S.iosYawInit = true; }
      else S.iosYaw += (((diff - S.iosYaw) + 540) % 360 - 180) * 0.08;
    }
  }
  const k = S.demo ? 1 : 0.4, b = S.basis;
  for (const key of ['r', 'u', 'f']) b[key] = norm(b[key].map((v, i) => v + (raw[key][i] - v) * k));
}
function frameSrc() {
  if (S.demo) return { el: $('#bg'), w: $('#bg').width, h: $('#bg').height };
  const v = $('#cam');
  return v.readyState >= 2 && v.videoWidth ? { el: v, w: v.videoWidth, h: v.videoHeight } : null;
}
function projector(W, H, over) {
  const src = (over && over.dims) || frameSrc() || { w: W, h: H };
  const sw = Math.min(src.w, src.h), sh = Math.max(src.w, src.h); // le champ de vision est compté sur le grand côté de l'image
  const z = over ? 1 : S.zoom; // jumelles : la vue en direct est agrandie autour du centre, la focale l'est d'autant
  const scale = W > H ? Math.max(W / sh, H / sw) : Math.max(W / sw, H / sh), f = over && over.f ? over.f : z * (sh * scale / 2) / Math.tan(((over && over.fov) || S.fov) * D2R / 2);
  const B0 = (over && over.basis) || S.basis, fr = over ? !!over.front : S.front;
  const B = fr ? { r: B0.r, u: B0.u, f: B0.f.map(v => -v) } : B0; // caméra avant : elle regarde à l'opposé de l'arrière, image en miroir
  const c = over ? over.c : S.manYaw + S.autoYaw + S.iosYaw, p = over ? over.p : S.manPitch + S.autoPitch;
  return {
    f,
    D(az, el) { // direction dans le repère de la caméra : [droite, haut, devant]
      const a = (az - c) * D2R, e = (el + p) * D2R, ce = Math.cos(e);
      const x = Math.sin(a) * ce, y = Math.cos(a) * ce, z = Math.sin(e);
      return [x * B.r[0] + y * B.r[1] + z * B.r[2], x * B.u[0] + y * B.u[1] + z * B.u[2], x * B.f[0] + y * B.f[1] + z * B.f[2]];
    },
    P(az, el) {
      const d = this.D(az, el);
      if (d[2] <= 0.05) return null;
      return [W / 2 + f * d[0] / d[2], H / 2 - f * d[1] / d[2]];
    }
  };
}

/* ---------- dessin ---------- */
function drawCover(ctx, el, sw, sh, W, H, z = 1) {
  const s = Math.max(W / sw, H / sh) * z, w = sw * s, h = sh * s;
  ctx.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
}
function drawOverlay(ctx, W, H, o) {
  const u = o.u || Math.min(W, H) / 390, pr = projector(W, H, o.over), P = (a, e) => pr.P(a, e);
  const col = o.mono ? '#ffffff' : '#ffffff', sub = o.mono ? '#e6e6e6' : '#dbe6f2';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (S.showSun && S.showSky && S.lat != null && o.sun !== false) drawNightSky(ctx, W, H, u, pr, (o.over && o.over.at) || S.sunAt || new Date());
  const fp = o.over && o.over.prof; // photo importée : crête fine sur la largeur de la photo
  if (S.prof && o.prof !== false) {
    const path = new Path2D(); let pen = false;
    for (let i = 0, n = fp ? fp.el.length : N + 1; i < n; i++) {
      const pt = fp ? P(fp.a0 + i * fp.step, fp.el[i]) : P(i * 360 / N, S.prof[i % N]);
      if (!pt || Math.abs(pt[0]) > W * 3) { pen = false; continue; }
      if (pen) path.lineTo(pt[0], pt[1]); else { path.moveTo(pt[0], pt[1]); pen = true; }
    }
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = (o.lw || 1.6) * u + 2 * u; ctx.stroke(path);
    ctx.strokeStyle = col; ctx.lineWidth = (o.lw || 1.6) * u; ctx.stroke(path);
  }
  if (o.gpx && S.gpxProj) {
    // Chaque point est placé en 3D devant la caméra (direction × distance), puis chaque segment est coupé
    // au plan de la caméra : un point à côté de toi ou derrière toi (le départ, à tes pieds) relie quand même
    // le tracé au bord de l'écran, au lieu de faire disparaître le segment.
    ctx.lineWidth = 3 * u;
    const NEAR = 1, cut = (a, b) => { const t = (NEAR - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]; };
    const scr = v => [W / 2 + pr.f * v[0] / v[2], H / 2 - pr.f * v[1] / v[2]];
    // le point « à tes pieds » (sol, 1,7 m sous les yeux) s'intercale dans le segment du tracé le plus proche
    const fe = S.gpxFeet, feetV = fe ? pr.D(0, -90).map(x => x * 1.7) : null;
    let prev = null;
    const seg = (v, hid) => {
      if (prev && (prev.v[2] > NEAR || v[2] > NEAR)) {
        const a = prev.v[2] > NEAR ? prev.v : cut(prev.v, v), b = v[2] > NEAR ? v : cut(v, prev.v);
        const pa = scr(a), pb = scr(b), dash = hid && prev.hid;
        ctx.setLineDash(dash ? [5 * u, 5 * u] : []);
        ctx.strokeStyle = o.mono ? '#fff' : '#ffc857'; ctx.globalAlpha = dash ? 0.55 : 1;
        ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      }
      prev = { v, hid };
    };
    S.gpxProj.forEach((g, i) => {
      if (fe && i === fe.k + 1 && prev) seg(feetV, false);
      if (g.d > 25000) { prev = null; return; }
      const dv = pr.D(g.az, g.ang);
      seg([dv[0] * g.r, dv[1] * g.r, dv[2] * g.r], g.hid);
      if (fe && i === fe.k && i === S.gpxProj.length - 1) seg(feetV, false);
    });
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  const boxes = [];
  if (o.names !== false && S.vis.length) {
    let placed = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const p of S.vis) {
      if (placed >= 14) break;
      const pt = P(p.az, p.ang);
      if (!pt || pt[0] < 10 * u || pt[0] > W - 10 * u || pt[1] < 60 * u || pt[1] > H) continue;
      ctx.font = `600 ${12 * u}px system-ui,sans-serif`;
      const label = p.name, alt = `${Math.round(p.ele).toLocaleString('fr-FR')} m · ${(p.d / 1000).toFixed(p.d < 10000 ? 1 : 0)} km`;
      const w = Math.max(ctx.measureText(label).width, ctx.measureText(alt).width) + 8 * u;
      const x = Math.min(Math.max(pt[0], w / 2 + 4 * u), W - w / 2 - 4 * u);
      let spot = null;
      for (let lv = 0; lv < 5 && !spot; lv++) {
        const yb = pt[1] - 22 * u - lv * 38 * u;
        if (yb - 28 * u < 56 * u) break;
        const box = [x - w / 2, yb - 28 * u, x + w / 2, yb + 4 * u];
        if (!bvHit(boxes, box, u)) spot = { yb, box };
      }
      if (!spot) continue;
      boxes.push(spot.box); placed++;
      if (o.hits) o.hits.push({ box: spot.box, p });
      if (o.hits && S.sel === p.key) selBox(ctx, spot.box, u);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = u;
      ctx.beginPath(); ctx.moveTo(pt[0], pt[1] - 4 * u); ctx.lineTo(pt[0], spot.yb + 5 * u); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(pt[0], pt[1], 2.6 * u, 0, 7); ctx.fill();
      ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.6)';
      ctx.font = `600 ${12 * u}px system-ui,sans-serif`; ctx.strokeText(label, x, spot.yb - 12 * u); ctx.fillStyle = col; ctx.fillText(label, x, spot.yb - 12 * u);
      ctx.font = `${10.5 * u}px system-ui,sans-serif`; ctx.strokeText(alt, x, spot.yb); ctx.fillStyle = sub; ctx.fillText(alt, x, spot.yb);
    }
  }
  if (o.names !== false && S.showHidden && S.hid.length) {
    let placed = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const p of S.hid) {
      if (placed >= 4) break;
      const pt = P(p.az, p.ang);
      if (!pt || pt[0] < 10 * u || pt[0] > W - 10 * u || pt[1] < 60 * u || pt[1] > H) continue;
      ctx.font = `600 ${11.5 * u}px system-ui,sans-serif`;
      const l2 = `derrière ${p.behind || 'le relief'} · ${Math.round(p.ele).toLocaleString('fr-FR')} m`;
      const w = Math.max(ctx.measureText(p.name).width, ctx.measureText(l2).width) + 8 * u;
      const x = Math.min(Math.max(pt[0], w / 2 + 4 * u), W - w / 2 - 4 * u);
      let spot = null;
      for (let lv = 0; lv < 4 && !spot; lv++) {
        const yb = pt[1] - 22 * u - lv * 38 * u;
        if (yb - 28 * u < 56 * u) break;
        const box = [x - w / 2, yb - 28 * u, x + w / 2, yb + 4 * u];
        if (!bvHit(boxes, box, u)) spot = { yb, box };
      }
      if (!spot) continue;
      boxes.push(spot.box); placed++;
      if (o.hits) o.hits.push({ box: spot.box, p });
      if (o.hits && S.sel === p.key) selBox(ctx, spot.box, u);
      ctx.setLineDash([3 * u, 3 * u]); ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = u;
      ctx.beginPath(); ctx.moveTo(pt[0], pt[1] - 5 * u); ctx.lineTo(pt[0], spot.yb + 5 * u); ctx.stroke();
      ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.4 * u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.85; ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.6)';
      ctx.font = `600 ${11.5 * u}px system-ui,sans-serif`; ctx.strokeText(p.name, x, spot.yb - 12 * u); ctx.fillStyle = col; ctx.fillText(p.name, x, spot.yb - 12 * u);
      ctx.font = `italic ${10 * u}px system-ui,sans-serif`; ctx.strokeText(l2, x, spot.yb); ctx.fillStyle = sub; ctx.fillText(l2, x, spot.yb);
      ctx.globalAlpha = 1;
    }
  }
  // tes repères passent avant les villages, cols, lacs et refuges : leur nom trouve plus souvent une place
  if (S.markVis.length && S.lat != null) drawMarks(ctx, W, H, u, pr, o, boxes);
  if (o.names !== false && S.visPlaces.length) {
    let placed = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const p of S.visPlaces) {
      if (placed >= 6) break;
      const pt = P(p.az, p.ang);
      if (!pt || pt[0] < 14 * u || pt[0] > W - 14 * u || pt[1] < 80 * u || pt[1] > H * 0.8) continue;
      ctx.font = `600 ${11.5 * u}px system-ui,sans-serif`;
      const dist = `${(p.d / 1000).toFixed(p.d < 10000 ? 1 : 0)} km`;
      const w = Math.max(ctx.measureText(p.name).width, ctx.measureText(dist).width) + 8 * u;
      const x = Math.min(Math.max(pt[0], w / 2 + 4 * u), W - w / 2 - 4 * u), yb = pt[1] + 16 * u;
      const box = [x - w / 2, pt[1] + 4 * u, x + w / 2, yb + 15 * u];
      if (bvHit(boxes, box, u)) continue;
      boxes.push(box); placed++;
      ctx.fillStyle = o.mono ? '#fff' : '#ffd9a0'; ctx.strokeStyle = 'rgba(8,20,36,.7)'; ctx.lineWidth = 1.2 * u;
      ctx.fillRect(pt[0] - 3 * u, pt[1] - 3 * u, 6 * u, 6 * u); ctx.strokeRect(pt[0] - 3 * u, pt[1] - 3 * u, 6 * u, 6 * u);
      ctx.lineWidth = 3 * u;
      ctx.strokeText(p.name, x, yb); ctx.fillText(p.name, x, yb);
      ctx.font = `${10 * u}px system-ui,sans-serif`; ctx.strokeText(dist, x, yb + 12 * u); ctx.fillStyle = sub; ctx.fillText(dist, x, yb + 12 * u);
    }
  }
  if (o.names !== false && S.showPoi && S.visPoi.length) drawPoi(ctx, W, H, u, P, boxes, o);
  if (S.showSun && S.lat != null && o.sun !== false) drawSunMoon(ctx, W, H, u, pr, boxes);
  if (o.hits) drawTrack(ctx, W, H, u, pr, o, boxes);
  if (o.hits) S.labelBoxes = boxes; // pour les tests : aucune étiquette ne doit en chevaucher une autre
}
function selBox(ctx, b, u) {
  const r = 9 * u, x = b[0] - 5 * u, y = b[1] - 2 * u, w = b[2] - b[0] + 10 * u, h = b[3] - b[1] + 6 * u;
  ctx.save(); ctx.setLineDash([]); ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(255,200,87,.14)'; ctx.fill(); ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 1.5 * u; ctx.stroke(); ctx.restore();
}
function drawDemoScene() {
  const cv = $('#bg'), W = cv.width, H = cv.height, cx = cv.getContext('2d');
  if (SC.def) { drawPhotoScene(cv, cx, W, H); return; }
  // caméra avant : la démo montre ce qu'il y a derrière toi (front transmis au projecteur, comme pour les étiquettes)
  drawReliefFill(cx, W, H, projector(W, H, { c: S.demoTrueYaw, p: S.demoTruePitch, front: S.front }), ['#10233d', '#2f5a88', '#d7a27c'], ['#6f7e96', '#3d4a60', '#1d2736']);
}
// ciel en dégradé et silhouette du relief (profil de crête calculé) : démo imaginaire, et hors de la photo dans les démos sur photo
function drawReliefFill(cx, W, H, pr, skyC, landC) {
  const sky = cx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, skyC[0]); sky.addColorStop(0.55, skyC[1]); sky.addColorStop(1, skyC[2]);
  cx.fillStyle = sky; cx.fillRect(0, 0, W, H);
  const pts = [];
  const i0 = Math.round(((Math.atan2(S.basis.f[0], S.basis.f[1]) / D2R + (S.front ? 0 : 180) + 360) % 360) / 360 * N);
  for (let k = 0; k <= N; k++) { const i = (i0 + k) % N, pt = pr.P(i * 360 / N, S.prof ? S.prof[i] : -5); if (pt && Math.abs(pt[0]) < W * 2) pts.push(pt); else if (pts.length) pts.push(null); }
  const g = cx.createLinearGradient(0, H * 0.25, 0, H);
  g.addColorStop(0, landC[0]); g.addColorStop(0.35, landC[1]); g.addColorStop(1, landC[2]);
  cx.fillStyle = g;
  let run = [];
  const flush = () => { if (run.length > 1) { cx.beginPath(); cx.moveTo(run[0][0], H); for (const p of run) cx.lineTo(p[0], p[1]); cx.lineTo(run[run.length - 1][0], H); cx.closePath(); cx.fill(); } run = []; };
  for (const p of pts) { if (p) run.push(p); else flush(); } flush();
  const fg = cx.createLinearGradient(0, H * 0.78, 0, H); fg.addColorStop(0, 'rgba(15,22,32,0)'); fg.addColorStop(1, 'rgba(15,22,32,.9)');
  cx.fillStyle = fg; cx.fillRect(0, H * 0.78, W, H * 0.22);
}

/* ---------- recalage automatique par l'image ---------- */
const AA = { cv: document.createElement('canvas'), cx: null };
function autoAlign() {
  const src = frameSrc(); if (!src || !S.prof) return;
  const W = innerWidth, H = innerHeight, w = 96, h = Math.round(w * H / W);
  AA.cv.width = w; AA.cv.height = h;
  const cx = AA.cx || (AA.cx = AA.cv.getContext('2d', { willReadFrequently: true }));
  drawCover(cx, src.el, src.w, src.h, w, h, S.zoom / S.hwZoom); // avec les jumelles, on compare la même partie agrandie de l'image
  const d = cx.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
  const yDet = new Float32Array(w).fill(NaN);
  for (let x = 0; x < w; x++) {
    for (let y = 2; y < h * 0.9; y++) {
      const up = (L[(y - 2) * w + x] + L[(y - 1) * w + x]) / 2, dn = (L[(y + 1) * w + x] + L[(y + 2) * w + x]) / 2;
      if (Math.abs(up - dn) > 22) { yDet[x] = y; break; }
    }
  }
  const pr = projector(w, h), yPred = new Float32Array(w).fill(NaN);
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const pt = pr.P(i * 360 / N, S.prof[i % N]);
    if (pt && prev && Math.abs(pt[0] - prev[0]) < w) {
      const x0 = Math.round(Math.min(pt[0], prev[0])), x1 = Math.round(Math.max(pt[0], prev[0]));
      for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
        const t = x1 === x0 ? 0 : (x - prev[0]) / (pt[0] - prev[0]), y = prev[1] + (pt[1] - prev[1]) * Math.min(Math.max(t, 0), 1);
        if (!(yPred[x] <= y)) yPred[x] = y;
      }
    }
    prev = pt;
  }
  const R = Math.round(Math.min(w * 0.18, 5 * pr.f * D2R)), Ry = Math.round(Math.min(h * 0.12, 4 * pr.f * D2R));
  const cost = (dx, dy) => {
    let s = 0, n = 0;
    for (let x = 0; x < w; x++) {
      const xp = x - dx; if (xp < 0 || xp >= w) continue;
      if (isNaN(yDet[x]) || isNaN(yPred[xp])) continue;
      s += Math.min(Math.abs(yDet[x] - (yPred[xp] + dy)), 12); n++;
    }
    return n >= w * 0.3 ? s / n : Infinity;
  };
  // Décalages essayés du plus petit au plus grand : à coût égal (ligne d'horizon plate ou floue), on garde le plus petit.
  // Avant, l'égalité choisissait toujours le décalage le plus à gauche et les points glissaient vers la gauche sans fin.
  const order = r => { const o = [0]; for (let k = 1; k <= r; k++) o.push(-k, k); return o; };
  const OX = order(R), OY = order(Ry);
  let best = Infinity, bx = 0, by = 0, best0 = Infinity, by0 = 0;
  for (const dx of OX) for (const dy of OY) {
    const c = cost(dx, dy);
    if (c < best - 1e-6) { best = c; bx = dx; by = dy; }
    if (dx === 0 && c < best0 - 1e-6) { best0 = c; by0 = dy; }
  }
  if (bx !== 0 && !(best < best0 - 0.25)) { bx = 0; by = by0; best = best0; } // pas de gain net à tourner : on ne tourne pas
  S.autoOk = best < 4.5; S.autoAt = performance.now();
  if (S.autoOk) {
    const ppd = pr.f * D2R;
    S.autoYaw = Math.max(-10, Math.min(10, S.autoYaw - 0.4 * bx / ppd));
    S.autoPitch = Math.max(-8, Math.min(8, S.autoPitch - 0.4 * by / ppd));
  }
}

/* ---------- boucle principale ---------- */
const ov = $('#ov'), octx = ov.getContext('2d');
let dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  ov.width = innerWidth * dpr; ov.height = innerHeight * dpr;
  SC.drawn = null;
  const bg = $('#bg'); bg.width = Math.round(innerWidth * dpr); bg.height = Math.round(innerHeight * dpr); // photo de la démo nette sur les écrans fins
}
addEventListener('resize', resize); resize();
let lastDraw = 0;
function frame() {
  requestAnimationFrame(frame);
  if (!S.started || PH.on) return;
  const nowT = performance.now();
  if (S.eco && nowT - lastDraw < 110) return; // mode sobre : environ 9 images par seconde
  lastDraw = nowT;
  if (S.demo && SC.def) sceneClamp($('#bg').width, $('#bg').height);
  updateBasis();
  if (S.demo) drawDemoScene();
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.clearRect(0, 0, innerWidth, innerHeight);
  S.hits = [];
  drawOverlay(octx, innerWidth, innerHeight, { gpx: S.showGpx, hits: S.hits });
  // vue boussole ouverte : le plan tourne sous le cône quand le téléphone tourne (environ 15 images par seconde)
  if (!$('#guidePanel').hidden && nowT - guideDrawAt > 66) { guideDrawAt = nowT; drawGuidePlan(guideShown); }
  // vue de haut ouverte : ta position et ta direction suivies (environ 8 images par seconde), la carte suit si « me suivre » est choisi
  if (!$('#topView').hidden && nowT - TV.drawAt > 120) { TV.drawAt = nowT; if (S.gpxPts || TV.seen) drawTop(); else closeTop(); }
}
setInterval(() => {
  if (!S.started || PH.on) return;
  const now = performance.now();
  if (S.demo && SC.def) { S.autoYaw = S.autoPitch = 0; S.autoOk = true; S.autoAt = now; } // photo de la démo déjà calée au relief : rien à recaler
  else if (S.locked && S.prof && !S.frozen && !S.front && now - S.autoAt > (S.eco ? 1800 : 650)) autoAlign();
  const fresh = !S.front && now - S.autoAt < 2500 && S.autoOk;
  S.rel = reliability(fresh);
  $('#dotAuto').className = 'dot ' + S.rel.level;
  $('#txtAuto').textContent = !S.locked ? 'Recalage manuel' : fresh ? 'Recalage auto actif' : (S.front ? 'Gyroscope seul (caméra avant)' : 'Gyroscope seul (ciel peu net)');
  $('#dataBtn').classList.toggle('ok', S.dataOk);
  drawGpxProf();
  if (!S.locked) { const d = S.manYaw + S.autoYaw, f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '°'; $('#offVal').textContent = `Décalage du cap ${f(d)}`; }
  const h = Math.round(planHeading()) % 360; // même cap que le plan de la boussole : téléphone tenu à plat, c'est le haut de l'écran qui compte, pas l'axe de la caméra
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  $('#chipPos').textContent = S.lat == null ? 'Recherche GPS…' : `Cap ${h}° ${dirs[Math.round(h / 45) % 8]}`;
}, 250);

/* ---------- capteurs ---------- */
function onOrient(e) {
  if (e.alpha == null) return;
  if (e.type === 'deviceorientationabsolute') S.haveAbs = true;
  else if (S.haveAbs) return;
  S.ori = { a: e.alpha, b: e.beta, g: e.gamma };
  S.compass = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : null;
  S.compassAcc = typeof e.webkitCompassAccuracy === 'number' && e.webkitCompassAccuracy >= 0 ? e.webkitCompassAccuracy : null;
}
async function startSensors() {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    const r = await DeviceOrientationEvent.requestPermission();
    if (r !== 'granted') throw new Error('Accès à la boussole refusé');
  }
  addEventListener('deviceorientationabsolute', onOrient, true);
  addEventListener('deviceorientation', onOrient, true);
}
async function startCamera() {
  const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: S.front ? 'user' : 'environment' }, width: { ideal: S.eco ? 1280 : 1920 }, height: { ideal: S.eco ? 720 : 1080 } } });
  const v = $('#cam');
  if (v.srcObject) v.srcObject.getTracks().forEach(t => t.stop());
  v.srcObject = st; await v.play().catch(() => {});
  zoomCaps(); hwZoomTo(S.zoom); zoomCss();
}
let bvGpsWatch = null, bvWake = null;
function startGps() {
  if (bvGpsWatch != null) navigator.geolocation.clearWatch(bvGpsWatch);
  bvGpsWatch = navigator.geolocation.watchPosition(pos => {
    const { latitude, longitude, altitude, accuracy } = pos.coords;
    if (PH.on && PH.saved) { Object.assign(PH.saved, { lat: latitude, lon: longitude, gpsAlt: altitude, provisional: false }); S.gpsAcc = accuracy; return; }
    S.gpsAlt = altitude; S.gpsAcc = accuracy;
    const first = S.lat == null, prov = S.provisional;
    S.lat = latitude; S.lon = longitude; S.provisional = false;
    showGpsBar();
    if (first || prov || (S.moved && approxDist(S.moved, S) > 150)) onPosition(first);
  }, err => { $('#msg').textContent = 'GPS : ' + err.message; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
function approxDist(a, b) { return Math.hypot((a.lat - b.lat) * 111200, (a.lon - b.lon) * 111200 * Math.cos(b.lat * D2R)); }
async function onPosition(first) {
  setChip('Chargement du relief…');
  const r = tileRange(S.lat, S.lon, 60);
  const online = navigator.onLine;
  await ensureTiles(r, online, (d, t) => setChip(`Relief ${d}/${t}`));
  $('#loadNote').hidden = true; computeSkyline(); // relief, tracé et sommets déjà en cache s'affichent tout de suite, sans attendre le réseau
  if (!S.provisional) lsSet('bv.lastPos', JSON.stringify({ lat: S.lat, lon: S.lon, t: Date.now() }));
  let more = false;
  if (online && first && !hasNearbyPeaks()) { try { await fetchPeaks(S.lat, S.lon, 60); more = true; } catch (e) { bvPkFailAt = Date.now(); setChip('Sommets : réseau indisponible'); } }
  else if (online && first && !S.nearPlace && ![...S.places.values()].some(p => approxDist(p, S) < 30000)) { try { await fetchPlaces(S.lat, S.lon, 45); more = true; } catch (e) {} }
  if (more) computePeaks();
  else if (online) peaksFollow(); // tu t'es éloigné de la zone déjà chargée : sommets du nouveau secteur, sans bloquer la vue
}
function hasNearbyPeaks() { for (const p of S.peaks.values()) if (approxDist(p, S) < 30000) return true; return false; }
// messages de chargement : la pastille de cap est dans la page boussole, une note les montre sur la vue le temps du chargement
function setChip(t) { const n = $('#loadNote'); n.textContent = t; n.hidden = false; clearTimeout(setChip.t); setChip.t = setTimeout(() => { n.hidden = true; }, 4000); }

/* ---------- cadenas, recalage manuel ---------- */
let bvLockCloseT = 0;
function setLocked(l) {
  const wasOpen = !S.locked;
  S.locked = l;
  // fermeture : animation inverse (les flèches disparaissent, puis le trait se replie vers le cadenas)
  clearTimeout(bvLockCloseT); $('#lockWrap').classList.remove('closing');
  if (l && wasOpen) { $('#lockWrap').classList.add('closing'); bvLockCloseT = setTimeout(() => $('#lockWrap').classList.remove('closing'), 480); }
  $('#lockWrap').classList.toggle('open', !l);
  $('#lock').setAttribute('aria-pressed', String(!l));
  $('#lock').setAttribute('aria-label', l ? 'Déverrouiller le recalage manuel' : 'Verrouiller le recalage');
  $('#hint').hidden = l; $('#tune').hidden = l;
  if (l) { lsSet('bv.manYaw', S.manYaw); lsSet('bv.manPitch', S.manPitch); saveFov(); }
  // cadenas ouvert : le recalage auto reste tel quel (il n'est plus mis à jour) et n'est jamais ajouté au réglage manuel enregistré, sinon le décalage grandirait à chaque ouverture
}
$('#lock').onclick = () => setLocked(!S.locked);
const step = (dy, dp) => { S.manYaw += dy / S.zoom; S.manPitch += dp / S.zoom; }; // pas plus fin avec les jumelles
function saveFov() { lsSet('bv.fov', S.front ? S.fovOther : S.fov); lsSet('bv.fovFront', S.front ? S.fov : S.fovOther); }
const sg = () => S.front ? -1 : 1; // en miroir, le sens gauche/droite s'inverse
$('#aLeft').onclick = () => step(0.2 * sg(), 0); $('#aRight').onclick = () => step(-0.2 * sg(), 0);
$('#aUp').onclick = () => step(0, 0.2); $('#aDown').onclick = () => step(0, -0.2);
$('#fovMinus').onclick = () => { S.fov = Math.max(40, S.fov - 1); $('#fovVal').textContent = S.fov + '°'; };
$('#fovPlus').onclick = () => { S.fov = Math.min(95, S.fov + 1); $('#fovVal').textContent = S.fov + '°'; };
$('#resetOff').onclick = () => { S.manYaw = S.manPitch = S.autoYaw = S.autoPitch = 0; lsSet('bv.manYaw', 0); lsSet('bv.manPitch', 0); };
async function setFront(on) {
  if (on === S.front) return;
  S.front = on;
  [S.fov, S.fovOther] = [S.fovOther, S.fov];
  S.autoYaw = S.autoPitch = 0;
  $('#fovVal').textContent = S.fov + '°';
  $('#cam').classList.toggle('mirror', on); zoomCss();
  $('#flipBtn').classList.toggle('on', on); $('#flipBtn').setAttribute('aria-pressed', String(on));
  if (S.demo && SC.def) $('#sceneCredit').hidden = on; // derrière toi : hors de la photo
  if (S.started && !S.demo) {
    try { await startCamera(); }
    catch (e) { setFront(!on); $('#msg').textContent = 'Caméra ' + (on ? 'avant' : 'arrière') + ' indisponible'; }
  }
}
$('#flipBtn').onclick = () => setFront(!S.front);
let drag = null;
ov.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; ov.setPointerCapture(e.pointerId); });
ov.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
  const ppd = projector(innerWidth, innerHeight).f * D2R;
  if (!S.locked) { S.manYaw -= sg() * dx / ppd; S.manPitch -= dy / ppd; }
  else if (S.demo) S.demoHeading = ((S.demoHeading - sg() * dx / ppd) % 360 + 360) % 360;
});
const endDrag = () => { drag = null; };
ov.addEventListener('pointerup', endDrag); ov.addEventListener('pointercancel', endDrag);

/* ---------- profils du relief : tracé GPX et coupe vers un sommet ---------- */
const BV_NS = 'http://www.w3.org/2000/svg';
const fmtM = n => Math.round(n).toLocaleString('fr-FR');
const fmtKm = d => (d / 1000).toFixed(d < 10000 ? 1 : 0).replace('.', ',');
function svgEl(parent, tag, at, txt) {
  const e = document.createElementNS(BV_NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  parent.append(e); return e;
}
// pas « rond » pour 3 à 6 graduations
function niceStep(range, n) {
  for (const s of [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000]) if (range / s <= n) return s;
  return 100000;
}
// dénivelés positif et négatif, avec un seuil pour ne pas cumuler le bruit du relief
function climbs(e, i0, i1) {
  let up = 0, dn = 0, ref = e[i0];
  for (let i = i0 + 1; i <= i1; i++) {
    const dv = e[i] - ref;
    if (dv >= 5) { up += dv; ref = e[i]; } else if (dv <= -5) { dn -= dv; ref = e[i]; }
  }
  return { up, dn };
}
let gpKey = '';
/* ---------- soleil et ombre sur le tracé : heure de passage estimée, portions au soleil, à l'ombre, de nuit ---------- */
const BV_PACE = { lent: 1.25, normal: 1, rapide: 0.8 };
S.gpxPace = BV_PACE[lsGet('bv.gpxPace')] ? lsGet('bv.gpxPace') : 'normal'; S.gpxDep = null; S.gpxLog = [];
function walkSec(dist, up, dn) { const h = dist / 4000, v = up / 300 + dn / 500; return (Math.max(h, v) + Math.min(h, v) / 2) * 3600; }
// le soleil éclaire-t-il ce point (yeux à 1,7 m) ? On remonte vers le soleil sur le relief, jusqu'à 30 km.
function sunState(lat, lon, e, date) {
  const p = AS.sunPos(date, lat, lon);
  if (p.alt < -0.27) return 'night';
  const tA = Math.tan(p.alt * D2R), tol = Math.tan(0.3 * D2R), a = p.az * D2R, sa = Math.sin(a), ca = Math.cos(a), cosL = Math.cos(lat * D2R), e0 = e + 1.7;
  for (let r = 60; r < 30000; r += Math.max(40, r * 0.02)) {
    const need = e0 + r * (tA + tol) - r * r / (2 * RE) * 0.87;
    if (need > 8900) break;
    const h = DEM.get(lat + ca * r / RE / D2R, lon + sa * r / (RE * cosL) / D2R);
    if (h > need) return 'shade';
  }
  return 'sun';
}
// rythme mesuré sur le terrain : temps réel / temps prévu sur la partie déjà parcourue (au moins 500 m et 10 min)
function gpxMeasured() {
  const L = S.gpxLog, tm = S.gpxProf && S.gpxProf.t; if (!tm || L.length < 2) return null;
  const a = L[0], b = L[L.length - 1], real = (b.t - a.t) / 1000, model = tm[b.i] - tm[a.i];
  if (b.d - a.d < 500 || real < 600 || model < 60) return null;
  return Math.min(2.5, Math.max(0.4, real / model));
}
function gpxLogPos(i) {
  const L = S.gpxLog, d = S.gpxProf.d[i], now = Date.now(), last = L[L.length - 1];
  if (last && (d < last.d - 300 || now - last.t > 3 * 3600000)) L.length = 0; // demi-tour ou longue pause : on repart de zéro
  if (!L.length || now - L[L.length - 1].t > 30000) L.push({ t: now, i, d });
  while (L.length > 2 && now - L[0].t > 3 * 3600000) L.shift();
}
// heures de passage et état du soleil sur ce qui reste du tracé (depuis i0), une centaine de points
function gpxSun(i0, dep) {
  const { d, e, t } = S.gpxProf, n = d.length, D = d[n - 1], meas = gpxMeasured(), fac = meas || BV_PACE[S.gpxPace];
  const step = Math.max(40, (D - d[i0]) / 140), out = [];
  let next = d[i0];
  for (let i = i0; i < n; i++) {
    if (d[i] < next && i < n - 1) continue;
    next = d[i] + step;
    const at = new Date(dep.valueOf() + (t[i] - t[i0]) * fac * 1000), q = S.gpxPts[i];
    out.push({ i, at, st: sunState(q.lat, q.lon, e[i], at) });
  }
  return { s: out, fac, meas: !!meas, arr: out[out.length - 1].at };
}
const BV_SUN_COL = { sun: '#ffc857', shade: '#8ec5ff', night: '#b3a6ff' };
const BV_SUN_WORD = { sun: 'au soleil', shade: 'à l’ombre', night: 'de nuit' };
const hhmmF = dt => hhmm(dt).replace(':', ' h ');
// phrase sous le profil : prochain changement (ombre, coucher, soleil) et ce qui restera à marcher
function gpxSunText(gs) {
  const s = gs.s, D = S.gpxProf.d[S.gpxProf.d.length - 1], st0 = s[0].st, parts = [];
  const w = (st, txt) => { const b = document.createElement('b'); b.style.color = BV_SUN_COL[st]; b.textContent = txt || BV_SUN_WORD[st]; return b; };
  // un passage bref (moins de 10 min, un éperon) ne compte pas comme un changement
  const lasting = k => { const end = s.findIndex((x, j) => j > k && x.st !== s[k].st); return end < 0 || s[end].at - s[k].at >= 600000; };
  const k = s.findIndex((x, j) => x.st !== st0 && lasting(j));
  const night = st0 !== 'night' && s.findIndex(x => x.st === 'night'), rest = c => km(D - S.gpxProf.d[c.i]);
  if (k < 0) parts.push(st0 === 'sun' ? 'Tout ' : 'Jusqu’à l’arrivée, ', w(st0), st0 === 'sun' ? ' jusqu’à l’arrivée.' : '.');
  else {
    const c = s[k];
    if (st0 === 'sun' && c.st === 'shade') parts.push('Le soleil passe derrière le relief à ' + hhmmF(c.at) + ' : tu seras encore à ' + rest(c) + ' de l’arrivée, ', w('shade'), '.');
    else if (c.st === 'night') parts.push(w('night', 'Coucher du soleil'), ' à ' + hhmmF(c.at) + ' : il te restera ' + rest(c) + ' à faire.');
    else if (st0 === 'night') parts.push(w('night', 'Soleil pas encore levé'), ' jusqu’à ' + hhmmF(c.at) + ', puis ', w(c.st), '.');
    else parts.push('Tu marches ', w(st0), ' jusqu’à ' + hhmmF(c.at) + ', puis ', w(c.st), ' (encore ' + rest(c) + ').');
    if (night > 0 && night !== k) parts.push(' ', w('night', 'Coucher du soleil'), ' à ' + hhmmF(s[night].at) + ', à ' + rest(s[night]) + ' de l’arrivée.');
  }
  return parts;
}
/* ---------- belvédères du tracé : les endroits d'où l'on voit le plus de sommets ---------- */
const BV_BELV = { job: 0, key: '' };
// ce sommet se voit-il depuis ce point (yeux à e0) ? Pentes comparées en tangentes, tolérance 0,3°.
function seesPeak(lat, lon, e0, p) {
  const cos0 = Math.cos(lat * D2R), dy = (p.lat - lat) * D2R * RE, dx = (p.lon - lon) * D2R * RE * cos0, d = Math.hypot(dx, dy);
  if (d < 300) return true;
  const tg = (p.ele - e0 - d * d / (2 * RE) * 0.87) / d + 0.005, ux = dx / d, uy = dy / d;
  for (let r = 150; r < d - 150; r += Math.max(60, r * 0.015)) {
    const c = r * r / (2 * RE) * 0.87;
    if (e0 + r * tg + c > 8900) break;
    const h = DEM.get(lat + uy * r / RE / D2R, lon + ux * r / (RE * cos0) / D2R);
    if ((h - e0 - c) / r > tg) return false;
  }
  return true;
}
// relancé seulement si le tracé, les sommets ou le relief en mémoire ont changé ; calcul par petits morceaux (l'écran reste fluide)
function belvMaybe() {
  if (!S.gpxPts || !S.gpxProf) return;
  const key = [S.gpxPts.length, S.gpxPts[0].lat, S.gpxPts[0].lon, S.peaks.size, DEM.tiles.size, DEM.demo].join('|');
  if (key === BV_BELV.key) return;
  BV_BELV.key = key;
  const job = ++BV_BELV.job, { d, e } = S.gpxProf, n = d.length, D = d[n - 1], pts = S.gpxPts;
  S.gpxBelv = null; refreshBelvList();
  const bx = gpxBox(), c = { lat: (bx.a + bx.b) / 2, lon: (bx.c + bx.d) / 2 }, rad = approxDist({ lat: bx.a, lon: bx.c }, { lat: bx.b, lon: bx.d }) / 2 + 60000;
  const cand = [...S.peaks.values()].filter(p => p.name && isFinite(p.ele) && p.lat != null && approxDist(p, c) < rad).sort((a, b) => b.ele - a.ele).slice(0, 80);
  if (!cand.length) return;
  const smp = [], step = Math.max(150, D / 70); let next = 0;
  for (let i = 0; i < n; i++) if (d[i] >= next || i === n - 1) { smp.push(i); next = d[i] + step; }
  const res = []; let k = 0;
  const run = () => {
    if (job !== BV_BELV.job || !S.gpxProf) return;
    const t0 = performance.now();
    while (k < smp.length && performance.now() - t0 < 12) {
      const i = smp[k++], q = pts[i], e0 = e[i] + 1.7, vis = [];
      for (const p of cand) if (approxDist(p, q) < 60000 && seesPeak(q.lat, q.lon, e0, p)) vis.push(p);
      res.push({ i, vis });
    }
    if (k < smp.length) { setTimeout(run, 0); return; }
    // belvédères : les points les plus riches en sommets, espacés, au moins 75 % du meilleur
    const best = Math.max(...res.map(r => r.vis.length)), gap = Math.max(1000, D / 6), tops = [];
    for (const r of res.slice().sort((a, b) => b.vis.length - a.vis.length || a.i - b.i)) {
      if (tops.length >= 3 || r.vis.length < Math.max(1, best * 0.75)) break;
      if (tops.some(t => Math.abs(d[t.i] - d[r.i]) < gap)) continue;
      tops.push(r);
    }
    tops.sort((a, b) => a.i - b.i);
    S.gpxBelv = { res, tops, best }; gpKey = ''; refreshBelvList();
  };
  setTimeout(run, 0);
}
const belvNames = (r, m) => r.vis.slice().sort((a, b) => b.ele - a.ele).slice(0, m).map(p => p.name.split(' / ')[0]);
// à suivre depuis l'index i du tracé : prochain sommet qui apparaît (le plus haut) et prochain belvédère
function belvAhead(i) {
  const B = S.gpxBelv; if (!B) return null;
  const d = S.gpxProf.d; let ks = 0;
  for (let k = 0; k < B.res.length; k++) if (B.res[k].i <= i) ks = k;
  const now = new Set(B.res[ks].vis.map(p => p.id)), first = new Map();
  // un sommet « apparaît » s'il reste visible au point suivant (pas une simple trouée de quelques mètres)
  for (let k = ks + 1; k < B.res.length; k++) {
    const nx = k + 1 < B.res.length ? new Set(B.res[k + 1].vis.map(p => p.id)) : null;
    for (const p of B.res[k].vis) if (!now.has(p.id) && !first.has(p.id) && (!nx || nx.has(p.id)) && d[B.res[k].i] - d[i] > 150) first.set(p.id, { p, d: d[B.res[k].i] - d[i] });
  }
  let app = null; for (const a of first.values()) if (!app || a.p.ele > app.p.ele) app = a;
  const top = B.tops.find(t => d[t.i] - d[i] > 150) || null;
  return { here: B.res[ks].vis.length, app, top: top && { r: top, d: d[top.i] - d[i] } };
}
function refreshBelvList() {
  const ul = $('#gpxBelvList'); if (!ul) return;
  ul.textContent = ''; const B = S.gpxBelv;
  const li = (h, t) => { const x = document.createElement('li'); if (h) { const b = document.createElement('b'); b.textContent = h; x.append(b); } x.append(t); ul.append(x); };
  if (!S.gpxPts) return;
  if (!B) { li('', S.peaks.size ? 'Recherche des belvédères du tracé…' : 'Belvédères : sommets pas encore téléchargés pour ce tracé.'); return; }
  if (!B.best) { li('', 'Aucun sommet connu visible depuis ce tracé.'); return; }
  for (const t of B.tops) {
    li(`Au km ${fmtKm(S.gpxProf.d[t.i])} : `, `${t.vis.length} sommets visibles`);
    const sm = document.createElement('small'); sm.textContent = belvNames(t, 3).join(', ') + (t.vis.length > 3 ? '…' : ''); ul.lastChild.append(sm);
  }
}
function gpxHere() {
  if (S.lat == null || !S.gpxPts) return null;
  let bi = 0, bd = Infinity;
  S.gpxPts.forEach((p, i) => { const d = approxDist(p, S); if (d < bd) { bd = d; bi = i; } });
  return { i: bi, d: bd };
}
function drawGpxProf() {
  const box = $('#gpxProf');
  const on = S.started && S.showGpx && S.showProf && S.gpxProf && S.locked && $('#coupe').hidden;
  box.hidden = !on;
  if (!on) return;
  const here = gpxHere(), onTrack = here && here.d <= 250, W = Math.round(box.clientWidth - 24);
  if (onTrack) gpxLogPos(here.i);
  const dep = onTrack || !S.gpxDep ? new Date() : S.gpxDep;
  const key = [W, onTrack ? here.i : -1, here ? Math.round(here.d / 100) : -1, S.gpxProf.d.length, Math.floor(dep / 60000), S.gpxPace, S.gpxLog.length, S.prof && S.prof.length].join('|');
  if (key === gpKey) return;
  gpKey = key;
  const { d, e } = S.gpxProf, n = d.length, D = d[n - 1] || 1, H = 74, P = 6;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, e[i]); hi = Math.max(hi, e[i]); }
  const pad = Math.max(40, (hi - lo) * 0.12), emin = lo - pad, emax = hi + pad * 2.2;
  const X = v => P + (W - 2 * P) * v / D, Y = v => H - 4 - (H - 10) * (v - emin) / (emax - emin);
  const svg = $('#gpSvg'); svg.textContent = ''; svg.setAttribute('viewBox', `0 0 ${W} ${H + 14}`); svg.setAttribute('height', H + 14);
  const defs = svgEl(svg, 'defs', {}), lg = svgEl(defs, 'linearGradient', { id: 'bvGpF', x1: 0, y1: 0, x2: 0, y2: 1 });
  svgEl(lg, 'stop', { offset: 0, 'stop-color': '#ffc857', 'stop-opacity': '.45' }); svgEl(lg, 'stop', { offset: 1, 'stop-color': '#ffc857', 'stop-opacity': '0' });
  const st = niceStep(emax - emin, 3);
  for (let v = Math.ceil(emin / st) * st; v < emax; v += st) {
    svgEl(svg, 'line', { x1: P, x2: W - P, y1: Y(v), y2: Y(v), stroke: 'rgba(255,255,255,.15)', 'stroke-dasharray': '2 3' });
    svgEl(svg, 'text', { x: W - P, y: Y(v) - 2, fill: 'rgba(255,255,255,.6)', 'font-size': 9, 'text-anchor': 'end' }, fmtM(v) + ' m');
  }
  let line = '';
  for (let i = 0; i < n; i++) line += (i ? 'L' : 'M') + X(d[i]).toFixed(1) + ',' + Y(e[i]).toFixed(1);
  svgEl(svg, 'path', { d: line + `L${X(D)},${H}L${X(0)},${H}Z`, fill: 'url(#bvGpF)' });
  const i0 = onTrack ? here.i : 0, gs = i0 < n - 1 ? gpxSun(i0, dep) : null;
  S.gpxSun = gs;
  svgEl(svg, 'path', { d: line, fill: 'none', stroke: 'rgba(255,255,255,.45)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
  // ce qui reste à marcher, coloré selon le soleil à l'heure où tu y passeras ; bande de couleur sous le profil
  if (gs) {
    const s = gs.s;
    for (let k = 0; k < s.length; k++) {
      let m = k + 1; while (m < s.length && s[m].st === s[k].st) m++;
      const a = s[k].i, b = m < s.length ? s[m].i : n - 1, st = s[k].st; k = m - 1;
      let seg = '';
      for (let i = a; i <= b; i++) seg += (i > a ? 'L' : 'M') + X(d[i]).toFixed(1) + ',' + Y(e[i]).toFixed(1);
      svgEl(svg, 'path', { d: seg, fill: 'none', stroke: BV_SUN_COL[st], 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'data-st': st });
      svgEl(svg, 'rect', { x: X(d[a]).toFixed(1), y: H - 3, width: Math.max(1, X(d[b]) - X(d[a])).toFixed(1), height: 3, fill: BV_SUN_COL[st], 'data-st': st });
    }
    // heures pleines de passage
    let lastX = onTrack ? X(d[i0]) : -99;
    for (let k = 1; k < s.length; k++) {
      if (s[k].at.getHours() === s[k - 1].at.getHours() && s[k].at - s[k - 1].at < 3600000) continue;
      const x = X(d[s[k].i]); if (Math.abs(x - lastX) < 30 || x > W - 14) continue;
      lastX = x;
      svgEl(svg, 'line', { x1: x, x2: x, y1: H - 7, y2: H - 3, stroke: '#fff', 'stroke-width': 1 });
      svgEl(svg, 'text', { x, y: H - 9, fill: '#fff', stroke: 'rgba(8,20,36,.85)', 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 9, 'font-weight': 600, 'text-anchor': 'middle', class: 'gpH' }, s[k].at.getHours() + ' h');
    }
  } else svgEl(svg, 'path', { d: line, fill: 'none', stroke: '#ffc857', 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
  // belvédères : un œil et le nombre de sommets visibles
  if (S.gpxBelv) for (const t of S.gpxBelv.tops) {
    const x = X(d[t.i]), y = Math.max(8, Y(e[t.i]) - 12);
    if (onTrack && Math.abs(x - X(d[i0])) < 24) continue;
    const g = svgEl(svg, 'g', { class: 'gpBv' });
    svgEl(g, 'ellipse', { cx: x, cy: y, rx: 6.5, ry: 3.8, fill: 'rgba(8,20,36,.85)', stroke: '#7ee0a0', 'stroke-width': 1.4 });
    svgEl(g, 'circle', { cx: x, cy: y, r: 1.8, fill: '#7ee0a0' });
    svgEl(g, 'text', { x: x + 9, y: y + 3.5, fill: '#7ee0a0', stroke: 'rgba(8,20,36,.85)', 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 10, 'font-weight': 700 }, String(t.vis.length));
  }
  if (onTrack) {
    const ux = X(d[i0]), uy = Y(e[i0]);
    svgEl(svg, 'line', { x1: ux, x2: ux, y1: uy, y2: H, stroke: '#fff', 'stroke-dasharray': '2 2' });
    svgEl(svg, 'circle', { cx: ux, cy: uy, r: 5, fill: '#fff', stroke: '#0c1624', 'stroke-width': 2 });
    const tx = Math.min(Math.max(ux, 34), W - 34);
    svgEl(svg, 'text', { x: tx, y: uy - 9, fill: '#fff', 'font-size': 10.5, 'font-weight': 600, 'text-anchor': 'middle' }, 'Toi · ' + fmtM(e[i0]) + ' m');
  }
  const ks = niceStep(D, 5) / 1000 >= 1 ? niceStep(D, 5) : 500;
  for (let v = 0; v <= D; v += ks) svgEl(svg, 'text', { x: X(v), y: H + 12, fill: 'rgba(255,255,255,.6)', 'font-size': 9, 'text-anchor': v ? 'middle' : 'start' }, fmtKm(v).replace(/,0$/, '') + ' km');
  $('#gpName').textContent = S.gpxName || 'Tracé GPX';
  $('#gpKm').textContent = onTrack ? `${fmtKm(d[i0])} / ${fmtKm(D)} km` : here ? `à ${km(here.d)} du tracé` : `${fmtKm(D)} km`;
  const c = climbs(e, i0, n - 1), stEl = $('#gpSt'); stEl.textContent = '';
  const item = (a, b) => { const sp = document.createElement('span'); sp.append(a); const bb = document.createElement('b'); bb.textContent = b; sp.append(bb); stEl.append(sp); };
  item(onTrack ? 'Reste ' : 'Total ', fmtKm(D - d[i0]) + ' km');
  item('↗ ', fmtM(c.up) + ' m'); item('↘ ', fmtM(c.dn) + ' m');
  item('Arrivée ', fmtM(e[n - 1]) + ' m' + (gs ? ' vers ' + hhmmF(gs.arr) : ''));
  const sn = $('#gpSun'); sn.textContent = '';
  if (gs) { sn.append(...gpxSunText(gs)); if (gs.meas) sn.append(' (à ton rythme mesuré)'); else if (!onTrack) sn.append(' Départ ' + (S.gpxDep ? 'à ' + hhmmF(dep) : 'maintenant') + '.'); }
  sn.hidden = !gs;
  const bv = $('#gpBelv'), ah = belvAhead(i0); bv.textContent = '';
  if (ah) {
    const g = (t, c) => { const b = document.createElement('b'); b.style.color = c || '#7ee0a0'; b.textContent = t; return b; };
    if (ah.app && onTrack) bv.append(g(ah.app.p.name.split(' / ')[0], '#fff'), ` (${fmtM(ah.app.p.ele)} m) apparaît dans ${km(ah.app.d)}. `);
    if (ah.top) bv.append(g(onTrack ? 'Belvédère' : 'Plus beau belvédère'), onTrack ? ` dans ${km(ah.top.d)} : ${ah.top.r.vis.length} sommets visibles (${ah.here} ici).` : ` au km ${fmtKm(d[ah.top.r.i])} : ${ah.top.r.vis.length} sommets visibles.`);
    else if (!onTrack && S.gpxBelv.tops[0]) bv.append(g('Plus beau belvédère'), ` au départ : ${S.gpxBelv.tops[0].vis.length} sommets visibles.`);
  }
  bv.hidden = !bv.textContent;
}
// coupe du relief entre toi et un sommet touché
let coupeP = null;
function coupeData(p) {
  const a = p.az * D2R, sa = Math.sin(a), ca = Math.cos(a), cos0 = Math.cos(S.lat * D2R);
  const n = Math.max(60, Math.min(300, Math.round(p.d / 40))), h = new Float32Array(n + 1);
  let block = null;
  for (let i = 0; i <= n; i++) {
    const r = p.d * i / n, g = DEM.get(S.lat + ca * r / RE / D2R, S.lon + sa * r / (RE * cos0) / D2R);
    h[i] = isFinite(g) ? g : (i ? h[i - 1] : S.h0 - 1.7);
    if (i && i < n && r > 150 && r < p.d - 150 && Math.atan2(h[i] - S.h0 - r * r / (2 * RE) * 0.87, r) / D2R > p.ang + 0.3 && (!block || h[i] > h[block])) block = i;
  }
  h[0] = S.h0 - 1.7; h[n] = Math.max(h[n], p.ele);
  return { h, n, block };
}
function openCoupe(p) {
  coupeP = p; S.sel = p.key;
  $('#cpName').textContent = 'Coupe vers ' + p.name.split(' / ')[0];
  $('#cpSub').textContent = `${km(p.d)} en ligne droite · cap ${Math.round(p.az)}° (${DIRS16[Math.round(p.az / 22.5) % 16]})`;
  $('#coupe').hidden = false;
  drawCoupe();
}
function closeCoupe() { $('#coupe').hidden = true; coupeP = null; S.sel = null; gpKey = ''; }
function drawCoupe() {
  const p = coupeP; if (!p || S.lat == null) return;
  const { h, n, block } = coupeData(p), D = p.d, W = Math.round($('#coupe').clientWidth - 32), H = 118, P = 8, R = 46;
  let im = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= n; i++) { if (h[i] < h[im]) im = i; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  const st = niceStep(hi - lo + 400, 5), emin = Math.floor((lo - 100) / st) * st, emax = Math.max(hi + st * 0.35, emin + st);
  const X = i => P + (W - P - R) * i / n, Y = v => H - 4 - (H - 18) * (v - emin) / (emax - emin);
  const svg = $('#cpSvg'); svg.textContent = ''; svg.setAttribute('viewBox', `0 0 ${W} ${H + 16}`); svg.setAttribute('height', H + 16);
  const defs = svgEl(svg, 'defs', {}), lg = svgEl(defs, 'linearGradient', { id: 'bvCpF', x1: 0, y1: 0, x2: 0, y2: 1 });
  svgEl(lg, 'stop', { offset: 0, 'stop-color': '#9fc4e8', 'stop-opacity': '.55' }); svgEl(lg, 'stop', { offset: 1, 'stop-color': '#9fc4e8', 'stop-opacity': '.05' });
  for (let v = Math.ceil(emin / st) * st; v < emax; v += st) {
    svgEl(svg, 'line', { x1: P, x2: W - R + 6, y1: Y(v), y2: Y(v), stroke: 'rgba(255,255,255,.13)', 'stroke-dasharray': '2 3' });
    svgEl(svg, 'text', { x: W, y: Y(v) + 3, fill: 'rgba(255,255,255,.55)', 'font-size': 9, 'text-anchor': 'end' }, fmtM(v) + ' m');
  }
  let line = '';
  for (let i = 0; i <= n; i++) line += (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(h[i]).toFixed(1);
  svgEl(svg, 'path', { d: line + `L${X(n)},${H}L${X(0)},${H}Z`, fill: 'url(#bvCpF)' });
  svgEl(svg, 'path', { d: line, fill: 'none', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
  const vis = block == null, lc = vis ? '#7ee0a0' : '#ffc857';
  svgEl(svg, 'line', { x1: X(0), y1: Y(S.h0), x2: X(n), y2: Y(h[n]), stroke: lc, 'stroke-width': 1.3, 'stroke-dasharray': '4 3' });
  const mx = (X(0) + X(n)) / 2, my = (Y(S.h0) + Y(h[n])) / 2 - 7, rot = Math.atan2(Y(h[n]) - Y(S.h0), X(n) - X(0)) / D2R;
  svgEl(svg, 'text', { x: mx, y: my, fill: lc, 'font-size': 9.5, 'text-anchor': 'middle', transform: `rotate(${rot.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})` }, vis ? 'ligne de visée dégagée' : 'ligne de visée coupée par le relief');
  if (!vis) svgEl(svg, 'circle', { cx: X(block), cy: Y(h[block]), r: 3.5, fill: '#ffc857' });
  svgEl(svg, 'circle', { cx: X(0), cy: Y(S.h0), r: 4.5, fill: '#fff', stroke: '#0c1624', 'stroke-width': 2 });
  svgEl(svg, 'text', { x: X(0) + 2, y: Y(S.h0) - 9, fill: '#fff', 'font-size': 10.5, 'font-weight': 600 }, 'Toi');
  if (im > 0 && im < n && h[im] < S.h0 - 30) {
    svgEl(svg, 'circle', { cx: X(im), cy: Y(h[im]), r: 3, fill: '#9fc4e8' });
    svgEl(svg, 'text', { x: Math.max(X(im), 50), y: Math.min(Y(h[im]) + 13, H + 2), fill: '#dbe6f2', 'font-size': 10, 'text-anchor': 'middle' }, 'Point bas · ' + fmtM(h[im]) + ' m');
  }
  svgEl(svg, 'circle', { cx: X(n), cy: Y(h[n]), r: 4, fill: '#fff' });
  svgEl(svg, 'text', { x: X(n) - 4, y: Y(h[n]) - 8, fill: '#fff', 'font-size': 10.5, 'font-weight': 600, 'text-anchor': 'end' }, `${p.name.split(' / ')[0]} · ${fmtM(p.ele)} m`);
  const ks = niceStep(D, 6);
  for (let v = 0; v <= D; v += ks) svgEl(svg, 'text', { x: P + (W - P - R) * v / D, y: H + 13, fill: 'rgba(255,255,255,.55)', 'font-size': 9, 'text-anchor': v ? 'middle' : 'start' }, fmtKm(v).replace(/,0$/, '') + ' km');
  const ul = $('#cpInfo'); ul.textContent = '';
  const add = (k, v) => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = k + ' : '; li.append(b, v); ul.append(li); };
  const feet = S.h0 - 1.7;
  if (im > 0 && im < n && h[im] < feet - 30) {
    add('Jusqu’au point bas', `−${fmtM(feet - h[im])} m sur ${km(D * im / n)}`);
    add('Puis jusqu’au sommet', `+${fmtM(p.ele - h[im])} m sur ${km(D * (n - im) / n)}`);
  }
  const rel = p.ele - feet;
  bvCpTrack();
  $('#cpFiche').textContent = p.mark ? 'Fiche du repère' : p.poi ? 'Fiche du ' + BV_POI[p.poi][0].toLowerCase() : 'Fiche du sommet';
  add(p.mark ? 'Repère' : p.poi ? BV_POI[p.poi][0] : 'Sommet', rel >= 0 ? `${fmtM(rel)} m plus haut que toi` : `${fmtM(-rel)} m plus bas que toi`);
  if (!vis) add('Vue', `masqué par le relief à ${km(D * block / n)}${p.behind ? ' (' + p.behind + ')' : ''}`);
}
$('#cpClose').onclick = closeCoupe;
$('#cpFiche').onclick = () => { if (coupeP) openPeak(coupeP); };
// interrupteur « Suivre ce sommet » dans la coupe : même suivi que le bouton de la fiche
function bvCpTrack() {
  const p = coupeP; if (!p) return;
  $('#cpTrackT').firstChild.textContent = p.mark || p.poi ? 'Suivre ce point' : 'Suivre ce sommet';
  $('#cpTrack').setAttribute('aria-checked', String(S.track === p.key));
}
$('#cpTrack').onclick = () => { if (!coupeP) return; S.track = S.track === coupeP.key ? null : coupeP.key; bvCpTrack(); };

/* ---------- GPX ---------- */
function parseGpx(txt) {
  const doc = new DOMParser().parseFromString(txt, 'application/xml');
  const nm = doc.querySelector('trk > name, rte > name, metadata > name');
  let nodes = [...doc.getElementsByTagName('trkpt')];
  if (!nodes.length) nodes = [...doc.getElementsByTagName('rtept')];
  const pts = nodes.map(n => {
    const e = n.getElementsByTagName('ele')[0];
    return { lat: +n.getAttribute('lat'), lon: +n.getAttribute('lon'), ele: e ? +e.textContent : NaN };
  }).filter(p => isFinite(p.lat) && isFinite(p.lon));
  pts.name = nm ? nm.textContent.trim() : '';
  return pts;
}
function setGpx(txt, save) {
  const pts = parseGpx(txt);
  if (pts.length < 2) throw new Error('Aucun point de tracé trouvé dans ce fichier');
  if (save) b3Free(); // un seul tracé : la vue 3D du précédent est oubliée (son cache est remplacé au téléchargement)
  S.gpxPts = pts; S.gpxName = pts.name || ''; S.gpxLog = []; S.showGpx = true; $('#gpxBtn').classList.add('on');
  if (save) { lsSet('bv.gpx', txt); lsSet('bv.gpxOn', '1'); }
  if (S.prof) computeGpx();
  refreshGpxPanel();
}
function openGpx() { $('#gpxPanel').hidden = false; $('#gpxMsg').textContent = ''; refreshGpxPanel(); }
function refreshGpxPanel() {
  const has = !!S.gpxPts;
  let km = 0; if (has) for (let i = 1; i < S.gpxPts.length; i++) km += approxDist(S.gpxPts[i - 1], S.gpxPts[i]);
  $('#gpxInfo').textContent = has ? `${S.gpxName || 'Ton tracé'} · ${fmtKm(km)} km` : 'Aucun tracé. Importe un fichier GPX (GR, itinéraire de randonnée…) pour le voir se dessiner devant toi.';
  $('#gpxOpts').hidden = !has; $('#gpxTopBtn').hidden = !has; $('#clrGpx').hidden = !has; $('#gpxBelvBox').hidden = !has;
  if (!has) $('#dlGpx').hidden = true;
  $('#impGpx').textContent = has ? 'Changer de tracé' : 'Importer un tracé';
  $('#impGpx').classList.toggle('pri', !has);
  $('#gpxToggle').setAttribute('aria-checked', String(S.showGpx));
  $('#gpxProfBtn').setAttribute('aria-checked', String(S.showProf));
  $('#gpxSunBox').hidden = !has || !S.showProf;
  for (const k in BV_PACE) { const b = $('#gpxPace_' + k); b.classList.toggle('sel', S.gpxPace === k); b.setAttribute('aria-pressed', String(S.gpxPace === k)); }
  refreshBelvList();
  if (!S.gpxDep) { const n = new Date(); $('#gpxDep').value = `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}T${pad2(n.getHours())}:${pad2(n.getMinutes())}`; }
  $('#gpxBtn').classList.toggle('on', has && S.showGpx);
}
$('#gpxBtn').onclick = openGpx;
$('#closeGpx').onclick = () => { $('#gpxPanel').hidden = true; };
$('#gpxToggle').onclick = () => { S.showGpx = !S.showGpx; lsSet('bv.gpxOn', S.showGpx ? '1' : '0'); refreshGpxPanel(); gpKey = ''; };
$('#gpxProfBtn').onclick = () => { S.showProf = !S.showProf; lsSet('bv.gpxProf', S.showProf ? '1' : '0'); refreshGpxPanel(); gpKey = ''; };
$('#impGpx').onclick = () => $('#gpxIn').click();
$('#gpxDep').oninput = () => { const v = $('#gpxDep').value, dt = v ? new Date(v) : null; S.gpxDep = dt && isFinite(dt) ? dt : null; gpKey = ''; };
$('#gpxDepNow').onclick = () => { S.gpxDep = null; refreshGpxPanel(); gpKey = ''; };
for (const k in BV_PACE) $('#gpxPace_' + k).onclick = () => { S.gpxPace = k; lsSet('bv.gpxPace', k); refreshGpxPanel(); gpKey = ''; };
$('#gpxIn').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  e.target.value = '';
  try { setGpx(await f.text(), true); } catch (err) { $('#gpxMsg').textContent = err.message; return; }
  gpxOffline();
};
$('#clrGpx').onclick = () => { $('#gpxMsg').textContent = ''; $('#topView').hidden = true; closeB3(); b3Forget(); S.gpxPts = null; S.gpxProj = null; S.gpxProf = null; S.gpxLog = []; S.gpxBelv = null; BV_BELV.key = ''; S.showGpx = false; lsSet('bv.gpx', ''); refreshGpxPanel(); };
function gpxBox() {
  let a = 90, b = -90, c = 180, d = -180;
  for (const p of S.gpxPts) { a = Math.min(a, p.lat); b = Math.max(b, p.lat); c = Math.min(c, p.lon); d = Math.max(d, p.lon); }
  return { a, b, c, d };
}
// à l'import : relief et sommets autour du tracé, pour le mode hors ligne (bouton « Réessayer » seulement si ça échoue)
$('#dlGpx').onclick = () => gpxOffline();
async function gpxOffline() {
  $('#dlGpx').hidden = true;
  if (S.demo || !S.gpxPts) return;
  const bx = gpxBox(), m = 45, cl = (bx.a + bx.b) / 2, dLat = m / 111.2, dLon = m / (111.2 * Math.cos(cl * D2R));
  const [x0, y0] = DEM.xy(bx.b + dLat, bx.c - dLon), [x1, y1] = DEM.xy(bx.a - dLat, bx.d + dLon);
  const r = { x0: Math.max(0, Math.floor(x0)), x1: Math.min(1023, Math.floor(x1)), y0: Math.max(0, Math.floor(y0)), y1: Math.min(1023, Math.floor(y1)) };
  const n = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
  if (n > 400) { $('#gpxMsg').textContent = `Tracé trop étendu pour le mode hors ligne (${n} tuiles) : découpe-le en étapes.`; return; }
  const ok = await runDownload(r, async () => {
    const km = Math.max((bx.b - bx.a) * 111.2, (bx.d - bx.c) * 111.2 * Math.cos(cl * D2R)) / 2 + m;
    if (km < 150) await fetchPeaks(cl, (bx.c + bx.d) / 2, km);
  }, { prog: $('#gprog'), msg: $('#gpxMsg') });
  $('#dlGpx').hidden = ok || !S.gpxPts;
  // vue 3D : photo aérienne et relief fin, téléchargés une fois avec le reste
  if (ok && S.gpxPts) await b3Download({ prog: $('#gprog'), msg: $('#gpxMsg') });
}
async function runDownload(r, peaksJob, ui) {
  ui = ui || { prog: $('#prog'), msg: $('#dataMsg') };
  const prog = ui.prog, msg = ui.msg; prog.hidden = false; prog.value = 0;
  msg.textContent = 'Téléchargement du relief…';
  try {
    const res = await ensureTiles(r, true, (d, t) => { prog.max = t; prog.value = d; });
    msg.textContent = 'Téléchargement des sommets et des villes…';
    bvOvpNote = t => { msg.textContent = t; };
    try { await peaksJob(); } finally { bvOvpNote = null; }
    msg.textContent = res.fail ? `Terminé, ${res.fail} tuile(s) manquante(s) (zone hors couverture ou réseau).` : 'Données prêtes pour le mode hors ligne.';
    if (S.lat != null) setTimeout(computeSkyline, 20);
    prog.hidden = true; refreshDataPanel(); return !res.fail;
  } catch (err) { msg.textContent = (err.code ? 'Relief prêt, mais sommets non téléchargés : ' : 'Échec : ') + err.message; }
  prog.hidden = true; refreshDataPanel(); return false;
}
$('#dlHere').onclick = () => {
  if (S.demo) { $('#dataMsg').textContent = SC.def ? 'Mode démo : le relief et les sommets de ce point de vue sont déjà là.' : 'Mode démo : relief fictif, rien à télécharger.'; return; }
  if (S.lat == null) { $('#dataMsg').textContent = 'Position GPS pas encore disponible.'; return; }
  runDownload(tileRange(S.lat, S.lon, 60), () => fetchPeaks(S.lat, S.lon, 60));
};
function openData() { $('#dataPanel').hidden = false; $('#dataMsg').textContent = ''; refreshDataPanel(); }
// position GPS du moment, en bas de la vue caméra, sous les boutons (mise à jour à chaque point GPS)
function showGpsBar() {
  const el = $('#gpsBar'), f = (v, p, n) => Math.abs(v).toFixed(5).replace('.', ',') + '° ' + (v >= 0 ? p : n);
  if (S.lat == null) { el.textContent = 'GPS : recherche…'; return; }
  let t = f(S.lat, 'N', 'S') + ' · ' + f(S.lon, 'E', 'O');
  if (S.demo) t += ' (démo)';
  else if (S.provisional) t += ' (dernière position)';
  else {
    if (S.gpsAlt != null) t += ' · ' + Math.round(S.gpsAlt).toLocaleString('fr-FR') + ' m';
    if (S.gpsAcc != null) t += ' · ± ' + Math.round(S.gpsAcc) + ' m';
  }
  el.textContent = t;
}
function refreshDataPanel() {
  const t = DEM.tiles.size;
  $('#dataInfo').textContent = S.demo ? (SC.def ? `Mode démo : vraie photo, vrai relief et ${S.peaks.size.toLocaleString('fr-FR')} vrais sommets (OpenStreetMap) autour de ce point de vue.` : 'Mode démo : relief et sommets fictifs.') :
    `Relief en mémoire : ${t} tuile${t > 1 ? 's' : ''} (≈ ${Math.round(t * 0.12 * 10) / 10} Mo). Sommets connus : ${S.peaks.size.toLocaleString('fr-FR')}. Villes et villages : ${S.places.size.toLocaleString('fr-FR')}. Données ici : ${S.dataOk ? 'oui' : 'non'}.`;
}
$('#dataBtn').onclick = openData; $('#closeData').onclick = () => { $('#dataPanel').hidden = true; };

/* ---------- tracé vu de haut (carte nord en haut, relief ombré calculé depuis le MNT) ---------- */
// Repère local en mètres autour d'un point fixe : x vers l'est, y vers le nord. La vue garde son centre (cx, cy) et son échelle (mètres par pixel).
const TV = { ref: null, cx: 0, cy: 0, mpp: 20, follow: false, rot: lsGet('bv.tvRot') === '1', th: 0, img: null, imgAt: null, imgTiles: -1, shadeT: 0, drawAt: 0, ptr: new Map(), pinch: null };
const BV_TV_PAD = 70; // marge calculée autour de l'écran : un petit déplacement (ou ta marche) ne refait pas le relief
const BV_TV_TINT = [[0, [86, 116, 82]], [900, [104, 126, 86]], [1500, [134, 136, 96]], [2100, [150, 136, 112]], [2700, [166, 156, 146]], [3200, [206, 206, 210]], [4000, [240, 243, 247]]];
function tvTint(e) {
  const T = BV_TV_TINT;
  if (!(e > T[0][0])) return T[0][1];
  for (let i = 1; i < T.length; i++) if (e < T[i][0]) { const [a, ca] = T[i - 1], [b, cb] = T[i], k = (e - a) / (b - a); return [0, 1, 2].map(j => ca[j] + (cb[j] - ca[j]) * k); }
  return T[T.length - 1][1];
}
function tvXY(lat, lon) { return [(lon - TV.ref.lon) * D2R * RE * Math.cos(TV.ref.lat * D2R), (lat - TV.ref.lat) * D2R * RE]; }
function tvLL(x, y) { return [TV.ref.lat + y / RE / D2R, TV.ref.lon + x / (RE * Math.cos(TV.ref.lat * D2R)) / D2R]; }
function tvSize() { const cv = $('#tvMap'); return [cv.clientWidth || innerWidth, cv.clientHeight || innerHeight]; }
// Direction en haut : la carte tourne de ton cap (TV.th, en degrés) autour du centre de l'écran ; nord en haut : TV.th = 0.
function tvScr(x, y) {
  const [W, H] = tvSize(), dx = (x - TV.cx) / TV.mpp, dy = (y - TV.cy) / TV.mpp, c = Math.cos(TV.th * D2R), s = Math.sin(TV.th * D2R);
  return [W / 2 + dx * c - dy * s, H / 2 - (dx * s + dy * c)];
}
// déplacement à l'écran (en pixels) → déplacement sur la carte (en mètres)
function tvVec(sx, sy) { const c = Math.cos(TV.th * D2R), s = Math.sin(TV.th * D2R); return [(sx * c - sy * s) * TV.mpp, -(sx * s + sy * c) * TV.mpp]; }
function tvClamp() { TV.mpp = Math.min(400, Math.max(2, TV.mpp)); }
// cadrer tout le tracé (et ta position si tu es à moins de 10 km de lui)
function tvFit() {
  const [W, H] = tvSize(), pts = S.gpxPts ? S.gpxPts.map(p => tvXY(p.lat, p.lon)) : [];
  const here = gpxHere(); if (here && here.d < 10000) pts.push(tvXY(S.lat, S.lon));
  if (TV.seen) { // sommet choisi : lui, toi (ou le tracé) ; sinon 6 km autour de lui
    const q = TV.seen.p; pts.push(tvXY(q.lat, q.lon));
    if (!S.gpxPts && S.lat != null && approxDist(S, q) < 40000) pts.push(tvXY(S.lat, S.lon));
    if (pts.length < 2) { const [x, y] = tvXY(q.lat, q.lon); pts.push([x - 6000, y - 6000], [x + 6000, y + 6000]); }
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const c = Math.cos(TV.th * D2R), s = Math.sin(TV.th * D2R); // cadrage dans le sens de la carte affichée
  for (const [x, y] of pts) { const u = x * c - y * s, v = x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const mu = (x0 + x1) / 2, mv = (y0 + y1) / 2; TV.cx = mu * c + mv * s; TV.cy = -mu * s + mv * c;
  TV.mpp = Math.max((x1 - x0) / Math.max(80, W - 110), (y1 - y0) / Math.max(80, H - 230), 4) * 1.06; tvClamp();
  TV.follow = false;
}
function tvCenterMe() {
  if (S.lat == null) return;
  [TV.cx, TV.cy] = tvXY(S.lat, S.lon); TV.follow = true;
  if (TV.mpp > 30) TV.mpp = 12;
}
// relief ombré, éclairé du nord-ouest et teinté selon l'altitude, refait quand la vue a bougé. Une case de calcul fait 2 pixels
// (3 en mode sobre), mais jamais moins de 90 m : le relief n'est pas plus fin, et l'image agrandie reste lisse au lieu de pixelisée.
function tvShade() {
  const [W0, H0] = tvSize(), dg = Math.hypot(W0, H0), W = (TV.rot ? dg : W0) + 2 * BV_TV_PAD, H = (TV.rot ? dg : H0) + 2 * BV_TV_PAD, g = Math.max((S.eco ? 3 : 2) * TV.mpp, 90), gw = Math.ceil(W * TV.mpp / g) + 2, gh = Math.ceil(H * TV.mpp / g) + 2;
  const ox = TV.cx - W / 2 * TV.mpp, oy = TV.cy + H / 2 * TV.mpp, E = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) E[j * gw + i] = DEM.get(...tvLL(ox + (i - 0.5) * g, oy - (j - 0.5) * g));
  const c = TV.img || (TV.img = document.createElement('canvas')); c.width = gw - 2; c.height = gh - 2;
  const cx = c.getContext('2d'), im = cx.createImageData(gw - 2, gh - 2), px = im.data;
  const z = 1.4, L = [-0.5, 0.5, 0.7071];
  let miss = 0;
  for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
    const k = j * gw + i, e = E[k], o = ((j - 1) * (gw - 2) + i - 1) * 4;
    if (!isFinite(e)) { miss++; px[o] = 24; px[o + 1] = 34; px[o + 2] = 48; px[o + 3] = 255; continue; }
    const df = (a, b) => (isFinite(a) ? a : e) - (isFinite(b) ? b : e);
    const dx = z * df(E[k + 1], E[k - 1]) / (2 * g), dy = z * df(E[k - gw], E[k + gw]) / (2 * g), n = Math.hypot(dx, dy, 1);
    const sh = Math.max(0, (-dx * L[0] - dy * L[1] + L[2]) / n), col = tvTint(e), f = 0.42 + 0.72 * sh;
    px[o] = Math.min(255, col[0] * f); px[o + 1] = Math.min(255, col[1] * f); px[o + 2] = Math.min(255, col[2] * f); px[o + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  // courbes de niveau sur une grille fine (2 ou 3 pixels) : tous les 50, 100 ou 200 m selon le zoom, une sur cinq plus marquée
  const st = S.eco ? 3 : 2, fw = Math.ceil(W / st) + 1, fh = Math.ceil(H / st) + 1, fg = st * TV.mpp, F = new Float32Array(fw * fh);
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) F[j * fw + i] = DEM.get(...tvLL(ox + (i + 0.5) * fg, oy - (j + 0.5) * fg));
  const iv = TV.mpp < 12 ? 50 : TV.mpp < 40 ? 100 : 200, cc = TV.ctr || (TV.ctr = document.createElement('canvas')); cc.width = fw - 1; cc.height = fh - 1;
  const ctx = cc.getContext('2d'), ci = ctx.createImageData(fw - 1, fh - 1), cp = ci.data;
  for (let j = 0; j < fh - 1; j++) for (let i = 0; i < fw - 1; i++) {
    const k = j * fw + i, e = F[k]; if (!isFinite(e)) continue;
    const b0 = Math.floor(e / iv), b1 = Math.floor(F[k + 1] / iv), b2 = Math.floor(F[k + fw] / iv);
    if (!(b1 !== b0 && isFinite(F[k + 1])) && !(b2 !== b0 && isFinite(F[k + fw]))) continue;
    const top = Math.max(b0, isFinite(F[k + 1]) ? b1 : b0, isFinite(F[k + fw]) ? b2 : b0), o = (j * (fw - 1) + i) * 4;
    cp[o] = 40; cp[o + 1] = 30; cp[o + 2] = 18; cp[o + 3] = top % 5 ? 70 : 150;
  }
  ctx.putImageData(ci, 0, 0);
  TV.noDem = miss > (gw - 2) * (gh - 2) / 2; TV.imgAt = { cx: TV.cx, cy: TV.cy, mpp: TV.mpp, ox, oy, g, fg, rot: TV.rot, W0, H0 }; TV.imgTiles = DEM.tiles.size;
}
function drawTop() {
  const cv = $('#tvMap'), [W, H] = tvSize(), r = devicePixelRatio || 1;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); TV.imgAt = null; }
  if (TV.follow && S.lat != null) [TV.cx, TV.cy] = tvXY(S.lat, S.lon);
  if (TV.rot && S.started) { const d = ((planHeading() - TV.th) % 360 + 540) % 360 - 180; TV.th = (TV.th + d * 0.35 + 360) % 360; } else TV.th = 0; // cap lissé
  const a = TV.imgAt, now = performance.now(), lim = BV_TV_PAD * 0.9 * TV.mpp;
  const moved = !a || Math.abs(a.cx - TV.cx) > lim || Math.abs(a.cy - TV.cy) > lim || a.mpp !== TV.mpp || a.rot !== TV.rot || a.W0 !== W || a.H0 !== H || TV.imgTiles !== DEM.tiles.size;
  if (moved && (!a || now - TV.shadeT > 160)) { tvShade(); TV.shadeT = performance.now(); }
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0);
  c.fillStyle = '#182230'; c.fillRect(0, 0, W, H);
  const b = TV.imgAt; // relief déjà calculé, déplacé et mis à l'échelle de la vue en cours en attendant le prochain calcul
  if (b) {
    const k = b.g / TV.mpp, kf = b.fg / TV.mpp, sx = (b.ox - TV.cx) / TV.mpp, sy = (TV.cy - b.oy) / TV.mpp;
    c.save(); c.translate(W / 2, H / 2); c.rotate(-TV.th * D2R); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(TV.img, sx, sy, TV.img.width * k, TV.img.height * k); c.drawImage(TV.ctr, sx, sy, TV.ctr.width * kf, TV.ctr.height * kf); c.restore();
  }
  if (TV.seen) drawSeen(c, W, H);
  // sommets : les plus hauts d'abord, sans chevauchement des noms
  TV.pk = [];
  const boxes = [], free = (x, y, w, h) => { if (boxes.some(q => x < q[0] + q[2] && q[0] < x + w && y < q[1] + q[3] && q[1] < y + h)) return false; boxes.push([x, y, w, h]); return true; };
  c.font = '600 11.5px system-ui,sans-serif'; c.textAlign = 'left'; c.lineJoin = 'round';
  const pk = [...S.peaks.values()].filter(p => p.name && p.lat != null).map(p => ({ p, s: tvScr(...tvXY(p.lat, p.lon)) })).filter(q => q.s[0] > -20 && q.s[0] < W + 20 && q.s[1] > -20 && q.s[1] < H + 20).sort((u, v) => (TV.seen ? (v.p.id === TV.seen.p.id) - (u.p.id === TV.seen.p.id) : 0) || (v.p.ele || 0) - (u.p.ele || 0)).slice(0, 60);
  let nPk = 0;
  for (const { p, s: [x, y] } of pk) {
    const t = p.name + (p.ele ? ' ' + fmtM(p.ele) + ' m' : ''), w = c.measureText(t).width;
    if (!free(x - 7, y - 8, w + 18, 16)) continue;
    TV.pk.push({ p, x, y, w });
    c.fillStyle = TV.seen && TV.seen.p.id === p.id ? '#7ee0a0' : '#0c1624'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5.5, y + 4); c.lineTo(x - 5.5, y + 4); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 3.5; c.strokeStyle = 'rgba(12,22,36,.8)'; c.strokeText(t, x + 9, y + 4); c.fillStyle = '#fff'; c.fillText(t, x + 9, y + 4);
    if (++nPk >= 25) break;
  }
  // refuges : petite maison brune et nom en italique, entre les sommets
  c.font = 'italic 600 11px system-ui,sans-serif';
  const hu = [...S.huts.values()].filter(h => h.lat != null).map(h => ({ h, s: tvScr(...tvXY(h.lat, h.lon)) })).filter(q => q.s[0] > -20 && q.s[0] < W + 20 && q.s[1] > -20 && q.s[1] < H + 20).slice(0, 80);
  let nHu = 0;
  for (const { h, s: [x, y] } of hu) {
    const t = (h.name || 'Refuge') + (isFinite(h.ele) && h.ele > 0 ? ' ' + fmtM(h.ele) + ' m' : ''), w = c.measureText(t).width;
    const lab = free(x - 7, y - 8, w + 20, 16); // sans place pour le nom (sommet tout proche) : la maison seule
    if (!lab && !free(x - 7, y - 8, 14, 15)) continue;
    c.fillStyle = '#a0522d'; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x - 6, y - 1); c.lineTo(x, y - 7); c.lineTo(x + 6, y - 1); c.lineTo(x + 5, y - 1); c.lineTo(x + 5, y + 5); c.lineTo(x - 5, y + 5); c.lineTo(x - 5, y - 1); c.closePath(); c.fill(); c.stroke();
    if (lab) { c.lineWidth = 3.5; c.strokeStyle = 'rgba(12,22,36,.8)'; c.strokeText(t, x + 10, y + 4); c.fillStyle = '#ffe0c2'; c.fillText(t, x + 10, y + 4); }
    if (++nHu >= 20) break;
  }
  // tracé : partie déjà parcourue en blanc, le reste en jaune, flèches de sens
  const here = gpxHere(), on = here && here.d <= 250, i0 = on ? here.i : 0;
  if (S.gpxPts) {
  const P = S.gpxPts.map(p => tvScr(...tvXY(p.lat, p.lon)));
  const line = (i, j, col, w) => { c.beginPath(); for (let k = i; k <= j; k++) c[k > i ? 'lineTo' : 'moveTo'](P[k][0], P[k][1]); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  c.lineCap = 'round';
  line(0, P.length - 1, 'rgba(12,22,36,.75)', 7.5);
  if (i0 > 0) line(0, i0, 'rgba(255,255,255,.75)', 3.5);
  line(i0, P.length - 1, '#ffc857', 4);
  if (TV.seen) { // parties du tracé d'où l'on voit le sommet choisi
    const sv = TV.seen.trk; c.beginPath();
    for (let k = 1; k < P.length; k++) if (sv[k] && sv[k - 1]) { c.moveTo(P[k - 1][0], P[k - 1][1]); c.lineTo(P[k][0], P[k][1]); }
    c.strokeStyle = '#7ee0a0'; c.lineWidth = 5; c.stroke();
  }
  let acc = 0;
  for (let k = 1; k < P.length; k++) {
    const dx = P[k][0] - P[k - 1][0], dy = P[k][1] - P[k - 1][1], l = Math.hypot(dx, dy); acc += l;
    if (acc < 90 || l < 0.5) continue;
    acc = 0; const t = Math.atan2(dy, dx), [x, y] = P[k];
    c.save(); c.translate(x, y); c.rotate(t); c.strokeStyle = '#0c1624'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, -4); c.lineTo(1, 0); c.lineTo(-4, 4); c.stroke(); c.restore();
  }
  // belvédères : œil vert et nombre de sommets visibles
  if (S.gpxBelv) for (const t of S.gpxBelv.tops) {
    const [x, y] = P[t.i], txt = t.vis.length + ' sommets';
    c.fillStyle = 'rgba(12,22,36,.9)'; c.strokeStyle = '#7ee0a0'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 11, 6.5, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#7ee0a0'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
    c.font = '700 11.5px system-ui,sans-serif'; const w = c.measureText(txt).width;
    c.fillStyle = 'rgba(12,22,36,.82)'; c.beginPath(); c.roundRect(x - w / 2 - 6, y - 29, w + 12, 18, 9); c.fill(); c.fillStyle = '#7ee0a0'; c.textAlign = 'center'; c.fillText(txt, x, y - 16); c.textAlign = 'left';
  }
  const g0 = S.gpxPts[0], g1 = S.gpxPts[S.gpxPts.length - 1], loop = approxDist(g0, g1) < 60;
  const mark = ([x, y], col, txt) => {
    c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.stroke();
    c.font = '600 12px system-ui,sans-serif'; const w = c.measureText(txt).width;
    c.fillStyle = 'rgba(12,22,36,.82)'; c.beginPath(); c.roundRect(x + 12, y - 10, w + 12, 20, 10); c.fill(); c.fillStyle = '#fff'; c.fillText(txt, x + 18, y + 4);
  };
  if (!loop) mark(P[P.length - 1], '#ff6b5e', 'Arrivée');
  mark(P[0], '#4cc38a', loop ? 'Départ et arrivée' : 'Départ');
  }
  // repères
  for (const m of S.marks) {
    const [x, y] = tvScr(...tvXY(m.lat, m.lon)); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    const [, col] = BV_MK[m.kind] || BV_MK.other;
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 6, y - 8); c.lineTo(x, y); c.lineTo(x + 6, y - 8); c.fill();
    drawMkPin(c, m.kind, x, y - 17, 13, false);
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(12,22,36,.8)'; c.strokeText(m.name, x + 16, y - 13); c.fillText(m.name, x + 16, y - 13);
  }
  if (TV.place) { const x = W / 2, y = H / 2; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 14, 0, 7); c.moveTo(x - 24, y); c.lineTo(x - 6, y); c.moveTo(x + 6, y); c.lineTo(x + 24, y); c.moveTo(x, y - 24); c.lineTo(x, y - 6); c.moveTo(x, y + 6); c.lineTo(x, y + 24); c.stroke(); }
  // ta position : précision du GPS, direction du téléphone, point bleu
  if (S.lat != null) {
    const [x, y] = tvScr(...tvXY(S.lat, S.lon));
    if (S.gpsAcc && S.gpsAcc / TV.mpp > 10) { c.fillStyle = 'rgba(90,170,255,.16)'; c.beginPath(); c.arc(x, y, S.gpsAcc / TV.mpp, 0, 7); c.fill(); }
    const h = (planHeading() - TV.th - 90) * D2R; // cône : vers le haut quand la carte suit ta direction
    const gr = c.createRadialGradient(x, y, 4, x, y, 58); gr.addColorStop(0, 'rgba(90,170,255,.75)'); gr.addColorStop(1, 'rgba(90,170,255,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 58, h - 0.45, h + 0.45); c.closePath(); c.fill();
    c.fillStyle = '#2f8cff'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.stroke();
  }
  if (TV.noDem) { // relief absent (zone jamais téléchargée) : on dit comment l'avoir
    const t = 'Relief pas encore téléchargé ici', t2 = 'Tracé GPX › Télécharger les données du tracé';
    c.font = '600 13px system-ui,sans-serif'; c.textAlign = 'center'; const w = Math.max(c.measureText(t).width, c.measureText(t2).width) + 28, y = H - 150;
    c.fillStyle = 'rgba(12,22,36,.85)'; c.beginPath(); c.roundRect(W / 2 - w / 2, y - 22, w, 48, 14); c.fill();
    c.fillStyle = '#ffe3a3'; c.fillText(t, W / 2, y - 3); c.font = '12px system-ui,sans-serif'; c.fillStyle = '#fff'; c.fillText(t2, W / 2, y + 15); c.textAlign = 'left';
  }
  // échelle
  const m = [20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000].filter(v => v / TV.mpp <= 110).pop() || 20;
  $('#tvScBar').style.width = Math.round(m / TV.mpp) + 'px'; $('#tvScTxt').textContent = m >= 1000 ? fmtKm(m).replace(/,0$/, '') + ' km' : m + ' m';
  const D = S.gpxProf ? S.gpxProf.d[S.gpxProf.d.length - 1] : 0;
  $('#tvName').textContent = TV.seen ? 'D’où voit-on ' + TV.seen.p.name.split(' / ')[0] + ' ?' : S.gpxName || 'Tracé GPX';
  $('#tvSeenX').hidden = !TV.seen; $('#tvSeenInfo').hidden = !TV.seen; if (TV.seen) $('#tvSeenInfo').textContent = TV.seen.info;
  $('#tvInfo').textContent = TV.seen ? '' : on && S.gpxProf ? `${fmtKm(S.gpxProf.d[i0])} / ${fmtKm(D)} km` : here ? `à ${km(here.d)} du tracé` : D ? `${fmtKm(D)} km` : '';
  $('#tvNArr').style.transform = `rotate(${-TV.th}deg)`; $('#tvN').classList.toggle('sel', TV.rot); $('#tvN').setAttribute('aria-pressed', String(TV.rot));
  $('#tvN').setAttribute('aria-label', TV.rot ? 'Carte tournée selon ta direction : toucher pour remettre le nord en haut' : 'Nord en haut : toucher pour tourner la carte selon ta direction');
  $('#tvMap').setAttribute('aria-label', TV.rot ? 'Carte du tracé vue de haut, ta direction en haut' : 'Carte du tracé vue de haut, nord en haut');
  $('#tvMe').classList.toggle('sel', TV.follow); $('#tvMe').setAttribute('aria-pressed', String(TV.follow)); $('#tvMe').disabled = S.lat == null;
}
function openTop(seenPeak) {
  TV.seen = null;
  if (!S.gpxPts && !seenPeak) return;
  $('#gpxPanel').hidden = true; $('#topView').hidden = false; if (typeof closeB3 === 'function') closeB3();
  const p = S.gpxPts ? S.gpxPts[0] : seenPeak; TV.ref = { lat: p.lat, lon: p.lon };
  if (seenPeak) setSeen(seenPeak); TV.imgAt = null; TV.th = TV.rot && S.started ? planHeading() : 0;
  tvFit(); drawTop();
}
function closeTop() { $('#topView').hidden = true; TV.seen = null; TV.place = false; $('#tvPlace').hidden = true; }
/* ---------- d'où voit-on ce sommet ? ---------- */
// Visibilité réciproque : depuis le sommet, on part dans 720 directions jusqu'à 50 km ; un endroit voit le sommet si,
// vu du sommet, il dépasse (yeux à 1,7 m) tout le relief entre les deux. Même tolérance (0,3°) que la vue caméra.
const BV_VS = { NA: 720, NS: 500, ST: 100 };
function viewshed(p) {
  const { NA, NS, ST } = BV_VS, vis = new Int8Array(NA * NS), cos0 = Math.cos(p.lat * D2R), top = p.ele;
  for (let a = 0; a < NA; a++) {
    // comme la vue caméra, on ignore le relief à moins de 150 m du sommet et de l'endroit qui regarde (décalage de 2 pas)
    const az = a * 2 * Math.PI / NA, sa = Math.sin(az), ca = Math.cos(az); let best = -Infinity, s1 = -Infinity, s2 = -Infinity;
    for (let k = 0; k < NS; k++) {
      const r = (k + 1) * ST, h = DEM.get(p.lat + ca * r / RE / D2R, p.lon + sa * r / (RE * cos0) / D2R);
      best = Math.max(best, s2); s2 = s1;
      if (!isFinite(h)) { vis[a * NS + k] = -1; s1 = -Infinity; continue; }
      const cv = r * r / (2 * RE) * 0.87;
      vis[a * NS + k] = (h + 1.7 - top - cv) / r >= best - 0.005 ? 1 : 0;
      s1 = r > 150 ? (h - top - cv) / r : -Infinity;
    }
  }
  return vis;
}
// 1 visible, 0 caché, -1 inconnu (hors relief ou au-delà de 50 km)
function seenAt(lat, lon) {
  const V = TV.seen, p = V.p, dy = (lat - p.lat) * D2R * RE, dx = (lon - p.lon) * D2R * RE * Math.cos(p.lat * D2R), r = Math.hypot(dx, dy);
  if (r < BV_VS.ST) return 1;
  const k = Math.round(r / BV_VS.ST) - 1; if (k >= BV_VS.NS) return -1;
  const a = ((Math.round(Math.atan2(dx, dy) / (2 * Math.PI) * BV_VS.NA) % BV_VS.NA) + BV_VS.NA) % BV_VS.NA;
  return V.vis[a * BV_VS.NS + k];
}
function setSeen(p) {
  const t0 = performance.now();
  TV.seen = { p, vis: viewshed(p) };
  // ta position et le tracé : calcul exact, le même que la vue caméra (la carte en couleur, elle, est au pas de 100 m)
  const V = TV.seen, me = S.lat != null && S.h0 != null ? +seesPeak(S.lat, S.lon, S.h0, p) : -1, parts = [];
  if (S.gpxPts && S.gpxProf) {
    const d = S.gpxProf.d, e = S.gpxProf.e; let last = -1e9, cur = false;
    V.trk = S.gpxPts.map((q, i) => { if (d[i] - last >= 60 || i === d.length - 1) { last = d[i]; cur = seesPeak(q.lat, q.lon, e[i] + 1.7, p); } return cur; });
  } else if (S.gpxPts) V.trk = S.gpxPts.map(q => seenAt(q.lat, q.lon) === 1);
  V.ms = performance.now() - t0;
  if (S.gpxPts) {
    const d = S.gpxProf ? S.gpxProf.d : null; let len = 0;
    if (d) for (let i = 1; i < d.length; i++) if (V.trk[i] && V.trk[i - 1]) len += d[i] - d[i - 1];
    if (d) parts.push(`${Math.round(100 * len / (d[d.length - 1] || 1))} % du tracé`);
  }
  if (me >= 0) parts.push(me ? 'visible d’ici' : 'caché d’ici');
  V.info = ['en vert : d’où on le voit', ...parts].join(' · ');
}
function drawSeen(c, W, H) {
  const g = 4, cw = Math.ceil(W / g), ch = Math.ceil(H / g), V = TV.seen;
  const cv = V.cv || (V.cv = document.createElement('canvas')); cv.width = cw; cv.height = ch;
  const x = cv.getContext('2d'), im = x.createImageData(cw, ch), px = im.data;
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const [vx, vy] = tvVec((i + 0.5) * g - W / 2, (j + 0.5) * g - H / 2), [la, lo] = tvLL(TV.cx + vx, TV.cy + vy), s = seenAt(la, lo), o = (j * cw + i) * 4;
    if (s === 1) { px[o] = 90; px[o + 1] = 235; px[o + 2] = 150; px[o + 3] = 85; } else if (s === 0) { px[o] = 8; px[o + 1] = 14; px[o + 2] = 26; px[o + 3] = 80; }
  }
  x.putImageData(im, 0, 0);
  c.save(); c.imageSmoothingEnabled = true; c.drawImage(cv, 0, 0, cw * g, ch * g); c.restore();
}
$('#tvSeenX').onclick = () => { TV.seen = null; if (!S.gpxPts) closeTop(); else drawTop(); };
$('#pkSeen').onclick = () => { const q = sheetPeak && bvPoint(sheetPeak.key); if (!q) return; $('#peakSheet').hidden = true; closeCoupe(); openTop(q); };
$('#gpTop').onclick = () => openTop(); $('#tvBack').onclick = closeTop;
const tvZoom = (f, sx, sy) => { // zoom autour d'un point de l'écran (le centre par défaut)
  const [W, H] = tvSize(); if (sx == null) { sx = W / 2; sy = H / 2; }
  const [vx, vy] = tvVec(sx - W / 2, sy - H / 2), x = TV.cx + vx, y = TV.cy + vy;
  TV.mpp /= f; tvClamp(); if (TV.follow) return drawTop();
  const [ux, uy] = tvVec(sx - W / 2, sy - H / 2); TV.cx = x - ux; TV.cy = y - uy; drawTop();
};
$('#tvPlus').onclick = () => tvZoom(1.6); $('#tvMinus').onclick = () => tvZoom(1 / 1.6);
$('#tvMe').onclick = () => { tvCenterMe(); drawTop(); };
// boussole de la carte : nord en haut ↔ ta direction en haut (choix gardé) ; en tournant, la carte se centre sur toi et te suit
$('#tvN').onclick = () => { TV.rot = !TV.rot; lsSet('bv.tvRot', TV.rot ? '1' : '0'); if (TV.rot && S.lat != null) tvCenterMe(); drawTop(); }; $('#tvAll').onclick = () => { tvFit(); drawTop(); };
// un doigt : déplacer la carte (et ne plus te suivre) ; deux doigts : zoomer
const tvMap = $('#tvMap');
tvMap.addEventListener('pointerdown', e => { TV.tap = TV.ptr.size ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; tvMap.setPointerCapture(e.pointerId); TV.ptr.set(e.pointerId, [e.clientX, e.clientY]); TV.pinch = null; });
tvMap.addEventListener('pointermove', e => {
  const o = TV.ptr.get(e.pointerId); if (!o) return;
  if (TV.ptr.size === 1) { TV.follow = false; const [vx, vy] = tvVec(e.clientX - o[0], e.clientY - o[1]); TV.cx -= vx; TV.cy -= vy; TV.ptr.set(e.pointerId, [e.clientX, e.clientY]); drawTop(); return; }
  TV.ptr.set(e.pointerId, [e.clientX, e.clientY]);
  const [a, b] = [...TV.ptr.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  if (TV.pinch && dd > 10) { TV.follow = false; const [vx, vy] = tvVec(mx - TV.pinch.mx, my - TV.pinch.my); TV.cx -= vx; TV.cy -= vy; tvZoom(dd / TV.pinch.d, mx, my); }
  TV.pinch = { d: dd, mx, my };
});
const tvUp = e => {
  TV.ptr.delete(e.pointerId); TV.pinch = null;
  const t = TV.tap; TV.tap = null;
  if (e.type !== 'pointerup' || !t || performance.now() - t.t > 450 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) return;
  const r = tvMap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const hit = (TV.pk || []).find(q => x > q.x - 14 && x < q.x + q.w + 14 && y > q.y - 14 && y < q.y + 12);
  if (hit && (!TV.seen || TV.seen.p.id !== hit.p.id)) { setSeen(hit.p); drawTop(); }
};
tvMap.addEventListener('pointerup', tvUp); tvMap.addEventListener('pointercancel', tvUp);
tvMap.addEventListener('wheel', e => { e.preventDefault(); tvZoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY); }, { passive: false });

/* ---------- carte postale + album ---------- */
const card = { bw: false, names: true, pano: false, blob: null, snap: null };
function toGray(ctx, W, H) {
  const im = ctx.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = g; }
  ctx.putImageData(im, 0, 0);
}
function takeSnapshot() {
  const src = frameSrc(); if (!src) return null;
  const cv = document.createElement('canvas'); cv.width = src.w; cv.height = src.h;
  const sx = cv.getContext('2d');
  if (S.front && !S.demo) { sx.translate(src.w, 0); sx.scale(-1, 1); }
  sx.drawImage(src.el, 0, 0, src.w, src.h);
  const B = S.basis, c = S.manYaw + S.autoYaw + S.iosYaw;
  return {
    cv, w: src.w, h: src.h, aspect: innerHeight / innerWidth, h0: S.h0, lat: S.lat, lon: S.lon,
    near: S.nearPlace ? S.nearPlace.name : null,
    heading: Math.round(((Math.atan2(B.f[0], B.f[1]) / D2R + c + (S.front ? 180 : 0)) + 720) % 360),
    over: { basis: { r: B.r.slice(), u: B.u.slice(), f: B.f.slice() }, c, p: S.manPitch + S.autoPitch, dims: { w: src.w, h: src.h }, fov: 2 * Math.atan(Math.tan(S.fov * D2R / 2) / S.hwZoom) / D2R, front: S.front, at: S.sunAt || new Date() }
  };
}
function composePano(cv, sn) {
  const Wc = 2400, pad = 54, foot = 190, Wp = Wc - pad * 2, Hp = 760, prof = S.prof;
  cv.width = Wc; cv.height = Hp + pad + foot;
  const c = cv.getContext('2d');
  c.fillStyle = '#fafaf8'; c.fillRect(0, 0, cv.width, cv.height);
  const ink = card.bw ? '#111' : '#1b2a41', tint = card.bw ? '#e9e9e6' : '#dfe6ef';
  const az0 = ((sn.heading - 180) % 360 + 360) % 360; // le cap de la prise de vue est au centre
  const rel = az => ((az - az0) % 360 + 360) % 360;
  let lo = 90, hi = -90; if (prof) for (let i = 0; i < N; i++) { lo = Math.min(lo, prof[i]); hi = Math.max(hi, prof[i]); }
  if (!prof) { lo = -2; hi = 8; }
  const top = hi + (hi - lo) * 0.55 + 1, bot = lo - 1.2, ppd = (Hp - 70) / (top - bot);
  const X = az => pad + rel(az) / 360 * Wp, Y = el => pad + 20 + (top - el) * ppd;
  c.save(); c.beginPath(); c.rect(pad, pad, Wp, Hp); c.clip();
  if (!card.bw) { c.fillStyle = '#f1f3f6'; c.fillRect(pad, pad, Wp, Hp); }
  c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1.5;
  for (let a = 0; a < 360; a += 15) { const x = X(a); c.beginPath(); c.moveTo(x, pad); c.lineTo(x, pad + Hp); c.stroke(); }
  if (prof) {
    const i0 = Math.round(az0 / 360 * N);
    c.beginPath(); c.moveTo(pad, pad + Hp);
    for (let k = 0; k <= N; k++) { const i = (i0 + k) % N; c.lineTo(pad + k / N * Wp, Y(prof[i])); }
    c.lineTo(pad + Wp, pad + Hp); c.closePath(); c.fillStyle = tint; c.fill();
    c.beginPath(); for (let k = 0; k <= N; k++) { const i = (i0 + k) % N, x = pad + k / N * Wp, y = Y(prof[i]); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
    c.strokeStyle = ink; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
  }
  c.textAlign = 'center';
  const card8 = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  for (let a = 0; a < 360; a += 15) {
    const x = X(a); if (x < pad + 30 || x > pad + Wp - 30) continue;
    if (a % 45 === 0) { c.fillStyle = ink; c.font = '600 28px system-ui,sans-serif'; c.fillText(card8[a / 45], x, pad + Hp - 16); }
    else { c.fillStyle = '#666'; c.font = '22px system-ui,sans-serif'; c.fillText(a + '°', x, pad + Hp - 16); }
  }
  if (card.names) {
    const boxes = []; let placed = 0;
    for (const p of S.vis) {
      if (placed >= 30) break;
      const x = X(p.az), y = Y(p.ang);
      c.font = '600 27px system-ui,sans-serif';
      const w = Math.max(c.measureText(p.name).width, 190) + 10, bx = Math.min(Math.max(x, pad + w / 2 + 4), pad + Wp - w / 2 - 4);
      let spot = null;
      for (let lv = 0; lv < 6 && !spot; lv++) {
        const yb = y - 22 - lv * 62, box = [bx - w / 2, yb - 56, bx + w / 2, yb + 8];
        if (box[1] < pad + 4) break;
        if (!boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) spot = { yb, box };
      }
      if (!spot) continue;
      boxes.push(spot.box); placed++;
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, spot.yb + 8); c.stroke();
      c.fillStyle = ink; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill();
      c.lineJoin = 'round'; c.strokeStyle = 'rgba(250,250,248,.92)'; c.lineWidth = 8;
      c.font = '600 27px system-ui,sans-serif'; c.strokeText(p.name, bx, spot.yb - 26); c.fillStyle = ink; c.fillText(p.name, bx, spot.yb - 26);
      c.font = '23px system-ui,sans-serif'; c.strokeText(`${Math.round(p.ele).toLocaleString('fr-FR')} m · ${(p.d / 1000).toFixed(p.d < 10000 ? 1 : 0)} km`, bx, spot.yb);
      c.fillStyle = '#555'; c.fillText(`${Math.round(p.ele).toLocaleString('fr-FR')} m · ${(p.d / 1000).toFixed(p.d < 10000 ? 1 : 0)} km`, bx, spot.yb);
    }
  }
  c.restore();
  c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(pad, pad, Wp, Hp);
  const place = $('#placeIn').value.trim() || sn.place || (sn.near ? 'Près de ' + sn.near : 'CimeAvue');
  const date = (sn.date || new Date()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  c.fillStyle = '#222'; c.textBaseline = 'alphabetic';
  c.font = '600 44px system-ui,sans-serif'; c.textAlign = 'left'; c.fillText(place, pad + 6, Hp + pad + 78);
  c.font = '34px system-ui,sans-serif'; c.fillStyle = '#555'; c.fillText('Panorama 360°', pad + 6, Hp + pad + 130);
  c.textAlign = 'right'; c.fillStyle = '#222'; c.font = '600 38px system-ui,sans-serif'; c.fillText(`${Math.round(sn.h0 || 0).toLocaleString('fr-FR')} m`, cv.width - pad - 6, Hp + pad + 78);
  c.font = '34px system-ui,sans-serif'; c.fillStyle = '#555'; c.fillText(date, cv.width - pad - 6, Hp + pad + 130);
  return true;
}
function composeCard(cv) {
  const sn = card.snap; if (!sn) return false;
  if (card.pano) return composePano(cv, sn);
  const Wi = sn.aspect < 1 ? 1620 : 1080, Hp = Math.round(Wi * sn.aspect), pad = 54, foot = 190;
  // photo importée : si un sommet est trop près du haut pour que son nom tienne, le ciel est prolongé au-dessus de la photo
  let band = 0, over = sn.over;
  if (sn.photo) {
    const u = Math.min(Wi, Hp) / 390, f = (Math.max(Wi, Hp) / 2) / Math.tan(sn.over.fov * D2R / 2), pr = projector(Wi, Hp, Object.assign({}, sn.over, { f }));
    let top = Infinity;
    if (card.names) for (const p of [...S.vis.slice(0, 14), ...(S.showHidden ? S.hid.slice(0, 4) : []), ...S.markVis]) { const q = pr.P(p.az, Math.min(p.ang, Math.max(phHz(p.az, sn.over.prof), p.ang - 1.5))); if (q && q[0] > 0 && q[0] < Wi && q[1] > -Hp * 0.05 && q[1] < Hp) top = Math.min(top, q[1]); }
    band = top < 112 * u ? Math.round(Math.min(Hp * 0.3, 112 * u - top)) : 0;
    over = Object.assign({}, sn.over, { f });
  }
  const Hi = Hp + band;
  const img = document.createElement('canvas'); img.width = Wi; img.height = Hi;
  const ic = img.getContext('2d', { willReadFrequently: true });
  if (band) { ic.drawImage(sn.cv, 0, 0, sn.w, 2, 0, 0, Wi, band); ic.drawImage(sn.cv, 0, band, Wi, Hp); }
  else drawCover(ic, sn.cv, sn.w, sn.h, Wi, Hi);
  if (card.bw) toGray(ic, Wi, Hi);
  const dro = () => drawOverlay(ic, Wi, Hp + 2 * band, { u: sn.photo ? Math.min(Wi, Hp) / 390 : undefined, mono: card.bw, names: card.names, gpx: S.showGpx && !sn.photo, sun: sn.photo ? false : undefined, lw: 1.3, over });
  if (sn.photo) phWith(sn.over.prof, null, dro); else dro();
  cv.width = Wi + pad * 2; cv.height = Hi + pad + foot;
  const c = cv.getContext('2d');
  c.fillStyle = '#fafaf8'; c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(img, pad, pad);
  const place = $('#placeIn').value.trim() || sn.place || (sn.near ? 'Près de ' + sn.near : sn.lat == null ? 'CimeAvue' : `${Math.abs(sn.lat).toFixed(3)}° ${sn.lat >= 0 ? 'N' : 'S'} · ${Math.abs(sn.lon).toFixed(3)}° ${sn.lon >= 0 ? 'E' : 'O'}`);
  const date = (sn.date || new Date()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  c.fillStyle = '#222'; c.textBaseline = 'alphabetic';
  c.font = '600 44px system-ui,sans-serif'; c.textAlign = 'left'; c.fillText(place, pad + 6, Hi + pad + 78);
  c.font = '34px system-ui,sans-serif'; c.fillStyle = '#555'; c.fillText(`Cap ${sn.heading}°`, pad + 6, Hi + pad + 130);
  c.textAlign = 'right'; c.fillStyle = '#222'; c.font = '600 38px system-ui,sans-serif'; c.fillText(`${Math.round(sn.h0 || 0).toLocaleString('fr-FR')} m`, cv.width - pad - 6, Hi + pad + 78);
  c.font = '34px system-ui,sans-serif'; c.fillStyle = '#555'; c.fillText(date, cv.width - pad - 6, Hi + pad + 130);
  return true;
}
function refreshCard() {
  const cv = $('#cardPrev');
  if (composeCard(cv)) cv.toBlob(b => { card.blob = b; }, 'image/jpeg', 0.92);
}
function setOpt(id, key, on) { card[key] = on; const b = $(id); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); }
$('#shutter').onclick = () => {
  const sn = takeSnapshot(); if (!sn) return;
  card.snap = sn; S.frozen = true;
  if (!S.demo) { try { $('#cam').pause(); } catch (e) {} }
  $('#sheetMsg').textContent = ''; $('#placeIn').placeholder = sn.near ? 'Lieu (par défaut : près de ' + sn.near + ')' : 'Lieu (facultatif)';
  $('#sheet').hidden = false; refreshCard();
};
$('#optBw').onclick = () => { setOpt('#optBw', 'bw', !card.bw); refreshCard(); };
$('#optPano').onclick = () => { setOpt('#optPano', 'pano', !card.pano); refreshCard(); };
$('#optNames').onclick = () => { setOpt('#optNames', 'names', !card.names); refreshCard(); };
$('#placeIn').oninput = () => refreshCard();
$('#closeSheet').onclick = () => { $('#sheet').hidden = true; card.snap = null; if (PH.on) return; S.frozen = false; if (!S.demo) { try { $('#cam').play(); } catch (e) {} } };
async function shareBlob(b, name) {
  const f = new File([b], name, { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'CimeAvue' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#shareBtn').onclick = () => { if (card.blob) shareBlob(card.blob, 'cimeavue-' + Date.now() + '.jpg'); };
$('#saveBtn').onclick = async () => {
  if (!card.blob) return;
  try { await idbPut({ blob: card.blob, ts: Date.now(), place: $('#placeIn').value.trim() }); $('#sheetMsg').textContent = 'Ajoutée à l\'album.'; } catch (e) { $('#sheetMsg').textContent = 'Album indisponible : ' + e.message; }
};
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('belvedere', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('cards', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(v) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction('cards', 'readwrite'); t.objectStore('cards').add(v); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbAll() { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction('cards').objectStore('cards').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function idbDel(id) { const d = await idb(); return new Promise(res => { const t = d.transaction('cards', 'readwrite'); t.objectStore('cards').delete(id); t.oncomplete = res; }); }
async function openAlbum() {
  const g = $('#grid'); g.textContent = ''; $('#album').hidden = false;
  let items = [];
  try { items = (await idbAll()).reverse(); } catch (e) {}
  if (!items.length) { g.textContent = 'Aucune carte postale pour l\'instant.'; return; }
  for (const it of items) {
    const fig = document.createElement('figure'), im = new Image(), row = document.createElement('div');
    im.src = URL.createObjectURL(it.blob); im.alt = 'Carte postale ' + new Date(it.ts).toLocaleDateString('fr-FR');
    row.className = 'row';
    const sh = document.createElement('button'); sh.className = 'btn'; sh.textContent = 'Partager'; sh.onclick = () => shareBlob(it.blob, 'cimeavue-' + it.ts + '.jpg');
    const de = document.createElement('button'); de.className = 'btn'; de.textContent = 'Supprimer'; de.onclick = async () => { await idbDel(it.id); openAlbum(); };
    row.append(sh, de); fig.append(im, row); g.append(fig);
  }
}
$('#albumBtn').onclick = openAlbum; $('#closeAlbum').onclick = () => { $('#album').hidden = true; };

/* ---------- suivi d'un sommet ---------- */
function trackTarget() {
  const k = S.track; if (!k) return null;
  const t = S.vis.find(p => p.key === k) || S.hid.find(p => p.key === k) || S.markVis.find(p => p.key === k) || S.visPoi.find(p => p.key === k);
  if (t) return t;
  const q = S.peaks.get(k); if (!q || S.lat == null) return null;
  const b = bearing(q.lat, q.lon);
  return { key: k, name: q.name, ele: q.ele, az: b.az, d: b.d, ang: Math.atan2(q.ele - S.h0 - b.d * b.d / (2 * RE) * 0.87, b.d) / D2R };
}
function drawTrack(ctx, W, H, u, pr, o, boxes = []) {
  const t = trackTarget(); S.trackInfo = null;
  if (!t) return;
  const d = pr.D(t.az, t.ang), off = Math.acos(Math.max(-1, Math.min(1, d[2]))) / D2R;
  const pt = d[2] > 0.05 ? [W / 2 + pr.f * d[0] / d[2], H / 2 - pr.f * d[1] / d[2]] : null;
  const acc = '#ffc857';
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  if (pt && pt[0] > 20 * u && pt[0] < W - 20 * u && pt[1] > 70 * u && pt[1] < H - 60 * u) {
    S.trackInfo = { on: true, off, name: t.name, arrow: true };
    ctx.strokeStyle = acc; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.arc(pt[0], pt[1], 15 * u, 0, 7); ctx.stroke();
    // la flèche reste affichée même quand l'objet suivi est dans la vue : elle pointe sur lui depuis le dessous du cercle (le nom du sommet reste lisible au-dessus)
    ctx.save(); ctx.translate(pt[0], pt[1] + 36 * u); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = acc; ctx.strokeStyle = 'rgba(8,20,36,.8)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(16 * u, 0); ctx.lineTo(-10 * u, -13 * u); ctx.lineTo(-4 * u, 0); ctx.lineTo(-10 * u, 13 * u); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore(); boxes.push([pt[0] - 14 * u, pt[1] + 18 * u, pt[0] + 14 * u, pt[1] + 48 * u]);
    ctx.font = `600 ${11 * u}px system-ui,sans-serif`; ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.7)';
    const st = 'Suivi : ' + t.name, sw = ctx.measureText(st).width + 8 * u, sdy = bvSpot(boxes, pt[0], sw, pt[1] + 53 * u, pt[1] + 68 * u, [0, 16 * u, 32 * u], u, H) ?? 0;
    ctx.strokeText(st, pt[0], pt[1] + 64 * u + sdy); ctx.fillStyle = acc; ctx.fillText(st, pt[0], pt[1] + 64 * u + sdy);
    o.hits.push({ box: [pt[0] - 22 * u, pt[1] - 22 * u, pt[0] + 22 * u, pt[1] + 22 * u], p: t });
    return;
  }
  let dx = d[0], dy = -d[1]; const l = Math.hypot(dx, dy);
  if (l < 1e-3) { dx = 1; dy = 0; } else { dx /= l; dy /= l; }
  const mx = 44 * u, top = 118 * u, bot = H - 168 * u, cx = W / 2, cy = (top + bot) / 2;
  const tx = dx > 0 ? (W - mx - cx) / dx : dx < 0 ? (mx - cx) / dx : 1e9, ty = dy > 0 ? (bot - cy) / dy : dy < 0 ? (top - cy) / dy : 1e9;
  const tt = Math.min(tx, ty), ax = cx + dx * tt, ay = cy + dy * tt, ang = Math.atan2(dy, dx);
  S.trackInfo = { on: false, off, name: t.name };
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = acc; ctx.strokeStyle = 'rgba(8,20,36,.8)'; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.moveTo(16 * u, 0); ctx.lineTo(-10 * u, -13 * u); ctx.lineTo(-4 * u, 0); ctx.lineTo(-10 * u, 13 * u); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  ctx.font = `600 ${11.5 * u}px system-ui,sans-serif`; ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.7)'; ctx.fillStyle = acc;
  const txt = `${t.name} · ${Math.round(off)}°`, tw = ctx.measureText(txt).width + 8 * u;
  // le texte se range à côté de la flèche, jamais dessus
  boxes.push([ax - 18 * u, ay - 18 * u, ax + 18 * u, ay + 18 * u]);
  let lx = Math.min(Math.max(ax - dx * 40 * u, tw / 2 + 6 * u), W - tw / 2 - 6 * u), ly0 = ay - dy * 40 * u;
  if (Math.abs(lx - ax) < tw / 2 + 22 * u && Math.abs(ly0 - ay) < 30 * u) { lx = ax + (ax < W / 2 ? 1 : -1) * (tw / 2 + 26 * u); ly0 = ay + 4 * u; }
  const ly = ly0 + (bvSpot(boxes, lx, tw, ly0 - 12 * u, ly0 + 4 * u, [0, 20 * u, -20 * u, 40 * u, -40 * u], u, H) ?? 0);
  ctx.strokeText(txt, lx, ly); ctx.fillText(txt, lx, ly);
  const wd = ctx.measureText(txt).width;
  o.hits.push({ box: [lx - wd / 2 - 20 * u, ly - 24 * u, lx + wd / 2 + 20 * u, ly + 12 * u], p: t });
  o.hits.push({ box: [ax - 24 * u, ay - 24 * u, ax + 24 * u, ay + 24 * u], p: t });
}

/* ---------- soleil et lune (formules astronomiques simplifiées, précision de l'ordre du degré) ---------- */
const AS = {
  e: D2R * 23.4397,
  days: d => d.valueOf() / 86400000 - 10957.5, // jours depuis J2000
  ra: (l, b) => Math.atan2(Math.sin(l) * Math.cos(AS.e) - Math.tan(b) * Math.sin(AS.e), Math.cos(l)),
  dec: (l, b) => Math.asin(Math.sin(b) * Math.cos(AS.e) + Math.cos(b) * Math.sin(AS.e) * Math.sin(l)),
  sun(d) {
    const M = D2R * (357.5291 + 0.98560028 * d), C = D2R * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + D2R * 102.9372 + Math.PI;
    return { ra: AS.ra(L, 0), dec: AS.dec(L, 0), dist: 149598000 };
  },
  moon(d) {
    const L = D2R * (218.316 + 13.176396 * d), M = D2R * (134.963 + 13.064993 * d), F = D2R * (93.272 + 13.22935 * d);
    const l = L + D2R * 6.289 * Math.sin(M), b = D2R * 5.128 * Math.sin(F);
    return { ra: AS.ra(l, b), dec: AS.dec(l, b), dist: 385001 - 20905 * Math.cos(M) };
  },
  pos(c, d, lat, lon) { // azimut depuis le nord (°, sens horaire), hauteur apparente (°)
    const H = D2R * (280.16 + 360.9856235 * d) - D2R * -lon - c.ra, phi = lat * D2R;
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi));
    let alt = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
    alt -= 6371 / c.dist * Math.cos(alt); // parallaxe (utile pour la lune)
    let a = alt / D2R;
    // réfraction (formule valable au-dessus de 0°) ; sous l'horizon, prolongée sans saut ni coude
    const rf = x => 0.0167 / Math.tan(D2R * (x + 7.31 / (x + 4.4))), r0 = rf(0), s0 = (rf(0.01) - r0) / 0.01;
    const geo = a;
    a += a >= 0 ? rf(a) : r0 + s0 * a * Math.exp(a / 2);
    return { az: ((az / D2R + 180) % 360 + 360) % 360, alt: a, geo };
  },
  sunPos(date, lat, lon) { const d = AS.days(date); return AS.pos(AS.sun(d), d, lat, lon); },
  moonPos(date, lat, lon) { const d = AS.days(date); return AS.pos(AS.moon(d), d, lat, lon); },
  moonFrac(date) {
    const d = AS.days(date), s = AS.sun(d), m = AS.moon(d);
    const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
    const inc = Math.atan2(s.dist * Math.sin(phi), m.dist - s.dist * Math.cos(phi));
    const ang = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    return { frac: (1 + Math.cos(inc)) / 2, waxing: ang < 0 };
  }
};
const hhmm = d => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function bodyAt(kind, date) { return kind === 'sun' ? AS.sunPos(date, S.lat, S.lon) : AS.moonPos(date, S.lat, S.lon); }
// la crête cache le disque si son centre est sous le profil
const behindRidge = pos => !!S.prof && pos.alt < horizonAt(pos.az);
function dayEvents(kind, day) { // day : Date à minuit local
  const out = []; let prevUp = null, prevVis = null;
  for (let i = 0; i <= 720; i++) {
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, i * 2), p = bodyAt(kind, t);
    const up = p.alt > (kind === 'sun' ? -0.27 : 0) + 0.0, vis = up && !behindRidge(p);
    if (prevUp !== null && up !== prevUp) out.push({ t: hhmm(t), at: t, cls: 'nfo', text: (kind === 'sun' ? (up ? 'Lever théorique (horizon plat)' : 'Coucher théorique (horizon plat)') : (up ? 'Se lève (horizon plat)' : 'Se couche (horizon plat)')) });
    if (prevVis !== null && vis !== prevVis) out.push({ t: hhmm(t), at: t, cls: vis ? 'ok' : 'warn', text: vis ? 'Apparaît au-dessus de ta crête' : (up ? 'Disparaît derrière ta crête' : 'Disparaît') });
    prevUp = up; prevVis = vis;
  }
  out.sort((a, b) => a.at - b.at);
  return out;
}
// course du soleil sur la journée : points toutes les 4 min, lever et coucher réels (au-dessus de ta crête)
let sunPathCache = null;
function sunPath(date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const key = day.valueOf() + '|' + S.lat.toFixed(3) + '|' + S.lon.toFixed(3);
  if (sunPathCache && sunPathCache.key === key && sunPathCache.prof === S.prof) return sunPathCache;
  const pts = [];
  for (let i = 0; i <= 360; i++) {
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, i * 4), p = AS.sunPos(t, S.lat, S.lon);
    pts.push({ t, az: p.az, alt: p.alt, vis: p.alt > -0.27 && !behindRidge(p) });
  }
  // recherche fine (à la minute) du passage entre deux points
  const fine = (a, b) => { for (let m = 1; m < 4; m++) { const t = new Date(a.t.valueOf() + m * 60000), p = AS.sunPos(t, S.lat, S.lon); if ((p.alt > -0.27 && !behindRidge(p)) === b.vis) return { t, az: p.az, alt: p.alt }; } return { t: b.t, az: b.az, alt: b.alt }; };
  let rise = null, set = null;
  for (let i = 1; i < pts.length; i++) {
    if (!pts[i - 1].vis && pts[i].vis && !rise) rise = fine(pts[i - 1], pts[i]);
    if (pts[i - 1].vis && !pts[i].vis) set = fine(pts[i - 1], pts[i]);
  }
  sunPathCache = { key, prof: S.prof, pts, rise, set };
  return sunPathCache;
}
function drawSunPath(ctx, W, H, u, pr, date, boxes = []) {
  const sp = sunPath(date), out = W * 3, now = AS.sunPos(date, S.lat, S.lon), nowPt = now.alt > -3 ? pr.P(now.az, now.alt) : null;
  const ok = pt => pt && Math.abs(pt[0]) < out && Math.abs(pt[1]) < out;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // morceaux : trait plein quand le soleil est au-dessus de ta crête, pointillé quand il est caché
  const paths = [new Path2D(), new Path2D()];
  for (let i = 0; i + 1 < sp.pts.length; i++) {
    const q = sp.pts[i], nx = sp.pts[i + 1];
    if (q.alt < -4 && nx.alt < -4) continue;
    const p1 = pr.P(q.az, q.alt), p2 = pr.P(nx.az, nx.alt);
    if (!ok(p1) || !ok(p2)) continue;
    const pa = paths[q.vis && nx.vis ? 1 : 0]; pa.moveTo(p1[0], p1[1]); pa.lineTo(p2[0], p2[1]);
  }
  ctx.setLineDash([2 * u, 5 * u]); ctx.strokeStyle = 'rgba(255,211,107,.7)'; ctx.lineWidth = 1.8 * u; ctx.stroke(paths[0]); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(8,20,36,.45)'; ctx.lineWidth = 4.5 * u; ctx.stroke(paths[1]); ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2.2 * u; ctx.stroke(paths[1]);
  // heures pleines le long de la course
  ctx.textAlign = 'center'; ctx.font = `600 ${10 * u}px system-ui,sans-serif`;
  for (const q of sp.pts) {
    if (q.t.getMinutes() || q.alt < -2) continue;
    const pt = pr.P(q.az, q.alt); if (!pt || pt[0] < 0 || pt[0] > W || pt[1] < 40 * u || pt[1] > H) continue;
    if (nowPt && Math.hypot(pt[0] - nowPt[0], pt[1] - nowPt[1]) < 30 * u) continue; // le soleil du moment est déjà là
    ctx.fillStyle = q.vis ? '#ffd36b' : 'rgba(255,211,107,.6)'; ctx.strokeStyle = 'rgba(8,20,36,.7)'; ctx.lineWidth = 1.2 * u;
    ctx.beginPath(); ctx.arc(pt[0], pt[1], 2.6 * u, 0, 7); ctx.fill(); ctx.stroke();
    const txt = q.t.getHours() + ' h'; ctx.lineWidth = 3 * u;
    const tw = ctx.measureText(txt).width + 4 * u, hdy = bvSpot(boxes, pt[0], tw, pt[1] - 17 * u, pt[1] - 5 * u, [0, 24 * u], u);
    if (hdy == null) continue;
    ctx.strokeText(txt, pt[0], pt[1] - 7 * u + hdy); ctx.fillText(txt, pt[0], pt[1] - 7 * u + hdy);
  }
  // lever et coucher réels, posés sur la crête
  for (const [e, name] of [[sp.rise, 'Lever'], [sp.set, 'Coucher']]) {
    if (!e) continue;
    const pt = pr.P(e.az, e.alt); if (!pt || pt[0] < -20 * u || pt[0] > W + 20 * u || pt[1] < 40 * u || pt[1] > H) continue;
    const r = 7 * u;
    ctx.fillStyle = '#ff9d42'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.arc(pt[0], pt[1], r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pt[0] - r - 5 * u, pt[1]); ctx.lineTo(pt[0] + r + 5 * u, pt[1]); ctx.stroke();
    const l1 = name + ' ' + hhmm(e.t), l2 = 'direction ' + Math.round(e.az) + '°', x = Math.min(Math.max(pt[0], 48 * u), W - 48 * u);
    ctx.font = `${10 * u}px system-ui,sans-serif`; let w = ctx.measureText(l2).width; ctx.font = `700 ${12 * u}px system-ui,sans-serif`; w = Math.max(w, ctx.measureText(l1).width) + 8 * u;
    // sous la crête d'abord, sinon au-dessus, sinon plus bas : jamais sur une autre étiquette
    const dy = bvSpot(boxes, x, w, pt[1] + 9 * u, pt[1] + 37 * u, [0, -56 * u, 34 * u, -90 * u], u, H);
    if (dy == null) continue;
    ctx.lineWidth = 3.4 * u; ctx.strokeStyle = 'rgba(8,20,36,.8)';
    ctx.strokeText(l1, x, pt[1] + 20 * u + dy); ctx.fillStyle = '#ffb867'; ctx.fillText(l1, x, pt[1] + 20 * u + dy);
    ctx.font = `${10 * u}px system-ui,sans-serif`;
    ctx.strokeText(l2, x, pt[1] + 34 * u + dy); ctx.fillStyle = '#ffe2b8'; ctx.fillText(l2, x, pt[1] + 34 * u + dy);
  }
  ctx.restore();
}
// le jour, le soleil et sa course ; la nuit (soleil couché), la lune
function drawSunMoon(ctx, W, H, u, pr, boxes = []) {
  const date = S.sunAt || new Date(), day = AS.sunPos(date, S.lat, S.lon).alt > -0.27;
  const kind = day ? 'sun' : 'moon', p = bodyAt(kind, date), pt0 = p.alt < -3 ? null : pr.P(p.az, p.alt);
  const pt = pt0 && pt0[0] >= 0 && pt0[0] <= W && pt0[1] >= 40 * u && pt0[1] <= H ? pt0 : null;
  // l'étiquette du soleil (ou de la lune) est réservée en premier : le lever, le coucher et les heures se rangent autour
  let txt, tx, ty;
  if (pt) {
    const hid0 = behindRidge(p), r0 = (kind === 'sun' ? 10 : 9) * u;
    txt = (kind === 'sun' ? 'Soleil ' : 'Lune ') + hhmm(date) + (hid0 ? ' · derrière la crête' : '');
    ctx.font = `600 ${11 * u}px system-ui,sans-serif`; const tw = ctx.measureText(txt).width + 8 * u;
    tx = Math.min(Math.max(pt[0], tw / 2 + 4 * u), W - tw / 2 - 4 * u);
    const yb = pt[1] + r0 + 24 * u, dy = bvSpot(boxes, tx, tw, yb - 12 * u, yb + 4 * u, [0, -(2 * r0 + 40 * u), 18 * u, -(2 * r0 + 58 * u)], u, H) ?? 0;
    ty = yb + dy;
    boxes.push([pt[0] - r0 - 4 * u, pt[1] - r0 - 4 * u, pt[0] + r0 + 4 * u, pt[1] + r0 + 4 * u]); // le disque lui-même
  }
  if (day) drawSunPath(ctx, W, H, u, pr, date, boxes);
  if (!pt) return;
  const hid = behindRidge(p), r = (kind === 'sun' ? 10 : 9) * u, [x, y] = pt;
  ctx.save(); ctx.globalAlpha = hid ? 0.55 : 1;
  if (kind === 'sun') {
    // halo large et doux, puis disque blanc-jaune au cœur, bord plus orangé (assombrissement du limbe)
    const lowSun = Math.max(0, Math.min(1, (8 - p.alt) / 8)); // près de l'horizon : plus orangé
    let g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 6);
    g.addColorStop(0, `rgba(255,${Math.round(225 - 60 * lowSun)},${Math.round(150 - 80 * lowSun)},.55)`); g.addColorStop(0.35, `rgba(255,${Math.round(200 - 60 * lowSun)},120,.18)`); g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 6, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#fffef6'); g.addColorStop(0.55, `rgb(255,${Math.round(244 - 50 * lowSun)},${Math.round(200 - 110 * lowSun)})`); g.addColorStop(1, `rgb(255,${Math.round(200 - 70 * lowSun)},${Math.round(90 - 50 * lowSun)})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  } else {
    const m = AS.moonFrac(date);
    let g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 3.5); // halo pâle
    g.addColorStop(0, `rgba(220,230,255,${0.12 + 0.25 * m.frac})`); g.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(60,70,95,.85)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); // partie sombre (lumière cendrée)
    ctx.save(); ctx.beginPath();
    const k = Math.cos(Math.PI * m.frac), dir = m.waxing ? 1 : -1; // k de 1 (nouvelle) à -1 (pleine)
    ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2, dir < 0);
    ctx.ellipse(x, y, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === (dir > 0));
    ctx.clip();
    g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, '#fbfaf2'); g.addColorStop(1, '#d9d6c8');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.fillStyle = 'rgba(140,140,130,.35)'; // mers lunaires
    for (const [dx, dy, rr] of [[-0.3, -0.25, 0.28], [0.2, -0.35, 0.2], [0.1, 0.15, 0.25], [-0.15, 0.4, 0.15]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, rr * r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  if (hid) { ctx.setLineDash([3 * u, 3 * u]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.arc(x, y, r + 12 * u, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.font = `600 ${11 * u}px system-ui,sans-serif`; ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(8,20,36,.7)';
  ctx.strokeText(txt, tx, ty); ctx.fillStyle = kind === 'sun' ? '#ffd36b' : '#eef2ff'; ctx.fillText(txt, tx, ty);
  ctx.restore();
}

/* ---------- ciel de nuit : étoiles brillantes, planètes et Voie lactée au-dessus de ta crête ---------- */
// étoiles : nom, ascension droite (h), déclinaison (°), magnitude (J2000)
const BV_STARS = [['Sirius', 6.7525, -16.716, -1.46], ['Canopus', 6.3992, -52.696, -0.74], ['Rigil Kentaurus', 14.66, -60.834, -0.27], ['Arcturus', 14.261, 19.182, -0.05], ['Véga', 18.6156, 38.784, 0.03],
  ['Capella', 5.2782, 45.998, 0.08], ['Rigel', 5.2423, -8.2017, 0.13], ['Procyon', 7.655, 5.225, 0.34], ['Achernar', 1.6286, -57.237, 0.46], ['Bételgeuse', 5.9195, 7.407, 0.5], ['Hadar', 14.0637, -60.373, 0.61],
  ['Altaïr', 19.8464, 8.868, 0.76], ['Acrux', 12.4433, -63.099, 0.77], ['Aldébaran', 4.5987, 16.509, 0.86], ['Antarès', 16.4901, -26.432, 0.96], ['Spica', 13.4199, -11.161, 0.97], ['Pollux', 7.7553, 28.026, 1.14],
  ['Fomalhaut', 22.9608, -29.622, 1.16], ['Deneb', 20.6905, 45.28, 1.25], ['Régulus', 10.1395, 11.967, 1.36], ['Adhara', 6.9771, -28.972, 1.5], ['Castor', 7.5767, 31.888, 1.58], ['Shaula', 17.5601, -37.104, 1.62],
  ['Bellatrix', 5.4189, 6.35, 1.64], ['Elnath', 5.4382, 28.608, 1.65], ['Alnilam', 5.6036, -1.202, 1.69], ['Alnitak', 5.6793, -1.943, 1.77], ['Alioth', 12.9005, 55.96, 1.77], ['Dubhe', 11.0621, 61.751, 1.79],
  ['Mirfak', 3.4054, 49.861, 1.79], ['Wezen', 7.1399, -26.393, 1.83], ['Kaus Australis', 18.4029, -34.385, 1.85], ['Alkaid', 13.7923, 49.313, 1.86], ['Alhena', 6.6285, 16.399, 1.93], ['Mirzam', 6.3783, -17.956, 1.98],
  ['Étoile polaire', 2.5303, 89.264, 1.98], ['Hamal', 2.1196, 23.462, 2.0], ['Nunki', 18.9211, -26.297, 2.05], ['Alphératz', 0.1398, 29.091, 2.06], ['Saiph', 5.7959, -9.67, 2.07], ['Kochab', 14.8451, 74.156, 2.08],
  ['Rasalhague', 17.5822, 12.56, 2.08], ['Algol', 3.1361, 40.956, 2.1], ['Denebola', 11.8177, 14.572, 2.14], ['Navi', 0.9451, 60.717, 2.15], ['Mizar', 13.3988, 54.925, 2.23], ['Mintaka', 5.5334, -0.299, 2.23],
  ['Sadr', 20.3705, 40.257, 2.23], ['Schedar', 0.6751, 56.537, 2.24], ['Alphecca', 15.5781, 26.715, 2.23], ['Eltanin', 17.9434, 51.489, 2.23], ['Caph', 0.153, 59.15, 2.28], ['Merak', 11.0307, 56.382, 2.37],
  ['Scheat', 23.0629, 28.083, 2.42], ['Phecda', 11.8972, 53.695, 2.44], ['Markab', 23.0794, 15.205, 2.49], ['Ruchbah', 1.4303, 60.235, 2.66], ['Algenib', 0.2206, 15.184, 2.83], ['Albireo', 19.512, 27.96, 3.08],
  ['Megrez', 12.2571, 57.033, 3.31], ['Segin', 1.9066, 63.67, 3.35]];
// quelques figures pour se repérer : Grande Ourse, Cassiopée, Orion, Cygne, carré de Pégase, triangle d'été (pointillé)
const BV_FIG = [['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Dubhe'], ['Megrez', 'Alioth', 'Mizar', 'Alkaid'], ['Caph', 'Schedar', 'Navi', 'Ruchbah', 'Segin'],
  ['Bételgeuse', 'Bellatrix', 'Mintaka', 'Alnilam', 'Alnitak', 'Bételgeuse'], ['Mintaka', 'Rigel', 'Saiph', 'Alnitak'], ['Deneb', 'Sadr', 'Albireo'], ['Markab', 'Scheat', 'Alphératz', 'Algenib', 'Markab']];
BV_FIG.push(['Castor', 'Pollux', 'Alhena'], ['Antarès', 'Shaula'], ['Régulus', 'Denebola'], ['Sirius', 'Mirzam'], ['Sirius', 'Wezen', 'Adhara'], ['Étoile polaire', 'Kochab'], ['Aldébaran', 'Elnath'], ['Mirfak', 'Algol'], ['Kaus Australis', 'Nunki'], ['Alphératz', 'Algenib']);
// constellation de chaque étoile (nom affiché au milieu de ses étoiles visibles)
const BV_CONST = {};
for (const [c, l] of [['Grand Chien', 'Sirius,Adhara,Wezen,Mirzam'], ['Carène', 'Canopus'], ['Centaure', 'Rigil Kentaurus,Hadar'], ['Bouvier', 'Arcturus'], ['Lyre', 'Véga'], ['Cocher', 'Capella'],
  ['Orion', 'Rigel,Bételgeuse,Bellatrix,Alnilam,Alnitak,Saiph,Mintaka'], ['Petit Chien', 'Procyon'], ['Éridan', 'Achernar'], ['Aigle', 'Altaïr'], ['Croix du Sud', 'Acrux'], ['Taureau', 'Aldébaran,Elnath'],
  ['Scorpion', 'Antarès,Shaula'], ['Vierge', 'Spica'], ['Gémeaux', 'Pollux,Castor,Alhena'], ['Poisson austral', 'Fomalhaut'], ['Cygne', 'Deneb,Sadr,Albireo'], ['Lion', 'Régulus,Denebola'],
  ['Grande Ourse', 'Alioth,Dubhe,Alkaid,Mizar,Merak,Phecda,Megrez'], ['Persée', 'Mirfak,Algol'], ['Sagittaire', 'Kaus Australis,Nunki'], ['Petite Ourse', 'Étoile polaire,Kochab'], ['Bélier', 'Hamal'],
  ['Andromède', 'Alphératz'], ['Pégase', 'Markab,Scheat,Algenib'], ['Ophiuchus', 'Rasalhague'], ['Cassiopée', 'Navi,Schedar,Caph,Ruchbah,Segin'], ['Couronne boréale', 'Alphecca'], ['Dragon', 'Eltanin']])
  for (const n of l.split(',')) BV_CONST[n] = c;
const BV_SUMMER = ['Véga', 'Deneb', 'Altaïr', 'Véga'];
// planètes : éléments de Kepler approchés (J2000 et variation par siècle), précision de l'ordre du degré
const BV_PLANETS = {
  Mercure: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081], '#d9cfc4', 0],
  Vénus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418], '#fffbe6', -4],
  Terre: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343], '#ff8a5c', 0.5],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106], '#ffe9c4', -2.2],
  Saturne: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794], '#f4d58a', 0.7]
};
function helio(name, T) {
  const [e0, r] = BV_PLANETS[name], [a, e, I, L, w, O] = e0.map((v, i) => v + r[i] * T);
  let M = ((L - w) % 360 + 540) % 360 - 180; M *= D2R;
  let E = M + e * Math.sin(M); for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), om = (w - O) * D2R, Or = O * D2R, Ir = I * D2R;
  const co = Math.cos(om), so = Math.sin(om), cO = Math.cos(Or), sO = Math.sin(Or), cI = Math.cos(Ir), sI = Math.sin(Ir);
  return [(co * cO - so * sO * cI) * x + (-so * cO - co * sO * cI) * y, (co * sO + so * cO * cI) * x + (-so * sO + co * cO * cI) * y, so * sI * x + co * sI * y];
}
function planetRaDec(name, date) {
  const T = AS.days(date) / 36525, p = helio(name, T), t = helio('Terre', T), x = p[0] - t[0], y = p[1] - t[1], z = p[2] - t[2];
  const ye = y * Math.cos(AS.e) - z * Math.sin(AS.e), ze = y * Math.sin(AS.e) + z * Math.cos(AS.e);
  return { ra: Math.atan2(ye, x), dec: Math.atan2(ze, Math.hypot(x, ye)), dist: 1.496e8 * Math.hypot(x, y, z) };
}
// galactique → équatorial (pôle nord galactique α 192,859°, δ 27,128° ; l du pôle céleste 122,932°)
function galEq(l, b) {
  const ap = 192.859 * D2R, dp = 27.128 * D2R, ln = 122.932 * D2R; l *= D2R; b *= D2R;
  const dec = Math.asin(Math.sin(dp) * Math.sin(b) + Math.cos(dp) * Math.cos(b) * Math.cos(ln - l));
  const ra = ap + Math.atan2(Math.cos(b) * Math.sin(ln - l), Math.cos(dp) * Math.sin(b) - Math.sin(dp) * Math.cos(b) * Math.cos(ln - l));
  return { ra, dec, dist: 1e12 };
}
const BV_MW = Array.from({ length: 91 }, (_, i) => galEq(i * 4, 0));
const BV_GC = galEq(0, 0); // cœur de la Voie lactée (Sagittaire)
const skyPos = (c, date) => { const d = AS.days(date); return AS.pos(c, d, S.lat, S.lon); };
const starC = st => ({ ra: st[1] * 15 * D2R, dec: st[2] * D2R, dist: 1e12 });
// noirceur du ciel : 0 en plein jour, 1 en nuit noire (soleil 15° sous l'horizon)
function skyDark(date) { const a = AS.sunPos(date, S.lat, S.lon).alt; return Math.max(0, Math.min(1, (-a - 3) / 12)); }
const BV_SKY = { cv: null };
// planètes de jour : à leur vraie place, en cercle (on ne les voit pas à l'œil, sauf parfois Vénus), au-dessus de la crête
function drawDayPlanets(ctx, W, H, u, pr, date) {
  ctx.save(); ctx.font = `600 ${11 * u}px system-ui,sans-serif`; ctx.lineJoin = 'round';
  const sun = AS.sunPos(date, S.lat, S.lon);
  for (const name in BV_PLANETS) {
    if (name === 'Terre') continue;
    const p = skyPos(planetRaDec(name, date), date); if (p.alt < -1 || (S.prof && p.alt < horizonAt(p.az) + 0.2)) continue;
    const pt = pr.P(p.az, p.alt); if (!pt || pt[0] < -20 * u || pt[0] > W + 20 * u || pt[1] < -20 * u || pt[1] > H + 20 * u) continue;
    const col = BV_PLANETS[name][2], r = 4.5 * u;
    // trop près du soleil (moins de 10°) : noyée dans sa lumière, on l'indique quand même
    const near = Math.acos(Math.max(-1, Math.min(1, Math.sin(p.alt * D2R) * Math.sin(sun.alt * D2R) + Math.cos(p.alt * D2R) * Math.cos(sun.alt * D2R) * Math.cos((p.az - sun.az) * D2R)))) / D2R < 10;
    ctx.globalAlpha = near ? 0.55 : 0.9;
    ctx.strokeStyle = 'rgba(8,20,36,.6)'; ctx.lineWidth = 3.4 * u; ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, 7); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 1.8 * u; ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, 7); ctx.stroke();
    const left = pt[0] + r + 5 * u + ctx.measureText(name).width > W - 4 * u; ctx.textAlign = left ? 'right' : 'left';
    const tx = left ? pt[0] - r - 5 * u : pt[0] + r + 5 * u;
    ctx.strokeStyle = 'rgba(8,20,36,.75)'; ctx.lineWidth = 3 * u; ctx.strokeText(name, tx, pt[1] + 4 * u); ctx.fillStyle = col; ctx.fillText(name, tx, pt[1] + 4 * u);
    S.dayPlanets.push(name);
  }
  ctx.restore();
}
function drawNightSky(ctx, W, H, u, pr, date) {
  const k = skyDark(date); S.skyDrawn = 0; S.dayPlanets = [];
  if (k <= 0) { drawDayPlanets(ctx, W, H, u, pr, date); return; }
  const hide = p => S.prof && p.alt < horizonAt(p.az) + 0.2, inView = pt => pt && pt[0] > -40 * u && pt[0] < W + 40 * u && pt[1] > -40 * u && pt[1] < H + 40 * u;
  ctx.save();
  // Voie lactée : bande laiteuse (un seul tracé, plus large et plus claire vers le Sagittaire), dessinée à part puis effacée sous la crête
  if (k > 0.6) {
    const kk = (k - 0.6) / 0.4, cv = ctx.canvas, off = BV_SKY.cv || (BV_SKY.cv = document.createElement('canvas'));
    if (off.width !== cv.width || off.height !== cv.height) { off.width = cv.width; off.height = cv.height; }
    const o = off.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, off.width, off.height); o.setTransform(ctx.getTransform());
    o.lineCap = 'round'; o.lineJoin = 'round';
    const line = (l0, l1) => {
      const pa = new Path2D(); let pen = false, any = false;
      for (let l = l0; l <= l1; l += 4) {
        const c = BV_MW[((l / 4) % 90 + 90) % 90], p = skyPos(c, date), pt = p.alt > -12 ? pr.P(p.az, p.alt) : null;
        if (!pt || Math.abs(pt[0]) > 4 * W || Math.abs(pt[1]) > 4 * H) { pen = false; continue; }
        if (pen) pa.lineTo(pt[0], pt[1]); else { pa.moveTo(pt[0], pt[1]); pen = true; } any = true;
      }
      return any ? pa : null;
    };
    const all = line(0, 360), core = line(-40, 40);
    if (all) for (const [w, a] of [[0.30, 0.05], [0.18, 0.06], [0.08, 0.07]]) { o.strokeStyle = `rgba(215,225,255,${a * kk})`; o.lineWidth = pr.f * w; o.stroke(all); }
    if (core) for (const [w, a] of [[0.24, 0.07], [0.12, 0.09]]) { o.strokeStyle = `rgba(235,228,255,${a * kk})`; o.lineWidth = pr.f * w; o.stroke(core); }
    if (S.prof) { // sol : de la crête jusqu'à 40° plus bas
      o.globalCompositeOperation = 'destination-out'; o.fillStyle = '#000';
      let run = [];
      const flush = () => { if (run.length > 1) { o.beginPath(); run.forEach((q, i) => o[i ? 'lineTo' : 'moveTo'](q[0][0], q[0][1])); for (let i = run.length - 1; i >= 0; i--) o.lineTo(run[i][1][0], run[i][1][1]); o.closePath(); o.fill(); } run = []; };
      for (let i = 0; i <= N; i += 2) {
        const az = i * 360 / N, h = S.prof[i % N], a1 = pr.P(az, h), a2 = pr.P(az, h - 40);
        if (!a1 || !a2 || Math.abs(a1[0]) > 4 * W) { flush(); continue; }
        run.push([a1, a2]);
      }
      flush(); o.globalCompositeOperation = 'source-over';
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(off, 0, 0); ctx.restore();
  }
  // figures
  const at = new Map();
  for (const st of BV_STARS) { const p = skyPos(starC(st), date); if (p.alt < -1 || hide(p)) continue; const pt = pr.P(p.az, p.alt); if (inView(pt)) at.set(st[0], pt); }
  ctx.lineWidth = 1 * u; ctx.strokeStyle = `rgba(170,200,255,${0.35 * k})`;
  for (const f of BV_FIG) { ctx.beginPath(); for (let i = 1; i < f.length; i++) { const a = at.get(f[i - 1]), b = at.get(f[i]); if (a && b) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } } ctx.stroke(); }
  ctx.setLineDash([3 * u, 5 * u]); ctx.strokeStyle = `rgba(255,220,160,${0.3 * k})`; ctx.beginPath();
  for (let i = 1; i < BV_SUMMER.length; i++) { const a = at.get(BV_SUMMER[i - 1]), b = at.get(BV_SUMMER[i]); if (a && b) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } }
  ctx.stroke(); ctx.setLineDash([]);
  // étoiles : taille selon l'éclat
  for (const st of BV_STARS) {
    const pt = at.get(st[0]); if (!pt) continue;
    const r = Math.max(0.9, 2.9 - st[3] * 0.75) * u;
    ctx.fillStyle = `rgba(235,242,255,${0.5 + 0.5 * k})`; ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, 7); ctx.fill(); S.skyDrawn++;
  }
  // noms : constellations d'abord (au milieu de leurs étoiles visibles, au moins deux), puis étoiles de la plus brillante à la moins brillante, sans chevauchement
  const sk = [], free = b => !sk.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]), cnt = {}; S.skyNames = [];
  for (const n in BV_CONST) cnt[BV_CONST[n]] = (cnt[BV_CONST[n]] || 0) + 1;
  for (const st of BV_STARS) { const pt = at.get(st[0]); if (pt) { const r = Math.max(0.9, 2.9 - st[3] * 0.75) * u + 2 * u; sk.push([pt[0] - r, pt[1] - r, pt[0] + r, pt[1] + r]); } }
  ctx.lineJoin = 'round';
  if (k > 0.3) {
    const grp = {};
    for (const [n, pt] of at) { const c = BV_CONST[n]; if (c && cnt[c] > 1) (grp[c] = grp[c] || []).push(pt); }
    ctx.textAlign = 'center'; ctx.font = `italic 500 ${11 * u}px system-ui,sans-serif`;
    for (const c in grp) {
      const g = grp[c]; if (g.length < 2) continue;
      const cx = g.reduce((a, q) => a + q[0], 0) / g.length, cy = g.reduce((a, q) => a + q[1], 0) / g.length, w = ctx.measureText(c).width / 2 + 3 * u;
      const y0 = Math.min(...g.map(q => q[1])), y1 = Math.max(...g.map(q => q[1]));
      let x, y, b = null; // au milieu, sinon au-dessus, en dessous ou à côté du groupe
      for (const [px, py] of [[cx, cy + 20 * u], [cx, cy + 4 * u], [cx, cy - 12 * u], [cx, y1 + 22 * u], [cx, y0 - 12 * u], [cx - w - 14 * u, cy], [cx + w + 14 * u, cy]]) {
        const q = [px - w, py - 10 * u, px + w, py + 4 * u]; if (q[0] < 4 * u || q[2] > W - 4 * u || q[1] < 4 * u || !free(q)) continue; x = px; y = py; b = q; break;
      }
      if (!b) continue; sk.push(b); S.skyNames.push(c);
      ctx.strokeStyle = 'rgba(8,20,36,.65)'; ctx.lineWidth = 3 * u; ctx.strokeText(c, x, y); ctx.fillStyle = `rgba(150,190,255,${0.8 * k})`; ctx.fillText(c, x, y);
    }
  }
  ctx.textAlign = 'left';
  for (const st of BV_STARS) {
    const pt = at.get(st[0]); if (!pt) continue;
    const r = Math.max(0.9, 2.9 - st[3] * 0.75) * u, big = st[3] < 1.0 || st[0] === 'Étoile polaire', c = BV_CONST[st[0]];
    const txt = st[0] + (c && cnt[c] === 1 ? ' · ' + c : ''), fs = (big ? 10 : 8.5) * u;
    ctx.font = `${big ? 500 : 400} ${fs}px system-ui,sans-serif`;
    const x = pt[0] + r + 4 * u, y = pt[1] + 3 * u, b = [x - 1, y - fs, x + ctx.measureText(txt).width + 1, y + 2 * u];
    if (pt[0] < 0 || b[2] > W + 20 * u || !free(b)) continue; sk.push(b); S.skyNames.push(st[0]);
    ctx.strokeStyle = 'rgba(8,20,36,.7)'; ctx.lineWidth = 2.6 * u; ctx.strokeText(txt, x, y);
    ctx.fillStyle = `rgba(200,215,240,${(big ? 0.85 : 0.6) * k})`; ctx.fillText(txt, x, y);
  }
  // planètes : disque coloré et nom
  ctx.font = `600 ${11 * u}px system-ui,sans-serif`;
  for (const name in BV_PLANETS) {
    if (name === 'Terre') continue;
    const p = skyPos(planetRaDec(name, date), date); if (p.alt < -1 || hide(p)) continue;
    const pt = pr.P(p.az, p.alt); if (!inView(pt)) continue;
    const [, , col, mag] = BV_PLANETS[name], r = Math.max(2.2, 3.6 - mag * 0.5) * u;
    const g = ctx.createRadialGradient(pt[0], pt[1], 0, pt[0], pt[1], r * 3); g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pt[0], pt[1], r * 3, 0, 7); ctx.fill(); S.skyDrawn++;
    ctx.strokeStyle = 'rgba(8,20,36,.75)'; ctx.lineWidth = 3 * u; ctx.strokeText(name, pt[0] + r + 6 * u, pt[1] - 4 * u); ctx.fillStyle = col; ctx.fillText(name, pt[0] + r + 6 * u, pt[1] - 4 * u);
  }
  // cœur de la Voie lactée
  const gc = skyPos(BV_GC, date), gp = k > 0.6 && gc.alt > -1 && !hide(gc) ? pr.P(gc.az, gc.alt) : null;
  if (inView(gp)) { ctx.textAlign = 'center'; ctx.font = `italic 600 ${11 * u}px system-ui,sans-serif`; ctx.strokeStyle = 'rgba(8,20,36,.7)'; ctx.lineWidth = 3 * u; ctx.strokeText('Cœur de la Voie lactée', gp[0], gp[1] + 4 * u); ctx.fillStyle = 'rgba(230,235,255,.9)'; ctx.fillText('Cœur de la Voie lactée', gp[0], gp[1] + 4 * u); }
  ctx.restore();
}
// cette nuit-là, au-dessus de ta crête : planètes et cœur de la Voie lactée (nuit noire, pas de 5 min)
function nightEvents(day) {
  const t0 = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12), out = [], objs = [['Cœur de la Voie lactée', () => BV_GC]];
  for (const n in BV_PLANETS) if (n !== 'Terre') objs.push([n, t => planetRaDec(n, t)]);
  for (const [name, c] of objs) {
    let first = null, last = null;
    for (let m = 0; m <= 24 * 60; m += 5) {
      const t = new Date(t0.valueOf() + m * 60000); if (skyDark(t) < 1) continue;
      const p = skyPos(c(t), t); if (p.alt > 0 && !behindRidge(p)) { if (!first) first = t; last = t; }
    }
    if (first) out.push({ name, first, last });
  }
  return out;
}

/* ---------- fiabilité de la crête ---------- */
function reliability(fresh) {
  const it = [];
  const add = (cls, text) => it.push({ cls, text });
  add(S.dataOk ? 'ok' : 'bad', S.dataOk ? 'Relief téléchargé pour cet endroit.' : 'Relief absent ici : télécharge la zone (bouton « données »).');
  if (S.lat == null) add('bad', 'Position pas encore trouvée.');
  else if (S.gpsAcc != null && S.gpsAcc > 100) add('warn', `Position imprécise (±${Math.round(S.gpsAcc)} m) : la crête peut être décalée près des reliefs proches.`);
  else if (!S.demo) add('ok', S.gpsAcc != null ? `Position précise (±${Math.round(S.gpsAcc)} m).` : 'Position trouvée.');
  if (!S.demo) {
    if (S.compassAcc != null && S.compassAcc > 25) add('warn', `Boussole peu précise (±${Math.round(S.compassAcc)}°) : fais un 8 avec le téléphone pour l'étalonner.`);
    else if (!S.haveAbs && S.compass == null) add('warn', 'Pas de boussole absolue : la direction vient du gyroscope seul.');
    else add('ok', 'Boussole disponible.');
  }
  if (S.front) add('warn', 'Caméra avant : le recalage par l\'image est coupé, règle à la main avec le cadenas.');
  else if (!S.locked) add('nfo', 'Réglage manuel en cours.');
  else if (fresh) add('ok', 'Recalage par l\'image actif : la crête colle au paysage.');
  else add('warn', 'Ciel peu net (nuages, contre-jour, brume) : le gyroscope garde la dernière orientation.');
  if (Math.abs(S.basis.f[2]) > 0.85) add('warn', 'Téléphone très incliné vers le haut ou le bas : vise l\'horizon.');
  add('nfo', 'Relief à environ 100 m : les arêtes fines sont lissées, les sommets proches peuvent être un peu décalés.');
  const level = it.some(i => i.cls === 'bad') ? 'bad' : it.some(i => i.cls === 'warn') ? 'warn' : 'ok';
  return { level, items: it };
}
function openRel() {
  const r = S.rel || reliability(false);
  $('#relNote').textContent = r.level === 'ok' ? 'Tout va bien : tu peux te fier à la crête.' : r.level === 'warn' ? 'À prendre avec prudence : voici pourquoi.' : 'La crête n\'est pas fiable pour l\'instant.';
  const ul = $('#relList'); ul.textContent = '';
  for (const i of r.items) { const li = document.createElement('li'); li.className = i.cls; li.textContent = i.text; ul.append(li); }
  $('#relPanel').hidden = false;
}
$('#chipAuto').onclick = openRel; $('#closeRel').onclick = () => { $('#relPanel').hidden = true; };

/* ---------- fiche d'un sommet ---------- */
const DIRS16 = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
const km = d => (d / 1000).toFixed(d < 10000 ? 1 : 0).replace('.', ',') + ' km';
let sheetPeak = null;
function nearestHut(p) {
  const q = S.peaks.get(p.key); const ref = q || null; if (!ref) return null;
  let best = null, bd = 8000;
  for (const h of S.huts.values()) { const d = approxDist(h, ref); if (d < bd) { best = h; bd = d; } }
  return best ? { h: best, d: bd } : null;
}
function openPeak(p) {
  sheetPeak = p;
  $('#pkName').textContent = p.name;
  $('#pkSub').textContent = (p.mark ? (BV_MK[p.kind] || BV_MK.other)[0] + ' · ' : p.poi ? BV_POI[p.poi][0] + ' · ' : '') + (p.hidden ? `Caché derrière ${p.behind || 'le relief'}` : 'Visible depuis ta position');
  const ul = $('#pkInfo'); ul.textContent = '';
  const add = (k, v, cls) => { const li = document.createElement('li'); if (cls) li.className = cls; const b = document.createElement('b'); b.textContent = k + ' : '; li.append(b, v); ul.append(li); };
  const rel = Math.round(p.ele - (S.h0 || 0)), fmt = n => n.toLocaleString('fr-FR');
  add('Altitude', `${fmt(Math.round(p.ele))} m (${rel >= 0 ? '+' : '−'}${fmt(Math.abs(rel))} m par rapport à toi)`);
  add('Distance', km(p.d));
  add('Direction', `${Math.round(p.az)}° (${DIRS16[Math.round(p.az / 22.5) % 16]})`);
  add('Hauteur dans la vue', `${p.ang >= 0 ? '+' : '−'}${Math.abs(p.ang).toFixed(1).replace('.', ',')}° au-dessus de l'horizontale`);
  const nh = p.mark || p.poi ? null : nearestHut(p);
  if (p.mark) add('Dénivelé', mkDiff(p));
  else if (nh) add('Refuge proche', `${nh.h.name}, à ${km(nh.d)} du sommet${isFinite(nh.h.ele) ? ' (' + fmt(Math.round(nh.h.ele)) + ' m)' : ''}`);
  else add('Refuge proche', S.huts.size ? 'aucun connu à moins de 8 km' : 'données de refuges absentes : « Mettre à jour ici » les télécharge');
  const tracked = S.track === p.key;
  $('#pkTrack').textContent = tracked ? 'Ne plus suivre' : p.mark || p.poi ? 'Suivre ce point' : 'Suivre ce sommet';
  $('#peakSheet').hidden = false;
}
$('#pkClose').onclick = () => { $('#peakSheet').hidden = true; };
$('#pkTrack').onclick = () => { S.track = S.track === sheetPeak.key ? null : sheetPeak.key; bvCpTrack(); $('#peakSheet').hidden = true; if (!$('#guidePanel').hidden) $('#guidePanel').hidden = true; };
/* ---------- sommet à voix haute : appui long sur la vue (gants, soleil vif) ---------- */
// le sommet sous le doigt, sinon le plus proche du doigt (ou du centre) dans un rayon d'un quart de l'écran
function aimedPeak(x, y) {
  let hit = null, hd = Infinity; // noms qui se chevauchent : celui dont le centre est le plus proche du doigt
  for (const h of S.hits) { const b = h.box; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) { const d = Math.hypot((b[0] + b[2]) / 2 - x, (b[1] + b[3]) / 2 - y); if (d < hd) { hd = d; hit = h.p; } } }
  if (hit) return hit;
  const pr = projector(innerWidth, innerHeight), lim = Math.min(innerWidth, innerHeight) / 4; let best = null, bd = lim;
  for (const p of S.vis.slice(0, 60).concat(S.showHidden ? S.hid : [], S.markVis)) {
    const pt = pr.P(p.az, p.ang); if (!pt) continue;
    const d = Math.hypot(pt[0] - x, pt[1] - y); if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function sayText(p) {
  const name = p.name.split(' / ')[0], d = p.d < 1000 ? Math.round(p.d / 10) * 10 + ' mètres' : (p.d / 1000).toFixed(p.d < 10000 ? 1 : 0).replace('.', ',').replace(/,0$/, '') + ' kilomètres';
  const dir = DIRS16[Math.round(p.az / 22.5) % 16];
  return p.mark ? `${name}, à ${d}, vers le ${dir}, ${mkDiff(p).replace('↑', 'plus haut de').replace('↓', 'plus bas de').replace(' m', ' mètres')}${p.hidden ? ', caché par le relief' : ''}.`
    : `${name}, ${Math.round(p.ele)} mètres, à ${d}, vers le ${dir}${p.hidden ? ', caché derrière ' + (p.behind || 'le relief') : ''}.`;
}
let sayT = 0;
function sayPeak(p) {
  const t = sayText(p); S.said = t;
  const el = $('#sayToast'); el.querySelector('span').textContent = t; el.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { el.hidden = true; }, 4000);
  try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) {}
  try {
    const ss = window.speechSynthesis; if (!ss) return;
    ss.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; u.rate = 0.95;
    const v = (ss.getVoices() || []).find(x => /^fr/i.test(x.lang)); if (v) u.voice = v;
    ss.speak(u);
  } catch (e) {}
}
$('#pkSay').onclick = () => { if (sheetPeak) sayPeak(sheetPeak); };
// un toucher (sans glisser) sur un nom ouvre la coupe du relief vers lui (et de là, sa fiche) ; un appui long le dit à voix haute
let tapStart = null, longT = 0;
ov.addEventListener('pointerdown', e => {
  tapStart = { x: e.clientX, y: e.clientY, t: performance.now() }; clearTimeout(longT);
  if (S.locked && !S.frozen) longT = setTimeout(() => { const t = tapStart; if (!t) return; t.long = true; const p = aimedPeak(t.x, t.y); if (p) sayPeak(p); }, 600);
});
ov.addEventListener('pointermove', e => { if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 10) clearTimeout(longT); });
ov.addEventListener('pointercancel', () => { clearTimeout(longT); tapStart = null; });
ov.addEventListener('pointerup', e => {
  const t = tapStart; tapStart = null; clearTimeout(longT);
  if (!t || t.long || performance.now() - t.t > 450 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8 || S.frozen) return;
  for (let i = S.hits.length - 1; i >= 0; i--) { const h = S.hits[i], b = h.box; if (e.clientX >= b[0] && e.clientX <= b[2] && e.clientY >= b[1] && e.clientY <= b[3]) { openCoupe(h.p); return; } }
});

/* ---------- jumelles : zoom de la vue caméra (pincer, boutons, molette) ---------- */
// La vue est agrandie autour du centre de l'écran et la focale du projecteur l'est d'autant : crête, sommets, tracé,
// soleil et étoiles restent posés au même endroit du paysage. Si la caméra sait zoomer (Chrome Android), on lui
// demande le zoom (image plus nette) et on n'agrandit à l'écran que le reste.
const BV_ZMAX = 6, BV_ZSTEPS = [1, 1.5, 2, 3, 4, 6];
const ZM = { ptr: new Map(), d0: 0, z0: 1, cap: null, busy: false, want: 1 };
function camTrack() { const s = $('#cam').srcObject; return s && s.getVideoTracks ? s.getVideoTracks()[0] : null; }
function zoomCaps() {
  ZM.cap = null; S.hwZoom = 1;
  try { const t = camTrack(), c = t && t.getCapabilities && t.getCapabilities(); if (c && c.zoom && c.zoom.max > 1 && c.zoom.min <= 1) ZM.cap = c.zoom; } catch (e) {}
}
function zoomCss() {
  const dz = S.zoom / S.hwZoom, mir = S.front && !S.demo;
  $('#cam').style.transform = dz === 1 ? '' : `scale(${mir ? -dz : dz},${dz})`;
  $('#bg').style.transform = dz === 1 ? '' : `scale(${dz})`;
}
async function hwZoomTo(z) {
  ZM.want = z;
  if (!ZM.cap || ZM.busy || S.demo) return;
  const t = camTrack(), v = $('#cam'); if (!t) return;
  ZM.busy = true;
  try {
    let last = null;
    while (ZM.want !== last) {
      last = ZM.want;
      const w = Math.min(ZM.cap.max, Math.max(1, last));
      if (Math.abs(w - S.hwZoom) < 0.02) continue;
      await t.applyConstraints({ advanced: [{ zoom: w }] });
      // on attend que l'image zoomée arrive avant de réduire l'agrandissement à l'écran (sinon un saut d'une image)
      await Promise.race([new Promise(r => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => v.requestVideoFrameCallback(r)) : setTimeout(r, 120)), new Promise(r => setTimeout(r, 300))]);
      const got = +((t.getSettings && t.getSettings().zoom) || w);
      S.hwZoom = Math.max(1, Math.min(got, S.zoom)); zoomCss();
    }
  } catch (e) { ZM.cap = null; S.hwZoom = 1; zoomCss(); } // zoom refusé : agrandissement à l'écran seulement
  ZM.busy = false;
}
const fmtZoom = z => '×' + (Math.round(z * 10) / 10).toString().replace('.', ',');
const BV_ZICO = $('#zoomVal').innerHTML; // dessin des jumelles, remplacé par la valeur du zoom quand il est actif
function zoomUi() {
  const on = S.zoom > 1;
  $('#zoomWrap').classList.toggle('on', on);
  $('#zoomVal').innerHTML = on ? fmtZoom(S.zoom) : BV_ZICO; $('#zoomVal').classList.toggle('zon', on);
  $('#zoomVal').setAttribute('aria-label', on ? `Jumelles ${fmtZoom(S.zoom)} : toucher pour revenir à la vue normale` : 'Jumelles : rapprocher le paysage');
  $('#zoomIn').disabled = S.zoom >= BV_ZMAX - 0.01; $('#zoomOut').disabled = !on;
}
function setZoom(z) {
  z = Math.min(BV_ZMAX, Math.max(1, z)); if (z < 1.04) z = 1;
  if (S.hwZoom > z) S.hwZoom = Math.max(1, z); // dézoom : l'écran ne doit jamais rétrécir l'image
  S.zoom = z; zoomCss(); zoomUi(); hwZoomTo(z);
}
$('#zoomIn').onclick = () => setZoom(BV_ZSTEPS.find(s => s > S.zoom + 0.05) || BV_ZMAX);
$('#zoomOut').onclick = () => setZoom([...BV_ZSTEPS].reverse().find(s => s < S.zoom - 0.05) || 1);
$('#zoomVal').onclick = () => setZoom(S.zoom > 1 ? 1 : 2);
// deux doigts sur la vue : pincer pour zoomer (le glisser du cadenas ouvert, le toucher et l'appui long sont annulés)
ov.addEventListener('pointerdown', e => {
  ZM.ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ZM.ptr.size === 2) {
    const [a, b] = [...ZM.ptr.values()]; ZM.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); ZM.z0 = S.zoom;
    drag = null; clearTimeout(longT); if (tapStart) tapStart.long = true;
  }
});
ov.addEventListener('pointermove', e => {
  if (!ZM.ptr.has(e.pointerId)) return;
  ZM.ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ZM.ptr.size >= 2 && ZM.d0 > 20) { drag = null; const [a, b] = [...ZM.ptr.values()]; setZoom(ZM.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / ZM.d0); }
});
const zEnd = e => { ZM.ptr.delete(e.pointerId); if (ZM.ptr.size < 2) ZM.d0 = 0; };
ov.addEventListener('pointerup', zEnd); ov.addEventListener('pointercancel', zEnd);
ov.addEventListener('wheel', e => { e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
zoomUi();

/* ---------- code QR (écrit ici, sans bibliothèque : la CSP n'en charge aucune) : octets, correction M, versions 1 à 10 ---------- */
const QR = {
  ECC: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  mul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; },
  raw(v) { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; },
  align(v) { if (v === 1) return []; const n = Math.floor(v / 7) + 2, st = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6]; for (let p = v * 4 + 10; r.length < n; p -= st) r.splice(1, 0, p); return r; },
  make(text) {
    const bytes = [...new TextEncoder().encode(text)];
    let v = 1; for (; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= (Math.floor(QR.raw(v) / 8) - QR.ECC[v] * QR.BLK[v]) * 8) break;
    if (v > 10) throw new Error('Texte trop long pour le code QR');
    const cap = Math.floor(QR.raw(v) / 8) - QR.ECC[v] * QR.BLK[v], bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
    put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap * 8; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // Reed-Solomon par bloc, puis entrelacement
    const ne = QR.ECC[v], nb = QR.BLK[v], rawc = Math.floor(QR.raw(v) / 8), nShort = nb - rawc % nb, sLen = Math.floor(rawc / nb);
    const div = new Array(ne).fill(0); div[ne - 1] = 1; let root = 1;
    for (let i = 0; i < ne; i++) { for (let j = 0; j < ne; j++) { div[j] = QR.mul(div[j], root); if (j + 1 < ne) div[j] ^= div[j + 1]; } root = QR.mul(root, 2); }
    const blocks = []; let k = 0;
    for (let i = 0; i < nb; i++) {
      const dat = data.slice(k, k + sLen - ne + (i < nShort ? 0 : 1)); k += dat.length;
      const rem = new Array(ne).fill(0);
      for (const b of dat) { const f = b ^ rem.shift(); rem.push(0); for (let j = 0; j < ne; j++) rem[j] ^= QR.mul(div[j], f); }
      if (i < nShort) dat.push(0); blocks.push(dat.concat(rem));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) for (let j = 0; j < nb; j++) if (i !== sLen - ne || j >= nShort) all.push(blocks[j][i]);
    // motifs fixes
    const n = v * 4 + 17, M = [...Array(n)].map(() => new Array(n).fill(false)), F = [...Array(n)].map(() => new Array(n).fill(false));
    const set = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
    }
    const al = QR.align(v), la = al.length - 1;
    for (let i = 0; i <= la; i++) for (let j = 0; j <= la; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === la) || (i === la && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const fmt = mask => {
      const dd = mask; let r = dd; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((dd << 10) | r) ^ 0x5412, g = i => ((b >>> i) & 1) === 1; // correction M : bits de format 00
      for (let i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i));
      set(8, n - 8, true);
    };
    fmt(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const d = ((b >>> i) & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, d); set(c, a, d); }
    }
    let bi = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!F[y][x] && bi < all.length * 8) { M[y][x] = ((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; }
      }
    }
    const MK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const apply = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MK[m](x, y)) M[y][x] = !M[y][x]; };
    // pénalité simplifiée (suites de 5, carrés 2×2, équilibre clair/foncé) pour choisir le masque le plus lisible
    const score = () => {
      let p = 0, dark = 0;
      for (let y = 0; y < n; y++) for (const hz of [true, false]) {
        let run = 1;
        for (let x = 1; x < n; x++) { const a = hz ? M[y][x] : M[x][y], b = hz ? M[y][x - 1] : M[x - 1][y]; if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      }
      for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (M[y][x]) dark++;
      return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    };
    let best = 0, bs = Infinity;
    for (let m = 0; m < 8; m++) { apply(m); fmt(m); const sc = score(); if (sc < bs) { bs = sc; best = m; } apply(m); }
    apply(best); fmt(best);
    return M;
  },
  draw(cv, M, px) {
    const n = M.length, q = 4, sz = (n + 2 * q) * px; cv.width = cv.height = sz;
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, sz, sz); c.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (M[y][x]) c.fillRect((x + q) * px, (y + q) * px, px, px);
  }
};

/* ---------- montrer un sommet au groupe : le code QR ouvre CimeAvue qui entoure ce sommet ---------- */
const bvShareUrl = p => location.origin + location.pathname + '?voir=' + [p.lat.toFixed(5), p.lon.toFixed(5), Math.round(p.ele || 0)].join(',') + ',' + encodeURIComponent(p.name.split(' / ')[0].slice(0, 40));
function openShare(p) {
  const url = bvShareUrl(p); S.shareUrl = url; S.shareName = p.name.split(' / ')[0];
  QR.draw($('#qrCv'), QR.make(url), 6);
  $('#qrName').textContent = S.shareName + (p.ele ? ' · ' + fmtM(p.ele) + ' m' : '');
  $('#qrPanel').hidden = false;
}
// un code reçu : ?voir=lat,lon,altitude,nom
function bvReadShared() {
  const v = qs.get('voir'); if (!v) return null;
  const a = v.split(','), lat = +a[0], lon = +a[1], ele = +a[2], name = decodeURIComponent(a.slice(3).join(',') || '').trim();
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !name) return null;
  return { lat, lon, ele: isFinite(ele) ? ele : 0, name: name.slice(0, 80) };
}
const bvShared = bvReadShared();
if (bvShared) { const n = $('#shareNote'); n.hidden = false; n.textContent = `On te montre ${bvShared.name}${bvShared.ele ? ' (' + fmtM(bvShared.ele) + ' m)' : ''} : touche « Commencer », un cercle jaune l'entourera.`; }
function bvApplyShared() {
  if (!bvShared) return;
  let id = null;
  for (const q of S.peaks.values()) if (approxDist(q, bvShared) < 300) { id = q.id; break; }
  if (!id) { id = 'voir'; S.peaks.set(id, { id, name: bvShared.name, ele: bvShared.ele, lat: bvShared.lat, lon: bvShared.lon }); }
  S.track = id; $('#shareNote').hidden = true;
  try { history.replaceState(history.state, '', location.pathname + (S.demo ? '?demo=' + (SC.def ? SC.def.id : '1') : '')); } catch (e) {}
}
$('#pkShare').onclick = () => { const q = sheetPeak && bvPoint(sheetPeak.key); if (!q) return; $('#peakSheet').hidden = true; openShare(q); };
$('#qrClose').onclick = () => { $('#qrPanel').hidden = true; };
$('#qrSend').onclick = async () => {
  try { if (navigator.share) { await navigator.share({ title: 'CimeAvue', text: 'Regarde ' + S.shareName + ' :', url: S.shareUrl }); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(S.shareUrl); $('#qrMsg').textContent = 'Lien copié.'; } catch (e) { $('#qrMsg').textContent = S.shareUrl; }
};

/* ---------- soleil, lune et planètes : panneau en blocs, sous-page date et solstices ---------- */
const pad2 = n => String(n).padStart(2, '0');
const BV_ASTRO_IMG = { Soleil: 'astres/soleil.webp', Lune: 'astres/lune.webp', Mercure: 'astres/mercure.webp', Vénus: 'astres/venus.webp', Mars: 'astres/mars.webp', Jupiter: 'astres/jupiter.webp', Saturne: 'astres/saturne.webp', 'Cœur de la Voie lactée': 'astres/voie-lactee.webp' };
const BV_DIR8 = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const bvDir8 = az => BV_DIR8[Math.round(az / 45) % 8];
const bvDur = min => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${pad2(m)}` : `${m} min`; };
const bvF1 = n => n.toFixed(1).replace('.', ',');
function sunDateTime() {
  const [y, m, d] = ($('#sunDate').value || '').split('-').map(Number), mn = +$('#sunT').value;
  const dt = isFinite(y) && y ? new Date(y, m - 1, d, Math.floor(mn / 60), mn % 60) : new Date();
  return dt;
}
// une journée de soleil : durée entre lever et coucher (horizon plat), temps au-dessus de ta crête, plus haute hauteur
function sunDayStats(day) {
  let flat = 0, vis = 0, first = null, last = null, top = null, rise = null, set = null, prevUp = null;
  for (let i = 0; i <= 720; i++) {
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, i * 2), p = AS.sunPos(t, S.lat, S.lon);
    const up = p.alt > -0.27, v = up && !behindRidge(p);
    if (i < 720) { if (up) flat += 2; if (v) vis += 2; }
    if (v) { if (!first) first = t; last = t; }
    if (!top || p.alt > top.alt) top = { t, alt: p.alt, az: p.az };
    if (prevUp === false && up) rise = p.az;
    if (prevUp === true && !up) set = p.az;
    prevUp = up;
  }
  return { flat, vis, first, last, top, rise, set };
}
// instant du solstice : longitude écliptique du soleil à 90° (juin) ou 270° (décembre)
function solsticeAt(year, june) {
  // longitude apparente du soleil (Meeus, précise à 0,01°), plus fine que AS.sun pour dater le solstice
  const lam = d => { const T = d / 36525, M = D2R * (357.52911 + 35999.05029 * T), C = (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M); return 280.46646 + 36000.76983 * T + C - 0.00569 - 0.00478 * Math.sin(D2R * (125.04 - 1934.136 * T)); };
  const goal = june ? 90 : 270;
  let d = AS.days(new Date(Date.UTC(year, june ? 5 : 11, 21, 12)));
  for (let k = 0; k < 6; k++) { const e = ((lam(d) - goal) % 360 + 540) % 360 - 180; d -= e / 0.9856; }
  return new Date((d + 10957.5) * 86400000);
}
function bvMoonPhase(f) {
  const k = f.frac;
  if (k < 0.03) return 'Nouvelle lune';
  if (k > 0.97) return 'Pleine lune';
  if (Math.abs(k - 0.5) < 0.06) return f.waxing ? 'Premier quartier' : 'Dernier quartier';
  return k < 0.5 ? (f.waxing ? 'Premier croissant' : 'Dernier croissant') : (f.waxing ? 'Gibbeuse croissante' : 'Gibbeuse décroissante');
}
// icône de la lune avec sa vraie phase : l'image de la pleine lune, assombrie du côté non éclairé
const bvMoonImg = new Image(); bvMoonImg.src = BV_ASTRO_IMG.Lune;
function bvMoonIcon(f) {
  const cv = document.createElement('canvas'), n = 112; cv.width = cv.height = n; cv.setAttribute('aria-hidden', 'true');
  const paint = () => {
    const c = cv.getContext('2d'); c.drawImage(bvMoonImg, 0, 0, n, n);
    let im; try { im = c.getImageData(0, 0, n, n); } catch (e) { return; }
    const ci = 2 * f.frac - 1, si = Math.sqrt(Math.max(0, 1 - ci * ci)) * (f.waxing ? 1 : -1) * (S.lat < 0 ? -1 : 1), r = n / 2 * 0.96, d = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x + 0.5 - n / 2) / r, v = (y + 0.5 - n / 2) / r, q = 1 - u * u - v * v; if (q <= 0) continue;
      const l = u * si + Math.sqrt(q) * ci, s = 0.1 + 0.9 * Math.min(1, Math.max(0, (l + 0.04) / 0.08)), o = (y * n + x) * 4;
      d[o] *= s; d[o + 1] *= s; d[o + 2] *= s * 1.04;
    }
    c.putImageData(im, 0, 0);
  };
  if (bvMoonImg.complete && bvMoonImg.naturalWidth) paint(); else bvMoonImg.addEventListener('load', paint, { once: true });
  return cv;
}
function bvEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function bvImg(name) { const i = document.createElement('img'); i.src = BV_ASTRO_IMG[name]; i.alt = ''; i.decoding = 'async'; return i; }
function bvCard(icon, title, sub) {
  const card = bvEl('section', 'astro'), h = bvEl('header'), tx = bvEl('div');
  h.append(typeof icon === 'string' ? bvImg(icon) : icon); tx.append(bvEl('b', '', title)); if (sub) tx.append(bvEl('small', '', sub)); h.append(tx);
  const ul = bvEl('ul'); card.append(h, ul); return { card, ul };
}
function bvRow(ul, cls, time, text) { const li = bvEl('li', cls); if (time) li.append(bvEl('time', '', time)); li.append(bvEl('span', 'pn', text)); ul.append(li); return li; }
function refreshSun() {
  if (S.lat == null) { $('#sunNow').textContent = 'Position pas encore trouvée.'; $('#sunEv').textContent = ''; $('#sunWhen').textContent = 'Position pas encore trouvée.'; return; }
  const dt = sunDateTime(); $('#sunTv').textContent = hhmm(dt);
  if (S.showSun) S.sunAt = dt;
  const sp = bodyAt('sun', dt), mp = bodyAt('moon', dt), mf = AS.moonFrac(dt);
  const state = p => p.alt < -0.27 ? 'sous l\'horizon' : behindRidge(p) ? 'derrière ta crête' : 'visible au-dessus de ta crête';
  // sous-page : position du soleil et de la lune à l'heure choisie
  $('#sunNow').textContent = '';
  $('#sunNow').append(bvEl('div', '', `Soleil à ${hhmm(dt)} : direction ${Math.round(sp.az)}° (${bvDir8(sp.az)}), hauteur ${bvF1(sp.alt)}° (${state(sp)})`),
    bvEl('div', '', `Lune : ${Math.round(mf.frac * 100)} % éclairée, direction ${Math.round(mp.az)}° (${bvDir8(mp.az)}), hauteur ${bvF1(mp.alt)}° (${state(mp)})`));
  // page principale : le jour choisi, puis un bloc par astre
  const now = new Date(), day = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()), today = day.toDateString() === now.toDateString();
  const dayTxt = dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: day.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  const w = $('#sunWhen'); w.textContent = '';
  if (today) w.append(`Aujourd'hui, ${dayTxt} · ${hhmm(dt)}`);
  else { w.append(bvEl('b', '', dayTxt.charAt(0).toUpperCase() + dayTxt.slice(1) + ' · ' + hhmm(dt))); w.append(' (choisi avec le calendrier)'); }
  const box = $('#sunEv'); box.textContent = '';
  const st = sunDayStats(day);
  const sun = bvCard('Soleil', 'Soleil', st.vis ? `${bvDur(st.vis)} au-dessus de ta crête · plus haut à ${bvF1(st.top.alt)}°` : 'Caché par ta crête toute la journée');
  const sev = dayEvents('sun', day);
  if (!sev.length) bvRow(sun.ul, 'nfo', '', 'Aucun lever ni coucher ce jour-là');
  for (const e of sev.slice(0, 8)) bvRow(sun.ul, e.cls, e.t, e.text);
  if (st.top && st.top.alt > 0) bvRow(sun.ul, 'nfo', hhmm(st.top.t), `Au plus haut, plein ${bvDir8(st.top.az)}`);
  sun.ul.append(...[...sun.ul.children].sort((a, b) => (a.querySelector('time') || { textContent: '' }).textContent.localeCompare((b.querySelector('time') || { textContent: '' }).textContent)));
  box.append(sun.card);
  const md = AS.moonFrac(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 22));
  const moon = bvCard(bvMoonIcon(mf), 'Lune', `${bvMoonPhase(md)} · ${Math.round(md.frac * 100)} % éclairée ce soir`);
  const mev = dayEvents('moon', day);
  if (!mev.length) bvRow(moon.ul, 'nfo', '', 'Ni lever ni coucher ce jour-là');
  for (const e of mev.slice(0, 8)) bvRow(moon.ul, e.cls, e.t, e.text);
  box.append(moon.card);
  const pl = bvCard('Saturne', 'Planètes et Voie lactée', 'La nuit qui suit, en nuit noire, au-dessus de ta crête');
  const ne = nightEvents(day);
  if (!ne.length) bvRow(pl.ul, 'nfo', '', 'Ni planète ni Voie lactée visibles cette nuit-là');
  for (const e of ne) { const li = bvEl('li', 'pl'); li.append(bvImg(e.name in BV_ASTRO_IMG ? e.name : 'Saturne'), bvEl('span', 'pn', e.name), bvEl('span', 't', `${hhmm(e.first)} → ${hhmm(e.last)}`)); pl.ul.append(li); }
  box.append(pl.card);
  if (!$('#sunDay').hidden) refreshSols();
}
// sous-page : les deux solstices qui suivent le jour choisi, vus depuis ta position et ta crête
let bvSolsKey = '', bvSolsProf = null;
function refreshSols() {
  const box = $('#solsList');
  if (S.lat == null) { box.textContent = ''; return; }
  const dt = sunDateTime(), day = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()), key = day.valueOf() + '|' + S.lat.toFixed(3) + '|' + S.lon.toFixed(3);
  if (key === bvSolsKey && box.childElementCount && bvSolsProf === S.prof) return;
  box.textContent = ''; bvSolsKey = key; bvSolsProf = S.prof;
  const today = sunDayStats(day), y = day.getFullYear();
  const next = june => { let t = solsticeAt(y, june); if (t < day) t = solsticeAt(y + 1, june); return t; };
  const list = [next(false), next(true)].map(t => ({ t, june: t.getMonth() === 5 })).sort((a, b) => a.t - b.t), stats = [];
  for (const s of list) {
    const winter = (s.june && S.lat < 0) || (!s.june && S.lat >= 0), d0 = new Date(s.t.getFullYear(), s.t.getMonth(), s.t.getDate()), st = sunDayStats(d0);
    stats.push({ winter, st });
    const dd = Math.round((d0 - day) / 86400000);
    const c = bvCard('Soleil', winter ? 'Solstice d\'hiver' : 'Solstice d\'été',
      `${s.t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${hhmm(s.t)} · ${dd === 0 ? 'ce jour-là' : dd === 1 ? 'demain' : 'dans ' + dd + ' jours'}`);
    c.card.classList.add(winter ? 'sol-hiver' : 'sol-ete');
    const p = bvEl('p', '', winter ? 'Le jour le plus court de l\'année : le soleil se lève le plus au sud-est, monte le moins haut à midi et les reliefs au sud le cachent plus longtemps. Ensuite, les jours rallongent.'
      : 'Le jour le plus long de l\'année : le soleil se lève au nord-est, passe le plus haut à midi et se couche au nord-ouest. Ensuite, les jours raccourcissent.');
    if (S.lat < 0) p.textContent = winter ? 'Le jour le plus court de l\'année : le soleil monte le moins haut à midi. Ensuite, les jours rallongent.' : 'Le jour le plus long de l\'année : le soleil passe le plus haut à midi. Ensuite, les jours raccourcissent.';
    c.card.insertBefore(p, c.ul);
    bvRow(c.ul, 'nfo', '', `${winter ? 'Jour le plus court' : 'Jour le plus long'} : ${bvDur(st.flat)} entre lever et coucher (horizon plat)`);
    bvRow(c.ul, st.vis ? 'ok' : 'warn', '', st.vis ? `Soleil au-dessus de ta crête : ${bvDur(st.vis)}, de ${hhmm(st.first)} à ${hhmm(st.last)}` : 'Soleil caché par ta crête toute la journée');
    if (st.top) bvRow(c.ul, 'nfo', '', `Au plus haut à ${hhmm(st.top.t)} : ${bvF1(st.top.alt)}° au-dessus de l'horizon`);
    if (st.rise != null && st.set != null) bvRow(c.ul, 'nfo', '', `Se lève au ${Math.round(st.rise)}° (${bvDir8(st.rise)}), se couche au ${Math.round(st.set)}° (${bvDir8(st.set)})`);
    box.append(c.card);
  }
  // le jour choisi comparé aux deux solstices
  const w = stats.find(s => s.winter), su = stats.find(s => !s.winter);
  if (w && su) {
    const c = bvCard('Soleil', 'Le jour choisi', `${bvDur(today.vis)} de soleil au-dessus de ta crête`);
    c.card.querySelector('header img').style.opacity = '.75';
    bvRow(c.ul, 'nfo', '', `${bvDur(Math.max(0, today.vis - w.st.vis))} de plus qu'au solstice d'hiver`);
    bvRow(c.ul, 'nfo', '', `${bvDur(Math.max(0, su.st.vis - today.vis))} de moins qu'au solstice d'été`);
    box.prepend(c.card);
  }
}
function setSunNow() {
  const n = new Date(); $('#sunDate').value = `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}`; $('#sunT').value = n.getHours() * 60 + n.getMinutes();
  S.sunAt = null; refreshSun();
}
const bvSetTgl = (el, on) => el.setAttribute('aria-checked', String(!!on));
$('#sunBtn').onclick = () => { if (!$('#sunDate').value) setSunNow(); else refreshSun(); $('#sunPanel').hidden = false; };
$('#closeSun').onclick = () => { $('#sunPanel').hidden = true; $('#sunDay').hidden = true; };
$('#sunCal').onclick = () => { $('#sunDay').hidden = false; refreshSols(); $('#sunDay').scrollTop = 0; };
$('#sunDayBack').onclick = () => { $('#sunDay').hidden = true; };
$('#sunDate').oninput = refreshSun;
$('#sunT').oninput = () => { refreshSun(); };
$('#sunReset').onclick = () => { setSunNow(); refreshSols(); };
bvSetTgl($('#skyShow'), S.showSky);
$('#skyShow').onclick = () => { S.showSky = !S.showSky; lsSet('bv.sky', S.showSky ? '1' : '0'); bvSetTgl($('#skyShow'), S.showSky); };
bvSetTgl($('#sunShow'), S.showSun);
$('#sunShow').onclick = () => { S.showSun = !S.showSun; lsSet('bv.sun', S.showSun ? '1' : '0'); bvSetTgl($('#sunShow'), S.showSun); S.sunAt = S.showSun ? sunDateTime() : null; };

/* ---------- mode guide ---------- */
let guideSort = 'd', guideSel = null; // un seul bouton : le plus proche (distance) ou le plus haut (altitude)
const BV_GUIDE_ASC = { d: true, a: false };
// numéros fixes (ordre des distances) : changer de tri ne fait que réordonner la liste
function guideItems() {
  const base = S.vis.slice(0, 40).concat(S.hid, S.markVis).sort((a, b) => a.d - b.d);
  base.forEach((p, i) => { p.gn = i + 1; });
  const k = { d: p => p.d, a: p => p.ele }[guideSort], sg = BV_GUIDE_ASC[guideSort] ? 1 : -1;
  return base.slice().sort((a, b) => sg * (k(a) - k(b)) || a.gn - b.gn);
}
function heading() { return ((Math.atan2(S.basis.f[0], S.basis.f[1]) / D2R + S.manYaw + S.autoYaw + S.iosYaw + (S.front ? 180 : 0)) % 360 + 360) % 360; }
// Cap pour le plan : téléphone tenu à plat (dos vers le sol), l'axe de la caméra devient vertical et ne donne plus de direction ;
// on prend alors le haut du téléphone (vertical × droite), comme une boussole posée à plat.
function planHeading() {
  const b = S.basis;
  if (Math.abs(b.f[2]) < 0.8) return heading();
  const fx = -b.r[1], fy = b.r[0];
  if (Math.hypot(fx, fy) < 0.3) return heading();
  return ((Math.atan2(fx, fy) / D2R + S.manYaw + S.autoYaw + S.iosYaw + (S.front ? 180 : 0)) % 360 + 360) % 360;
}
function drawGuidePlan(items) {
  const cv = $('#guidePlan'), c = cv.getContext('2d'), W = cv.width, C = W / 2;
  c.clearRect(0, 0, W, W);
  const maxd = Math.max(10000, ...items.map(i => i.d)), R = Math.ceil(maxd / 10000) * 10000, sc = (C - 46) / R;
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.5; c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '20px system-ui,sans-serif'; c.textAlign = 'left';
  for (let k = 1; k <= 4; k++) { c.beginPath(); c.arc(C, C, R * k / 4 * sc, 0, 7); c.stroke(); c.fillText(Math.round(R * k / 4000) + ' km', C + 6, C - R * k / 4 * sc + 20); }
  // ta direction toujours en haut : le cône reste fixe et le plan (N, E, S, O et sommets) tourne en dessous
  const h = planHeading(), tz = Math.tan(S.fov * D2R / 2) / S.zoom, half = innerWidth > innerHeight ? Math.atan(tz) : Math.atan(tz * innerWidth / innerHeight); // cône : champ horizontal (grand côté en paysage)
  const at = (az, r) => { const t = (az - h) * D2R; return [C + Math.sin(t) * r, C - Math.cos(t) * r]; };
  c.fillStyle = 'rgba(255,200,87,.16)'; c.beginPath(); c.moveTo(C, C); c.arc(C, C, C - 36, -Math.PI / 2 - half, -Math.PI / 2 + half); c.closePath(); c.fill();
  c.textAlign = 'center'; c.font = '600 24px system-ui,sans-serif'; c.fillStyle = '#fff';
  for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['O', 270]]) { const [x, y] = at(a, C - 18); c.fillText(t, x, y + 8); }
  if (S.showSun && S.lat != null) { // lever et coucher réels du soleil, sur le bord de la boussole
    const sp = sunPath(S.sunAt || new Date());
    // course du jour entre le lever et le coucher : plus le soleil est haut, plus il se rapproche du centre
    const ro = C - 60, sr = alt => ro * (1 - Math.max(0, alt) / 90);
    if (sp.rise && sp.set) {
      const arc = sp.pts.filter(q => q.t > sp.rise.t && q.t < sp.set.t), pts = [sp.rise, ...arc, sp.set];
      c.beginPath(); pts.forEach((q, i) => { const [x, y] = at(q.az, sr(q.alt)); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,20,36,.6)'; c.lineWidth = 9; c.stroke(); c.strokeStyle = '#ffd36b'; c.lineWidth = 4; c.stroke();
      for (const q of arc) { // heures pleines
        if (q.t.getMinutes()) continue;
        const [x, y] = at(q.az, sr(q.alt)); c.fillStyle = q.vis ? '#ffd36b' : 'rgba(255,211,107,.5)'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
      }
    }
    c.font = '600 18px system-ui,sans-serif';
    for (const [e, nm] of [[sp.rise, 'Lever'], [sp.set, 'Coucher']]) {
      if (!e) continue;
      const [x0, y0] = at(e.az, 30), [x, y] = at(e.az, sr(e.alt)), [tx0, ty] = at(e.az, sr(e.alt) - 40);
      c.strokeStyle = 'rgba(255,157,66,.6)'; c.lineWidth = 3; c.setLineDash([6, 8]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#ff9d42'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill();
      c.lineWidth = 5; c.strokeStyle = 'rgba(8,20,36,.8)'; const t = nm + ' ' + hhmm(e.t), tw = c.measureText(t).width; const tx = Math.min(Math.max(tx0, tw / 2 + 12), W - tw / 2 - 12); c.fillStyle = 'rgba(8,20,36,.75)'; c.beginPath(); c.roundRect(tx - tw / 2 - 8, ty - 14, tw + 16, 30, 15); c.fill(); c.strokeText(t, tx, ty + 7); c.fillStyle = '#ffb867'; c.fillText(t, tx, ty + 7);
    }
    // position du moment : le soleil le jour, la lune la nuit (même échelle : plus il est haut, plus il est près du centre)
    const now = S.sunAt || new Date(), sun = AS.sunPos(now, S.lat, S.lon), day = sun.alt > -0.27, b = day ? sun : AS.moonPos(now, S.lat, S.lon);
    if (b.alt > -0.27) {
      const [x, y] = at(b.az, sr(b.alt)), hid = behindRidge(b);
      c.save(); c.globalAlpha = hid ? 0.6 : 1;
      let g = c.createRadialGradient(x, y, 8, x, y, 46);
      g.addColorStop(0, day ? 'rgba(255,225,150,.6)' : 'rgba(220,230,255,.45)'); g.addColorStop(1, 'rgba(255,225,150,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 46, 0, 7); c.fill();
      g = c.createRadialGradient(x - 4, y - 4, 0, x, y, 16);
      g.addColorStop(0, day ? '#fffef6' : '#fbfaf2'); g.addColorStop(1, day ? '#ffc85a' : '#cfcbbd');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill();
      if (hid) { c.setLineDash([5, 5]); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 24, 0, 7); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = 1; c.font = '600 18px system-ui,sans-serif';
      const t = (day ? 'Soleil ' : 'Lune ') + hhmm(now), tw = c.measureText(t).width, tx = Math.min(Math.max(x, tw / 2 + 12), W - tw / 2 - 12), ty = y + 44;
      c.fillStyle = 'rgba(8,20,36,.75)'; c.beginPath(); c.roundRect(tx - tw / 2 - 8, ty - 14, tw + 16, 30, 15); c.fill();
      c.fillStyle = day ? '#ffd36b' : '#eef2ff'; c.fillText(t, tx, ty + 7);
      c.restore();
    }
  }
  { // petite flèche rouge vers le nord, au bord de la boussole
    const t = -h * D2R, ux = Math.sin(t), uy = -Math.cos(t), px = -uy, py = ux, r1 = C - 52, r0 = C - 82;
    c.fillStyle = '#ff3b30'; c.strokeStyle = 'rgba(8,20,36,.8)'; c.lineWidth = 3; c.beginPath();
    c.moveTo(C + ux * r1, C + uy * r1); c.lineTo(C + ux * r0 + px * 13, C + uy * r0 + py * 13); c.lineTo(C + ux * (r0 + 7), C + uy * (r0 + 7)); c.lineTo(C + ux * r0 - px * 13, C + uy * r0 - py * 13); c.closePath(); c.stroke(); c.fill();
  }
  c.fillStyle = '#fff'; c.beginPath(); c.arc(C, C, 6, 0, 7); c.fill();
  const sel = items.find(p => p.key === guideSel);
  for (const p of items.filter(p => p !== sel).concat(sel ? [sel] : [])) { // le point choisi est dessiné en dernier, par-dessus
    const [x, y] = at(p.az, p.d * sc), on = p === sel;
    if (on) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); }
    c.fillStyle = on ? '#ffc857' : p.mark ? (BV_MK[p.kind] || BV_MK.other)[1] : p.hidden ? 'rgba(255,255,255,.45)' : '#7ec8ff'; c.beginPath(); c.arc(x, y, on ? 19 : 14, 0, 7); c.fill();
    c.fillStyle = '#0c1624'; c.font = `600 ${on ? 20 : 16}px system-ui,sans-serif`; c.fillText(String(p.gn), x, y + (on ? 7 : 6));
  }
}
let guideShown = [], guideDrawAt = 0;
function openGuide() {
  const items = guideItems(); guideShown = items;
  drawGuidePlan(items);
  const ul = $('#guideList'); ul.textContent = '';
  items.forEach(p => {
    const li = document.createElement('li'); if (p.key === guideSel) li.className = 'sel';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = p.gn;
    const nm = document.createElement('span'); nm.textContent = p.name;
    if (p.mark || p.hidden) { const hs = document.createElement('span'); hs.className = 'h'; hs.textContent = p.mark ? ` (${(BV_MK[p.kind] || BV_MK.other)[0].toLowerCase()}${p.hidden ? ', caché' : ''})` : ' (caché)'; nm.append(hs); }
    const m = document.createElement('span'); m.className = 'm'; m.textContent = p.mark ? `${mkDiff(p)} · ${km(p.d)} · ${Math.round(p.az)}°` : `${Math.round(p.ele).toLocaleString('fr-FR')} m · ${km(p.d)} · ${Math.round(p.az)}°`;
    li.append(n, nm, m);
    // premier toucher : le point est mis en évidence sur la boussole ; second toucher : la fiche
    li.onclick = () => { if (guideSel === p.key) openPeak(p); else { guideSel = p.key; for (const o of ul.children) o.classList.toggle('sel', o === li); drawGuidePlan(guideShown); } };
    ul.append(li);
  });
  $('#guidePanel').hidden = false;
  $('#gSort').setAttribute('aria-checked', String(guideSort === 'a'));
  $('#gsNear').classList.toggle('on', guideSort === 'd'); $('#gsHigh').classList.toggle('on', guideSort === 'a');
}
// panneau des repères : poser (ta position, ou le centre de la vue de haut), nommer, retirer
let markAt = null, markKind = 'car';
function openMarks(at) {
  markAt = at || (S.lat != null ? { lat: S.lat, lon: S.lon, here: true } : null);
  $('#markWhere').textContent = !markAt ? 'Position pas encore trouvée : tu pourras poser un repère dès que le GPS t’aura placé.' : markAt.here ? `Le repère sera posé à ta position${S.gpsAcc ? ' (±' + Math.round(S.gpsAcc) + ' m)' : ''}.` : 'Le repère sera posé au centre de la carte.';
  $('#markOk').disabled = !markAt; setMarkKind(markKind, true); refreshMarks();
  $('#markPanel').hidden = false;
}
function setMarkKind(k, keepName) {
  const old = BV_MK[markKind][0]; markKind = k;
  for (const b of $('#markKinds').children) { const on = b.dataset.k === k; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); }
  const n = $('#markName'); if (!keepName || !n.value || n.value === old) n.value = BV_MK[k][0];
}
function refreshMarks() {
  const ul = $('#markList'); ul.textContent = '';
  for (const m of S.markVis.length === S.marks.length ? S.markVis : S.marks.map(x => ({ key: x.id, mark: x, name: x.name, kind: x.kind }))) {
    const li = document.createElement('li'), go = document.createElement('button'), b = document.createElement('b'), on = S.track === m.key;
    go.className = 'mkGo' + (on ? ' on' : ''); go.setAttribute('aria-pressed', String(on));
    go.setAttribute('aria-label', (on ? 'Ne plus suivre ' : 'Suivre ') + m.name);
    const pin = new Image(); pin.src = mkPinURL(m.kind || (m.mark && m.mark.kind)); pin.alt = ''; pin.className = 'mkPin';
    b.textContent = m.name; go.append(pin, b);
    if (m.d != null) go.append(` · ${km(m.d)} · ${mkDiff(m)}${m.hidden ? ' · caché' : ''}`);
    if (on) { const t = document.createElement('span'); t.className = 'mkOn'; t.textContent = 'Suivi'; go.append(t); }
    // toucher un repère = le suivre (flèche dans la vue caméra), comme « Suivre ce point » de la fiche ; retoucher = ne plus le suivre
    go.onclick = () => {
      S.track = on ? null : m.key;
      if (on) { refreshMarks(); return; }
      $('#markPanel').hidden = true; $('#markMsg').textContent = ''; $('#guidePanel').hidden = true;
    };
    li.append(go);
    const del = document.createElement('button'); del.className = 'btn mkDel'; del.textContent = 'Retirer'; del.setAttribute('aria-label', 'Retirer le repère ' + m.name);
    del.onclick = () => { S.marks = S.marks.filter(x => x.id !== m.key); if (S.track === m.key) S.track = null; saveMarks(); refreshMarks(); if (!$('#guidePanel').hidden) openGuide(); };
    li.append(del); ul.append(li);
  }
  if (!S.marks.length) { const li = document.createElement('li'); li.textContent = 'Aucun repère pour l’instant. Pose-en un en arrivant au parking : tu le verras de partout, même caché.'; ul.append(li); }
}
for (const k in BV_MK) { const b = document.createElement('button'); b.className = 'btn'; b.dataset.k = k; const im = new Image(); im.src = mkPinURL(k); im.alt = ''; b.append(im, k === 'other' ? 'Autre' : BV_MK[k][0]); b.onclick = () => setMarkKind(k); $('#markKinds').append(b); }
$('#markOk').onclick = () => {
  if (!markAt) return;
  const g = DEM.get(markAt.lat, markAt.lon), name = ($('#markName').value || '').trim().slice(0, 40) || BV_MK[markKind][0];
  S.marks.push({ id: 'm' + Date.now().toString(36), name, kind: markKind, lat: +markAt.lat.toFixed(6), lon: +markAt.lon.toFixed(6), ele: isFinite(g) ? Math.round(g) : null, t: Date.now() });
  saveMarks(); refreshMarks(); $('#markMsg').textContent = `« ${name} » posé.`;
  if (!$('#guidePanel').hidden) openGuide();
};
$('#markClose').onclick = () => { $('#markPanel').hidden = true; $('#markMsg').textContent = ''; };
$('#guideMark').onclick = () => openMarks();
// vue de haut : viseur au centre, puis « Placer ici »
$('#tvMark').onclick = () => { TV.place = !TV.place; $('#tvPlace').hidden = !TV.place; drawTop(); };
$('#tvPlaceNo').onclick = () => { TV.place = false; $('#tvPlace').hidden = true; drawTop(); };
$('#tvPlaceOk').onclick = () => { const [la, lo] = tvLL(TV.cx, TV.cy); TV.place = false; $('#tvPlace').hidden = true; openMarks({ lat: la, lon: lo }); };
$('#guideBtn').onclick = () => { guideSel = null; openGuide(); }; $('#closeGuide').onclick = () => { $('#guidePanel').hidden = true; };
$('#gSort').onclick = () => { guideSort = guideSort === 'd' ? 'a' : 'd'; openGuide(); }; // bascule : le plus proche ↔ le plus haut
$('#gsNear').onclick = () => { guideSort = 'd'; openGuide(); }; $('#gsHigh').onclick = () => { guideSort = 'a'; openGuide(); };

/* ---------- options d'affichage et mode sobre ---------- */
function syncOpts() {
  document.documentElement.classList.toggle('eco', S.eco); // flou allégé en mode sobre
  for (const [id, on] of [['#optHidden', S.showHidden], ['#optEco', S.eco]]) { $(id).classList.toggle('sel', on); $(id).setAttribute('aria-pressed', String(on)); }
}
$('#optHidden').onclick = () => { S.showHidden = !S.showHidden; lsSet('bv.hidden', S.showHidden ? '1' : '0'); syncOpts(); };
$('#optEco').onclick = async () => {
  S.eco = !S.eco; lsSet('bv.eco', S.eco ? '1' : '0'); syncOpts();
  if (S.started && !S.demo) { try { await startCamera(); } catch (e) {} }
};
syncOpts();

/* ---------- démarrage ---------- */
// rotation libre : une app installée en 0.7.1 ou avant garde le portrait imposé par l'ancien manifeste jusqu'à ce qu'Android le relise
function bvFreeRotation() {
  try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('any').catch(() => {}); } catch (e) {}
}
bvFreeRotation();
async function begin(demo) {
  bvFreeRotation();
  S.demo = demo; DEM.demo = demo;
  $('#msg').textContent = '';
  try {
    if (!demo) { $('#cam').style.display = ''; $('#bg').style.display = ''; }
    if (demo) {
      $('#cam').style.display = 'none'; $('#bg').style.display = 'block';
      if (SC.def) { // vraie photo : vrai relief, vrais sommets autour du point de vue
        DEM.scene = true; S.lat = SC.def.lat; S.lon = SC.def.lon; sceneAdd();
        S.demoHeading = SC.def.heading; S.demoPitch = 6; // un peu levé : le bas de la photo reste à l'écran
      } else {
        S.lat = DEMO_BASE.lat; S.lon = DEMO_BASE.lon;
        for (const p of demoPeakList()) S.peaks.set(p.id, p);
        for (const p of demoPlaceList()) S.places.set(p.id, p);
        for (const p of demoHutList()) S.huts.set(p.id, p);
        demoColsDef.forEach((p, i) => S.cols.set('c' + i, demoAt(p, i, 'c'))); demoLakesDef.forEach((p, i) => S.lakes.set('l' + i, demoAt(p, i, 'l')));
      }
      bvApplyShared();
      S.started = true; computeSkyline(); showGpsBar(); $('#start').hidden = true; bvPushView();
      return;
    }
    $('#msg').textContent = 'Autorisations en cours…';
    await startSensors();
    await startCamera();
    await loadPeaksCache();
    bvApplyShared();
    const saved = lsGet('bv.gpx'); if (saved) { try { setGpx(saved, false); S.showGpx = lsGet('bv.gpxOn') === '1'; refreshGpxPanel(); } catch (e) {} }
    try { // en attendant le premier point GPS : la dernière position (moins de 30 min) affiche déjà relief et tracé
      const lp = JSON.parse(lsGet('bv.lastPos') || 'null');
      if (lp && Date.now() - lp.t < 30 * 60000 && S.lat == null) { S.lat = lp.lat; S.lon = lp.lon; S.provisional = true; onPosition(true); }
    } catch (e) {}
    startGps();
    S.started = true; showGpsBar(); $('#start').hidden = true; bvPushView();
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { bvWake = w; }).catch(() => {}); } catch (e) {}
  } catch (e) {
    $('#msg').textContent = (e && e.message) || String(e);
  }
}
$('#goBtn').onclick = () => begin(false);

/* ---------- retour à l'accueil et Quitter ---------- */
// Touche retour d'Android (ou geste retour) : elle ferme d'abord un panneau ouvert, puis revient à l'accueil ; sur l'accueil elle ferme l'app.
// CloseWatcher (Chrome 120+) reçoit la touche retour sans ajouter d'entrée à l'historique : c'est important, car Chrome ne laisse
// window.close() fermer l'app que si son historique n'a qu'une entrée (0.7.11 : « Quitter » ne marchait plus après un aller-retour).
// Sans CloseWatcher (Safari, Firefox), on garde une entrée d'historique pour la vue.
const BV_PANELS = ['#news', '#qrPanel', '#markPanel', '#peakSheet', '#coupe', '#sheet', '#album', '#sunDay', '#sunPanel', '#guidePanel', '#relPanel', '#dataPanel', '#gpxPanel', '#b3Opts', '#b3View', '#topView'];
let bvWatch = null;
function bvPushView() {
  if (typeof CloseWatcher === 'function') {
    if (bvWatch) return;
    try { const w = new CloseWatcher(); w.onclose = () => { if (bvWatch === w) bvWatch = null; bvBack(); }; bvWatch = w; return; } catch (e) { bvWatch = null; }
  }
  if (!history.state || !history.state.bvView) history.pushState({ bvView: true }, '');
}
function bvBack() {
  if (PH.on) { // photo importée : la touche retour ferme d'abord la fiche ou la carte postale, puis la photo
    const op = ['#peakSheet', '#sheet', '#phWhere'].find(id => !$(id).hidden);
    if (op) { $(op).hidden = true; if (op === '#sheet') card.snap = null; if (op === '#phWhere' && !PH.place) phClose(); else bvPushView(); return; }
    phClose(); if (S.started) bvPushView(); return;
  }
  if (!S.started) return;
  const open = BV_PANELS.find(id => !$(id).hidden);
  if (open) { $(open).hidden = true; bvPushView(); return; } // retour avec un panneau ouvert : on ferme juste le panneau
  bvGoHome();
}
function bvStopAll() {
  const v = $('#cam');
  if (v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; }
  removeEventListener('deviceorientationabsolute', onOrient, true);
  removeEventListener('deviceorientation', onOrient, true);
  if (bvGpsWatch != null) { navigator.geolocation.clearWatch(bvGpsWatch); bvGpsWatch = null; }
  if (bvWake) { bvWake.release().catch(() => {}); bvWake = null; }
}
function bvGoHome() {
  if (!S.started) return;
  if (bvWatch) { const w = bvWatch; bvWatch = null; w.destroy(); }
  try { if (!S.demo) { lsSet('bv.manYaw', S.manYaw); lsSet('bv.manPitch', S.manPitch); saveFov(); } } catch (e) {}
  if (!S.locked) setLocked(true);
  for (const id of BV_PANELS) if (id !== '#news') $(id).hidden = true;
  bvStopAll();
  if (S.demo) { // la démo ne laisse rien derrière elle : sommets, villages et refuges fictifs retirés, position oubliée
    if (SC.def) { sceneDrop(); S.demoPitch = 2; $('#sceneCredit').hidden = true; }
    for (const p of demoPeakList()) S.peaks.delete(p.id);
    for (const p of demoPlaceList()) S.places.delete(p.id);
    for (const p of demoHutList()) S.huts.delete(p.id);
    S.lat = S.lon = null; S.prof = null; S.demo = DEM.demo = false;
  }
  S.started = false; S.ori = null; S.haveAbs = false;
  $('#msg').textContent = ''; $('#start').hidden = false;
  renderUpdateStatus();
}
$('#homeBtn').onclick = () => { if (!bvWatch && history.state && history.state.bvView) history.back(); else bvGoHome(); };
addEventListener('popstate', () => { if (!bvWatch) bvBack(); });
// Une page web ne peut pas toujours se fermer elle-même (le navigateur l'interdit souvent, surtout dans un onglet) :
// on arrête d'abord caméra, GPS et boussole, puis on essaie de fermer ; sinon on explique comment faire.
$('#quitBtn').onclick = () => {
  bvStopAll();
  try { window.close(); } catch (e) {}
  setTimeout(() => {
    if (document.hidden) return;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    $('#msg').textContent = 'Caméra, GPS et boussole sont arrêtés. ' + (standalone
      ? 'Ferme CimeAvue avec la touche retour, ou depuis la liste des apps ouvertes.'
      : 'Tu peux fermer cet onglet.');
  }, 300);
};
$('#demoBtn').onclick = () => { $('#demoPick').hidden = false; $('#demoMsg').textContent = ''; };
$('#demoClose').onclick = () => { $('#demoPick').hidden = true; };
async function beginScene(id) {
  const msg = $('#demoMsg'), btns = [...document.querySelectorAll('#demoPick .scn')];
  msg.textContent = 'Chargement de la photo et du relief…'; btns.forEach(b => { b.disabled = true; });
  try { await loadScene(id); }
  catch (e) { msg.textContent = 'Démonstration indisponible pour l\u2019instant : vérifie ta connexion et réessaie.'; btns.forEach(b => { b.disabled = false; }); return false; }
  btns.forEach(b => { b.disabled = false; }); msg.textContent = '';
  $('#demoPick').hidden = true;
  const cr = $('#sceneCredit'); cr.textContent = SC.def.credit; cr.hidden = false;
  await begin(true);
  return true;
}
(function () {
  const box = $('#demoList');
  for (const sc of BV_SCENES) {
    const b = document.createElement('button'); b.className = 'scn'; b.type = 'button';
    b.innerHTML = `<img src="demo/${sc.id}-mini.webp" alt="" width="320" height="112"><span><b>${sc.name}</b><small>${sc.sub}</small></span>`;
    b.dataset.scene = sc.id;
    b.onclick = () => { if (sc.id === 'imag') { $('#demoPick').hidden = true; begin(true); } else beginScene(sc.id); }; box.appendChild(b);
  }
})();
$('#fovVal').textContent = S.fov + '°';
/* ---------- version et mises à jour (même principe que Mon Carnet de Salle) ---------- */
// sw.js installe et télécharge tout seul la nouvelle version, mais continue de servir l'ancienne
// tant que tu n'as pas touché « Installer » : aucune mise à jour ne s'installe d'elle-même.
const APP_VERSION='0.7.34';
const runningVersion = APP_VERSION;
const UPDATE_SEEN_KEY = 'bv.maj_vue', UPDATE_CHECK_MIN_MS = 30 * 60 * 1000;
let activeVersion = null, updateState = null, lastUpdateCheck = 0, newsOpen = false, newsTimer = null;
function compareVersions(a, b) {
  const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
const isUpdateReady = () => !!(activeVersion && compareVersions(activeVersion, runningVersion) > 0);
function swAsk(type, timeout = 2500) {
  const sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  if (!sw) return Promise.resolve(null);
  return new Promise(res => {
    const ch = new MessageChannel(), t = setTimeout(() => res(null), timeout);
    ch.port1.onmessage = e => { clearTimeout(t); res(e.data); };
    try { sw.postMessage({ type }, [ch.port2]); } catch (e) { clearTimeout(t); res(null); }
  });
}
async function refreshUpdateState() {
  const e = await swAsk('ETAT_MAJ');
  if (e && typeof e.version === 'string') { updateState = e; activeVersion = e.version; }
  return e;
}
function newsBetween(all, de, a) {
  const out = [];
  Object.keys(all || {}).filter(v => compareVersions(v, de) > 0 && compareVersions(v, a) <= 0).sort(compareVersions)
    .forEach(v => (Array.isArray(all[v]) ? all[v] : []).forEach(t => { if (t && !out.includes(t)) out.push(t); }));
  return out.length ? out : ['Petites corrections et améliorations.'];
}
function setUpdateStatusText(t) { if (!isUpdateReady()) $('#updStatus').textContent = t; }
function renderUpdateStatus() {
  const ready = isUpdateReady();
  $('#ver').textContent = $('#verLbl').textContent = 'Version ' + runningVersion;
  const b = $('#updBtn'); b.classList.toggle('pri', ready); b.textContent = ready ? 'Installer' : 'Vérifier';
  b.onclick = ready ? openUpdateNews : checkForUpdate;
  $('#dataBtn').classList.toggle('has-update', ready);
  $('#dataBtn').setAttribute('aria-label', ready ? 'Données et version, mise à jour disponible' : 'Données hors ligne');
  if (ready) $('#updStatus').textContent = 'Mise à jour téléchargée : version ' + activeVersion;
  // Sur l'accueil, la mise à jour prête reste annoncée (même après « Plus tard ») : un toucher rouvre « Nouvelle version ».
  const su = $('#startUpd'); su.hidden = !ready; su.textContent = ready ? `Nouvelle version ${activeVersion} disponible` : ''; su.onclick = openUpdateNews;
  clearTimeout(newsTimer); newsTimer = setTimeout(maybeShowUpdateNews, 1200);
}
// La fenêtre s'ouvre d'elle-même une seule fois par version, et seulement sur l'écran d'accueil :
// jamais pendant une observation. Ensuite, seuls la pastille et le bouton « Installer » la rouvrent.
function maybeShowUpdateNews() {
  if (S.started || newsOpen || !updateState || !isUpdateReady()) return;
  let seen = null; try { seen = localStorage.getItem(UPDATE_SEEN_KEY); } catch (e) {}
  if (seen === activeVersion) return;
  lsSet(UPDATE_SEEN_KEY, activeVersion);
  openUpdateNews();
}
async function openUpdateNews() {
  if (newsOpen) return;
  newsOpen = true;
  try {
    if (!updateState || updateState.version !== activeVersion) await refreshUpdateState();
    if (!updateState) return applyUpdate();
    $('#newsText').textContent = `La version ${activeVersion} est prête. Voici ce qui change\u00a0:`;
    const ul = $('#newsList'); ul.textContent = '';
    for (const t of newsBetween(updateState.nouveautes, runningVersion, activeVersion)) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    $('#news').hidden = false;
    const ok = await new Promise(res => { $('#newsOk').onclick = () => res(true); $('#newsLater').onclick = () => res(false); });
    $('#news').hidden = true;
    if (ok) return applyUpdate();
  } finally { newsOpen = false; }
}
async function checkForUpdate() {
  if (!('serviceWorker' in navigator)) { setUpdateStatusText('Mises à jour indisponibles sur ce navigateur.'); return; }
  setUpdateStatusText('Vérification…');
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { setUpdateStatusText("Mode hors ligne pas encore installé : relance l'application."); return; }
    lastUpdateCheck = Date.now();
    await reg.update();
    if (reg.installing || reg.waiting) setUpdateStatusText('Téléchargement de la mise à jour…'); // SW_ACTIVATED suivra
    else { const t = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); setUpdateStatusText(`À jour · vérifié à ${t}`); }
  } catch (e) { setUpdateStatusText('Vérification impossible : ' + (e.message || e.name || 'erreur inconnue')); }
}
async function applyUpdate() {
  try { lsSet('bv.manYaw', S.manYaw); lsSet('bv.manPitch', S.manPitch); saveFov(); } catch (e) {}
  if (updateState) await swAsk('ACCEPTER', 4000);
  location.reload();
}
renderUpdateStatus();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data; if (!d || d.type !== 'SW_ACTIVATED' || typeof d.version !== 'string') return;
    activeVersion = d.version; refreshUpdateState().then(renderUpdateStatus);
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => refreshUpdateState().then(e => { if (e) renderUpdateStatus(); }));
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => { lastUpdateCheck = Date.now(); reg.update().catch(() => {}); }).catch(() => {});
  refreshUpdateState().then(e => { if (e) renderUpdateStatus(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastUpdateCheck < UPDATE_CHECK_MIN_MS) return;
    lastUpdateCheck = Date.now();
    navigator.serviceWorker.getRegistration().then(reg => reg && reg.update()).catch(() => {});
  });
}
if (qs.get('demo') === '1') begin(true);
else if (BV_SCENES.some(sc => sc.id === qs.get('demo') && sc.id !== 'imag')) beginScene(qs.get('demo'));
/* ---------- tracé en 3D : bloc de relief incliné, photo aérienne IGN, tracé en pointillés, socle découpé ---------- */
// Un seul tracé : à l'import, on télécharge une fois la photo aérienne (IGN, Licence Ouverte) et un relief plus fin autour de lui,
// rangés dans le cache « belvedere-trace3d » (vidé quand le tracé change ou est supprimé). Rien n'est envoyé ailleurs.
// Le bloc est un carré Web Mercator autour du tracé (u, v de 0 à 1 sur le monde) : c'est la grille des tuiles, donc la photo tombe juste.
const B3 = { gl: null, open: false, built: null, az: 200, el: 40, dist: 3.4, tx: 0, tz: 0, ptr: new Map(), pinch: null, need: false, job: 0, drawAt: 0, belvKey: '' };
const B3_CACHE = 'belvedere-trace3d', B3_TEX = 2048, B3_N = 241, B3_EQ = 40075016.7;
const B3_OPT_DEF = { views: true, marks: true, me: true, time: true, night: true, peaks: true };
B3.opt = (() => { try { return Object.assign({}, B3_OPT_DEF, JSON.parse(lsGet('bv.b3opt') || '{}')); } catch (e) { return Object.assign({}, B3_OPT_DEF); } })();
const b3U = lon => (lon + 180) / 360;
const b3V = lat => { const s = Math.sin(lat * D2R); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const b3Lat = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) / D2R;
const b3Lon = u => u * 360 - 180;
const b3Ortho = (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg`;
const b3Dem = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
// cadrage du bloc : carré autour du tracé (marge 30 %, au moins 1,5 km de côté), zoom de la photo choisi pour tenir dans 4096 px
function b3Frame() {
  const pts = S.gpxPts; let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (const p of pts) { const u = b3U(p.lon), v = b3V(p.lat); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const lat = b3Lat((v0 + v1) / 2), mpu = B3_EQ * Math.cos(lat * D2R); // mètres au sol par unité u ou v
  const side = Math.max((u1 - u0) * 1.3, (v1 - v0) * 1.3, 1500 / mpu), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const zo = Math.max(10, Math.min(17, Math.floor(Math.log2(B3_TEX / (256 * side))))), zd = Math.max(8, Math.min(14, Math.floor(Math.log2(600 / (256 * side)))));
  const key = [zo, pts.length, pts[0].lat.toFixed(5), pts[0].lon.toFixed(5), pts[pts.length - 1].lat.toFixed(5), pts[pts.length - 1].lon.toFixed(5)].join('|');
  return { u0: cu - side / 2, v0: cv - side / 2, side, lat, mpu, zo, zd, key };
}
function b3Tiles(f, z) {
  const n = 2 ** z, out = [];
  for (let x = Math.floor(f.u0 * n); x <= Math.floor((f.u0 + f.side) * n); x++) for (let y = Math.floor(f.v0 * n); y <= Math.floor((f.v0 + f.side) * n); y++) out.push([x, y]);
  return out;
}
async function b3Get(c, url, net) {
  if (c) { const m = await c.match(url); if (m) return m.blob(); }
  if (!net) return null;
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) return null;
  if (c) { try { await c.put(url, r.clone()); } catch (e) {} }
  return r.blob();
}
// téléchargement unique, à l'import du tracé (et à l'ouverture de la vue 3D s'il manque quelque chose)
async function b3Download(ui) {
  if (S.demo || !S.gpxPts) return false;
  const f = b3Frame(), meta = b3Meta();
  if (meta && meta.key === f.key && !meta.fail) return true;
  let c = null;
  try { if (!meta || meta.key !== f.key) await caches.delete(B3_CACHE); c = await caches.open(B3_CACHE); } catch (e) { c = null; }
  const jobs = [...b3Tiles(f, f.zo).map(([x, y]) => b3Ortho(f.zo, x, y)), ...b3Tiles(f, f.zd).map(([x, y]) => b3Dem(f.zd, x, y))];
  let done = 0, fail = 0, bytes = 0;
  if (ui) { ui.prog.hidden = false; ui.prog.max = jobs.length; ui.prog.value = 0; ui.msg.textContent = 'Photo aérienne et relief fin pour la vue 3D…'; }
  const todo = jobs.slice();
  const worker = async () => {
    while (todo.length) {
      const u = todo.pop();
      try { const b = await b3Get(c, u, true); if (b) bytes += b.size; else fail++; } catch (e) { fail++; }
      done++; if (ui) ui.prog.value = done;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  lsSet('bv.b3', JSON.stringify({ key: f.key, n: jobs.length, fail, mo: Math.round(bytes / 1e5) / 10 }));
  if (ui) { ui.prog.hidden = true; ui.msg.textContent = fail ? `Vue 3D : ${fail} image(s) manquante(s) (hors France ou réseau) ; le relief ombré les remplace.` : `Données et vue 3D prêtes pour le mode hors ligne (photo aérienne : ${(Math.round(bytes / 1e5) / 10).toString().replace('.', ',')} Mo).`; }
  return !fail;
}
function b3Meta() { try { return JSON.parse(lsGet('bv.b3') || 'null'); } catch (e) { return null; } }
async function b3Forget() { lsSet('bv.b3', ''); try { await caches.delete(B3_CACHE); } catch (e) {} b3Free(); }

/* construction : relief fin (ou relief en mémoire, ou relief de la démo), photo (ou teinte d'altitude ombrée si elle manque) */
async function b3Build() {
  const f = b3Frame(), N = B3_N, net = navigator.onLine !== false;
  let c = null; try { c = await caches.open(B3_CACHE); } catch (e) {}
  // relief : tuiles Terrarium décodées à leur taille (jamais redimensionnées avant décodage : les canaux mélangés font des marches)
  const H = new Float32Array(N * N), nd = 2 ** f.zd, tl = b3Tiles(f, f.zd), dem = new Map();
  if (!S.demo) await Promise.all(tl.map(async ([x, y]) => {
    try {
      const b = await b3Get(c, b3Dem(f.zd, x, y), net); if (!b) return;
      const bm = await createImageBitmap(b), cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) a[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768;
      dem.set(x * 65536 + y, a);
    } catch (e) {}
  }));
  const px = (gx, gy) => { const t = dem.get((gx >> 8) * 65536 + (gy >> 8)); return t ? t[(gy & 255) * 256 + (gx & 255)] : NaN; };
  let lo = Infinity, hi = -Infinity, miss = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = f.u0 + f.side * i / (N - 1), v = f.v0 + f.side * j / (N - 1);
    let h;
    if (S.demo) h = demoElev(b3Lat(v), b3Lon(u));
    else {
      const X = u * nd * 256 - 0.5, Y = v * nd * 256 - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
      h = (px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx) * (1 - fy) + (px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx) * fy;
      if (!isFinite(h)) { h = DEM.get(b3Lat(v), b3Lon(u)); if (!isFinite(h)) { h = NaN; miss++; } }
    }
    H[j * N + i] = h; if (isFinite(h)) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  }
  if (!isFinite(lo) || miss > N * N * 0.3) return { err: 'Relief pas encore téléchargé pour ce tracé : connecte-toi une fois pour préparer la vue 3D.' };
  for (let i = 0; i < N * N; i++) if (!isFinite(H[i])) H[i] = lo;
  // photo : fond = teinte d'altitude ombrée (là où la photo manque : hors France, démo, hors ligne), puis les tuiles IGN par-dessus
  const sh = document.createElement('canvas'); sh.width = sh.height = N;
  const sg = sh.getContext('2d'), im = sg.createImageData(N, N), cell = f.side * f.mpu / (N - 1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, dx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / (2 * cell), dy = (H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i]) / (2 * cell);
    const sl = Math.max(0.35, Math.min(1.25, 0.85 + (-dx * 0.7 - dy * 0.7) * 0.9)), t = tvTint(H[k]);
    im.data[4 * k] = t[0] * sl; im.data[4 * k + 1] = t[1] * sl; im.data[4 * k + 2] = t[2] * sl; im.data[4 * k + 3] = 255;
  }
  sg.putImageData(im, 0, 0);
  const no = 2 ** f.zo, T = Math.min(B3_TEX, Math.ceil(f.side * no * 256 / 256) * 256 || 1024), base = document.createElement('canvas');
  base.width = base.height = T; const bg = base.getContext('2d'); bg.imageSmoothingEnabled = true; bg.drawImage(sh, 0, 0, T, T);
  let photo = 0;
  if (!S.demo) await Promise.all(b3Tiles(f, f.zo).map(async ([x, y]) => {
    try {
      const b = await b3Get(c, b3Ortho(f.zo, x, y), net); if (!b) return;
      const bm = await createImageBitmap(b), s = T / (f.side * no);
      bg.drawImage(bm, (x - f.u0 * no) * s, (y - f.v0 * no) * s, s + 0.6, s + 0.6); photo++;
    } catch (e) {}
  }));
  // profil du tracé sur ce relief : distance, altitude, temps de marche (méthode des guides)
  const hAt = (lat, lon) => { const i = (b3U(lon) - f.u0) / f.side * (N - 1), j = (b3V(lat) - f.v0) / f.side * (N - 1), a = Math.max(0, Math.min(N - 2, Math.floor(i))), b = Math.max(0, Math.min(N - 2, Math.floor(j))), fu = Math.min(1, Math.max(0, i - a)), fv = Math.min(1, Math.max(0, j - b)); return (H[b * N + a] * (1 - fu) + H[b * N + a + 1] * fu) * (1 - fv) + (H[(b + 1) * N + a] * (1 - fu) + H[(b + 1) * N + a + 1] * fu) * fv; };
  const pts = S.gpxPts, n = pts.length, d = new Float64Array(n), e = new Float32Array(n), t = new Float64Array(n);
  let up = 0, dn = 0, ref = null;
  for (let i = 0; i < n; i++) {
    e[i] = hAt(pts[i].lat, pts[i].lon);
    if (i) { d[i] = d[i - 1] + approxDist(pts[i], pts[i - 1]); const dv = e[i] - e[i - 1]; t[i] = t[i - 1] + walkSec(d[i] - d[i - 1], Math.max(dv, 0), Math.max(-dv, 0)); }
    if (ref == null) ref = e[i]; else if (e[i] - ref > 5) { up += e[i] - ref; ref = e[i]; } else if (ref - e[i] > 5) { dn += ref - e[i]; ref = e[i]; }
  }
  return { f, N, H, lo, hi, base, T, photo, tiles: b3Tiles(f, f.zo).length, hAt, prof: { d, e, t, up, dn } };
}

/* rendu WebGL : bloc texturé éclairé, parois du socle, ombre douce dessous */
const B3_VS = `#version 300 es
in vec3 p; in vec3 nm; in vec2 uv; uniform mat4 M; out vec2 vUv; out vec3 vN; out vec3 vP;
void main(){ vUv = uv; vN = nm; vP = p; gl_Position = M * vec4(p, 1.0); }`;
const B3_FS = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vN; in vec3 vP; uniform sampler2D T; uniform float top; out vec4 o;
void main(){
  vec3 L = normalize(vec3(-0.55, 0.75, -0.35)), N = normalize(vN);
  if (vUv.x < -1.5) { float r = length(vP.xz) / 1.75; o = vec4(0.0, 0.0, 0.0, 0.5 * (1.0 - smoothstep(0.55, 1.0, r))); return; }
  if (vUv.x < -0.5) { float k = clamp(vP.y / top, 0.0, 1.0); vec3 c = mix(vec3(0.10, 0.12, 0.15), vec3(0.27, 0.30, 0.34), k); o = vec4(c * (0.75 + 0.35 * abs(dot(N, normalize(vec3(-0.6, 0.0, 0.8))))), 1.0); return; }
  vec3 c = texture(T, vUv).rgb; float l = 0.62 + 0.55 * max(dot(N, L), 0.0) + 0.1 * N.y;
  o = vec4(c * l, 1.0);
}`;
function b3Mat(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
function b3Persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
function b3Look(e, c) {
  const z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], zl = Math.hypot(...z); z.forEach((v, i) => { z[i] = v / zl; });
  const x = [z[2], 0, -z[0]], xl = Math.hypot(...x) || 1; x.forEach((v, i) => { x[i] = v / xl; });
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
}
function b3Gl() {
  if (B3.gl) return B3.gl;
  const cv = $('#b3Gl'), gl = cv.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, B3_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, B3_FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  B3.gl = gl; B3.pr = pr; return gl;
}
// maillage : dessus (N × N), quatre parois du socle, ombre au sol ; y = altitude exagérée, x vers l'est, z vers le sud (bloc de -1 à 1)
function b3Mesh(B) {
  const gl = B3.gl, N = B.N, ex = 1.35, S1 = 2 / (B.f.side * B.f.mpu), base = B.lo - (B.hi - B.lo) * 0.18 - 40;
  const Y = h => (h - base) * S1 * ex; B.Y = Y; B.ex = ex; B.S1 = S1; B.hbase = base;
  const P = [], Nm = [], U = [], I = [];
  const at = (i, j) => [i / (N - 1) * 2 - 1, Y(B.H[j * N + i]), j / (N - 1) * 2 - 1];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = at(i, j); P.push(...p); U.push(i / (N - 1), j / (N - 1));
    const l = at(Math.max(0, i - 1), j), r = at(Math.min(N - 1, i + 1), j), u = at(i, Math.max(0, j - 1)), d = at(i, Math.min(N - 1, j + 1));
    const ax = [r[0] - l[0], r[1] - l[1], 0], az = [0, d[1] - u[1], d[2] - u[2]], n = [ax[1] * az[2] - ax[2] * az[1], ax[2] * az[0] - ax[0] * az[2], ax[0] * az[1] - ax[1] * az[0]], nl = Math.hypot(...n);
    Nm.push(-n[0] / nl, -n[1] / nl, -n[2] / nl);
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  B.top = Y(B.hi);
  const W = [], WN = [], WU = [], WI = [];
  const wall = (sel, nx, nz) => { const s = W.length / 3; for (let k = 0; k < N; k++) { const p = at(...sel(k)); W.push(p[0], p[1], p[2], p[0], 0, p[2]); WN.push(nx, 0, nz, nx, 0, nz); WU.push(-1, 0, -1, 0); if (k) { const a = s + (k - 1) * 2; WI.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } };
  wall(k => [k, 0], 0, -1); wall(k => [k, N - 1], 0, 1); wall(k => [0, k], -1, 0); wall(k => [N - 1, k], 1, 0);
  const g0 = W.length / 3; W.push(-1.9, -0.002, -1.9, 1.9, -0.002, -1.9, -1.9, -0.002, 1.9, 1.9, -0.002, 1.9); WN.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); WU.push(-2, 0, -2, 0, -2, 0, -2, 0); WI.push(g0, g0 + 2, g0 + 1, g0 + 1, g0 + 2, g0 + 3);
  const vao = (p, nm, uv, idx) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    const buf = (data, name, n) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); const l = gl.getAttribLocation(B3.pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); return b; };
    const bs = [buf(p, 'p', 3), buf(nm, 'nm', 3), buf(uv, 'uv', 2)], ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null); return { v, n: idx.length, bs: [...bs, ib] };
  };
  B.top3 = vao(P, Nm, U, I); B.wall3 = vao(W, WN, WU, WI); B.gnd = WI.length - 6;
  B.tex = gl.createTexture();
}
// la photo et le tracé (pointillés blancs ombrés ; de nuit en violet) peints dans la texture
function b3Paint(B) {
  const gl = B3.gl, T = B.T, cv = B.paint || (B.paint = document.createElement('canvas')); cv.width = cv.height = T;
  const g = cv.getContext('2d'); g.drawImage(B.base, 0, 0);
  const xy = p => [(b3U(p.lon) - B.f.u0) / B.f.side * T, (b3V(p.lat) - B.f.v0) / B.f.side * T];
  const pts = S.gpxPts.map(xy), lw = Math.max(5, T / 180);
  g.lineJoin = g.lineCap = 'round';
  const path = (a, b) => { g.beginPath(); for (let i = a; i <= b; i++) i === a ? g.moveTo(...pts[i]) : g.lineTo(...pts[i]); };
  path(0, pts.length - 1); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = lw * 1.9; g.stroke();
  g.setLineDash([lw * 2.2, lw * 1.6]); g.strokeStyle = '#fff'; g.lineWidth = lw; g.stroke();
  const ti = B.times;
  if (B3.opt.night && ti) for (const [a, b] of ti.nightRuns) { path(a, b); g.strokeStyle = '#b3a6ff'; g.stroke(); }
  g.setLineDash([]);
  gl.bindTexture(gl.TEXTURE_2D, B.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  B3.paintKey = b3PaintKey();
}
const b3PaintKey = () => [B3.opt.night, B3.built && B3.built.times && B3.built.times.key].join('|');
// heures de passage et nuit : départ choisi dans le panneau du tracé (ou maintenant), rythme choisi (ou mesuré sur le terrain)
function b3Times(B) {
  const { d, t } = B.prof, n = d.length, dep = S.gpxDep || new Date(), meas = S.gpxProf && gpxMeasured(), fac = meas || BV_PACE[S.gpxPace] || 1;
  const key = [Math.floor(dep / 60000), fac, n].join('|');
  if (B.times && B.times.key === key) return B.times;
  const at = i => new Date(dep.valueOf() + t[i] * fac * 1000), total = t[n - 1] * fac;
  const night = new Uint8Array(n), stepT = total > 5400 ? 3600 : 1800, ticks = [];
  let nextT = Math.ceil(dep / (stepT * 1000)) * stepT * 1000;
  for (let i = 0; i < n; i++) {
    const a = at(i); night[i] = AS.sunPos(a, S.gpxPts[i].lat, S.gpxPts[i].lon).alt < -0.27 ? 1 : 0;
    if (a.valueOf() >= nextT && i > 0 && i < n - 1) { if (d[n - 1] - d[i] > d[n - 1] * 0.04 && d[i] > d[n - 1] * 0.04) ticks.push({ i, at: new Date(nextT) }); nextT += stepT * 1000; while (nextT <= a.valueOf()) nextT += stepT * 1000; }
  }
  const nightRuns = [], changes = []; let s = -1;
  for (let i = 0; i < n; i++) {
    if (night[i] && s < 0) s = i;
    if (!night[i] && s >= 0) { nightRuns.push([Math.max(0, s - 1), i]); s = -1; }
    if (i && night[i] !== night[i - 1]) changes.push({ i, night: !!night[i], at: at(i) });
  }
  if (s >= 0) nightRuns.push([Math.max(0, s - 1), n - 1]);
  return (B.times = { key, dep, arr: at(n - 1), ticks, nightRuns, changes, night0: !!night[0], meas: !!meas });
}
function b3Free() {
  const B = B3.built, gl = B3.gl; B3.built = null;
  if (!B || !gl || !B.tex) return;
  gl.deleteTexture(B.tex);
  for (const m of [B.top3, B.wall3]) { gl.deleteVertexArray(m.v); m.bs.forEach(b => gl.deleteBuffer(b)); }
}
function b3Cam() {
  const B = B3.built, cv = $('#b3Gl'), W = cv.clientWidth, H = cv.clientHeight;
  const a = B3.az * D2R, e = B3.el * D2R, ty = B.top * 0.45, c = [B3.tx, ty, B3.tz];
  const eye = [c[0] + Math.sin(a) * Math.cos(e) * B3.dist, c[1] + Math.sin(e) * B3.dist, c[2] - Math.cos(a) * Math.cos(e) * B3.dist];
  // portrait : un peu plus de champ pour que le bloc tienne en largeur
  const fov = (W < H ? 46 : 32) * D2R;
  return { M: b3Mat(b3Persp(fov, W / H, 0.02, 60), b3Look(eye, c)), W, H, eye };
}
function b3Proj(C, x, y, z) {
  const m = C.M, X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Wc = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (Wc <= 0) return null;
  return [(X / Wc * 0.5 + 0.5) * C.W, (0.5 - Y / Wc * 0.5) * C.H];
}
// un point du bloc est-il caché par le relief, vu de la caméra ?
function b3Hidden(B, C, x, y, z) {
  const N = B.N, [ex, ey, ez] = C.eye;
  for (let k = 1; k < 40; k++) {
    const s = k / 40, px = x + (ex - x) * s, py = y + (ey - y) * s, pz = z + (ez - z) * s;
    if (px < -1 || px > 1 || pz < -1 || pz > 1) break;
    const i = Math.round((px + 1) / 2 * (N - 1)), j = Math.round((pz + 1) / 2 * (N - 1));
    if (B.Y(B.H[j * N + i]) > py + 0.004) return true;
  }
  return false;
}
function b3Draw() {
  B3.need = false;
  const B = B3.built, gl = B3.gl; if (!B || !gl || !B3.open) return;
  const cv = $('#b3Gl'), dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  if (b3PaintKey() !== B3.paintKey) b3Paint(B);
  const C = b3Cam();
  gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(B3.pr); gl.uniformMatrix4fv(gl.getUniformLocation(B3.pr, 'M'), false, C.M); gl.uniform1f(gl.getUniformLocation(B3.pr, 'top'), B.top);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, B.tex); gl.uniform1i(gl.getUniformLocation(B3.pr, 'T'), 0);
  // ombre au sol d'abord (transparente, sans profondeur), puis le bloc
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  gl.bindVertexArray(B.wall3.v); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, B.gnd * 4);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.drawElements(gl.TRIANGLES, B.gnd, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(B.top3.v); gl.drawElements(gl.TRIANGLES, B.top3.n, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
  b3Overlay(B, C, dpr);
}
// au-dessus du bloc : pastilles, heures, points de vue, repères, ta position, sommets (en 2D, toujours nets)
function b3Overlay(B, C, dpr) {
  const cv = $('#b3Ov'); cv.width = Math.round(C.W * dpr); cv.height = Math.round(C.H * dpr);
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, C.W, C.H);
  const P3 = (lat, lon, lift) => { const x = (b3U(lon) - B.f.u0) / B.f.side * 2 - 1, z = (b3V(lat) - B.f.v0) / B.f.side * 2 - 1; if (x < -1 || x > 1 || z < -1 || z > 1) return null; const y = B.Y(B.hAt(lat, lon)) + (lift || 0); const s = b3Proj(C, x, y, z); return s && { s, hid: b3Hidden(B, C, x, y, z) }; };
  const boxes = [], free = (x0, y0, x1, y1) => !boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
  const label = (txt, x, y, col, sub, alpha) => {
    g.font = '600 14px system-ui,sans-serif'; const w = Math.max(g.measureText(txt).width, sub ? (g.font = '500 12px system-ui,sans-serif', g.measureText(sub).width) : 0);
    for (const [ox, oy] of [[10, -4], [10, 14], [-w - 10, -4], [-w - 10, 14]]) {
      const x0 = x + ox, y0 = y + oy - 14, y1 = y0 + (sub ? 32 : 18);
      if (!free(x0 - 2, y0, x0 + w + 2, y1)) continue;
      boxes.push([x0 - 2, y0, x0 + w + 2, y1]);
      g.save(); g.globalAlpha = alpha || 1; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 5; g.fillStyle = col || '#fff';
      g.font = '600 14px system-ui,sans-serif'; g.fillText(txt, x0, y0 + 14);
      if (sub) { g.font = '500 12px system-ui,sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText(sub, x0, y0 + 29); }
      g.restore(); return true;
    }
    return false;
  };
  const drop = (x, y, col, r) => { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6; g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - r * 0.2, y - r, x - r, y - r * 1.5, x - r, y - r * 2.5); g.arc(x, y - r * 2.5, r, Math.PI, 0); g.bezierCurveTo(x + r, y - r * 1.5, x + r * 0.2, y - r, x, y); g.fill(); g.shadowBlur = 0; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - r * 2.5, r * 0.38, 0, 7); g.fill(); g.restore(); boxes.push([x - r, y - r * 3.5, x + r, y]); };
  const pts = S.gpxPts, n = pts.length, ti = (B3.opt.time || B3.opt.night) ? b3Times(B) : null, info = [];
  // ta position
  if (B3.opt.me && S.lat != null) {
    const q = P3(S.lat, S.lon, 0.004);
    if (q) { const [x, y] = q.s; g.save(); g.fillStyle = 'rgba(47,140,240,.25)'; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.fillStyle = '#2f8cf0'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke(); g.restore(); boxes.push([x - 16, y - 16, x + 16, y + 16]); label('Toi', x + 8, y, '#9fd0ff'); }
    else info.push('Tu es hors du bloc (' + km(approxDist(S, pts[0])) + ' du départ).');
  }
  // départ et arrivée (une seule pastille si la boucle revient au départ)
  const loop = approxDist(pts[0], pts[n - 1]) < 120;
  const a = P3(pts[0].lat, pts[0].lon), z = P3(pts[n - 1].lat, pts[n - 1].lon);
  if (z && !loop) { drop(...z.s, '#3fbf4a', 11); label('Arrivée', z.s[0] + 4, z.s[1] - 26, '#fff', ti && B3.opt.time ? 'vers ' + hhmmF(ti.arr) : ''); }
  if (a) { drop(...a.s, '#e0483e', 11); label(loop ? 'Départ et arrivée' : 'Départ', a.s[0] + 4, a.s[1] - 26, '#fff', ti && B3.opt.time ? hhmmF(ti.dep) + (loop ? ' → ' + hhmmF(ti.arr) : '') : ''); }
  // nuit : où elle tombe (ou se lève) sur le parcours
  if (ti && B3.opt.night) {
    for (const c of ti.changes) {
      const q = P3(pts[c.i].lat, pts[c.i].lon, 0.003); if (!q) continue;
      const [x, y] = q.s; b3Moon(g, x, y, c.night); boxes.push([x - 12, y - 12, x + 12, y + 12]);
      label(c.night ? 'Nuit dès ' + hhmmF(c.at) : 'Jour dès ' + hhmmF(c.at), x + 6, y, c.night ? '#c9bfff' : '#ffd98a', '', q.hid ? 0.55 : 1);
    }
    if (!ti.changes.length && ti.night0) info.push('Tout le parcours de nuit (violet).');
  }
  // points de vue : les belvédères du tracé (le plus de sommets visibles)
  if (B3.opt.views && S.gpxBelv && S.gpxBelv.tops) for (const t of S.gpxBelv.tops) {
    const p = pts[t.i]; if (!p || (!loop && approxDist(p, pts[n - 1]) < 250) || approxDist(p, pts[0]) < 250) continue; // au départ ou à l'arrivée : leur pastille suffit
    const q = P3(p.lat, p.lon, 0.004); if (!q) continue;
    const [x, y] = q.s; b3Eye(g, x, y - 16); boxes.push([x - 13, y - 30, x + 13, y]);
    label(`${t.vis.length} sommets en vue`, x + 8, y - 16, '#ffd98a', '', q.hid ? 0.55 : 1);
  }
  else if (B3.opt.views && S.gpxPts && !S.gpxBelv && S.peaks.size) info.push('Points de vue : calcul en cours…');
  // repères enregistrés
  if (B3.opt.marks) for (const m of S.marks) {
    const q = P3(m.lat, m.lon, 0.004); if (!q) continue;
    const [x, y] = q.s; drawMkPin(g, m.kind, x, y - 14, 12, q.hid); boxes.push([x - 13, y - 27, x + 13, y]);
    if (m.name) label(m.name, x + 6, y - 14, '#fff', '', q.hid ? 0.6 : 1);
  }
  // heures de passage : un rond blanc sur le tracé à chaque heure (ou demi-heure)
  if (ti && B3.opt.time) for (const k of ti.ticks) {
    const q = P3(pts[k.i].lat, pts[k.i].lon, 0.003); if (!q || q.hid) continue;
    const [x, y] = q.s; g.save(); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.stroke(); g.fill(); g.restore(); boxes.push([x - 5, y - 5, x + 5, y + 5]);
    label(hhmmF(k.at), x, y, '#ffe9a8');
  }
  // sommets : les plus hauts du bloc, nom et altitude
  if (B3.opt.peaks) {
    const pk = [...S.peaks.values()].filter(p => p.name && isFinite(p.ele)).map(p => ({ p, q: P3(p.lat, p.lon, 0.002) })).filter(o => o.q && !o.q.hid).sort((a, b) => b.p.ele - a.p.ele).slice(0, 12);
    for (const { p, q } of pk) {
      const [x, y] = q.s; if (!free(x - 6, y - 10, x + 6, y)) continue;
      if (!label(p.name.split(' / ')[0], x + 2, y - 4, '#fff', p.ele.toLocaleString('fr-FR') + ' m')) continue; // pas de place pour le nom : pas de triangle seul
      g.save(); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y - 10); g.lineTo(x + 6, y); g.closePath(); g.fill(); g.restore(); boxes.push([x - 6, y - 10, x + 6, y]);
    }
  }
  $('#b3Note').textContent = info.join(' '); $('#b3Note').hidden = !info.length;
}
function b3Eye(g, x, y) {
  g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 6; g.fillStyle = '#e8a320'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 8, y); g.quadraticCurveTo(x, y - 8, x + 8, y); g.quadraticCurveTo(x, y + 8, x - 8, y); g.fill();
  g.fillStyle = '#e8a320'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.restore();
}
function b3Moon(g, x, y, night) {
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5; g.fillStyle = night ? '#3b2f7a' : '#c98a14'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  g.fillStyle = night ? '#e6e0ff' : '#ffe08a';
  if (night) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = '#3b2f7a'; g.beginPath(); g.arc(x + 3, y - 2, 5.2, 0, 7); g.fill(); }
  else { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); }
  g.restore();
}
function b3Ask() { if (!B3.need) { B3.need = true; requestAnimationFrame(b3Draw); } }
function b3Head() {
  const B = B3.built, P = B && B.prof; if (!P) return;
  $('#b3Name').textContent = S.gpxName || 'Ton tracé';
  $('#b3Info').textContent = `${km(P.d[P.d.length - 1])} · ↗ ${Math.round(P.up).toLocaleString('fr-FR')} m · ↘ ${Math.round(P.dn).toLocaleString('fr-FR')} m`;
}
function b3Reset() { B3.az = 200; B3.el = 40; B3.tx = 0; B3.tz = 0; const cv = $('#b3Gl'); B3.dist = cv.clientWidth < cv.clientHeight ? 5.7 : 3.9; b3Ask(); }
async function openB3() {
  if (!S.gpxPts) return;
  $('#gpxPanel').hidden = true; $('#topView').hidden = true; $('#b3View').hidden = false; B3.open = true;
  const msg = $('#b3Msg'); msg.hidden = false; msg.textContent = 'Préparation du relief en 3D…';
  if (!b3Gl()) { msg.textContent = 'Ce téléphone ne sait pas afficher la 3D (WebGL 2). La carte à plat reste disponible.'; return; }
  const job = ++B3.job, f = b3Frame();
  if (!B3.built || B3.built.f.key !== f.key) {
    b3Free();
    const meta = b3Meta();
    if (!S.demo && navigator.onLine !== false && (!meta || meta.key !== f.key || meta.fail)) { msg.textContent = 'Téléchargement de la photo aérienne…'; await b3Download(null); }
    if (job !== B3.job) return;
    let B; try { B = await b3Build(); } catch (e) { B = { err: 'Échec de la préparation : ' + e.message }; }
    if (job !== B3.job || !B3.open) return;
    if (B.err) { msg.textContent = B.err; return; }
    b3Mesh(B); B3.built = B; B3.paintKey = '';
    b3Reset();
  }
  // points de vue : calculés depuis le profil du tracé (la vue caméra le fait aussi ; ici, sans attendre la position)
  if (!S.gpxProf && B3.built) S.gpxProf = { d: B3.built.prof.d, e: B3.built.prof.e, t: B3.built.prof.t };
  if (!S.demo && S.gpxPts) { const bx = gpxBox(), r = { a: bx.a - 0.6, b: bx.b + 0.6, c: bx.c - 0.8, d: bx.d + 0.8 }; const [x0, y0] = DEM.xy(r.b, r.c), [x1, y1] = DEM.xy(r.a, r.d); await ensureTiles({ x0: Math.max(0, Math.floor(x0)), x1: Math.min(1023, Math.floor(x1)), y0: Math.max(0, Math.floor(y0)), y1: Math.min(1023, Math.floor(y1)) }, false); }
  belvMaybe();
  msg.hidden = true; b3Head(); b3Opts(); bvPushView(); b3Ask();
}
function closeB3() { $('#b3View').hidden = true; $('#b3Opts').hidden = true; B3.open = false; }
function b3Opts() { for (const k in B3_OPT_DEF) { const b = $('#b3o_' + k); if (b) b.setAttribute('aria-checked', String(!!B3.opt[k])); } }
for (const k in B3_OPT_DEF) $('#b3o_' + k).onclick = () => { B3.opt[k] = !B3.opt[k]; lsSet('bv.b3opt', JSON.stringify(B3.opt)); b3Opts(); b3Ask(); };
$('#b3Layers').onclick = () => { $('#b3Opts').hidden = !$('#b3Opts').hidden; };
$('#b3OptsOk').onclick = () => { $('#b3Opts').hidden = true; };
$('#b3Flat').onclick = () => { closeB3(); openTop(); };
$('#b3Home').onclick = b3Reset;
$('#b3Back').onclick = closeB3;
$('#gpxTopBtn').onclick = () => openB3(); $('#tv3d').onclick = () => { closeTop(); openB3(); };
// tourner d'un doigt (glisser), zoomer et déplacer à deux doigts, molette ; double toucher : vue de départ
(() => {
  const cv = $('#b3Ov'); let lastTap = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); B3.ptr.set(e.pointerId, [e.clientX, e.clientY]); B3.pinch = null; if (B3.ptr.size === 1) { const t = performance.now(); if (t - lastTap < 300) b3Reset(); lastTap = t; } });
  cv.addEventListener('pointermove', e => {
    if (!B3.ptr.has(e.pointerId) || !B3.built) return;
    const [ox, oy] = B3.ptr.get(e.pointerId); B3.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (B3.ptr.size === 1) { B3.az = (B3.az + (e.clientX - ox) * 0.35 + 360) % 360; B3.el = Math.max(14, Math.min(85, B3.el + (e.clientY - oy) * 0.25)); b3Ask(); return; }
    const [p, q] = [...B3.ptr.values()], dd = Math.hypot(p[0] - q[0], p[1] - q[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (B3.pinch) {
      B3.dist = Math.max(1.2, Math.min(9, B3.dist * B3.pinch.d / Math.max(dd, 1)));
      const k = B3.dist / ($('#b3Gl').clientHeight || 600) * 1.1, a = B3.az * D2R, sx = mx - B3.pinch.x, sy = my - B3.pinch.y;
      B3.tx = Math.max(-1, Math.min(1, B3.tx + (Math.cos(a) * sx - Math.sin(a) * sy) * k)); B3.tz = Math.max(-1, Math.min(1, B3.tz + (Math.sin(a) * sx + Math.cos(a) * sy) * k));
      b3Ask();
    }
    B3.pinch = { d: dd, x: mx, y: my };
  });
  const up = e => { B3.ptr.delete(e.pointerId); B3.pinch = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); B3.dist = Math.max(1.2, Math.min(9, B3.dist * Math.exp(e.deltaY * 0.0015))); b3Ask(); }, { passive: false });
  addEventListener('resize', () => { if (B3.open) b3Ask(); });
})();
// ta position et les points de vue qui arrivent : rafraîchis une fois par seconde quand la vue est ouverte
setInterval(() => {
  if (!B3.open || !B3.built) return;
  const k = [S.lat, S.lon, S.gpxBelv && S.gpxBelv.tops && S.gpxBelv.tops.length, S.marks.length, S.peaks.size, Math.floor(Date.now() / 60000)].join('|');
  if (k !== B3.belvKey) { B3.belvKey = k; b3Ask(); }
}, 1000);

/* ---------- photo importée : les sommets nommés sur une photo prise hors de l'app ---------- */
// La photo reste dans le téléphone. Le lieu vient de sa position GPS (EXIF) ou de ton choix ; le cap, la visée,
// l'inclinaison et le champ de vision sont trouvés en calant la crête calculée sur la ligne entre ciel et montagne de la photo.
const PH = { on: false, saved: null, cv: null, w: 0, h: 0, exif: {}, date: null, place: null, cam: null, cands: [], ci: 0, fine: null, sky: null, ptr: new Map(), g: null, tok: 0, hits: [], lay: null, err: null, fKnown: false, drawAsk: false };
// lecture des données EXIF d'un JPEG : position GPS, direction, date, focale équivalente 24×36
function phExif(buf) {
  const out = {};
  try {
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return out;
    let o = 2;
    while (o + 10 <= v.byteLength) {
      const m = v.getUint16(o); if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) break;
      if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) { phTiff(v, o + 10, out); break; }
      o += 2 + v.getUint16(o + 2);
    }
  } catch (e) {}
  return out;
}
function phTiff(v, t, out) {
  const le = v.getUint16(t) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
  const rat = p => { const d = u32(p + 4); return d ? u32(p) / d : NaN; };
  const at = (type, cnt, vo) => ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] || 1) * cnt <= 4 ? vo : t + u32(vo);
  const str = (cnt, p) => { let s = ''; for (let i = 0; i < cnt && p + i < v.byteLength; i++) { const c = v.getUint8(p + i); if (!c) break; s += String.fromCharCode(c); } return s; };
  const ifd = (p, cb) => {
    if (!p || t + p + 2 > v.byteLength) return;
    const n = u16(t + p);
    for (let i = 0; i < n; i++) { const e = t + p + 2 + i * 12; if (e + 12 > v.byteLength) return; try { cb(u16(e), u16(e + 2), u32(e + 4), e + 8); } catch (er) {} }
  };
  let exifP = 0, gpsP = 0;
  ifd(u32(t + 4), (tag, type, cnt, vo) => { if (tag === 0x8769) exifP = u32(vo); else if (tag === 0x8825) gpsP = u32(vo); });
  ifd(exifP, (tag, type, cnt, vo) => {
    const p = at(type, cnt, vo);
    if (tag === 0x9003) out.date = str(cnt, p);
    else if (tag === 0x9011) out.off = str(cnt, p);
    else if (tag === 0xA405) out.f35 = type === 3 ? u16(p) : u32(p);
  });
  const g = {};
  ifd(gpsP, (tag, type, cnt, vo) => {
    const p = at(type, cnt, vo);
    if (tag === 1 || tag === 3 || tag === 16) g[tag] = String.fromCharCode(v.getUint8(p));
    else if (tag === 2 || tag === 4) g[tag] = rat(p) + rat(p + 8) / 60 + rat(p + 16) / 3600;
    else if (tag === 5) g[5] = v.getUint8(p);
    else if (tag === 6 || tag === 17) g[tag] = rat(p);
  });
  if (isFinite(g[2]) && isFinite(g[4]) && (g[2] || g[4])) { out.lat = g[1] === 'S' ? -g[2] : g[2]; out.lon = g[3] === 'W' ? -g[4] : g[4]; }
  if (isFinite(g[17])) out.dir = g[17];
}
function phDate(x) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(x.date || ''); if (!m || m[1] === '0000') return null;
  const o = /^([+-])(\d\d):(\d\d)/.exec(x.off || '');
  if (o) return new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (o[1] === '-' ? -1 : 1) * (o[2] * 60 + +o[3]) * 60000);
  return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}
// champ de vision sur le grand côté, d'après la focale équivalente (définie sur la diagonale 24×36)
const phFov35 = (f35, w, h) => 2 * Math.atan(21.633 / f35 * Math.max(w, h) / Math.hypot(w, h)) / D2R;
// orientation de l'appareil : cap du centre de la photo, visée (vers le haut +), inclinaison de l'horizon, champ du grand côté
function phBasis(c) {
  const h = c.h * D2R, t = c.t * D2R, r = c.r * D2R, cr = Math.cos(r), sr = Math.sin(r);
  const r0 = [Math.cos(h), -Math.sin(h), 0], u0 = [-Math.sin(h) * Math.sin(t), -Math.cos(h) * Math.sin(t), Math.cos(t)];
  return { r: r0.map((x, i) => x * cr + u0[i] * sr), u: u0.map((x, i) => x * cr - r0[i] * sr), f: [Math.sin(h) * Math.cos(t), Math.cos(h) * Math.cos(t), Math.sin(t)] };
}
// crête fine (pas de quelques centièmes de degré) sur la largeur de la photo, pour un 100 mm comme pour un grand angle
function phFineProf(c) {
  const half = Math.atan(Math.tan(c.F * D2R / 2) * Math.hypot(PH.w, PH.h) / Math.max(PH.w, PH.h)) / D2R + Math.abs(c.t) * 0.2 + 1.5;
  const step = Math.max(0.02, Math.min(0.25, c.F / 900)), a0 = c.h - half, n = Math.ceil(2 * half / step) + 1;
  const el = new Float32Array(n), cos0 = Math.cos(S.lat * D2R);
  for (let i = 0; i < n; i++) {
    const az = (a0 + i * step) * D2R, sa = Math.sin(az), ca = Math.cos(az);
    let best = -90;
    for (let d = 150; d <= 80000; d += Math.max(40, d * 0.008)) { // même départ que la crête de la vue caméra (150 m)
      const hh = DEM.get(S.lat + ca * d / RE / D2R, S.lon + sa * d / (RE * cos0) / D2R);
      if (!isFinite(hh)) continue;
      const a = Math.atan2(hh - S.h0 - d * d / (2 * RE) * 0.87, d) / D2R;
      if (a > best) best = a;
    }
    el[i] = best;
  }
  return { a0, step, el, h: c.h, F: c.F };
}
function phHz(az, fine) {
  if (fine) {
    const f = ((az - fine.a0) % 360 + 540) % 360 - 180;
    const k = f / fine.step, i = Math.floor(k);
    if (i >= 0 && i < fine.el.length - 1) return fine.el[i] + (fine.el[i + 1] - fine.el[i]) * (k - i);
  }
  return horizonAt(az);
}
// ligne entre ciel et relief, colonne par colonne, sur une copie réduite de la photo (480 px sur le grand côté)
function phSkyline() {
  const L = 480, k = L / Math.max(PH.w, PH.h), w = Math.max(8, Math.round(PH.w * k)), h = Math.max(8, Math.round(PH.h * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.filter = 'blur(1px)'; cx.drawImage(PH.cv, 0, 0, w, h); cx.filter = 'none';
  const d = cx.getImageData(0, 0, w, h).data, ys = new Float32Array(w).fill(NaN);
  for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let y = 1; y < 4; y++) { const i = 4 * (y * w + x); r += d[i] / 3; g += d[i + 1] / 3; b += d[i + 2] / 3; }
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 75 && b < r + 12) continue; // haut de colonne sombre et pas bleu : ce n'est pas du ciel
    for (let y = 4; y < h - 2; y++) {
      const i = 4 * (y * w + x), j = i + 4 * w;
      const dd = Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b), d2 = Math.abs(d[j] - r) + Math.abs(d[j + 1] - g) + Math.abs(d[j + 2] - b);
      if (dd > 16 && d2 > 16) { if (y < h * 0.96) ys[x] = y; break; }
      r += (d[i] - r) * 0.12; g += (d[i + 1] - g) * 0.12; b += (d[i + 2] - b) * 0.12; // le ciel change doucement de couleur en descendant
    }
  }
  let n = 0; for (const y of ys) if (y === y) n++;
  return { ys, w, h, n };
}
// écart moyen (en pixels de la copie réduite) entre la ligne du ciel de la photo et la crête calculée, pour une orientation donnée
function phCost(c, fine, cap) {
  const sk = PH.sky, B = phBasis(c), f = (Math.max(sk.w, sk.h) / 2) / Math.tan(c.F * D2R / 2), ppd = f * D2R;
  let s = 0, n = 0;
  for (let x = 0; x < sk.w; x += 2) {
    const y = sk.ys[x]; if (y !== y) continue;
    const px = x + 0.5 - sk.w / 2, py = sk.h / 2 - y;
    const dx = px * B.r[0] + py * B.u[0] + f * B.f[0], dy = px * B.r[1] + py * B.u[1] + f * B.f[1], dz = px * B.r[2] + py * B.u[2] + f * B.f[2];
    const az = Math.atan2(dx, dy) / D2R, el = Math.atan2(dz, Math.hypot(dx, dy)) / D2R;
    s += Math.min(Math.abs(el - phHz(az, fine)) * ppd, cap); n++;
  }
  return n ? s / n : Infinity;
}
// 1. recherche grossière sur tout le tour (ou autour de la direction EXIF), 2. affinage des meilleures pistes
function phSearch() {
  const sk = PH.sky, cols = [];
  for (let x = 0; x < sk.w; x += Math.max(1, Math.floor(sk.w / 160))) if (sk.ys[x] === sk.ys[x]) cols.push(x);
  const L = Math.max(sk.w, sk.h), fovs = PH.fKnown ? [PH.F0 * 0.97, PH.F0, PH.F0 * 1.03] : [18, 24, 30, 38, 46, 55, 64, 74, 84];
  const res = [], r = new Float64Array(cols.length), th = new Float64Array(cols.length), el = new Float64Array(cols.length);
  const dir = PH.exif.dir;
  for (const F of fovs) {
    const f = (L / 2) / Math.tan(F * D2R / 2), ppd = f * D2R, cap = 10;
    cols.forEach((x, i) => { const px = x + 0.5 - sk.w / 2, py = sk.h / 2 - sk.ys[x]; th[i] = Math.atan2(px, f) / D2R; el[i] = Math.atan2(py, Math.hypot(px, f)) / D2R; });
    const st = Math.max(0.1, 1 / ppd), a0 = dir != null ? dir - 30 : 0, a1 = dir != null ? dir + 30 : 360;
    for (let h = a0; h < a1; h += st) {
      for (let i = 0; i < cols.length; i++) r[i] = el[i] - horizonAt(h + th[i]);
      const srt = r.slice().sort(), off = srt[srt.length >> 1];
      let s = 0; for (let i = 0; i < cols.length; i++) s += Math.min(Math.abs(r[i] - off) * ppd, cap);
      res.push({ cost: s / cols.length, h: (h + 360) % 360, t: -off, r: 0, F });
    }
  }
  res.sort((a, b) => a.cost - b.cost);
  const picks = [];
  for (const c of res) {
    if (picks.every(p => Math.abs(((c.h - p.h) % 360 + 540) % 360 - 180) > Math.max(4, c.F / 2))) picks.push(c);
    if (picks.length >= 6) break;
  }
  const out = picks.map(c => { const cc = phRefine(Object.assign({}, c), null, 8); return cc; });
  out.sort((a, b) => a.cost - b.cost);
  return out;
}
function phRefine(c, fine, cap) {
  const keys = PH.fKnown ? ['h', 't', 'r', 'F'] : ['h', 't', 'r', 'F'];
  const st = { h: Math.max(0.05, c.F / 60), t: Math.max(0.05, c.F / 60), r: 1, F: c.F * 0.04 };
  const lim = c2 => { c2.r = Math.max(-12, Math.min(12, c2.r)); c2.t = Math.max(-45, Math.min(45, c2.t)); c2.F = Math.max(PH.fKnown ? PH.F0 * 0.9 : 8, Math.min(PH.fKnown ? PH.F0 * 1.1 : 100, c2.F)); };
  let best = phCost(c, fine, cap);
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (const k of keys) for (const s of [1, -1]) {
      const c2 = Object.assign({}, c); c2[k] += s * st[k]; lim(c2);
      const v = phCost(c2, fine, cap);
      if (v < best - 1e-4) { best = v; Object.assign(c, c2); moved = true; }
    }
    if (!moved) { let tiny = true; for (const k of keys) { st[k] /= 2; if (k === 'h' && st[k] > c.F / 4000) tiny = false; } if (tiny) break; }
  }
  c.cost = best; c.h = (c.h + 360) % 360;
  return c;
}
function phMsg(t, other) { const m = $('#phMsg'); $('#phMsgT').textContent = t || ''; $('#phOther').hidden = !other; m.hidden = !t; }
function phInfo() {
  const c = PH.cam, pl = PH.place;
  $('#phName').textContent = pl ? (pl.name || (S.nearPlace ? 'Près de ' + S.nearPlace.name : `${pl.lat.toFixed(4)}, ${pl.lon.toFixed(4)}`)) : 'Photo';
  const bits = [];
  if (c) bits.push(`Cap ${Math.round(c.h)}° ${DIRS16[Math.round(c.h / 22.5) % 16].replace(/-/g, ' ').replace(/^(.)/, m => m.toUpperCase())}`);
  if (PH.date) bits.push(PH.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }));
  $('#phInfo').textContent = bits.join(' · ');
}
// mise en page : la photo entière, entre le bandeau du haut et les boutons du bas ; de la place au-dessus pour les noms
function phLayout() {
  const W = innerWidth, H = innerHeight, land = W > H, top = 60, bot = land ? 10 : 84, aw = W - (land ? 150 : 12), ah = H - top - bot; // en paysage, les boutons passent sur le côté
  let s = Math.min(aw / PH.w, ah / PH.h), y0 = top + (ah - PH.h * s) / 2;
  // le nom d'un sommet se met au-dessus de lui : si le plus haut est trop près du bord, la photo descend (et rapetisse un peu)
  const fr = phTopFrac(), need = 112 * Math.min(W, H) / 390;
  if (fr != null && y0 + fr * PH.h * s < need) { s = Math.min(s, (H - bot - need) / ((1 - fr) * PH.h)); y0 = Math.max(top, need - fr * PH.h * s); }
  const dw = PH.w * s, dh = PH.h * s;
  return { W, H, s, dw, dh, x0: (W - dw) / 2, y0 };
}
// hauteur (fraction de la photo, 0 = bord du haut) du plus haut sommet nommé dans la photo
function phTopFrac() {
  const c = PH.cam; if (!c || !S.prof) return null;
  const pr = projector(PH.w, PH.h, { basis: phBasis(c), c: 0, p: 0, dims: { w: PH.w, h: PH.h }, fov: c.F });
  let top = null;
  for (const p of [...S.vis.slice(0, 30), ...(S.showHidden ? S.hid.slice(0, 6) : []), ...S.markVis]) {
    const q = pr.P(p.az, Math.min(p.ang, Math.max(phHz(p.az, PH.fine), p.ang - 1.5)));
    if (q && q[0] >= 0 && q[0] <= PH.w && q[1] >= -PH.h * 0.05 && q[1] <= PH.h) top = Math.min(top == null ? 1 : top, Math.max(0, q[1] / PH.h));
  }
  return top;
}
function phDraw() {
  PH.drawAsk = false;
  if (!PH.on || !PH.cv) return;
  const cv = $('#phCv'), lay = phLayout(), k = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(lay.W * k) || cv.height !== Math.round(lay.H * k)) { cv.width = Math.round(lay.W * k); cv.height = Math.round(lay.H * k); }
  const ctx = cv.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, lay.W, lay.H);
  ctx.drawImage(PH.cv, lay.x0, lay.y0, lay.dw, lay.dh);
  PH.lay = lay; PH.hits = [];
  const c = PH.cam; if (!c || !S.prof) return;
  // le centre de la projection est le centre de la photo : hauteur fictive Hc = 2 × son ordonnée (les limites des étiquettes restent celles de l'écran)
  const Hc = 2 * (lay.y0 + lay.dh / 2);
  const over = { basis: phBasis(c), c: 0, p: 0, fov: c.F, f: (Math.max(lay.dw, lay.dh) / 2) / Math.tan(c.F * D2R / 2), front: false, at: PH.date || new Date() };
  const pr = projector(lay.W, Hc, over), u = Math.min(lay.W, lay.H) / 390;
  ctx.save();
  // crête calculée, coupée au bord de la photo
  ctx.save(); ctx.beginPath(); ctx.rect(lay.x0, lay.y0, lay.dw, lay.dh); ctx.clip();
  phCrest(ctx, pr, lay.W, PH.ptr.size || PH.manual && PH.fine && Math.abs(PH.fine.F - c.F) > 0.01 ? null : PH.fine, 1.4 * u); // pendant le geste : crête du tour complet
  ctx.restore();
  // seuls les sommets, lieux et repères qui sont dans la photo reçoivent un nom (le nom peut déborder au-dessus)
  const x0 = lay.x0, x1 = lay.x0 + lay.dw, y0 = lay.y0, y1 = lay.y0 + lay.dh;
  const inPh = p => { const q = pr.P(p.az, p.ang); return q && q[0] >= x0 && q[0] <= x1 && q[1] >= y0 - lay.dh * 0.05 && q[1] <= y1; }; // un sommet juste au-dessus du cadre garde son nom
  try { phWith(PH.ptr.size ? null : PH.fine, inPh, () => drawOverlay(ctx, lay.W, Hc, { over, u, prof: false, sun: false, gpx: false, hits: PH.hits })); }
  finally { ctx.restore(); }
  PH.hitOff = [0, 0];
}
// les noms suivent la crête calculée : un sommet dont l'altitude OSM dépasse un peu le relief lissé est posé sur la crête de la photo
// keep = filtre (dans la photo), le temps du dessin seulement
function phWith(fine, keep, fn) {
  const sv = { vis: S.vis, hid: S.hid, visPlaces: S.visPlaces, visPoi: S.visPoi, markVis: S.markVis, track: S.track };
  const snap = p => { if (!fine) return p; const c = phHz(p.az, fine); return p.ang > c && p.ang - c < 1.5 ? Object.assign({}, p, { ang: c }) : p; };
  const k = keep || (() => true);
  S.vis = sv.vis.map(snap).filter(k); S.hid = sv.hid.filter(k); S.visPlaces = sv.visPlaces.filter(k); S.visPoi = sv.visPoi.filter(k); S.markVis = sv.markVis.filter(k); S.track = null;
  try { return fn(); } finally { Object.assign(S, sv); }
}
function phCrest(ctx, pr, W, fine, lw) {
  const path = new Path2D(); let pen = false;
  const n = fine ? fine.el.length : N + 1;
  for (let i = 0; i < n; i++) {
    const az = fine ? fine.a0 + i * fine.step : i * 360 / N, el = fine ? fine.el[i] : S.prof[i % N];
    const pt = pr.P(az, el);
    if (!pt || Math.abs(pt[0]) > W * 3) { pen = false; continue; }
    if (pen) path.lineTo(pt[0], pt[1]); else { path.moveTo(pt[0], pt[1]); pen = true; }
  }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = lw + 2 * lw / 1.4; ctx.stroke(path);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.stroke(path);
}
function phAsk() { if (!PH.drawAsk) { PH.drawAsk = true; requestAnimationFrame(phDraw); } }
// ouverture : l'état de la vue caméra (position, suivi) est mis de côté et rendu à la fermeture
function phEnter() {
  if (PH.on) return;
  PH.on = true;
  PH.saved = { lat: S.lat, lon: S.lon, gpsAlt: S.gpsAlt, provisional: S.provisional, track: S.track, sel: S.sel, frozen: S.frozen, start: !$('#start').hidden };
  S.track = null; S.sel = null; S.frozen = true;
  if (S.started && !S.demo) { try { $('#cam').pause(); } catch (e) {} }
  $('#start').hidden = true; $('#album').hidden = true;
  $('#photoView').hidden = false;
  bvPushView();
}
function phClose() {
  if (!PH.on) return;
  PH.tok++;
  for (const id of ['#phWhere', '#peakSheet', '#sheet']) $(id).hidden = true;
  card.snap = null;
  $('#photoView').hidden = true;
  const sv = PH.saved; PH.on = false; PH.saved = null; PH.cv = null; PH.sky = null; PH.cam = null; PH.fine = null; PH.cands = [];
  Object.assign(S, { lat: sv.lat, lon: sv.lon, gpsAlt: sv.gpsAlt, provisional: sv.provisional, track: sv.track, sel: sv.sel, frozen: sv.frozen });
  if (S.lat != null) { if (S.started && !S.demo) onPosition(false); else computeSkyline(); }
  else { S.prof = null; S.vis = []; S.hid = []; S.visPlaces = []; S.visPoi = []; S.markVis = []; S.nearPlace = null; S.h0 = null; }
  if (S.started && !S.demo && !S.frozen) { try { $('#cam').play(); } catch (e) {} }
  if (sv.start || !S.started) { $('#start').hidden = false; if (bvWatch) { const w = bvWatch; bvWatch = null; w.destroy(); } }
}
async function phLoad(file) {
  if (!file) return;
  phEnter();
  const tok = ++PH.tok;
  PH.cv = null; PH.cam = null; PH.fine = null; PH.cands = []; PH.sky = null; PH.place = null;
  $('#phName').textContent = file.name || 'Photo'; $('#phInfo').textContent = ''; $('#phOther').hidden = true;
  phMsg('Lecture de la photo…');
  let bmp = null;
  try {
    PH.exif = phExif(await file.slice(0, 262144).arrayBuffer());
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e) {
    try { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); } catch (e2) { bmp = null; }
  }
  if (tok !== PH.tok) return;
  if (!bmp || !(bmp.width || bmp.naturalWidth)) { phMsg('Ton navigateur ne sait pas lire cette photo (format HEIC ?). Choisis-la en JPEG.'); return; }
  const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight, k = Math.min(1, 2400 / Math.max(bw, bh));
  const cv = document.createElement('canvas'); cv.width = Math.round(bw * k); cv.height = Math.round(bh * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  if (bmp.close) bmp.close();
  PH.cv = cv; PH.w = cv.width; PH.h = cv.height;
  PH.date = phDate(PH.exif);
  PH.fKnown = PH.exif.f35 > 5 && PH.exif.f35 < 2000; PH.F0 = PH.fKnown ? phFov35(PH.exif.f35, PH.w, PH.h) : 60;
  PH.sky = phSkyline();
  phMsg(''); phAsk();
  if (PH.exif.lat != null) phSetPlace({ lat: PH.exif.lat, lon: PH.exif.lon, name: null, exif: true });
  else phWhere(true);
}
// lieu de la prise de vue
function phRecent() { try { return JSON.parse(lsGet('bv.phRecent') || '[]'); } catch (e) { return []; } }
const phNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-'’]/g, ' ').replace(/\s+/g, ' ').trim();
function phCoords(q) {
  const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(q) || /(-?\d{1,2}(?:[.,]\d+)?)\s*[,;]?\s+(-?\d{1,3}(?:[.,]\d+)?)/.exec(q.trim());
  if (!m) return null;
  const lat = +m[1].replace(',', '.'), lon = +m[2].replace(',', '.');
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat, lon } : null;
}
function phList(items, empty) {
  const ul = $('#phList'); ul.textContent = '';
  if (!items.length) { if (empty) { const li = document.createElement('li'); li.textContent = empty; ul.append(li); } return; }
  for (const it of items) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.className = 'phItem'; const t = document.createElement('b'); t.textContent = it.name; const s = document.createElement('small'); s.textContent = it.sub || '';
    b.append(t, s); b.onclick = () => phSetPlace(it); li.append(b); ul.append(li);
  }
}
function phWhere(noGps) {
  $('#phWhere').hidden = false;
  $('#phWhy').textContent = noGps ? 'Cette photo ne contient pas l’endroit où elle a été prise. Choisis-le : un refuge, un sommet, un village, ou des coordonnées.' : 'Choisis l’endroit d’où la photo a été prise.';
  $('#phWMsg').textContent = ''; $('#phQ').value = '';
  phList(phRecent().map(p => ({ ...p, sub: 'Déjà utilisé' })));
}
function phLocal(q) {
  const n = phNorm(q), out = [];
  if (n.length < 2) return out;
  const add = (map, kind) => { for (const p of map.values()) { if (!p.name || !phNorm(p.name).includes(n)) continue; out.push({ name: p.name, lat: p.lat, lon: p.lon, sub: kind + (isFinite(p.ele) ? ` · ${Math.round(p.ele).toLocaleString('fr-FR')} m` : ''), rank: phNorm(p.name).startsWith(n) ? 0 : 1 }); } };
  add(S.huts, 'Refuge'); add(S.peaks, 'Sommet'); add(S.cols, 'Col'); add(S.places, 'Village'); add(S.lakes, 'Lac');
  for (const m of S.marks || []) if (m.name && phNorm(m.name).includes(n)) out.push({ name: m.name, lat: m.lat, lon: m.lon, sub: 'Ton repère', rank: 0 });
  out.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'fr'));
  return out.slice(0, 8);
}
async function phFind() {
  const q = $('#phQ').value.trim(); if (!q) return;
  const c = phCoords(q);
  if (c) return phSetPlace({ lat: c.lat, lon: c.lon, name: null });
  const loc = phLocal(q);
  phList(loc);
  if (!navigator.onLine) { $('#phWMsg').textContent = loc.length ? '' : 'Rien trouvé dans tes données hors ligne. Sans réseau, tape des coordonnées (45.3534, 6.7241).'; return; }
  $('#phWMsg').textContent = 'Recherche…';
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=fr&q=' + encodeURIComponent(q));
    const j = r.ok ? await r.json() : [];
    const net = j.map(e => ({ name: e.name || String(e.display_name || '').split(',')[0], lat: +e.lat, lon: +e.lon, sub: String(e.display_name || '').split(',').slice(1, 3).join(',').trim() }))
      .filter(e => isFinite(e.lat) && !loc.some(l => Math.abs(l.lat - e.lat) < 0.002 && Math.abs(l.lon - e.lon) < 0.002));
    phList(loc.concat(net).slice(0, 10), 'Aucun lieu trouvé. Essaie un autre nom, ou des coordonnées.');
    $('#phWMsg').textContent = '';
  } catch (e) { $('#phWMsg').textContent = loc.length ? '' : 'Recherche impossible sans réseau. Tape des coordonnées (45.3534, 6.7241).'; }
}
async function phHere() {
  const sv = PH.saved;
  if (sv && sv.lat != null && S.started && !sv.provisional) return phSetPlace({ lat: sv.lat, lon: sv.lon, name: 'Ma position' });
  $('#phWMsg').textContent = 'Recherche GPS…';
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }));
    phSetPlace({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'Ma position' });
  } catch (e) { $('#phWMsg').textContent = 'GPS indisponible : ' + ((e && e.message) || 'réessaie dehors'); }
}
async function phSetPlace(pl) {
  if (!PH.on) return;
  const tok = ++PH.tok;
  $('#phWhere').hidden = true;
  PH.place = pl; PH.cam = null; PH.fine = null; PH.cands = [];
  if (pl.name && pl.name !== 'Ma position') { const rec = phRecent().filter(p => p.name !== pl.name).slice(0, 4); rec.unshift({ name: pl.name, lat: pl.lat, lon: pl.lon }); lsSet('bv.phRecent', JSON.stringify(rec)); }
  S.lat = pl.lat; S.lon = pl.lon; S.gpsAlt = null; S.provisional = false;
  phInfo(); phAsk();
  const online = navigator.onLine;
  if (!DEM.demo) {
    phMsg('Chargement du relief…');
    const r = await ensureTiles(tileRange(S.lat, S.lon, 60), online, (d, t) => { if (tok === PH.tok) phMsg(`Relief ${d}/${t}`); });
    if (tok !== PH.tok) return;
    if (!isFinite(DEM.get(S.lat, S.lon))) { phMsg(online ? 'Relief introuvable pour ce lieu.' : 'Pas de relief hors ligne pour ce lieu : connecte-toi, ou télécharge la zone avant.'); return; }
    if (!S.peaks.size) await loadPeaksCache();
  }
  computeSkyline();
  if (!DEM.demo && online && !hasNearbyPeaks()) {
    phMsg('Téléchargement des sommets…');
    try { await fetchPeaks(S.lat, S.lon, 60); } catch (e) { if (tok === PH.tok) phMsg('Sommets : ' + e.message); }
    if (tok !== PH.tok) return;
    computePeaks();
  }
  phInfo();
  await phAuto(tok);
}
// calage automatique : la crête calculée est posée sur la ligne du ciel de la photo
async function phAuto(tok) {
  tok = tok || ++PH.tok;
  if (!PH.sky || !S.prof) return;
  if (PH.sky.n < PH.sky.w * 0.25) { PH.cands = []; PH.cam = phGuess(); PH.fine = phFineProf(PH.cam); phInfo(); phAsk(); phMsg('Je ne vois pas assez de ciel pour caler la photo. Fais-la glisser pour poser la ligne blanche sur la crête.'); return; }
  phMsg('Recherche du cap…');
  await new Promise(r => setTimeout(r, 30));
  if (tok !== PH.tok) return;
  const t0 = performance.now();
  PH.cands = phSearch();
  PH.searchMs = performance.now() - t0;
  if (tok !== PH.tok) return;
  phUse(0);
}
function phGuess() { return { h: PH.exif.dir != null ? PH.exif.dir : 0, t: 0, r: 0, F: PH.F0, cost: Infinity }; }
function phUse(i) {
  if (!PH.cands.length) return;
  PH.ci = (i + PH.cands.length) % PH.cands.length;
  const c = Object.assign({}, PH.cands[PH.ci]);
  PH.fine = phFineProf(c);
  phRefine(c, PH.fine, 6);
  PH.fine = phFineProf(c);
  PH.cam = c; PH.manual = false;
  phInfo(); phAsk();
  const err = c.cost / (Math.max(PH.sky.w, PH.sky.h) / 2 / Math.tan(c.F * D2R / 2) * D2R); // écart moyen en degrés
  PH.err = err;
  const next = PH.cands.find((x, j) => j !== PH.ci), sure = c.cost < 3.5 || (c.cost < 5.5 && next && c.cost < next.cost * 0.75);
  PH.sure = sure;
  phMsg(sure ? 'Photo calée sur la crête. Pas juste ? Fais glisser la photo, ou :' : 'Calage incertain : vérifie la ligne blanche. Fais-la glisser sur la crête, ou :', PH.cands.length > 1);
}
// vue de la carte postale : la photo entière, avec les noms
function phCard() {
  const c = PH.cam; if (!c || !PH.cv) return;
  card.snap = {
    cv: PH.cv, w: PH.w, h: PH.h, aspect: PH.h / PH.w, h0: S.h0, lat: S.lat, lon: S.lon, photo: true,
    near: S.nearPlace ? S.nearPlace.name : null, place: PH.place && PH.place.name && PH.place.name !== 'Ma position' ? PH.place.name : null, date: PH.date,
    heading: Math.round(c.h) % 360,
    over: { basis: phBasis(c), c: 0, p: 0, dims: { w: PH.w, h: PH.h }, fov: c.F, front: false, at: PH.date || new Date(), prof: PH.fine }
  };
  $('#sheetMsg').textContent = ''; $('#placeIn').value = '';
  $('#placeIn').placeholder = card.snap.place ? 'Lieu (par défaut : ' + card.snap.place + ')' : card.snap.near ? 'Lieu (par défaut : près de ' + card.snap.near + ')' : 'Lieu (facultatif)';
  $('#sheet').hidden = false; refreshCard();
}
$('#phBtn').onclick = () => { $('#phIn').value = ''; $('#phIn').click(); };
$('#albPhoto').onclick = () => { $('#phIn').value = ''; $('#phIn').click(); };
$('#phIn').onchange = e => { const f = e.target.files && e.target.files[0]; if (f) phLoad(f); };
$('#phClose').onclick = () => { if (!bvWatch && history.state && history.state.bvView && !S.started) history.back(); phClose(); };
$('#phPlace').onclick = () => phWhere(false);
$('#phAutoBtn').onclick = () => phAuto();
$('#phOther').onclick = () => phUse(PH.ci + 1);
$('#phCardBtn').onclick = () => phCard();
$('#phWClose').onclick = () => { $('#phWhere').hidden = true; if (!PH.place) phClose(); };
$('#phGo').onclick = () => phFind();
$('#phQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); phFind(); } };
$('#phQ').oninput = () => { const q = $('#phQ').value; if (!q.trim()) { phList(phRecent().map(p => ({ ...p, sub: 'Déjà utilisé' }))); return; } if (!phCoords(q)) phList(phLocal(q)); };
$('#phHereBtn').onclick = () => phHere();
addEventListener('resize', () => { if (PH.on) phAsk(); });
// réglage au doigt : glisser = cap et visée, pincer = champ de vision, tourner à deux doigts = horizon
(() => {
  const cv = $('#phCv');
  let moved = 0, down = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); PH.ptr.set(e.pointerId, [e.clientX, e.clientY]); PH.g = null; if (PH.ptr.size === 1) { moved = 0; down = [e.clientX, e.clientY]; } });
  cv.addEventListener('pointermove', e => {
    if (!PH.ptr.has(e.pointerId) || !PH.cam || !PH.lay) return;
    const [ox, oy] = PH.ptr.get(e.pointerId); PH.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    const c = PH.cam, fpx = (Math.max(PH.lay.dw, PH.lay.dh) / 2) / Math.tan(c.F * D2R / 2), ppd = fpx * D2R;
    if (PH.ptr.size === 1) {
      moved += Math.abs(e.clientX - ox) + Math.abs(e.clientY - oy);
      if (moved < 6) return;
      c.h = (c.h - (e.clientX - ox) / ppd + 360) % 360; c.t = Math.max(-45, Math.min(45, c.t + (e.clientY - oy) / ppd));
    } else {
      const [p, q] = [...PH.ptr.values()], dd = Math.hypot(p[0] - q[0], p[1] - q[1]), an = Math.atan2(q[1] - p[1], q[0] - p[0]) / D2R;
      moved = 99;
      if (PH.g) {
        const k = dd / Math.max(PH.g.d, 1);
        c.F = Math.max(5, Math.min(110, 2 * Math.atan(Math.tan(c.F * D2R / 2) / k) / D2R));
        c.r = Math.max(-20, Math.min(20, c.r + (((an - PH.g.a) % 360 + 540) % 360 - 180)));
      }
      PH.g = { d: dd, a: an };
    }
    PH.manual = true; phAsk();
  });
  const up = e => {
    if (PH.ptr.size === 1 && moved < 6 && down && PH.hitOff) { // toucher un nom : sa fiche
      const x = e.clientX - PH.hitOff[0], y = e.clientY - PH.hitOff[1];
      const h = PH.hits.find(o => x >= o.box[0] - 6 && x <= o.box[2] + 6 && y >= o.box[1] - 6 && y <= o.box[3] + 6);
      if (h) { S.sel = h.p.key; openPeak(h.p); phAsk(); }
    }
    PH.ptr.delete(e.pointerId); PH.g = null;
    if (!PH.ptr.size && PH.manual && PH.cam) { PH.fine = phFineProf(PH.cam); phInfo(); phAsk(); phMsg(''); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { PH.ptr.delete(e.pointerId); PH.g = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!PH.cam) return; PH.cam.F = Math.max(5, Math.min(110, PH.cam.F * Math.exp(e.deltaY * 0.001))); PH.fine = phFineProf(PH.cam); phAsk(); }, { passive: false });
})();

window.__bv = S; window.__bvx = { PH, phExif, phDate, phFov35, phBasis, phLoad, phSetPlace, phCoords, phLocal, phCard, SC, scAz, scEl, scF, scHor, setZoom, showGpsBar, AS, sunPath, basisFromOri, screenBasis, projector, bodyAt, dayEvents, reliability, guideItems, planHeading, openPeak, trackTarget, overpassQuery, peaksFollow, peakBoxes, setGpx, sunState, gpxSun, drawGpxProf, seesPeak, belvAhead, seenAt, setSeen, computePoi, addPeaks, sayText, aimedPeak, computeMarks, openMarks, planetRaDec, nightEvents, solsticeAt, sunDayStats, bvMoonPhase, skyDark, galEq, QR, bvShareUrl, openShare, refreshGpxPanel, TV, openTop, openB3, B3, b3Frame, elev: (a, b) => DEM.get(a, b) }; window.__bvCompute = computeSkyline;
requestAnimationFrame(frame);
})();
