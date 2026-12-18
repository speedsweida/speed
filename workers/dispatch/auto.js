// Speed — attribution automatique côté SERVEUR (taxi et repas), sans Speed Admin ni téléphone ouvert.
//
// Pourquoi : avant, c'était l'appli du CLIENT (ou du restaurant) qui cherchait le chauffeur. Écran verrouillé ou appli en
// arrière-plan = plus personne ne cherchait, et l'équipe devait attribuer à la main.
//
// Quand : 1) tout de suite, à chaque événement signalé par une appli (commande créée, restaurant qui accepte, plat prêt, refus,
//            offre expirée) → autoOne ;  2) chaque minute, en secours, pour les commandes arrivées à échéance → autoTick.
// Qui : chauffeur en ligne, validé, service Taxi / Repas autorisé (3 niveaux, js/svcperm.js), libre, dans son rayon, le plus proche.
// Taxi : immédiatement. Repas : « lead » minutes (10) avant l'heure annoncée par le restaurant.
// Jamais deux attributions : la commande ET le verrou du chauffeur (dlock) sont écrits ensemble, à condition que rien n'ait changé.
// Aucun montant n'est lu pour décider ni modifié ; pas de regroupement ici (celui des applis est inchangé).
// Coût : la file « dq » ne contient que les commandes à traiter → 1 lecture par passage quand il n'y a rien à faire. Plusieurs commandes
// à la fois : chauffeurs lus une seule fois, toutes les offres écrites ensemble (assign).
// ALLUMÉ, comme depuis #68, sans rien à cocher après une mise à jour. Le propriétaire peut l'arrêter dans Speed Admin › Smart Dispatch
// (config/dispatch.auto = false) ; ce choix est gardé d'une version à l'autre. Arrêté : les téléphones envoient les commandes, comme avant.
import { hav } from './engine.js';
import { svcState, canWork, pubOk } from '../../js/svcperm.js';
import { motoVeh } from '../../js/moto.js';
import { PLD } from '../../js/places.js';
import { gtoken, PROJECT } from '../security/core.js';
import { isAuto, isLive } from './guard.js';

const PLACES = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const obj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));

// offre de 60 s et signe de vie de 15 min : valeurs déjà en service depuis #68 (« offerSec » de Speed Admin ne concerne que la simulation V2)
export const AUTO = { lead: 10, offerSec: 60, stale: 15 * 60e3, refuse: 10 * 60e3 };
export const SVC = ['taxi', 'food', 'moto']; // moto : Speed Moto Taxi, cherché tout de suite comme un taxi, proposé seulement aux motos
const dkey = o => o.service === 'taxi' ? 't' : o.service === 'food' ? 'f' : ''; // statistiques horaires : taxi et repas seulement (Moto Taxi ne les fausse pas, aucune écriture en plus)
const place = (o, w) => { const g = o[w + 'Pos']; return g && g.lat != null ? { lat: +g.lat, lon: +g.lon } : PLACES[o[w]] || null; };
const inZone = p => p && p.lat > 32.2 && p.lat < 33.25 && p.lon > 36.1 && p.lon < 37.25;

// heure à partir de laquelle on cherche un chauffeur ; null : rien à chercher pour l'instant (un événement préviendra)
export function dueAt(o, now, lead = AUTO.lead) {
  if (o.sched && o.sched - now > 15 * 60e3) return o.sched - 15 * 60e3;
  if (o.service !== 'food' || !o.rid || !o.rstatus || o.rstatus === 'ready') return now;
  if (o.rstatus !== 'accepted') return null;
  return o.prepAt && o.prep ? Math.max(now, o.prepAt + (o.prep - lead) * 60e3) : now;
}
// nouvel essai quand personne n'est libre : serré au début, puis espacé (aucune boucle coûteuse sur une vieille commande)
export const retryIn = age => age < 10 * 60e3 ? 20e3 : age < 60 * 60e3 ? 60e3 : age < 3 * 3600e3 ? 5 * 60e3 : 0;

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
    inc: (path, k, n = 1) => ({ update: { name: `${root}/${path}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: [{ fieldPath: k, increment: { integerValue: String(n) } }] }),
    rm: path => ({ delete: `${root}/${path}` }),
    // tout ou rien
    async commit(writes) { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok; },
    // écritures indépendantes (une condition refusée ne bloque pas les autres)
    async each(writes) { const r = await f(base + ':batchWrite', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok; }
  };
}
const CFG = { at: 0, v: null }; export const resetCfg = () => { CFG.at = 0; POS.at = 0; LCK.at = 0; LCK.m.clear(); };
async function conf(db, now) { if (!CFG.v || now - CFG.at > 60e3 || now < CFG.at) { CFG.v = (await db.get('config/dispatch')) || {}; CFG.at = now; } return CFG.v; }

// chauffeurs en ligne gardés 15 s en mémoire du service : plusieurs commandes au même moment ne relisent pas toutes les fiches (le chauffeur
// choisi, lui, est toujours revérifié en direct dans la base avant l'offre). Une fiche suffit : services, rayon, position approchée (400 m), signe de vie.
const POS = { at: 0, v: null }, PF = ['status', 'online', 'busy', 'skills', 'wsvc', 'pref', 'fleet', 'veh', 'rad', 'seen', 'gpsAt', 'updatedAt', 'refAt', 'homeOn', 'home', 'cl', 'lat', 'lon', 'at'];
async function online(db, now, fresh) { if (fresh || !POS.v || now - POS.at > 15e3 || now < POS.at) { POS.v = await db.query('pros', [['online', 'EQUAL', true]], 300, PF); POS.at = now; return [POS.v, true]; } return [POS.v, false]; }
// offres en cours (chauffeur → fin de l'offre), gardées 10 s et complétées par les offres de ce service ; revérifiées en direct avant d'écrire
const LCK = { at: 0, m: new Map() };
async function locked(db, now) { if (now - LCK.at > 10e3 || now < LCK.at) { const L = await db.query('dlock', [['until', 'GREATER_THAN', now]], 150, ['until']); LCK.m = new Map(L.map(l => [l.id, l.until])); LCK.at = now; } return i => (LCK.m.get(i) || 0) > now; }
const VEH_OK = { 1: [0, 3, 4], 2: [3, 4], 3: [4] }; // véhicule demandé → véhicules qui conviennent (comme l'appli)
const posOf = p => inZone(p.cl) ? p.cl : inZone(p) ? p : PLACES[p.at] || null; // GPS hors de la zone Speed : village choisi, comme dans l'appli
// courses en cours de ces chauffeurs ; si la base refuse le filtre combiné (index manquant), toutes les courses en cours sont lues : jamais de panne
const active = (db, ids) => db.query('orders', [ids.length > 1 ? ['pid', 'IN', ids] : ['pid', 'EQUAL', ids[0]], ['status', 'IN', [1, 2]]], 60, ['pid']).catch(() => db.query('orders', [['status', 'IN', [1, 2]]], 500, ['pid']));
// « vers la maison » : seulement les courses qui le rapprochent de chez lui (même règle que l'appli)
const homeOk = (o, home) => { const H = PLACES[home]; if (!H) return true; const A = place(o, 'from'), B = place(o, 'to') || A; return hav(B, H) < hav(A, H) + 0.5; };
/** chauffeurs possibles pour une commande, du plus proche au plus loin ; un refus récent passe après les autres */
export function rank(o, pros, now) {
  const A = place(o, 'from'), L = [];
  for (const p of pros) {
    if (p.id === o.cid || p.status !== 'approved' || p.online !== true || p.busy || now - Math.max(+p.seen || 0, +p.gpsAt || 0, +p.updatedAt || 0) > AUTO.stale) continue;
    if (!canWork(svcState(p, null, null), o.service) || !pubOk(p.wsvc, o.service) || !motoVeh(p, o.service) || (o.nveh && !(VEH_OK[o.nveh] || []).includes(+p.veh || 0))) continue;
    const q = posOf(p); if (!q) continue; const km = hav(q, A); if (km > (+p.rad || 5)) continue;
    if (p.homeOn && !homeOk(o, p.home)) continue; // ancien emplacement du domicile ; le document privé (prosx) est vérifié plus bas
    L.push({ p, id: p.id, km, k: km + (p.refAt && now - p.refAt < AUTO.refuse ? 1e4 : 0) });
  }
  return L.sort((a, b) => a.k - b.k);
}

/**
 * Décide pour une ou plusieurs commandes à la fois. Lectures communes, une seule écriture. Rend { id: { act, pid?, until?, at? } }.
 * notify(pid, o, until, jetons) : notification push au chauffeur choisi.
 */
export async function assign(env, deps, list, cfg, again = 0) {
  const f = deps.fetch || fetch, now = deps.now || Date.now(), db = rest(env, f), out = {}, W = [], lead = cfg.lead != null && +cfg.lead >= 0 ? Math.min(30, +cfg.lead) : AUTO.lead, v2 = cfg.engine === 'v2' && await isLive(env, cfg);
  const q = (id, at, why, x) => db.up('dq/' + id, { at: Math.round(at), why, since: null, ...x }), stop = (id, act) => { W.push(db.rm('dq/' + id)); out[id] = { act }; }, T = [];
  for (const [id, o] of list) {
    if (!o || o.status !== 0 || o.pid || !SVC.includes(o.service)) { stop(id, 'closed'); continue; }
    // Smart Dispatch V2 en mode réel gère déjà les repas : jamais deux moteurs sur la même commande
    if (o.service === 'food' && v2) { stop(id, 'v2'); continue; }
    if (o.disp && o.disp.pid && (o.disp.until || 0) > now) { W.push(q(id, o.disp.until + 1500, 'offer')); out[id] = { act: 'running' }; continue; }
    const due = dueAt(o, now, lead); if (due === null) { stop(id, 'resto'); continue; }
    if (due > now) { W.push(q(id, due, 'wait')); out[id] = { act: 'wait', at: due }; continue; }
    if (!place(o, 'from')) { stop(id, 'place'); continue; }
    const neu = !!(deps.round && deps.round.has(id)), tried = new Set(neu ? [] : o.tried || []); if (o.disp && o.disp.pid) tried.add(o.disp.pid); // offre restée sans réponse : ce chauffeur est passé pour ce tour
    T.push({ id, o, tried, neu, age: now - Math.max(+o.createdAt || now, +o.sched ? o.sched - 15 * 60e3 : 0, o.prepAt && o.prep ? o.prepAt + (o.prep - lead) * 60e3 : 0) });
  }
  if (T.length) {
    // candidats : les plus proches de chaque commande, sans ceux qui ont déjà une offre en cours ; 15 chauffeurs au plus par vérification groupée
    let [[pros, live], held] = deps.free ? [[[deps.free], true], () => false] : await Promise.all([online(db, now), locked(db, now)]); const seen = new Set(), used = new Set(), M = new Map(), G = p => M.get(p) || null;
    // deps.free : fiche, relue à l'instant, du chauffeur qui vient de se libérer, de se connecter ou de refuser : lui seul est examiné (verrou et courses en cours vérifiés plus bas)
    const tour = () => { T.forEach(x => { x.L = rank(x.o, pros, now).filter(c => !x.tried.has(c.id) && (!held(c.id) || (x.o.disp && x.o.disp.pid === c.id))); }); }; tour();
    if (!live && now - POS.at > 3e3 && T.some(x => !x.L.length)) { [pros, live] = await online(db, now, true); tour(); } // personne avec les fiches gardées en mémoire : relecture avant de conclure
    for (let turn = 0; turn < 3; turn++) {
      const N = T.filter(x => !x.best), U = new Map(), want = new Map(), per = Math.max(2, Math.min(4, Math.floor(15 / Math.max(1, N.length)))); if (turn && deps.room && !deps.room(12)) break;
      for (const x of N) { let n = 0; for (const c of x.L) { if (seen.has(c.id) || (!U.has(c.id) && U.size >= 15)) continue; if ((want.get(c.id) || 0) >= per && N.length > 1) continue; U.set(c.id, c.p); want.set(c.id, (want.get(c.id) || 0) + 1); if (++n >= per) break; } }
      if (!U.size) break;
      const ids = [...U.keys()], fl = [...new Set(ids.map(i => U.get(i).fleet).filter(Boolean))], Q = [...ids.flatMap(i => ['dlock/' + i, 'pos/' + i, 'push/' + i]), ...fl.map(i => 'fleetperm/' + i), ...ids.filter(i => U.get(i).fleet).map(i => 'fdsvc/' + i), ...ids.filter(i => U.get(i).homeOn).map(i => 'prosx/' + i)];
      // vérification en direct : verrou, position précise, jetons de notification, droits de la flotte ; et les commandes elles-mêmes
      // (jamais une course de taxi et une livraison en même temps)
      const [g, act] = await Promise.all([db.many(Q), active(db, ids)]), busy = new Set(act.map(x => x.pid)); Q.forEach(p => M.set(p, g(p)));
      for (const x of N) {
        const { id, o } = x, A = place(o, 'from'); let best = null;
        for (const c of x.L) {
          if (!U.has(c.id) || used.has(c.id) || busy.has(c.id)) continue; const l = G('dlock/' + c.id); if (l && l.until > now && l.oid !== id) continue;
          if (c.p.fleet && !canWork(svcState(c.p, G('fleetperm/' + c.p.fleet), G('fdsvc/' + c.id)), o.service)) continue;
          if (c.p.homeOn && !homeOk(o, (G('prosx/' + c.id) || {}).home)) continue;
          const P = G('pos/' + c.id), km = P && inZone(P) && now - (+P.at || 0) < AUTO.stale ? hav(P, A) : c.km, k = km + c.k - c.km; if (km > (+c.p.rad || 5)) continue;
          if (!best || k < best.k) best = { id: c.id, k, l };
        }
        if (best) { x.best = best; used.add(best.id); }
      }
      ids.forEach(i => seen.add(i));
    }
    const offers = [];
    for (const x of T) {
      const { id, o, best } = x;
      // demande réelle par heure (Speed Driver) : chaque commande comptée UNE fois, par le serveur, taxi et repas séparés (heure de Syrie)
      const cnt = o.dm || !dkey(o) ? null : `demand/${dkey(o)}${new Date((+o.createdAt || now) + 3 * 3600e3).getUTCHours()}`, dm = !cnt ? {} : { dm: 1 };
      if (best) { const until = now + AUTO.offerSec * 1000; offers.push({ x, pid: best.id, until, cnt, W: [
        db.up('orders/' + id, { disp: { pid: best.id, until, srv: 1 }, tried: [...x.tried], ...dm }, { updateTime: o._ut }), db.up('dlock/' + best.id, { oid: id, until }, best.l ? { updateTime: best.l._ut } : { exists: false }),
        q(id, until + 1500, 'offer')] }); continue; } // notification envoyée une seule fois : avec cette écriture, qui ne peut réussir qu'une fois (« srv »)
      if (deps.free) { out[id] = { act: 'none' }; continue; } // la commande garde son heure de passage : rien n'est écrit
      const wait = retryIn(x.age); if (!wait) { stop(id, 'old'); continue; }
      // d'autres chauffeurs proches pas encore vérifiés : on les essaie au passage suivant ; tous sont passés : nouveau tour dans une minute, puis toutes les 3 minutes (un chauffeur qui se libère ou se connecte la reçoit, lui, tout de suite)
      const more = x.L.some(c => !seen.has(c.id)), tour = x.tried.size && !more, round = more ? now + 5e3 : tour ? now + (x.age < 5 * 60e3 ? 60e3 : 180e3) : now + wait, set = o.disp || x.neu;
      offers.push({ x, none: round, cnt, W: [q(id, round, tour ? 'round' : 'none', { since: +o.createdAt || now }), ...(set || cnt ? [db.up('orders/' + id, { ...(set ? { disp: null, tried: [...x.tried] } : {}), ...dm }, { updateTime: o._ut })] : [])] });
    }
    const count = L => { const C = {}; L.forEach(b => { if (b.cnt) C[b.cnt] = (C[b.cnt] || 0) + 1; }); return Object.entries(C).map(([p, n]) => db.inc(p, 'n', n)); }, won = [];
    // cas normal : tout part en une écriture ; si une commande a changé entre-temps (acceptée, annulée, chauffeur pris), chacune est réessayée seule
    if (await db.commit([...W, ...offers.flatMap(b => b.W), ...count(offers)])) won.push(...offers);
    else { if (W.length) await db.each(W); if (offers.length > 1) for (const b of offers) { if (deps.room && !deps.room(3)) break; if (await db.commit([...b.W, ...count([b])])) won.push(b); } }
    won.forEach(b => { if (b.pid) LCK.m.set(b.pid, b.until); out[b.x.id] = b.none ? { act: 'none', at: b.none } : { act: 'offer', pid: b.pid, until: b.until }; });
    if (deps.notify) await Promise.all(won.filter(b => b.pid).map(b => deps.notify(b.pid, b.x.o, b.until, G('push/' + b.pid)).catch(e => console.log('push', e.message))));
    const lost = offers.filter(b => !won.includes(b)); if (!lost.length) return out;
    // rien n'a été écrit pour celles-ci : relues puis réessayées tout de suite (4 fois au plus), sinon dans 5 s
    if (again < 4 && (!deps.room || deps.room(8))) { POS.at = 0; LCK.at = 0; const R = await db.many(lost.map(b => 'orders/' + b.x.id)); return { ...out, ...await assign(env, deps, lost.map(b => [b.x.id, R('orders/' + b.x.id)]), cfg, again + 1) }; }
    await db.each(lost.map(b => q(b.x.id, now + 5e3, 'conflict'))); lost.forEach(b => { out[b.x.id] = { act: 'conflict' }; }); return out;
  }
  if (W.length) await db.each(W); return out;
}
/** Une commande, tout de suite (événement envoyé par une appli). */
export async function autoOne(env, deps, oid, opt = {}) {
  const db = rest(env, deps.fetch || fetch), cfg = await conf(db, deps.now || Date.now()); if (!isAuto(cfg)) return { act: 'off' };
  const o = opt.o && opt.o._ut ? { ...opt.o, id: oid } : await db.get('orders/' + oid); return (await assign(env, deps, [[oid, o]], cfg))[oid];
}

/** Refus : le verrou de 60 s posé avec l'offre ne sert plus si la commande n'est plus proposée à ce chauffeur ; il redevient disponible tout de suite. */
export async function release(env, deps, pid) {
  const db = rest(env, deps.fetch || fetch), now = deps.now || Date.now(), l = await db.get('dlock/' + pid); if (!l || l.until <= now) return false;
  const o = await db.get('orders/' + l.oid); if (o && o.status === 0 && o.disp && o.disp.pid === pid && o.disp.until > now) return false; // offre toujours en cours : rien ne change
  LCK.m.delete(pid); return db.commit([{ ...db.rm('dlock/' + pid), currentDocument: { updateTime: l._ut } }]);
}

/** Attribution éteinte : la demande réelle est quand même comptée une fois par commande (taxi et repas séparés), pour les statistiques. */
export async function countDemand(env, deps, o) {
  if (o.dm || !dkey(o)) return false; const db = rest(env, deps.fetch || fetch), k = `demand/${dkey(o)}${new Date((+o.createdAt || Date.now()) + 3 * 3600e3).getUTCHours()}`;
  return db.commit([db.up(`pushlog/${o.id}_dm`, { at: Date.now() }, { exists: false }), db.inc(k, 'n')]); // la commande elle-même n'est pas touchée
}

/**
 * Passage planifié (deux par minute) : commandes arrivées à échéance, max à la fois, les plus en retard d'abord.
 * sweep : contrôle des commandes dont l'événement s'est perdu (réseau coupé, ancienne version de l'appli, mise à jour du service).
 */
export async function autoTick(env, deps = {}) {
  let calls = 0; const f0 = deps.fetch || fetch, f = (...a) => { calls++; return f0(...a); }, now = deps.now || Date.now(), db = rest(env, f), maxC = deps.calls || 45, max = deps.max || 6, out = { done: 0 };
  const d = { ...deps, fetch: f, room: n => calls + n <= maxC }; // offre gratuite : 50 requêtes par exécution au plus ; le reste attend le passage suivant
  // file vide (presque tout le temps) : 1 lecture, fin ; le réglage n'est relu que s'il y a une commande à traiter
  const Q = deps.free ? null : await db.query('dq', [['at', 'LESS_THAN_OR_EQUAL', now]], max); if (Q && !Q.length && !deps.sweep) return out;
  const cfg = await conf(db, now); if (!isAuto(cfg)) { if (Q && Q.length) await db.each(Q.map(x => db.rm('dq/' + x.id))); return { off: true }; } // éteinte : file vidée ; rallumée, le contrôle des oublis la remplit
  if (deps.sweep) Object.assign(out, await sweep(db, now));
  if (deps.free) {
    // ce chauffeur vient de se libérer ou de se connecter : les commandes qui attendent quelqu'un (« since », posé seulement quand personne n'a été trouvé),
    // la plus ancienne d'abord, et seulement celles qu'il peut prendre. Personne n'attend : 1 lecture, fin.
    const W = await db.query('dq', [['since', 'GREATER_THAN', 0]], 8, ['since']); if (!W.length) return out;
    const G = await db.many(['pros/' + deps.free, ...W.map(x => 'orders/' + x.id)]), p = G('pros/' + deps.free), me = p && { ...p, busy: false }; if (!me) return out;
    const L = W.map(x => [x.id, G('orders/' + x.id)]).filter(([, o]) => !o || o.status !== 0 || (SVC.includes(o.service) && place(o, 'from') && !(o.tried || []).includes(me.id) && rank(o, [me], now).length)).slice(0, max); // jamais une commande qu'il a déjà refusée dans ce tour
    if (!L.length) return out;
    const r = await assign(env, { ...d, free: me }, L, cfg); out.done = Object.keys(r).length; out.offers = Object.values(r).filter(x => x.act === 'offer').length; return out;
  }
  const L = deps.sweep ? await db.query('dq', [['at', 'LESS_THAN_OR_EQUAL', now]], max) : Q; if (!L.length) return out;
  const G = await db.many(L.map(x => 'orders/' + x.id)), r = await assign(env, { ...d, round: new Set(L.filter(x => x.why === 'round').map(x => x.id)) }, L.map(x => [x.id, G('orders/' + x.id)]), cfg); out.done = Object.keys(r).length; out.offers = Object.values(r).filter(x => x.act === 'offer').length; return out;
}
/** Commandes ouvertes absentes de la file : remises dans la file. Heure de pointe : seulement si au moins 3 commandes attendent vraiment depuis plus de 90 s. */
export async function sweep(db, now, on = async () => true) {
  const S = ['pid', 'service', 'createdAt', 'sched', 'disp', 'rid', 'rstatus', 'prepAt', 'prep', 'from'], L = await db.query('orders', [['status', 'EQUAL', 0], ['service', 'IN', SVC]], 200, S).catch(() => db.query('orders', [['status', 'EQUAL', 0]], 300, S)), y = L.filter(o => SVC.includes(o.service) && !o.pid && now - Math.max(+o.createdAt || 0, +o.sched || 0, +o.prepAt || 0) < 3 * 3600e3), out = { sweep: y.length };
  const w = y.filter(o => !(o.disp && o.disp.until > now) && (dueAt(o, now) || Infinity) <= now && now - (+o.createdAt || now) > 90e3), rush = w.length >= 3 ? [db.up('rush/now', { at: now, vil: String(w[0].from || '').slice(0, 60) })] : [];
  if (rush.length) out.rush = w.length;
  if (y.length && await on()) await db.each([...y.map(o => db.up('dq/' + o.id, { at: now, why: 'sweep' }, { exists: false })), ...rush]); return out;
}
/** Contrôle séparé des passages d'attribution (tâche planifiée toutes les 2 minutes). */
export async function autoSweep(env, deps = {}) { const db = rest(env, deps.fetch || fetch), now = deps.now || Date.now(); return sweep(db, now, async () => isAuto(await conf(db, now))); }
