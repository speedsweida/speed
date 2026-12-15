// Simulation de Speed Smart Dispatch (données FICTIVES, aucun réseau, aucune base) : la même journée de commandes est jouée
// avec le système actuel, le moteur V1 et le moteur V2, avec les mêmes chauffeurs, les mêmes restaurants et les mêmes aléas.
//   node tests/sim/sim.mjs            → tableau de comparaison (100, 400, 1 000, 5 000 commandes par jour)
//   node tests/sim/sim.mjs --json f   → résultats complets dans f
import { PLD } from '../../js/places.js';
import { decide } from '../../workers/dispatch/engine.js';
import { planV2, kmToMin, roadKm, V2_DEFAULTS, cleanCfg, isPeak } from '../../workers/dispatch/v2.js';

const PL = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
export const TAR = { fb: 0.5, fk: 0.15, syp: 13450, comm: 0.15 }; // tarifs et commission ACTUELS de l'appli (js/config.js), lus seulement
export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.n = (m = 0, s = 1) => m + s * Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f()); f.pick = a => a[Math.floor(f() * a.length)]; return f; }
// tirage fixe propre à une commande (les systèmes comparés subissent exactement les mêmes aléas)
const hash = (...k) => { let h = 2166136261; for (const c of k.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const C0 = PL['soueida-centre'], jit = (R, p, km) => { const a = R() * 2 * Math.PI, d = km * Math.sqrt(R()); return { lat: p.lat + d * Math.cos(a) / 111, lon: p.lon + d * Math.sin(a) / 93.4 }; };
const HRS = [[10, 11, .03], [11, 12, .05], [12, 13, .08], [13, 14, .12], [14, 15, .12], [15, 16, .07], [16, 17, .05], [17, 18, .05], [18, 19, .07], [19, 20, .10], [20, 21, .11], [21, 22, .08], [22, 23, .05], [23, 24, .02]];
export const DAY0 = Date.UTC(2027, 0, 12, 0) - 3 * 3600e3; // minuit en Syrie
export const REST = n => Math.round(n <= 100 ? 15 : n <= 400 ? 35 : n <= 1000 ? 70 : n <= 5000 ? 190 : 330);
export const DRV = n => Math.round(n * 0.08 + 6);

// une journée : restaurants, commandes, chauffeurs. geo : proportions (ville / villages proches / lointains) des restaurants et des clients
export function makeDay({ n, seed = 1, rests = REST(n), drivers = DRV(n), geo = {}, prep = [10, 35] }) {
  const R = rng(seed * 7919 + n), g = { rCity: .78, cCity: .68, cNear: .22, rSpread: 1.5, cSpread: 3, ...geo };
  const vill = PLD.filter(p => !p[0].startsWith('soueida')).map(p => ({ lat: p[3], lon: p[4] })), near = vill.filter(p => roadKm(p, C0) < 14), towns = [PL.shahba, PL.salkhad, PL['al-qurayya'], PL.qanawat, PL['al-kafr']].filter(Boolean);
  const RS = Array.from({ length: rests }, (_, i) => ({ id: 'R' + i, pos: R() < g.rCity ? jit(R, C0, g.rSpread) : jit(R, R.pick(towns), 0.8), w: 1 / (1 + i * 0.35), late: Math.max(0, Math.round(R.n(2, 2))) }));
  const W = RS.reduce((a, r) => a + r.w, 0), pickR = () => { let x = R() * W; for (const r of RS) { x -= r.w; if (x <= 0) return r; } return RS[0]; };
  const orders = [];
  for (let i = 0; i < n; i++) {
    let x = R(), h = HRS[0]; for (const s of HRS) { if (x < s[2]) { h = s; break; } x -= s[2]; h = s; }
    const r = pickR(), u = R(), B = u < g.cCity ? jit(R, r.pos, g.cSpread) : u < g.cCity + g.cNear ? jit(R, R.pick(near), 0.6) : jit(R, R.pick(vill.filter(p => roadKm(p, r.pos) < 30)), 0.6);
    const at = DAY0 + (h[0] + R() * (h[1] - h[0])) * 3600e3, p = Math.round((prep[0] + R() * (prep[1] - prep[0])) / 5) * 5, sKm = roadKm(r.pos, B);
    orders.push({ id: 'o' + i, no: String(i), service: 'food', rid: r.id, rest: r, fromPos: r.pos, toPos: B, createdAt: at, accAt: at + 60e3, prep: p, pLate: r.late, rdyAt: at + 60e3 + Math.max(5, p + r.late + R.n(0, 3)) * 60e3, km: sKm, fee: TAR.fb + TAR.fk * sKm * (1.3 / 1.35) });
  }
  orders.sort((a, b) => a.createdAt - b.createdAt);
  const DR = Array.from({ length: drivers }, (_, i) => { const base = R() < Math.max(.6, g.rCity) ? C0 : R.pick(towns), pos = jit(R, base, 1.5); return { id: 'd' + i, pos, base: jit(R, base, 1), veh: R() < .6 ? 1 : 0, cap: 5,
    // moitié toute la journée, moitié aux heures de pointe
    on: i % 2 ? [[10, 25.5]] : [[12.5, 16.5], [18.5, 24.5]] }; });
  return { n, seed, RS, orders, DR };
}

/** Joue la journée avec un système : 'now' (actuel), 'v1', 'v2'. */
export function simulate(day, sys, { cfg = {}, tickS = sys === 'now' ? 10 : 120, refuse = .08, noAns = .03, refuseAdd = .10, cancel = .0, gpsLoss = 0, inspect = null } = {}) {
  const O = day.orders.map(o => ({ ...o, status: -9, rstatus: 'new', tried: [], ts: {} })), byId = new Map(O.map(o => [o.id, o]));
  const D = day.DR.map(d => ({ ...d, pos: { ...d.pos }, stops: [], leg: null, clock: 0, km: 0, emptyKm: 0, pay: 0, busyMs: 0, onMs: 0, act: [], refs: 0 }));
  const min = 60e3, end = DAY0 + 27 * 3600e3, netU = o => o.fee * (1 - TAR.comm) * TAR.syp, vcfg = { tickMin: tickS / 60, ...cfg }, cv = cleanCfg(vcfg);
  const st = { ev: 0, evL: 0, tgt: 0, offers: 0, accepted: 0, refused: 0, noans: 0, addOffers: 0, addAccepted: 0, cpu: [], evals: [], reads: 0, writes: 0, reasons: {}, dbl: 0, capped: 0, cancelled: 0 };
  let rate = 0, nDone = 0, nGrp = 0; const pend = []; let trips = 0, tripSeq = 0;
  // déplacement réel : durée estimée × aléa propre au trajet (circulation), identique pour tous les systèmes
  const legMin = (a, b, s) => kmToMin(roadKm(a, b)) * (0.88 + 0.35 * hash('t', s.k, s.o.id));
  const posAt = (d, t) => { if (!d.leg) return d.pos; const f = Math.min(1, Math.max(0, (t - d.leg.t0) / (d.leg.t1 - d.leg.t0))); return { lat: d.leg.a.lat + (d.leg.b.lat - d.leg.a.lat) * f, lon: d.leg.a.lon + (d.leg.b.lon - d.leg.a.lon) * f }; };
  const addKm = (d, a, b) => { const k = roadKm(a, b); d.km += k; if (!d.act.some(o => o.status === 2)) d.emptyKm += k; };
  function advance(d, t) {
    while (d.stops.length) { const s = d.stops[0], P = s.k === 'h' ? d.base : s.k === 'p' ? s.o.fromPos : s.o.toPos;
      // sans commande : le chauffeur revient vers sa zone habituelle (kilomètres à vide)
      if (s.k === 'h') { if (!d.leg) { const k = roadKm(d.pos, P); if (k < .7) { d.stops = []; return; } d.leg = { a: d.pos, b: P, t0: d.clock, t1: d.clock + kmToMin(k) * min }; } if (d.leg.t1 > t) return; addKm(d, d.leg.a, d.leg.b); d.pos = P; d.clock = d.leg.t1; d.leg = null; d.stops = []; return; }
      if (!s.arr) { if (!d.leg) d.leg = { a: d.pos, b: P, t0: d.clock, t1: d.clock + legMin(d.pos, P, s) * min };
        if (d.leg.t1 > t) return; addKm(d, d.leg.a, d.leg.b); d.pos = P; d.clock = d.leg.t1; d.leg = null; s.arr = d.clock; if (s.k === 'p') s.o.ts.arr = s.arr; }
      if (s.k === 'p') { const r = Math.max(d.clock, s.o.rdyAt), f = r + (d.lastR === s.o.rid && d.clock - (d.lastT || 0) < min ? .5 : 2) * min; if (f > t) return; s.o.wait = r - s.arr; s.o.status = 2; s.o.ts.pk = f; d.clock = f; d.lastR = s.o.rid; d.lastT = f; }
      else { const f = d.clock + 2 * min; if (f > t) return; s.o.status = 3; s.o.doneAt = f; d.clock = f; d.lastR = null; d.act = d.act.filter(x => x !== s.o); nDone++; if (s.o.grouped) nGrp++; if (!d.act.length) d.busyMs += f - d.tripAt; }
      d.stops.shift(); if (!d.stops.length && !d.act.length) d.stops = [{ k: 'h' }]; }
  }
  function setRoute(d, S, t) { // nouvelle tournée : on repart de la position réelle ; un arrêt déjà atteint reste en premier
    if (d.leg) { const p = posAt(d, t); addKm(d, d.leg.a, p); d.pos = p; d.leg = null; d.clock = t; }
    const cur = d.stops[0]; if (cur && cur.k !== 'h' && cur.arr) { S = [cur, ...S.filter(x => !(x.k === cur.k && x.o === cur.o))]; } else if (!cur || cur.k === 'h') d.clock = Math.max(d.clock, t); d.stops = S; }
  const online = (d, t) => d.on.some(([a, b]) => t >= DAY0 + a * 3600e3 && t < DAY0 + b * 3600e3);
  const dist = (a, b) => roadKm(a, b) / 1.35;
  // itinéraire de l'appli actuelle : retraits (du plus proche) puis livraisons par le chemin le plus court
  const oldRoute = (d, pos) => { const S = []; let at = pos; d.act.filter(o => o.status === 1).sort((a, b) => dist(at, a.fromPos) - dist(at, b.fromPos)).forEach(o => { S.push({ k: 'p', o }); at = o.fromPos; });
    let best = null, bk = 1e9; const rec = (left, seq, km, cur) => { if (km >= bk) return; if (!left.length) { bk = km; best = seq; return; } left.forEach((x, i) => rec(left.filter((_, j) => j !== i), [...seq, x], km + dist(cur, x.toPos), x.toPos)); }; rec(d.act, [], 0, at);
    return [...S, ...(best || []).map(o => ({ k: 'd', o }))]; };
  function accept(d, L, t, pct, seq) {
    const was = d.act.length; for (const o of L) { if (o.status !== 0) { st.dbl++; continue; } o.status = 1; o.pid = d.id; o.disp = null; o.takenAt = t; o.trip = was ? d.trip : null; d.act.push(o); const f = pct[o.id] != null ? pct[o.id] / 100 : 1; o.pay = netU(o) * f; o.stack = f < 1 || pct[o.id] != null; o.stackPct = pct[o.id]; d.pay += o.pay; }
    if (!was) { d.trip = ++tripSeq; d.tripAt = t; trips++; } L.forEach(o => { o.trip = d.trip; });
    // regroupée = partage réellement une tournée avec une autre commande encore en cours au moment de l'acceptation
    if (d.act.length > 1) d.act.forEach(o => { if (!o.grouped) { o.grouped = true; } });
    st.maxAct = Math.max(st.maxAct || 0, d.act.length);
    const S = seq ? seq.map(x => ({ k: x[0], o: byId.get(x.slice(2)) })).filter(s => s.o.pid === d.id && !(s.k === 'p' && s.o.status === 2) && s.o.status !== 3 && s.o.status !== -1) : oldRoute(d, posAt(d, t));
    // sécurité : toute commande acceptée absente de l'itinéraire est ajoutée à la fin
    d.act.forEach(o => { if (o.status === 1 && !S.some(s => s.k === 'p' && s.o === o)) S.push({ k: 'p', o }); if (!S.some(s => s.k === 'd' && s.o === o)) S.push({ k: 'd', o }); });
    setRoute(d, S, t);
  }
  const listen = t => D.reduce((a, d) => a + (online(d, t) ? 1 : 0), 0), ev = (k, t) => { st.ev += k; st.evL += k * listen(t); };
  const offer = (d, L, t, pct, seq, sec) => { ev(L.length, t); st.tgt += L.length; const add = d.act.length > 0, r = hash('r', d.id, L[0].id, L.length), pr = add ? refuseAdd : refuse, until = t + sec * 1000; L.forEach(o => { o.disp = { pid: d.id, until }; }); st.offers++; if (add) st.addOffers++; st.writes += L.length;
    pend.push({ d, L, pct, seq, add, res: r < pr ? 'no' : r < pr + noAns ? 'none' : 'yes', at: r < pr + noAns && r >= pr ? until : t + (6 + 18 * hash('s', d.id, L[0].id)) * 1000 }); };
  let iO = 0, iA = 0; const acc = O.slice().sort((a, b) => a.accAt - b.accAt); const open = new Set(), step = sys === 'now' ? 10e3 : 10e3; let nextTick = DAY0 + 10 * 3600e3;
  for (let t = DAY0 + 10 * 3600e3; t < end; t += step) {
    while (iA < acc.length && acc[iA].accAt <= t) { const o = acc[iA++]; ev(1, t); o.status = 0; o.rstatus = 'accepted'; o.prepAt = o.accAt; open.add(o); if (cancel && hash('c', o.id) < cancel) o.cxAt = o.accAt + hash('cx', o.id) * 25 * min; }
    for (const d of D) { advance(d, t); if (online(d, t) || d.act.length) d.onMs += step; }
    // annulations (restaurant) : avant le retrait seulement
    if (cancel) for (const o of O) if (o.cxAt && o.cxAt <= t && (o.status === 0 || o.status === 1)) { if (o.pid) { const d = D.find(x => x.id === o.pid), g = d.act.filter(x => x.trip === o.trip); d.pay -= o.pay; d.act = d.act.filter(x => x !== o); const cur = d.stops[0]; const S = d.stops.filter(s => s.o !== o); if (cur && cur.o === o) { const p = posAt(d, t); if (d.leg) addKm(d, d.leg.a, p); d.pos = p; d.leg = null; d.clock = t; } d.stops = S; if (!d.act.length) { d.busyMs += t - d.tripAt; d.clock = t; d.stops = [{ k: 'h' }]; }
        if (sys === 'v2') { const L = g.filter(x => x !== o); if (L.length && L.every(x => x.stack)) { const m = L.reduce((a, b) => netU(b) > netU(a) ? b : a); d.pay += netU(m) - m.pay; m.pay = netU(m); m.stackPct = 100; } } }
      o.status = -1; st.cancelled++; open.delete(o); }
    for (const o of open) if (o.rstatus === 'accepted' && o.rdyAt <= t) { ev(1, t); o.rstatus = 'ready'; o.ts.rd = o.rdyAt; }
    for (let i = pend.length - 1; i >= 0; i--) { const q = pend[i]; if (q.at > t) continue; pend.splice(i, 1); q.L = q.L.filter(o => o.status === 0); if (!q.L.length) continue;
      ev(q.L.length, t); st.tgt += q.L.length;
      if (q.res === 'yes') { st.accepted++; if (q.add) st.addAccepted++; q.L.forEach(o => open.delete(o)); accept(q.d, q.L, t, q.pct, q.seq); }
      else { if (q.res === 'no') st.refused++; else st.noans++; q.L.forEach(o => { o.disp = null; o.tried.push(q.d.id); }); } }
    if (!open.size) { if (sys !== 'now' && t >= nextTick) { nextTick += tickS * 1000; st.reads += 1; } if (iA >= acc.length && D.every(d => !d.act.length)) break; continue; }
    if (sys === 'now') {
      // --- système actuel (téléphones) : chauffeur libre le plus proche dès l'acceptation du restaurant ---
      const busyN = new Set(pend.map(q => q.d.id)), off = o => o.disp && o.disp.until > t, waiting = [...open].filter(o => !off(o)), max = open.size >= 3 ? 5 : 2;
      const pairOk = (P, Ds, o) => { const D1 = Ds.reduce((a, b) => dist(P, b) > dist(P, a) ? b : a), D2 = o.toPos, via = Math.min(dist(P, D1) + dist(D1, D2), dist(P, D2) + dist(D2, D1)), far = Math.max(dist(P, D1), dist(P, D2)); if (via > far * 1.35 + 2) return null; const x = Math.min(...Ds.map(d => dist(d, D2))) * 1.25; return { x, sp: Math.min(100, Math.max(10, Math.round(100 * (TAR.fb + TAR.fk * x) / o.fee))) }; };
      for (const o of waiting) { if (off(o)) continue; let L = D.filter(d => !d.act.length && !busyN.has(d.id) && online(d, t) && dist(d.pos, o.fromPos) <= 10); if (L.length && L.every(d => o.tried.includes(d.id))) o.tried = []; L = L.filter(d => !o.tried.includes(d.id)); if (!L.length) continue;
        const d = L.reduce((a, b) => dist(b.pos, o.fromPos) < dist(a.pos, o.fromPos) ? b : a), G = [o], pct = {};
        // commande restée plus de 45 s sans offre : le chauffeur le plus proche la prend lui-même et l'appli cherche des commandes à joindre (1,5 km)
        if (t - Math.max(o.accAt, o.lastOff || 0) > 45e3) while (G.length < max) { let b = null; for (const x of waiting) { if (G.includes(x) || off(x) || (x.rid !== o.rid && dist(x.fromPos, o.fromPos) > 1.5)) continue; const k = pairOk(o.fromPos, G.map(y => y.toPos), x); if (k && (!b || k.x < b.k.x)) b = { x, k }; } if (!b) break; G.push(b.x); pct[b.x.id] = b.k.sp; }
        G.forEach(x => { x.lastOff = t + 30e3; }); busyN.add(d.id); offer(d, G, t, pct, null, 30); }
      // commande en plus : seulement quand tout est récupéré, restaurant à moins de 2 km, livraison sur le chemin
      for (const d of D) { if (d.act.length !== 1 /* l'appli n'affiche une offre en plus qu'avec UNE commande en cours */ || busyN.has(d.id) || d.act.some(o => o.status !== 2)) continue; const P = posAt(d, t); let b = null; for (const o of open) { if (off(o) || o.tried.includes(d.id) || dist(P, o.fromPos) > 2) continue; const k = pairOk(P, d.act.map(x => x.toPos), o); if (k && (!b || k.x < b.k.x)) b = { o, k }; } if (b) { busyN.add(d.id); offer(d, [b.o], t, { [b.o.id]: b.k.sp }, null, 30); } }
      continue;
    }
    if (t < nextTick) continue; nextTick += tickS * 1000;
    const act = O.filter(o => o.status === 1 || o.status === 2), lst = [...open, ...act];
    const drivers = D.filter(d => online(d, t) || d.act.length).map(d => { const p = posAt(d, t), lost = gpsLoss && hash('g', d.id, Math.floor(t / (20 * min))) < gpsLoss; return { id: d.id, lat: p.lat, lon: p.lon, at: lost ? t - 15 * min : t, online: online(d, t), veh: d.veh, active: d.act.map(o => o.id), seq: d.stops.filter(s => s.k !== 'h').map(s => s.k + ':' + s.o.id) }; });
    st.reads += lst.length + drivers.length + 3; st.fullTicks = (st.fullTicks || 0) + 1;
    const pt = (o, w) => o[w + 'Pos'], busyN = new Set(pend.map(q => q.d.id)); // une offre en attente : le chauffeur n'en reçoit pas d'autre
    for (const o of open) if (drivers.length && o.tried.length > 6) o.tried = [];
    const c0 = process.cpuUsage();
    if (sys === 'v1') {
      const free = drivers.filter(d => !busyN.has(d.id)), R = decide({ orders: lst.filter(o => !(o.status === 0 && o.disp && o.disp.until > t)), drivers: free, pt, cfg, now: t });
      const c1 = process.cpuUsage(c0); st.cpu.push((c1.user + c1.system) / 1000);
      for (const x of R) { if (x.action !== 'offer' || !x.best) continue; const o = byId.get(x.oid), d = D.find(y => y.id === x.best.pid), b = x.best.kind === 'batch'; offer(d, [o], t, b ? { [o.id]: 50 } : {}, b ? x.best.route.map(s => s.k + ':' + s.id) : null, 30); }
    } else {
      const R = planV2({ orders: lst, drivers, pt, net: netU, cfg: vcfg, now: t, rate });
      const c1 = process.cpuUsage(c0); st.cpu.push((c1.user + c1.system) / 1000); st.evals.push(R.stats.evals); (st.op = st.op || []).push(R.stats.open); (st.ops = st.ops || []).push([R.stats.ops, (c1.user + c1.system) / 1000]); if (R.stats.capped) st.capped++;
      const tot = O.reduce((a, o) => a + (o.status >= 1 ? 1 : 0), 0), gr = O.reduce((a, o) => a + (o.status >= 1 && o.grouped ? 1 : 0), 0); rate = tot > 10 ? gr / tot : 0;
      R.decisions.forEach(x => { if (x.action === 'offer') byId.get(x.oid).why = x.reason; });
      for (const f of R.offers) { if (inspect) inspect(f, { t, byId, D }); if (!f.go) continue; offer(D.find(y => y.id === f.pid), f.oids.map(i => byId.get(i)), t, f.sp, f.seq, cv.offerSec); }
    }
  }
  // ---- résultats ----
  const done = O.filter(o => o.status === 3), q = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const ideal = o => o.rdyAt + (2 + kmToMin(o.km) + 2) * min, delay = done.map(o => Math.max(0, (o.doneAt - ideal(o)) / min)), tot = done.map(o => (o.doneAt - o.createdAt) / min), bag = done.map(o => (o.doneAt - o.ts.pk) / min);
  const pay = done.reduce((a, o) => a + o.pay, 0), sep = done.reduce((a, o) => a + netU(o), 0), km = D.reduce((a, d) => a + d.km, 0), onH = D.reduce((a, d) => a + d.onMs, 0) / 3600e3, busyH = D.reduce((a, d) => a + d.busyMs, 0) / 3600e3;
  done.filter(o => !o.grouped).forEach(o => { const k = o.why || 'alone'; st.reasons[k] = (st.reasons[k] || 0) + 1; });
  const stacks = {}; done.forEach(o => { stacks[o.trip] = (stacks[o.trip] || 0) + 1; }); const sizes = {}; Object.values(stacks).forEach(k => { const z = k > 5 ? '6+' : String(k); sizes[z] = (sizes[z] || 0) + 1; });
  return { sys, n: day.n, done: done.length, undone: O.length - done.length - st.cancelled, grouped: done.filter(o => o.grouped).length / Math.max(1, done.length), trips, km, kmPer: km / done.length, emptyKm: D.reduce((a, d) => a + d.emptyKm, 0),
    pay, sep, save: sep - pay, payPer: pay / done.length, avgTot: avg(tot), p90Tot: q(tot, .9), avgDelay: avg(delay), p90Delay: q(delay, .9), late15: delay.filter(x => x > 15).length / done.length, late30: delay.filter(x => x > 30).length / done.length, avgBag: avg(bag), p95Bag: q(bag, .95), avgWait: avg(done.map(o => o.wait / min)),
    drvH: pay / onH, drvBusyH: pay / Math.max(.1, busyH), onH, busyH, util: busyH / onH, offers: st.offers, accRate: st.accepted / Math.max(1, st.accepted + st.refused + st.noans), addOffers: st.addOffers, addAcc: st.addAccepted / Math.max(1, st.addOffers), dbl: st.dbl, maxAct: st.maxAct, sizes, reasons: st.reasons, cancelled: st.cancelled, ev: st.ev, evL: st.evL, tgt: st.tgt, fullTicks: st.fullTicks || 0, feeSyp: done.reduce((a, o) => a + o.fee * TAR.syp, 0),
    opsCpu: st.ops, opsMax: Math.max(0, ...(st.ops || []).map(x => x[0])), opMax: Math.max(0, ...(st.op || [0])), opP95: q(st.op || [], .95), evP95: q(st.evals, .95), cpuAvg: avg(st.cpu), cpuP95: q(st.cpu, .95), cpuMax: Math.max(0, ...st.cpu), evMax: Math.max(0, ...st.evals), capped: st.capped, ticks: st.cpu.length, reads: st.reads, writes: st.writes, orders: O, D };
}
export const brief = r => `${r.sys.padEnd(4)} n=${String(r.n).padStart(4)} livrées ${r.done} regr ${(r.grouped * 100).toFixed(1)}% tournées ${r.trips} km/cmd ${r.kmPer.toFixed(2)} paie/cmd ${Math.round(r.payPer)} économie ${Math.round(r.save)} (${(r.save / r.sep * 100).toFixed(1)}%) total ${r.avgTot.toFixed(1)} p90 ${r.p90Tot.toFixed(0)} retard ${r.avgDelay.toFixed(1)} >15 ${(r.late15 * 100).toFixed(1)}% >30 ${(r.late30 * 100).toFixed(1)}% sac ${r.avgBag.toFixed(0)}/${r.p95Bag.toFixed(0)} attR ${r.avgWait.toFixed(1)} ch/h ${Math.round(r.drvH)} occ ${(r.util * 100).toFixed(0)}% cpu ${r.cpuAvg.toFixed(1)}/${r.cpuP95.toFixed(1)}/${r.cpuMax.toFixed(0)} cap ${r.capped} dbl ${r.dbl} max ${r.maxAct} rest ${r.undone}`;

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const A = process.argv.slice(2), lv = (A.find(x => /^[\d,]+$/.test(x)) || '100,400,1000,5000').split(',').map(Number), cfg = JSON.parse((A.find(x => x.startsWith('{')) || '{}'));
  for (const n of lv) { const day = makeDay({ n, seed: 1 }); for (const s of ['now', 'v1', 'v2']) { const t0 = Date.now(), r = simulate(day, s, s === 'v2' ? { cfg } : {}); console.log(brief(r), ((Date.now() - t0) / 1000).toFixed(1) + 's'); if (s === 'v2') console.log('     tailles', JSON.stringify(r.sizes), 'raisons', JSON.stringify(r.reasons)); } }
}
