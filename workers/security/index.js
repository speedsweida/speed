// Point d'entrée Cloudflare : la logique est dans core.js (testée avec les émulateurs Firebase et un faux serveur SMTP).
// Tâche planifiée : Speed Smart Dispatch (simulation, toutes les 2 minutes) — voir workers/dispatch.
// DISPATCH_SOLO = "1" (posé par le propriétaire) : le calcul passe au service séparé « speed-dispatch » (workers/dispatch/wrangler.toml), qui a sa propre limite de calcul.
import { connect } from 'cloudflare:sockets';
import { handle, gtoken } from './core.js';
import { runDispatch } from '../dispatch/run.js';
import { autoTick, autoSweep } from '../dispatch/auto.js';
import { offerNotify } from '../push/push.js';
import { connectCron } from '../connect/connect.js';
import { runInvoices } from '../invoices/run.js';
import { runDrivers } from '../invoices/drivers.js';
import { runContracts } from '../contracts/contracts.js';
// Trois tâches planifiées SÉPARÉES : sur l'offre gratuite, chacune a sa propre limite (10 ms de calcul, 50 requêtes). Mêmes textes que « crons » de wrangler.toml.
const HALF = '0-58 * * * *', OTHERS = '*/2 * * * *', wait = ms => new Promise(r => setTimeout(r, ms));
export default {
  fetch: (req, env) => handle(req, env, { connect }),
  // + Speed Connect : appels oubliés (coupés), consommation Cloudflare et seuils du quota
  // + facturation hebdomadaire des restaurants (lundi 00:15–06:00, heure de Syrie ; factures « en attente de validation » seulement)
  // + contrats : une fois par heure, échéances et copies en attente (rien tant que config/contracts.on est éteint)
  // + attribution automatique taxi / repas (workers/dispatch/auto.js), en secours des événements envoyés par les applis : un contrôle au début de
  //   chaque minute (« * * * * * ») et un au milieu des minutes paires (HALF), 6 commandes au plus par contrôle, calculées ensemble : chaque commande a déjà sa propre recherche immédiate, et les téléphones prennent le relais après 75 s.
  //   Minutes impaires : HALF cherche seulement les commandes ouvertes absentes de la file (événement perdu), jamais avec un autre calcul.
  // Jeton Google demandé une seule fois AVANT les tâches : sinon chacune signe le sien en même temps (calcul multiplié)
  scheduled: (ev, env, ctx) => ctx.waitUntil(!env.GCP_SA ? Promise.resolve() : gtoken(env, fetch).catch(() => {}).then(async () => {
    // version d'essai seulement : un seul minuteur (Cloudflare gratuit en accepte 5 par compte, la production en utilise 4). Mêmes tâches, l'une après l'autre.
    if (env.UN_MINUTEUR === '1') { await autoTick(env, { notify: offerNotify(env, {}), max: 6, calls: 30 }).catch(e => console.log('auto', e.message)); if (new Date(ev.scheduledTime).getUTCMinutes() % 2) return autoSweep(env).catch(e => console.log('auto', e.message)); }
    else if (ev.cron !== OTHERS) { if (ev.cron === HALF) { if (new Date(ev.scheduledTime).getUTCMinutes() % 2) return autoSweep(env).catch(e => console.log('auto', e.message)); await wait(28e3); } return autoTick(env, { notify: offerNotify(env, {}), max: 6, calls: 45 }).catch(e => console.log('auto', e.message)); }
    return Promise.all([(env.DISPATCH_SOLO === '1' ? Promise.resolve() : runDispatch(env)).catch(e => console.log('dispatch', e.message)), connectCron(env).catch(e => console.log('connect', e.message)), runInvoices(env).catch(e => (console.log('factures', e.message), { idle: true })).then(r => r && r.idle ? runDrivers(env) : 0).catch(e => console.log('chauffeurs', e.message)), runContracts(env, { connect }).catch(e => console.log('contrats', e.message))]);
  }))
};
