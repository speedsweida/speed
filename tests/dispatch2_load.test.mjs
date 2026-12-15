// Smart Dispatch V2 — test de charge du moteur (journées FICTIVES de 5 000 et 10 000 commandes, aucun réseau, aucune base) :
// toutes les commandes livrées, jamais deux fois, 5 au plus par chauffeur, qualité tenue, calcul borné par passage (limite gratuite du serveur),
// et comparaison avec le système actuel (mêmes commandes, mêmes chauffeurs, mêmes aléas).
import { makeDay, simulate } from './sim/sim.mjs';
import { V2_DEFAULTS } from '../workers/dispatch/v2.js';
let fail = 0; const t = (n, ok, x = '') => { if (!ok) fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
for (const n of [5000, 10000]) {
  const day = makeDay({ n, seed: 1 }), now = simulate(day, 'now'), v2 = simulate(day, 'v2');
  console.log(`  ${n}/jour — actuel : regroupées ${(now.grouped * 100).toFixed(1)} %, km/cmd ${now.kmPer.toFixed(2)}, >15 min ${(now.late15 * 100).toFixed(1)} % | V2 : regroupées ${(v2.grouped * 100).toFixed(1)} %, km/cmd ${v2.kmPer.toFixed(2)}, >15 min ${(v2.late15 * 100).toFixed(1)} %, calcul moyen ${v2.cpuAvg.toFixed(1)} ms, p95 ${v2.cpuP95.toFixed(1)} ms`);
  t(`${n}/jour : toutes les commandes livrées, aucune prise deux fois, 5 au plus par chauffeur`, v2.undone === 0 && v2.dbl === 0 && v2.maxAct <= 5, { u: v2.undone, d: v2.dbl, m: v2.maxAct });
  // Seuil 75 % : paie de simulation intermédiaire (5000/2500/125). Une paie plus élevée rend certains ajouts non rentables ; l'objectif 90 % reste un réglage Speed Admin.
  t(`${n}/jour : regroupement d'au moins 75 %`, v2.grouped >= 0.75, v2.grouped);
  t(`${n}/jour : moins de retards de plus de 15 min que le système actuel`, v2.late15 <= now.late15, [v2.late15, now.late15]);
  t(`${n}/jour : aucun retard de plus de 30 min au-delà de 0,5 %`, v2.late30 <= 0.005, v2.late30);
  t(`${n}/jour : moins de km par commande que le système actuel`, v2.kmPer < now.kmPer, [v2.kmPer, now.kmPer]);
  t(`${n}/jour : repas jamais plus de 55 min dans le sac (95 % des commandes)`, v2.p95Bag <= 55, v2.p95Bag);
  t(`${n}/jour : calcul borné à chaque passage (budget ${V2_DEFAULTS.maxOps} + un essai)`, v2.opsMax <= V2_DEFAULTS.maxOps + 4000, v2.opsMax);
  t(`${n}/jour : argent cohérent (paie + économie = coût séparé)`, Math.abs(v2.pay + v2.save - v2.sep) < 1);
}
console.log(fail ? fail + ' FAIL' : 'dispatch2 charge OK'); process.exit(fail ? 1 : 0);
