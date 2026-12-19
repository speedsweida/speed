// Speed Moto Taxi : calculs (prix, commission, véhicule, autorisations, notifications) et preuve que le taxi et les repas ne changent pas. Aucune base.
import { motoCfg, motoReady, motoOn, motoFee, motoVeh, motoT } from '../js/moto.js';
import { jobRate, rateAt, rateLog, split, cashDue } from '../js/money.js';
import { svcState, canWork, pubOk, isWS } from '../js/svcperm.js';
import { moneyCfg, owedC, line, week } from '../js/drvcalc.js';
import { wordOf, wsAllowed } from '../workers/push/push.js';
import { decide } from '../workers/dispatch/engine.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)); };
const M = { on: true, tb: 0.5, tk: 0.2, min: 0.8, wm: 0.02, comm: 12 }, C = { tb: 1, tk: 0.35, wm: 0.05, comm: 15, moto: M }, near = (a, b) => Math.abs(a - b) < 1e-9;

// ---- marche / arrêt
t('éteint par défaut (aucun réglage)', !motoOn({}) && !motoOn(null) && !motoOn({ moto: {} }));
t('allumé seulement avec « on » et tous les réglages', motoOn(C) && !motoOn({ moto: { ...M, on: false } }) && !motoOn({ moto: { ...M, on: 'true' } }));
for (const k of ['tb', 'tk', 'comm']) t(`impossible à allumer sans « ${k} »`, !motoOn({ moto: { ...M, [k]: null } }) && !motoReady({ moto: { ...M, [k]: '' } }) && !motoReady({ moto: { ...M, [k]: 'abc' } }));
t('prix au km nul ou négatif, commission hors 0–50 % : refusés', [['tk', 0], ['tk', -1], ['tb', -1], ['comm', 51], ['comm', -1]].every(([k, v]) => !motoReady({ moto: { ...M, [k]: v } })));
t('commission 0 % acceptée', motoReady({ moto: { ...M, comm: 0 } }));
// ---- prix
t('prix = prise en charge + km', near(motoFee(C, 10), 2.5)); t('prix minimum appliqué aux courtes courses', motoFee(C, 0) === 0.8 && motoFee(C, 1) === 0.8); t('kilomètres négatifs ou absents : jamais sous le minimum', motoFee(C, -5) === 0.8 && motoFee(C) === 0.8);
t('prix indépendant : changer le tarif taxi ne change pas la moto', near(motoFee({ ...C, tb: 9, tk: 9 }, 10), 2.5));
// ---- commission
const mo = { service: 'moto', total: 10, status: 3, createdAt: 2000, pid: 'p' }, tx = { ...mo, service: 'taxi' }, fd = { ...mo, service: 'food', fee: 2, sub: 8 };
t('commission propre au Moto Taxi', jobRate(mo, 15, C) === 12 && jobRate(tx, 15, C) === 15 && jobRate(fd, 15, C) === 15);
t('part du chauffeur moto : 10 − 12 % = 8,80', split(mo, jobRate(mo, 15, C)).driver === 8.8 && split(mo, jobRate(mo, 15, C)).speed === 1.2);
const H = rateLog(undefined, 12, 20, 5000); t('nouveau taux moto : l’ancienne course garde 12 %, la nouvelle passe à 20 %', jobRate(mo, 15, { moto: { ...M, comm: 20, commH: H } }) === 12 && jobRate({ ...mo, createdAt: 6000 }, 15, { moto: { ...M, comm: 20, commH: H } }) === 20, H);
t('l’historique du taux moto ne touche pas le taxi', jobRate(tx, 15, { moto: { ...M, comm: 20, commH: H } }) === 15);
{ const CH = [{ at: 0, v: 10 }, { at: 3000, v: 15 }]; let bad = 0; for (let i = 0; i < 5000; i++) { const o = { service: i % 2 ? 'taxi' : 'food', total: (i % 97) / 7 + 1, fee: (i % 13) / 3, sub: 2, tip: i % 5 ? 0 : 0.3, createdAt: i * 3, status: 3, stack: i % 11 === 0, stackPct: 50, pid: 'p' }; const a = rateAt(o, 15, CH), b = jobRate(o, 15, { commH: CH, moto: M }); if (a !== b || cashDue(o, a, 0) !== cashDue(o, b, 0)) bad++; } t('5 000 courses taxi et repas : commission et dette identiques à avant, au centime', bad === 0, bad); }
// ---- règlement hebdomadaire
{ const cfg = moneyCfg(C, {}), cfg0 = moneyCfg({ ...C, moto: undefined }, {}); t('règlement chauffeur : dette moto à 12 %, taxi à 15 %', owedC(mo, cfg) === 120 && owedC(tx, cfg) === 150, [owedC(mo, cfg), owedC(tx, cfg)]);
  t('règlement chauffeur : ligne taxi identique avec ou sans Moto Taxi', JSON.stringify(line(tx, cfg)) === JSON.stringify(line(tx, cfg0)));
  const wk = week({ uid: 'p', wk: 0, orders: [{ ...mo, id: 'a', doneAt: 5 }, { ...tx, id: 'b', doneAt: 6 }], cfg }); t('relevé : les courses moto comptent avec les courses (pas dans « autres »)', wk.svc.taxi.n === 2 && wk.svc.other.n === 0 && wk.tot.dueC === 270, wk.tot); }
// ---- véhicule et autorisations
t('moto seulement pour Moto Taxi', motoVeh({ veh: 1 }, 'moto') && motoVeh({ veh: '1' }, 'moto') && ![0, 2, 3, 4, 5, null, undefined, ''].some(v => motoVeh({ veh: v }, 'moto')));
t('taxi et repas : aucun nouveau filtre de véhicule', [0, 1, 2, undefined].every(veh => motoVeh({ veh }, 'taxi') && motoVeh({ veh }, 'food')));
const S = svcState({ skills: ['taxi', 'food'], pref: ['food'] }); t('même préférence que le taxi', !canWork(S, 'moto') && canWork(S, 'food') && canWork(svcState({ skills: ['taxi'] }), 'moto') && isWS('moto'));
t('liste publiée : taxi vaut pour la moto', pubOk(['taxi'], 'moto') && !pubOk(['food'], 'moto') && pubOk(null, 'moto'));
const db = p => ({ get: async k => k === 'pros/p' ? p : null }); t('notification : jamais à une voiture', await wsAllowed(db({ skills: ['taxi'], veh: 1 }), 'p', 'moto') && !await wsAllowed(db({ skills: ['taxi'], veh: 0 }), 'p', 'moto') && await wsAllowed(db({ skills: ['taxi'], veh: 0 }), 'p', 'taxi'));
t('mots des notifications : moto, taxi, repas', wordOf('offer', mo) === 'offer_m' && wordOf('done', mo) === 'done_t' && wordOf('offer', tx) === 'offer_t' && wordOf('offer', fd) === 'offer');
t('moteur de simulation : moto seulement', (() => { const now = 1e12, pt = () => ({ lat: 32.7, lon: 36.56 }), d = (id, veh) => ({ id, lat: 32.701, lon: 36.56, at: now, online: true, veh, active: [] }), o = [{ id: 'm', service: 'moto', status: 0, createdAt: now }]; return decide({ orders: o, drivers: [d('car', 0)], pt, now })[0].action === 'none' && decide({ orders: o, drivers: [d('car', 0), d('mo', 1)], pt, now })[0].best.pid === 'mo'; })());
t('textes complets dans les trois langues', ['name', 'sub', 'safe', 'send', 'off', 'ws', 'svc', 'none'].every(k => ['ar', 'fr', 'en'].every(l => motoT(l, k))) && ['meta', 'drv'].every(k => ['ar', 'fr', 'en'].every(l => motoT(l, k, 2, 3))));
console.log(`${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
