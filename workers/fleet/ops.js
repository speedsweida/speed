// Speed Fleet : vue de travail d'un EMPLOYÉ de flotte qui n'a pas le droit « Comptes et rapports ».
// Firebase rend toujours un document entier : une fiche flotte (parts, contrats, dépenses) ou une commande (prix, commission, client) ne peut
// donc pas être montrée « en partie ». Ce service vérifie le compte, lit la base et ne renvoie que la liste de champs ci-dessous, jamais un montant,
// un nom ou un numéro de client, une adresse précise, ni les données d'une autre flotte.
// Seule écriture : { veh: { op, v } } — UN véhicule ajouté, retiré ou modifié par un employé « Véhicules », sur la fiche relue (précondition Firebase).
// Les règles Firebase v30 refusent à ces employés la lecture directe des documents d'origine.
import { PLD } from '../../js/places.js';
import { idt, gtoken, PROJECT } from '../security/core.js';
import { dec } from '../push/push.js';
import { vehApply } from '../../js/priv.js';

const VIL = new Set(PLD.map(p => p[0])); // villages du catalogue seulement
const V = ['id', 'plate', 'model', 'type', 'ins', 'reg'], O = ['fleet', 'pid', 'status', 'service', 'from', 'to', 'km', 'createdAt', 'doneAt'];
const okv = x => typeof x === 'number' ? Number.isFinite(x) : typeof x === 'boolean' || (typeof x === 'string' && x.length <= 80); // valeurs simples et courtes : jamais un objet ni un long texte
const pick = (o, K) => Object.fromEntries(K.filter(k => okv(o[k])).map(k => [k, o[k]]));
const place = (o, K) => Object.fromEntries(K.filter(k => VIL.has(o[k])).map(k => [k, o[k]])); // identifiant de village, jamais une adresse
export const opsFleet = (id, f) => ({ id, name: String(f.name || ''), status: f.status || '', vehicles: (Array.isArray(f.vehicles) ? f.vehicles : []).map(v => pick(v || {}, V)) });
export const opsOrder = o => ({ ...pick(o, ['id', 'fleet', 'pid', 'status', 'service', 'createdAt', 'doneAt']), km: typeof o.km === 'number' ? o.km : 0, ...([1, 2].includes(o.status) ? place(o, ['from', 'to']) : {}) }); // trajet : seulement pendant la course, et au village près

/** POST /f/ops { full, ids } : full = toutes les courses de la flotte ; sinon les courses en cours et celles demandées (ids, 30 au plus). */
export async function fleetOps(env, deps, tok, b = {}) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, ''), H = { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' };
  const obj = d => ({ ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)])), id: d.name.split('/').pop() });
  const many = async (paths, mask) => { const r = await f(base + ':batchGet', { method: 'POST', headers: H, body: JSON.stringify({ documents: paths.map(p => `${root}/${p}`), ...(mask ? { mask: { fieldPaths: mask } } : {}) }) }); if (!r.ok) throw new Error('lecture ' + r.status); const M = {}; (await r.json()).forEach(x => { if (x.found) M[x.found.name.slice(root.length + 1)] = obj(x.found); }); return M; };
  const query = async (F, limit) => { const r = await f(base + ':runQuery', { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'orders' }], where: { compositeFilter: { op: 'AND', filters: F.map(([p, op, value]) => ({ fieldFilter: { field: { fieldPath: p }, op, value } })) } }, select: { fields: O.map(fieldPath => ({ fieldPath })) }, limit } }) }); if (!r.ok) throw new Error('lecture ' + r.status); return (await r.json()).filter(x => x.document).map(x => obj(x.document)); };
  const me = u.localId, s = (await many(['fstaff/' + me]))['fstaff/' + me], fl = s && typeof s.fleet === 'string' ? s.fleet : '', perms = s && Array.isArray(s.perms) ? s.perms : [];
  if (!fl || !perms.some(p => ['drivers', 'map', 'vehicles', 'accounts'].includes(p))) return [403, 'non autorisé'];
  const M = await many(['fleets/' + fl, 'deleted/' + fl]), F = M['fleets/' + fl]; if (!F || M['deleted/' + fl]) return [403, 'non autorisé'];
  // flotte suspendue : l'employé apprend seulement qu'elle l'est ; ni nom, ni véhicules, ni droits, ni courses
  if (F.status !== 'approved') return b.veh ? [403, 'flotte suspendue'] : [200, { fleet: { id: fl, name: '', status: String(F.status || ''), vehicles: [] }, perms: [], at: Date.now(), full: true, orders: [] }];
  const eq = { stringValue: fl }, out = { fleet: opsFleet(fl, F), perms, at: Date.now() };
  if (b.veh) return perms.includes('vehicles') ? vehWrite(f, base, root, H, fl, b.veh, me) : [403, 'non autorisé'];
  if (b.full) return [200, { ...out, full: true, orders: (await query([['fleet', 'EQUAL', eq]], 1500)).map(opsOrder) }];
  const L = await query([['fleet', 'EQUAL', eq], ['status', 'IN', { arrayValue: { values: [{ integerValue: '1' }, { integerValue: '2' }] } }]], 300), have = new Set(L.map(o => o.id));
  const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [])].filter(i => /^[A-Za-z0-9_-]{1,64}$/.test(String(i)) && !have.has(i)).slice(0, 30);
  if (ids.length) Object.values(await many(ids.map(i => 'orders/' + i), O)).forEach(o => { if (o.fleet === fl) L.push(o); }); // une commande d'une autre flotte n'est jamais renvoyée
  return [200, { ...out, orders: L.map(opsOrder) }];
}

/** écriture ciblée : un seul véhicule changé, types Firebase des autres véhicules conservés. Droits de l'employé, flotte et marque de suppression sont relus
 *  et verrouillés dans la MÊME transaction que l'écriture : un droit retiré entre-temps fait échouer l'écriture, qui recommence et est alors refusée. */
async function vehWrite(f, base, root, H, fl, w, me) {
  const v = (w && w.v) || {}, id = String(v.id || ''); if (!['add', 'del', 'set'].includes(w.op) || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return [400, 'demande invalide'];
  const S = (x, n) => String(x ?? '').trim().slice(0, n), date = x => /^(\d{4}-\d{2}-\d{2})?$/.test(String(x)), n = { id };
  if (w.op === 'add') { Object.assign(n, { plate: S(v.plate, 20), model: S(v.model, 40), type: Math.max(0, Math.min(9, Math.trunc(+v.type) || 0)) }); if (!n.plate) return [400, 'plaque manquante']; }
  if (w.op === 'set') { for (const k of ['ins', 'reg']) if (k in v) { if (!date(v[k])) return [400, 'date invalide']; n[k] = String(v[k]); } if (Object.keys(n).length < 2) return [400, 'demande invalide']; }
  const en = x => typeof x === 'number' ? { integerValue: String(x) } : { stringValue: x };
  for (let i = 0; i < 4; i++) {
    const post = (p, b) => f(base + p, { method: 'POST', headers: H, body: JSON.stringify(b) }), T = await post(':beginTransaction', { options: { readWrite: {} } }); if (!T.ok) throw new Error('transaction ' + T.status); const transaction = (await T.json()).transaction;
    const r = await post(':batchGet', { documents: ['fleets/' + fl, 'fstaff/' + me, 'deleted/' + fl].map(p => `${root}/${p}`), transaction }); if (!r.ok) { if (r.status === 409) continue; throw new Error('lecture ' + r.status); }
    const M = {}; (await r.json()).forEach(x => { if (x.found) M[x.found.name.slice(root.length + 1)] = x.found; }); const d = M['fleets/' + fl], s = M['fstaff/' + me] && Object.fromEntries(Object.entries(M['fstaff/' + me].fields || {}).map(([k, v]) => [k, dec(v)])), end = async x => { await post(':rollback', { transaction }).catch(() => {}); return x; };
    if (!s || s.fleet !== fl || !(s.perms || []).includes('vehicles') || M['deleted/' + fl] || !d) return end([403, 'non autorisé']);
    if (((d.fields || {}).status || {}).stringValue !== 'approved') return end([403, 'flotte suspendue']);
    const raw = (((d.fields || {}).vehicles || {}).arrayValue || {}).values || [], L = raw.map((x, k) => ({ id: (((x.mapValue || {}).fields || {}).id || {}).stringValue, k })); let N;
    try { N = vehApply(L, w.op, w.op === 'del' ? { id } : { ...n, nv: 1 }); } catch (e) { return end([409, e.message]); }
    const F = Object.fromEntries(Object.entries(n).map(([k, x]) => [k, en(x)])), values = N.map(x => x.k === undefined ? { mapValue: { fields: F } } : x.nv ? { mapValue: { fields: { ...raw[x.k].mapValue.fields, ...F } } } : raw[x.k]);
    const c = await f(base + ':commit', { method: 'POST', headers: H, body: JSON.stringify({ transaction, writes: [{ update: { name: `${root}/fleets/${fl}`, fields: { vehicles: { arrayValue: { values } } } }, updateMask: { fieldPaths: ['vehicles'] }, currentDocument: { updateTime: d.updateTime } }] }) });
    if (c.ok) return [200, { done: true }]; if (![400, 409, 412].includes(c.status)) throw new Error('écriture ' + c.status);
  }
  return [409, 'réessayez'];
}
