// Taux de réponses bloquées des fichiers publiés (lecture seule) : même fichiers, deux adresses, une requête à la fois puis 20 à la fois.
// Affiche pour chaque blocage l'état du cache Cloudflare, l'âge et le centre (cf-ray).
import https from 'node:https';
const F = ['/img/go3/taxi.webp', '/img/go3/food.webp', '/icons/driver.svg', '/fonts/cairo-arabic-400-normal.woff2', '/js/vendor/leaflet/leaflet.js', '/js/vendor/firebase/firebase-auth.js', '/v.json', '/index.html'], N = +(process.env.N || 1200);
for (const host of ['speedsweida.com', 'speedsweida.pages.dev']) for (const par of [1, 20]) {
  const ag = new https.Agent({ keepAlive: true, maxSockets: par }), T = [], slow = [], st = {}; let i = 0, n = par === 1 ? Math.round(N / 3) : N;
  const one = p => new Promise(ok => { const t0 = Date.now(); const r = https.get({ host, path: p, agent: ag, headers: { 'accept-encoding': 'br', 'user-agent': 'SpeedPerf/1' }, timeout: 60000 }, x => { const t = Date.now() - t0, c = x.headers['cf-cache-status'] || '-', k = /\.(js|webp|svg|woff2)$/.test(p) ? 'fichier ' + c : 'page ' + c; st[k] = (st[k] || 0) + 1; T.push(t); if (t > 2000) slow.push(`${p} ${t} ms cache=${c} age=${x.headers.age || '-'} ray=${x.headers['cf-ray'] || '-'} cc=${x.headers['cache-control']} http=${x.statusCode}`); x.resume(); x.on('end', ok); }); r.on('timeout', () => { slow.push(p + ' > 60 s'); r.destroy(); }); r.on('error', e => { slow.push(p + ' ' + e.code); ok(); }); });
  await Promise.all(Array.from({ length: par }, async () => { while (i < n) await one(F[i++ % F.length]); }));
  T.sort((a, b) => a - b); console.log(`${host} · ${par} à la fois · ${n} requêtes · médiane ${T[T.length >> 1]} ms · 99 % ${T[Math.floor(T.length * .99)]} ms · max ${T.at(-1)} ms · bloquées > 2 s : ${slow.length} · ${JSON.stringify(st)}`); slow.slice(0, 12).forEach(s => console.log('   BLOQUÉ', s)); ag.destroy();
}
