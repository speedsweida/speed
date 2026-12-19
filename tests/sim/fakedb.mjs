// Fausse base Firestore en mémoire (API REST : requêtes, lecture groupée, écritures conditionnelles, compteurs) : aucun réseau, aucune production.
const F = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
import { seal } from '../../workers/dispatch/guard.js';
export const KEY = 'cle-de-test', OWN = 'proprio'; globalThis.__SPEED_OWNER = globalThis.__SPEED_OWNER || OWN;
/** Réglage scellé comme par le serveur (enregistré par le propriétaire). */
export const signed = async c => { const d = { ...c, by: globalThis.__SPEED_OWNER }; return { ...d, sig: await seal({ CODE_KEY: KEY }, d) }; };
export const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: F(v) } } : { stringValue: v };
export const dec = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
export function fakeDb(seed = {}) {
  const M = new Map(), B = 'http://fake/v1/projects/p/databases/(default)/documents', cnt = { r: 0, w: 0 }, log = [], TX = new Map(); let ver = 1;
  const set = (p, d) => M.set(p, { d, v: 'v' + ver++ }), J = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) });
  Object.entries(seed).forEach(([p, d]) => set(p, d));
  const ok1 = (w, d) => { const x = dec(w.value), y = d[w.field.fieldPath]; return w.op === 'IN' ? x.includes(y) : w.op === 'GREATER_THAN' ? typeof y === 'number' && y > x : w.op === 'EQUAL' ? y === x : (() => { throw new Error('opérateur ' + w.op); })(); };
  const f = async (u, o = {}) => {
    u = String(u); if (u.includes('accounts:lookup')) return J({ users: [{ localId: JSON.parse(o.body).idToken }] });
    if (!u.startsWith(B)) throw new Error('réseau interdit ' + u);
    await new Promise(r => setTimeout(r, Math.random() * 2)); const pth = u.slice(B.length), b = o.body ? JSON.parse(o.body) : null;
    if (pth === ':runQuery') { const q = b.structuredQuery, W = q.where.compositeFilter ? q.where.compositeFilter.filters.map(x => x.fieldFilter) : [q.where.fieldFilter], C = q.from[0].collectionId + '/', S = q.select && q.select.fields.map(x => x.fieldPath);
      const L = [...M].filter(([p, e]) => p.startsWith(C) && W.every(w => ok1(w, e.d))).slice(0, q.limit); cnt.r += Math.max(1, L.length);
      return J(L.map(([p, e]) => ({ document: { name: 'projects/p/databases/(default)/documents/' + p, updateTime: e.v, fields: F(S ? Object.fromEntries(Object.entries(e.d).filter(([k]) => S.includes(k))) : e.d) } }))); }
    if (pth === ':beginTransaction') { const id = 't' + ver++; TX.set(id, new Map()); return J({ transaction: id }); } if (pth === ':rollback') { TX.delete(b.transaction); return J({}); }
    if (pth === ':batchGet') { cnt.r += b.documents.length; if (b.transaction) b.documents.forEach(n => { const p = n.split('/documents/')[1]; TX.get(b.transaction).set(p, (M.get(p) || {}).v); }); return J(b.documents.map(n => { const p = n.split('/documents/')[1], e = M.get(p); return e ? { found: { name: n, updateTime: e.v, fields: F(e.d) } } : { missing: n }; })); }
    if (pth === ':commit') { if (b.transaction) { const R = TX.get(b.transaction); TX.delete(b.transaction); if (!R || [...R].some(([p, v]) => (M.get(p) || {}).v !== v)) return J({ error: 'ABORTED' }, 409); } const nm = w => w.update.name.split('/documents/')[1];
      for (const w of b.writes) { const c = w.currentDocument, e = M.get(nm(w)); if (c && ((c.updateTime && (!e || e.v !== c.updateTime)) || (c.exists === false && e))) return J({ error: 'FAILED_PRECONDITION' }, 400); }
      for (const w of b.writes) { const p = nm(w), e = M.get(p), d = { ...(e ? e.d : {}) }, m = w.updateMask ? w.updateMask.fieldPaths : Object.keys(w.update.fields); cnt.w++; m.forEach(k => { d[k] = w.update.fields[k] ? dec(w.update.fields[k]) : undefined; });
        (w.updateTransforms || []).forEach(x => { const [a, c] = x.fieldPath.split('.'); if (c) d[a] = { ...(d[a] || {}), [c]: ((d[a] || {})[c] || 0) + dec(x.increment) }; else d[a] = (d[a] || 0) + dec(x.increment); });
        set(p, d); if (p.startsWith('orders/')) log.push({ p, keys: m, d }); } return J({ writeResults: b.writes.map(w => ({ updateTime: M.get(nm(w)).v })) }); }
    cnt.r++; const e = M.get(pth.slice(1).split('?')[0]); return e ? J({ fields: F(e.d), updateTime: e.v }) : J({}, 404); };
  return { f, M, B, cnt, log, set, get: p => (M.get(p) || {}).d, upd: (p, x) => set(p, { ...(M.get(p) || {}).d, ...x }) };
}
