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
export const leaveFleet = async (st, uid, me) => { await st.put('pros', uid, { fleet: '', fleetName: '', fleetVeh: '' }, true); await st.put('proswk', uid, { fleet: '' }, me ? 'set' : true).catch(() => {}); };
/** finances d'une flotte : champs remplacés en entier (une clé retirée d'une liste l'est vraiment) */
export async function putFin(st, uid, d) {
  let cur; try { cur = await st.get('fleetx', uid); } catch (e) { if (!denied(e)) throw e; return st.put('fleets', uid, d, true); }
  return cur ? st.put('fleetx', uid, d, true) : st.put('fleetx', uid, d);
}
/** Ce qui reste à l'ancien emplacement d'une fiche : { dst, data, keys } ; valeurs copiées telles quelles, jamais recalculées. */
export function left(kind, d, x) {
  const K = (kind === 'pros' ? PRO : FIN).filter(k => k in d); const out = []; x = x || {};
  if (K.length) out.push({ dst: kind === 'pros' ? 'prosx' : 'fleetx', keys: K, data: pick(d, K.filter(k => !(k in x) && !['lat', 'lon', 'gpsAt', 'hd'].includes(k))) });
  if (kind === 'pros' && 'wk' in d) out.push({ dst: 'proswk', keys: ['wk'], data: { wk: d.wk, fleet: d.fleet || '' }, keep: true });
  return out;
}
/** Rangement des anciennes fiches, par Speed Admin ouvert avec le compte propriétaire, une seule fois et seulement quand les règles v30 sont en ligne.
 *  Copie et effacement dans la même opération : tout passe, ou rien ne change. */
export async function tidy(st, kind, list) {
  let n = 0;
  for (const d of list) { const L = left(kind, d); if (!L.length) continue;
    const ops = []; for (const m of L) { const cur = await st.get(m.dst, d.id); const data = Object.fromEntries(Object.entries(m.data).filter(([k]) => !cur || !(k in cur))); ops.push({ ...m, data, need: m.keys.filter(k => !['lat', 'lon', 'gpsAt', 'hd'].includes(k)) }); } // need : chaque valeur doit exister à l'arrivée avant d'être effacée au départ
    await st.move(kind, d.id, ops); n++; }
  return n;
}
