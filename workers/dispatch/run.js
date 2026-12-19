// Speed Smart Dispatch côté serveur (tâche planifiée du service Cloudflare « speed-security », toutes les 2 minutes).
// MODE SIMULATION : lit les commandes ouvertes et les positions des chauffeurs, calcule ce que le nouveau moteur ferait,
// le compare à l'ancien système (chauffeur le plus proche à vol d'oiseau) puis au choix réel, et l'enregistre dans « dsim ».
// Il n'écrit JAMAIS dans les commandes, les paiements ni les soldes. Le mode « réel » reste désactivé sans l'accord du propriétaire.
import { decide, DEFAULTS } from './engine.js';
import { runV2 } from './run2.js';
import { PLD } from '../../js/places.js';
import { gtoken, fsdb, PROJECT } from '../security/core.js';
import { isLive } from './guard.js';

const PLACES = Object.fromEntries(PLD.map(([id, , , lat, lon]) => [id, { lat, lon }]));
export const ptOf = (o, w) => { const g = o[w + 'Pos']; if (g && g.lat != null) return { lat: +g.lat, lon: +g.lon }; return PLACES[o[w]] || null; };
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const seenActual = new Set(); // mémoire du service (évite de réécrire le même résultat)

export async function runDispatch(env, deps = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now();
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`;
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  const db = fsdb(env, f);
  // lecture complète (listes et réglages imbriqués) : le sceau du propriétaire porte sur tout le document
  const rc = await f(base + '/config/dispatch', { headers: await H() }); if (!rc.ok && rc.status !== 404) throw new Error('lecture impossible config'); const raw = rc.ok ? Object.fromEntries(Object.entries((await rc.json()).fields || {}).map(([k, v]) => [k, dec(v)])) : {}, cfg = { ...DEFAULTS, ...raw };
  if (cfg.mode !== 'sim' && cfg.mode !== 'live') return { skipped: 'off' };
  // moteur choisi dans Speed Admin : V1 (par défaut) ou V2 (tournées de 1 à 5 commandes) ; un seul des deux tourne
  if (cfg.engine === 'v2') return runV2(env, { f, now, base, H, db, cfg, raw, ptOf, enc, dec });
  const query = async (coll, field, op, value, limit) => {
    const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit } }) });
    if (!r.ok) throw new Error('lecture impossible ' + coll);
    return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), _ut: x.document.updateTime, ...Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, dec(v)])) }));
  };
  // lectures limitées : commandes ouvertes / en cours, chauffeurs en ligne
  const orders = await query('orders', 'status', 'IN', [0, 1, 2], 200);
  if (!orders.some(o => o.status === 0)) return { open: 0 };
  // retard habituel de chaque restaurant concerné (appris par Speed Store)
  const rids = [...new Set(orders.filter(o => o.status === 0 && o.rid && !String(o.rid).startsWith('sample')).map(o => o.rid))].slice(0, 20), late = {};
  for (const r of rids) { try { const d = await db.get('restos/' + r); if (d && d.data.pLate != null) late[r] = +d.data.pLate; } catch (e) {} }
  orders.forEach(o => { if (o.rid && late[o.rid] != null) o.pLate = late[o.rid]; });
  const pos = await query('pos', 'on', 'EQUAL', true, 300);
  const drivers = pos.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, hd: p.hd, at: p.at, veh: p.veh || 0, svc: Array.isArray(p.svc) ? p.svc : null, online: true, active: orders.filter(o => o.pid === p.id && (o.status === 1 || o.status === 2)).map(o => o.id) }));
  const D = decide({ orders, drivers, pt: ptOf, cfg, now });
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, ''), day = new Date(now).toISOString().slice(0, 10);
  const writes = D.map(d => ({ update: { name: `${root}/dsim/${d.oid}`, fields: Object.fromEntries(Object.entries({ oid: d.oid, no: d.no, at: now, action: d.action, startAt: d.startAt, readyAt: d.readyAt, lead: d.lead, best: d.best, next: d.next, old: d.old, reasons: d.reasons, mode: 'sim' }).map(([k, v]) => [k, enc(v)])) },
    updateMask: { fieldPaths: ['oid', 'no', 'at', 'action', 'startAt', 'readyAt', 'lead', 'best', 'next', 'old', 'reasons', 'mode'] } }));
  // résultat réel (chauffeur qui a vraiment accepté) : enregistré une fois pour comparer les deux systèmes
  orders.filter(o => o.status >= 1 && o.pid && !seenActual.has(o.id)).slice(0, 50).forEach(o => { seenActual.add(o.id);
    writes.push({ update: { name: `${root}/dsim/${o.id}`, fields: { actual: enc(o.pid), acceptedAt: enc(now), grp: enc(o.grp || (o.disp && o.disp.grp) || '') } }, updateMask: { fieldPaths: ['actual', 'acceptedAt', 'grp'] } }); });
  writes.push({ update: { name: `${root}/dstat/${day}`, fields: { day: enc(day) } }, updateMask: { fieldPaths: ['day'] },
    updateTransforms: [{ fieldPath: 'runs', increment: { integerValue: '1' } }, { fieldPath: 'decisions', increment: { integerValue: String(D.length) } },
      { fieldPath: 'batches', increment: { integerValue: String(D.filter(d => d.best && d.best.kind === 'batch').length) } }] });
  // MODE RÉEL (verrouillé) : seulement si le propriétaire l'a autorisé (variable DISPATCH_LIVE = "1" sur le service ET mode « live »).
  // Le serveur propose la commande au chauffeur choisi (champ disp, comme aujourd'hui) ; le chauffeur accepte dans son appli.
  // Condition sur la version du document : jamais de proposition par-dessus une acceptation simultanée ; jamais 2 chauffeurs à la fois.
  let offers = 0;
  if (await isLive(env, raw)) {
    const byId = Object.fromEntries(orders.map(o => [o.id, o]));
    for (const d of D) {
      const o = byId[d.oid]; if (!o || d.action !== 'offer' || !d.best || o.pid || (o.disp && o.disp.until > now)) continue;
      const disp = { pid: d.best.pid, until: now + (cfg.offerSec || 30) * 1000, srv: 1, ...(d.best.kind === 'batch' ? { stack: 1, grp: d.best.with, sp: cfg.bonusPct || 50 } : {}) };
      writes.push({ update: { name: `${root}/orders/${o.id}`, fields: { disp: enc(disp), tried: enc(o.tried || []) } }, updateMask: { fieldPaths: ['disp', 'tried'] }, currentDocument: { updateTime: o._ut } });
      offers++;
    }
  }
  if (writes.length) { const r = await f(base + ':commit', { method: 'POST', headers: await H(), body: JSON.stringify({ writes }) }); if (!r.ok) throw new Error('écriture impossible ' + (await r.text()).slice(0, 200)); }
  return { open: D.length, writes: writes.length, offers };
}
