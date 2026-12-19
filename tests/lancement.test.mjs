// Version prête pour le lancement : essais sans base ni réseau (js/resil.js, js/gpspred.js, itinéraires de secours).
import { backoff, isBusy, busyText } from '../js/resil.js';
import { predict, known, wrong, dist } from '../js/gpspred.js';
let ko = 0; const t = (n, ok, x) => { if (!ok) ko++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)); };
t('attentes : doublent, plafonnées, au hasard', backoff(0, 1000, 9000, () => 1) === 1000 && backoff(9, 1000, 9000, () => 1) === 9000 && backoff(3, 1000, 9000, () => 0) === 4000);
t('quota, réseau, trop de demandes : on réessaie', ['resource-exhausted', 'unavailable', 'auth/too-many-requests', 'auth/network-request-failed', 'deadline-exceeded'].every(c => isBusy({ code: c })));
t('refus des règles : jamais de boucle', !isBusy({ code: 'permission-denied' }) && !isBusy({ code: 'auth/invalid-credential' }));
t('message clair dans les trois langues', ['ar', 'fr', 'en'].every(l => busyText('ko', l).length > 20));
// trajet en ville simulé (1 point GPS par seconde, bruit de 3 m, virages, feux) : ancien rythme et nouveau, erreur vue par le client
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = () => (rnd() + rnd() + rnd() - 1.5) * 2;
function ride(secs) { const P = []; let x = 0, y = 0, h = rnd() * 6.28, v = 0, goal = 9, stop = 0, turn = 0; for (let i = 0; i < secs; i++) { if (stop > 0) { stop--; goal = 0; } else { if (rnd() < 1 / 90) stop = 15 + rnd() * 25 | 0; if (rnd() < 1 / 25) turn = (rnd() < .5 ? -1 : 1) * 1.57; goal = turn ? 5 : 8 + 5 * rnd(); } v += Math.max(-2.5, Math.min(1.8, goal - v)); if (turn) { const d = Math.sign(turn) * .4; h += d; turn = Math.abs(turn) <= .4 ? 0 : turn - d; } h += (rnd() - .5) * .03; x += Math.cos(h) * v; y += Math.sin(h) * v; P.push({ t: i * 1000, x, y, v }); } return P; }
const LL = p => ({ lat: 32.7 + p.y / 111195, lon: 36.56 + p.x / (111195 * Math.cos(32.7 * Math.PI / 180)) });
function run(P, neu) { let last = null, prev = null, n = 0; const E = []; for (const p of P) { const g = LL({ x: p.x + G() * 1.5, y: p.y + G() * 1.5 }), now = p.t, every = p.v >= 8 ? 4000 : p.v >= 2 ? 6000 : 15000, m = p.v >= 2 ? 10 : 15;
  if (!last || (neu && wrong(prev, last, g, now)) || (!(neu && known(prev, last, g, now)) && now - last.at >= every && dist(last, g) > m) || now - last.at > 30000) { prev = last; last = { ...g, at: now }; n++; }
  E.push(dist(neu ? predict(prev, last, now) : last, LL(p))); } E.sort((a, b) => a - b); return { n, moy: E.reduce((a, b) => a + b, 0) / E.length, p95: E[E.length * .95 | 0] }; }
const S = { a: { n: 0, moy: 0, p95: 0 }, b: { n: 0, moy: 0, p95: 0 } }; for (let k = 0; k < 60; k++) { const P = ride(720), A = run(P, false), B = run(P, true); for (const q of ['n', 'moy', 'p95']) { S.a[q] += A[q] / 60; S.b[q] += B[q] / 60; } }
console.log('GPS, course de 12 min, moyenne de 60 trajets simulés :', JSON.stringify({ avant: S.a, apres: S.b, economie: +(1 - S.b.n / S.a.n).toFixed(3) }));
t('moins de positions envoyées', S.b.n < S.a.n * .9, S); t('position vue par le client au moins aussi juste', S.b.moy <= S.a.moy && S.b.p95 <= S.a.p95, S);
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } }; globalThis.document = { documentElement: { classList: { contains: () => false } }, addEventListener() {} }; globalThis.window = globalThis; globalThis.L = { Browser: {} };
const M = await import('../js/maps.js').catch(e => { console.log('carte non chargeable hors navigateur :', e.message); return null; });
if (M) { let hits = []; const f = async u => { hits.push(u.includes('project-osrm') ? 1 : 2); if (u.includes('project-osrm')) return { ok: false, status: 429 }; return { ok: true, json: async () => ({ code: 'Ok', routes: [] }) }; };
  await M.osrm('a', f); await M.osrm('b', f); t('serveur d’itinéraires saturé : secours, puis mis de côté', hits.join() === '1,2,2', hits);
  M.resetRouters(); hits = []; await Promise.all([M.osrm('c', f), M.osrm('c', f), M.osrm('c', f)]); t('même trajet demandé 3 fois ensemble : une seule demande', hits.join() === '1,2', hits);
  M.resetRouters(); const dead = async () => { hits.push(9); throw new Error('net'); }; hits = []; await M.osrm('d', dead).catch(() => {}); await M.osrm('e', dead).catch(() => {}); t('tous en panne : estimation immédiate, sans attendre', hits.length === 2 && M.routersDown(), hits); }
console.log(ko ? ko + ' ÉCHEC(S)' : 'lancement OK'); process.exit(ko ? 1 : 0);
