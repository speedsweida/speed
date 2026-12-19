// Speed Moto Taxi contre l'émulateur Firebase avec les VRAIES règles (données fictives) : marche / arrêt, prix minimum, motos seulement, commission,
// paiement par solde, numéros, arrêts, attente, destination, équipe ; et les mêmes parcours en taxi, pour prouver qu'ils ne changent pas.
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import 'firebase/compat/app'; import 'firebase/compat/firestore';
const env = await initializeTestEnvironment({ projectId: 'speed-moto', firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
await env.clearFirestore(); let pass = 0, fail = 0;
async function t(n, p, ok) { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log('✓', n); } catch (e) { fail++; console.log('✗', n, '\n   ', String(e.message).split('\n')[0].slice(0, 300)); } }
const as = u => env.authenticatedContext(u, { email: u + '@x.y' }).firestore(), raw = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
const MOTO = { on: true, tb: 0.5, tk: 0.2, min: 0.8, wm: 0.02, comm: 12 }, TAR = { tb: 1, tk: 0.35, fb: 0.5, fk: 0.15, wm: 0.05, comm: 20 };
const cfg = m => raw(f => f.doc('config/tarifs').set({ ...TAR, ...(m ? { moto: m } : {}) }));
await cfg(MOTO);
await raw(async f => { const S = { 'admins/boss': { role: 'owner', active: true }, 'admins/set': { role: 'staff', active: true, perms: { settings: true, finance: true, orders: true, support: true } },
  'private/cli': { role: 'client', client: { fn: 'C' } }, 'wallets/cli': { bal: 100000 },
  ...Object.fromEntries([['moto', { veh: 1 }], ['moto2', { veh: 1, skills: ['food'] }], ['moto3', { veh: 1, pref: ['food'] }], ['moto4', { veh: 1, fleet: 'fl' }], ['car', { veh: 0 }], ['noveh', {}], ['bike', { veh: 2 }], ['wait', { veh: 1, status: 'pending' }]].map(([k, p]) => ['pros/' + k, { name: k, status: 'approved', online: true, skills: ['taxi', 'food'], ...p }])),
  'fleetperm/fl': { svc: ['food'] }, 'fleets/fl': { name: 'F', status: 'approved' }, 'counters/taxi': { n: 5, oid: 'z' }, 'vcard/moto': { c: { uid: 'moto', name: 'M', plate: '12', fv: '' }, at: 1 } };
  for (const [p, d] of Object.entries(S)) await f.doc(p).set(d); });
let LO = Date.now() - 5 * 3600e3, n = 0; const cli = as('cli');
const ord = (x, id = 'n' + ++n, pre) => { LO += 30000; const b = cli.batch(), o = { service: 'moto', cid: 'cli', cname: 'C', from: 'a', to: 'b', km: 10, total: 2.5, items: [], status: 0, tried: [], createdAt: LO, ...x }; Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); b.set(cli.doc('orders/' + id), o); b.update(cli.doc('private/cli'), { lastOrd: LO }); if (pre) pre(b, id); return b.commit(); };
// ---------- commander ----------
await t('moto order at the moto price', ord({}), true);
await t('ATTACK refused: moto order below the moto price', ord({ total: 1.5 }), false);
await t('minimum fare enforced on a short ride', ord({ km: 0.5, total: 0.5 }), false); await t('short ride at the minimum fare', ord({ km: 0.5, total: 0.8 }), true);
await t('ATTACK refused: negative km to lower the price', ord({ km: -50, total: 0.8 }), false);
await t('ATTACK refused: moto order carrying a restaurant', ord({ rid: 'sample1', rstatus: 'new' }), false);
await t('taxi price unchanged: a taxi cannot use the moto price', ord({ service: 'taxi', total: 2.5 }), false); await t('taxi order at the taxi price, as before', ord({ service: 'taxi', total: 4.5 }), true);
await t('3 stops allowed like the taxi', ord({ stops: [{ v: 'a' }, { v: 'b' }, { v: 'c' }] }), true); await t('4 stops refused', ord({ stops: [1, 2, 3, 4] }), false);
await t('ride number: shared counter with the taxi', ord({ tno: 6, no: '0006' }, 'num1', (b, id) => b.set(cli.doc('counters/taxi'), { n: 6, oid: id })), true);
await t('ATTACK refused: ride number not taken from the counter', ord({ tno: 99 }, 'num2'), false);
// ---------- éteint ou mal réglé ----------
for (const [k, m] of [['off', { ...MOTO, on: false }], ['never set up', null], ['on without commission', { ...MOTO, comm: null }], ['on without km price', { ...MOTO, tk: 0 }], ['on with text instead of a price', { ...MOTO, tb: 'x' }]]) { await cfg(m); await t('service ' + k + ': order refused', ord({}), false); await t('service ' + k + ': taxi still works', ord({ service: 'taxi', total: 4.5 }), true); }
// ---------- proposition et acceptation ----------
await cfg({ ...MOTO, on: false }); // service éteint pendant la recherche : les courses déjà demandées se terminent normalement
const put = (id, x) => raw(f => f.doc('orders/' + id).set({ service: 'moto', cid: 'cli', status: 0, total: 2.5, km: 10, from: 'a', to: 'b', tried: [], createdAt: Date.now(), ...x }));
const take = (u, id) => as(u).doc('orders/' + id).update({ status: 1, pid: u, pname: u, pveh: 1, pav: '', ts: { s1: 1 } });
for (const [u, ok] of [['moto', true], ['car', false], ['bike', false], ['noveh', false], ['moto2', false], ['moto3', false], ['moto4', false], ['wait', false]]) {
  await put('tk_' + u, { disp: { pid: u, until: Date.now() + 60000 } }); await t(`moto ride offered to « ${u} »: ${ok ? 'accepted' : 'refused'}`, take(u, 'tk_' + u), ok);
  await put('sf_' + u, {}); await t(`« ${u} » proposes a free moto ride to himself: ${ok ? 'yes' : 'no'}`, as(u).doc('orders/sf_' + u).update({ disp: { pid: u, until: Date.now() + 60000 }, tried: [] }), ok); }
for (const u of ['car', 'moto', 'noveh']) { await put('tx_' + u, { service: 'taxi', total: 4.5, disp: { pid: u, until: Date.now() + 60000 } }); await t(`taxi unchanged: « ${u} » accepts a taxi ride as before`, take(u, 'tx_' + u), true); }
// ---------- course ----------
const mo = as('moto'), R = mo.doc('orders/tk_moto');
await t('verified vehicle card attached to the moto ride', mo.doc('ocard/tk_moto').set({ c: { uid: 'moto', name: 'M', plate: '12', fv: '' } }), true);
await t('driver arrives (waiting starts)', R.update({ wa: Date.now() }), true); await t('ride starts', R.update({ status: 2, wa: null, wl: [{ i: -1, m: 10 }], wmin: 7, ts: { s2: 1 } }), true);
await t('client changes destination at the moto price', cli.doc('orders/tk_moto').update({ to: 'c', toPos: null, km: 20, total: 4.5, dchg: 1, dchgAt: 1 }), true);
await t('ATTACK refused: new destination below the moto price', cli.doc('orders/tk_moto').update({ to: 'c', km: 30, total: 4.5, dchg: 2, dchgAt: 1 }), false);
await t('ATTACK refused: waiting billed at the taxi rate', R.update({ status: 3, doneAt: Date.now(), wfee: 0.35, total: 4.85 }), false);
await t('waiting billed at the moto rate, ride finished without a delivery code', R.update({ status: 3, doneAt: Date.now(), wfee: 0.14, total: 4.64 }), true);
await t('finished ride cannot be reopened', R.update({ status: 2 }), false);
// ---------- paiement par le solde : commission du Moto Taxi (12 %), jamais celle du taxi (20 %) ----------
const pay = async (id, sv, total, fee) => { await raw(async f => { await f.doc('orders/' + id).set({ service: sv, cid: 'cli', pid: 'moto', status: 1, total, km: 10, createdAt: 5000 }); await f.doc('wallets/cli').set({ bal: 100000 }); }); const amt = Math.round(total * 100), b = cli.batch();
  b.set(cli.doc('tx/' + id), { oid: id, cid: 'cli', amt, sh: { moto: amt - fee }, to: ['moto'], cl: {}, fee, at: Date.now() }); b.update(cli.doc('wallets/cli'), { bal: 100000 - amt, op: 'pay', ref: id, at: Date.now() }); b.update(cli.doc('orders/' + id), { paid: 'wallet' }); return b.commit(); };
await t('wallet: moto ride at 12 %', pay('w1', 'moto', 10, 120), true); await t('ATTACK refused: moto ride with a lower commission', pay('w2', 'moto', 10, 50), false);
await t('wallet: taxi ride still at 20 %', pay('w3', 'taxi', 10, 200), true); await t('ATTACK refused: taxi ride paid at the moto commission', pay('w4', 'taxi', 10, 120), false);
await cfg({ ...MOTO, comm: 18, commH: [{ at: 0, v: 12 }, { at: 9000, v: 18 }] }); await t('new moto rate: an older ride keeps 12 %', pay('w5', 'moto', 10, 120), true);
// ---------- réglages : propriétaire seulement ----------
await t('owner changes the moto settings', as('boss').doc('config/tarifs').set({ moto: { ...MOTO, on: false } }, { merge: true }), true);
for (const u of ['set', 'cli', 'moto']) await t(`ATTACK refused: « ${u} » turns the service on`, as(u).doc('config/tarifs').set({ moto: MOTO }, { merge: true }), false);
await t('owner logs the commission change', as('boss').doc('commlog/m1').set({ k: 'moto', from: 12, v: 15, at: 1, by: 'boss' }), true);
await t('support prepares a moto ride, the client confirms it himself', as('set').doc('assist/a1').set({ uid: 'cli', by: 'set', byName: 'S', cname: 'C', svc: 'moto', from: 'a', to: 'b', note: '', at: 1, st: 'sent' }), true);
await t('rules marker v32 readable', cli.doc('rulesv/v32-2026-12-19').get(), true); await t('rules marker v31 still readable', cli.doc('rulesv/v31-2026-12-19').get(), true);
console.log(`\n${pass} OK, ${fail} FAIL`); await env.cleanup(); process.exit(fail ? 1 : 0);
