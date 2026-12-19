// Facturation hebdomadaire des restaurants : calcul PUR (aucune lecture ni écriture), partagé par Speed Admin, Speed Store
// et le service planifié Cloudflare (même code partout : les montants sont toujours identiques).
// Semaine : lundi 00:00 → dimanche 24:00, heure de Syrie (UTC+3), comme les relevés hebdomadaires existants.
// Montants en CENTIMES de dollar (entiers) : aucun arrondi flottant ; affichés ensuite en ancienne livre syrienne.
// Règles financières existantes reprises telles quelles :
//  • seules les commandes TERMINÉES (status 3) comptent ; une commande annulée ou refusée ne génère ni vente ni commission ;
//  • commission du restaurant = sa commission propre (fixée par l'équipe, 0–50 %), sinon la commission « restaurants », sinon la commission générale,
//    AU MOMENT DE LA COMMANDE (historique « commlog ») : un changement en cours de semaine ne touche que les commandes suivantes ;
//  • commande envoyée par le restaurant lui-même (téléphone / WhatsApp, src = « store ») : aucune commission sur ses plats ;
//  • payée avec le solde Speed : la part du restaurant est déjà créditée sur son solde Speed ;
//  • payée en espèces : le restaurant a reçu l'argent des plats du livreur et doit la commission à Speed.
// Montant final = part déjà sur le solde (paiements électroniques) + solde antérieur (1re facture seulement)
//                 − commission due sur les espèces ± ajustements (remboursements imputés au restaurant, corrections).
//   > 0 : Speed verse ce montant au restaurant ; < 0 : le restaurant le doit à Speed.
export const DAY = 864e5, TZ = 3 * 36e5;
export const weekStart = ts => { const d = new Date(ts + TZ), wd = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - wd * DAY - TZ; };
export const C = n => Math.round((+n || 0) * 100);              // dollars → centimes
export const invId = (wk, rid) => 'i_' + wk + '_' + rid;          // une seule facture par restaurant et par semaine (pas de double facturation)
// numéro unique et lisible : SPD-AAAAMMJJ (lundi de la semaine)-6 premiers caractères du restaurant
export const invNo = (wk, rid) => 'SPD-' + new Date(wk + TZ).toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(rid).replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
// jour du règlement : le lundi qui suit la fin de la semaine facturée (facture émise ce jour-là, réglée après validation)
export const nextSettle = now => weekStart(now) + 7 * DAY;
export const STATUSES = ['pending', 'validated', 'due', 'paid', 'dispute'];
// passages d'un statut à l'autre autorisés (les mêmes sont vérifiés par les règles Firebase)
export const NEXT = { pending: ['validated', 'dispute'], validated: ['due', 'pending', 'dispute'], due: ['paid', 'dispute'], dispute: ['pending'], paid: [] };
const num = v => v != null && v !== '' && !isNaN(+v);
const clamp = v => Math.min(50, Math.max(0, +v));
// commission actuelle (sans historique)
export const rateOf = (rid, resto, tarifs) => {
  if (resto && num(resto.comm)) return clamp(resto.comm);
  const t = tarifs || {}; return num(t.rcomm) ? +t.rcomm : num(t.comm) ? +t.comm : 15;
};
// valeur d'un réglage à l'instant t d'après son historique : dernière valeur fixée avant t, sinon l'ancienne valeur du 1er changement après t
function at(log, t, cur) {
  if (!log.length) return cur;
  let b = null, a = null; for (const x of log) { if (x.at <= t) b = x; else if (!a) a = x; }
  return b ? b.v : a ? a.from : cur;
}
// commission applicable à chaque commande (selon l'heure de la commande) ; log = entrées « commlog » triées ou non
export function rateFn(rid, resto, tarifs, log = []) {
  const L = (log || []).slice().sort((x, y) => x.at - y.at), R = L.filter(x => x.k === 'resto' && x.rid === rid), RC = L.filter(x => x.k === 'rcomm'), CM = L.filter(x => x.k === 'comm');
  const t0 = tarifs || {};
  return o => {
    const t = (o && (o.createdAt || o.doneAt)) || 0, r = at(R, t, resto ? resto.comm : null);
    if (num(r)) return clamp(r);
    const rc = at(RC, t, t0.rcomm); if (num(rc)) return +rc;
    const c = at(CM, t, t0.comm); return num(c) ? +c : 15;
  };
}
// solde antérieur : ce qui était déjà sur le solde Speed avant la période facturée (parts reçues depuis le début de la période déduites)
export const prevOf = (balC, claimedSinceC) => Math.max(0, Math.round((+balC || 0) - (+claimedSinceC || 0)));

// codes promo financés par le restaurant (order.cdby = son identifiant) : le client a payé moins, le chauffeur est remboursé par Speed (js/drvcalc.js), le
// restaurant rend ce montant à Speed sur sa facture. Une seule ligne d'ajustement par facture ; les codes payés par Speed n'apparaissent jamais ici.
export const PROMO_WHY = 'Codes promo financés par le restaurant · أكواد خصم يموّلها المطعم';
export function promoAdj(rid, wk, orders, by = 'speed-auto', now = Date.now()) {
  const L = (orders || []).filter(o => o && o.rid === rid && o.status === 3 && o.cdby === rid && (o.doneAt || 0) >= wk && (o.doneAt || 0) < wk + 7 * DAY), c = L.reduce((a, o) => a + C(o.cdisc), 0);
  return c > 0 ? [{ amtC: -c, why: PROMO_WHY, kind: 'promo', n: L.length, by, at: now }] : [];
}
// orders : commandes (celles des autres restaurants sont ignorées) ; rate : commission fixe en %, ou rateAt(o) ; adj : ajustements [{ amtC, why }]
// prevC : solde antérieur sur le solde Speed (1re facture) ; prevDueC : commissions en espèces antérieures encore dues (1re facture) ;
// wdbackC : anciennes demandes de retrait refusées après la 1re facture (l'argent est revenu sur le solde) ; adj : ajustements
export function computeInvoice({ rid, wk, orders, rate, rateAt, adj = [], resto = {}, prevC = 0, prevDueC = 0, wdbackC = 0 }) {
  const end = wk + 7 * DAY, R = rateAt || (() => rate);
  const done = (orders || []).filter(o => o && o.rid === rid && o.status === 3 && (o.doneAt || 0) >= wk && (o.doneAt || 0) < end)
    .sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0) || String(a.id).localeCompare(String(b.id)));
  const lines = done.map(o => {
    const subC = C(o.sub), direct = o.src === 'store', wal = o.paid === 'wallet', r = R(o);
    const base = direct ? 0 : subC, commC = Math.round(base * r / 100);
    return { oid: o.id, no: String(o.no || ''), at: o.doneAt, subC, commC, rate: r, pay: wal ? 'wallet' : 'cash', direct };
  });
  const S = f => lines.reduce((a, l) => a + f(l), 0);
  const salesC = S(l => l.direct ? 0 : l.subC), commC = S(l => l.commC), directC = S(l => l.direct ? l.subC : 0);
  const cashC = S(l => l.pay === 'cash' ? l.subC : 0), elecC = S(l => l.pay === 'wallet' ? l.subC : 0);
  const walC = S(l => l.pay === 'wallet' ? l.subC - l.commC : 0), cashCommC = S(l => l.pay === 'cash' ? l.commC : 0);
  const A = (adj || []).filter(a => a && Number.isInteger(a.amtC) && a.amtC !== 0), adjC = A.reduce((a, x) => a + x.amtC, 0);
  const rates = [...new Set(lines.filter(l => !l.direct).map(l => l.rate))].sort((a, b) => a - b), pc = Math.max(0, Math.round(+prevC || 0)), pd = Math.max(0, Math.round(+prevDueC || 0)), wb = Math.max(0, Math.round(+wdbackC || 0));
  return { rid, wk, wkEnd: end, no: invNo(wk, rid), rname: resto.name || '', rate: rates.length ? rates[rates.length - 1] : (rateAt ? R({ createdAt: wk }) : rate), rates,
    n: lines.length, nDirect: lines.filter(l => l.direct).length,
    salesC, commC, directC, cashC, elecC, walC, cashCommC, prevC: pc, prevDueC: pd, wdbackC: wb, adj: A, adjC, netC: walC + pc + wb - cashCommC - pd + adjC, lines };
}
// contrôle : les montants enregistrés correspondent-ils au recalcul ? (liste des écarts, vide si tout est juste)
export const KEYS = ['n', 'salesC', 'commC', 'cashC', 'elecC', 'walC', 'cashCommC', 'prevC', 'prevDueC', 'wdbackC', 'adjC', 'netC'];
// part retirée du solde Speed au règlement / commission en espèces réglée au règlement
export const shareOf = i => (i.walC || 0) + (i.prevC || 0) + (i.wdbackC || 0);
export const cashDueOf = i => (i.cashCommC || 0) + (i.prevDueC || 0);
export const netOf = i => shareOf(i) - cashDueOf(i) + (i.adjC || 0);
export function verify(inv, fresh) {
  const d = KEYS.filter(k => (inv[k] || 0) !== (fresh[k] || 0)).map(k => ({ k, saved: inv[k] || 0, now: fresh[k] || 0 }));
  const f = netOf(inv);
  if (f !== (inv.netC || 0)) d.push({ k: 'formule', saved: inv.netC, now: f });
  return d;
}
// empreinte du document définitif : mêmes données → même empreinte (le PDF payé ne peut pas changer sans que cela se voie)
export function canon(inv) {
  const k = ['id', 'no', 'rid', 'wk', 'wkEnd', 'rname', 'rates', ...KEYS, 'nDirect', 'directC', 'adj', 'lines', 'seller', 'buyer', 'logo', 'paidC', 'payAt', 'payMode', 'payRef'];
  const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(x => [x, sort(v[x])])) : v;
  return JSON.stringify(sort(Object.fromEntries(k.filter(x => inv[x] !== undefined).map(x => [x, inv[x]]))));
}
export async function fingerprint(inv) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canon(inv)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
// coordonnées de Speed figées dans chaque facture (modifiables dans Speed Admin › Coordonnées de Speed, sans toucher au code)
export const SELLER0 = { name: 'Speed', legal: '', addr: 'Soueïda', city: 'Syrie', ph: '', em: 'support@speedsweida.com', web: 'speedsweida.com', tid: '', reg: '' };
export const SELK = ['name', 'legal', 'addr', 'city', 'ph', 'em', 'web', 'tid', 'reg'];
export const sellerOf = b => { const x = { ...SELLER0 }; SELK.forEach(k => { if (b && b[k] != null && String(b[k]).trim() !== '') x[k] = String(b[k]).trim().slice(0, 120); }); return x; };
