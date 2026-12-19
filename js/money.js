// UNE SEULE formule pour l'argent d'une course terminée : Speed Driver, Speed Fleet, Speed Admin, relevés et tableaux de bord l'utilisent tous.
// Calcul en centimes, identique à celui du portefeuille (js/wallet.js, paiements réels) : mêmes arrondis partout. Rien n'est écrit ici.
//  base   = prix de la livraison (repas) ou de la course, réduction « code promo » rajoutée, pourboire exclu
//  chauffeur = (base − commission) × part groupée + pourboire ; Speed = le reste
const c100 = n => Math.round((+n || 0) * 100);
export const tipC = o => Math.max(0, c100(o.tip));
export const baseC = o => o.service === 'food' && o.fee != null ? c100(o.fee) : Math.max(0, c100(o.total) + c100(o.cdisc) - tipC(o));
/** part gardée par le chauffeur sur une commande groupée (0,10 à 1) ; 1 pour une commande seule */
export const part = o => o.stack ? Math.min(1, Math.max(0, (+o.stackPct || 50) / 100)) : 1;
export function split(o, comm) { const b = baseC(o), dr = Math.round((b - Math.round(b * comm / 100)) * part(o)), t = tipC(o); return { base: b / 100, tip: t / 100, driver: (dr + t) / 100, speed: (b - dr) / 100 }; }
const born = o => +o.createdAt || +o.doneAt || 0; // toutes les règles d'argent d'une commande sont celles du moment où elle a été créée
/**
 * Réglage (%) en vigueur quand la commande a été créée. H : historique [{ at, v }, …] écrit quand le propriétaire change ce réglage (premier élément :
 * valeur d'avant, at = 0). Sans historique : valeur actuelle. Un nouveau taux ne recalcule donc jamais une ancienne commande.
 */
export function rateAt(o, cur, H) { if (!Array.isArray(H) || H.length < 2) return cur; const t = born(o); for (let i = H.length - 1; i >= 0; i--) if (t >= (+H[i].at || 0)) return i === H.length - 1 ? cur : H[i].v; return H[0].v; }
/** Commission (%) de Speed sur une course : celle du Moto Taxi pour une moto (réglage et historique à part), la générale pour tout le reste, comme avant. */
export function jobRate(o, comm, cfg) { const m = o && o.service === 'moto' && cfg && cfg.moto, c = m ? val(m.comm) : null; return c !== null ? rateAt(o, c, m.commH) : rateAt(o, comm, cfg && cfg.commH); }
const val = v => v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v;
/** nouvel historique après un changement de `was` à `v` (null : pas de taux propre) ; les frappes d'une même saisie (60 s) ne font qu'une ligne */
export function rateLog(H, was, v, now = Date.now()) { const L = Array.isArray(H) && H.length ? H.map(x => ({ at: +x.at || 0, v: val(x.v) })) : [{ at: 0, v: val(was) }], z = L[L.length - 1], n = val(v);
  if (L.length > 1 && now - z.at < 60e3) z.v = n; else if (z.v !== n) L.push({ at: now, v: n }); if (L.length > 1 && L[L.length - 1].v === L[L.length - 2].v) L.pop(); return L.length > 60 ? [{ ...L[L.length - 60], at: 0 }, ...L.slice(-59)] : L; }
/** Commission (%) du restaurant sur les plats d'une commande : la sienne, sinon celle des restaurants, sinon la générale — au moment de la commande, comme sa facture. */
export function restoRate(o, r, cfg, comm) {
  const own = val(r ? rateAt(o, r.comm, r.commH) : null); if (own !== null) return Math.min(50, Math.max(0, own));
  const C = cfg || {}, g = val(rateAt(o, C.rcomm, C.rcommH)); return g !== null ? g : rateAt(o, comm, C.commH);
}
/**
 * La formule unique s'applique-t-elle à cette commande ? P = { from, sw } (config/cash : grpFrom, grpSw) ou seulement la date de départ.
 * sw : suspensions et reprises, dans l'ordre. Chaque commande garde pour toujours la règle en vigueur à sa création : suspendre ne recalcule rien.
 */
export function unique(o, P) { const from = P && typeof P === 'object' ? +P.from || 0 : +P || 0, t = born(o); return !!from && t >= from && ((P && P.sw) || []).filter(x => x <= t).length % 2 === 0; }
export const paused = P => !!(P && P.from) && (P.sw || []).length % 2 === 1;
/**
 * Ce que le chauffeur doit reverser à Speed pour une course payée en ESPÈCES (0 si annulée, non terminée ou payée par le solde).
 * P : période de la formule unique, voir unique(). Avant l'activation, ou pendant une suspension, CHAQUE appli garde son ancien montant, au centime :
 * aucun ancien solde ne change, dans aucune appli. drvPct : part groupée par défaut, donnée par Speed Driver et Speed Fleet seulement.
 */
export function cashDue(o, comm, P, drvPct) {
  if (o.status !== 3 || o.paid === 'wallet') return 0;
  return unique(o, P) ? split(o, comm).speed : drvPct ? legacyDrv(o, comm, drvPct) : legacy(o, comm);
}
/** ancien calcul de Speed Driver et Speed Fleet (drvPct : part groupée par défaut). Gardé pour les anciennes commandes : la dette affichée au
 *  chauffeur ne monte jamais toute seule, et personne n'est bloqué par la limite d'espèces à cause d'un nouveau calcul. */
const legacyDrv = (o, comm, pct) => baseC(o) / 100 * comm / 100 * (o.stack ? (+o.stackPct || pct) / 100 : 1);
/** ancien calcul de Speed Admin : ni la part des commandes groupées, ni la réduction du code promo */
const legacy = (o, comm) => (o.service === 'food' && o.fee != null ? c100(o.fee) : c100(o.total) - tipC(o)) / 100 * comm / 100; // sans arrondi par course, comme la version en ligne : le total ne bouge pas d'un centime
/** Recette de Speed sur la livraison : montant réellement réclamé (même règle de date pour les espèces). */
export const speedPart = (o, comm, P) => o.paid === 'wallet' || o.status !== 3 ? split(o, comm).speed : cashDue(o, comm, P);
/**
 * Écarts historiques, pour vérification seulement : commandes en espèces de l'ancien calcul où Speed Admin, Speed Driver et le calcul unique ne donnent pas
 * le même montant (groupées, codes promo). Rien n'est réclamé ni corrigé. rate : commission de chaque commande.
 */
export const oldGaps = (orders, rate, P, pct = 50) => orders.filter(o => o.status === 3 && o.paid !== 'wallet' && o.pid && !unique(o, P))
  .map(o => { const c = rate(o); return { o, adm: legacy(o, c), drv: Math.round(legacyDrv(o, c, pct) * 100) / 100, one: split(o, c).speed }; }).filter(x => Math.abs(x.adm - x.one) > 0.005 || Math.abs(x.drv - x.one) > 0.005);
