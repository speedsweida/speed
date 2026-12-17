// Speed Fleet, côté serveur : les opérations qui touchent plusieurs fiches à la fois ou qui effacent quelque chose.
//  /f/veh    : ajouter, modifier ou retirer UN véhicule, sans jamais réécrire les autres (les champs inconnus sont gardés)
//  /f/leave  : un chauffeur quitte sa flotte, ou le propriétaire le retire : fiche, heures et position changent ensemble, ou rien ne change
//  /f/tidy   : déplace les données privées des anciennes fiches (compte propriétaire de Speed seulement)
//  /f/retire : retire une flotte (propriétaire de Speed) : ses comptes sont archivés AVANT, ses employés perdent l'accès dans la même opération
// Chaque écriture est conditionnée à la version exacte des fiches relues : si l'une a changé entre-temps, rien n'est écrit.
// Les valeurs sont copiées sous leur forme Firebase d'origine (types compris), jamais recalculées.
import { idt, gtoken, PROJECT } from '../security/core.js';
import { enc, dec } from '../push/push.js';
import { OWNER_UID } from '../../js/config.js';

export const PRO = ['exp', 'home', 'cashMax', 'chkAt', 'fleetCode'], GPS = ['lat', 'lon', 'gpsAt', 'hd'], FIN = ['exp', 'share', 'shares', 'hmax', 'contracts'];
const RULES = 'v30-2026-12-17', ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Égalité stricte de deux valeurs Firebase : même type, même contenu (l'ordre des clés ne compte pas, celui des listes si). */
export const same = (a, b) => canon(a) === canon(b);
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v === undefined ? null : v);

function db(env, f, H) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const call = async (p, b) => { const r = await f(base + p, { method: 'POST', headers: H, body: JSON.stringify(b) }), j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error('base ' + r.status); e.conflict = [400, 409, 412].includes(r.status); throw e; } return j; };
  const doc = d => ({ path: d.name.slice(d.name.indexOf('/documents/') + 11), raw: d.fields || {}, v: d.updateTime, get: k => d.fields && d.fields[k] !== undefined ? dec(d.fields[k]) : undefined });
  return {
    base, many: async paths => { const M = {}; if (paths.length) (await call(':batchGet', { documents: paths.map(p => `${root}/${p}`) })).forEach(x => { if (x.found) { const d = doc(x.found); M[d.path] = d; } }); return M; },
    query: async (coll, field, op, value, limit = 300) => (await call(':runQuery', { structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit } })).filter(x => x.document).map(x => doc(x.document)),
    commit: writes => call(':commit', { writes }),
    // champs remplacés (ou retirés s'ils sont absents de « raw ») ; d = fiche relue : l'écriture échoue si elle a changé depuis
    set: (path, raw, keys, d) => ({ update: { name: `${root}/${path}`, fields: raw }, updateMask: { fieldPaths: keys }, currentDocument: d ? { updateTime: d.v } : { exists: false } }),
    del: d => ({ delete: `${root}/${d.path}`, currentDocument: { updateTime: d.v } }) };
}
// nouvel essai si une fiche a été modifiée pendant l'opération : tout est relu et vérifié de nouveau
async function again(fn) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (!e.conflict || i >= 2) throw e; } } }
const live = (F, del) => !!F && !del && F.get('status') === 'approved';

/** Employé (droit demandé) ou propriétaire d'une flotte validée ; renvoie l'identifiant de la flotte. */
async function fleetOf(D, me, p) {
  const s = (await D.many(['fstaff/' + me]))['fstaff/' + me], own = !s, fl = own ? me : String(s.get('fleet') || ''); if (!ID.test(fl)) return null;
  if (!own && !(s.get('perms') || []).includes(p)) return null;
  const M = await D.many(['fleets/' + fl, 'deleted/' + fl]), F = M['fleets/' + fl]; return live(F, M['deleted/' + fl]) ? { fl, F, own } : null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
async function vehicle(D, me, b) {
  const txt = (v, n) => String(v === undefined || v === null ? '' : v).trim().slice(0, n), id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return [400, 'véhicule inconnu'];
  return again(async () => {
    const X = await fleetOf(D, me, 'vehicles'); if (!X) return [403, 'non autorisé'];
    const cur = X.F.raw.vehicles; if (cur && !cur.arrayValue) return [409, 'liste illisible : rien n’est modifié'];
    const L = (cur && cur.arrayValue.values) || [], idOf = v => v && v.mapValue && v.mapValue.fields && v.mapValue.fields.id ? dec(v.mapValue.fields.id) : null, n = L.findIndex(v => idOf(v) === id); let R;
    if (b.op === 'add') { if (n >= 0) return [200, { done: true }]; const plate = txt(b.plate, 20); if (!plate || L.length >= 300) return [400, 'plaque obligatoire']; const type = Number.isInteger(b.type) && b.type >= 0 && b.type < 20 ? b.type : 0; R = [...L, enc({ id, plate, model: txt(b.model, 40), type })]; }
    else if (n < 0) return [404, 'véhicule introuvable'];
    else if (b.op === 'del') R = L.filter((_, i) => i !== n);
    else if (b.op === 'set') { if (!['ins', 'reg'].includes(b.k) || !(b.v === '' || DATE.test(b.v))) return [400, 'valeur refusée']; R = L.map((v, i) => i !== n ? v : { mapValue: { fields: { ...v.mapValue.fields, [b.k]: enc(b.v) } } }); }
    else return [400, 'opération inconnue'];
    await D.commit([D.set('fleets/' + X.fl, { vehicles: { arrayValue: { values: R } } }, ['vehicles'], X.F)]); return [200, { done: true }];
  });
}

async function leave(D, me, b) {
  const pid = b.pid ? String(b.pid) : me; if (!ID.test(pid)) return [400, 'chauffeur inconnu'];
  return again(async () => {
    const M = await D.many(['pros', 'proswk', 'pos', 'fdsvc'].map(c => c + '/' + pid)), P = M['pros/' + pid]; if (!P) return [404, 'chauffeur introuvable'];
    const fl = String(P.get('fleet') || ''); if (pid !== me && fl !== me) return [403, 'non autorisé'];
    const W = []; if (fl) W.push(D.set(P.path, { fleet: enc(''), fleetName: enc(''), fleetVeh: enc('') }, ['fleet', 'fleetName', 'fleetVeh'], P));
    // heures et dernière position : gardées, mais plus rattachées à l'ancienne flotte
    for (const c of ['proswk', 'pos', 'fdsvc']) { const d = M[c + '/' + pid]; if (d && d.get('fleet')) W.push(D.set(d.path, { fleet: enc('') }, ['fleet'], d)); }
    if (W.length) await D.commit(W); return [200, { done: true }];
  });
}

const archive = (D, path, kind, d, K, now, me, why) => D.set(path, { kind: enc(kind), of: enc(d.path), why: enc(why), at: enc(now), by: enc(me), data: { mapValue: { fields: Object.fromEntries(K.filter(k => k in d.raw).map(k => [k, d.raw[k]])) } } }, ['kind', 'of', 'why', 'at', 'by', 'data'], null);
/** Une fiche : compare, copie, archive puis retire, dans une seule écriture. force : en cas de valeur différente, garde la plus récente (fiche privée) et archive l'ancienne. */
async function tidyOne(D, kind, id, now, me, force) {
  const src = kind + '/' + id, dst = (kind === 'pros' ? 'prosx/' : 'fleetx/') + id, wk = 'proswk/' + id, M = await D.many(kind === 'pros' ? [src, dst, wk] : [src, dst]), S = M[src]; if (!S) return { none: 1 };
  const K = (kind === 'pros' ? [...PRO, ...GPS, 'wk'] : FIN).filter(k => k in S.raw); if (!K.length) return { none: 1 };
  const X = M[dst], H = M[wk], own = K.filter(k => k !== 'wk' && !GPS.includes(k)), diff = own.filter(k => X && k in X.raw && !same(X.raw[k], S.raw[k]));
  if (K.includes('wk') && H && 'wk' in H.raw && !same(H.raw.wk, S.raw.wk)) diff.push('wk');
  if (diff.length && !force) return { diff };
  const copy = own.filter(k => !X || !(k in X.raw)), W = [archive(D, `privarch/${kind}_${id}_${now}`, kind, S, K, now, me, diff.length ? 'différences : ' + diff.join(', ') : 'déplacement')];
  if (copy.length) W.push(D.set(dst, Object.fromEntries(copy.map(k => [k, S.raw[k]])), copy, X));
  if (K.includes('wk') && !(H && 'wk' in H.raw)) W.push(D.set(wk, { wk: S.raw.wk, fleet: S.raw.fleet || enc('') }, ['wk', 'fleet'], H));
  W.push(D.set(src, kind === 'fleets' ? { px: enc(true) } : {}, kind === 'fleets' ? [...K, 'px'] : K, S)); // px : finances rangées, plus jamais écrites ici
  await D.commit(W); return { moved: 1 };
}
async function tidy(D, me, b, now) {
  if (b.kind === 'links') { // anciens rattachements : un chauffeur parti dont la position ou les heures restaient visibles par l'ancienne flotte
    let n = 0; for (const c of ['pos', 'proswk']) { const L = (await D.query(c, 'fleet', 'GREATER_THAN', '', 300)), P = await D.many(L.map(d => 'pros/' + d.path.split('/')[1])), W = L.filter(d => { const p = P['pros/' + d.path.split('/')[1]]; return String((p && p.get('fleet')) || '') !== d.get('fleet'); });
      for (const d of W) { try { await D.commit([D.set(d.path, { fleet: enc('') }, ['fleet'], d)]); n++; } catch (e) { if (!e.conflict) throw e; } } } // changée à l'instant par le chauffeur : elle est déjà à jour
    return [200, { links: n }];
  }
  if (!['pros', 'fleets'].includes(b.kind) || !Array.isArray(b.ids)) return [400, 'demande incomplète'];
  const out = { moved: 0, diff: [] }; for (const id of b.ids.filter(i => ID.test(String(i))).slice(0, 8)) { const r = await again(() => tidyOne(D, b.kind, String(id), now, me, b.force === true)); if (r.moved) out.moved++; if (r.diff) out.diff.push({ id, keys: r.diff }); }
  return [200, out];
}

async function retire(D, me, b, now) {
  const fl = String(b.id || ''); if (!ID.test(fl)) return [400, 'flotte inconnue'];
  return again(async () => {
    const M = await D.many(['fleets/' + fl, 'fleetx/' + fl, 'deleted/' + fl, 'fleetarch/' + fl]), F = M['fleets/' + fl], T = M['deleted/' + fl]; if (!F && T) return [200, { done: true }];
    const staff = await D.query('fstaff', 'fleet', 'EQUAL', fl), inv = (await D.query('fsinv', 'fleet', 'EQUAL', fl)).filter(i => i.get('used') !== true), codes = await D.query('fleetcodes', 'fleet', 'EQUAL', fl), W = [];
    // archive complète, sous sa forme d'origine ; la fiche fleetx (finances) n'est jamais effacée
    if (F && !M['fleetarch/' + fl]) W.push(D.set('fleetarch/' + fl, { fleet: { mapValue: { fields: F.raw } }, fin: { mapValue: { fields: (M['fleetx/' + fl] || { raw: {} }).raw } }, staff: enc(staff.map(s => ({ id: s.path.split('/')[1], name: String(s.get('name') || ''), perms: s.get('perms') || [] }))), at: enc(now), by: enc(me) }, ['fleet', 'fin', 'staff', 'at', 'by'], null));
    W.push(D.set('deleted/' + fl, { at: enc(now), by: enc(me) }, ['at', 'by'], T)); [...staff, ...inv, ...codes].forEach(d => W.push(D.del(d))); if (F) W.push(D.del(F));
    if (W.length > 450) return [409, 'trop d’employés : retirez-les d’abord']; await D.commit(W); return [200, { done: true }];
  });
}

export async function fleetManage(env, deps, tok, p, b = {}) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const D = db(env, f, { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' }), me = u.localId, now = deps.now || Date.now();
  if (p === '/f/veh') return vehicle(D, me, b);
  if (p === '/f/leave') return leave(D, me, b);
  if (!['/f/tidy', '/f/retire'].includes(p)) return [404, 'inconnu'];
  const A = (await D.many(['admins/' + me]))['admins/' + me]; if (me !== (globalThis.__SPEED_OWNER || OWNER_UID) || !A || A.get('role') !== 'owner' || A.get('active') === false) return [403, 'réservé au propriétaire'];
  if (p === '/f/retire') return retire(D, me, b, now);
  // les anciennes règles ne laissent pas lire les fiches privées : rien n'est déplacé avant que v30 soit réellement en ligne (vérifié avec le compte du propriétaire)
  const r = await f(`${D.base}/rulesv/${RULES}`, { headers: { Authorization: 'Bearer ' + tok } }); if (r.status === 403 || r.status === 401) return [409, 'publiez d’abord les règles v30'];
  if (!r.ok && r.status !== 404) return [503, 'vérification des règles impossible'];
  return tidy(D, me, b, now);
}
