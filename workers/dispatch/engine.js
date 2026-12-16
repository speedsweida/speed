// Speed Smart Dispatch — moteur de décision (code pur, sans accès réseau : testable et identique en simulation et en réel).
// Pour chaque commande à attribuer, il décide QUAND chercher un chauffeur (heure de préparation − temps du trajet du chauffeur)
// et QUI choisir (temps réel jusqu'au restaurant, sens de circulation, commandes déjà transportées, véhicule, capacité),
// avec regroupement de 2 commandes au plus quand cela ne retarde pas trop la première et ne fait pas un détour excessif.
// Les règles de rémunération ne sont PAS appliquées ici : le moteur propose seulement un supplément indicatif (configurable).

export const DEFAULTS = {
  mode: 'off',          // off | sim (simulation, aucune action sur les commandes) | live (désactivé tant que le propriétaire ne l'autorise pas)
  lead: 10,             // délai normal avant que la commande soit prête (min)
  buffer: 2,            // marge : le chauffeur arrive un peu avant que ce soit prêt (min)
  acceptMin: 1,         // temps moyen pour qu'un chauffeur accepte (min)
  radius: 8,            // rayon de recherche des chauffeurs (km, par la route)
  maxBatch: 2,          // commandes simultanées par chauffeur
  batch: true,          // regroupement activé
  maxRestKm: 1.5,       // distance maximale entre deux restaurants regroupés (km)
  maxDetourMin: 8,      // détour maximal pour le chauffeur (min)
  maxExtraDelayMin: 10, // retard supplémentaire maximal pour le premier client (min)
  kmh: 25,              // vitesse moyenne en ville et entre villages (km/h)
  roadF: 1.35,          // distance par la route ≈ vol d'oiseau × 1,35 (quand l'itinéraire réel n'est pas connu)
  bonusPct: 50,         // supplément indicatif du chauffeur par commande ajoutée (% de la part normale) — information seulement
  offerSec: 30          // temps de réponse d'un chauffeur avant de passer au suivant
};
const R = Math.PI / 180;
export const hav = (a, b) => { const dl = (b.lat - a.lat) * R, dn = (b.lon - a.lon) * R, h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dn / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); };
const brg = (a, b) => { const y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R), x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R); return (Math.atan2(y, x) / R + 360) % 360; };
const adiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// temps de trajet (min) : matrice réelle si fournie (OSRM), sinon estimation par la route
export function travel(c, a, b, M) {
  if (M) { const k = M(a, b); if (k) return k; }
  const km = hav(a, b) * c.roadF; return { km, min: km / c.kmh * 60 };
}
// heure à laquelle la commande sera prête
export function readyAt(o, now) {
  // commande programmée : jamais avant l'heure demandée (même règle que les téléphones : recherche 15 min avant)
  const at = o.sched ? o.sched - 5 * 60e3 : 0; if (at > now) return Math.max(at, o.rstatus !== 'ready' && o.service === 'food' && o.prepAt && o.prep ? o.prepAt + o.prep * 60e3 : 0);
  if (o.rstatus === 'ready' || o.service !== 'food') return now;
  // retard habituel du restaurant (appris de ses commandes passées) ajouté à son temps annoncé
  if (o.prepAt && o.prep) return o.prepAt + (o.prep + Math.max(0, Math.min(30, +o.pLate || 0))) * 60e3;
  return now + (o.prep || 15) * 60e3;
}
// meilleur ordre des arrêts pour 2 commandes (chaque retrait avant sa livraison) depuis la position du chauffeur
export function bestRoute(c, start, jobs, M) {
  // jobs : [{ id, A (retrait, null si déjà récupérée), B (livraison), readyAt }]
  const stops = []; jobs.forEach(j => { if (j.A) stops.push({ k: 'p', id: j.id, pt: j.A, ready: j.readyAt }); stops.push({ k: 'd', id: j.id, pt: j.B }); });
  let best = null;
  const perm = (rest, seq) => {
    if (!rest.length) { let t = 0, km = 0, cur = start; const eta = {}; for (const s of seq) { const tr = travel(c, cur, s.pt, M); t += tr.min; km += tr.km; if (s.k === 'p' && s.ready) t = Math.max(t, (s.ready - c.now) / 60e3); if (s.k === 'd') eta[s.id] = t; cur = s.pt; }
      if (!best || t < best.min) best = { seq: seq.map(s => ({ k: s.k, id: s.id, lat: s.pt.lat, lon: s.pt.lon })), min: t, km, eta }; return; }
    rest.forEach((s, i) => { if (s.k === 'd' && rest.some(x => x.k === 'p' && x.id === s.id)) return; perm([...rest.slice(0, i), ...rest.slice(i + 1)], [...seq, s]); });
  };
  perm(stops, []);
  return best;
}

/**
 * Décisions pour toutes les commandes à attribuer.
 * orders : commandes (ouvertes et en cours) ; drivers : [{ id, lat, lon, hd, at, online, veh, cap, active: [ids] }]
 * pt(o, 'from' | 'to') : coordonnées ; M : matrice de temps optionnelle
 */
export function decide({ orders, drivers, pt, cfg = {}, now = Date.now(), M = null }) {
  const c = { ...DEFAULTS, ...cfg, now };
  // commandes à attribuer, les plus urgentes d'abord ; un chauffeur proposé dans ce tour compte comme occupé (jamais 2 propositions à la fois)
  const open = orders.filter(o => o.status === 0 && !o.pid && (!o.sched || o.sched - now < 20 * 60e3) && (o.service !== 'food' || !o.rid || ['accepted', 'ready'].includes(o.rstatus)))
    .sort((a, b) => readyAt(a, now) - readyAt(b, now));
  const taken = {};
  const byId = Object.fromEntries(orders.map(o => [o.id, o]));
  const out = [];
  for (const o of open) {
    const A = pt(o, 'from'), B = pt(o, 'to') || A; if (!A) continue;
    const ready = readyAt(o, now), tried = new Set(o.tried || []), reasons = [];
    const cands = [];
    for (const d of drivers) {
      if (!d.online || d.lat == null || tried.has(d.id) || now - (d.at || 0) > 10 * 60e3) continue;
      if (o.nveh != null && o.nveh > 0 && (d.veh || 0) !== o.nveh) continue;
      // Taxi / Repas : services choisis et autorisés publiés par Speed Driver (pos.svc) ; ancienne version (null) : comme avant, les règles vérifient à l'acceptation
      if (Array.isArray(d.svc) && (o.service === 'taxi' || o.service === 'food') && !d.svc.includes(o.service)) continue;               // véhicule demandé (camionnette…)
      const act = [...(d.active || []), ...(taken[d.id] || [])].map(id => byId[id]).filter(Boolean), cap = Math.min(c.maxBatch, d.cap || c.maxBatch);
      if (act.length >= cap) continue;
      const here = { lat: d.lat, lon: d.lon }, reach = travel(c, here, A, M);
      if (reach.km > c.radius) continue;
      let score, info = {};
      if (!act.length) {
        // libre : arrivée au restaurant au plus près de l'heure de préparation
        const arrive = reach.min + c.acceptMin, waitMin = Math.max(0, (ready - now) / 60e3 - arrive), lateMin = Math.max(0, arrive - (ready - now) / 60e3);
        let head = 0; if (d.hd != null && reach.km > 0.6) { const ad = adiff(d.hd, brg(here, A)); if (ad > 120) head = 2; else if (ad > 75) head = 1; } // roule dans l'autre sens : demi-tour
        score = reach.min + lateMin * 1.5 + waitMin * 0.15 + head;
        info = { kind: 'single', reachKm: +reach.km.toFixed(2), reachMin: +reach.min.toFixed(1), head };
      } else {
        // regroupement : une seule commande en cours, repas, restaurants proches ou nouvelle commande sur l'itinéraire
        if (!c.batch || act.length !== 1 || o.service !== 'food' || act[0].service !== 'food') continue;
        const x = act[0], XA = pt(x, 'from'), XB = pt(x, 'to') || XA; if (!XA || !XB) continue;
        const sameR = x.rid && x.rid === o.rid, restKm = hav(XA, A);
        const xPicked = x.status === 2;
        if (!sameR && restKm > c.maxRestKm && !xPicked) continue;
        // destinations dans des directions opposées : pas de regroupement
        if (hav(A, B) > 1 && hav(XA, XB) > 1 && adiff(brg(A, B), brg(XA, XB)) > 100) { reasons.push(`${d.id}: regroupement refusé (destinations opposées)`); continue; }
        const solo = bestRoute(c, here, [{ id: x.id, A: xPicked ? null : XA, B: XB, readyAt: readyAt(x, now) }], M);
        const both = bestRoute(c, here, [{ id: x.id, A: xPicked ? null : XA, B: XB, readyAt: readyAt(x, now) }, { id: o.id, A, B, readyAt: ready }], M);
        const alone = travel(c, A, B, M).min;
        const detour = both.min - solo.min - alone, extra = both.eta[x.id] - solo.eta[x.id];
        if (extra > c.maxExtraDelayMin || detour > c.maxDetourMin) { reasons.push(`${d.id}: regroupement refusé (retard +${Math.round(extra)} min, détour ${Math.round(detour)} min)`); continue; }
        // gain : kilomètres évités par rapport à un 2e chauffeur venant du même point
        const saveKm = Math.max(0, travel(c, here, A, M).km + travel(c, A, B, M).km - (both.km - solo.km));
        score = both.eta[o.id] - 3 + Math.max(0, extra) * 0.8;
        info = { kind: 'batch', with: x.id, sameR, restKm: +restKm.toFixed(2), detourMin: +Math.max(0, detour).toFixed(1), extraDelayMin: +Math.max(0, extra).toFixed(1), route: both.seq, totalKm: +both.km.toFixed(2), totalMin: +both.min.toFixed(1), saveKm: +saveKm.toFixed(2), bonusPct: c.bonusPct };
      }
      cands.push({ pid: d.id, score: +score.toFixed(2), ...info });
    }
    cands.sort((a, b) => a.score - b.score);
    const best = cands[0] || null;
    // quand chercher : le chauffeur le plus adapté doit arriver quand c'est prêt (ou un peu avant) ; sinon délai normal
    const lead = best && best.kind === 'single' ? Math.max(3, best.reachMin + c.acceptMin + c.buffer) : c.lead;
    const startAt = o.service === 'food' && o.rstatus !== 'ready' ? ready - lead * 60e3 : now;
    // ancien système : chauffeur le plus proche à vol d'oiseau, dès l'acceptation du restaurant
    let old = null; for (const d of drivers) { if (!d.online || d.lat == null || tried.has(d.id) || (d.active || []).length) continue; const k = hav(d, A); if (!old || k < old.km) old = { pid: d.id, km: +k.toFixed(2) }; }
    if (!best) reasons.push('aucun chauffeur disponible dans le rayon');
    if (best && now >= startAt) (taken[best.pid] = taken[best.pid] || []).push(o.id);
    out.push({ oid: o.id, no: o.no || '', action: !best ? 'none' : now >= startAt ? 'offer' : 'wait', startAt, readyAt: ready, lead: +lead.toFixed(1), best, next: cands.slice(1, 4).map(x => x.pid), old, reasons: reasons.slice(0, 5) });
  }
  return out;
}
