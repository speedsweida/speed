// Speed Fleet : vue de travail d'un EMPLOYÉ de flotte qui n'a pas le droit « Comptes et rapports ».
// Firebase rend toujours un document entier : une fiche flotte (parts, contrats, dépenses) ou une commande (prix, commission, client) ne peut
// donc pas être montrée « en partie ». Ce service vérifie le compte, lit la base et ne renvoie que la liste de champs ci-dessous, jamais un montant,
// un nom ou un numéro de client, une adresse précise, ni les données d'une autre flotte. Rien n'est écrit, copié ni déplacé dans la base.
// Les règles Firebase v30 refusent à ces employés la lecture directe des documents d'origine.
import { idt, gtoken, PROJECT } from '../security/core.js';
import { dec } from '../push/push.js';

const V = ['id', 'plate', 'model', 'type', 'ins', 'reg'], O = ['fleet', 'pid', 'status', 'service', 'from', 'to', 'km', 'createdAt', 'doneAt'];
const pick = (o, K) => Object.fromEntries(K.filter(k => ['string', 'number', 'boolean'].includes(typeof o[k])).map(k => [k, o[k]]));
export const opsFleet = (id, f) => ({ id, name: String(f.name || ''), status: f.status || '', vehicles: (Array.isArray(f.vehicles) ? f.vehicles : []).map(v => pick(v || {}, V)) });
export const opsOrder = o => ({ ...pick(o, ['id', 'fleet', 'pid', 'status', 'service', 'createdAt', 'doneAt']), km: typeof o.km === 'number' ? o.km : 0, ...([1, 2].includes(o.status) ? pick(o, ['from', 'to']) : {}) }); // trajet : seulement pendant la course, et au village près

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
  const eq = { stringValue: fl }, out = { fleet: opsFleet(fl, F), perms, at: Date.now() }; if (F.status !== 'approved') return [200, { ...out, orders: [] }];
  if (b.full) return [200, { ...out, full: true, orders: (await query([['fleet', 'EQUAL', eq]], 1500)).map(opsOrder) }];
  const L = await query([['fleet', 'EQUAL', eq], ['status', 'IN', { arrayValue: { values: [{ integerValue: '1' }, { integerValue: '2' }] } }]], 300), have = new Set(L.map(o => o.id));
  const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [])].filter(i => /^[A-Za-z0-9_-]{1,64}$/.test(String(i)) && !have.has(i)).slice(0, 30);
  if (ids.length) Object.values(await many(ids.map(i => 'orders/' + i), O)).forEach(o => { if (o.fleet === fl) L.push(o); }); // une commande d'une autre flotte n'est jamais renvoyée
  return [200, { ...out, orders: L.map(opsOrder) }];
}
