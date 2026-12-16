// Envoi automatique des commandes au chauffeur : secours côté serveur du système actuel (V1), taxi ET repas.
// Avant, seuls les téléphones faisaient avancer une commande : si le client fermait l'appli ou verrouillait l'écran, plus rien ne partait et l'équipe
// devait intervenir. Les téléphones gardent leur rôle (réponse immédiate) ; le serveur prend le relais dès qu'une commande n'a aucune offre en cours :
//   - à chaque événement signalé par une appli (commande créée, acceptée par le restaurant, offre refusée) ;
//   - à chaque tâche planifiée (chaque minute), avec un contrôle toutes les 30 s tant qu'une commande attend.
// Mêmes critères que les téléphones : UN chauffeur libre à la fois, le plus proche, service autorisé. Aucun regroupement, aucun prix, aucun solde.
// Il n'écrit que « disp » et « tried » d'une commande encore libre, avec condition de version : jamais par-dessus une acceptation ou une autre offre.
// Interrupteur : Speed Admin › Smart Dispatch (config/dispatch.auto = false).
import { PLD } from '../../js/places.js';
import { pubOk, isWS, svcState } from '../../js/svcperm.js';
import { gtoken, PROJECT } from '../security/core.js';
import { enc, dec, rest, sendTo, wordOf } from '../push/push.js';
import { hav } from './engine.js';

const P = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
const inZone = q => q && q.lat > 32.2 && q.lat < 33.25 && q.lon > 36.1 && q.lon < 37.25;
const at = (o, w) => { const g = o[w + 'Pos']; return g && g.lat != null ? { lat: +g.lat, lon: +g.lon } : P[o[w]] || null; };
const VEH_OK = { 1: [0, 3, 4], 2: [3, 4], 3: [4] }, NOW = ['taxi', 'food'], OFFER_S = 60, FRESH = 15 * 60e3, REF = 10 * 60e3, OLD = 3 * 3600e3;
export const posOf = p => p.cl && inZone(p.cl) ? { lat: +p.cl.lat, lon: +p.cl.lon } : inZone(p) ? { lat: +p.lat, lon: +p.lon } : P[p.at] || null;

/** Commande libre à proposer maintenant ? (repas : seulement acceptée par le restaurant ; programmée : 15 min avant ; plus de 3 h : oubliée) */
export function waiting(o, now) {
  return o.status === 0 && !o.pid && NOW.includes(o.service) && !(o.disp && (o.disp.until || 0) > now) && !(o.sched && o.sched - now > 15 * 60e3)
    && (o.service !== 'food' || !o.rstatus || ['accepted', 'ready'].includes(o.rstatus)) && now - Math.max(+o.createdAt || 0, +o.sched || 0, +o.prepAt || 0) < OLD && !!at(o, 'from');
}
/** Chauffeurs possibles, du plus proche au plus lointain (mêmes critères que les applis). busy : identifiants ayant déjà une offre ou une course. */
export function rankDrivers(o, pros, now, busy = new Set()) {
  const A = at(o, 'from'), B = at(o, 'to') || A;
  return pros.filter(p => p.online && p.status === 'approved' && !p.busy && !busy.has(p.id) && p.id !== o.cid && (p.skills || []).includes(o.service) && pubOk(p.wsvc, o.service)
      && now - Math.max(+p.seen || 0, +p.gpsAt || 0, +p.updatedAt || 0) < FRESH && (!o.nveh || (VEH_OK[o.nveh] || []).includes(+p.veh || 0))
      && !(p.homeOn && p.home && P[p.home] && hav(B, P[p.home]) >= hav(A, P[p.home]) + 0.5))
    .map(p => { const q = posOf(p); return q && { p, km: hav(q, A) }; }).filter(x => x && x.km <= (+x.p.rad || 5))
    .sort((a, b) => (a.km + (a.p.refAt && now - a.p.refAt < REF ? 1e4 : 0)) - (b.km + (b.p.refAt && now - b.p.refAt < REF ? 1e4 : 0)));
}

export async function autoDispatch(env, deps = {}, opt = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now(), db = rest(env, f);
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  const query = async (coll, field, op, value, limit) => { const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit } }) });
    if (!r.ok) throw new Error('lecture impossible ' + coll); return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), _ut: x.document.updateTime, ...Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, dec(v)])) })); };
  const open = await query('orders', 'status', 'EQUAL', 0, 300), todo = open.filter(o => waiting(o, now) && (!opt.id || o.id === opt.id)
    // laisse d'abord agir le téléphone du client ou du restaurant (quelques secondes), sauf après un refus
    && (opt.fast || now - Math.max(+o.createdAt || 0, +o.prepAt || 0, o.disp ? +o.disp.until || 0 : 0) > 12e3)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (!todo.length) return { open: open.length, offers: 0 };
  const cf = await db.get('config/dispatch').catch(() => null) || {};
  if (cf.auto === false || (cf.mode === 'live' && env.DISPATCH_LIVE === '1' && cf.engine !== 'v2')) return { skipped: 'off', open: open.length };
  const pros = await query('pros', 'online', 'EQUAL', true, 300), busy = new Set(open.filter(o => o.disp && (o.disp.until || 0) > now).map(o => o.disp.pid));
  const out = { open: open.length, todo: todo.length, drivers: pros.length, offers: 0, lost: 0, none: 0 }, perm = new Map();
  const allowed = async (p, s) => { if (!isWS(s)) return true; const fl = p.fleet || ''; if (!fl) return svcState(p, null, null)[s].on; let k = perm.get(p.id); if (!k) { k = [await db.get('fleetperm/' + fl).catch(() => null), await db.get('fdsvc/' + p.id).catch(() => null)]; perm.set(p.id, k); } return svcState(p, k[0], k[1])[s].on; };
  for (const o of todo.slice(0, opt.max || 5)) { // plafond : 50 requêtes par exécution sur l'offre gratuite Cloudflare ; le reste part au contrôle suivant
    if (cf.mode === 'live' && env.DISPATCH_LIVE === '1' && o.service === 'food') continue; // moteur V2 autorisé plus tard : il s'occupe des repas
    const all = rankDrivers(o, pros, now, busy); let tried = [...new Set([...(o.tried || []), ...(o.disp && o.disp.pid ? [o.disp.pid] : [])])];
    if (all.length && all.every(x => tried.includes(x.p.id))) tried = []; // tous ont laissé passer : on recommence le tour, la commande n'est jamais bloquée
    let c = null; for (const x of all.filter(y => !tried.includes(y.p.id)).slice(0, 5)) if (await allowed(x.p, o.service)) { c = x; break; }
    if (!c) { out.none++; continue; }
    const until = now + OFFER_S * 1000, w = { update: { name: `${root}/orders/${o.id}`, fields: { disp: enc({ pid: c.p.id, until, srv: 3, at: now }), tried: enc(tried) } }, updateMask: { fieldPaths: ['disp', 'tried'] }, currentDocument: { updateTime: o._ut } };
    const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes: [w] }) });
    if (!r.ok) { out.lost++; continue; } // modifiée entre-temps (acceptée, annulée, proposée par un téléphone) : on n'écrase rien
    busy.add(c.p.id); out.offers++;
    // notification : le chauffeur est prévenu même si Speed Driver est en arrière-plan
    try { if (await db.once(`${o.id}_offer_${c.p.id}_${until}`, { at: now })) await sendTo(env, deps, db, c.p.id, wordOf('offer', o), o.no || '', { id: o.id, url: '/?app=driver' }); } catch (e) {}
  }
  return out;
}
/** Tâche planifiée (chaque minute, séparée des autres tâches) : 2 contrôles espacés de 30 s tant qu'une commande attend ; un seul (1 lecture) quand il n'y a rien. */
export async function autoCron(env, deps = {}, passes = 2, gap = 30e3) {
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms))); let last = null, n = 0;
  for (let i = 0; i < passes; i++) { if (i) await sleep(gap); last = await autoDispatch(env, deps, { max: Math.min(5, 7 - n) }); n += last.offers || 0; if (last.skipped || !last.open || n >= 7) break; }
  return { ...last, offers: n };
}
