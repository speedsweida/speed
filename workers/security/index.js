// Point d'entrée Cloudflare : la logique est dans core.js (testée avec les émulateurs Firebase et un faux serveur SMTP).
// Tâche planifiée : Speed Smart Dispatch (simulation, toutes les 2 minutes) — voir workers/dispatch.
// DISPATCH_SOLO = "1" (posé par le propriétaire) : le calcul passe au service séparé « speed-dispatch » (workers/dispatch/wrangler.toml), qui a sa propre limite de calcul.
import { connect } from 'cloudflare:sockets';
import { handle, gtoken } from './core.js';
import { runDispatch } from '../dispatch/run.js';
import { autoDispatch, autoCron } from '../dispatch/auto.js';
import { connectCron } from '../connect/connect.js';
import { runInvoices } from '../invoices/run.js';
import { runDrivers } from '../invoices/drivers.js';
import { runContracts } from '../contracts/contracts.js';
export default {
  fetch: (req, env) => handle(req, env, { connect, auto: autoDispatch }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  // Deux tâches SÉPARÉES (wrangler.toml, « crons ») : chacune a sa propre limite gratuite (10 ms de calcul, 50 requêtes).
  // Jeton Google demandé une seule fois AVANT les tâches : sinon chacune signe le sien en même temps (calcul multiplié).
  // Les règlements chauffeurs passent seulement quand les factures des restaurants n'ont rien à faire (jamais deux gros calculs dans le même passage).
  // UN_MINUTEUR : version d'essai seulement (Cloudflare gratuit accepte 5 tâches planifiées par compte) : mêmes tâches avec un seul minuteur.
  scheduled: (ev, env, ctx) => ctx.waitUntil(!env.GCP_SA ? Promise.resolve() : gtoken(env, fetch).catch(() => {}).then(async () => {
    if (ev.cron === '* * * * *') { await autoCron(env, {}, env.UN_MINUTEUR === '1' ? 1 : 3).then(r => r.offers && console.log('auto', JSON.stringify(r))).catch(e => console.log('auto', e.message)); if (env.UN_MINUTEUR !== '1' || new Date(ev.scheduledTime).getUTCMinutes() % 2) return; }
    return Promise.all([(env.DISPATCH_SOLO === '1' ? Promise.resolve() : runDispatch(env)).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)),
      runInvoices(env).catch(e => (console.log('factures', e.message), { idle: true })).then(r => r && r.idle ? runDrivers(env) : 0).catch(e => console.log('chauffeurs', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message))]);
  }))
};
