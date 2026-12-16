// Point d'entrée Cloudflare : la logique est dans core.js (testée avec les émulateurs Firebase et un faux serveur SMTP).
// Tâche planifiée chaque minute : Speed Smart Dispatch (envoi automatique aux chauffeurs) ; toutes les 2 minutes, comme avant : les autres tâches — voir workers/dispatch.
// DISPATCH_SOLO = "1" (posé par le propriétaire) : le calcul passe au service séparé « speed-dispatch » (workers/dispatch/wrangler.toml), qui a sa propre limite de calcul.
import { connect } from 'cloudflare:sockets';
import { handle } from './core.js';
import { tick, kick } from '../dispatch/loop.js';
import { connectCron } from '../connect/connect.js';
import { runInvoices } from '../invoices/run.js';
import { runContracts } from '../contracts/contracts.js';
const log = e => console.log('dispatch', e.message);
export default {
  // kick : refus d'un chauffeur, commande à envoyer tout de suite → nouvelle recherche immédiate, sans attendre la minute suivante
  fetch: (req, env, ctx) => handle(req, env, { connect, kick: () => ctx.waitUntil(env.GCP_SA ? kick({ ...env, TICK_MIN: '1' }).catch(log) : Promise.resolve()) }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  scheduled: (ev, env, ctx) => ctx.waitUntil(env.GCP_SA ? Promise.all([env.DISPATCH_SOLO === '1' ? Promise.resolve() : tick({ ...env, TICK_MIN: '1' }, {}, new Date(ev.scheduledTime).getUTCMinutes() % 2 ? 44 : 34).catch(log), ...(new Date(ev.scheduledTime).getUTCMinutes() % 2 ? [] : [connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => console.log('factures', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message))])]) : Promise.resolve())
};
