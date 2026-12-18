// Speed Teams hors connexion : les fichiers de l'application seulement. Les données passent par Firestore (réserve locale du SDK).
const V = 'teams-__V__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('teams-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__')) return;
  // page : la version en ligne si elle répond en moins de 4 s ; une réponse refusée (code d'accès) n'est jamais gardée
  if (e.request.mode === 'navigate') { const net = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put('./', c)); } return r; }); e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 4000))]).then(r => r || caches.match('./').then(c => c || net)).catch(() => caches.match('./'))); return; }
  e.respondWith(caches.match(e.request).then(c => c || fetch(e.request))); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(L => L.length ? L[0].focus() : self.clients.openWindow('./'))); });
