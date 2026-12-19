// Correction d'un règlement chauffeur confirmé « payé » par erreur. POST /s/rev, seule porte d'entrée : les règles Firebase refusent toute écriture directe.
//  { op: 'ask', set, why, sentC } : demande, par une personne qui a le droit « approuver » ou « payer » (ou le propriétaire)
//  { op: 'ok' | 'no', id }        : décision d'une AUTRE personne, jamais celle qui a confirmé le paiement
// Le règlement d'origine n'est ni modifié ni effacé. Toutes les écritures (solde, dette, anciennes demandes, nouveau relevé, journal) passent ensemble,
// chacune à condition que la fiche lue n'ait pas changé : deux acceptations en même temps, un double appui ou une coupure ne peuvent pas compter deux fois.
import { idt } from '../security/core.js';
import { restIO } from './run.js';
import { revCan, revOk, revWrites, overWrites, revIdx, revId, refKey } from '../../js/drvcalc.js';
import { OWNER_UID } from '../../js/config.js';
const ID = /^[A-Za-z0-9_-]{1,160}$/;

export async function revert(env, deps, tok, b = {}) {
  const f = deps.fetch || fetch, u = deps.me ? { localId: deps.me } : await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const io = deps.io || restIO(env, f), me = u.localId, now = deps.now || Date.now(), a = await io.get('admins/' + me), P = (a && a.perms) || {}, boss = me === (globalThis.__SPEED_OWNER || OWNER_UID) && a && a.role === 'owner';
  if (!a || a.active === false || !(boss || (a.role === 'staff' && (P.setok === true || P.setpay === true)))) return [403, 'non autorisé'];
  const who = { id: me, name: String(a.name || '').slice(0, 60) };
  if (b.op === 'ask') {
    const set = String(b.set || ''), why = String(b.why || '').trim().slice(0, 200), sentC = b.sentC === undefined ? 0 : b.sentC; if (!ID.test(set) || why.length < 5) return [400, 'motif obligatoire'];
    const d = await io.get('dset/' + set); if (!d) return [404, 'règlement introuvable']; if (d.status !== 'paid') return [409, 'règlement non payé']; if (!revOk(d, sentC)) return [400, 'montant reçu invalide'];
    const L = await io.query({ coll: 'dsrev', where: [['set', '==', set]], limit: 50 }); if (L.some(q => q.st === 'ok')) return [409, 'déjà corrigé']; if (L.some(q => q.st === 'ask')) return [409, 'demande déjà en attente'];
    const id = set + '_' + (L.length + 1);
    try { await io.commit([{ path: 'dsrev/' + id, data: { set, no: d.no || '', uid: d.uid, name: d.name || '', paidC: d.paidC || 0, payRef: d.payRef || '', payBy: d.payBy || '', sentC, why, st: 'ask', by: me, byName: who.name, at: now }, pre: { exists: false } }]); }
    catch (e) { if ([400, 409, 412].includes(e.status)) return [409, 'demande déjà en attente']; throw e; }
    return [200, { id }];
  }
  if (!['ok', 'no'].includes(b.op) || !ID.test(String(b.id || ''))) return [400, 'demande invalide'];
  for (let i = 0; i < 3; i++) {
    const q = await io.get('dsrev/' + b.id); if (!q) return [404, 'demande introuvable']; if (q.st !== 'ask') return [409, 'déjà traitée'];
    const d = await io.get('dset/' + q.set); if (!d || d.status !== 'paid') return [409, 'règlement non payé'];
    if (b.op === 'no' ? me === d.payBy && me !== q.by : !revCan(q, d, me)) return [403, 'une autre personne doit décider'];
    try {
      if (b.op === 'no') { await io.commit([{ path: 'dsrev/' + q.id, data: { st: 'no', okBy: me, okByName: who.name, okAt: now, no2: String(b.why || '').trim().slice(0, 200) }, mask: ['st', 'okBy', 'okByName', 'okAt', 'no2'], pre: { updateTime: q._ut } }]); return [200, { id: q.id }]; }
      if (q.sentC > (d.paidC || 0)) { if (await io.get('cashset/dsx_' + d.id)) return [409, 'déjà corrigé']; const X = overWrites({ set: d, req: q }, who, now); await io.commit(X.W); return [200, { id: q.id, over: X.over }]; } // trop versé
      const rk = d.payMode === 'sham' ? refKey(d.payRef) : '', K = ['wallets/' + d.uid, 'dset/' + revId(d.id, revIdx(d.id) + 1), ...(rk ? ['dsref/' + rk] : []), ...(d.wds || []).map(x => 'wd/' + x), ...(d.fls || []).map(x => `dsfl/${d.id}_${x}`)], M = await io.getAll(K);
      if (M[K[1]]) return [409, 'déjà corrigé'];
      const wds = (d.wds || []).map(x => M['wd/' + x]).filter(Boolean); if (wds.length !== (d.wds || []).length || wds.some(x => x.status !== 'done' || x.set !== d.id)) return [409, 'ancienne demande modifiée : correction impossible automatiquement'];
      const R = revWrites({ set: d, req: q, wal: M[K[0]], wds, dsfl: (d.fls || []).map(x => M[`dsfl/${d.id}_${x}`]).filter(Boolean), ref: rk ? M['dsref/' + rk] : null, rk }, who, now);
      await io.commit(R.W); return [200, { id: q.id, newId: R.id, no: R.no, payC: R.payC }];
    } catch (e) { if (![400, 409, 412].includes(e.status)) throw e; } // une fiche a changé pendant l'opération : rien n'est écrit, tout est relu
  }
  return [409, 'réessayez'];
}
