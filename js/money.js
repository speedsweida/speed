// UNE SEULE formule pour l'argent d'une course terminée : Speed Driver, Speed Fleet, Speed Admin, relevés et tableaux de bord l'utilisent tous.
// Calcul en centimes, identique à celui du portefeuille (js/wallet.js, paiements réels) : mêmes arrondis partout. Rien n'est écrit ici.
//  base   = prix de la livraison (repas) ou de la course, réduction « code promo » rajoutée, pourboire exclu
//  chauffeur = (base − commission) × part groupée + pourboire ; Speed = le reste
const c100 = n => Math.round((+n || 0) * 100);
export const tipC = o => Math.max(0, c100(o.tip));
export const baseC = o => o.service === 'food' && o.fee != null ? c100(o.fee) : Math.max(0, c100(o.total) + c100(o.cdisc) - tipC(o));
/** part gardée par le chauffeur sur une commande groupée (0,10 à 1) ; 1 pour une commande seule */
export const part = o => o.stack ? Math.min(1, Math.max(0, (+o.stackPct || 50) / 100)) : 1;
/** Commission en vigueur quand la course s'est terminée. H = config/tarifs.commH : [{ at, v }], v = ancien taux, valable AVANT « at ». Sans historique : taux actuel.
 *  Un changement de commission ne touche donc que les courses suivantes ; les dettes déjà comptées gardent leur taux. */
export const commAt = (H, cur, t) => { for (const x of Array.isArray(H) ? H : []) if (x && t && t < x.at && Number.isFinite(+x.v)) return +x.v; return cur; };
/** La formule unique s'applique-t-elle à cette course ? P = { from, sw } (config/cash : grpFrom, grpSw) ou seulement la date de départ.
 *  Une commande créée AVANT l'activation garde l'ancien calcul même si elle se termine après : le chauffeur a vu ce gain-là en l'acceptant.
 *  sw : pauses et reprises, dans l'ordre. Chaque course garde pour toujours la règle en vigueur quand elle s'est terminée : suspendre ne recalcule rien. */
export function unique(o, P) { const from = P && typeof P === 'object' ? +P.from || 0 : +P || 0, t = +o.doneAt || 0; if (!from || t < from || (+o.createdAt && +o.createdAt < from)) return false; return ((P && P.sw) || []).filter(x => x <= t).length % 2 === 0; }
export const paused = P => !!(P && P.from) && (P.sw || []).length % 2 === 1;
export function split(o, comm) { const b = baseC(o), dr = Math.round((b - Math.round(b * comm / 100)) * part(o)), t = tipC(o); return { base: b / 100, tip: t / 100, driver: (dr + t) / 100, speed: (b - dr) / 100 }; }
/**
 * Ce que le chauffeur doit reverser à Speed pour une course payée en ESPÈCES (0 si annulée, non terminée ou payée par le solde).
 * from : période { from, sw } ou date (ms) à partir de laquelle la formule unique s'applique, fixée une seule fois par le propriétaire (config/cash.grpFrom).
 * Avant cette date — ou tant qu'elle n'est pas fixée — CHAQUE appli garde son ancien montant, au centime : aucun ancien solde ne change, dans aucune appli.
 * drvPart : part groupée, donnée par Speed Driver et Speed Fleet seulement (ancien calcul : prix, code promo rajouté × commission × part) ; sans elle,
 * ancien calcul de Speed Admin. Ces deux anciens calculs diffèrent pour les commandes groupées et les codes
 * promo ; les réunir rétroactivement relèverait la dette des chauffeurs et pourrait les bloquer (limite d'espèces). L'écart est affiché à part (oldGap).
 */
export function cashDue(o, comm, from, drvPart = null) {
  if (o.status !== 3 || o.paid === 'wallet') return 0;
  return unique(o, from) ? split(o, comm).speed : drvPart != null ? baseC(o) / 100 * comm / 100 * drvPart : legacy(o, comm);
}
/** ancien calcul de Speed Admin : ni la part des commandes groupées, ni la réduction du code promo */
const legacy = (o, comm) => Math.round((o.service === 'food' && o.fee != null ? c100(o.fee) : Math.max(0, c100(o.total) - tipC(o))) * comm / 100) / 100;
/** Recette de Speed sur la livraison : montant réellement réclamé (même règle de date pour les espèces). */
export const speedPart = (o, comm, from) => o.paid === 'wallet' || o.status !== 3 ? split(o, comm).speed : cashDue(o, comm, from);
/** Écart non réclamé sur les anciennes commandes en espèces (groupées, codes promo) : information seulement. */
export const oldGap = (orders, comm, from) => orders.reduce((a, o) => { const c = typeof comm === 'function' ? comm(o) : comm; return a + (o.status === 3 && o.paid !== 'wallet' ? split(o, c).speed - cashDue(o, c, from) : 0); }, 0);
