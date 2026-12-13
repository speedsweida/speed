// Speed Smart Dispatch : tests du moteur de décision (aucune donnée réelle, aucune écriture)
import { decide, bestRoute, DEFAULTS, readyAt } from '../workers/dispatch/engine.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const now = 1_800_000_000_000, min = 60e3;
const PL = { r1: { lat: 32.7089, lon: 36.5694 }, r2: { lat: 32.7100, lon: 36.5700 }, far: { lat: 32.8525, lon: 36.6283 }, c1: { lat: 32.7278, lon: 36.5761 }, c2: { lat: 32.7300, lon: 36.5770 }, c3: { lat: 32.6600, lon: 36.5600 } };
const pt = (o, w) => PL[o[w]] || null;
const food = (id, x) => ({ id, no: id, service: 'food', status: 0, rid: 'R1', rstatus: 'accepted', from: 'r1', to: 'c1', prepAt: now, prep: 20, tried: [], ...x });
const drv = (id, km, x) => ({ id, lat: 32.7089 - km / 111, lon: 36.5694, hd: 0, at: now, online: true, veh: 0, active: [], ...x });

// 1) attribution selon le temps de préparation
let D = decide({ orders: [food('o1')], drivers: [drv('d1', 1.5)], pt, now });
t('prep 20 min, driver ~5 min away: wait (no offer yet)', D[0].action === 'wait' && D[0].best.pid === 'd1', D);
const ld = D[0].lead; t('search starts so the driver arrives when it is ready (lead = trip + accept + margin)', ld > 5 && ld < 10 && Math.abs(D[0].startAt - (now + 20 * min - ld * min)) < 1000, D[0]);
D = decide({ orders: [food('o1')], drivers: [drv('d1', 1.5, { at: now + 15 * min })], pt, now: now + 15 * min });
t('closer to ready time: offer now', D[0].action === 'offer', D[0]);
D = decide({ orders: [food('o1', { rstatus: 'ready' })], drivers: [drv('d1', 1.5)], pt, now });
t('restaurant says ready earlier: search immediately', D[0].action === 'offer', D[0]);
D = decide({ orders: [food('o1', { prep: 40 })], drivers: [drv('d1', 1.5)], pt, now });
t('prep time changed: start time recomputed', D[0].startAt > now + 30 * min, D[0]);
D = decide({ orders: [food('o1')], drivers: [], pt, now });
t('no driver: normal 10-minute lead, explained', D[0].action !== 'offer' && D[0].lead === DEFAULTS.lead && D[0].reasons[0].includes('aucun'), D[0]);

// 2) choix du chauffeur : pas seulement le plus proche à vol d'oiseau
D = decide({ orders: [food('o1', { rstatus: 'ready' })], drivers: [drv('near-away', 1.0, { hd: 180 }), drv('near-toward', 1.1, { hd: 0 })], pt, now });
t('driver heading towards the restaurant preferred over one driving away', D[0].best.pid === 'near-toward' && D[0].old.pid === 'near-away', D[0]);
D = decide({ orders: [food('o1', { rstatus: 'ready', tried: ['d1'] })], drivers: [drv('d1', 0.5), drv('d2', 2)], pt, now });
t('driver who refused / did not answer is skipped: next one', D[0].best.pid === 'd2', D[0]);
D = decide({ orders: [food('o1', { rstatus: 'ready' })], drivers: [drv('d1', 0.5, { at: now - 20 * min }), drv('d2', 2)], pt, now });
t('driver without recent GPS position is not chosen', D[0].best.pid === 'd2', D[0]);
D = decide({ orders: [food('o1', { rstatus: 'ready' })], drivers: [drv('d1', 20)], pt, now });
t('driver outside the search radius is not chosen', D[0].action === 'none', D[0]);
D = decide({ orders: [{ ...food('o1', { rstatus: 'ready' }), service: 'parcel', rid: null, nveh: 3 }], drivers: [drv('car', 0.5, { veh: 0 }), drv('van', 3, { veh: 3 })], pt, now });
t('vehicle type respected (van order → van)', D[0].best.pid === 'van', D[0]);
D = decide({ orders: [food('o1', { rstatus: 'ready' }), food('o2', { rstatus: 'ready', to: 'c3' })], drivers: [drv('d1', 0.5)], pt, now, cfg: { batch: false } });
t('one driver never receives two offers at once (no batching)', D.filter(x => x.action === 'offer' && x.best && x.best.pid === 'd1').length === 1, D);

// 3) regroupement
const carrying = food('x1', { status: 1, pid: 'd1', rstatus: 'ready' });
D = decide({ orders: [carrying, food('o2', { rstatus: 'ready', to: 'c2' })], drivers: [drv('d1', 0.2, { active: ['x1'] }), drv('d2', 3)], pt, now });
t('same restaurant, same direction: batched with the driver already there', D[0].best.kind === 'batch' && D[0].best.pid === 'd1' && D[0].best.with === 'x1', D[0]);
t('batch shows route order, total distance/time, km saved and indicative bonus', D[0].best.route.length === 4 && D[0].best.totalKm > 0 && D[0].best.saveKm > 0 && D[0].best.bonusPct === 50, D[0].best);
D = decide({ orders: [carrying, food('o2', { rstatus: 'ready', to: 'c3' })], drivers: [drv('d1', 0.2, { active: ['x1'] }), drv('d2', 3)], pt, now });
t('opposite direction: no batch (delay too long), single driver instead', D[0].best.pid === 'd2' && D[0].reasons.some(r => r.includes('refusé')), D[0]);
D = decide({ orders: [carrying, food('x2', { status: 1, pid: 'd1' }), food('o3', { rstatus: 'ready', to: 'c2' })], drivers: [drv('d1', 0.2, { active: ['x1', 'x2'] })], pt, now });
t('capacity: never more than 2 orders per driver', D[0].action === 'none', D[0]);
D = decide({ orders: [carrying, food('o2', { rstatus: 'ready', to: 'c2' })], drivers: [drv('d1', 0.2, { active: ['x1'] })], pt, now, cfg: { batch: false } });
t('batching can be switched off', D[0].action === 'none', D[0]);
D = decide({ orders: [{ ...carrying, rid: 'R2', from: 'far' }, food('o2', { rstatus: 'ready', to: 'c2' })], drivers: [drv('d1', 0.2, { active: ['x1'] })], pt, now });
t('restaurants too far apart: no batch', D[0].action === 'none', D[0]);

// 4) itinéraire : chaque retrait avant sa livraison, ordre le plus court
const br = bestRoute({ ...DEFAULTS, now }, PL.r1, [{ id: 'a', A: PL.r1, B: PL.c1, readyAt: now }, { id: 'b', A: PL.r2, B: PL.c2, readyAt: now }]);
const pos = (k, id) => br.seq.findIndex(s => s.k === k && s.id === id);
t('route: pick-ups before their drops', pos('p', 'a') < pos('d', 'a') && pos('p', 'b') < pos('d', 'b'), br.seq);
t('route: both pick-ups first when restaurants are close', pos('p', 'a') < 2 && pos('p', 'b') < 2, br.seq);
t('ready time of a waiting order is respected', readyAt(food('z'), now) === now + 20 * min);
t('restaurant usually 5 min late: learned delay added', readyAt(food('z', { pLate: 5 }), now) === now + 25 * min);

// Taxi / Repas : services publiés par le chauffeur (pos.svc)
{ const taxi = (id, x) => ({ id, no: id, service: 'taxi', status: 0, from: 'r1', to: 'c1', tried: [], ...x }), rdy = { rstatus: 'ready' };
  let X = decide({ orders: [food('wf', rdy)], drivers: [drv('tx', 0.5, { svc: ['taxi'] }), drv('fd', 1.5, { svc: ['food'] })], pt, now });
  t('meal goes to the meal driver, never to the taxi-only driver (even closer)', X[0].best && X[0].best.pid === 'fd', X);
  X = decide({ orders: [taxi('wt')], drivers: [drv('fd', 0.5, { svc: ['food'] }), drv('tx', 1.5, { svc: ['taxi'] })], pt, now });
  t('taxi goes to the taxi driver, never to the meal-only driver', X[0].best && X[0].best.pid === 'tx', X);
  X = decide({ orders: [taxi('wt')], drivers: [drv('off', 0.5, { svc: [] })], pt, now });
  t('both services off: no offer', !X[0].best, X);
  X = decide({ orders: [taxi('wt'), food('wf', rdy)], drivers: [drv('bo', 0.5, { svc: ['taxi', 'food'] })], pt, now });
  t('driver with both services can get either', X.some(d => d.best && d.best.pid === 'bo'), X);
  X = decide({ orders: [food('wf', rdy)], drivers: [drv('old', 0.5)], pt, now });
  t('old app (no list): unchanged behaviour', X[0].best && X[0].best.pid === 'old', X);
  const ride = taxi('cur', { status: 1, pid: 'bo' });
  X = decide({ orders: [ride, food('wf', rdy)], drivers: [drv('bo', 0.5, { svc: ['taxi', 'food'], active: ['cur'] })], pt, now });
  t('never a meal while carrying a passenger', !X.find(d => d.oid === 'wf').best, X);
  const m1 = food('m1', { status: 1, pid: 'bo', rid: 'R1' });
  X = decide({ orders: [m1, food('wf', { ...rdy, rid: 'R1' })], drivers: [drv('bo', 0.5, { svc: ['taxi', 'food'], active: ['m1'] })], pt, now });
  t('meal batching kept for a driver doing meals', X.find(d => d.oid === 'wf').best && X.find(d => d.oid === 'wf').best.kind === 'batch', X);
}
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
