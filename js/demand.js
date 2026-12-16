// Speed Driver — demande réelle, Taxi et Repas séparés. Calcul pur (testé : tests/demand.test.mjs).
// Règle : on n'affiche que ce qui existe dans la base. Pas d'estimation, pas de « beaucoup de clients attendent » sans commandes en attente.
import { isWS, WS } from './svcperm.js?v=__V__';
export const LEAD = 10;            // repas : recherche du livreur 10 min avant que ce soit prêt (réglable : config/dispatch.lead)
export const BUSY = 3;             // forte demande : au moins 3 commandes du MÊME service sans chauffeur, près de lui
export const MIN_SUM = 20, MIN_PEAK = 5; // prévisions : au moins 20 commandes enregistrées ; heure forte : au moins 5 à cette heure
const H = 3600e3;

// un repas cherche un livreur quand il est prêt, ou « lead » minutes avant l'heure annoncée par le restaurant
export function foodDue(o, now = Date.now(), lead = LEAD) {
  if (o.service !== 'food' || !o.rid || !o.rstatus || o.rstatus === 'ready') return true;
  if (o.rstatus !== 'accepted') return false;
  return !(o.prepAt && o.prep) || now >= o.prepAt + (o.prep - lead) * 60e3;
}
// commande qui attend vraiment un chauffeur maintenant
export const waiting = (o, now = Date.now(), lead = LEAD) => o.status === 0 && !o.pid && isWS(o.service) && !(o.sched && o.sched - now > 15 * 60e3)
  && now - Math.max(+o.createdAt || 0, +o.sched || 0, +o.prepAt || 0) < 2 * H && foodDue(o, now, lead);

/** → { taxi: n, food: n, total, busy: [services en forte demande] } : near(o) filtre les commandes trop loin, svc = services du chauffeur */
export function waits(orders, { uid = '', now = Date.now(), lead = LEAD, svc = WS, near = () => true } = {}) {
  const r = { taxi: 0, food: 0, total: 0, busy: [] };
  orders.forEach(o => { if (svc.includes(o.service) && o.cid !== uid && waiting(o, now, lead) && near(o)) { r[o.service]++; r.total++; } });
  r.busy = svc.filter(s => r[s] >= BUSY); return r;
}
export const syriaHour = (now = Date.now()) => new Date(now + 3 * H).getUTCHours();
/** prévisions d'un service à partir des compteurs réels (demand/t0…t23 et f0…f23) ; null : pas encore assez de commandes */
export function forecast(D, s, now = Date.now()) {
  const k = s === 'taxi' ? 't' : 'f', val = h => D ? +D[k + ((h % 24 + 24) % 24)] || 0 : 0, all = Array.from({ length: 24 }, (_, i) => val(i));
  const sum = all.reduce((a, b) => a + b, 0), max = Math.max(...all); if (sum < MIN_SUM) return null;
  const h0 = syriaHour(now);
  return Array.from({ length: 24 }, (_, i) => { const n = val(h0 - 5 + i); return { h: ((h0 - 5 + i) % 24 + 24) % 24, n, v: n / max, now: i === 5, past: i < 5, peak: n >= MIN_PEAK && n / max >= 0.75 }; });
}
