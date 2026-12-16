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
/**
 * Ce que le chauffeur doit reverser à Speed pour une course payée en ESPÈCES (0 si annulée, non terminée ou payée par le solde).
 * from : date (ms) à partir de laquelle la formule unique s'applique, fixée une seule fois par le propriétaire (config/cash.grpFrom).
 * Avant cette date — ou tant qu'elle n'est pas fixée — l'ancien montant de Speed Admin est gardé : aucun ancien solde ne change tout seul.
 */
export function cashDue(o, comm, from, drvPct) {
  if (o.status !== 3 || o.paid === 'wallet') return 0;
  return from && (+o.doneAt || 0) >= from ? split(o, comm).speed : drvPct ? legacyDrv(o, comm, drvPct) : legacy(o, comm);
}
/** ancien calcul de Speed Driver et Speed Fleet (drvPct : part groupée par défaut). Gardé pour les anciennes commandes : la dette affichée au
 *  chauffeur ne monte jamais toute seule, et personne n'est bloqué par la limite d'espèces à cause d'un nouveau calcul. */
const legacyDrv = (o, comm, pct) => baseC(o) / 100 * comm / 100 * (o.stack ? (+o.stackPct || pct) / 100 : 1);
/** ancien calcul de Speed Admin : ni la part des commandes groupées, ni la réduction du code promo */
const legacy = (o, comm) => Math.round((o.service === 'food' && o.fee != null ? c100(o.fee) : Math.max(0, c100(o.total) - tipC(o))) * comm / 100) / 100;
/** Recette de Speed sur la livraison : montant réellement réclamé (même règle de date pour les espèces). */
export const speedPart = (o, comm, from) => o.paid === 'wallet' || o.status !== 3 ? split(o, comm).speed : cashDue(o, comm, from);
/** Écart non réclamé sur les anciennes commandes en espèces (groupées, codes promo) : information seulement. */
export const oldGap = (orders, comm, from) => orders.reduce((a, o) => a + (o.status === 3 && o.paid !== 'wallet' ? split(o, comm).speed - cashDue(o, comm, from) : 0), 0);
