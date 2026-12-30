// Cap : réseau d'abord, copie locale si le réseau manque ou traîne. Ce fichier n'a pas à changer à chaque version.
const PREFIXE = 'cap-', CACHE = PREFIXE + '1', ATTENTE = 4000;
const PAGE = new URL('./', self.registration.scope).href;
const FICHIERS = ['manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','icon-maskable-512.png'].map(f => new URL(f, PAGE).href);

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll([PAGE, ...FICHIERS].map(u => new Request(u, {cache:'reload'})));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // L'origine peut être partagée : on ne supprime que nos propres caches.
  for (const n of await caches.keys()) if (n.startsWith(PREFIXE) && n !== CACHE) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  // Tout ce qui sort de l'application (api.github.com compris) n'est ni intercepté ni mis en cache.
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  u.search = ''; u.hash = '';
  let cle = u.href === PAGE + 'index.html' ? PAGE : u.href;
  if (cle !== PAGE && !FICHIERS.includes(cle)) return;   // version.txt passe toujours par le réseau
  const reseau = (async () => {
    const rep = await fetch(cle, {cache:'no-cache'});   // revalidation : 304 si rien n'a changé
    if (rep.ok && !rep.redirected) { const c = await caches.open(CACHE); await c.put(cle, rep.clone()); }
    else throw new Error('réponse ' + rep.status);
    return rep;
  })();
  e.waitUntil(reseau.catch(() => {}));
  e.respondWith((async () => {
    const copie = await caches.match(cle, {cacheName:CACHE});
    if (!copie) return reseau;
    return Promise.race([reseau, new Promise(ok => setTimeout(() => ok(copie), ATTENTE))]).catch(() => copie);
  })());
});
