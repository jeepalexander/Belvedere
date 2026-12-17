// Copyright (c) 2026 Jean-Philippe Alexander. SPDX-License-Identifier: PolyForm-Strict-1.0.0 (voir LICENSE et NOTICE)
// Service worker de CimeAvue (ex-Belvédère).
// APP_VERSION doit changer à chaque version (tools/release.py le fait) : le navigateur ne réinstalle
// le service worker que si le contenu de ce fichier change.
const APP_VERSION = '0.7.32';
const PREFIX = 'belvedere-shell-';
const CACHE_NAME = PREFIX + APP_VERSION;
const ETAT_CACHE = 'belvedere-etat';
const ACCEPTEE = './__acceptee__';
const ASSETS = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-180.png', 'accueil.webp', 'logo-accueil.svg', 'astres/soleil.webp', 'astres/lune.webp', 'astres/mercure.webp', 'astres/venus.webp', 'astres/mars.webp', 'astres/jupiter.webp', 'astres/saturne.webp', 'astres/voie-lactee.webp', 'icones/soleil-nuit.webp', 'icones/boussole.webp', 'icones/jumelles.webp', 'icones/cadenas.webp', 'icones/cadenas-ouvert.webp', 'nouveautes.json','conditions.html','confidentialite.html','credits.html'];

// Comme dans Mon Carnet de Salle : la nouvelle version s'installe et se télécharge toute seule, mais
// l'ancienne reste servie tant que l'usager n'a pas touché « Installer » (message ACCEPTER) — même après
// une fermeture de l'application. Le nom du cache accepté est rangé dans le cache « etat ».
// Sans ce nom (première installation, ou téléphone d'avant ce mécanisme), la version est acceptée d'office.
// Relief, sommets et album (caches belvedere-data / belvedere-peaks, IndexedDB) ne sont jamais touchés.
let acceptee = null;

async function lireEtat() {
  try { const r = await (await caches.open(ETAT_CACHE)).match(ACCEPTEE); return r ? await r.json() : null; } catch (e) { return null; }
}
async function ecrireEtat(e) {
  const c = await caches.open(ETAT_CACHE);
  await c.put(ACCEPTEE, new Response(JSON.stringify(e), { headers: { 'Content-Type': 'application/json' } }));
}
async function cacheServi() {
  if (!acceptee) { const e = await lireEtat(); acceptee = (e && e.cache) || CACHE_NAME; }
  if (acceptee !== CACHE_NAME && !(await caches.has(acceptee))) acceptee = CACHE_NAME;
  return acceptee;
}
async function nettoyer() {
  const garder = new Set([CACHE_NAME, acceptee, ETAT_CACHE]);
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && !garder.has(k)) await caches.delete(k);
}
async function accepter() {
  acceptee = CACHE_NAME;
  await ecrireEtat({ cache: CACHE_NAME });
  await nettoyer();
}
async function nouveautes() {
  try { const r = await (await caches.open(CACHE_NAME)).match('nouveautes.json'); return r ? await r.json() : {}; } catch (e) { return {}; }
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const etat = await lireEtat();
    if (etat && etat.cache && etat.cache !== CACHE_NAME && await caches.has(etat.cache)) acceptee = etat.cache; // l'ancienne version reste servie
    else { acceptee = CACHE_NAME; await ecrireEtat({ cache: CACHE_NAME }); }
    await nettoyer();
    await self.clients.claim();
    (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'SW_ACTIVATED', version: APP_VERSION }));
  })());
});
self.addEventListener('message', event => {
  const d = event.data; if (!d) return;
  const repondre = m => { if (event.ports && event.ports[0]) event.ports[0].postMessage(m); else if (event.source) event.source.postMessage(m); };
  if (d.type === 'ETAT_MAJ') event.waitUntil((async () => {
    const servi = await cacheServi();
    repondre({ type: 'ETAT_MAJ', version: APP_VERSION, servie: servi.slice(PREFIX.length), nouveautes: await nouveautes() });
  })());
  if (d.type === 'ACCEPTER') event.waitUntil(accepter().then(() => repondre({ type: 'ACCEPTEE', version: APP_VERSION })));
});
self.addEventListener('fetch', event => {
  const u = new URL(event.request.url);
  if (event.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/demo/')) { // photos et relief de la démonstration : gardés après le premier essai (ils ne changent pas d'une version à l'autre)
    event.respondWith((async () => {
      const c = await caches.open('belvedere-demo'), m = await c.match(event.request, { ignoreSearch: true });
      if (m) return m;
      const r = await fetch(event.request);
      if (r.ok) { try { await c.put(event.request, r.clone()); } catch (e) {} }
      return r;
    })());
    return;
  }
  event.respondWith((async () => {
    const c = await caches.open(await cacheServi());
    return (await c.match(event.request, { ignoreSearch: true })) || fetch(event.request);
  })());
});
