// Service worker : garde l'appli disponible hors connexion (pas les cartes ni les données).
// Deux réserves : « osgo-<version> » pour les pages, « osgo-assets » pour les fichiers, gardée d'une mise à jour à l'autre :
// chaque fichier versionné porte l'empreinte de son contenu (?v=…), donc seul ce qui a changé est retéléchargé.
// Les photos des plats (speed-mimg-…) ne sont plus effacées à chaque mise à jour (moins de lectures Firebase).
// A change seulement si les bibliothèques, polices, icônes, sons ou images changent (empreinte calculée à la publication)
const V = 'osgo-__V__', A = 'osgo-assets-__AV__';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^osgo-/.test(x) && x !== V && x !== A).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// une seule version par fichier dans la réserve : la nouvelle remplace l'ancienne
const putAsset = (req, res) => caches.open(A).then(c => c.keys().then(ks => { const u = new URL(req.url); return Promise.all(ks.filter(k => { const x = new URL(k.url); return x.pathname === u.pathname && x.search !== u.search; }).map(k => c.delete(k))); }).then(() => c.put(req, res)));
// Contrôle d'intégrité : l'empreinte ?v=… (10 caractères) = début du SHA-1 du contenu du fichier publié.
// Si le serveur renvoie un AUTRE contenu (nouvelle publication pendant que l'appli est ouverte), il n'est pas gardé sous l'ancienne
// empreinte (sinon l'ancienne appli le relirait pour toujours) et l'appli est prévenue pour se mettre à jour.
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const keepIfSame = (e, v, r) => { if (!/^[0-9a-f]{10}$/.test(v || '') || !(self.crypto && crypto.subtle)) { putAsset(e.request, r); return; }
  e.waitUntil(r.clone().arrayBuffer().then(b => crypto.subtle.digest('SHA-1', b)).then(d => {
    if (hex(d).slice(0, 10) === v) return putAsset(e.request, r);
    return self.clients.matchAll({ type: 'window' }).then(L => L.forEach(c => c.postMessage('osgo-newer')));
  }).catch(() => {})); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // cartes, Firebase, itinéraires : toujours en ligne
  // fichiers versionnés (?v=empreinte) : depuis le téléphone tout de suite (réseau lent en Syrie), jamais modifiés
  if (u.searchParams.has('v')) {
    e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => { if (r && r.ok) keepIfSame(e, u.searchParams.get('v'), r.clone()); return r; })));
    return;
  }
  // bibliothèques, polices, sons, icônes, images : depuis le téléphone tout de suite ; la réserve est renouvelée
  // automatiquement quand l'un de ces fichiers change (nom de réserve = empreinte de leur contenu)
  if (/\/(vendor|fonts|sounds|icons|img)\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => { if (r && r.ok) { const c2 = r.clone(); caches.open(A).then(x => x.put(e.request, c2)); } return r; })));
    return;
  }
  // page : la dernière version si le réseau répond en moins de 1,5 s, sinon la copie gardée (mise à jour en arrière-plan ; l'appli compare
  // ensuite sa version avec v.json et se recharge si elle est ancienne). « /?app=… » : même page que « / » si cette adresse n'est pas encore gardée
  const keep = r => { if (r && r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; };
  const kept = () => caches.match(e.request).then(c => c || (e.request.mode === 'navigate' && u.pathname === '/' ? caches.match('./') : undefined));
  const net = fetch(e.request, { cache: 'no-cache' }).then(keep);
  e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 1500))]).then(r => r || kept().then(c => c || net)).catch(kept));
});

// Notifications push (Firebase Cloud Messaging) : affichées même quand l'appli est fermée ; un appui ouvre la bonne appli
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { notification: { title: 'Speed', body: e.data ? e.data.text() : '' } }; }
  const n = d.notification || {}, data = d.data || {};
  if (!n.title && !n.body) return;
  e.waitUntil(self.registration.showNotification(n.title || 'Speed', { body: n.body || '', icon: n.icon || 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: (data.kind || '') + (data.id || ''), data: { url: (d.fcmOptions && d.fcmOptions.link) || data.url || './' }, vibrate: [200, 100, 200] }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL((e.notification.data && e.notification.data.url) || './', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => { for (const c of L) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate ? c.navigate(url).catch(() => {}) : null; } return self.clients.openWindow(url); }));
});
