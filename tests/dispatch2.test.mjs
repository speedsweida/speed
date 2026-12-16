// Smart Dispatch V2 : moteur (règles de qualité, argent, capacité), serveur (fausse base en mémoire, aucun réseau) et simulation courte.
import { planV2, cleanCfg, repairPay, roadKm, kmToMin, isPeak, V2_DEFAULTS } from '../workers/dispatch/v2.js';
import { runDispatch } from '../workers/dispatch/run.js';
import { resetMem, roadMatrix } from '../workers/dispatch/run2.js';
import { makeDay, simulate, rng } from './sim/sim.mjs';
import { signed, KEY } from './sim/fakedb.mjs';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)?.slice(0, 600)); };
const now = Date.UTC(2027, 0, 12, 14), min = 60e3, C = { lat: 32.7089, lon: 36.5694 }, at = (n, e) => ({ lat: C.lat + n / 111, lon: C.lon + e / 93.4 });
const pt = (o, w) => o[w + 'Pos'], net = o => o.fee * .85 * 13450;
const food = (id, A, B, x) => ({ id, no: id, service: 'food', status: 0, rid: 'R' + id, rstatus: 'ready', fromPos: A, toPos: B, createdAt: now - 5 * min, prepAt: now - 4 * min, prep: 5, fee: .5 + .15 * roadKm(A, B), tried: [], ...x });
const drv = (id, P, x) => ({ id, ...P, at: now, online: true, veh: 0, active: [], svc: null, ...x });
const plan = (orders, drivers, cfg, x) => planV2({ orders, drivers, pt, net, cfg, now, ...x });

// 1) aucune distance fixe : restaurants éloignés, quartiers différents
const soon = { rstatus: 'accepted', prepAt: now, prep: 12 };
let R = plan([food('a', at(0, 0), at(9, 0)), food('b', at(3.2, .3), at(9.4, .4), soon)], [drv('d1', at(0, .2)), drv('d2', at(0, .4))]);
t('restaurants à plus de 3 km l’un de l’autre : regroupés quand c’est moins cher (V1 les refusait à 1,5 km)', R.offers.length === 1 && R.offers[0].oids.length === 2, R.offers);
t('économie = deux livraisons séparées − paie du groupe', R.offers[0].saving === R.offers[0].separate - R.offers[0].pay && R.offers[0].saving > 0, R.offers[0]);
R = plan([food('a', at(0, 0), at(7, 0)), food('b', at(0, 0), at(7.5, 1.5), { rid: 'Ra' })], [drv('d1', at(0, .2)), drv('d2', at(0, .4))]);
t('même restaurant, deux quartiers : un seul chauffeur', R.offers.length === 1 && R.offers[0].kind === 'group', R.offers);
R = plan([food('a', at(0, 0), at(12, 0)), food('b', at(0, 0), at(-12, 0))], [drv('d1', at(0, .2)), drv('d2', at(0, .4))]);
t('directions opposées et lointaines : deux chauffeurs, avec la raison', R.offers.length === 2 && R.decisions.every(d => ['delay', 'cost'].includes(d.reason)), R.decisions);
// 2) jusqu'à 5 commandes, plafond réglable, véhicule
const five = () => Array.from({ length: 5 }, (_, i) => food('f' + i, at(0, 0), at(3 + i * .05, .05 * i), { rid: 'R1' }));
R = plan(five(), [drv('d1', at(0, .1))], { maxDelayMin: 15 }); t('5 commandes proches : un seul chauffeur', R.offers.length === 1 && R.offers[0].oids.length === 5, R.offers);
R = plan(five(), [drv('d1', at(0, .1))], { maxOrders: 3, maxDelayMin: 15 }); t('plafond réglé à 3 : jamais plus de 3', R.offers[0].oids.length === 3, R.offers);
R = plan(five(), [drv('d1', at(0, .1), { veh: 2 })]); t('vélo : 2 commandes au plus', R.offers[0].oids.length === 2, R.offers);
R = plan(five(), [1, 2, 3, 4, 5].map(i => drv('d' + i, at(0, i / 10))), { batch: false }); t('regroupement arrêté : une commande par chauffeur', R.offers.length === 5 && R.offers.every(o => o.kind === 'single'), R.offers);
// 3) tournée en cours
const cur = food('x', at(0, 0), at(8, 0), { status: 2, pid: 'd1', rstatus: 'picked', ts: { pk: now - 2 * min } });
R = plan([cur, food('n', at(2, 0), at(8.4, .2))], [drv('d1', at(.5, 0), { active: ['x'] }), drv('d2', at(-9, 0))]);
t('commande ajoutée à une tournée en cours', R.offers.length === 1 && R.offers[0].kind === 'add' && R.offers[0].pid === 'd1' && R.offers[0].with[0] === 'x', R.offers);
t('la commande déjà récupérée n’a plus de retrait', !R.offers[0].seq.includes('p:x') && R.offers[0].seq.includes('d:x'), R.offers[0].seq);
R = plan([cur, food('n', at(2, 0), at(8.1, 0), { rid: 'Z' }), food('m', at(2, 0), at(8.3, .1), { rid: 'Z' })], [drv('d1', at(.5, 0), { active: ['x'] })]); t('deux commandes ajoutées d’un coup', R.offers[0]?.oids.length === 2 && R.offers[0].kind === 'add', R.offers);
R = plan([{ ...cur, toPos: at(3, 0) }, food('n', at(3.1, 0), at(0, .3))], [drv('d1', at(2, 0), { active: ['x'] })], { minExtra: 3000, payKm: 1500, payMin: 75 }); t('livraison avant un nouveau retrait, sur le chemin du retour', R.offers[0]?.seq.join() === 'd:x,p:n,d:n', R.offers);
// 4) taxi, préférences, GPS, refus
const taxi = { id: 'tx', service: 'taxi', status: 1, pid: 'd1', fromPos: at(0, 0), toPos: at(5, 0), fee: null, total: 2 };
R = plan([taxi, food('n', at(0, 0), at(5, 0))], [drv('d1', at(0, 0), { active: ['tx'] })]); t('jamais un repas pendant une course de taxi', !R.offers.length && R.decisions[0].reason === 'nodriver', R);
R = plan([{ ...taxi, status: 0, pid: undefined }], [drv('d1', at(0, 0))]); t('une commande de taxi n’est jamais prise par ce moteur', !R.offers.length && !R.decisions.length, R);
t('chauffeur « taxi seulement » : aucun repas', !plan([food('n', at(0, 0), at(5, 0))], [drv('d1', at(0, 0), { svc: ['taxi'] })]).offers.length);
t('GPS perdu depuis 15 min : aucune offre', !plan([food('n', at(0, 0), at(5, 0))], [drv('d1', at(0, 0), { at: now - 15 * min })]).offers.length);
R = plan([food('n', at(0, 0), at(5, 0), { tried: ['d1'] })], [drv('d1', at(0, 0)), drv('d2', at(1, 0))]); t('refusée par d1 : proposée à d2', R.offers[0]?.pid === 'd2', R.offers);
R = plan([food('p', at(0, 0), at(5, 0), { disp: { pid: 'd1', until: now + 20e3 } }), food('n', at(0, 0), at(5, 0))], [drv('d1', at(0, 0))]); t('offre en attente : ni la commande ni le chauffeur ne reçoivent une 2e offre', !R.offers.length, R.offers);
R = plan([food('n', at(0, 0), at(5, 0), { rstatus: 'accepted', prepAt: now, prep: 40 })], [drv('d1', at(0, 0))]); t('repas prêt dans 40 min : le chauffeur n’est pas envoyé trop tôt (pas encore planifié, horizon)', !R.offers.length && (!R.decisions.length || R.decisions[0].action === 'wait'), R.decisions);
R = plan([food('n', at(0, 0), at(5, 0), { rstatus: 'accepted', prepAt: now, prep: 11 })], [drv('d1', at(0, 0))]); t('repas prêt dans 11 min : planifié, départ calculé pour arriver à l’heure', R.decisions[0]?.action === 'wait' && R.offers[0]?.startAt > now, R.decisions);
// 5) propriétés vérifiées sur 400 situations au hasard
{ const G = rng(42), bad = []; let nOff = 0, nGrp = 0;
  for (let k = 0; k < 400; k++) { const peak = false, n = 2 + Math.floor(G() * 9), O = Array.from({ length: n }, (_, i) => food('o' + i, at(G.n(0, 2), G.n(0, 2)), at(G.n(0, 5), G.n(0, 5)), { rid: 'R' + Math.floor(G() * 4), rstatus: 'accepted', prepAt: now - G() * 10 * min, prep: 10 + Math.floor(G() * 20) }));
    const a = food('act', at(G.n(0, 1), 0), at(G.n(0, 5), G.n(0, 5)), { status: 2, pid: 'd0', ts: { pk: now - 3 * min } }), DR = Array.from({ length: 1 + Math.floor(G() * 6) }, (_, i) => drv('d' + i, at(G.n(0, 3), G.n(0, 3)), { active: i ? [] : ['act'], veh: i % 3 }));
    const cfg = cleanCfg({ peakOn: false, horizonMin: 45, maxDelayMin: 12 }), P = plan([...O, a], DR, { peakOn: false, horizonMin: 45, maxDelayMin: 12 }), seen = new Set(), dr = new Set();
    for (const f of P.offers) { nOff++; if (f.kind !== 'single') nGrp++; if (dr.has(f.pid)) bad.push(['2 offres', k]); dr.add(f.pid);
      for (const i of f.oids) { if (seen.has(i)) bad.push(['commande en double', k]); seen.add(i); }
      const all = [...f.oids, ...f.with]; if (all.length > ({ 0: 5, 1: 3, 2: 2 })[DR.find(d => d.id === f.pid).veh]) bad.push(['capacité', k]);
      for (const i of all) { const p = f.seq.indexOf('p:' + i), d = f.seq.indexOf('d:' + i); if (d < 0 || (f.oids.includes(i) && (p < 0 || p > d))) bad.push(['ordre', k, f.seq]); }
      if (f.kind !== 'single') { // argent
        const ex = f.oids.filter(i => i !== f.primary); for (const i of ex) { const v = net(O.find(o => o.id === i)) * f.sp[i] / 100; if (v < Math.min(V2_DEFAULTS.minExtra, net(O.find(o => o.id === i))) - 1) bad.push(['minimum', k, v]); if (f.sp[i] < 10 || f.sp[i] > 100) bad.push(['pourcentage', k]); }
        if (f.pay > f.separate) bad.push(['plus cher', k, f]); if (f.primary && f.sp[f.primary] != null) bad.push(['principale réduite', k]);
        // qualité : aucun client d'un groupe au-delà de la limite (sauf si même seul il y serait déjà)
        for (const i of all) { const o = [...O, a].find(x => x.id === i), rdy = Math.max(0, (o.prepAt + o.prep * min - now) / min), lim = rdy + 4 + kmToMin(roadKm(o.fromPos, o.toPos)) + cfg.maxDelayMin, d0 = DR.find(d => d.id === f.pid), solo = o.status === 2 ? kmToMin(roadKm(d0, o.toPos)) + 2 : Math.max(rdy, 1 + kmToMin(roadKm(d0, o.fromPos))) + 4 + kmToMin(roadKm(o.fromPos, o.toPos)) + cfg.maxDelayMin * .35; if (f.eta[i] > Math.max(lim, solo) + 2.1) bad.push(['retard', k, f.eta[i], lim, solo, f.kind]); } } } }
  t(`400 situations au hasard (${nOff} offres, ${nGrp} regroupements) : pas de doublon, capacité, ordre, paie minimale, retard`, !bad.length && nGrp > 100, bad.slice(0, 5)); }
// 6) écart avec la meilleure solution possible (recherche complète, petites situations)
{ const G = rng(7); let sumH = 0, sumB = 0, n = 0, nG = 0;
  for (let k = 0; k < 60; k++) { const O = Array.from({ length: 4 }, (_, i) => food('o' + i, at(G.n(0, 1), G.n(0, 1)), at(4 + G.n(0, 1.5), G.n(0, 2)), { rid: 'R' + (i % 2), rstatus: 'accepted', prepAt: now, prep: 10 + Math.floor(G() * 8) })), D = Array.from({ length: 4 }, (_, i) => drv('d' + i, at(G.n(0, 2), G.n(0, 2)))), cfg = { peakOn: false, costKm: 0, target: 0, maxEvals: 1e6, maxOps: 5e6, horizonMin: 30, maxDelayMin: 12 };
    const cost = L => L.reduce((a, f) => a + f.pay, 0), h = plan(O, D, cfg); if (h.decisions.some(d => d.kind === 'none')) continue;
    let best = Infinity; const part = (i, gs) => { if (i === 4) { let c = 0; for (const g of gs) { let b = Infinity; for (const d of D) { const r = plan(g, [d], cfg); if (r.offers.length === 1 && r.offers[0].oids.length === g.length) b = Math.min(b, r.offers[0].pay); } c += b; } best = Math.min(best, c); return; } gs.forEach((g, q) => part(i + 1, gs.map((x, y) => y === q ? [...x, O[i]] : x))); part(i + 1, [...gs, [O[i]]]); }; part(0, []);
    if (best < Infinity) { if (h.offers.some(f => f.oids.length > 1)) nG++; sumH += cost(h.offers); sumB += best; n++; } }
  const gap = sumH / sumB - 1; console.log(`  écart moyen de coût avec la recherche complète : ${(gap * 100).toFixed(1)} % sur ${n} situations (dont ${nG} avec regroupement)`); t('répartition proche de la meilleure possible (moins de 12 % d’écart)', gap < .12 && n > 40 && nG > 30, gap); }
// 7) réglages, pointe, réparation de la paie
t('réglages hors limites ramenés dans les limites', (c => c.maxOrders === 5 && c.maxDelayMin === 10 && c.minExtra === 0)(cleanCfg({ maxOrders: 50, maxDelayMin: 'x', minExtra: -5 })));
t('heures de pointe en heure de Syrie (UTC+3)', isPeak(cleanCfg(), Date.UTC(2027, 0, 12, 11)) && !isPeak(cleanCfg(), Date.UTC(2027, 0, 12, 14)));
t('principale annulée : la plus chère des restantes repasse à 100 %', JSON.stringify(repairPay([{ id: 'a', status: 1, stack: true, stackPct: 25, fee: 1 }, { id: 'b', status: 1, stack: true, stackPct: 30, fee: 2 }], net)) === '[{"oid":"b","stackPct":100}]');
t('principale toujours là : rien à réparer', !repairPay([{ id: 'a', status: 1, fee: 1 }, { id: 'b', status: 1, stack: true, stackPct: 30, fee: 2 }], net).length);

// ---------- serveur : fausse base Firestore en mémoire (versions, conditions, compteurs) ----------
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: F(v) } } : { stringValue: v }, F = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
function fakeDb(seed) { const M = new Map(); let ver = 1; const cnt = { r: 0, w: 0, paths: new Set() }, B = 'http://fake/v1/projects/p/databases/(default)/documents'; const set = (p, d) => M.set(p, { d, v: 'v' + ver++ }); Object.entries(seed).forEach(([p, d]) => set(p, d));
  const J = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) }); let before = null;
  const f = async (u, o = {}) => { const pth = String(u).slice(B.length);
    if (!String(u).startsWith(B)) throw new Error('réseau interdit ' + u);
    if (pth === ':runQuery') { const q = JSON.parse(o.body).structuredQuery, W = q.where.compositeFilter ? q.where.compositeFilter.filters.map(x => x.fieldFilter) : [q.where.fieldFilter], ok1 = (w, e) => { const x = dec(w.value); return w.op === 'IN' ? x.includes(e.d[w.field.fieldPath]) : e.d[w.field.fieldPath] === x; }, L = [...M].filter(([p, e]) => p.startsWith(q.from[0].collectionId + '/') && W.every(w => ok1(w, e))).slice(0, q.limit); cnt.r += Math.max(1, L.length); return J(L.map(([p, e]) => ({ document: { name: 'projects/p/databases/(default)/documents/' + p, updateTime: e.v, fields: F(e.d) } }))); }
    if (pth === ':commit') { const W = JSON.parse(o.body).writes; if (before) { const b = before; before = null; b(); }
      const nm = w => w.update.name.split('/documents/')[1]; for (const w of W) { const c = w.currentDocument, e = M.get(nm(w)); if (c && ((c.updateTime && (!e || e.v !== c.updateTime)) || (c.exists === false && e))) return J({ error: 'FAILED_PRECONDITION' }, 400); }
      for (const w of W) { const p = nm(w), e = M.get(p), d = { ...(e ? e.d : {}) }; cnt.w++; cnt.paths.add(p.split('/')[0]); w.updateMask.fieldPaths.forEach(k => { d[k] = w.update.fields[k] ? dec(w.update.fields[k]) : undefined; });
        (w.updateTransforms || []).forEach(x => { const [a, b] = x.fieldPath.split('.'); if (b) { d[a] = { ...(d[a] || {}) }; d[a][b] = (d[a][b] || 0) + dec(x.increment); } else d[a] = (d[a] || 0) + dec(x.increment); }); set(p, d); } return J({}); }
    cnt.r++; const e = M.get(pth.slice(1)); return e ? J({ fields: F(e.d), updateTime: e.v }) : J({}, 404); };
  return { f, M, cnt, B, set, get: p => (M.get(p) || {}).d, race: x => { before = x; } }; }
const seed = (mode, x = {}) => ({ 'config/dispatch': { mode, engine: 'v2', v2: { peakOn: false } }, 'config/tarifs': { comm: 15, rate: 134.5 }, 'pos/d1': { on: true, ...at(0, .1), at: now, veh: 0 }, 'pos/d2': { on: true, ...at(0, 6), at: now, veh: 0 }, ...Object.fromEntries([['o1', 0], ['o2', .4]].map(([id, e]) => { const { id: _, ...o } = food(id, at(0, 0), at(5 + e, e), { rid: 'R1' }); return ['orders/' + id, o]; })), ...x });
const go = (db, env = {}, tm = now) => { return runDispatch({ EMU: '1', FS_BASE: db.B, PROJECT: 'p', NO_ROADS: '1', ...env }, { fetch: db.f, now: tm }); };
const ords = db => JSON.stringify([...db.M].filter(([p]) => p.startsWith('orders/')).map(([p, e]) => [p, e.d, e.v]));
resetMem(); let db = fakeDb(seed('off')); t('mode arrêté : rien ne tourne', (await go(db)).skipped === 'off' && !db.cnt.w);
{ const e = fakeDb(seed('sim')); e.get('config/dispatch').v2.batch = false; await go(e); t('réglage de Speed Admin bien lu par le serveur (regroupement arrêté)', e.get('dsim/o1').v2.kind === 'single' && e.get('dsim/o1').v2.reason === 'off', e.get('dsim/o1')); }
db = fakeDb(seed('sim')); let b0 = ords(db), r = await go(db); const day = new Date(now + 3 * 3600e3).toISOString().slice(0, 10);
t('simulation : décision groupée enregistrée, commandes INCHANGÉES', r.engine === 'v2' && db.get('dsim/o1').v2.kind === 'group' && ords(db) === b0, r);
t('simulation : écrit seulement dans dsim et dstat', [...db.cnt.paths].sort().join() === 'dsim,dstat', [...db.cnt.paths]);
t('compteurs du jour exacts', (v => v.n === 2 && v.g === 2 && v.tripsSaved === 1 && v.sep > v.pay)(db.get('dstat/' + day).v2), db.get('dstat/' + day));
let w0 = db.cnt.w; await go(db, {}, now + 1000); t('même situation au passage suivant : aucune écriture, chaque commande comptée une seule fois', db.cnt.w === w0 && db.get('dstat/' + day).v2.n === 2, [db.cnt.w, w0]);
{ const e = fakeDb(seed('sim', { 'orders/tx1': { service: 'taxi', status: 0, from: 'x', to: 'y', fromPos: at(0, 0), toPos: at(4, 0), fee: 1 }, 'orders/nw': { service: 'food', status: 0, rid: 'R9', rstatus: 'new', fromPos: at(0, 0), toPos: at(4, 0), fee: 1 } })); await go(e); t('taxis et repas pas encore acceptés par le restaurant : jamais lus ni planifiés', !e.get('dsim/tx1') && !e.get('dsim/nw') && e.get('dsim/o1'));
  const r0 = e.cnt.r; const x = await go(e, {}, now + 1000); t('rien de nouveau et aucune décision due : passage arrêté après la lecture des réglages, des repas ouverts et de la fiche d’état', x.skipped === 'same' && e.cnt.r - r0 <= 5, [x, e.cnt.r - r0]);
  const x2 = await go(e, {}, now + 7 * 60e3); t('au plus tard 6 minutes après : nouveau calcul complet', !x2.skipped, x2); }
db = fakeDb(await SG(seed('live'))); b0 = ords(db); r = await go(db); t('« live » sans la clé du propriétaire : toujours simulation', ords(db) === b0 && !r.offers, r);
{ const e = fakeDb({ 'config/dispatch': { mode: 'sim', engine: 'v2' } }); await go(e); t('aucune commande ouverte : 3 lectures seulement', e.cnt.r <= 3 && !e.cnt.w, e.cnt); }
const SG = async x => { const b = { ...x }; b['config/dispatch'] = await signed({ ...b['config/dispatch'], liveOn: true }); return b; };
const L1 = { DISPATCH_LIVE: '1', CODE_KEY: KEY }; db = fakeDb(await SG(seed('live'))); r = await go(db, L1); let o1 = db.get('orders/o1'), o2 = db.get('orders/o2');
t('mode autorisé (données fictives) : un seul chauffeur reçoit les 2 commandes, une principale et une avec supplément', r.offers === 1 && o1.disp.pid === 'd1' && o2.disp.pid === 'd1' && o1.disp.grp === o2.disp.grp && [o1, o2].filter(o => o.disp.stack).length === 1, [o1.disp, o2.disp]);
t('prix, commission et total des commandes jamais touchés', o1.fee === seed('x')['orders/o1'].fee && o1.status === 0 && db.get('config/tarifs').comm === 15);
r = await go(db, L1, now + 5000); t('offre en cours : pas de 2e offre', !r.offers, r);
r = await go(db, L1, now + 120e3); t('sans réponse : proposée ensuite à l’autre chauffeur', db.get('orders/o1').disp.pid === 'd2' && db.get('orders/o1').tried.includes('d1'), [r, db.get('orders/o1').disp, db.get('orders/o1').tried]);
db = fakeDb(await SG(seed('live'))); let k = 0; const f0 = db.f; db.f = async (u, o) => { if (String(u).endsWith(':commit') && ++k === 2) db.set('orders/o2', { ...db.get('orders/o2'), status: -1 }); return f0(u, o); }; r = await go(db, L1);
t('commande annulée pendant le calcul : aucune offre à moitié (tout le groupe ou rien)', r.offers === 0 && r.lost === 1 && !db.get('orders/o1').disp, [r, db.get('orders/o1').disp]);
db = fakeDb(await SG(seed('live'))); const two = await Promise.all([go(db, L1), go(db, L1)]); t('deux serveurs en même temps : un seul propose', two.filter(x => x.offers === 1).length === 1 && two.filter(x => x.skipped === 'busy').length === 1, two);
resetMem(); { const g = (id, x) => { const { id: _, ...o } = food(id, at(0, 0), at(5, 0), { status: 1, pid: 'd1', disp: { srv: 2, prim: 'g1' }, ...x }); return o; }; db = fakeDb(await SG(seed('live', { 'orders/g1': { ...g('g1'), status: -1 }, 'orders/g2': g('g2', { stack: true, stackPct: 22 }) }))); await go(db, L1); t('mode réel : principale annulée → part entière rendue au chauffeur', db.get('orders/g2').stackPct === 100, db.get('orders/g2'));
  resetMem(); db = fakeDb(seed('sim', { 'orders/g1': { ...g('g1'), status: -1 }, 'orders/g2': g('g2', { stack: true, stackPct: 22 }) })); await go(db); t('simulation : la paie n’est jamais modifiée', db.get('orders/g2').stackPct === 22); }
{ const P = [at(0, 0), at(3, 0), at(0, 5)], ok = async () => ({ ok: true, json: async () => ({ code: 'Ok', distances: P.map((a, i) => P.map((b, j) => i === j ? 0 : 1000 * roadKm(a, b) * 1.1)), durations: P.map(() => P.map(() => 600)), sources: P.map(() => ({ distance: 10 })) }) });
  const M = await roadMatrix(P, ok); t('distances réelles (OSRM) utilisées', M && M.idx(P[1]) === 1 && Math.abs(M.km[1] - roadKm(P[0], P[1]) * 1.1) < .01); t('service routier en panne : estimation, sans erreur', await roadMatrix(P, async () => { throw new Error('panne'); }) === null); }
// ---------- journée simulée courte : invariants ----------
{ const d = makeDay({ n: 200, seed: 3 }), x = simulate(d, 'v2', { cancel: .06, gpsLoss: .1, refuse: .2, refuseAdd: .3 }); t('journée avec annulations, refus et GPS perdu : toutes les commandes livrées ou annulées, aucune prise deux fois', x.undone === 0 && x.dbl === 0 && x.maxAct <= 5 && x.cancelled > 3, { u: x.undone, d: x.dbl, m: x.maxAct });
  t('argent : paie + économie = coût séparé ; chaque commande payée une fois', Math.abs(x.pay + x.save - x.sep) < 1 && x.orders.filter(o => o.status === 3).every(o => o.pay > 0)); }
{ const A = await import('../js/dispatch2admin.js'), out = A.peakOut(A.clean2({ peak: [[12, 15]] })), nested = v => Array.isArray(v) ? v.some(Array.isArray) || v.some(nested) : v && typeof v === 'object' ? Object.values(v).some(nested) : false;
  t('réglages V2 enregistrables : aucune liste de listes (refusée par Firestore)', !nested(out) && out.peak[0].a === 12, out.peak); t('heures de pointe relues par Speed Admin et par le serveur', A.clean2(out).peak[0].join() === '12,15' && cleanCfg(out).peak[0].join() === '12,15'); }
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
