// Speed Smart Dispatch V2 côté serveur (même tâche planifiée que V1, aucun service nouveau).
// MODE SIMULATION : calcule les tournées et les enregistre dans « dsim » (décisions) et « dstat » (compteurs du jour). Il n'écrit JAMAIS
// dans les commandes, les paiements ni les soldes.
// MODE RÉEL : il faut À LA FOIS le mode réel choisi dans Speed Admin (mode « live » + liveOn) et DISPATCH_LIVE = "1" sur le service. Le serveur
// envoie alors les repas environ 10 min avant qu'ils soient prêts, relance après un refus ou un silence, cherche de nouveau tant que personne
// n'est libre, prévient le chauffeur (notification) et rattrape les taxis restés sans offre. Voir live.js.
// Lectures limitées : une requête quand il n'y a rien à attribuer ; tarifs et retards des restaurants gardés en mémoire ; décisions réécrites seulement si elles changent.
import { planV2, repairPay, cleanCfg, roadKm } from './v2.js';
import { readyAt } from './engine.js';
import { PF, STALE, running, dueAt, loadDrivers, allowFn, nextTried, planTaxi, currentPay, notifyOffers } from './live.js';

const MEM = { tar: null, late: new Map(), prim: new Map() };
export const resetMem = () => { MEM.tar = null; MEM.late.clear(); MEM.prim.clear(); };
const ROADS = ['https://router.project-osrm.org/table/v1/driving/', 'https://routing.openstreetmap.de/routed-car/table/v1/driving/'];
const key = p => (+p.lat).toFixed(4) + ',' + (+p.lon).toFixed(4);
// matrice réelle (une seule requête par passage, 60 points au plus) ; en cas d'échec, l'estimation est utilisée
export async function roadMatrix(points, f) {
  const ix = new Map(), L = []; for (const p of points) { if (!p || ix.has(key(p))) continue; if (L.length >= 60) break; ix.set(key(p), L.length); L.push(p); }
  if (L.length < 2) return null;
  for (const u of ROADS) {
    try {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 4000);
      const r = await f(u + L.map(p => p.lon.toFixed(5) + ',' + p.lat.toFixed(5)).join(';') + '?annotations=duration,distance', { signal: ac.signal }); clearTimeout(to);
      if (!r.ok) continue; const j = await r.json(), n = L.length; if (j.code !== 'Ok' || !j.distances || !j.durations) continue;
      const km = new Float32Array(n * n).fill(-1), min = new Float32Array(n * n), far = (j.sources || []).map(s => (+s.distance || 0) > 1500);
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const d = j.distances[a][b], t = j.durations[a][b]; if (d == null || t == null || far[a] || far[b]) continue;
        const k = d / 1000, st = roadKm(L[a], L[b]) / 1.35; if (k > st * 2.6 + 4 || k < st * 0.9) continue; // point loin de toute route ou détour absurde : estimation
        km[a * n + b] = k; min[a * n + b] = Math.max(t / 60, k * 0.75); }
      return { n, km, min, idx: p => ix.has(key(p)) ? ix.get(key(p)) : -1 };
    } catch (e) {}
  }
  return null;
}

export async function runV2(env, { f, now, base, H, db, cfg, live, ptOf, enc, dec, budget, sent: pushed }) {
  // offre gratuite de Cloudflare : 50 requêtes par passage. Au-delà de ce budget, les commandes les moins urgentes partent au passage suivant.
  const t0 = Date.now(), at = () => now + Date.now() - t0, room = n => budget.n + n <= budget.max;
  const c2 = cfg.v2 && typeof cfg.v2 === 'object' ? cfg.v2 : {}, v = cleanCfg({ ...c2, ...(live ? { lead: Math.max(3, +cfg.lead || 10) } : {}), ...(+env.TICK_MIN > 0 ? { tickMin: +env.TICK_MIN, maxOps: Math.round(12000 * Math.min(1, +env.TICK_MIN / 2)) } : {}) });
  // mode réel : l'attribution automatique ne regroupe QUE si le regroupement est activé à part (grouping)
  if (live) { v.horizonMin = Math.max(v.horizonMin, v.lead + 2); v.batch = cfg.grouping === true && v.batch !== false; }
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, ''), day = new Date(now + 3 * 3600e3).toISOString().slice(0, 10);
  const flt = (p, op, x) => ({ fieldFilter: { field: { fieldPath: p }, op, value: enc(x) } });
  // seuls les champs utiles au calcul sont lus (moins de données à décoder : calcul du serveur plus court)
  const query = async (coll, where, limit, sel) => {
    const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where, limit, ...(sel ? { select: { fields: sel.map(fieldPath => ({ fieldPath })) } } : {}) } }) });
    if (!r.ok) throw new Error('lecture impossible ' + coll);
    return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), _ut: x.document.updateTime, ...Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, y]) => [k, dec(y)])) }));
  };
  // lecture d'un document avec ses listes et réglages imbriqués (le lecteur commun ne lit que les champs simples)
  const doc = async path => { const r = await f(`${base}/${path}`, { headers: await H() }); if (r.status === 404) return null; if (!r.ok) throw new Error('lecture impossible ' + path); const j = await r.json(); return { data: Object.fromEntries(Object.entries(j.fields || {}).map(([k, y]) => [k, dec(y)])), updateTime: j.updateTime }; };
  const commit = async writes => { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok ? null : (await r.text()).slice(0, 200) || 'erreur'; };
  const up = (path, o, pre, mask) => ({ update: { name: `${root}/${path}`, fields: Object.fromEntries(Object.entries(o).map(([k, x]) => [k, enc(x)])) }, updateMask: { fieldPaths: mask || Object.keys(o) }, ...(pre ? { currentDocument: pre } : {}) });

  const and = (...L) => ({ compositeFilter: { op: 'AND', filters: L } });
  const OF = ['status', 'service', 'pid', 'rid', 'rstatus', 'sched', 'disp', 'tried', 'from', 'to', 'fromPos', 'toPos', 'ts', 'prep', 'prepAt', 'createdAt', 'fee', 'no', 'stack', 'stackPct', 'paid', 'grp', 'cid', 'nveh'];
  // repas seulement, et seulement ceux acceptés par le restaurant (les taxis et les commandes pas encore acceptées ne sont pas lus) ;
  // puis la fiche d'état : si rien n'a changé et qu'aucune décision n'est due, le passage s'arrête là
  const okF = o => o.service === 'food' && ['accepted', 'ready'].includes(o.rstatus);
  // si la base refuse le filtre combiné (index manquant), retour automatique à l'ancienne lecture : rien ne se perd
  const all = live ? await query('orders', and(flt('status', 'EQUAL', 0), flt('service', 'IN', ['food', 'taxi'])), 400, OF)
    .catch(() => query('orders', flt('status', 'EQUAL', 0), 400, OF)) : null;
  const open = live ? all.filter(okF) : await query('orders', and(flt('status', 'EQUAL', 0), flt('service', 'EQUAL', 'food'), flt('rstatus', 'IN', ['accepted', 'ready'])), 400, OF)
    .catch(() => query('orders', flt('status', 'EQUAL', 0), 400, OF).then(L => L.filter(okF)));
  const taxis = live ? all.filter(o => o.service === 'taxi') : [];
  if (!open.length && !taxis.length) return { engine: 'v2', open: 0 };
  // retard habituel du restaurant (appris par Speed Store), gardé 30 min en mémoire : 15 fiches lues au plus par passage
  const lates = async L => { let n = 0; for (const r of new Set(L.filter(o => o.rid && !String(o.rid).startsWith('sample')).map(o => o.rid))) { const m = MEM.late.get(r); if (m && now - m.at < 30 * 60e3) continue; if (++n > (live ? 6 : 15)) break; try { const d = await db.get('restos/' + r); MEM.late.set(r, { at: now, v: (d && +d.data.pLate) || 0 }); } catch (e) {} }
    L.forEach(o => { const m = o.rid && MEM.late.get(o.rid); if (m) o.pLate = m.v; }); };
  // mode réel : rien à envoyer maintenant (repas prêts plus tard, offres en attente de réponse) → le passage s'arrête après une seule requête
  let taxiDue = [];
  if (live) { const soon = L => L.filter(o => !running(o, now) && readyAt(o, now) - now <= v.horizonMin * 60e3); await lates(soon(open));
    taxiDue = taxis.filter(o => !running(o, now) && dueAt(o, now, v.lead) <= now ); // taxi : recherche immédiate
    if (!soon(open).length && !taxiDue.length) return { engine: 'v2', live, open: open.length + taxis.length, skipped: 'wait' }; }
  const st0 = await doc('dstat/_v2');
  const st = (st0 && st0.data) || {}, seen = st.seen || {}, sent = st.sent || {};
  const osig = open.map(o => o.id + '@' + o._ut).sort().join('|');
  if (!live && st.osig === osig && now < (st.nextAt || 0)) return { engine: 'v2', open: open.length, skipped: 'same' };
  // un autre passage a proposé quelque chose ou fini pendant cette lecture : ses offres n'ont pas été vues → on laisse le passage suivant s'en occuper
  if (live && (st.fin || 0) > t0) return { engine: 'v2', skipped: 'busy' };
  // mode réel : un seul passage à la fois (bail d'une minute, écrit avec condition de version) : jamais deux serveurs qui proposent en même temps
  // Chaque offre est écrite AVEC le bail, dans la même écriture : si ce passage a dépassé sa durée et qu'un autre a pris la main, la base refuse
  // tout le lot. Un serveur lent ne peut donc jamais proposer sur la foi d'une ancienne lecture.
  let vt = null; const own = Math.random().toString(36).slice(2) + t0.toString(36);
  const held1 = async (W, data, pre) => { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes: [...W, up('dstat/_v2', data, pre)] }) }); if (!r.ok) return false; vt = ((await r.json()).writeResults || []).slice(-1)[0]?.updateTime; return true; };
  // 'ok' ; 'lost' : commande changée entre-temps ; 'stop' : bail perdu, ce passage s'arrête
  const offer = async W => { if (await held1(W, { own, lease: at() + 45e3, fin: Date.now() }, { updateTime: vt })) return 'ok'; const d = await doc('dstat/_v2'); return d && d.data.own === own ? 'lost' : 'stop'; };
  if (live) {
    if ((st.lease || 0) > now) return { engine: 'v2', skipped: 'busy' };
    if (!await held1([], { own, lease: now + 45e3 }, st0 ? { updateTime: st0.updateTime } : { exists: false })) return { engine: 'v2', skipped: 'busy' };
  }
  // (commandes en cours lues APRÈS le bail : un chauffeur qui vient d'accepter est bien compté comme occupé)
  const [cur, pos] = await Promise.all([query('orders', flt('status', 'IN', [1, 2]), 800, OF), live ? query('pros', flt('seen', 'GREATER_THAN', now - STALE), 500, PF) : query('pos', flt('on', 'EQUAL', true), 600, ['lat', 'lon', 'at', 'veh', 'svc', 'on'])]);
  if (!MEM.tar || now - MEM.tar.at > 5 * 60e3) { const t = await db.get('config/tarifs'), d = (t && t.data) || {}; MEM.tar = { at: now, comm: d.comm != null ? +d.comm : 15, syp: (+d.rate || 134.5) * 100, fb: d.fb, fk: d.fk, stackPct: d.stackPct }; }
  const net = o => (+o.fee || 0) * (1 - MEM.tar.comm / 100) * MEM.tar.syp, orders = [...open, ...cur];
  await lates(open); cur.forEach(o => { const m = o.rid && MEM.late.get(o.rid); if (m) o.pLate = m.v; });
  orders.forEach(o => { if (o.ts && o.ts.rdy) o.ts.rd = o.ts.rdy; });
  // lecture groupée (documents absents ignorés)
  const getDocs = async L => { const M0 = new Map(); if (!L.length) return M0; const r = await f(base + ':batchGet', { method: 'POST', headers: await H(), body: JSON.stringify({ documents: L.map(p => `${root}/${p}`) }) }); if (!r.ok) throw new Error('lecture impossible chauffeurs');
    (await r.json()).forEach(x => { if (x.found) M0.set(x.found.name.split('/documents/')[1], Object.fromEntries(Object.entries(x.found.fields || {}).map(([k, y]) => [k, dec(y)]))); }); return M0; };
  const place = id => ptOf({ from: id }, 'from'), allow = live ? allowFn({ ptOf, now, lead: v.lead }) : null;
  const held = new Set(live ? all.filter(o => running(o, now)).map(o => o.disp.pid) : []); // offre déjà en attente de réponse (repas ou taxi) : rien d'autre
  let drivers = live ? (await loadDrivers({ pros: pos, near: [...open, ...taxiDue].map(o => ptOf(o, 'from')).filter(Boolean), cur, getDocs, place, now })).filter(d => !held.has(d.id)) : pos.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, at: p.at, veh: p.veh || 0, svc: Array.isArray(p.svc) ? p.svc : null, online: true, active: cur.filter(o => o.pid === p.id).map(o => o.id) }));
  // offre restée sans réponse : le chauffeur est passé ; quand tous ont passé, on recommence le tour (aucune commande bloquée)
  const D = {}; const inc = (k, x = 1) => { if (x) D[k] = (D[k] || 0) + x; };
  open.forEach(o => { const d = o.disp, T = new Set(o.tried || []); if (d && d.pid && (d.until || 0) <= now) T.add(d.pid); o.tried = live ? nextTried(o, drivers, allow, now) : [...T]; if (!live && o.tried.length >= Math.max(3, Math.min(8, drivers.length))) o.tried = []; });
  // ---- taxis : le chauffeur taxi libre le plus proche ----
  let taxiOffers = 0, stop = false, more = false; let told = [];
  // notification notée dans la même écriture que l'offre (une seule fois, les téléphones n'envoient pas de doublon), envoyée juste après
  const noted = (id, pid, until) => up(`pushlog/${id}_offer_${pid}_${until}`, { at: now });
  const notify = async () => { const L = told; told = []; if (L.length) inc('push', await notifyOffers(env, { f, sent: pushed, getDocs, room }, L)); };
  if (live) { taxiDue.forEach(o => { o.tried = nextTried(o, drivers, allow, now); });
    for (const { o, pid } of planTaxi({ taxis: taxiDue, drivers, ptOf, allow, now })) { if (!room(6 + told.length * 2)) { more = true; break; } if (stop) break; const until = at() + v.offerSec * 1000;
      const k = await offer([up('orders/' + o.id, { disp: { pid, until, srv: 1, at: now }, tried: o.tried }, { updateTime: o._ut }), noted(o.id, pid, until)]); if (k === 'stop') { stop = true; break; } if (k !== 'ok') continue;
      drivers = drivers.filter(d => d.id !== pid); taxiOffers++; inc('taxi'); told.push({ o, pid }); }
    await notify(); }
  if (stop) return { engine: 'v2', live, open: open.length + taxis.length, taxi: taxiOffers, offers: 0, skipped: 'lease' };
  let M = null; if (v.roads && env.NO_ROADS !== '1') { const A = open.filter(o => o.service === 'food').slice(0, 14), P = A.flatMap(o => [ptOf(o, 'from'), ptOf(o, 'to')]).filter(Boolean), dst = p => P.reduce((m, q) => Math.min(m, roadKm(p, q)), 1e9);
    const near = drivers.filter(d => d.lat != null).map(d => [dst(d), d]).sort((a, b) => a[0] - b[0]).slice(0, 14).map(x => x[1]), act = new Set(near.flatMap(d => d.active)); M = await roadMatrix([...P, ...near, ...cur.filter(o => act.has(o.id)).flatMap(o => [ptOf(o, 'from'), ptOf(o, 'to')])].filter(Boolean), f); }
  const rate = st.day === day && st.n > 10 ? (st.g || 0) / st.n : 0;
  const R = planV2({ orders, drivers, pt: ptOf, net, cfg: v, now, M, rate, allow });
  // paie des commandes ajoutées : règle actuelle des applis, sauf accord séparé du propriétaire (v2.payV2)
  if (live && v.payV2 !== true) { const byId = new Map(orders.map(o => [o.id, o])); R.offers = R.offers.map(x => currentPay(x, { byId, ptOf, net, tar: MEM.tar })); }
  // suivi du coût du serveur (Speed Admin) : passages, documents lus, calcul
  inc('ticks'); inc('reads', open.length + cur.length + pos.length + 3); inc('ops', R.stats.ops || 0);

  // ---- compteurs du jour : chaque commande est comptée UNE fois, au moment où son offre part ----
  const keep = new Set(orders.map(o => o.id)), S2 = {}, sg2 = {}, sig = st.sig || {}, writes = []; Object.keys(seen).forEach(k => { if (keep.has(k)) S2[k] = seen[k]; });
  let dn = 0, dg = 0;
  for (const x of R.offers) { if (!x.go) continue; const fresh = x.oids.filter(i => !S2[i]); if (!fresh.length) continue; const g = x.kind !== 'single';
    fresh.forEach(i => { S2[i] = g ? 'g' : 's'; dn++; if (g) dg++; }); inc('n', fresh.length); inc(g ? 'g' : 's', fresh.length); inc('trips', x.kind === 'add' ? 0 : 1); inc('tripsSaved', x.kind === 'add' ? fresh.length : fresh.length - 1);
    if (fresh.length === x.oids.length) { inc('pay', x.pay); inc('sep', x.separate); inc('km', x.saveKm); inc('late', Math.round(x.late * 10) / 10 * fresh.length); } }
  R.decisions.forEach(d => { if (d.action === 'offer' && d.kind === 'single' && S2[d.oid] === 's' && seen[d.oid] == null) inc('r_' + (d.reason || 'alone')); });
  const of = {}; R.offers.forEach(x => x.oids.forEach(i => { of[i] = x; }));
  for (const d of R.decisions) { const x = of[d.oid], s = [d.action, d.pid, d.kind, d.n, d.reason, x ? x.oids.concat(x.with).sort().join('.') : ''].join('|'); sg2[d.oid] = s; if (sig[d.oid] === s) continue;
    writes.push(up('dsim/' + d.oid, { oid: d.oid, no: d.no, at: now, e: 2, mode: live ? 'live' : 'sim', action: d.action, startAt: d.startAt, readyAt: d.readyAt, best: null, old: null, reasons: [],
      v2: { pid: d.pid, kind: d.kind, n: d.n, reason: d.reason || '', ...(x ? { oids: x.oids, with: x.with, seq: x.seq, pay: x.pay, sep: x.separate, save: x.saving, km: x.km, min: x.min, dkm: x.dkm, dmin: x.dmin, saveKm: x.saveKm, late: x.late, sp: x.sp[d.oid] || 100 } : {}) } })); }

  // ---- mode réel ----
  let offers = 0, lost = 0; const sn2 = {}; Object.keys(sent).forEach(k => { const o = orders.find(x => x.id === k); if (!o) return; if (o.status === 0 && o.disp === null) { inc('ref'); return; } if (o.status === 0 && o.disp && (o.disp.until || 0) <= now) { inc('noans'); return; } if (o.status !== 0) { inc('acc'); return; } sn2[k] = 1; });
  if (live) {
    // les plus urgentes d'abord
    const first = x => Math.min(...x.oids.map(i => readyAt(open.find(o => o.id === i), 0)));
    for (const x of [...R.offers].sort((a, b) => first(a) - first(b))) { if (!x.go || stop) continue; if (!room(6 + told.length * 2)) { more = true; break; }
      const until = at() + v.offerSec * 1000, prim = x.primary || (cur.find(o => x.with.includes(o.id) && !o.stack) || {}).id || x.with[0] || '', L = x.oids.map(i => open.find(o => o.id === i));
      // toutes les commandes du groupe, ou aucune : chaque document doit être exactement dans l'état lu (sinon une acceptation, une annulation ou une attribution manuelle a eu lieu)
      const W = L.flatMap(o => [up('orders/' + o.id, { disp: { pid: x.pid, until, srv: 2, at: now, n: x.oids.length, grp: x.oids[0], prim, seq: x.seq, dkm: x.dkm, dmin: x.dmin, km: x.km, min: x.min, ...(x.sp[o.id] ? { stack: 1, sp: x.sp[o.id] } : {}) }, tried: o.tried }, { updateTime: o._ut }), noted(o.id, x.pid, until)]);
      const k = await offer(W); if (k === 'stop') { stop = true; break; } if (k !== 'ok') { lost++; continue; }
      offers++; x.oids.forEach(i => { sn2[i] = 1; }); inc('offers', x.oids.length); if (x.kind === 'add') inc('addOffers', x.oids.length);
      told.push({ o: L.find(o => !x.sp[o.id]) || L[0], pid: x.pid }); }
    await notify();
    // commande principale annulée après l'acceptation : le chauffeur récupère une part entière (jamais lésé) ; déjà payée par solde : signalée à l'équipe
    // (change la paie : seulement avec l'accord séparé du propriétaire, v2.payV2)
    const groups = new Map(); if (v.payV2 === true) cur.filter(o => o.stack && o.disp && o.disp.srv === 2 && o.disp.prim).forEach(o => { const k = o.pid + '|' + o.disp.prim; groups.set(k, [...(groups.get(k) || []), o]); });
    for (const [k, g] of groups) { const pr = k.split('|')[1]; if (cur.some(o => o.id === pr)) continue; let s = MEM.prim.get(pr); if (s == null) { const d = await db.get('orders/' + pr); s = d ? d.data.status : 3; MEM.prim.set(pr, s); } if (s !== -1) continue;
      for (const q of repairPay(g, net)) { const o = g.find(y => y.id === q.oid); if (o.paid === 'wallet') { inc('repairTodo'); continue; } if (!await commit([up('orders/' + o.id, { stackPct: q.stackPct }, { updateTime: o._ut })])) inc('repairs'); } }
  }
  // prochain passage utile : la prochaine offre prévue, la fin d'une offre en attente, et au plus tard dans 6 minutes
  const nextAt = Math.min(now + 6 * 60e3, ...R.offers.filter(x => !x.go).map(x => x.startAt), ...open.filter(o => o.disp && (o.disp.until || 0) > now).map(o => o.disp.until));
  const same = st.day === day, next = { day, n: (same ? st.n || 0 : 0) + dn, g: (same ? st.g || 0 : 0) + dg, seen: S2, sig: sg2, sent: sn2, osig, nextAt, ...(live ? { lease: 0, fin: Date.now() } : {}) };
  const flat = o => Object.entries(o || {}).sort((a, b) => a[0] < b[0] ? -1 : 1).join('\n');
  if (live || writes.length || dn || flat(st.sig) !== flat(sg2) || st.osig !== osig || Math.abs((st.nextAt || 0) - nextAt) > 30e3) writes.push(up('dstat/_v2', next));
  if (Object.keys(D).length) writes.push({ update: { name: `${root}/dstat/${day}`, fields: { day: enc(day) } }, updateMask: { fieldPaths: ['day'] }, updateTransforms: Object.entries(D).map(([k, x]) => ({ fieldPath: 'v2.' + k, increment: Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x } })) });
  // statistiques et fin du bail : seulement si ce passage tient toujours le bail
  if (live) { const i = writes.findIndex(w => w.update.name.endsWith('/dstat/_v2')), [w] = i < 0 ? [null] : writes.splice(i, 1); if (!stop && w) await held1(writes, next, { updateTime: vt }); }
  else if (writes.length) { const e = await commit(writes); if (e) throw new Error('écriture impossible ' + e); }
  return { engine: 'v2', live, more, open: live ? open.length + taxis.length : R.stats.open, offers, taxi: taxiOffers, lost, writes: writes.length, plans: R.offers.length, grouped: R.offers.filter(x => x.kind !== 'single').length, roads: !!M, evals: R.stats.evals };
}
