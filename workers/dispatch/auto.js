// Envoi automatique des commandes au chauffeur : secours côté serveur du système actuel (V1), taxi ET repas.
// Avant, seuls les téléphones faisaient avancer une commande : si le client fermait l'appli ou verrouillait l'écran, plus rien ne partait et l'équipe
// devait intervenir. Les téléphones gardent leur rôle (réponse immédiate) ; le serveur prend le relais dès qu'une commande n'a aucune offre en cours :
//   - à chaque événement signalé par une appli (commande créée, acceptée par le restaurant, plat prêt, offre refusée ou expirée) ;
//   - à chaque tâche planifiée (chaque minute), qui dort jusqu'au prochain moment utile tant qu'une commande attend.
// Mêmes critères que les téléphones : UN chauffeur libre à la fois, le plus proche, service autorisé. Aucun regroupement, aucun prix, aucun solde.
// Il n'écrit que « disp » et « tried » d'une commande encore libre (et le verrou « dlock » du chauffeur), avec condition de version : jamais par-dessus une
// acceptation ou une autre offre, jamais deux commandes au même chauffeur. Taxi et Moto Taxi : tout de suite (Moto Taxi : motos seulement). Repas : environ 10 min avant que ce soit prêt.
// Interrupteur : Speed Admin › Smart Dispatch (config/dispatch.auto = false).
import { PLD } from '../../js/places.js';
import { pubOk, svcState, canWork } from '../../js/svcperm.js';
import { motoVeh } from '../../js/moto.js';
import { gtoken, PROJECT } from '../security/core.js';
import { enc, dec, rest, sendTo, wordOf } from '../push/push.js';
import { hav } from './engine.js';

const P = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
const inZone = q => q && q.lat > 32.2 && q.lat < 33.25 && q.lon > 36.1 && q.lon < 37.25;
const at = (o, w) => { const g = o[w + 'Pos']; return g && g.lat != null ? { lat: +g.lat, lon: +g.lon } : P[o[w]] || null; };
const VEH_OK = { 1: [0, 3, 4], 2: [3, 4], 3: [4] }, NOW = ['taxi', 'food', 'moto'], OFFER_S = 60, FRESH = 15 * 60e3, REF = 10 * 60e3, OLD = 3 * 3600e3;
export const posOf = p => p.cl && inZone(p.cl) ? { lat: +p.cl.lat, lon: +p.cl.lon } : inZone(p) ? { lat: +p.lat, lon: +p.lon } : P[p.at] || null;

// Chauffeurs en ligne lus pour trouver le plus proche. Avant : 300 au plus, choisis par Firebase dans l'ordre des identifiants : au-delà, le plus proche pouvait être ignoré.
// Seuls les champs utiles au choix sont demandés (même prix Firebase, réponse beaucoup plus légère). Le chauffeur choisi est toujours relu en entier avant l'offre.
export const DRV_MAX = 3000, DRV_F = ['online', 'status', 'busy', 'skills', 'wsvc', 'seen', 'gpsAt', 'updatedAt', 'veh', 'homeOn', 'home', 'at', 'lat', 'lon', 'cl', 'rad', 'refAt'];
export const LEAD = 10; // repas : minutes avant l'heure annoncée par le restaurant (réglable : Speed Admin › Smart Dispatch, config/dispatch.lead)
/** Heure à partir de laquelle on cherche un chauffeur. Taxi : tout de suite. Repas : « lead » min avant que ce soit prêt ; préparation courte ou plat prêt : tout de suite. */
export function dueAt(o, lead = LEAD) {
  if (o.service !== 'food' || !o.rid || o.rstatus !== 'accepted' || !(+o.prepAt && +o.prep)) return Math.max(+o.createdAt || 0, +o.prepAt || 0, o.sched ? o.sched - 15 * 60e3 : 0);
  return Math.max(+o.prepAt, +o.prepAt + (+o.prep - lead) * 60e3);
}
/** Commande libre à proposer maintenant ? (repas : acceptée par le restaurant et bientôt prête ; programmée : 15 min avant ; plus de 3 h : oubliée) */
export function waiting(o, now, lead = LEAD) {
  return o.status === 0 && !o.pid && NOW.includes(o.service) && !(o.disp && (o.disp.until || 0) > now) && !(o.sched && o.sched - now > 15 * 60e3)
    && (o.service !== 'food' || !o.rstatus || ['accepted', 'ready'].includes(o.rstatus)) && now >= dueAt(o, lead) && now - Math.max(+o.createdAt || 0, +o.sched || 0, (+o.prepAt || 0) + (o.service === 'food' && o.rstatus !== 'ready' ? (+o.prep || 0) * 60e3 : 0), dueAt(o, lead)) < OLD && !!at(o, 'from');
}
/** Chauffeurs possibles, du plus proche au plus lointain (mêmes critères que les applis). busy : identifiants ayant déjà une offre ou une course. */
export function rankDrivers(o, pros, now, busy = new Set()) {
  const A = at(o, 'from'), B = at(o, 'to') || A;
  return pros.filter(p => p.online && p.status === 'approved' && !p.busy && !busy.has(p.id) && p.id !== o.cid && canWork(svcState({ skills: p.skills || [] }, null, null), o.service) && pubOk(p.wsvc, o.service) && motoVeh(p, o.service)
      && now - Math.max(+p.seen || 0, +p.gpsAt || 0, +p.updatedAt || 0) < FRESH && (!o.nveh || (VEH_OK[o.nveh] || []).includes(+p.veh || 0))
      && !(p.homeOn && p.home && P[p.home] && hav(B, P[p.home]) >= hav(A, P[p.home]) + 0.5))
    .map(p => { const q = posOf(p); return q && { p, km: hav(q, A) }; }).filter(x => x && x.km <= (+x.p.rad || 5))
    .sort((a, b) => (a.km + (a.p.refAt && now - a.p.refAt < REF ? 1e4 : 0)) - (b.km + (b.p.refAt && now - b.p.refAt < REF ? 1e4 : 0)));
}

/** Personne n'est libre depuis longtemps : contrôles espacés (chaque passage 10 min, puis toutes les 2 min, puis toutes les 6 min). Un événement passe toujours. */
const turn = (o, now, lead) => { const a = now - dueAt(o, lead), m = Math.floor(now / 60e3); return a < 10 * 60e3 || (o.disp && o.disp.pid) || (a < 3600e3 ? m % 2 === 0 : m % 6 === 0); };
// liste des chauffeurs gardée 1 min en mémoire du service (plusieurs commandes au même moment ne relisent pas tout ; le chauffeur choisi est TOUJOURS revérifié en direct)
// hold : chauffeurs en cours de vérification pour une autre commande arrivée au même instant (quelques secondes) : chaque commande essaie un chauffeur différent
const MEM = { base: '', pros: null, prAt: 0, cf: null, cfAt: 0, hold: new Map(), load: 0, n: 0 }; export const resetMem = () => { MEM.pros = MEM.cf = null; MEM.load = 0; MEM.hold.clear(); };

export async function autoDispatch(env, deps = {}, opt = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now(), db = rest(env, f);
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' }), obj = d => ({ ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)])), id: d.name.split('/').pop(), _ut: d.updateTime });
  const query = async (coll, F, limit, sel) => { const L = F.map(([p, op, x]) => ({ fieldFilter: { field: { fieldPath: p }, op, value: enc(x) } }));
    const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: L.length === 1 ? L[0] : { compositeFilter: { op: 'AND', filters: L } }, limit, ...(sel ? { select: { fields: sel.map(fieldPath => ({ fieldPath })) } } : {}) } }) });
    if (!r.ok) throw new Error('lecture impossible ' + coll); return (await r.json()).filter(x => x.document).map(x => obj(x.document)); };
  const many = async paths => { const M = {}; if (paths.length) { const r = await f(base + ':batchGet', { method: 'POST', headers: await H(), body: JSON.stringify({ documents: [...new Set(paths)].map(p => `${root}/${p}`) }) }); if (!r.ok) throw new Error('lecture groupée impossible'); (await r.json()).forEach(x => { if (x.found) M[x.found.name.slice(root.length + 1)] = obj(x.found); }); } return M; };
  // « vers la maison » : le village du domicile peut être dans la fiche privée du chauffeur (prosx) ; lu seulement pour ceux qui rentrent chez eux
  const homes = async L => { const Z = L.filter(p => p && p.homeOn); if (Z.length) { const X = await many(Z.map(p => 'prosx/' + p.id)); Z.forEach(p => { const x = X['prosx/' + p.id]; if (x && x.home) p.home = x.home; }); } return L; };
  // plusieurs commandes au même instant : une seule lit la liste, les autres attendent son résultat (0,6 s au plus, puis lecture normale). Aucune requête
  // n'est partagée entre deux exécutions (interdit par Cloudflare) : seul le résultat, déjà en mémoire, l'est.
  const online = async () => { const t = () => Date.now(); if (MEM.load && t() - MEM.load < 1500) { const v = MEM.n; for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 50)); if (MEM.n !== v) return MEM.pros; } }
    MEM.load = t(); try { const L = await homes(await query('pros', [['online', 'EQUAL', true]], DRV_MAX, DRV_F)); MEM.pros = L; MEM.n++; return L; } finally { MEM.load = 0; } };
  const commit = async writes => (await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) })).ok;
  const up = (path, o, pre) => ({ update: { name: `${root}/${path}`, fields: Object.fromEntries(Object.entries(o).map(([k, x]) => [k, enc(x)])) }, updateMask: { fieldPaths: Object.keys(o) }, currentDocument: pre });
  if (MEM.base !== base) { resetMem(); MEM.base = base; }

  const open = opt.id ? Object.values(await many(['orders/' + opt.id])) : await query('orders', [['status', 'EQUAL', 0]], 300), free = open.filter(o => waiting(o, now, 1e4)); // événement : 1 seule commande lue
  if (!free.length) return { open: open.length, offers: 0, next: Math.min(...open.map(o => o.disp && (o.disp.until || 0) > now ? o.disp.until + 1500 : Infinity)) };
  // prochain moment utile (repas à échéance, offre qui expire) : la tâche planifiée dort jusque-là au lieu de relire la base pour rien
  const leadOf = c => c && c.lead != null && +c.lead >= 0 ? +c.lead : LEAD, next = L => Math.min(...open.map(o => o.disp && (o.disp.until || 0) > now ? o.disp.until + 1500 : dueAt(o, L) > now ? dueAt(o, L) + 500 : Infinity));
  if (!opt.id && MEM.cf && now - MEM.cfAt < 5 * 60e3 && now >= MEM.cfAt && !free.some(o => waiting(o, now, leadOf(MEM.cf)))) return { open: open.length, offers: 0, next: next(leadOf(MEM.cf)) };
  const cf = await db.get('config/dispatch').catch(() => null) || {}, lead = leadOf(cf); MEM.cf = cf; MEM.cfAt = now; // interrupteur relu en direct avant toute offre
  if (cf.auto === false || (cf.mode === 'live' && env.DISPATCH_LIVE === '1' && cf.engine !== 'v2')) return { skipped: 'off', open: open.length };
  const v2 = cf.mode === 'live' && env.DISPATCH_LIVE === '1'; // moteur V2 autorisé plus tard : il s'occupe des repas, jamais deux moteurs sur la même commande
  const due = free.filter(o => waiting(o, now, lead) && !(v2 && o.service === 'food') && (opt.fast || turn(o, now, lead))).sort((a, b) => dueAt(a, lead) - dueAt(b, lead)), todo = due.slice(0, opt.max || 5); // le reste part au contrôle suivant
  if (!todo.length) return { open: open.length, offers: 0, wait: free.length, next: next(lead) };

  let cached = !!MEM.pros && now - MEM.prAt < 60e3 && now >= MEM.prAt; if (!cached) { MEM.pros = await online(); MEM.prAt = now; }
  const out = { open: open.length, todo: todo.length, left: due.length - todo.length, drivers: MEM.pros.length, offers: 0, lost: 0, none: 0 };
  const held = new Set(open.filter(o => o.disp && (o.disp.until || 0) > now).map(o => o.disp.pid)), until = now + OFFER_S * 1000;
  const W = todo.map(o => ({ o, tried: [...new Set([...(o.tried || []), ...(o.disp && o.disp.pid ? [o.disp.pid] : [])])], out: new Set(), best: null }));
  // verrou d'un chauffeur : valable tant que SA commande lui est encore proposée ; après un refus ou une annulation il est libre tout de suite (verrou posé il y a moins de 10 s : toujours respecté)
  const locked = async (L, pid, oid) => { if (!L || (L.until || 0) <= now || L.oid === oid) return false; if (L.until - OFFER_S * 1000 > now - 10e3) return true; const o = open.find(x => x.id === L.oid) || (opt.id ? (await many(['orders/' + L.oid]))['orders/' + L.oid] : null); return !!(o && o.status === 0 && o.disp && o.disp.pid === pid && (o.disp.until || 0) > now); };
  // à chaque tour, un chauffeur différent par commande (le plus proche d'abord), vérifié en direct dans la base : libre, en ligne, service autorisé, sans autre offre
  const mine = new Set(); if (MEM.hold.size > 500) for (const [k, h] of MEM.hold) if (h.u <= now) MEM.hold.delete(k);
  const heldBy = (id, oid) => { const h = MEM.hold.get(id); return !!h && h.oid !== oid && h.u > now; };
  for (let round = 0; round < 5; round++) {
    const ask = [], taken = new Set();
    for (const w of W) { if (w.best || w.end) continue; const all = rankDrivers(w.o, MEM.pros, now, held).filter(x => !w.out.has(x.p.id));
      if (all.length && all.every(x => w.tried.includes(x.p.id))) w.tried = []; // tous ont laissé passer : on recommence le tour, la commande n'est jamais bloquée
      const c = all.find(x => !w.tried.includes(x.p.id) && !taken.has(x.p.id) && !heldBy(x.p.id, w.o.id)); if (!c) { if (!all.some(x => taken.has(x.p.id))) w.end = true; continue; } w.c = c.p.id; taken.add(w.c); MEM.hold.set(w.c, { u: now + 4e3, oid: w.o.id }); mine.add(w.c); ask.push(w); }
    if (!ask.length) { if (cached && W.some(w => !w.best)) { MEM.pros = await online(); MEM.prAt = now; cached = false; W.forEach(w => { w.end = false; }); continue; } break; }
    const ids = ask.map(w => w.c), G = await many(ids.flatMap(i => ['pros/' + i, 'dlock/' + i, 'push/' + i])), fl = ids.filter(i => (G['pros/' + i] || {}).fleet), K = await many(fl.flatMap(i => ['fleetperm/' + G['pros/' + i].fleet, 'fdsvc/' + i]));
    const run = new Set((await query('orders', ids.length === 1 ? [['pid', 'EQUAL', ids[0]], ['status', 'IN', [1, 2]]] : [['pid', 'IN', ids], ['status', 'IN', [1, 2]]], ids.length * 6, ['pid'])).map(o => o.pid));
    await homes(ids.map(i => G['pros/' + i]));
    for (const w of ask) { const p = G['pros/' + w.c], L = G['dlock/' + w.c]; w.out.add(w.c);
      if (!p || run.has(w.c) || await locked(L, w.c, w.o.id) || !rankDrivers(w.o, [p], now, held).length || !canWork(svcState(p, p.fleet ? K['fleetperm/' + p.fleet] : null, p.fleet ? K['fdsvc/' + w.c] : null), w.o.service)) continue;
      w.best = w.c; w.lock = L; w.push = G['push/' + w.c]; held.add(w.c); }
  }
  // commande et verrou du chauffeur écrits ENSEMBLE, à condition que rien n'ait changé : jamais deux offres au même chauffeur ni par-dessus une acceptation
  const wr = w => [up('orders/' + w.o.id, { disp: { pid: w.best, until, srv: 3, at: now }, tried: w.tried }, { updateTime: w.o._ut }), up('dlock/' + w.best, { oid: w.o.id, until }, w.lock ? { updateTime: w.lock._ut } : { exists: false })];
  const win = W.filter(w => w.best); out.none = W.length - win.length; let sure = [];
  if (win.length) { if (await commit(win.flatMap(wr))) sure = win; else if (win.length > 1) for (const w of win) { if (await commit(wr(w))) sure.push(w); } }
  mine.forEach(i => MEM.hold.delete(i)); sure.forEach(w => MEM.hold.set(w.best, { u: now + 10e3, oid: w.o.id })); // offre écrite : réservé 10 s comme son verrou ; sinon il redevient libre tout de suite
  out.lost = win.length - sure.length; out.offers = sure.length;
  // notification envoyée ici, une seule fois (srv: 3 → push.js ne la renvoie pas) : le chauffeur est prévenu même si Speed Driver est en arrière-plan
  await Promise.all(sure.map(w => sendTo(env, deps, { get: async () => w.push, dropTokens: (...a) => db.dropTokens(...a) }, w.best, wordOf('offer', w.o), w.o.no || '', { id: w.o.id, url: '/?app=driver' }).catch(() => {})));
  out.next = Math.min(next(lead), out.offers ? until + 1500 : Infinity, out.none || out.lost || out.left > 0 ? now + (out.left > 0 ? 8e3 : 30e3) : Infinity);
  return out;
}
/** Tâche planifiée (chaque minute, séparée des autres tâches) : 1 lecture quand il n'y a rien. Sinon elle dort (aucun calcul) jusqu'au prochain moment utile de la minute : 3 contrôles au plus. */
export async function autoCron(env, deps = {}, passes = 3, span = 55e3) {
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms))), clock = deps.clock || (() => deps.now || Date.now()), t0 = clock(); let last = null, n = 0, slept = 0;
  for (let i = 0; i < passes; i++) { last = await autoDispatch(env, { ...deps, now: deps.now ? deps.now + slept : clock() }, { max: 8 - n }); n += last.offers || 0; if (last.skipped || !last.open || n >= 8 || !isFinite(last.next)) break;
    const at = Math.max(last.next, (deps.now ? t0 + slept : clock()) + 5e3) - t0; if (at > span || i === passes - 1) break; const ms = at - (deps.now ? slept : clock() - t0); await sleep(ms); slept += ms; }
  return { ...last, offers: n };
}
