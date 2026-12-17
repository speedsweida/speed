// Speed Admin : commandes qui attendent vraiment un chauffeur (bouton « heure de pointe » : jamais d'alerte sans commandes réelles). Calcul pur.
import { isWS, WS } from './svcperm.js?v=__V__';
export const LEAD = 10;            // repas : recherche du livreur 10 min avant que ce soit prêt (réglable : config/dispatch.lead)
export const BUSY = 3;             // forte demande : au moins 3 commandes du MÊME service sans chauffeur, près de lui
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
