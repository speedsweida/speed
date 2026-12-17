// Speed Fleet : vue de travail d'un EMPLOYÉ de flotte qui n'a pas le droit « Comptes et rapports ».
// Firebase rend toujours un document entier : une fiche flotte (parts, contrats, dépenses) ou une commande (prix, commission, client) ne peut
// donc pas être montrée « en partie ». Ce service vérifie le compte, lit la base et ne renvoie que la liste de champs ci-dessous, jamais un montant,
// un nom ou un numéro de client, une adresse précise, ni les données d'une autre flotte. Rien n'est écrit, copié ni déplacé dans la base.
// Les règles Firebase v30 refusent à ces employés la lecture directe des documents d'origine.
import { idt, gtoken, PROJECT } from '../security/core.js';
import { dec } from '../push/push.js';
import { PLD } from '../../js/places.js';

const PL = new Set(PLD.map(x => x[0])), str = (v, n = 60) => typeof v === 'string' ? v.slice(0, n) : '', num = v => typeof v === 'number' && Number.isFinite(v) ? v : 0, date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '', word = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v) ? v : '';
// chaque champ est contrôlé (type et contenu), pas seulement son nom : un texte libre ou un objet inattendu n'est jamais renvoyé
const veh = v => ({ id: word(v.id), plate: str(v.plate, 20), model: str(v.model, 40), type: num(v.type), ...(date(v.ins) ? { ins: v.ins } : {}), ...(date(v.reg) ? { reg: v.reg } : {}) });
const O = ['fleet', 'pid', 'status', 'service', 'from', 'to', 'km', 'createdAt', 'doneAt'];
export const opsFleet = (id, f) => ({ id, name: str(f.name, 80), status: word(f.status), vehicles: (Array.isArray(f.vehicles) ? f.vehicles : []).map(v => veh(v || {})).filter(v => v.id) });
export const opsOrder = o => ({ id: word(o.id), fleet: word(o.fleet), pid: word(o.pid), status: num(o.status), service: word(o.service), createdAt: num(o.createdAt), doneAt: num(o.doneAt), km: num(o.km), ...([1, 2].includes(o.status) ? { from: PL.has(o.from) ? o.from : '', to: PL.has(o.to) ? o.to : '' } : {}) }); // trajet : seulement pendant la course, et au village près (villages du catalogue)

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
  const eq = { stringValue: fl }, out = { fleet: opsFleet(fl, F), perms, at: Date.now() }; if (F.status !== 'approved') return [200, { fleet: { ...out.fleet, vehicles: [] }, perms, at: out.at, full: true, off: true, orders: [] }]; // flotte suspendue : réponse complète et vide, l'appli efface tout ce qu'elle gardait
  if (b.full) { const L = (await query([['fleet', 'EQUAL', eq]], 1500)).map(opsOrder); return [200, { ...out, full: true, cut: L.length === 1500, orders: L }]; }
  const L = await query([['fleet', 'EQUAL', eq], ['status', 'IN', { arrayValue: { values: [{ integerValue: '1' }, { integerValue: '2' }] } }]], 300), have = new Set(L.map(o => o.id));
  const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [])].filter(i => /^[A-Za-z0-9_-]{1,64}$/.test(String(i)) && !have.has(i)).slice(0, 30);
  if (ids.length) Object.values(await many(ids.map(i => 'orders/' + i), O)).forEach(o => { if (o.fleet === fl) L.push(o); }); // une commande d'une autre flotte n'est jamais renvoyée
  return [200, { ...out, orders: L.map(opsOrder) }];
}
