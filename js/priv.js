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
/** Opération faite par le serveur en une seule écriture (workers/fleet/manage.js) : tout change, ou rien. Une erreur est toujours signalée. */
export async function srv(st, url, p, b) {
  const c = new AbortController(), T = setTimeout(() => c.abort(), 20000);
  try { const r = await fetch(url + p, { method: 'POST', signal: c.signal, headers: { Authorization: 'Bearer ' + await st.token(), 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }), j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.err || 'http ' + r.status); return j; } finally { clearTimeout(T); }
}
/** quitter une flotte : fiche, heures et position ensemble, pour que l'ancienne flotte ne suive plus jamais ce chauffeur */
export const leaveFleet = (st, uid, url, mine) => st.mode === 'firebase' ? srv(st, url, '/f/leave', mine ? {} : { pid: uid }) : st.batch([['pros', uid, { fleet: '', fleetName: '', fleetVeh: '' }]]);
/** Finances d'une flotte : fn(valeurs actuelles) → champs à remplacer. Relu au moment d'écrire : deux personnes qui notent une dépense en même temps ne
 *  s'effacent jamais l'une l'autre. Règles v29 encore en ligne : ancien emplacement, sauf si les finances ont déjà été rangées (px) : alors on refuse. */
export async function putFin(st, uid, fn) {
  let old = true; try { await st.get('fleetx', uid); old = false; } catch (e) { if (!denied(e)) throw e; }
  return st.mutate(old ? [['fleets', uid]] : [['fleetx', uid], ['fleets', uid]], ([a, b]) => { if (old && a && a.px) throw new Error('finances rangées : lecture refusée'); return fn({ ...pick(b || {}, FIN), ...pick(a || {}, FIN) }); });
}
/** Ce qui reste à l'ancien emplacement d'une fiche : { dst, data, keys } ; valeurs copiées telles quelles, jamais recalculées. */
export function left(kind, d, x) {
  const K = (kind === 'pros' ? PRO : FIN).filter(k => k in d); const out = []; x = x || {};
  if (K.length) out.push({ dst: kind === 'pros' ? 'prosx' : 'fleetx', keys: K, data: pick(d, K.filter(k => !(k in x) && !['lat', 'lon', 'gpsAt', 'hd'].includes(k))) });
  if (kind === 'pros' && 'wk' in d) out.push({ dst: 'proswk', keys: ['wk'], data: { wk: d.wk, fleet: d.fleet || '' }, keep: true });
  return out;
}
/** Rangement des anciennes fiches, demandé par le propriétaire dans Speed Admin ; fait par le serveur, fiche par fiche (comparaison, copie, archive, puis retrait).
 *  Renvoie les fiches où l'ancienne et la nouvelle valeur diffèrent : elles ne sont pas touchées. */
export async function tidy(st, url, kind, list, force) {
  const ids = list.filter(d => left(kind, d).length).map(d => d.id), diff = []; let moved = 0;
  for (let i = 0; i < ids.length; i += 8) { const r = await srv(st, url, '/f/tidy', { kind, ids: ids.slice(i, i + 8), ...(force ? { force: true } : {}) }); moved += r.moved; diff.push(...r.diff); }
  return { moved, diff };
}
