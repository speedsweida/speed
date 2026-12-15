// Point d'entrée Cloudflare : la logique est dans core.js (testée avec les émulateurs Firebase et un faux serveur SMTP).
// Tâche planifiée : Speed Smart Dispatch (simulation, toutes les 2 minutes) — voir workers/dispatch.
// DISPATCH_SOLO = "1" (posé par le propriétaire) : le calcul passe au service séparé « speed-dispatch » (workers/dispatch/wrangler.toml), qui a sa propre limite de calcul.
import { connect } from 'cloudflare:sockets';
import { handle } from './core.js';
import { runDispatch } from '../dispatch/run.js';
import { connectCron } from '../connect/connect.js';
import { runInvoices } from '../invoices/run.js';
import { runContracts } from '../contracts/contracts.js';
export default {
  fetch: (req, env) => handle(req, env, { connect }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
<<<<<<< HEAD
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  scheduled: (ev, env, ctx) => ctx.waitUntil(env.GCP_SA ? Promise.all([runDispatch(env).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => console.log('factures', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message))]) : Promise.resolve())
=======
  scheduled: (ev, env, ctx) => ctx.waitUntil(env.GCP_SA ? Promise.all([(env.DISPATCH_SOLO === '1' ? Promise.resolve() : runDispatch(env)).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => console.log('factures', e.message))]) : Promise.resolve())
>>>>>>> pr62
};
