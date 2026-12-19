// Protection contre une facture Firebase inattendue. ÉTEINTE tant que le propriétaire n'a pas posé CONSO = "1" sur le service.
// Google n'offre AUCUN plafond automatique pour Firestore : les alertes de budget préviennent, elles n'arrêtent rien et arrivent avec du retard.
// Ce service lit toutes les 10 minutes le compteur officiel (Cloud Monitoring : lectures et écritures depuis minuit, heure du Pacifique), estime la dépense
// du jour au tarif le plus cher (multi-région) et la compare au budget : CONSO_EUR_MOIS (100 € par défaut) / 30.
//   50 % : notification au propriétaire, rien ne change.
//   80 % → niveau 1 « économie » : Speed Go relit les restaurants toutes les 5 min au lieu de 90 s et ne compte plus les chauffeurs proches.
//  100 % → niveau 2 « protection » : les VISITEURS sans compte ne lisent plus que la copie gardée par Cloudflare.
// JAMAIS touchés, à aucun niveau : commandes (nouvelles et en cours), paiements, soldes, attribution, suivi, discussions, appels. Personne n'est déconnecté.
// Compteur illisible : aucun blocage (une notification). Le niveau s'éteint tout seul à minuit (Pacifique), même si ce service s'arrête.
import { gtoken, fsdb, PROJECT } from './core.js';
import { ntfy } from '../invoices/run.js';
const FREE = { r: 50000, w: 20000 }, USD = { r: .06 / 1e5, w: .18 / 1e5 }, EUR = 1.069, EVERY = 9.5 * 60e3;
/** minuit, heure du Pacifique (remise à zéro des quotas Firebase), avec l'heure d'été */
export function dayStart(now) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, +x.value])); return now - ((p.hour % 24) * 3600 + p.minute * 60 + p.second) * 1000 - now % 1000; }
export const eurOf = (r, w) => (Math.max(0, r - FREE.r) * USD.r + Math.max(0, w - FREE.w) * USD.w) / EUR;
/** niveau : part du budget du jour déjà dépensée ; « fast » : la dernière tranche de 10 min, prolongée 24 h, dépasserait 3 fois le budget (boucle, robot) */
export function levelOf(eur, budget, eur10 = 0) { const p = budget > 0 ? eur / budget : 0, fast = budget > 0 && eur10 * 144 > 3 * budget && p > .1; return { pct: Math.round(p * 100), fast, lvl: p >= 1 ? 2 : p >= .8 || fast ? 1 : 0, warn: p >= .5 || fast }; }
async function count(env, f, metric, a, b) {
  const sec = Math.max(60, Math.round((b - a) / 1000)), u = new URL(`${env.MON_BASE || 'https://monitoring.googleapis.com'}/v3/projects/${env.PROJECT || PROJECT}/timeSeries`);
  Object.entries({ filter: `metric.type="firestore.googleapis.com/document/${metric}"`, 'interval.startTime': new Date(b - sec * 1000).toISOString(), 'interval.endTime': new Date(b).toISOString(), 'aggregation.alignmentPeriod': sec + 's', 'aggregation.perSeriesAligner': 'ALIGN_SUM', 'aggregation.crossSeriesReducer': 'REDUCE_SUM' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await f(String(u), { headers: { Authorization: 'Bearer ' + await gtoken(env, f) } }); if (!r.ok) throw new Error('compteur Firebase illisible (' + r.status + ')');
  return ((await r.json()).timeSeries || []).reduce((s, t) => s + (t.points || []).reduce((x, p) => x + (+(p.value.int64Value ?? p.value.doubleValue) || 0), 0), 0);
}
let nextAt = 0; export const resetGuard = () => { nextAt = 0; };
export async function runGuard(env, deps = {}) {
  if (env.CONSO !== '1') return { off: true }; const now = deps.now || Date.now(), f = deps.fetch || fetch; if (now < nextAt) return { idle: true }; nextAt = now + EVERY;
  const db = fsdb(env, f), day = dayStart(now), id = new Date(day).toISOString().slice(0, 10), st = ((await db.get('connectusage/conso')) || { data: {} }).data, same = st.day === id, budget = (+env.CONSO_EUR_MOIS || 100) / 30;
  let r, w; try { [r, w] = await Promise.all([count(env, f, 'read_ops_count', day, now), count(env, f, 'write_ops_count', day, now)]); }
  catch (e) { if (!same || !st.err) { await ntfy(env, f, 'Speed : consommation Firebase', e.message + ' : protection des dépenses aveugle. Donner le rôle « Monitoring Viewer » au compte de service.', 'high'); await db.commit([{ path: 'connectusage/conso', data: { day: id, err: e.message.slice(0, 120), at: now }, mask: ['day', 'err', 'at'] }]); } return { err: e.message }; }
  const eur = eurOf(r, w), dt = same && st.at ? Math.max(1, (now - st.at) / 6e5) : 0, L = levelOf(eur, budget, dt && !st.err ? Math.max(0, eur - (+st.eur || 0)) / dt : 0);
  const lvl = same ? Math.max(L.lvl, +st.lvl || 0) : L.lvl, warn = L.warn && !(same && st.warn), up = lvl > (same ? +st.lvl || 0 : 0); // le niveau ne redescend pas dans la journée
  await db.commit([{ path: 'connectusage/conso', data: { day: id, r, w, eur: Math.round(eur * 100) / 100, budget: Math.round(budget * 100) / 100, pct: L.pct, lvl, warn: L.warn || (same && !!st.warn), err: '', at: now } },
    ...(up ? [{ path: 'config/conso', data: { lvl, at: now, until: day + 25 * 3600e3 } }] : [])]); // écrite seulement quand le niveau change : chaque changement est lu par toutes les applis ouvertes
  if (up || warn) await ntfy(env, f, `Speed : Firebase ${L.pct} % du budget du jour`, `${r} lectures, ${w} écritures, environ ${eur.toFixed(2)} € sur ${budget.toFixed(2)} €.` + (L.fast ? ' Hausse anormale : vérifier.' : '') + (lvl ? ` Niveau ${lvl} actif : commandes, paiements et attribution continuent normalement.` : ''), lvl ? 'high' : 'default');
  return { r, w, eur, ...L, lvl };
}
