// Quand chercher : chaque minute (tâche planifiée) avec un 2e passage 30 s plus tard s'il reste des commandes, et tout de suite
// à chaque événement (taxi demandé, repas à envoyer, refus). Offre gratuite de Cloudflare : 50 requêtes par exécution, partagées ici.
import { runDispatch } from './run.js';
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Passage planifié. max : requêtes disponibles (moins quand d'autres tâches tournent dans la même exécution). */
export async function tick(env, deps = {}, max = 44) {
  const budget = deps.budget || { n: 0, max }, sleep = deps.sleep || wait, a = await runDispatch(env, { ...deps, budget });
  if (!a.live || !(a.open > 0) || budget.n + 16 > budget.max) return [a];
  await sleep(30e3); return [a, await runDispatch(env, { ...deps, budget, ...(deps.now ? { now: deps.now + 30e3 } : {}) })];
}
/** Recherche immédiate (max plus bas : l'événement lui-même a déjà fait quelques requêtes). Si un autre passage est en cours, on réessaie quelques secondes : la demande n'attend pas la minute suivante. */
export async function kick(env, deps = {}) {
  const budget = deps.budget || { n: 0, max: 34 }, sleep = deps.sleep || wait; let r;
  for (let i = 0; i < 6; i++) { r = await runDispatch(env, { ...deps, budget }); if (r.skipped !== 'busy' || budget.n + 16 > budget.max) return r; await sleep(1200 + Math.random() * 1200); }
  return r;
}
