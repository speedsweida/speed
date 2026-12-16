// Plusieurs écoutes lisent la même commande (mes commandes, course en cours, restaurant, équipe…). Sur un réseau lent, l'une peut encore montrer
// l'ancien état quand l'autre a déjà reçu le nouveau. Avant, la dernière lue gagnait : une commande livrée pouvait redevenir « en route » un instant,
// ou jusqu'au retour de l'écoute. Règle : on garde toujours l'état le plus avancé (terminée / annulée > en route > acceptée > en recherche).
// Retour en recherche voulu (chauffeur retiré par l'équipe) : toutes les écoutes le reçoivent, il reste donc visible.
const R = { new: 0, accepted: 1, ready: 2, picked: 3, rejected: 3 };
export const rank = o => (o.status === -1 || o.status === 3 ? 100 : (+o.status || 0) * 10) + (R[o.rstatus] || 0);
export function mergeLists(lists, ok = () => true) {
  const m = new Map(); for (const L of lists) for (const o of L || []) { if (!ok(o)) continue; const p = m.get(o.id); if (!p || rank(o) >= rank(p)) m.set(o.id, o); } return [...m.values()];
}
