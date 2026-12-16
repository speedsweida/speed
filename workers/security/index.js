// Point d'entrée Cloudflare : la logique est dans core.js (testée avec les émulateurs Firebase et un faux serveur SMTP).
// Tâche planifiée : Speed Smart Dispatch (simulation, toutes les 2 minutes) — voir workers/dispatch.
// DISPATCH_SOLO = "1" (posé par le propriétaire) : le calcul passe au service séparé « speed-dispatch » (workers/dispatch/wrangler.toml), qui a sa propre limite de calcul.
import { connect } from 'cloudflare:sockets';
import { handle, gtoken } from './core.js';
import { runDispatch } from '../dispatch/run.js';
import { autoTick } from '../dispatch/auto.js';
import { offerNotify } from '../push/push.js';
import { connectCron } from '../connect/connect.js';
import { runInvoices } from '../invoices/run.js';
import { runContracts } from '../contracts/contracts.js';
const ODD = '1-59/2 * * * *';
export default {
  fetch: (req, env) => handle(req, env, { connect }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  // + attribution automatique taxi / repas (workers/dispatch/auto.js) : chaque minute, en secours des événements envoyés par les applis.
  //   Minutes impaires : elle seule ; minutes paires : avec les autres tâches, comme avant.
  // Jeton Google demandé une seule fois AVANT les tâches : sinon chacune signe le sien en même temps (calcul multiplié, limite gratuite 10 ms)
  scheduled: (ev, env, ctx) => ctx.waitUntil(env.GCP_SA ? gtoken(env, fetch).catch(() => {}).then(() => Promise.all([autoTick(env, { notify: offerNotify(env, {}), passes: ev.cron === ODD ? 2 : 1, max: ev.cron === ODD ? 6 : 3, calls: ev.cron === ODD ? 32 : 20 }).catch(e => console.log('auto', e.message)), ...(ev.cron === ODD ? [] : [(env.DISPATCH_SOLO === '1' ? Promise.resolve() : runDispatch(env)).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => console.log('factures', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message))])])) : Promise.resolve())
};
