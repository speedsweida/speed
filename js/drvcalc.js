// Règlement hebdomadaire des chauffeurs : calcul PUR (aucune lecture ni écriture), partagé par le service planifié, Speed Admin et Speed Driver.
// Montants en CENTIMES de dollar (entiers). Semaine : lundi 00:00 → dimanche 24:00, heure de Syrie, comme les relevés et les factures des restaurants.
// Ne change aucun prix, aucune commission : les courses sont lues avec la formule existante (js/money.js) et les parts déjà écrites (tx.sh).
//
//  Ce que Speed doit au chauffeur (shareC) = argent de ses courses payées par le solde Speed, déjà sur son solde, pas encore pris dans un autre règlement.
//  Ce que le chauffeur doit à Speed (dette) = commissions des courses en espèces + remboursements à sa charge − versements déjà enregistrés.
//  offC  = partie de la dette compensée par ce règlement (jamais plus que shareC : le reste de la dette reste dû, rien n'est effacé)
//  payC  = shareC − offC + wdC (anciennes demandes de retrait, déjà sorties du solde) + adjC (prime ou retenue, avec motif) → montant à virer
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

/**
 * Une course terminée → une ligne. share : part écrite au paiement par solde (tx.sh[chauffeur]) ; null : aucun paiement trouvé (0) ; non fournie : même formule que le portefeuille (js/wallet.js).
 *  grossC : prix de la course ou de la livraison (pourboire exclu) ; cashC : espèces reçues du client ; restC : prix des plats, payé au restaurant
 */
export function line(o, cfg, share) {
  const s = svcOf(o), wal = o.paid === 'wallet', rate = jobRate(o, cfg.comm, cfg), sp = split(o, rate), tipC = C(sp.tip), grossC = C(sp.base), discC = C(o.cdisc);
  const base = { oid: o.id, no: String(o.no || ''), at: o.doneAt || 0, s, fl: o.fleet || '', rate, grossC, tipC, discC, stack: !!o.stack };
  if (wal) { const net = Math.max(0, C(o.total) - (s === 'food' && o.rid ? C(o.sub) : 0) - tipC), walC = share === undefined ? Math.round((net - Math.round(net * rate / 100)) * part(o)) + tipC : n0(share);
    return { ...base, pay: 'wallet', cashC: 0, restC: 0, commC: Math.max(0, grossC + tipC - discC - walC), walC, dueC: 0, netC: walC }; }
  const cashC = C(o.total), restC = s === 'food' ? C(o.sub) : 0, dueC = owedC(o, cfg);
  return { ...base, pay: 'cash', cashC, restC, commC: dueC, walC: 0, dueC, netC: cashC - restC - dueC };
}
const ZERO = () => ({ n: 0, grossC: 0, tipC: 0, commC: 0, discC: 0, cashC: 0, restC: 0, walC: 0, dueC: 0, netC: 0 });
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
export function amounts({ balC, openShareC = 0, openOffC = 0, sinceC = 0, debtC = 0, wdC = 0, adj = [] }) {
  const shareC = Math.max(0, n0(balC) - n0(openShareC) - n0(sinceC)), freeDebtC = Math.max(0, n0(debtC) - n0(openOffC));
  const A = (adj || []).filter(a => a && Number.isInteger(a.amtC) && a.amtC !== 0), adjC = A.reduce((x, a) => x + a.amtC, 0), offC = Math.min(shareC, freeDebtC);
  return { shareC, offC, wdC: n0(wdC), adj: A, adjC, payC: shareC - offC + n0(wdC) + adjC };
}
export const payOf = d => (d.shareC || 0) - (d.offC || 0) + (d.wdC || 0) + (d.adjC || 0);
/**
 * Dette encore disponible pour un règlement ouvert, au moment de l'approuver ou de le payer : le chauffeur a pu verser des espèces entre-temps.
 * cash / resp : versements et remboursements de ce chauffeur ; open : ses autres règlements ouverts (les plus anciens passent d'abord).
 */
export function offNow(d, { cash = [], resp = [], open = [] }) {
  const paid = cash.reduce((a, x) => a + C(x.amt), 0), rs = resp.reduce((a, x) => a + n0(x.amtC), 0), before = open.filter(x => x.id !== d.id && x.wk < d.wk).reduce((a, x) => a + (x.offC || 0), 0);
  return Math.min(d.shareC || 0, Math.max(0, (d.owedC || 0) + rs - paid - before));
}
/** empreinte du document payé : mêmes données → même empreinte */
const FP = ['id', 'no', 'uid', 'name', 'wk', 'wkEnd', 'svc', 'n', 'owedC', 'debtC', 'shareC', 'offC', 'wdC', 'wds', 'adj', 'adjC', 'payC', 'lines', 'paidC', 'payAt', 'payMode', 'payRef', 'payTo', 'fx'];
export async function fingerprint(d) {
  const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(sort(Object.fromEntries(FP.filter(k => d[k] !== undefined).map(k => [k, d[k]]))))));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
