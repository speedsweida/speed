// Coût technique estimé de Speed (administration › Centre technique) : à partir de l'activité RÉELLE chargée dans le tableau de bord
// (commandes des 7 derniers jours, chauffeurs en ligne, restaurants ouverts) et de la consommation MESURÉE par commande
// (tests/e2e/tcost.py, après les optimisations de décembre 2026). Aucune lecture en plus : seulement des calculs sur ce qui est déjà là.
// Ce n'est pas la facture : la facture réelle se lit dans la console Google Cloud (Facturation) ; c'est une alerte précoce.
export const PRICE = { r: 0.03 / 1e5, w: 0.09 / 1e5, gb: 0.12, st: 0.15 };            // USD : lecture, écriture, Go sortant, Go stocké / mois (Firestore)
export const FREE = { r: 50000, w: 20000, gbMonth: 10, st: 1, workerReq: 100000 };      // quotas gratuits (par jour, sauf mention)
// consommation mesurée par commande et par ouverture (après optimisations)
export const UNIT = { wOrder: 22, gpsW: 203, gpsR: 284, orderR: 132, fanPerDriver: 3.6, openR: 90, openKb: 2, workerReq: 12, kbPerDoc: 1.5 };
export function estimate({ perDay, drivers, restos }) {
  const N = Math.max(0, perDay || 0), D = Math.max(0, drivers || 0), R = Math.max(0, restos || 0), opens = 3 * N, U = UNIT;
  const writes = N * (U.wOrder + U.gpsW) + D * 600 + opens * 0.2;
  const reads = N * (U.orderR + U.gpsR + U.fanPerDriver * D) + opens * (U.openR + R) + D * 24 * 13 + 2 * 20000; // + 2 ouvertures de l'administration par jour
  const egGbMonth = (opens * R * U.openKb + 0.4 * opens * 12 * 14 * 0.5 + N * (U.orderR + U.gpsR + U.fanPerDriver * D) * U.kbPerDoc) / 1e6 * 30;
  const stGb = N * 365 * 5 / 1e6;
  const c = { reads: Math.max(0, reads - FREE.r) * 30 * PRICE.r, writes: Math.max(0, writes - FREE.w) * 30 * PRICE.w,
    egress: Math.max(0, egGbMonth - FREE.gbMonth) * PRICE.gb, storage: Math.max(0, stGb - FREE.st) * PRICE.st, worker: N * U.workerReq > FREE.workerReq * 0.9 ? 5 : 0 };
  const total = Object.values(c).reduce((a, x) => a + x, 0);
  return { c, total, perOrder: N ? total / (N * 30) : 0, reads, writes, egGbMonth, stGb, workerReq: N * U.workerReq,
    spark: { r: reads / FREE.r, w: writes / FREE.w, eg: egGbMonth / FREE.gbMonth } };
}
// activité réelle : moyenne par jour des 7 derniers jours (commandes non annulées)
export function activity(orders, pros, restos, now = Date.now()) {
  const wk = (orders || []).filter(o => (o.createdAt || 0) >= now - 7 * 864e5 && o.status !== -1).length;
  const on = (pros || []).filter(p => p.online && p.status === 'approved' && now - (p.seen || p.updatedAt || 0) < 15 * 60e3).length;
  return { perDay: wk / 7, drivers: on, restos: (restos || []).filter(r => r.status === 'approved' && r.open).length };
}
// budget mensuel choisi par le propriétaire (gardé sur cet appareil : ce chiffre n'a pas à être lu par les applis)
export const budget = { get: () => { try { return +localStorage.getItem('speed-cost-budget') || 0; } catch (e) { return 0; } }, set: v => { try { localStorage.setItem('speed-cost-budget', String(Math.max(0, +v || 0))); } catch (e) {} } };
// alerte : budget dépassé, ou quota gratuit presque atteint (au-delà, sur l'offre gratuite Spark, l'appli s'arrête jusqu'au lendemain)
export function alerts(e, b = budget.get()) {
  const L = [];
  if (b > 0 && e.total > b) L.push(['budget', e.total, b]);
  if (e.spark.r > 0.8) L.push(['reads', e.reads, FREE.r]);
  if (e.spark.w > 0.8) L.push(['writes', e.writes, FREE.w]);
  if (e.spark.eg > 0.8) L.push(['egress', e.egGbMonth, FREE.gbMonth]);
  return L;
}
