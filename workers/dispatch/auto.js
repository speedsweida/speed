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
// Coût : la file « dq » ne contient que les commandes à traiter → 1 lecture par passage quand il n'y a rien à faire.
// ÉTEINT par défaut : ne démarre que si le PROPRIÉTAIRE l'allume dans Speed Admin › Smart Dispatch (config/dispatch.auto, scellé par
// workers/dispatch/guard.js). Éteint : les téléphones envoient les commandes, comme avant.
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

export const AUTO = { lead: 10, offerSec: 45, stale: 10 * 60e3, refuse: 10 * 60e3, maxTry: 6 };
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
    inc: (path, k) => ({ update: { name: `${root}/${path}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: [{ fieldPath: k, increment: { integerValue: '1' } }] }),
    rm: path => ({ delete: `${root}/${path}` }),
    // tout ou rien
    async commit(writes) { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok; },
    // écritures indépendantes (une condition refusée ne bloque pas les autres)
    async each(writes) { const r = await f(base + ':batchWrite', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); return r.ok; }
  };
}
const CFG = { at: 0, v: null }; export const resetCfg = () => { CFG.at = 0; POS.at = 0; };
async function conf(db, now) { if (!CFG.v || now - CFG.at > 60e3 || now < CFG.at) { CFG.v = (await db.get('config/dispatch')) || {}; CFG.at = now; } return CFG.v; }

// positions gardées 15 s en mémoire du service : plusieurs commandes au même moment ne relisent pas tous les chauffeurs (le chauffeur choisi,
// lui, est toujours revérifié en direct dans la base avant l'offre)
const POS = { at: 0, v: null };
async function positions(db, now, fresh) { if (fresh || !POS.v || now - POS.at > 15e3 || now < POS.at) { POS.v = await db.query('pos', [['at', 'GREATER_THAN_OR_EQUAL', now - AUTO.stale]], 300, ['at', 'on', 'lat', 'lon', 'vis', 'svc']); POS.at = now; return [POS.v, true]; } return [POS.v, false]; }
// chauffeurs possibles, du plus proche au plus loin : position GPS récente ; à défaut, position approchée publiée par l'appli
// S : mémoire d'un même passage (plusieurs commandes à traiter) → positions et offres en cours lues UNE fois
async function around(db, A, o, skip, now, S = {}) {
  if (!S.all || S.re) { const [v, live] = await positions(db, now, S.re); S.all = v; S.live = live; S.re = false; } const all = S.all, D = all.filter(p => p.on === true && p.lat != null && inZone(p) && !(p.vis || []).length && (!Array.isArray(p.svc) || p.svc.includes(o.service)));
  const L = D.map(p => ({ id: p.id, km: hav(p, A) }));
  if (!L.some(x => !skip.has(x.id) && x.km <= 25)) {
    const seen = new Set(all.filter(inZone).map(x => x.id)); // position connue : déjà jugé ci-dessus (en course, hors ligne, autre service) ; GPS hors de la zone Speed : village choisi, comme dans l'appli
    (await db.query('pros', [['online', 'EQUAL', true]], 60)).forEach(p => { if (seen.has(p.id) || now - (p.seen || 0) > 6 * 60e3) return; const at = p.cl && p.cl.lat != null ? p.cl : PLACES[p.at]; if (inZone(at)) L.push({ id: p.id, km: hav(at, A), p }); });
  }
  return L.filter(x => x.id !== o.cid).sort((a, b) => a.km - b.km);
}
async function eligible(db, c, o, now) {
  const G = await db.many([...(c.p ? [] : ['pros/' + c.id]), 'dlock/' + c.id, 'push/' + c.id]), p = c.p || G('pros/' + c.id), lock = G('dlock/' + c.id);
  if (lock && lock.until > now && lock.oid !== o.id) return null;
  if (!p || p.status !== 'approved' || p.online !== true || p.busy || c.km > (+p.rad || 5)) return null;
  const fl = p.fleet || '', K = fl ? await db.many(['fleetperm/' + fl, 'fdsvc/' + c.id]) : null, fp = K && K('fleetperm/' + fl), fd = K && K('fdsvc/' + c.id);
  if (!svcState(p, fp, fd)[o.service].on) return null;
  // « vers la maison » : seulement les courses qui le rapprochent de chez lui (même règle que l'appli)
  if (p.homeOn && PLACES[p.home]) { const H = PLACES[p.home], A = place(o, 'from'), B = place(o, 'to') || A; if (hav(B, H) >= hav(A, H) + 0.5) return null; }
  // dernière vérification, sur les commandes elles-mêmes : jamais une course de taxi et une livraison en même temps
  if ((await db.query('orders', [['pid', 'EQUAL', c.id], ['status', 'IN', [1, 2]]], 1)).length) return null;
  return { id: c.id, km: c.km, lock, push: G('push/' + c.id), late: p.refAt && now - p.refAt < AUTO.refuse };
}

/** Décide et agit pour UNE commande. notify(pid, o, until) : notification push au chauffeur choisi. */
export async function autoOne(env, deps, oid, opt = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now(), db = rest(env, f), cfg = await conf(db, now);
  if (!await isAuto(env, cfg)) return { act: 'off' };
  const o = opt.o && opt.o._ut ? { ...opt.o, id: oid } : await db.get('orders/' + oid), q = 'dq/' + oid, plan = (at, why) => db.commit([db.up(q, { at: Math.round(at), why })]);
  const stop = async act => { await db.commit([db.rm(q)]).catch(() => {}); return { act }; };
  if (!o || o.status !== 0 || o.pid || !SVC.includes(o.service)) return stop('closed');
  // Smart Dispatch V2 en mode réel gère déjà les repas : jamais deux moteurs sur la même commande
  if (o.service === 'food' && cfg.engine === 'v2' && await isLive(env, cfg)) return stop('v2');
  if (o.disp && o.disp.pid && (o.disp.until || 0) > now) { await plan(o.disp.until + 1500, 'offer'); return { act: 'running' }; }
  const due = dueAt(o, now, Math.max(0, +cfg.lead >= 0 && cfg.lead != null ? +cfg.lead : AUTO.lead));
  if (due === null) return stop('resto');
  if (due > now) { await plan(due, 'wait'); return { act: 'wait', at: due }; }
  const A = place(o, 'from'); if (!A) return stop('place');
  const age = now - Math.max(+o.createdAt || now, +o.sched ? o.sched - 15 * 60e3 : 0, o.prepAt && o.prep ? o.prepAt + (o.prep - 10) * 60e3 : 0);
  // demande réelle par heure (Speed Driver) : chaque commande comptée UNE fois, par le serveur, taxi et repas séparés (heure de Syrie)
  const cnt = o.dm ? [] : [db.inc(`demand/${o.service === 'taxi' ? 't' : 'f'}${new Date((+o.createdAt || now) + 3 * 3600e3).getUTCHours()}`, 'n')], dm = o.dm ? {} : { dm: 1 };
  // offre restée sans réponse : ce chauffeur est passé pour ce tour
  const tried = new Set(o.tried || []); if (o.disp && o.disp.pid) tried.add(o.disp.pid);
  const S = deps.share || {}; let best = null, L = await around(db, A, o, tried, now, S);
  // chauffeurs à qui une autre commande est proposée en ce moment
  const held = S.held = S.held || new Set(L.length ? (await db.query('dlock', [['until', 'GREATER_THAN', now]], 100)).filter(x => x.oid !== oid).map(x => x.id) : []);
  const pick = async () => { let n = 0; for (const c of L) { if (tried.has(c.id) || held.has(c.id)) continue; if (++n > AUTO.maxTry) break; const e = await eligible(db, c, o, now); if (!e) continue; if (!e.late) { best = e; break; } best = best || e; } }; // refus récent : servi après les autres
  await pick(); if (!best && !S.live) { S.re = true; L = await around(db, A, o, tried, now, S); await pick(); } // personne avec des positions gardées en mémoire : relecture avant de conclure
  if (!best) {
    const wait = retryIn(age); if (!wait) return stop('old');
    // tous les chauffeurs proches sont passés : nouveau tour dans une minute (la commande ne reste jamais bloquée)
    const round = tried.size && !o.disp ? now + 60e3 : now + wait, w = [db.up(q, { at: round, why: 'none', since: +o.createdAt || now })];
    if (tried.size || cnt.length) w.push(db.up('orders/' + oid, { ...(tried.size ? { disp: null, tried: o.disp ? [...tried] : [] } : {}), ...dm }, { updateTime: o._ut }), ...cnt);
    if (!await db.commit(w)) await plan(now + 5e3, 'conflict');
    return { act: 'none', at: round };
  }
  const lock = best.lock;
  const until = now + Math.max(15, Math.min(120, +cfg.offerSec || AUTO.offerSec)) * 1000;
  const ok = await db.commit([
    db.up('orders/' + oid, { disp: { pid: best.id, until, srv: 1 }, tried: [...tried], ...dm }, { updateTime: o._ut }),
    db.up('dlock/' + best.id, { oid, until }, lock ? { updateTime: lock._ut } : { exists: false }),
    db.up(q, { at: until + 1500, why: 'offer' }), db.up(`pushlog/${oid}_offer_${best.id}_${until}`, { at: now }, { exists: false }), ...cnt]); // pushlog : notification envoyée une seule fois
  // commande acceptée, annulée, ou chauffeur choisi au même instant pour une autre course : rien n'est écrit, on recommence
  if (!ok) { if ((opt.again || 0) < 4) return autoOne(env, deps, oid, { ...opt, o: null, again: (opt.again || 0) + 1 }); await plan(now + 5e3, 'conflict'); return { act: 'conflict' }; }
  held.add(best.id); if (deps.notify) await deps.notify(best.id, o, until, best.push).catch(e => console.log('push', e.message));
  return { act: 'offer', pid: best.id, until };
}

/** Attribution éteinte : la demande réelle est quand même comptée une fois par commande (taxi et repas séparés), pour les statistiques. */
export async function countDemand(env, deps, o) {
  if (o.dm || !SVC.includes(o.service)) return false; const db = rest(env, deps.fetch || fetch), k = `demand/${o.service === 'taxi' ? 't' : 'f'}${new Date((+o.createdAt || Date.now()) + 3 * 3600e3).getUTCHours()}`;
  return db.commit([db.up(`pushlog/${o.id}_dm`, { at: Date.now() }, { exists: false }), db.inc(k, 'n')]); // la commande elle-même n'est pas touchée
}

/** Chaque minute : commandes arrivées à échéance ; toutes les 10 minutes : commandes oubliées (événement perdu) et vraie heure de pointe. */
export async function autoTick(env, deps = {}) {
  let calls = 0; const f0 = deps.fetch || fetch, f = (...a) => { calls++; return f0(...a); }, clock = () => deps.now || Date.now(), db = rest(env, f), out = { done: 0 };
  deps = { ...deps, fetch: f }; // offre gratuite : 50 requêtes par passage au plus ; le reste attend la minute suivante
  if (!await isAuto(env, await conf(db, clock()))) return { off: true };
  const min = Math.floor(clock() / 60e3), maxN = deps.max || 6, maxC = deps.calls || 32; let n = 0;
  if (deps.sweep || (min % 10 === 0 && !deps.noSweep)) {
    const now = clock(), L = await db.query('orders', [['status', 'EQUAL', 0], ['service', 'IN', SVC]], 60), young = L.filter(o => !o.pid && now - Math.max(+o.createdAt || 0, +o.sched || 0) < 3 * 3600e3);
    if (young.length) await db.each(young.map(o => db.up('dq/' + o.id, { at: now, why: 'sweep' }, { exists: false })));
    out.sweep = young.length;
    // heure de pointe : seulement si au moins 3 commandes attendent réellement un chauffeur depuis plus de 90 s
    const wait = young.filter(o => !(o.disp && o.disp.until > now) && (dueAt(o, now) || Infinity) <= now && now - (+o.createdAt || now) > 90e3);
    if (wait.length >= 3) { await db.commit([db.up('rush/now', { at: now, vil: String(wait[0].from || '').slice(0, 60) })]); out.rush = wait.length; }
  }
  for (let pass = 0; pass < (deps.passes || 2); pass++) {
    if (pass) await (deps.sleep || (ms => new Promise(r => setTimeout(r, ms))))(28e3);
    // offre gratuite (10 ms de calcul, 50 requêtes) : peu de commandes par passage ; les plus en retard d'abord, les autres au passage suivant
    const share = {}, L = (await db.query('dq', [['at', 'LESS_THAN_OR_EQUAL', clock()]], 40)).sort((a, b) => a.at - b.at); if (!L.length) continue;
    // commandes lues en une fois ; celles déjà acceptées, terminées ou annulées sortent de la file en une seule écriture
    const G = await db.many(L.map(x => 'orders/' + x.id)), gone = L.filter(x => { const o = G('orders/' + x.id); return !o || o.status !== 0 || o.pid; }); if (gone.length) await db.commit(gone.map(x => db.rm('dq/' + x.id)));
    for (const x of L) { if (gone.includes(x)) continue; if (calls > maxC || n++ >= maxN) { out.left = true; return out; } try { await autoOne(env, { ...deps, share }, x.id, { o: G('orders/' + x.id) }); out.done++; } catch (e) { console.log('auto', e.message); } }
  }
  return out;
}
