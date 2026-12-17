// Rafales : beaucoup de commandes au même instant, événements traités EN MÊME TEMPS (réponses de la base mélangées). Jamais deux offres au même chauffeur,
// jamais une commande perdue. Base en mémoire avec les vraies conditions d'écriture ; aucune donnée réelle.
import { signed, KEY, fakeDb } from './fakedb.mjs';
const A = await import('../../workers/dispatch/auto.js'), C = { lat: 32.709, lon: 36.5695 }; let bad = 0;
for (const [n, m] of [[10, 12], [50, 60], [100, 40], [200, 150]]) {
  const T = Date.now(), S = { 'config/dispatch': await signed({ auto: true }) };
  for (let i = 0; i < m; i++) { S['pros/d' + i] = { status: 'approved', online: true, skills: ['taxi', 'food'], rad: 10, seen: T, at: 'soueida-centre' }; S['pos/d' + i] = { lat: C.lat + (i % 25) * .0012, lon: C.lon + (i / 25 | 0) * .0012, on: true, at: T, vis: [] }; }
  for (let i = 0; i < n; i++) S['orders/o' + i] = { service: i % 2 ? 'food' : 'taxi', status: 0, cid: 'c' + i, from: 'soueida-centre', to: 'shahba', createdAt: T, no: String(i), ...(i % 2 ? { rid: 'r', rstatus: 'ready' } : {}) };
  const D = fakeDb(S), env = { EMU: '1', CODE_KEY: KEY, FS_BASE: D.B }, f = D.f; A.resetCfg(); const t0 = Date.now(); let max = 0, push = 0;
  await Promise.all(Array.from({ length: n }, (_, i) => { let q = 0; return A.autoOne(env, { now: T, fetch: (...a) => { max = Math.max(max, ++q); return f(...a); }, notify: async () => { push++; } }, 'o' + i).catch(() => ({ act: 'err' })); }));
  let runs = 0; for (; runs < 40; runs++) { const r = await A.autoTick(env, { now: T, fetch: f, passes: 1, notify: async () => { push++; } }); if (!r.done) break; }
  const O = Array.from({ length: n }, (_, i) => D.get('orders/o' + i)).filter(o => o.disp), P = O.map(o => o.disp.pid), ok = new Set(P).size === P.length && P.length === Math.min(n, m) && push === P.length; if (!ok) bad++;
  console.log(JSON.stringify({ commandes: n, chauffeurs: m, offres: P.length, chauffeurs_en_double: P.length - new Set(P).size, notifications: push, requetes_max_par_evenement: max, executions_de_rattrapage: runs, ms: Date.now() - t0, ok })); }
process.exit(bad ? 1 : 0);
