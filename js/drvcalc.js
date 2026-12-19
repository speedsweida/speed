// Règlement hebdomadaire des chauffeurs : calcul PUR (aucune lecture ni écriture), partagé par le service planifié, Speed Admin et Speed Driver.
// Montants en CENTIMES de dollar (entiers). Semaine : lundi 00:00 → dimanche 24:00, heure de Syrie, comme les relevés et les factures des restaurants.
// Ne change aucun prix, aucune commission : les courses sont lues avec la formule existante (js/money.js) et les parts déjà écrites (tx.sh).
//
//  Ce que Speed doit au chauffeur (shareC) = argent de ses courses payées par le solde Speed, déjà sur son solde, pas encore pris dans un autre règlement.
//  Ce que le chauffeur doit à Speed (dette) = commissions des courses en espèces + remboursements à sa charge − versements déjà enregistrés.
//  offC  = partie de la dette compensée par ce règlement (jamais plus que shareC + promoC : le reste de la dette reste dû, rien n'est effacé)
//  promoC = remises « code promo » de la période : financées par Speed, donc rendues au chauffeur (les codes sont créés par Speed ; la remise propre à un
//           restaurant est déjà retirée du prix de ses plats, elle ne touche jamais le chauffeur)
//  payC  = shareC + promoC − offC + wdC (anciennes demandes de retrait, déjà sorties du solde) + adjC (prime ou retenue, avec motif) → montant à virer
// Un règlement non payé reste dû avec son propre numéro ; le suivant ne reprend ni son argent ni sa dette : rien n'est perdu, rien n'est compté deux fois.
import { cashDue, split, jobRate, part } from './money.js?v=__V__';
import { DAY, TZ, weekStart, C, nextSettle } from './invcalc.js?v=__V__';
export { DAY, TZ, weekStart, C, nextSettle };
export const dsId = (wk, uid) => 'd_' + wk + '_' + uid;   // un seul règlement par chauffeur et par semaine
export const dsNo = (wk, uid) => 'DRV-' + new Date(wk + TZ).toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(uid).replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
// pending : à vérifier ; validated : approuvé, à payer ; paid : payé (définitif) ; dispute : bloqué ; zero : relevé sans rien à payer
export const NEXT = { pending: ['validated', 'dispute'], validated: ['paid', 'pending', 'dispute'], dispute: ['pending'], paid: [], zero: [] };
export const OPEN = ['pending', 'validated', 'dispute'];
export const SVC = ['taxi', 'food', 'other'], svcOf = o => o.service === 'taxi' || o.service === 'moto' ? 'taxi' : o.service === 'food' ? 'food' : 'other';
const n0 = v => Math.round(+v || 0);
export const refKey = r => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);   // même n° de virement écrit autrement = même clé
export const accOk = a => /^[A-Za-z0-9]{6,64}$/.test(String(a || ''));

/** Réglages d'argent à partir de config/tarifs et config/cash. */
export const moneyCfg = (tarifs, cash) => { const t = tarifs || {}, c = cash || {}; return { comm: t.comm != null && t.comm !== '' ? +t.comm : 15, commH: t.commH, ...(t.moto ? { moto: t.moto } : {}), P: { from: +c.grpFrom || 0, sw: c.grpSw || [] }, pct: Math.min(100, Math.max(10, +t.stackPct || 50)) }; };
/** Dette d'une course en espèces, telle que Speed Driver l'affiche. */
export const owedC = (o, cfg) => C(cashDue(o, jobRate(o, cfg.comm, cfg), cfg.P, cfg.pct));
/** La même, telle que Speed Admin l'affiche (anciennes courses groupées ou avec code promo : montant parfois différent). */
export const owedAdmC = (o, cfg) => C(cashDue(o, jobRate(o, cfg.comm, cfg), cfg.P));

/** Part de la remise « code promo » supportée aujourd'hui par le chauffeur, à lui rendre. Espèces : toute la remise (il a encaissé moins, commission calculée sur le prix plein).
 *  Solde : sa part a été calculée sur le prix réduit → la différence avec sa part sur le prix plein. La commission et le prix ne changent pas. */
export function promoOf(o, grossC, discC, rate) {
  if (discC <= 0) return 0; if (o.paid !== 'wallet') return discC;
  const sh = b => Math.round((b - Math.round(b * rate / 100)) * part(o)); return sh(grossC) - sh(Math.max(0, grossC - discC));
}
/**
 * Une course terminée → une ligne. share : part écrite au paiement par solde (tx.sh[chauffeur]) ; null : aucun paiement trouvé (0) ; non fournie : même formule que le portefeuille (js/wallet.js).
 *  grossC : prix de la course ou de la livraison (pourboire exclu) ; cashC : espèces reçues du client ; restC : prix des plats, payé au restaurant
 */
export function line(o, cfg, share) {
  const s = svcOf(o), wal = o.paid === 'wallet', rate = jobRate(o, cfg.comm, cfg), sp = split(o, rate), tipC = C(sp.tip), grossC = C(sp.base), discC = C(o.cdisc), promoC = wal && share === null ? 0 : promoOf(o, grossC, discC, rate);
  const base = { oid: o.id, no: String(o.no || ''), at: o.doneAt || 0, s, fl: o.fleet || '', rate, grossC, tipC, discC, promoC, proRC: o.cdby ? promoC : 0, stack: !!o.stack }; // proRC : remise financée par le restaurant (cdby), reprise sur sa facture
  if (wal) { const net = Math.max(0, C(o.total) - (s === 'food' && o.rid ? C(o.sub) : 0) - tipC), walC = share === undefined ? Math.round((net - Math.round(net * rate / 100)) * part(o)) + tipC : n0(share);
    return { ...base, pay: 'wallet', cashC: 0, restC: 0, commC: Math.max(0, grossC + tipC - discC - walC), walC, dueC: 0, netC: walC + promoC }; }
  const cashC = C(o.total), restC = s === 'food' ? C(o.sub) : 0, dueC = owedC(o, cfg);
  return { ...base, pay: 'cash', cashC, restC, commC: dueC, walC: 0, dueC, netC: cashC - restC - dueC + promoC };
}
const ZERO = () => ({ n: 0, grossC: 0, tipC: 0, commC: 0, discC: 0, promoC: 0, proRC: 0, cashC: 0, restC: 0, walC: 0, dueC: 0, netC: 0 });
export const SK = Object.keys(ZERO());
/** Totaux de la semaine, taxi / repas / autres séparés. orders : [{…, share?}] */
export function week({ uid, wk, orders, cfg }) {
  const end = wk + 7 * DAY, seen = new Set();
  const lines = (orders || []).filter(o => o && o.pid === uid && o.status === 3 && (o.doneAt || 0) >= wk && (o.doneAt || 0) < end && !seen.has(o.id) && seen.add(o.id))
    .sort((a, b) => a.doneAt - b.doneAt || String(a.id).localeCompare(String(b.id))).map(o => line(o, cfg, o.share));
  const svc = { taxi: ZERO(), food: ZERO(), other: ZERO() }, tot = ZERO();
  lines.forEach(l => [svc[l.s], tot].forEach(t => { t.n++; SK.forEach(k => { if (k !== 'n') t[k] += l[k]; }); }));
  const fl = {}; lines.filter(l => l.fl).forEach(l => { const f = fl[l.fl] = fl[l.fl] || { n: 0, taxiC: 0, foodC: 0, netC: 0 }; f.n++; f.netC += l.netC; if (l.s === 'taxi') f.taxiC += l.netC; if (l.s === 'food') f.foodC += l.netC; });
  return { wk, wkEnd: end, lines, svc, tot, fl };
}
/**
 * Montants d'un règlement.
 *  balC : solde Speed réel ; openShareC / openOffC : déjà réservés par les règlements non payés ; sinceC : parts reçues pour des courses d'après la semaine
 *  debtC : dette totale actuelle (semaines closes, versements déduits)
 */
export function amounts({ balC, openShareC = 0, openOffC = 0, sinceC = 0, debtC = 0, wdC = 0, adj = [], promoC = 0 }) {
  const shareC = Math.max(0, n0(balC) - n0(openShareC) - n0(sinceC)), freeDebtC = Math.max(0, n0(debtC) - n0(openOffC));
  const A = (adj || []).filter(a => a && Number.isInteger(a.amtC) && a.amtC !== 0), adjC = A.reduce((x, a) => x + a.amtC, 0), pr = Math.max(0, n0(promoC)), offC = Math.min(shareC + pr, freeDebtC);
  return { shareC, promoC: pr, offC, wdC: n0(wdC), adj: A, adjC, payC: shareC + pr - offC + n0(wdC) + adjC };
}
export const payOf = d => (d.shareC || 0) + (d.promoC || 0) - (d.offC || 0) + (d.wdC || 0) + (d.adjC || 0);
/**
 * Dette encore disponible pour un règlement ouvert, au moment de l'approuver ou de le payer : le chauffeur a pu verser des espèces entre-temps.
 * cash / resp : versements et remboursements de ce chauffeur ; open : ses autres règlements ouverts (les plus anciens passent d'abord).
 */
export function offNow(d, { cash = [], resp = [], open = [] }) {
  const paid = cash.reduce((a, x) => a + C(x.amt), 0), rs = resp.reduce((a, x) => a + n0(x.amtC), 0), before = open.filter(x => x.id !== d.id && x.wk < d.wk).reduce((a, x) => a + (x.offC || 0), 0);
  return Math.min((d.shareC || 0) + (d.promoC || 0), Math.max(0, (d.owedC || 0) + rs - paid - before));
}
/** empreinte du document payé : mêmes données → même empreinte */
const FP = ['id', 'no', 'uid', 'name', 'wk', 'wkEnd', 'svc', 'n', 'owedC', 'debtC', 'shareC', 'offC', 'wdC', 'wds', 'adj', 'adjC', 'payC', 'lines', 'paidC', 'payAt', 'payMode', 'payRef', 'payTo', 'fx', 'promoC', 'late', 'payee', 'of'];
export async function fingerprint(d) {
  const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(sort(Object.fromEntries(FP.filter(k => d[k] !== undefined).map(k => [k, d[k]]))))));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// ---------- paiement confirmé par erreur ----------
// Le règlement payé reste tel quel, pour toujours. La correction est demandée par une personne et acceptée par une AUTRE (jamais celle qui a confirmé le paiement) ;
// elle crée, dans une seule opération, des écritures inverses et un nouveau relevé « -R1 » du même montant, à vérifier et à payer comme les autres.
//  sentC : partie réellement reçue par le chauffeur (0 : rien n'est parti). Le nouveau relevé ne porte que le reste.
export const revNo = (no, n) => String(no).replace(/-R\d+$/, '') + '-R' + n, revId = (id, n) => String(id).replace(/_r\d+$/, '') + '_r' + n, revIdx = id => +((/_r(\d+)$/.exec(id) || [])[1] || 0);
/** Qui peut accepter : droit « approuver » ou « payer », ni le demandeur, ni celui qui a confirmé le paiement. */
export const revCan = (q, d, me) => !!(q && d && q.st === 'ask' && me && me !== q.by && me !== d.payBy);
/** Montant reçu valable : entier, différent du montant payé ; plus petit : nouveau relevé pour le reste ; plus grand : trop versé, voir overWrites. */
export const revOk = (d, sentC) => d && d.status === 'paid' && Number.isInteger(sentC) && sentC >= 0 && sentC <= 1e7 && (sentC === 0 || sentC !== (d.paidC || 0));
/** Trop versé : rien n'est rouvert ; la différence s'ajoute à ce que le chauffeur doit (versement négatif « dsx_ »), une seule fois. */
export function overWrites({ set: d, req: q }, me, now) {
  const c = q.sentC - (d.paidC || 0), ut = q._ut ? { pre: { updateTime: q._ut } } : {};
  return { no: '', over: c, W: [{ path: 'dsrev/' + q.id, data: { st: 'ok', okBy: me.id, okByName: me.name, okAt: now, overC: c }, mask: ['st', 'okBy', 'okByName', 'okAt', 'overC'], ...ut },
    { path: 'cashset/dsx_' + d.id, data: { who: d.uid, kind: 'd', name: d.name || '', amt: -c / 100, ref: d.no || '', st: 'settlement', set: d.id, why: q.why, by: me.id, byName: me.name, at: now }, pre: { exists: false } }] };
}
/**
 * Écritures d'une correction acceptée (calcul pur). D : { set, req, wal, wds:[…], dsfl:[…], ref, rk } lus à l'instant ; me : { id, name }.
 * Renvoie [{ path, data, mask?, pre? }] — le règlement d'origine n'est jamais dans la liste.
 */
export function revWrites({ set: d, req: q, wal, wds = [], dsfl = [], ref, rk }, me, now) {
  const n = revIdx(d.id) + 1, id = revId(d.id, n), no = revNo(d.no, n), keep = (({ id: _, _path, _ut, payTo, okBy, okByName, okAt, paidC, payAt, payRec, payMode, payRef, payBy, payByName, fp, fx, why, ...r }) => r)(d), W = [];
  const adj = [...(d.adj || []), ...(q.sentC ? [{ amtC: -q.sentC, why: `déjà reçu (${d.no})`, by: me.id, byName: me.name, at: now }] : [])], adjC = adj.reduce((a, x) => a + x.amtC, 0), N = { ...keep, adj, adjC };
  N.payC = payOf(N); const ut = x => x._ut ? { pre: { updateTime: x._ut } } : {};
  W.push({ path: 'dsrev/' + q.id, data: { st: 'ok', okBy: me.id, okByName: me.name, okAt: now, newId: id, newNo: no, balC: d.shareC || 0, offC: d.offC || 0, wdC: d.wdC || 0 }, mask: ['st', 'okBy', 'okByName', 'okAt', 'newId', 'newNo', 'balC', 'offC', 'wdC'], ...ut(q) });
  W.push({ path: 'dset/' + id, data: { ...N, id, no, of: d.id, ofNo: d.no, uid: d.uid, ouid: d.uid, status: 'pending', rev: 1, at: now, upd: now, gen: 'rev', ntf: 0 }, pre: { exists: false } });
  W.push({ path: `dsetlog/${id}_1`, data: { set: id, no, uid: d.uid, rev: 1, act: 'rev', from: '', to: 'pending', by: me.id, byName: me.name, at: now, payC: N.payC, offC: d.offC || 0, shareC: d.shareC || 0, why: q.why, of: d.id, ask: q.by, askName: q.byName || '' }, pre: { exists: false } });
  if (d.shareC > 0) W.push({ path: 'wallets/' + d.uid, data: { bal: ((wal && +wal.bal) || 0) + d.shareC, op: 'dsrev', ref: id, at: now }, ...(wal ? ut(wal) : { pre: { exists: false } }) });
  if (d.offC > 0) W.push({ path: 'cashset/rv_dst_' + d.id, data: { who: d.uid, kind: 'd', name: d.name || '', amt: -d.offC / 100, orig: 'dst_' + d.id, ref: no, st: 'settlement', set: id, why: q.why, by: me.id, byName: me.name, at: now }, pre: { exists: false } });
  // anciennes demandes de retrait : de nouveau en attente, rattachées au nouveau relevé
  wds.forEach(x => W.push({ path: 'wd/' + x.id, data: { status: 'pending', set: id }, mask: ['status', 'set'], ...ut(x) }));
  // n° de virement saisi par erreur : gardé dans le règlement d'origine et son historique, mais de nouveau utilisable pour le vrai virement
  if (ref && ref.set === d.id && rk) W.push({ path: 'dsref/' + rk, data: { void: true }, mask: ['void'], ...ut(ref) });
  dsfl.forEach(x => { const { id: _, _path, _ut, payAt, paidC, rv, ...r } = x; W.push({ path: 'dsfl/' + x.id, data: { rv: no }, mask: ['rv'], ...ut(x) }, { path: `dsfl/${id}_${x.fleet}`, data: { ...r, set: id, no, st: 'pending', at: now }, pre: { exists: false } }); });
  return { id, no, payC: N.payC, W };
}
/**
 * Relevé financier hebdomadaire de la direction (une semaine). sets : règlements de la semaine, corrections comprises ; revs : corrections acceptées (dsrev), par règlement { set: { sentC } }.
 *  contrôle : toPayC = paidC + leftC − overC (toujours vrai : rien ne disparaît)
 */
export function summary(sets, revs = {}) {
  const S = { n: 0, shareC: 0, promoC: 0, promoSC: 0, promoRC: 0, wdC: 0, plusC: 0, minusC: 0, offC: 0, duesC: 0, toPayC: 0, paidC: 0, leftC: 0, overC: 0, debtC: 0, nPaid: 0, nLeft: 0, nFix: 0, fleetC: 0, lateC: 0, svc: { taxi: ZERO(), food: ZERO(), other: ZERO() }, tot: ZERO() }, by = {};
  (sets || []).forEach(d => {
    const r = by[d.uid] = by[d.uid] || { uid: d.uid, name: d.name || '', duesC: 0, offC: 0, toPayC: 0, paidC: 0, leftC: 0, overC: 0, debtC: 0, promoC: 0, to: d.payee && d.payee !== d.uid ? 'fleet' : 'driver', st: d.status }, put = (k, v) => { S[k] += v; if (k in r) r[k] += v; };
    // relevé corrigé : seul l'argent vraiment reçu compte ; le relevé « -R » porte le reste
    const fx = revs[d.id] && revs[d.id].st === 'ok' ? { realC: revs[d.id].sentC || 0 } : null, isFix = !!d.of, pay0 = Math.max(0, d.payC || 0), pay = fx ? Math.min(fx.realC, d.paidC || 0) : pay0;
    if (!isFix) {
      const late = { dueC: d.lateDueC || 0, proRC: (d.late || []).reduce((a, l) => a + (l.proRC || 0), 0) }, rC = Math.min(d.promoC || 0, ((d.tot || {}).proRC || 0) + late.proRC), adj = (d.adj || []).map(a => a.amtC);
      S.n++; put('shareC', d.shareC || 0); put('promoC', d.promoC || 0); S.promoRC += rC; S.promoSC += (d.promoC || 0) - rC; put('wdC', d.wdC || 0); put('offC', d.offC || 0); S.plusC += adj.filter(x => x > 0).reduce((a, x) => a + x, 0); S.minusC -= adj.filter(x => x < 0).reduce((a, x) => a + x, 0);
      put('duesC', (d.shareC || 0) + (d.promoC || 0) + (d.wdC || 0)); put('debtC', Math.max(0, (d.debtC || 0) - (d.openOffC || 0) - (d.offC || 0))); S.lateC += late.dueC || 0; if (d.payee && d.payee !== d.uid) S.fleetC += pay0;
      SVC.forEach(k => SK.forEach(x => { const v = ((d.svc || {})[k] || {})[x] || 0; S.svc[k][x] += v; S.tot[x] += v; }));
    }
    put('toPayC', pay); // règlement et corrections : chaque montant une seule fois
    if (d.status === 'paid') { const real = fx ? fx.realC : d.paidC || 0; put('paidC', real); if (!isFix && pay) S.nPaid++; if (fx) { S.nFix++; if (fx.realC > d.paidC) put('overC', fx.realC - d.paidC); } }
    else if (pay) { put('leftC', pay); S.nLeft++; }
    if (!isFix || OPEN.includes(d.status)) r.st = d.status;
  });
  S.ok = S.toPayC === S.paidC + S.leftC - S.overC; S.by = Object.values(by).sort((a, b) => b.leftC - a.leftC || b.toPayC - a.toPayC || String(a.name).localeCompare(String(b.name))); return S;
}
