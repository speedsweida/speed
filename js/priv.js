// Données privées séparées des fiches lisibles par les autres comptes (Firebase rend toujours un document entier).
//  pros/{uid}    : ce dont l'attribution et le client ont besoin (nom, photo, véhicule, service, rayon, position approchée, en ligne)
//  prosx/{uid}   : privé — dates des documents, village du domicile, limite d'espèces, date du contrôle selfie, code de flotte : le chauffeur et l'équipe Speed autorisée
//  proswk/{uid}  : heures de travail — le chauffeur, sa flotte (propriétaire, « Chauffeurs », « Comptes ») et l'équipe Speed autorisée
//  fleetx/{uid}  : finances d'une flotte — propriétaire, employés « Comptes », équipe Speed « Finances »
// Avant la publication des règles v30, ces documents sont refusés : l'appli garde alors l'ancien emplacement. Aucune coupure entre les deux.
export const PRO = ['exp', 'home', 'cashMax', 'chkAt', 'fleetCode', 'lat', 'lon', 'gpsAt', 'hd'], FIN = ['exp', 'share', 'shares', 'hmax', 'contracts'];
const denied = e => /permission|insufficient/i.test(String((e && (e.code || e.message)) || e));
const pick = (o, K) => Object.fromEntries(K.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const drop = o => { if (!o) return {}; const { id, ...r } = o; return r; };
/** fiche + partie privée (la partie privée l'emporte ; ancien emplacement lu tant qu'il n'est pas vidé) */
export const join = (a, b) => a ? { ...a, ...drop(b) } : a;
export const putPriv = (st, uid, d) => st.put('prosx', uid, d, 'set').catch(e => { if (!denied(e)) throw e; return st.put('pros', uid, d, true); });
export const putHours = (st, uid, fleet, wk) => st.put('proswk', uid, { fleet: fleet || '', wk }).catch(e => { if (!denied(e)) throw e; return st.put('pros', uid, { wk }, true); });
/** rejoindre une flotte : le code reste privé ; les règles le vérifient dans la même écriture */
export const joinFleet = (st, uid, fleet, fleetName, fleetCode) => st.batch([['prosx', uid, { fleetCode }], ['pros', uid, { fleet, fleetName }]]).catch(e => { if (!denied(e)) throw e; return st.put('pros', uid, { fleet, fleetName, fleetCode }, true); });
/** quitter une flotte (ou en être retiré) : affiliation, position GPS et heures retirées à la flotte dans UNE opération ; les heures restent au chauffeur */
export const leaveFleet = (st, uid, me) => { const p = { fleet: '', fleetName: '', fleetVeh: '' };
  return st.batch([['pros', uid, p], ['pos', uid, { fleet: '' }], ['proswk', uid, { fleet: '' }]]).catch(e => { if (!denied(e)) throw e; return me ? st.batch([['pros', uid, p], ['pos', uid, { fleet: '' }]]) : st.put('pros', uid, p, true); }); };
/** finances d'une flotte : champs remplacés en entier (une clé retirée d'une liste l'est vraiment) */
//  fn(comptes actuels, relus au moment d'écrire) → champs à changer : deux personnes qui notent en même temps ne s'effacent jamais
export async function putFin(st, uid, fn) {
  let old = false; try { await st.get('fleetx', uid); } catch (e) { if (!denied(e)) throw e; old = true; }
  return st.txn(old ? [['fleets', uid]] : [['fleetx', uid], ['fleets', uid]], ([a, b]) => { const d = fn({ ...pick(b || {}, FIN), ...pick(a || {}, FIN) }); return [old ? ['fleets', uid, d, true] : ['fleetx', uid, d, !!a]]; });
}
// ---------- rangement des anciennes fiches (Speed Admin, propriétaire, règles v30 en ligne) ----------
// Une transaction par fiche : source, destinations et archive relues au moment d'écrire ; tout passe, ou rien ne change. Recommencer ne change rien.
//  migr/{fiche} : valeurs d'origine (propriétaire seul), jamais effacées · privstate/{pros|fleets} : « done » quand plus aucune ancienne fiche ne reste
export const DEL = Symbol('del'), POSK = ['lat', 'lon', 'gpsAt', 'hd'];
const norm = v => Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, norm(v[k])])) : v;
export const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
const KEYS = { pros: [...PRO, 'wk'], fleets: FIN }, VEHK = ['id', 'plate', 'model', 'type', 'ins', 'reg'];
/** détail de véhicule qui n'est pas un champ de travail connu (un prix, par exemple) : la liste des flottes reste alors fermée à l'équipe sans « Finances » */
export const odd = d => (Array.isArray(d.vehicles) ? d.vehicles : []).flatMap(v => Object.keys(v || {}).filter(k => !VEHK.includes(k)).map(k => `fleets/${d.id}.vehicles[${(v && v.id) || '?'}].${k}`));
/** champs privés encore à l'ancien emplacement */
export const left = (kind, d) => KEYS[kind].filter(k => k in d);
/** Calcul pur d'un rangement. D : documents lus [source, destination, (heures, position)], A : archive. Renvoie les écritures, ou les divergences (rien n'est alors écrit). */
export function plan(kind, id, D, A, o = {}) {
  const src = D[0], K = src ? left(kind, src) : [], at = o.at || Date.now(); const stale = x => kind === 'pros' && src && x && x.fleet && x.fleet !== (src.fleet || ''); // position ou heures encore rattachées à une flotte quittée
  if (!K.length && !stale(D[3]) && !stale(D[2])) return { ops: [], bad: [] };
  const ops = [], bad = [], put = (c, to, want) => { const x = {}; Object.entries(want).forEach(([k, v]) => { if (!to || !(k in to)) x[k] = v; else if (!same(to[k], v)) bad.push(`${c}/${id}.${k}`); }); if (Object.keys(x).length) ops.push([c, id, x]); };
  put(kind === 'pros' ? 'prosx' : 'fleetx', D[1], pick(src, K.filter(k => k !== 'wk' && !POSK.includes(k))));
  if (K.includes('wk')) { // heures : minutes cumulées par jour, la plus grande valeur est la plus récente
    const a = src.wk || {}, b = (D[2] && D[2].wk) || {}, wk = { ...b }; Object.keys(a).forEach(k => { if (!(k in b) || +a[k] > +b[k]) wk[k] = a[k]; });
    if (!D[2] || !same(wk, b)) ops.push(['proswk', id, { wk, ...(D[2] && 'fleet' in D[2] ? {} : { fleet: src.fleet || '' }) }]); }
  if (stale(D[3])) ops.push(['pos', id, { fleet: '' }]);
  if (stale(D[2])) { const w = ops.find(x => x[0] === 'proswk'); if (w) w[2].fleet = ''; else ops.push(['proswk', id, { fleet: '' }]); } // heures gardées, plus visibles par l'ancienne flotte
  // valeur déjà présente ET différente à destination : rien n'est effacé ; le propriétaire confirme (keep) : la plus récente (destination) reste, l'ancienne est archivée
  if (bad.length && !o.keep) return { ops: [], bad };
  if (K.length) { ops.push(['migr', kind + '_' + id, { kind, id, hist: [...((A && A.hist) || []), { at, from: pick(src, K), ...(bad.length ? { diff: bad } : {}) }] }], [kind, id, Object.fromEntries(K.map(k => [k, DEL])), true]); }
  return { ops, bad };
}
// liste complète lue sur le SERVEUR : sans Internet, erreur — jamais la mémoire du téléphone, qui peut être vide ou incomplète
const all = async (st, c) => { const L = []; let after = null; for (;;) { const p = await st.pageId(c, [], 200, after, true); L.push(...p); if (p.length < 200) return L; after = p[p.length - 1].id; } };
/** Range toutes les fiches (inventaire complet, sans limite), puis relit la base : « done » n'est posé que s'il ne reste rien. Renvoie { n, bad, rest }. */
/** repère de privstate : change à chaque retour arrière et à chaque fiche qu'il recopie. Un rangement qui finit pendant ce temps ne peut donc pas être marqué « terminé ». */
const mark = async (st, kind) => { let m; await st.txn([['privstate', kind]], ([p]) => { m = [(p && p.gen) || 0, (p && !p.done && p.n) || 0].join(); return []; }); return m; };
const stop = () => { throw new Error('opération inverse en cours : recommencez'); };
export async function tidy(st, kind, o = {}) {
  const r = { n: 0, bad: [], rest: 0 }, dst = id => kind === 'pros' ? [['pros', id], ['prosx', id], ['proswk', id], ['pos', id]] : [['fleets', id], ['fleetx', id]];
  const L0 = await all(st, kind);
  for (const d of L0) { if (kind === 'fleets' && !left(kind, d).length) continue;
    await st.txn([...dst(d.id), ['migr', kind + '_' + d.id]], D => { const p = plan(kind, d.id, D.slice(0, -1), D[D.length - 1], o); if (p.bad.length && !o.keep) r.bad.push(...p.bad); else if (p.ops.length) r.n++; return p.ops; }); }
  const m1 = await mark(st, kind), L1 = await all(st, kind), ids = new Set(L1.map(d => d.id)); r.rest = L1.filter(d => left(kind, d).length).length;
  for (const d of L0) if (!ids.has(d.id) && await st.get(kind, d.id)) throw new Error('liste incomplète : à refaire'); // une fiche a pu être supprimée entre-temps, jamais oubliée
  if (kind === 'fleets') { const x = L1.flatMap(odd); if (x.length) { r.bad.push(...x); r.rest += L1.filter(d => odd(d).length && !left(kind, d).length).length; } }
  if (!r.rest) await st.txn([['privstate', kind]], ([p]) => { if ([(p && p.gen) || 0, (p && !p.done && p.n) || 0].join() !== m1) stop(); return [['privstate', kind, { done: true, at: Date.now(), n: r.n, gen: (p && p.gen) || 0 }]]; });
  return r;
}
/** Retour arrière après rangement, pour une ancienne version du site : les finances ACTUELLES (pas celles d'avant) sont recopiées dans « fleets ».
 *  Les règles v30 restent en ligne : même recopiées, elles ne sont lisibles que par le propriétaire de la flotte, ses employés « Comptes » et l'équipe « Finances ».
 *  Les données privées des chauffeurs ne sont jamais recopiées dans la fiche publique. Rien n'est effacé ; un nouveau rangement reste possible. */
export async function untidy(st) {
  let n = 0, gen = 0; await st.txn([['privstate', 'fleets']], ([p]) => { gen = ((p && p.gen) || 0) + 1; return [['privstate', 'fleets', { done: false, at: Date.now(), n: 0, gen }]]; });
  for (const m of (await all(st, 'fleetx'))) await st.txn([['fleets', m.id], ['fleetx', m.id], ['migr', 'fleets_' + m.id], ['privstate', 'fleets']], ([f, x, a, p]) => { if (!p || p.done || p.gen !== gen) stop(); if (!f || !x) return []; const now = pick(x, FIN), was = pick(f, FIN); if (!Object.keys(now).length || same(now, was)) return []; n++;
    return [['privstate', 'fleets', { ...p, n: (p.n || 0) + 1 }], ...(a ? [] : [['migr', 'fleets_' + m.id, { kind: 'fleets', id: m.id, hist: [{ at: Date.now(), from: was }] }]]), ['fleets', m.id, now, true]]; });
  return n;
}
/** Suppression d'une flotte par le propriétaire : fiche complète archivée (véhicules, contrats, finances), marque définitive et suppression, en une opération. « fleetx », commandes et journal ne sont pas touchés.
 *  Dans la même opération : accès de ses employés, codes et invitations non utilisées retirés (repris de #77) ; la liste des employés reste dans l'archive. */
export async function retireFleet(st, uid, by) {
  const q = c => st.query(c, [['fleet', '==', uid]], 150), [E, C, I] = [await q('fstaff'), await q('fleetcodes'), (await q('fsinv')).filter(x => !x.used)], X = [...E.map(x => ['fstaff', x.id]), ...C.map(x => ['fleetcodes', x.id]), ...I.map(x => ['fsinv', x.id])];
  return st.txn([['fleets', uid], ['deleted', uid]], ([f, d]) => f ? [['fleetarch', uid, { at: Date.now(), by, f, staff: E.map(x => ({ id: x.id, name: x.name || '', perms: x.perms || [] })), codes: C.map(x => x.id) }], ['deleted', uid, { ...(d || {}), at: Date.now(), by, fleetRetired: true }], ['fleets', uid, DEL], ...X.map(([c, i]) => [c, i, DEL])] : []);
}
/** un véhicule ajouté, retiré ou modifié dans la liste relue : les autres gardent tous leurs champs, même inconnus */
export function vehApply(list, op, v) {
  const L = Array.isArray(list) ? list : [], i = L.findIndex(x => x && x.id === v.id);
  if (op === 'add') { if (i >= 0) return L; if (L.length >= 500) throw new Error('limite'); return [...L, v]; }
  if (op === 'del') return L.filter((x, n) => n !== i);
  if (i < 0) throw new Error('véhicule absent'); return L.map((x, n) => n === i ? { ...x, ...v } : x);
}
