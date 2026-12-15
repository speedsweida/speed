// Speed Smart Dispatch V2 — optimisation globale des tournées repas (code pur : aucun accès réseau, aucune écriture).
// Évolution du moteur V1 (engine.js) : V1 choisit UN chauffeur par commande et regroupe 2 commandes au plus, avec des distances fixes ;
// V2 répartit TOUTES les commandes ouvertes entre TOUS les chauffeurs en comparant le coût, le temps et les kilomètres de chaque tournée.
//  - aucune distance fixe entre restaurants ou clients : seuls comptent le coût total, le temps total et le retard de chaque client ;
//  - 1 à 5 commandes par chauffeur, retraits et livraisons dans n'importe quel ordre (une livraison peut précéder un autre retrait) ;
//  - une ou plusieurs commandes peuvent être ajoutées à une tournée en cours ;
//  - la qualité est une limite dure (retard maximal, durée maximale du repas dans le sac) : l'objectif de 90 % ne la dépasse jamais ;
//  - jamais un repas avec une course de taxi.
// Les montants calculés ici sont des propositions : rien n'est payé ni modifié tant que le mode réel n'est pas autorisé.
import { hav, readyAt } from './engine.js';

export const V2_DEFAULTS = {
  target: 90,          // objectif de regroupement (%) : règle l'effort de recherche, n'oblige jamais à regrouper
  batch: true,         // regroupement activé
  maxOrders: 5,        // commandes simultanées par chauffeur (1 à 5)
  maxDelayMin: 12,     // retard accepté pour un client par rapport à une livraison directe idéale (min)
  maxBagMin: 40,       // durée maximale du repas dans le sac (min) ; trajet direct plus long : trajet direct + maxDelayMin
  searchMin: 3,        // attente maximale d'une commande seule pour lui trouver une partenaire (min)
  minExtra: 3000,      // supplément minimal du chauffeur par commande ajoutée (anciennes livres)
  payKm: 1500,         // supplément par km ajouté (anciennes livres)
  payMin: 75,          // supplément par minute ajoutée, attente au restaurant comprise (anciennes livres)
  costKm: 1000,        // valeur d'un km à vide évité, utilisée pour CHOISIR (anciennes livres) — jamais payée ni facturée
  minSave: 5,          // économie minimale pour regrouper (% du coût d'une livraison séparée)
  radius: 15,          // distance maximale d'un chauffeur libre jusqu'au premier restaurant (km, par la route)
  peakOn: true, peak: [[13, 16], [19, 23]], // heures de pointe (heure de Syrie)
  peakDelayMin: 15, peakSearchMin: 2,       // réglages propres aux heures de pointe
  pickMin: 2, dropMin: 2, acceptMin: 1, buffer: 1, // temps de retrait, de remise, d'acceptation, marge d'arrivée (min)
  offerSec: 45,        // temps de réponse du chauffeur (s)
  tickMin: 2,          // intervalle entre deux calculs du serveur (min)
  maxEvals: 6000,      // plafond de calcul par passage (protège le quota gratuit du serveur)
  roads: true          // distances et durées réelles par la route (OSRM) ; estimation si le service ne répond pas
};
export const VEH_CAP = { 0: 5, 1: 3, 2: 2, 3: 5, 4: 5, 5: 5 }; // voiture, moto, vélo, camionnette, camion, autre
const LIM = { target: [0, 100], maxOrders: [1, 5], maxDelayMin: [0, 45], maxBagMin: [15, 90], searchMin: [0, 15], minExtra: [0, 1e6], payKm: [0, 1e6], payMin: [0, 1e6], costKm: [0, 1e5], minSave: [0, 90], radius: [1, 60], peakDelayMin: [0, 45], peakSearchMin: [0, 15], offerSec: [20, 170], maxEvals: [1000, 2e6] };
export function cleanCfg(x = {}) {
  const c = { ...V2_DEFAULTS, ...x };
  for (const [k, [a, b]] of Object.entries(LIM)) { const v = +c[k]; c[k] = Number.isFinite(v) && c[k] !== '' && c[k] !== null ? Math.min(b, Math.max(a, v)) : V2_DEFAULTS[k]; }
  c.maxOrders = Math.round(c.maxOrders); if (!Array.isArray(c.peak)) c.peak = V2_DEFAULTS.peak;
  return c;
}
export const isPeak = (c, now) => { if (!c.peakOn) return false; const d = new Date(now + 3 * 3600e3), h = d.getUTCHours() + d.getUTCMinutes() / 60; return c.peak.some(([a, b]) => a <= b ? h >= a && h < b : h >= a || h < b); };

// vitesse : 25 km/h en ville (3 premiers km), 45 km/h sur la route entre villages
export const kmToMin = km => km <= 3 ? km * 2.4 : 7.2 + (km - 3) * (60 / 45);
export const roadKm = (a, b) => hav(a, b) * 1.35;

/**
 * planV2 : meilleure répartition de toutes les commandes repas à attribuer.
 * orders  : commandes ouvertes (status 0) et en cours (1, 2) ; drivers : [{ id, lat, lon, at, online, veh, cap, svc, active: [ids] }]
 * pt(o, 'from'|'to') ; net(o) : part normale du chauffeur pour cette commande seule (anciennes livres)
 * M : distances réelles { idx(p), n, km, min } (OSRM, voir run.js) ou null ; rate : part déjà regroupée aujourd'hui (0–1), pour doser l'effort vers l'objectif
 * Résultat : { offers, decisions, stats }
 */
export function planV2({ orders, drivers, pt, net, cfg = {}, now = Date.now(), M = null, rate = 0 }) {
  const c = cleanCfg(cfg), peak = isPeak(c, now), maxDelay = peak ? c.peakDelayMin : c.maxDelayMin, search = peak ? c.peakSearchMin : c.searchMin;
  const press = c.target > 0 ? Math.max(0, Math.min(1, (c.target / 100 - rate) / (c.target / 100))) : 0; // 0 = objectif atteint, 1 = loin de l'objectif
  let evals = 0; const byId = new Map(orders.map(o => [o.id, o]));
  // projection plane locale (précise à l'échelle du gouvernorat) : beaucoup plus rapide qu'une formule sphérique à chaque essai
  const K = Math.PI / 180 * 6371 * 1.35, cos = Math.cos(32.7 * Math.PI / 180), P = p => ({ x: p.lon * K * cos, y: p.lat * K, i: M ? M.idx(p) : -1 });
  let tKm = 0, tMin = 0;
  const trip = (a, b) => { if (M && a.i >= 0 && b.i >= 0) { const q = a.i * M.n + b.i; if (M.km[q] >= 0) { tKm = M.km[q]; tMin = M.min[q]; return; } } const dx = a.x - b.x, dy = a.y - b.y; tKm = Math.sqrt(dx * dx + dy * dy); tMin = kmToMin(tKm); };

  const jobs = new Map();
  const job = o => {
    if (jobs.has(o.id)) return jobs.get(o.id);
    const A = pt(o, 'from'), B = pt(o, 'to') || A; if (!A) { jobs.set(o.id, null); return null; }
    const a = P(A), b = P(B); trip(a, b); const dir = tMin, dirKm = tKm, ready = (readyAt(o, now) - now) / 60e3, picked = o.status === 2;
    // livraison directe idéale : prête → retrait → trajet direct → remise. La limite est fixe : des ajouts successifs ne la repoussent jamais.
    const rd0 = o.rstatus === 'ready' && o.ts && +o.ts.rd ? (o.ts.rd - now) / 60e3 : ready, ideal = rd0 + c.pickMin + dir + c.dropMin;
    // commande pas encore attribuée : la limite part de maintenant (si les chauffeurs manquent, une tournée reste meilleure qu'attendre encore)
    const from = o.status === 0 ? Math.max(0, rd0) + c.pickMin + dir + c.dropMin : ideal;
    const j = { id: o.id, o, a, b, dir, dirKm, ready: Math.max(0, ready), ideal, from, lim: from + maxDelay, bag: Math.max(c.maxBagMin, dir + c.dropMin + maxDelay), picked,
      pk: picked && o.ts && +o.ts.pk ? (o.ts.pk - now) / 60e3 : 0, rid: o.rid || o.id, net: Math.max(1, net(o)), tried: new Set(o.tried || []), old: Math.max(0, (now - (o.prepAt || o.createdAt || now)) / 60e3 - 5) };
    jobs.set(o.id, j); return j;
  };
  // parcours d'une tournée ; r : { ok, min, km, wait, eta }. strict : refuse dès qu'un client dépasse sa limite
  const R = { ok: true, min: 0, km: 0, wait: 0, over: 0 };
  const run = (start, t0, S, strict) => {
    evals++; let t = t0, km = 0, wait = 0, over = 0, cur = start, last = null;
    for (let i = 0; i < S.length; i++) { const s = S[i], j = s.j; trip(cur, s.p); t += tMin; km += tKm; cur = s.p;
      if (s.k === 'p') { if (t < j.ready) { wait += j.ready - t; t = j.ready; } t += last === j.rid ? 0.5 : c.pickMin; last = j.rid; s.t = t; j._pk = t; }
      else { t += c.dropMin; last = null; s.t = t; if (t > j.lim) over += t - j.lim;
        if (strict && (t > j.limX || t - (j.picked ? j.pk : j._pk) > j.bagX)) { R.ok = false; return false; } } }
    R.ok = true; R.min = t - t0; R.km = km; R.wait = wait; R.over = over; return true;
  };
  const stopsOf = j => j.picked ? [{ k: 'd', j, p: j.b }] : [{ k: 'p', j, p: j.a }, { k: 'd', j, p: j.b }];
  // meilleur ordre : toutes les permutations valides (élagage) jusqu'à 6 arrêts, sinon insertions puis déplacements d'arrêts
  const exact = (start, t0, S) => {
    let best = null, bk = Infinity; const n = S.length, used = new Array(n).fill(false), seq = [];
    const rec = () => { if (seq.length === n) { if (run(start, t0, seq, false)) { const k = R.min + R.over * 20; if (k < bk) { bk = k; best = seq.slice(); } } return; }
      for (let i = 0; i < n; i++) { if (used[i]) continue; const s = S[i]; if (s.k === 'd' && !s.j.picked && !seq.some(x => x.k === 'p' && x.j === s.j)) continue; used[i] = true; seq.push(s); rec(); seq.pop(); used[i] = false; } };
    rec(); return best || S;
  };
  const improve = (start, t0, S) => {
    if (S.length <= 6) return exact(start, t0, S);
    let cur = S; run(start, t0, cur, false); let bk = R.min + R.over * 20, go = true, n = 0;
    while (go && n++ < 4) { go = false;
      for (let i = 0; i < cur.length; i++) for (let k = 0; k < cur.length; k++) { if (i === k) continue; const T = cur.slice(), [s] = T.splice(i, 1); T.splice(k, 0, s);
        if (!s.j.picked) { const a = T.findIndex(x => x.k === 'p' && x.j === s.j), b = T.findIndex(x => x.k === 'd' && x.j === s.j); if (a > b) continue; }
        run(start, t0, T, false); const v = R.min + R.over * 20; if (v < bk - 0.01) { bk = v; cur = T; go = true; } } }
    return cur;
  };

  // ---- commandes à attribuer et chauffeurs utilisables ----
  const foodOpen = orders.filter(o => o.status === 0 && !o.pid && o.service === 'food' && (!o.sched || o.sched - now < 40 * 60e3) && (!o.rid || ['accepted', 'ready'].includes(o.rstatus)) && !(o.disp && (o.disp.until || 0) > now));
  const open = foodOpen.map(job).filter(Boolean).sort((a, b) => a.ready - b.ready);
  // pôles d'activité : restaurants des commandes actuelles (retour à vide estimé vers le plus proche)
  const hubs = []; { const n = new Map(); orders.forEach(o => { if (o.service !== 'food') return; const j = job(o); if (j) { const e = n.get(j.rid) || { p: j.a, n: 0 }; e.n++; n.set(j.rid, e); } }); [...n.values()].sort((a, b) => b.n - a.n).slice(0, 8).forEach(e => hubs.push(e.p)); }
  const back = p => { let b = 0; for (let i = 0; i < hubs.length; i++) { const dx = p.x - hubs[i].x, dy = p.y - hubs[i].y, d = Math.sqrt(dx * dx + dy * dy); if (!i || d < b) b = d; } return b * 0.5; };
  const offered = new Map(); orders.forEach(o => { if (o.status === 0 && o.disp && (o.disp.until || 0) > now) offered.set(o.disp.pid, 1); });
  const plans = [];
  for (const d of drivers) {
    if (!d.online || d.lat == null || now - (d.at || 0) > 10 * 60e3 || offered.has(d.id)) continue;         // hors ligne, GPS perdu, ou offre déjà en attente
    if (Array.isArray(d.svc) && !d.svc.includes('food')) continue;                                             // préférences et autorisations du chauffeur
    const act = (d.active || []).map(id => byId.get(id)).filter(o => o && (o.status === 1 || o.status === 2));
    if (act.some(o => o.service !== 'food')) continue;                                                         // jamais avec un taxi ou un autre service
    const J = act.map(job).filter(Boolean); if (J.length !== act.length) continue;
    const cap = c.batch ? Math.min(c.maxOrders, VEH_CAP[d.veh || 0] || c.maxOrders, d.cap || 9) : 1;
    const here = P(d), p = { d, here, t0: J.length ? 0 : c.acceptMin, cap, act: J, add: [], S: [], min: 0, km: 0, cost: 0, hb: back(here), ver: 0 };
    if (J.length) { p.S = improve(here, 0, J.flatMap(stopsOf)); run(here, 0, p.S, false); p.min = R.min; p.km = R.km; p.S.forEach(s => { if (s.k === 'd') s.j.eta0 = s.t; }); }
    p.base = { min: p.min, km: p.km, S: p.S.slice() };
    plans.push(p);
  }
  // limites effectives : un client déjà en retard (manque de chauffeurs) n'est presque plus retardé
  const setLim = j => { j.limX = Math.max(j.lim, (j.eta0 || 0) + 2); j.bagX = j.picked && j.eta0 ? Math.max(j.bag, j.eta0 - j.pk + 2) : j.bag; };
  plans.forEach(p => p.act.forEach(setLim));

  // ---- coût d'une insertion : ce que Speed paierait en plus + valeur des km + minutes de retard ----
  const reasons = new Map(); const why = (j, k) => { const m = reasons.get(j.id) || {}; m[k] = (m[k] || 0) + 1; reasons.set(j.id, m); };
  const LATE = 250; // valeur d'une minute de retard d'un client (anciennes livres), pour choisir entre deux solutions
  function insert(j, p) {
    const n = p.act.length + p.add.length;
    if (j.tried.has(p.d.id)) return null;
    if (!n) { // chauffeur libre : livraison seule
      trip(p.here, j.a); if (tKm > c.radius * (1 + j.old / 10)) return null; // le rayon s'élargit avec l'attente : aucune commande n'est oubliée
      const S = stopsOf(j); run(p.here, p.t0, S, false);
      const eta = S[1].t, lat = Math.max(0, eta - j.ideal);
      return { p, S, kind: 'single', pay: j.net, dkm: R.km, dmin: R.min, eta, cost: j.net + c.costKm * (R.km + back(j.b) - p.hb) + LATE * lat };
    }
    if (n >= p.cap) { why(j, 'capacity'); return null; }
    j.limX = j.lim; j.bagX = j.bag;
    const S = p.S, m = S.length, pk = { k: 'p', j, p: j.a }, dr = { k: 'd', j, p: j.b }; let best = null, bk = Infinity;
    for (let i = 0; i <= m; i++) for (let k = i; k <= m; k++) {
      if (evals > c.maxEvals) break;
      const T = new Array(m + 2); let w = 0; for (let q = 0; q <= m; q++) { if (q === i) T[w++] = pk; if (q === k) T[w++] = dr; if (q < m) T[w++] = S[q]; }
      if (!run(p.here, p.t0, T, true)) continue;
      if (R.min < bk) { bk = R.min; best = { T, min: R.min, km: R.km, wait: R.wait, eta: dr.t }; }
    }
    if (!best) { why(j, 'delay'); return null; }
    const dkm = Math.max(0, best.km - p.km), dmin = Math.max(0, best.min - p.min), raw = Math.max(c.minExtra, c.payKm * dkm + c.payMin * dmin);
    if (raw > j.net * (1 - c.minSave / 100)) { why(j, 'cost'); return null; }        // pas plus économique qu'une livraison séparée
    const lat = Math.max(0, best.eta - j.ideal), end = best.T[best.T.length - 1].p, end0 = S.length ? S[S.length - 1].p : p.here;
    return { p, S: best.T, kind: p.act.length ? 'add' : 'group', pay: raw, dkm, dmin, eta: best.eta, cost: raw + c.costKm * (dkm + back(end) - back(end0)) + LATE * lat - press * 0.25 * j.net };
  }
  const commit = (j, x) => { const p = x.p; p.S = x.S; run(p.here, p.t0, p.S, false); p.min = R.min; p.km = R.km; p.add.push(j); p.cost += x.cost; j.x = x; j.plan = p; if (p.add.length === 1 && !p.act.length) { j.eta0 = x.eta; setLim(j); j.limX = Math.max(j.lim, x.eta + maxDelay * 0.35); j.lim = j.limX; } };
  const drop = j => { const p = j.plan; p.add = p.add.filter(x => x !== j); p.cost -= j.x.cost; j.plan = null; const S = p.S.filter(s => s.j !== j); p.S = S; if (S.length) { run(p.here, p.t0, S, false); p.min = R.min; p.km = R.km; } else { p.min = 0; p.km = 0; } };
  // chauffeurs à comparer : les plus proches du restaurant (libres), et les tournées qui passent le plus près de la commande
  const near = (j, list, n, f) => { const L = []; for (const p of list) { const v = f(p); if (L.length < n) { L.push([v, p]); if (L.length === n) L.sort((a, b) => a[0] - b[0]); } else if (v < L[n - 1][0]) { L[n - 1] = [v, p]; for (let i = n - 1; i && L[i][0] < L[i - 1][0]; i--) { const t = L[i]; L[i] = L[i - 1]; L[i - 1] = t; } } } return L.map(x => x[1]); };
  const d2 = (a, b) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };
  const bestFor = (j, not) => {
    const idle = plans.filter(p => !p.act.length && !p.add.length && p !== not && !j.tried.has(p.d.id)), busy = c.batch ? plans.filter(p => (p.act.length || p.add.length) && p !== not) : [];
    let b = null; const see = x => { if (x && (!b || x.cost < b.cost)) b = x; };
    near(j, idle, 4, p => d2(p.here, j.a)).forEach(p => see(insert(j, p)));
    near(j, busy, 12, p => { let m = d2(p.here, j.a), e = d2(p.here, j.b); for (const s of p.S) { const u = d2(s.p, j.a), v = d2(s.p, j.b); if (u < m) m = u; if (v < e) e = v; } return m * 1.5 + e; }).forEach(p => see(insert(j, p)));
    return b;
  };
  // 1) construction : les commandes les plus urgentes d'abord, chacune à son meilleur endroit
  for (const j of open) { const x = bestFor(j); if (x) commit(j, x); }
  // 2) amélioration : chaque commande est retirée puis replacée si la répartition TOTALE devient moins chère
  for (let r = 0; r < 2; r++) { let moved = false;
    for (const j of open) { if (evals > c.maxEvals * 0.8) break; const p0 = j.plan, x0 = j.x; if (p0 && p0.add[0] === j && p0.add.length > 1) continue;
      let saved = null; if (p0) { saved = { S: p0.S, min: p0.min, km: p0.km, add: p0.add, cost: p0.cost, lim: j.lim }; j.lim = j.from + maxDelay; drop(j); }
      const x = bestFor(j, p0);
      if (x && (!p0 || x.cost < x0.cost - 50)) { commit(j, x); moved = true; }
      else if (p0) { Object.assign(p0, { S: saved.S, min: saved.min, km: saved.km, add: saved.add, cost: saved.cost }); j.lim = saved.lim; j.plan = p0; j.x = x0; setLim(j); }
    }
    if (!moved) break; }

  // ---- offres : une par chauffeur, seulement quand il est temps de partir ----
  const offers = [], decisions = [], recent = orders.filter(o => o.service === 'food' && now - (o.createdAt || 0) < 15 * 60e3).length / 15; // commandes par minute
  for (const p of plans) { if (!p.add.length) continue;
    p.S = improve(p.here, p.t0, p.S); run(p.here, p.t0, p.S, false); p.min = R.min; p.km = R.km;
    const solo0 = !p.act.length, eta = {}; p.S.forEach(s => { if (s.k === 'd') eta[s.j.id] = +s.t.toFixed(1); });
    let go, startMin;
    if (solo0) {
      const f = p.S[0]; trip(p.here, f.p); startMin = f.j.ready - tMin - c.acceptMin - c.buffer;              // partir pour arriver quand c'est prêt
      // commande seule : courte recherche d'une partenaire, seulement si d'autres commandes arrivent vraiment et sans dépasser la limite du client
      const slack = f.j.lim - (eta[f.j.id] || 0), hold = p.add.length === 1 && c.batch && recent * search > 0.3 ? Math.min(search * (0.4 + 0.6 * press), slack * 0.4) : 0;
      startMin += Math.max(0, hold); if (startMin <= 0 && hold > 0 && f.j.o.createdAt && (now - f.j.o.createdAt) / 60e3 > hold + Math.max(0, (+f.j.o.prep || 0))) startMin = 0;
      go = startMin < c.tickMin;
    } else { // ajout à une tournée en cours : proposé quand le retrait approche (ou avant un arrêt déjà prévu)
      const i = p.S.findIndex(s => s.k === 'p' && p.add.includes(s.j)), before = p.S.slice(i + 1).some(s => p.act.includes(s.j)); startMin = p.S[i].t - 12; go = before || startMin < c.tickMin; }
    const prim = solo0 ? p.add.reduce((a, b) => b.net > a.net ? b : a) : null, extra = p.add.filter(j => j !== prim);
    let bMin = p.base.min, bKm = p.base.km; if (prim) { run(p.here, p.t0, stopsOf(prim), false); bMin = R.min; bKm = R.km; }
    const dkm = Math.max(0, p.km - bKm), dmin = Math.max(0, p.min - bMin), sum = extra.reduce((a, j) => a + j.net, 0), tot = extra.length ? Math.max(c.minExtra * extra.length, c.payKm * dkm + c.payMin * dmin) : 0;
    const sp = {}; extra.forEach(j => { sp[j.id] = Math.min(100, Math.max(10, Math.ceil(100 * Math.max(c.minExtra, tot * j.net / sum) / j.net - 1e-9))); });
    const pay = Math.round((prim ? prim.net : 0) + extra.reduce((a, j) => a + j.net * sp[j.id] / 100, 0)), sep = Math.round(p.add.reduce((a, j) => a + j.net, 0));
    // km d'une livraison séparée : un autre chauffeur venant du pôle d'activité le plus proche, aller et retour à vide compris pour moitié
    const sepKm = extra.reduce((a, j) => a + j.dirKm + 1.5 + back(j.b), 0), kind = solo0 ? (extra.length ? 'group' : 'single') : 'add';
    const of = { pid: p.d.id, kind, go, startAt: Math.round(now + Math.max(0, startMin) * 60e3), oids: p.add.map(j => j.id), primary: prim ? prim.id : null, with: p.act.map(j => j.id), sp, pay, separate: sep, saving: sep - pay,
      km: +p.km.toFixed(2), min: Math.round(p.min), dkm: +(solo0 ? p.km : dkm).toFixed(2), dmin: Math.round(solo0 ? p.min : dmin), saveKm: +Math.max(0, sepKm - dkm).toFixed(2), seq: p.S.map(s => s.k + ':' + s.j.id), eta,
      late: +Math.max(0, ...p.add.map(j => eta[j.id] - j.ideal)).toFixed(1) };
    offers.push(of);
    p.add.forEach(j => decisions.push({ oid: j.id, no: j.o.no || '', action: go ? 'offer' : 'wait', startAt: of.startAt, readyAt: readyAt(j.o, now), kind, n: p.add.length + p.act.length, pid: p.d.id, eta: eta[j.id], reason: kind === 'single' ? main(j) : '' }));
  }
  function main(j) { if (!c.batch) return 'off'; if (j.tried.size) return 'refused'; const m = reasons.get(j.id); if (!m) return 'alone'; return Object.entries(m).sort((a, b) => b[1] - a[1])[0][0]; }
  open.forEach(j => { if (!j.plan) decisions.push({ oid: j.id, no: j.o.no || '', action: 'none', startAt: now, readyAt: readyAt(j.o, now), kind: 'none', n: 0, pid: null, reason: 'nodriver' }); });
  return { offers, decisions, stats: { open: open.length, drivers: plans.length, evals, capped: evals > c.maxEvals, peak, press: +press.toFixed(2) } };
}

/**
 * Commande « principale » annulée après l'acceptation : les commandes ajoutées étaient payées avec un supplément seulement.
 * Le chauffeur ne doit pas être lésé : la plus chère des commandes restantes redevient principale (100 %).
 * Retourne [{ oid, stackPct }] — appliqué seulement en mode réel.
 */
export function repairPay(group, net) {
  const L = group.filter(o => o && o.status !== -1); if (!L.length || L.some(o => !o.stack)) return [];
  const m = L.reduce((a, b) => net(b) > net(a) ? b : a); return (+m.stackPct || 0) >= 100 ? [] : [{ oid: m.id, stackPct: 100 }];
}
