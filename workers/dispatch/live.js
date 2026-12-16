// Smart Dispatch en mode réel : qui peut recevoir quoi (chauffeurs, rayon, services, refus), taxis de secours, notifications.
// Séparé du moteur (v2.js) et du serveur (run2.js) ; les tarifs, commissions et soldes ne sont jamais écrits ici.
import { hav, readyAt } from './engine.js';
import { svcState, isWS } from '../../js/svcperm.js';
import { TARIFS } from '../../js/config.js';
import { rest, sendTo } from '../push/push.js';

const MIN = 60e3;
export const FRESH = 10 * MIN, STALE = 45 * MIN, REF = 5 * MIN; // signe de vie récent ; téléphone silencieux (dernier recours) ; un refus est respecté 5 min (comme l'appli)
export const PF = ['status', 'online', 'busy', 'skills', 'wsvc', 'pref', 'fleet', 'veh', 'rad', 'seen', 'refAt', 'homeOn', 'home', 'cl', 'at'];
const VEH_OK = { 1: [0, 3, 4], 2: [3, 4], 3: [4] }; // véhicule demandé → véhicules qui conviennent (comme l'appli)
const ok = p => p && p.lat != null && p.lon != null;
export const running = (o, now) => !!(o.disp && o.disp.pid && (o.disp.until || 0) > now);
// début de la recherche : lead minutes avant que le repas soit prêt ; taxi programmé : 15 min avant
export const dueAt = (o, now, lead) => o.service === 'food' ? readyAt(o, now) - lead * MIN : o.sched ? o.sched - 15 * MIN : (+o.createdAt || 0);

/**
 * Chauffeurs utilisables : compte validé, en ligne, signe de vie récent, services autorisés (3 niveaux, comme les règles Firebase).
 * pros : fiches des chauffeurs actifs ; near : points de retrait à servir ; getDocs(chemins) : lecture groupée ; cur : commandes en cours
 * Lectures bornées : position précise des 25 chauffeurs les plus proches seulement.
 */
export async function loadDrivers({ pros, near, cur, getDocs, place, now }) {
  const act = new Map(); cur.forEach(o => { if (o.pid) act.set(o.pid, [...(act.get(o.pid) || []), o.id]); });
  const rough = p => ok(p.cl) ? p.cl : place(p.at), dist = q => near.reduce((m, x) => Math.min(m, hav(q, x)), 1e9);
  const L = pros.filter(p => p.status === 'approved' && p.online === true && Array.isArray(p.skills) && p.skills.some(isWS) && (!p.busy || act.has(p.id)) && ok(rough(p)))
    .map(p => [dist(rough(p)), p]).sort((a, b) => a[0] - b[0]).slice(0, 25).map(x => x[1]);
  if (!L.length) return [];
  const fl = L.filter(p => p.fleet), D = await getDocs([...L.map(p => 'pos/' + p.id), ...new Set(fl.map(p => 'fleetperm/' + p.fleet)), ...fl.map(p => 'fdsvc/' + p.id)]);
  return L.map(p => {
    const g = D.get('pos/' + p.id), gps = g && g.on === true && ok(g) && now - (g.at || 0) < STALE ? g : null, q = gps || rough(p), age = now - Math.max(+p.seen || 0, gps ? +gps.at || 0 : 0);
    const svc = svcState(p, p.fleet ? D.get('fleetperm/' + p.fleet) : null, p.fleet ? D.get('fdsvc/' + p.id) : null).on.filter(s => !Array.isArray(p.wsvc) || p.wsvc.includes(s));
    // un GPS immobile n'envoie pas toujours de nouvelle position : le signe de vie de l'appli compte aussi. Téléphone silencieux
    // (appli mise en veille) ou refus récent : seulement si personne d'autre ne convient.
    return { id: p.id, lat: +q.lat, lon: +q.lon, at: age < STALE ? now : 0, veh: +p.veh || 0, svc, online: true, rad: +p.rad || 5, refAt: +p.refAt || 0, home: p.homeOn && p.home ? place(p.home) : null,
      active: act.get(p.id) || [], pen: (age > FRESH ? 1e6 : 0) + (now - (+p.refAt || 0) < 2 * REF ? 3e5 : 0) };
  }).filter(d => d.at && d.svc.length);
}
// accord du chauffeur : jamais sa propre commande ; son rayon (élargi peu à peu quand la commande attend, 3 fois au plus) ; « retour maison »
export const allowFn = ({ ptOf, now, lead }) => (o, d) => {
  if (o.cid === d.id) return false;
  const A = ptOf(o, 'from'), B = ptOf(o, 'to') || A; if (!A) return false;
  if (d.home && !(hav(B, d.home) < hav(A, d.home) + 0.5)) return false;
  if (o.nveh && !(VEH_OK[o.nveh] || []).includes(d.veh)) return false;
  return d.active.length > 0 || hav(d, A) <= d.rad * Math.min(3, 1 + Math.max(0, now - dueAt(o, now, lead)) / (10 * MIN));
};
// chauffeurs déjà passés : celui qui n'a pas répondu est ajouté ; quand tous sont passés, un nouveau tour commence (un refus reste respecté 5 min)
export function nextTried(o, drivers, allow, now) {
  const T = new Set(o.tried || []), d = o.disp; if (d && d.pid && (d.until || 0) <= now) T.add(d.pid);
  const can = drivers.filter(x => !(x.active || []).length && (!x.svc || x.svc.includes(o.service)) && (!allow || allow(o, x)));
  if (can.length && can.every(x => T.has(x.id))) return can.filter(x => now - (x.refAt || 0) < REF).map(x => x.id);
  return [...T];
}
/** Taxis restés sans offre (téléphone du client fermé) : le chauffeur taxi libre le plus proche. Jamais un chauffeur déjà occupé ou déjà sollicité. */
export function planTaxi({ taxis, drivers, ptOf, allow, now }) {
  const used = new Set(), out = [];
  for (const o of [...taxis].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))) {
    const A = ptOf(o, 'from'); if (!A) continue; const T = new Set(o.tried || []);
    const c = drivers.filter(d => !d.active.length && !used.has(d.id) && d.svc.includes('taxi') && !T.has(d.id) && allow(o, d)).map(d => [hav(d, A) + d.pen / 1e3, d]).sort((a, b) => a[0] - b[0])[0];
    if (c) { used.add(c[1].id); out.push({ o, pid: c[1].id }); }
  }
  return out;
}
/**
 * Part du chauffeur pour une commande ajoutée : la règle DÉJÀ en service dans les applis (tarif normal appliqué au trajet entre les livraisons),
 * et non les montants proposés par la simulation V2. Aucun changement de rémunération.
 */
export function currentPay(x, { byId, ptOf, net, tar }) {
  const drop = o => ptOf(o, 'to') || ptOf(o, 'from'), first = [...x.with, ...(x.primary ? [x.primary] : [])], Ds = first.map(i => byId.get(i)).filter(Boolean).map(drop).filter(Boolean), sp = {};
  let pay = x.primary ? net(byId.get(x.primary)) : 0;
  for (const i of x.oids) { if (i === x.primary) continue; const o = byId.get(i), D = drop(o), km = Ds.length && D ? Math.min(...Ds.map(d => hav(d, D))) * 1.25 : 0, def = Math.min(100, Math.max(10, +tar.stackPct || 50));
    sp[i] = +o.fee > 0 ? Math.min(100, Math.max(10, Math.round(100 * ((tar.fb ?? TARIFS.fb) + (tar.fk ?? TARIFS.fk) * km) / +o.fee))) : def; if (D) Ds.push(D); pay += net(o) * sp[i] / 100; }
  return { ...x, sp, pay: Math.round(pay), saving: Math.round(x.separate - pay) };
}
/** Notification de l'offre (appli en arrière-plan ou fermée), une seule fois par offre ; une panne d'envoi ne bloque jamais l'attribution. */
export async function notifyOffer(env, { f, sent, base, root, H }, L, pid, until) {
  try { const db = rest(env, f), o = L[0];     // (tout le groupe est noté en une seule écriture : les téléphones n'envoient pas de doublon)
    const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes: L.map(x => ({ update: { name: `${root}/pushlog/${x.id}_offer_${pid}_${until}`, fields: { at: { integerValue: String(Date.now()) } } }, currentDocument: { exists: false } })) }) });
    return r.ok ? (await sendTo(env, { fetch: f, sent }, db, pid, 'offer', o.no || '', { id: o.id, url: '/?app=driver' })).sent : 0; } catch (e) { console.log('notification', e.message); return 0; }
}
