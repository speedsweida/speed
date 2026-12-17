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
const born = o => +o.createdAt || +o.doneAt || 0; // une commande déjà en cours au moment de l'activation garde l'ancien calcul jusqu'au bout
/**
 * Commission chauffeur (%) en vigueur quand la commande a été créée. H : config/tarifs.commH = [{ at, v }, …], écrit quand le propriétaire change
 * la commission (premier élément : taux d'avant, at = 0). Sans historique : taux actuel. Un nouveau taux ne recalcule donc jamais une ancienne dette.
 */
export function rateAt(o, comm, H) { if (!Array.isArray(H) || H.length < 2) return comm; const t = born(o); for (let i = H.length - 1; i >= 0; i--) if (t >= (+H[i].at || 0)) return i === H.length - 1 ? comm : +H[i].v; return +H[0].v; }
/** nouvel historique après un changement de `was` à `v` ; les frappes d'une même saisie (10 min) ne font qu'une ligne */
export function rateLog(H, was, v, now = Date.now()) { const L = Array.isArray(H) && H.length ? H.map(x => ({ at: +x.at || 0, v: +x.v })) : [{ at: 0, v: +was }], z = L[L.length - 1];
  if (L.length > 1 && now - z.at < 10 * 60e3) z.v = +v; else if (z.v !== +v) L.push({ at: now, v: +v }); if (L.length > 1 && L[L.length - 1].v === L[L.length - 2].v) L.pop(); return L.length > 60 ? [{ ...L[L.length - 60], at: 0 }, ...L.slice(-59)] : L; }
/**
 * Ce que le chauffeur doit reverser à Speed pour une course payée en ESPÈCES (0 si annulée, non terminée ou payée par le solde).
 * from : date (ms) à partir de laquelle la formule unique s'applique (commandes créées après), fixée une seule fois par le propriétaire (config/cash.grpFrom).
 * Avant cette date — ou tant qu'elle n'est pas fixée — l'ancien montant de Speed Admin est gardé : aucun ancien solde ne change tout seul.
 */
export function cashDue(o, comm, from, drvPct) {
  if (o.status !== 3 || o.paid === 'wallet') return 0;
  return from && born(o) >= from ? split(o, comm).speed : drvPct ? legacyDrv(o, comm, drvPct) : legacy(o, comm);
}
/** ancien calcul de Speed Driver et Speed Fleet (drvPct : part groupée par défaut). Gardé pour les anciennes commandes : la dette affichée au
 *  chauffeur ne monte jamais toute seule, et personne n'est bloqué par la limite d'espèces à cause d'un nouveau calcul. */
const legacyDrv = (o, comm, pct) => baseC(o) / 100 * comm / 100 * (o.stack ? (+o.stackPct || pct) / 100 : 1);
/** ancien calcul de Speed Admin : ni la part des commandes groupées, ni la réduction du code promo */
const legacy = (o, comm) => Math.round((o.service === 'food' && o.fee != null ? c100(o.fee) : Math.max(0, c100(o.total) - tipC(o))) * comm / 100) / 100;
/** Recette de Speed sur la livraison : montant réellement réclamé (même règle de date pour les espèces). */
export const speedPart = (o, comm, from) => o.paid === 'wallet' || o.status !== 3 ? split(o, comm).speed : cashDue(o, comm, from);
/** Écart non réclamé sur les anciennes commandes en espèces (groupées, codes promo) : information seulement. */
export const oldGap = (orders, comm, from, H) => orders.reduce((a, o) => a + (o.status === 3 && o.paid !== 'wallet' ? split(o, rateAt(o, comm, H)).speed - cashDue(o, rateAt(o, comm, H), from) : 0), 0);
