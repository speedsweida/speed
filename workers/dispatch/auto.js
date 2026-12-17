// Speed — attribution automatique côté SERVEUR (taxi et repas), sans Speed Admin ni téléphone ouvert.
//
// Pourquoi : avant, c'était l'appli du CLIENT (ou du restaurant) qui cherchait le chauffeur. Écran verrouillé ou appli en
// arrière-plan = plus personne ne cherchait, et l'équipe devait attribuer à la main.
//
// Quand : 1) tout de suite, à chaque événement signalé par une appli (commande créée, restaurant qui accepte, plat prêt, refus,
//            offre expirée) → autoOne ;  2) toutes les 2 minutes, pour toutes les commandes encore libres → autoTick, qui reste éveillé et
//            repasse exactement quand c'est utile (offre qui expire, repas à proposer) tant qu'une commande attend.
// Qui : chauffeur en ligne, validé, service Taxi / Repas autorisé (3 niveaux, js/svcperm.js), libre, dans son rayon, le plus proche.
// Taxi : immédiatement. Repas : « lead » minutes (10) avant l'heure annoncée par le restaurant.
// Jamais deux attributions : la commande ET le verrou du chauffeur (dlock) sont écrits ensemble, à condition que rien n'ait changé.
// Aucun montant n'est lu pour décider ni modifié ; pas de regroupement ici (celui des applis est inchangé).
// Coût : 1 lecture par passage quand il n'y a rien (720 par jour) ; aucune file d'attente enregistrée : une commande qui attend n'écrit RIEN.
// ALLUMÉE sauf si le propriétaire l'éteint (config/dispatch.auto = false) : même réglage, même sens que la version déjà en ligne (#68),
// donc rien à migrer et aucune coupure à la publication. Le regroupement V2, lui, reste verrouillé (guard.js).
import { hav } from './engine.js';
import { svcState } from '../../js/svcperm.js';
import { PLD } from '../../js/places.js';
import { gtoken, PROJECT } from '../security/core.js';
import { isAuto, isLive } from './guard.js';

const PLACES = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const obj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));

export const AUTO = { lead: 10, offerSec: 45, stale: 10 * 60e3, refuse: 10 * 60e3, maxTry: 6, perPass: 8, perRun: 16 };
export const SVC = ['taxi', 'food'];
const place = (o, w) => { const g = o[w + 'Pos']; return g && g.lat != null ? { lat: +g.lat, lon: +g.lon } : PLACES[o[w]] || null; };
const inZone = p => p && p.lat > 32.2 && p.lat < 33.25 && p.lon > 36.1 && p.lon < 37.25;

// heure à partir de laquelle on cherche un chauffeur ; null : rien à chercher pour l'instant (un événement préviendra)
export function dueAt(o, now, lead = AUTO.lead) {
  if (o.sched && o.sched - now > 15 * 60e3) return o.sched - 15 * 60e3;
  if (o.service !== 'food' || !o.rid || !o.rstatus || o.rstatus === 'ready') return now;
  if (o.rstatus !== 'accepted') return null;
  return o.prepAt && o.prep ? Math.max(now, o.prepAt + (o.prep - lead) * 60e3) : now;
}
// nouvel essai quand personne n'est libre : serré au début, puis espacé (aucune boucle coûteuse sur une vieille commande) ; 0 : on arrête
export const retryIn = age => age < 10 * 60e3 ? 20e3 : age < 60 * 60e3 ? 2 * 60e3 : age < 3 * 3600e3 ? 6 * 60e3 : 0;
export const ageOf = (o, now) => now - Math.max(+o.createdAt || now, +o.sched ? o.sched - 15 * 60e3 : 0, o.prepAt && o.prep ? o.prepAt + (o.prep - 10) * 60e3 : 0);

function rest(env, f) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  return {
    async get(p) { const r = await f(`${base}/${p}`, { headers: await H() }); if (r.status === 404) return null; if (!r.ok) throw new Error('lecture ' + p.split('/')[0] + ' ' + r.status); const j = await r.json(); return { ...obj(j.fields), id: p.split('/').pop(), _ut: j.updateTime }; },
    // plusieurs documents en une seule requête ; null : document absent
    async many(paths) { const r = await f(base + ':batchGet', { method: 'POST', headers: await H(), body: JSON.stringify({ documents: paths.map(p => `${root}/${p}`) }) }); if (!r.ok) throw new Error('lecture groupée ' + r.status);
      const M = {}; (await r.json()).forEach(x => { if (x.found) { const p = x.found.name.slice(root.length + 1); M[p] = { ...obj(x.found.fields), id: p.split('/').pop(), _ut: x.found.updateTime }; } }); return p => M[p] || null; },
    async query(coll, filters, limit, sel) {
      const L = filters.map(([p, op, x]) => ({ fieldFilter: { field: { fieldPath: p }, op, value: enc(x) } }));
      const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: L.length === 1 ? L[0] : { compositeFilter: { op: 'AND', filters: L } }, limit, ...(sel ? { select: { fields: sel.map(fieldPath => ({ fieldPath })) } } : {}) } }) });
      if (!r.ok) throw new Error('lecture ' + coll + ' ' + r.status);
      return (await r.json()).filter(x => x.document).map(x => ({ ...obj(x.document.fields), id: x.document.name.split('/').pop(), _ut: x.document.updateTime }));
    },
    up: (path, o, pre) => ({ update: { name: `${root}/${path}`, fields: Object.fromEntries(Object.entries(o).map(([k, x]) => [k, enc(x)])) }, updateMask: { fieldPaths: Object.keys(o) }, ...(pre ? { currentDocument: pre } : {}) }),
    inc: (path, k) => ({ update: { name: `${root}/${path}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: [{ fieldPath: k, increment: { integerValue: '1' } }] }),
    // tout ou rien
    async commit(writes) { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok; }
  };
}
const CFG = { at: 0, v: null }; export const resetCfg = () => { CFG.at = 0; POS.at = 0; };
async function conf(db, now) { if (!CFG.v || now - CFG.at > 60e3 || now < CFG.at) { CFG.v = (await db.get('config/dispatch')) || {}; CFG.at = now; } return CFG.v; }

// positions gardées 15 s en mémoire du service : plusieurs commandes au même moment ne relisent pas tous les chauffeurs (le chauffeur choisi,
// lui, est toujours revérifié en direct dans la base avant l'offre)
const POS = { at: 0, v: null };
async function positions(db, now, fresh) { if (fresh || !POS.v || now - POS.at > 15e3 || now < POS.at) { POS.v = await db.query('pos', [['at', 'GREATER_THAN_OR_EQUAL', now - AUTO.stale]], 300, ['at', 'on', 'lat', 'lon', 'vis', 'svc']); POS.at = now; return [POS.v, true]; } return [POS.v, false]; }
// chauffeurs possibles, du plus proche au plus loin : position GPS récente ; à défaut, position approchée publiée par l'appli
// S : mémoire d'un même passage (plusieurs commandes à traiter) → positions lues UNE fois
async function around(db, A, o, skip, now, S) {
  if (!S.all || S.re) { const [v, live] = await positions(db, now, S.re); S.all = v; S.live = live; S.re = false; S.seen = new Set(v.filter(inZone).map(x => x.id)); }
  const L = []; for (const p of S.all) if (p.on === true && p.lat != null && p.id !== o.cid && inZone(p) && !(p.vis || []).length && (!Array.isArray(p.svc) || p.svc.includes(o.service))) L.push({ id: p.id, km: hav(p, A) });
  if (!L.some(x => !skip.has(x.id) && x.km <= 25)) { // position connue : déjà jugée ci-dessus ; GPS hors de la zone Speed : village choisi, comme dans l'appli
    if (!S.pros) S.pros = (await db.query('pros', [['online', 'EQUAL', true]], 60)).filter(p => !S.seen.has(p.id) && now - (p.seen || 0) <= 6 * 60e3).map(p => ({ p, at: p.cl && p.cl.lat != null ? p.cl : PLACES[p.at] })).filter(x => inZone(x.at));
    S.pros.forEach(x => x.p.id !== o.cid && L.push({ id: x.p.id, km: hav(x.at, A) }));
  }
  return L.sort((a, b) => a.km - b.km);
}
// ce chauffeur peut-il prendre cette commande ? (G : documents relus à l'instant dans la base)
function fits(c, o, now, G, K, active, over) {
  const p = G('pros/' + c.id), lock = G('dlock/' + c.id); if (lock && lock.until > now && lock.oid !== o.id && !(over && over(lock))) return null;
  if (!p || p.status !== 'approved' || p.online !== true || p.busy || c.km > (+p.rad || 5) || active.has(c.id)) return null;
  const fl = p.fleet || ''; if (!svcState(p, fl && K ? K('fleetperm/' + fl) : null, fl && K ? K('fdsvc/' + c.id) : null)[o.service].on) return null;
  // « vers la maison » : seulement les courses qui le rapprochent de chez lui (même règle que l'appli)
  const home = p.homeOn ? ((K && K('prosx/' + c.id)) || {}).home || p.home : ''; // domicile : document privé, lu seulement s'il rentre chez lui
  if (p.homeOn && PLACES[home]) { const H = PLACES[home], A = place(o, 'from'), B = place(o, 'to') || A; if (hav(B, H) >= hav(A, H) + 0.5) return null; }
  return { id: c.id, lock, push: G('push/' + c.id), late: p.refAt && now - p.refAt < AUTO.refuse };
}
/**
 * Propose plusieurs commandes d'un coup. Tout est lu et écrit en lots : le nombre de requêtes ne dépend presque pas du nombre de commandes
 * (offre gratuite : 50 par exécution), et un chauffeur n'est jamais retenu pour deux commandes.
 * L : commandes libres et arrivées à échéance ; busy : chauffeurs ayant déjà une offre en cours. Résultat : Map identifiant → { act, pid, until }.
 */
async function propose(db, deps, cfg, L, now, S, busy = new Set()) {
  const R = new Map(), until = now + Math.max(15, Math.min(120, +cfg.offerSec || AUTO.offerSec)) * 1000;
  const W = L.map(o => ({ o, A: place(o, 'from'), tried: new Set([...(o.tried || []), ...(o.disp && o.disp.pid ? [o.disp.pid] : [])]), i: 0, n: 0, best: null, alt: null })).filter(w => w.A || (R.set(w.o.id, { act: 'place' }), false));
  const ids = new Set(L.map(o => o.id)), held = S.held = S.held || new Set([...busy, ...(await db.query('dlock', [['until', 'GREATER_THAN', now]], 300)).filter(x => !ids.has(x.oid) && !(deps.over && deps.over(x))).map(x => x.id)]);
  const search = async T => {
    for (const w of T) { w.C = (await around(db, w.A, w.o, w.tried, now, S)).filter(c => !w.tried.has(c.id) && c.km <= 60); w.i = w.n = 0; }
    for (let round = 0; round < 6; round++) {
      const taken = new Set(), ask = []; // à chaque tour, un chauffeur différent par commande : le plus proche encore disponible
      for (const w of T) { if (w.best || w.n >= AUTO.maxTry) continue; while (w.i < w.C.length && (held.has(w.C[w.i].id) || taken.has(w.C[w.i].id))) { if (taken.has(w.C[w.i].id)) w.skip = true; w.i++; } if (w.i >= w.C.length) continue; w.c = w.C[w.i++]; w.n++; taken.add(w.c.id); ask.push(w); }
      if (!ask.length) break;
      const P = ask.map(w => w.c.id), G = await db.many(P.flatMap(id => ['pros/' + id, 'dlock/' + id, 'push/' + id]));
      const F = P.map(id => G('pros/' + id)).filter(p => p && p.fleet), Z = P.filter(id => (G('pros/' + id) || {}).homeOn), K = F.length || Z.length ? await db.many([...new Set(F.map(p => 'fleetperm/' + p.fleet)), ...F.map(p => 'fdsvc/' + p.id), ...Z.map(id => 'prosx/' + id)]) : null;
      // dernière vérification, sur les commandes elles-mêmes : jamais une course de taxi et une livraison en même temps
      const active = new Set((await db.query('orders', P.length === 1 ? [['pid', 'EQUAL', P[0]], ['status', 'IN', [1, 2]]] : [['pid', 'IN', P], ['status', 'IN', [1, 2]]], P.length * 5, ['pid'])).map(x => x.pid));
      for (const w of ask) { const e = fits(w.c, w.o, now, G, K, active, deps.over); if (!e) continue; if (e.late) { w.alt = w.alt || e; continue; } w.best = e; held.add(e.id); } // refus récent : servi après les autres
    }
    for (const w of T) if (!w.best && w.alt && !held.has(w.alt.id)) { w.best = w.alt; held.add(w.alt.id); }
  };
  await search(W);
  const left = W.filter(w => !w.best); if (left.length && !S.live) { S.re = true; S.pros = null; await search(left); } // positions gardées en mémoire : relecture avant de conclure « personne »
  // demande réelle par heure (Speed Driver) : chaque commande comptée UNE fois, par le serveur, taxi et repas séparés (heure de Syrie)
  const dm = w => w.o.dm ? {} : { dm: 1 }, cnt = w => w.o.dm ? [] : [db.inc(`demand/${w.o.service === 'taxi' ? 't' : 'f'}${new Date((+w.o.createdAt || now) + 3 * 3600e3).getUTCHours()}`, 'n')];
  const offer = w => [db.up('orders/' + w.o.id, { disp: { pid: w.best.id, until, srv: 1 }, tried: [...w.tried], ...dm(w) }, { updateTime: w.o._ut }),
    db.up('dlock/' + w.best.id, { oid: w.o.id, until }, w.best.lock ? { updateTime: w.best.lock._ut } : { exists: false }),
    db.up(`pushlog/${w.o.id}_offer_${w.best.id}_${until}`, { at: now }, { exists: false }), ...cnt(w)]; // pushlog : notification envoyée une seule fois
  const win = W.filter(w => w.best), sure = new Set();
  // commande acceptée, annulée, ou chauffeur choisi au même instant ailleurs : rien n'est écrit pour elle, les autres passent une par une
  if (win.length) { if (await db.commit(win.flatMap(offer))) win.forEach(w => sure.add(w)); else if (win.length > 1) for (const w of win) if (await db.commit(offer(w))) sure.add(w); }
  await Promise.all(win.map(async w => { if (!sure.has(w)) { held.delete(w.best.id); R.set(w.o.id, { act: 'conflict' }); return; } R.set(w.o.id, { act: 'offer', pid: w.best.id, until }); if (deps.notify) await deps.notify(w.best.id, w.o, until, w.best.push).catch(e => console.log('push', e.message)); }));
  // personne : on n'écrit que si la commande doit changer (tour fini → nouveau tour au passage suivant, la commande ne reste jamais bloquée)
  const idle = W.filter(w => !w.best), X = idle.filter(w => w.tried.size || !w.o.dm); idle.forEach(w => R.set(w.o.id, { act: 'none' }));
  for (const w of X) await db.commit([db.up('orders/' + w.o.id, { ...(w.tried.size && !w.skip ? { disp: null, tried: w.o.disp ? [...w.tried] : [] } : {}), ...dm(w) }, { updateTime: w.o._ut }), ...cnt(w)]).catch(() => {});
  return R;
}
const leadOf = cfg => Math.max(0, +cfg.lead >= 0 && cfg.lead != null ? +cfg.lead : AUTO.lead);

/** Décide et agit pour UNE commande, dès qu'une appli la signale. notify(pid, o, until) : notification push au chauffeur choisi. */
export async function autoOne(env, deps, oid, opt = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now(), db = rest(env, f), cfg = await conf(db, now);
  if (!isAuto(env, cfg)) return { act: 'off' };
  const o = opt.o && opt.o._ut ? { ...opt.o, id: oid } : await db.get('orders/' + oid);
  if (!o || o.status !== 0 || o.pid || !SVC.includes(o.service)) return { act: 'closed' };
  // Smart Dispatch V2 en mode réel gère déjà les repas : jamais deux moteurs sur la même commande
  if (o.service === 'food' && cfg.engine === 'v2' && await isLive(env, cfg)) return { act: 'v2' };
  if (o.disp && o.disp.pid && (o.disp.until || 0) > now) return { act: 'running' };
  const due = dueAt(o, now, leadOf(cfg)); if (due === null) return { act: 'resto' };
  if (due > now) return { act: 'wait', at: due };
  if (!retryIn(ageOf(o, now))) return { act: 'old' };
  const r = (await propose(db, deps, cfg, [o], now, {})).get(oid);
  return r.act === 'conflict' && (opt.again || 0) < 4 ? autoOne(env, deps, oid, { ...opt, o: null, again: (opt.again || 0) + 1 }) : r;
}

/** Attribution éteinte : la demande réelle est quand même comptée une fois par commande (taxi et repas séparés), pour les statistiques. */
export async function countDemand(env, deps, o) {
  if (o.dm || !SVC.includes(o.service)) return false; const db = rest(env, deps.fetch || fetch), k = `demand/${o.service === 'taxi' ? 't' : 'f'}${new Date((+o.createdAt || Date.now()) + 3 * 3600e3).getUTCHours()}`;
  return db.commit([db.up(`pushlog/${o.id}_dm`, { at: Date.now() }, { exists: false }), db.inc(k, 'n')]); // la commande elle-même n'est pas touchée
}

// champs utiles à la décision et à la notification (le reste de la commande n'est ni transféré ni décodé)
const OF = ['service', 'status', 'pid', 'cid', 'rid', 'rstatus', 'from', 'to', 'fromPos', 'toPos', 'createdAt', 'sched', 'prep', 'prepAt', 'disp', 'tried', 'dm', 'no'];
/**
 * Tâche planifiée (toutes les 2 minutes) : toutes les commandes encore libres. Rien à faire = 1 lecture, fin.
 * Sinon elle attend en sommeil (aucun calcul compté) et repasse quand une offre expire ou qu'un repas arrive à échéance, 4 passages au plus.
 * Toute l'exécution est bornée (perRun offres) pour rester sous les 10 ms de calcul gratuits, même avec une longue file.
 * Un événement perdu (réseau coupé, appli fermée) est donc rattrapé en 2 minutes au plus.
 */
export async function autoTick(env, deps = {}) {
  let calls = 0; const f0 = deps.fetch || fetch, f = (...a) => { calls++; return f0(...a); }, clock = () => deps.clock ? deps.clock() : deps.now ? deps.now + (deps.slept || 0) : Date.now(), db = rest(env, f), out = { done: 0, open: 0 };
  deps = { ...deps, fetch: f, slept: 0 }; const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms))), end = clock() + 112e3; let cfg = null, v2 = false;
  for (let pass = 0; pass < (deps.passes || 4); pass++) {
    const now = clock(), all = (await db.query('orders', [['status', 'EQUAL', 0], ['service', 'IN', SVC]], 200, OF)).filter(o => !o.pid); if (!pass) out.open = all.length; if (!all.length) break;
    if (!cfg) { cfg = await conf(db, now); if (!isAuto(env, cfg)) return { off: true }; v2 = cfg.engine === 'v2' && await isLive(env, cfg); }
    const L = all.filter(o => !(v2 && o.service === 'food')), busy = new Set(), due = []; let next = Infinity;
    for (const o of L) {
      if (o.disp && o.disp.pid && (o.disp.until || 0) > now) { busy.add(o.disp.pid); next = Math.min(next, o.disp.until + 1500); continue; }
      const at = dueAt(o, now, leadOf(cfg)); if (at === null) continue; if (at > now) { next = Math.min(next, at); continue; }
      const every = retryIn(ageOf(o, now)); if (!every) continue; if (every > 2 * 60e3 && Math.floor(now / 120e3) % 3) continue; if (every > 20e3 && pass && !o.disp) continue;
      due.push({ o, at: o.disp && o.disp.until ? o.disp.until : o.prepAt && o.prep && o.rstatus !== 'ready' ? o.prepAt + (o.prep - leadOf(cfg)) * 60e3 : +o.createdAt || 0 });
    }
    // heure de pointe : seulement si au moins 3 commandes attendent réellement un chauffeur depuis plus de 90 s (signalée toutes les 10 minutes au plus)
    if (!pass && (deps.rush || Math.floor(now / 60e3) % 10 < 2)) { const w = due.filter(x => !x.o.disp && now - (+x.o.createdAt || now) > 90e3); if (w.length >= 3) { await db.commit([db.up('rush/now', { at: now, vil: String(w[0].o.from || '').slice(0, 60) })]); out.rush = w.length; } }
    if (due.length) {
      const T = due.sort((a, b) => a.at - b.at).slice(0, Math.min(deps.max || AUTO.perPass, AUTO.perRun - out.done)).map(x => x.o), M = new Map(all.map(o => [o.id, o])),
        // refus : la commande n'est plus proposée à ce chauffeur, son verrou ne compte plus ; il peut recevoir une autre commande tout de suite
        over = l => { const o = M.get(l.oid); return !!o && !(o.disp && o.disp.pid === l.id && (o.disp.until || 0) > now); }, R = await propose(db, { ...deps, over }, cfg, T, now, {}, busy);
      for (const r of R.values()) { if (r.act === 'offer') { out.done++; next = Math.min(next, r.until + 1500); } else next = Math.min(next, now + 30e3); }
      if (due.length > T.length) { out.left = due.length - T.length; next = Math.min(next, now + 10e3); } else delete out.left;
    }
    const at = Math.max(next, clock() + 5e3); if (pass + 1 >= (deps.passes || 4) || at > end || calls > (deps.calls || 26) || out.done >= AUTO.perRun) break; // calcul d'une exécution borné : le reste part à la tâche suivante
    const ms = at - clock(); await sleep(ms); deps.slept += ms;
  }
  out.calls = calls; return out;
}
