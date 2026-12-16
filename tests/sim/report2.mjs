// Rapport Smart Dispatch V2 : journées FICTIVES (mêmes commandes, mêmes chauffeurs, mêmes aléas) jouées avec le système actuel et le moteur V2.
//   node tests/sim/report2.mjs sortie.json [niveaux]   ex. 100,400,1000,5000,10000
// Coûts Firebase : tarif Firestore Standard par défaut (lectures 0,03 $ / 100 000, écritures 0,09 $ / 100 000 au-delà du quota gratuit
// de 50 000 lectures et 20 000 écritures par jour). Aucune donnée réelle, aucun réseau.
import { writeFileSync } from 'node:fs';
import { makeDay, simulate, DRV, TAR } from './sim.mjs';

const RD = 0.03 / 1e5, WR = 0.09 / 1e5, FREE_R = 50000, FREE_W = 20000, USD = 13450; // 1 $ = 13 450 anciennes livres (js/config.js)
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const fire = (r, kind) => {
  // téléphones : chaque changement d'une commande ouverte est lu par chaque chauffeur en ligne qui écoute la liste (système actuel, ou V2 avec liste visible) ;
  // V2 avec liste masquée : seul le chauffeur concerné lit son offre (proposée puis retirée ou acceptée)
  const phone = kind === 'v2srv' ? r.tgt * 2 : r.evL, server = kind === 'now' ? 0 : r.reads;
  const writes = kind === 'now' ? r.writes + Math.round(r.offers * (1 - r.accRate)) : r.writes + r.n * 2 + r.fullTicks;
  const reads = phone + server, usd = Math.max(0, reads - FREE_R) * RD + Math.max(0, writes - FREE_W) * WR;
  return { phone, server, reads, writes, usdDay: usd, usdMonth: usd * 30 };
};
function level(n, seeds, sys, opt = {}) {
  const L = [];
  for (let s = 1; s <= seeds; s++) { const day = makeDay({ n, seed: 100 + s, ...(opt.drivers ? { drivers: opt.drivers } : {}) }); const r = simulate(day, sys === 'v2srv' ? 'v2' : sys, opt.sim || {}); delete r.orders; delete r.D; delete r.opsCpu; L.push(r); }
  const k = (f) => avg(L.map(f)), F = L.map(r => fire(r, sys));
  return {
    sys, n, seeds, drivers: opt.drivers || DRV(n), done: k(r => r.done), grouped: k(r => r.grouped), trips: k(r => r.trips), kmPer: k(r => r.kmPer), km: k(r => r.km), emptyKm: k(r => r.emptyKm),
    avgTot: k(r => r.avgTot), p90Tot: k(r => r.p90Tot), avgDelay: k(r => r.avgDelay), p90Delay: k(r => r.p90Delay), late15: k(r => r.late15), late30: k(r => r.late30), p95Bag: k(r => r.p95Bag), avgWait: k(r => r.avgWait),
    pay: k(r => r.pay), fee: k(r => r.feeSyp), margin: k(r => r.feeSyp - r.pay), payPer: k(r => r.payPer), drvH: k(r => r.drvH), drvBusyH: k(r => r.drvBusyH), util: k(r => r.util), accRate: k(r => r.accRate),
    maxAct: Math.max(...L.map(r => r.maxAct || 0)), sizes: L[0].sizes, reasons: L[0].reasons,
    cpuAvg: k(r => r.cpuAvg), cpuP95: k(r => r.cpuP95), cpuMax: Math.max(...L.map(r => r.cpuMax)), openP95: k(r => r.opP95 || 0),
    fb: { phone: avg(F.map(x => x.phone)), server: avg(F.map(x => x.server)), reads: avg(F.map(x => x.reads)), writes: avg(F.map(x => x.writes)), usdDay: avg(F.map(x => x.usdDay)), usdMonth: avg(F.map(x => x.usdMonth)) }
  };
}
const [, , file = '/tmp/report2.json', lv = '100,400,1000,5000,10000'] = process.argv, SEEDS = { 100: 5, 400: 4, 1000: 3, 5000: 2, 10000: 1 }, out = { tar: { ...TAR, usd: USD, RD, WR }, levels: {} };
for (const n of lv.split(',').map(Number)) {
  const s = SEEDS[n] || 1, o = out.levels[n] = {};
  o.now = level(n, s, 'now');
  o.v2 = level(n, s, 'v2');                                     // liste des repas toujours visible sur les téléphones
  o.v2srv = { ...o.v2, sys: 'v2srv', fb: level(n, 1, 'v2srv').fb }; // liste masquée (réglage de Speed Admin, mode réel)
  o.v2few = level(n, s, 'v2', { drivers: Math.round(DRV(n) * 0.8) }); // 20 % de chauffeurs en moins
  if (n >= 5000) o.v2min = level(n, 1, 'v2', { sim: { tickS: 60, cfg: { maxOps: 6000 } } }); // calcul toutes les minutes
  console.log(n, 'ok', JSON.stringify({ now: [o.now.grouped, o.now.avgTot, o.now.fb.usdMonth], v2: [o.v2.grouped, o.v2.avgTot, o.v2.cpuP95, o.v2srv.fb.usdMonth] }));
}
writeFileSync(file, JSON.stringify(out, null, 1));
