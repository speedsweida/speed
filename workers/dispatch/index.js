// Service Cloudflare séparé « speed-dispatch » (PAS encore publié) : Smart Dispatch V2 seul, toutes les minutes, avec sa propre limite
// de calcul (10 ms par passage sur l'offre gratuite) au lieu de la partager avec les autres tâches de « speed-security ».
// Activation (après accord du propriétaire, offre gratuite, aucun service payant) : voir docs/DISPATCH-V2.md.
import { runDispatch } from './run.js';
export default {
  fetch: () => new Response('speed-dispatch', { status: 200 }),
  scheduled: (ev, env, ctx) => ctx.waitUntil(env.GCP_SA ? runDispatch({ ...env, TICK_MIN: env.TICK_MIN || '1' }).catch(e => console.log('dispatch', e.message)) : Promise.resolve())
};
