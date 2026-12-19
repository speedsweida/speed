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
import { runGuard } from './conso.js';
export default {
  fetch: (req, env, ctx) => handle(req, env, { connect, auto: autoDispatch, ctx }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
  // + consommation Firebase (conso.js) : rien tant que CONSO = "1" n'est pas posé par le propriétaire
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  // Deux tâches SÉPARÉES (wrangler.toml, « crons ») : chacune a sa propre limite gratuite (10 ms de calcul, 50 requêtes).
  // Jeton Google demandé une seule fois AVANT les tâches : sinon chacune signe le sien en même temps (calcul multiplié).
  scheduled: (ev, env, ctx) => ctx.waitUntil(!env.GCP_SA ? Promise.resolve() : gtoken(env, fetch).catch(() => {}).then(async () => {
    // version d'essai seulement : un seul minuteur (Cloudflare gratuit en accepte 5 par compte). Mêmes tâches : l'envoi, puis les autres les minutes paires.
    if (env.UN_MINUTEUR === '1') { await autoCron(env, {}, 1).catch(e => console.log('auto', e.message)); if (new Date(ev.scheduledTime).getUTCMinutes() % 2) return; }
    return ev.cron === '* * * * *' && env.UN_MINUTEUR !== '1'
    ? autoCron(env).then(r => r.offers && console.log('auto', JSON.stringify(r))).catch(e => console.log('auto', e.message))
    : Promise.all([(env.DISPATCH_SOLO === '1' ? Promise.resolve() : runDispatch(env)).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => (console.log('factures', e.message), { idle: true })).then(r => r && r.idle ? runDrivers(env) : 0).catch(e => console.log('chauffeurs', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message)), runGuard(env).catch(e => console.log('consommation', e.message))]); }))
};
