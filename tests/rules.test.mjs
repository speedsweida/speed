// Tests des règles Firestore (portefeuille, verrouillage des infos) : lancés sur GitHub Actions avec l'émulateur
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import firebase from 'firebase/compat/app'; import 'firebase/compat/firestore';
const env = await initializeTestEnvironment({ projectId: 'speed-test', firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
let pass = 0, fail = 0;
function t2(name, c, x) { c ? pass++ : fail++; console.log(c ? '✓' : '✗', name, c ? '' : JSON.stringify(x)); }
async function t(name, p, ok) { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log('✓', name); } catch (e) { fail++; console.log('✗', name, '\n   ', e.message.split('\n')[0]); } }
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await d.doc('admins/boss').set({ role: 'owner', active: true });
  await d.doc('config/tarifs').set({ comm: 10, rcomm: 10 });
  await d.doc('vouchers/h1').set({ code: 'SPD-X', amt: 2000, used: false, at: 1 });
  await d.doc('vouchers/h3').set({ code: 'SPD-W', amt: 2000, used: false, at: 1 });
  await d.doc('vouchers/h2').set({ code: 'SPD-Y', amt: 500, used: true, usedBy: 'old', at: 1 });
  await d.doc('orders/o1').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, service: 'taxi' });
  await d.doc('orders/ms1').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, km: 8, service: 'taxi', stops: [{ v: 'a', lat: 1, lon: 1 }], si: 0 });
  await d.doc('orders/ms3').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, km: 8, service: 'taxi' });
  await d.doc('orders/ms2').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, km: 8, service: 'taxi', paid: 'wallet' });
  await d.doc('config/tarifs').set({ tb: 1, tk: 0.35, wm: 0.05, wf: 3 }, { merge: true });
  await d.doc('orders/o2').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 1, total: 15, sub: 12, fee: 3, service: 'food' });
  await d.doc('private/cli').set({ role: 'client', client: { fn: 'C' } });
  await d.doc('private/drv').set({ role: 'pro', pro: { fn: 'Karim', ln: 'A', ph: '0944', em: 'k@m' } });
  await d.doc('pros/drv').set({ name: 'Karim A', status: 'approved', online: false });
  await d.doc('restos/res').set({ name: 'Chez A', phone: '0933', owner: 'Sami A', status: 'approved', open: false });
});
const as = u => env.authenticatedContext(u).firestore();
let LO = Date.now() - 5 * 3600e3; const lo = () => (LO += 30000);
// commande client : écrite avec l'heure dans le compte (anti-abus), comme le fait l'appli
const mko = (db, uid, id, data) => { const T = lo(), b = db.batch(); b.set(db.doc('orders/' + id), { ...data, createdAt: T }); b.set(db.doc('private/' + uid), { lastOrd: T }, { merge: true }); return b.commit(); };
const cli = as('cli'), drv = as('drv'), res = as('res'), boss = as('boss'), thief = as('thief');

// --- recharge avec une carte ---
await t('client cannot list vouchers', cli.collection('vouchers').get(), false);
await t('client can read a card by its code hash', cli.doc('vouchers/h1').get(), true);
await t('client cannot add money without a card', cli.doc('wallets/cli').set({ bal: 999999, op: 'redeem', ref: 'nope', at: 1 }), false);
await t('client cannot create a card', cli.doc('vouchers/hx').set({ amt: 100000, used: false }), false);
{ const b = cli.batch(); b.set(cli.doc('vouchers/h1'), { used: true, usedBy: 'cli', usedAt: 2 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 3000, op: 'redeem', ref: 'h1', at: 2 }, { merge: true });
  await t('redeem with inflated amount refused', b.commit(), false); }
{ const b = cli.batch(); b.set(cli.doc('vouchers/h1'), { used: true, usedBy: 'cli', usedAt: 2 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 2000, op: 'redeem', ref: 'h1', at: 2 }, { merge: true });
  await t('redeem valid card (+$20)', b.commit(), true); }
{ const b = thief.batch(); b.set(thief.doc('vouchers/h1'), { used: true, usedBy: 'thief', usedAt: 3 }, { merge: true }); b.set(thief.doc('wallets/thief'), { bal: 2000, op: 'redeem', ref: 'h1', at: 3 }, { merge: true });
  await t('same card twice refused', b.commit(), false); }
{ const b = thief.batch(); b.set(thief.doc('vouchers/h2'), { used: true, usedBy: 'thief', usedAt: 3 }, { merge: true }); b.set(thief.doc('wallets/thief'), { bal: 500, op: 'redeem', ref: 'h2', at: 3 }, { merge: true });
  await t('already used card refused', b.commit(), false); }

// --- paiement d'une commande ---
await t('paid flag without payment refused', cli.doc('orders/o1').update({ paid: 'wallet' }), false);
await t('client cannot lower price after acceptance', cli.doc('orders/o1').update({ total: 1 }), false);
const pay = (db, oid, amt, sh, fee, bal) => { const b = db.batch(); b.set(db.doc('tx/' + oid), { cid: 'cli', oid, amt, sh, to: Object.keys(sh), fee, c: 10, cl: {}, at: 4 });
  b.set(db.doc('wallets/cli'), { bal, op: 'pay', ref: oid, at: 4 }, { merge: true }); b.set(db.doc('orders/' + oid), { paid: 'wallet' }, { merge: true }); return b.commit(); };
await t('pay less than the price refused', pay(cli, 'o1', 500, { drv: 450 }, 50, 1500), false);
await t('pay skipping commission refused', pay(cli, 'o1', 1250, { drv: 1250 }, 0, 750), false);
await t('pay without debiting the balance refused', pay(cli, 'o1', 1250, { drv: 1125 }, 125, 2000), false);
await t('pay $12.50 taxi (driver 11.25, fee 1.25)', pay(cli, 'o1', 1250, { drv: 1125 }, 125, 750), true);
await t('pay food with balance too low refused (no negative)', pay(cli, 'o2', 1500, { res: 1200, drv: 270 }, 30, -750), false);

const claim = (db, u, oid, add, base) => { const b = db.batch(); b.set(db.doc('tx/' + oid), { cl: { [u]: true } }, { merge: true }); b.set(db.doc('wallets/' + u), { bal: base + add, op: 'claim', ref: oid, at: 5 }, { merge: true }); return b.commit(); };
{ const b = cli.batch(); b.set(cli.doc('vouchers/h3'), { used: true, usedBy: 'cli', usedAt: 4 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 2750, op: 'redeem', ref: 'h3', at: 4 }, { merge: true });
  await t('second card adds to existing balance', b.commit(), true); }
await t('food: restaurant underpaid refused', pay(cli, 'o2', 1500, { res: 100, drv: 1265 }, 135, 1250), false);
await t('food: restaurant commission skipped refused', pay(cli, 'o2', 1500, { res: 1200, drv: 270 }, 30, 1250), false);
await t('food $15 paid (resto 10.80, driver 2.70, fee 1.50)', pay(cli, 'o2', 1500, { res: 1080, drv: 270 }, 150, 1250), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o2').update({ status: 3 }));
await t('restaurant claims its $10.80', claim(res, 'res', 'o2', 1080, 0), true);
// --- part du chauffeur ---
await t('driver cannot claim before the order is done', claim(drv, 'drv', 'o1', 1125, 0), false);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o1').update({ status: 3 }));
await t('driver cannot claim more than his share', claim(drv, 'drv', 'o1', 5000, 0), false);
await t('stranger cannot claim', claim(thief, 'thief', 'o1', 1125, 0), false);
await t('driver claims his share after delivery', claim(drv, 'drv', 'o1', 1125, 0), true);
await t('driver cannot claim twice', claim(drv, 'drv', 'o1', 1125, 1125), false);

// --- retrait ---
const wd = (db, u, id, amt, bal) => { const b = db.batch(); b.set(db.doc('wd/' + id), { uid: u, amt, to: '09', status: 'pending', at: 6 }); b.set(db.doc('wallets/' + u), { bal, op: 'wd', ref: id, at: 6 }, { merge: true }); return b.commit(); };
await t('withdraw more than balance refused', wd(drv, 'drv', 'w1', 5000, -3875), false);
await t('withdraw $10 ok', wd(drv, 'drv', 'w2', 1000, 125), true);
await t('driver cannot mark his withdrawal paid', drv.doc('wd/w2').update({ status: 'done' }), false);
await t('admin marks withdrawal paid', boss.doc('wd/w2').update({ status: 'done' }), true);
await t('admin creates a card', boss.doc('vouchers/h9').set({ code: 'SPD-Z', amt: 5000, used: false, at: 7 }), true);
await t('other user cannot read my balance', thief.doc('wallets/cli').get(), false);

// --- achat de solde ---
await t('client declares a Sham Cash payment', cli.doc('buyreq/b1').set({ uid: 'cli', amt: 2000, ref: 'SC123', status: 'pending', at: 9 }), true);
await t('client cannot approve his own purchase', cli.doc('buyreq/b1').update({ status: 'done' }), false);
await t('client cannot create an approved purchase', cli.doc('buyreq/b2').set({ uid: 'cli', amt: 2000, ref: 'X', status: 'done', at: 9 }), false);
await t('other user cannot read the purchase', thief.doc('buyreq/b1').get(), false);
{ const b = boss.batch(); b.set(boss.doc('buyreq/b1'), { status: 'done' }, { merge: true }); b.set(boss.doc('wallets/cli'), { bal: 3250, op: 'adm', ref: 'b1', at: 9 }, { merge: true });
  await t('admin approves and credits', b.commit(), true); }
// --- relevés hebdomadaires ---
await t('driver cannot write a statement', drv.doc('stmts/w_drv').set({ uid: 'drv', net: 9999 }), false);
await t('admin freezes a statement', boss.doc('stmts/w_drv').set({ uid: 'drv', role: 'pro', net: 10 }), true);
await t('driver reads his statement', drv.doc('stmts/w_drv').get(), true);
await t('other user cannot read it', thief.doc('stmts/w_drv').get(), false);
// --- Speed Fleet ---
const fl = as('fl');
await env.withSecurityRulesDisabled(c => c.firestore().doc('private/fl').set({ role: 'fleet', fleet: { fn: 'F' } }));
await t('fleet owner registers (pending)', fl.doc('fleets/fl').set({ name: 'Taxi Abou', status: 'pending', vehicles: [] }), true);
await t('fleet owner cannot approve himself', fl.doc('fleets/fl').update({ status: 'approved' }), false);
await t('pending fleet cannot create invite code', fl.doc('fleetcodes/ABC123').set({ fleet: 'fl', name: 'Taxi Abou' }), false);
await t('admin approves fleet', boss.doc('fleets/fl').update({ status: 'approved' }), true);
await t('approved fleet creates invite code', fl.doc('fleetcodes/ABC123').set({ fleet: 'fl', name: 'Taxi Abou' }), true);
await t('driver cannot join a fleet with a wrong code', drv.doc('pros/drv').update({ fleet: 'fl', fleetCode: 'ZZZ999' }), false);
const joinF = (db, uid, fleet, code) => { const b = db.batch(); b.set(db.doc('prosx/' + uid), { fleetCode: code }, { merge: true }); b.set(db.doc('pros/' + uid), { fleet, fleetName: 'Taxi Abou' }, { merge: true }); return b.commit(); };
await t('v30: wrong code in the private record: refused', joinF(drv, 'drv', 'fl', 'ZZZ999'), false); await t('v30: the code is never stored in the public record', drv.doc('pros/drv').update({ fleetCode: 'ABC123' }), false);
await t('driver joins with the code', joinF(drv, 'drv', 'fl', 'ABC123'), true);
await t('fleet assigns a vehicle', fl.doc('pros/drv').update({ fleetVeh: 'v1' }), true);
await t('fleet cannot rename driver', fl.doc('pros/drv').update({ name: 'X' }), false);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o5').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, service: 'taxi' }));
await t('driver tags his trip with his fleet', drv.doc('orders/o5').update({ fleet: 'fl' }), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o5old').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, service: 'taxi', fleet: 'anc' })); await t('v30: a trip of the previous fleet stays with it', drv.doc('orders/o5old').update({ fleet: 'fl' }), false);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o5done').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi' })); await t('v30: a finished trip cannot be moved to a new fleet', drv.doc('orders/o5done').update({ fleet: 'fl' }), false);
await t('driver cannot tag with another fleet', drv.doc('orders/o5').update({ fleet: 'other' }), false);
await t('fleet reads its drivers trips', fl.doc('orders/o5').get(), true);
await t('fleet cannot read other trips', fl.doc('orders/o1').get(), false);
await t('stranger cannot read fleet', thief.doc('fleets/fl').get(), false);
await t('fleet removes driver', fl.doc('pros/drv').update({ fleet: '', fleetName: '', fleetVeh: '' }), true);
// --- infos verrouillées ---
await t('driver cannot change his name (pros)', drv.doc('pros/drv').update({ name: 'Faux' }), false);
await t('driver can still go online', drv.doc('pros/drv').update({ online: true }), true);
await t('driver cannot change his phone (private)', drv.doc('private/drv').update({ 'pro.ph': '0999' }), false);
await t('driver saves his sign-in account (login)', drv.doc('private/drv').set({ login: 'k@m' }, { merge: true }), true);
await t('driver account cannot add a client profile', drv.doc('private/drv').update({ client: { fn: 'K', ph: '0944' } }), false);
await t('driver account cannot order', drv.doc('orders/x1').set({ cid: 'drv', status: 0, service: 'taxi', total: 5 }), false);
await t('client orders', mko(cli, 'cli', 'x2', { cid: 'cli', status: 0, service: 'taxi', total: 5 }), true);
await t('admin account cannot register on a platform', boss.doc('private/boss').set({ role: 'client', client: { fn: 'A' } }), false);
await t('new account: only its own role profile', thief.doc('private/thief').set({ role: 'client', client: { fn: 'T' }, pro: { fn: 'T' } }), false);
// --- Speed Fleet : inscription exactement comme l'appli (sans données préparées) ---
{ const f2 = as('fl2'), f3 = as('fl3'), D = { fn: 'Mounes', ln: 'Wahbi', co: 'Wissam Delivery', ph: '0998159914', nv: 9 };
  await t('fleet signup writes role', f2.doc('private/fl2').set({ role: 'fleet' }, { merge: true }), true);
  await t('fleet form saves private', f2.doc('private/fl2').set({ role: 'fleet', fleet: D }, { merge: true }), true);
  await t('fleet form creates fleet', f2.doc('fleets/fl2').set({ name: D.co, owner: 'Mounes Wahbi', phone: D.ph, nv: D.nv, status: 'pending', vehicles: [], at: 5 }), true);
  await t('fleet form saves private (no role yet)', f3.doc('private/fl3').set({ role: 'fleet', fleet: D }, { merge: true }), true);
  await t('fleet form creates fleet (no role yet)', f3.doc('fleets/fl3').set({ name: D.co, owner: 'Mounes Wahbi', phone: D.ph, nv: D.nv, status: 'pending', vehicles: [], at: 5 }), true);
  await t('fleet reads its own fleet doc', f2.doc('fleets/fl2').get(), true);
  await t('fleet watches its drivers', f2.collection('pros').where('fleet', '==', 'fl2').get(), true); }
// --- contrôle de sécurité : commandes, envoi, offres ---
await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
  await d.doc('orders/s1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi' });
  await d.doc('pros/newp').set({ name: 'New', status: 'pending' });
  await d.doc('offers/of1').set({ oid: 's1', cid: 'cli', pid: 'drv', price: 6 }); });
const np = as('newp');
await t('client cannot mark his order completed', cli.doc('orders/s1').update({ status: 3 }), false);
await t('client cannot assign a driver without an offer', cli.doc('orders/s1').update({ status: 1, pid: 'thief', total: 1 }), false);
await t('client cannot accept an offer at another price', cli.doc('orders/s1').update({ status: 1, pid: 'drv', total: 1, offer: 'of1' }), false);
await t('client accepts a real offer', cli.doc('orders/s1').update({ status: 1, pid: 'drv', pname: 'Karim', total: 6, offer: 'of1' }), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s2').set({ cid: 'cli', status: 0, total: 5, service: 'taxi' }));
await t('unapproved driver cannot read open orders', np.doc('orders/s2').get(), false);
await t('approved driver reads open orders', drv.doc('orders/s2').get(), true);
await t('unapproved driver cannot self-dispatch', np.doc('orders/s2').update({ disp: { pid: 'newp', until: 9 } }), false);
await t('unapproved driver cannot make offers', np.doc('offers/of2').set({ oid: 's2', cid: 'cli', pid: 'newp', price: 3 }), false);
await t('approved driver makes an offer', drv.doc('offers/of3').set({ oid: 's2', cid: 'cli', pid: 'drv', price: 3 }), true);
await t('client cannot create an already-assigned order', mko(cli, 'cli', 's3', { cid: 'cli', status: 0, total: 5, pid: 'drv', service: 'taxi' }), false);
await t('client cannot skip restaurant acceptance', mko(cli, 'cli', 's4', { cid: 'cli', status: 0, total: 5, rid: 'res', rstatus: 'ready', service: 'food' }), false);
await t('client creates a normal order', mko(cli, 'cli', 's5', { cid: 'cli', status: 0, total: 5, service: 'taxi', createdAt: 1 }), true);
await t('unapproved driver cannot open a chat on an open order', np.doc('chats/s2_newp').set({ oid: 's2', cid: 'cli', pid: 'newp', at: 1 }), false);
await t('approved driver opens a chat on an open order', drv.doc('chats/s2_drv').set({ oid: 's2', cid: 'cli', pid: 'drv', at: 1 }), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s6').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'taxi' }));
await t('client cannot cancel once a driver took the order', cli.doc('orders/s6').update({ status: -1 }), false);
await t('client cancels a waiting order', cli.doc('orders/s5').update({ status: -1 }), true);
await t('v30: a client can no longer announce a fake rush hour', cli.doc('rush/now').set({ at: Date.now(), vil: 'shahba' }), false);
await t('v30: the team announces a rush hour', boss.doc('rush/now').set({ at: Date.now(), vil: 'admin' }), true);
await t('rush signal must be recent', boss.doc('rush/now').set({ at: 1, vil: 'x' }), false);
await t('rush signal at most every 10 minutes', boss.doc('rush/now').set({ at: Date.now(), vil: 'admin' }), false);
// --- prix minimum, envoi des courses, étapes de mission (contrôle de sécurité) ---
await t('client cannot send a taxi price below the tariff', mko(cli, 'cli', 'p1', { cid: 'cli', status: 0, total: 0.2, service: 'taxi', km: 3 }), false);
await t('client cannot underpay a long taxi ride', mko(cli, 'cli', 'p2', { cid: 'cli', status: 0, total: 1, service: 'taxi', km: 20 }), false);
await t('client sends a correct taxi price', mko(cli, 'cli', 'p3', { cid: 'cli', status: 0, total: 2.1, service: 'taxi', km: 3 }), true);
await t('taxi with a 10 % tip accepted', mko(cli, 'cli', 'pt1', { cid: 'cli', status: 0, total: 2.31, tip: 0.21, service: 'taxi', km: 3 }), true);
await t('tip cannot hide an underpaid fare', mko(cli, 'cli', 'pt2', { cid: 'cli', status: 0, total: 2.1, tip: 0.4, service: 'taxi', km: 3 }), false);
await t('negative tip refused', mko(cli, 'cli', 'pt3', { cid: 'cli', status: 0, total: 2.1, tip: -1, service: 'taxi', km: 3 }), false);
await t('client cannot cut the delivery fee', mko(cli, 'cli', 'p4', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.05, total: 4.05, km: 2 }), false);
await t('food total must equal dishes + delivery', mko(cli, 'cli', 'p5', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 1, km: 2 }), false);
await t('client sends a correct food order', mko(cli, 'cli', 'p6', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 4.8, km: 2 }), true);
await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
  await d.doc('pros/drv2').set({ name: 'D2', status: 'approved' });
  await d.doc('orders/q1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi', disp: { pid: 'drv', until: Date.now() + 60000 } });
  await d.doc('orders/q2').set({ cid: 'cli', status: 0, total: 5, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 1 });
  await d.doc('orders/q3').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'taxi' });
  await d.doc('orders/q4').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'food', rid: 'res', rstatus: 'ready', sub: 4, fee: 1 }); });
const d2 = as('drv2');
await t('driver cannot steal an offer made to another driver', d2.doc('orders/q1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 } }), false);
await t('stranger cannot cancel the dispatch of an order', d2.doc('orders/q1').update({ disp: null, tried: [] }), false);
await t('offered driver can decline', drv.doc('orders/q1').update({ disp: null, tried: ['drv'] }), true);
await t('driver takes a free order for himself', d2.doc('orders/q1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 }, tried: ['drv'] }), true);
await t('driver cannot lock an order for hours', drv.doc('orders/s2').update({ disp: { pid: 'drv', until: Date.now() + 3600000 } }), false);
await t('driver cannot fake an admin offer', drv.doc('orders/s2').update({ disp: { pid: 'drv', until: Date.now() + 60000, adm: 1 } }), false);
await t('no dispatch before the restaurant accepts', drv.doc('orders/q2').update({ disp: { pid: 'drv', until: Date.now() + 60000 } }), false);
await t('driver cannot jump straight to delivered', drv.doc('orders/q3').update({ status: 3, doneAt: 1 }), false);
await t('driver advances one step', drv.doc('orders/q3').update({ status: 2 }), true);
await t('no pickup before the restaurant hands over', drv.doc('orders/q4').update({ status: 2 }), false);
// --- code de livraison ---
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/k1').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, service: 'food', rid: 'sampleR', sub: 4, fee: 1 }));
await t('client stores the delivery code', cli.doc('dcodes/k1').set({ cid: 'cli', c: '4821' }), true);
await t('driver cannot read the delivery code', drv.doc('dcodes/k1').get(), false);
await t('client cannot change the code later', cli.doc('dcodes/k1').set({ cid: 'cli', c: '0000' }), false);
await t('driver cannot deliver without the code', drv.doc('orders/k1').update({ status: 3, doneAt: 1 }), false);
await t('driver cannot deliver with a wrong code', drv.doc('orders/k1').update({ status: 3, doneAt: 1, dc: '1111' }), false);
await t('driver delivers with the client code', drv.doc('orders/k1').update({ status: 3, doneAt: 1, dc: '4821' }), true);
await t('taxi trip ends without a code', drv.doc('orders/q3').update({ status: 3, doneAt: 1 }), true);
// --- QR de retrait au restaurant ---
await t('driver cannot mark picked without the QR', drv.doc('orders/q4').update({ rstatus: 'picked' }), false);
await t('restaurant stores the pick-up QR code', res.doc('hcodes/q4').set({ rid: 'res', c: '482915' }), true);
await t('driver cannot read the pick-up QR code', drv.doc('hcodes/q4').get(), false);
await t('other restaurant cannot create the QR', d2.doc('hcodes/q2').set({ rid: 'drv2', c: '111111' }), false);
await t('restaurant cannot change the QR later', res.doc('hcodes/q4').set({ rid: 'res', c: '000000' }), false);
await t('driver cannot use a wrong QR', drv.doc('orders/q4').update({ rstatus: 'picked', hc: '111111' }), false);
await t('driver scans the QR: picked', drv.doc('orders/q4').update({ rstatus: 'picked', hc: '482915' }), true);
await t('then pickup is allowed', drv.doc('orders/q4').update({ status: 2 }), true);
// --- appel de l'admin à un chauffeur hors ligne ---
await t('driver cannot write a call', drv.doc('calls/drv').set({ at: 1 }), false);
await t('boss sends a call to an offline driver', boss.doc('calls/drv').set({ at: 5 }), true);
await t('anyone can read one call (no personal data)', env.unauthenticatedContext().firestore().doc('calls/drv').get(), true);
await t('nobody can list calls', thief.collection('calls').get(), false);
// --- le restaurant demande un livreur (commande téléphone / WhatsApp) ---
const so = { service: 'food', src: 'store', cid: 'res', rid: 'res', rname: 'Chez A', from: 'a', to: 'b', km: 4, sub: 5, fee: 1.1, total: 6.1, status: 0, rstatus: 'accepted', items: [] };
await t('approved restaurant requests a courier', res.doc('orders/st1').set(so), true);
await t('restaurant cannot underprice the delivery', res.doc('orders/st2').set({ ...so, fee: 0.1, total: 5.1 }), false);
await t('restaurant cannot request for another restaurant', res.doc('orders/st3').set({ ...so, rid: 'other' }), false);
await t('driver cannot create a store delivery', drv.doc('orders/st4').set({ ...so, cid: 'drv', rid: 'drv' }), false);
await t('restaurant stores the customer phone', res.doc('contacts/st1').set({ cid: 'res', cphone: '0999', rid: 'res' }), true);
// --- SOS ---
await t('client sends an SOS', cli.doc('sos/s1').set({ uid: 'cli', role: 'client', oid: '', no: '', lat: 1, lon: 2, at: 1, done: false }), true);
await t('nobody sends an SOS for someone else', cli.doc('sos/s2').set({ uid: 'drv', role: 'client', oid: '', no: '', lat: 1, lon: 2, at: 1, done: false }), false);
await t('driver cannot read another SOS', drv.doc('sos/s1').get(), false);
await t('boss marks the SOS handled', boss.doc('sos/s1').update({ done: true, by: 'boss' }), true);
await t('client cannot close his SOS himself', cli.doc('sos/s1').update({ done: false }), false);
// --- compte supprimé ---
await t('only the owner marks an account deleted', drv.doc('deleted/cli').set({ at: 1 }), false);
const gone = as('gone');
await t('owner marks an account deleted', boss.doc('deleted/gone').set({ at: 1, by: 'boss' }), true);
await t('deleted account cannot register again', gone.doc('private/gone').set({ role: 'client', client: { fn: 'x' } }), false);
await t('deleted person reads the deletion notice', gone.doc('deleted/gone').get(), true);
// --- le chauffeur note le client ---
await t('driver cannot rate before the end', drv.doc('orders/st1').update({ crate: 4 }), false);
// --- partage du trajet ---
await t('stranger cannot share someone else trip', thief.doc('shares/sh1').set({ cid: 'thief', oid: 'q4', pid: 'drv', pname: '', veh: 0, to: null, exp: Date.now() + 3600e3 }), false);
await t('nobody lists the shared trips', thief.collection('shares').get(), false);
// --- réclamations ---
await t('client opens a complaint', cli.doc('tickets/k1').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'open', at: 1, upd: 1, msgs: [{ by: 'u', txt: 'help', at: 1 }] }), true);
await t('client cannot write as the team', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'a', txt: 'fake', at: 2 }], upd: 2, st: 'open' }), false);
await t('client adds a message', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'u', txt: 'more', at: 2 }], upd: 2, st: 'open' }), true);
await t('client cannot rewrite history', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'changed', at: 1 }, { by: 'u', txt: 'more', at: 2 }, { by: 'u', txt: 'x', at: 3 }], upd: 3, st: 'open' }), false);
await t('another user cannot read the complaint', drv.doc('tickets/k1').get(), false);
await t('team answers', boss.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'u', txt: 'more', at: 2 }, { by: 'a', txt: 'ok', at: 3 }], st: 'answered', upd: 3 }), true);
// --- codes promo ---
await t('team creates a promo code', boss.doc('coupons/WELCOME').set({ on: true, pct: 50, max: 1, min: 0, svc: 'all', until: Date.now() + 864e5, at: 1 }), true);
await t('client cannot create a promo code', cli.doc('coupons/FREE').set({ on: true, pct: 100, max: 99, until: Date.now() + 864e5 }), false);
const co = { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 0.7, cpn: 'WELCOME', cdisc: 1, tried: [] };
await t('coupon order without the usage record refused', mko(cli, 'cli', 'cp0', co), false);
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp1'), { ...co, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_cli'), { uid: 'cli', c: 'WELCOME', oid: 'cp1', at: 1 }); await t('client orders with a promo code', bt.commit(), true); }
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp2'), { ...co, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_cli'), { uid: 'cli', c: 'WELCOME', oid: 'cp2', at: 2 }, { merge: true }); await t('promo code used only once', bt.commit(), false); }
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp3'), { ...co, cdisc: 5, total: -3.3, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_x'), { uid: 'cli', c: 'WELCOME', oid: 'cp3', at: 2 }); await t('discount above the coupon maximum refused', bt.commit(), false); }
// --- journal d'audit ---
await t('admin writes an audit entry', boss.doc('adminlog/l1').set({ by: 'boss', em: '', act: 'put', c: 'orders', id: 'q1', v: '{}', at: 1 }), true);
await t('admin cannot forge another author', boss.doc('adminlog/l2').set({ by: 'drv', em: '', act: 'put', c: 'orders', id: 'q1', v: '{}', at: 1 }), false);
await t('nobody edits the audit log', boss.doc('adminlog/l1').update({ v: 'x' }), false);
await t('nobody deletes the audit log', boss.doc('adminlog/l1').delete(), false);
await t('driver cannot write the audit log', drv.doc('adminlog/l3').set({ by: 'drv', em: '', act: 'put', c: 'x', id: 'y', v: '', at: 1 }), false);
await t('driver cannot read the audit log', drv.doc('adminlog/l1').get(), false);
// --- demande habituelle par heure ---
await t('order adds 1 to its hour (first)', cli.doc('demand/h13').set({ n: 1 }), true);
await t('order adds 1 to its hour', cli.doc('demand/h13').set({ n: 2 }), true);
await t('new hour starts at 1', drv.doc('demand/h7').set({ n: 1 }), true);
await t('cannot jump the counter', cli.doc('demand/h13').set({ n: 50 }), false);
// numéros de commande : 100 compteurs répartis, chacun n'avance que d'un cran
await t('order number shard: first use starts at 0', cli.doc('counters/o42').set({ n: 0 }), true);
await t('order number shard: +1', cli.doc('counters/o42').update({ n: 1 }), true);
await t('order number shard: cannot jump', cli.doc('counters/o42').update({ n: 7 }), false);
await t('order number shard: only o00 … o99', cli.doc('counters/x1').set({ n: 0 }), false);
await t('order number shard: no extra field', cli.doc('counters/o43').set({ n: 0, x: 1 }), false);
await t('order number shard: an anonymous visitor cannot read', env.unauthenticatedContext().firestore().doc('counters/o42').get(), false);
await t('no other fields', cli.doc('demand/h13').set({ n: 3, x: 1 }), false);
await t('no other docs', cli.doc('demand/z').set({ n: 1 }), false);
await t('anyone can read demand', drv.doc('demand/h13').get(), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s7').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', fleet: 'fl' }));
await t('client reviews a completed order', cli.doc('reviews/s7').set({ oid: 's7', cid: 'cli', pid: 'drv', pname: 'K', fleet: 'fl', stars: 4, txt: 'ok', at: 1 }), true);
await t('driver cannot read comments about him', drv.doc('reviews/s7').get(), false);
await t('fleet owner reads comments on his driver', fl.doc('reviews/s7').get(), true);
await t('admin reads comments', boss.doc('reviews/s7').get(), true);
await t('user cannot delete own private file', drv.doc('private/drv').delete(), false);
await t('approved driver cannot replace ID photo', drv.doc('ids/drv/photos/id').set({ img: 'data:image/png;base64,AA' }), false);
await t('new client account ok', thief.doc('private/thief').set({ role: 'client', client: { fn: 'T' } }), true);
await t('restaurant cannot rename itself', res.doc('restos/res').update({ name: 'Autre' }), false);
await t('restaurant cannot set its own commission', res.doc('restos/res').update({ comm: 1 }), false);
await t('restaurant can still edit other fields', res.doc('restos/res').update({ desc: 'ok' }), true);
await t('admin can set a restaurant commission', boss.doc('restos/res').update({ comm: 12 }), true);
await t('admin changes driver phone', boss.doc('private/drv').update({ 'pro.ph': '0999' }), true);
await t('driver sends a change request', drv.doc('chreq/drv').set({ uid: 'drv', role: 'pro', msg: 'nouveau numéro', name: 'Karim A', phone: '0944', at: 8, done: false }), true);

// --- taxi à plusieurs arrêts, attente, changement de destination ---
await t('driver cannot finish before the stops are done', drv.doc('orders/ms1').update({ status: 3, doneAt: 9 }), false);
await t('driver starts waiting at a stop', drv.doc('orders/ms1').update({ wa: Date.now() }), true);
await t('driver cannot skip two stops at once', drv.doc('orders/ms1').update({ si: 2 }), false);
await t('driver leaves the stop and logs the wait', drv.doc('orders/ms1').update({ si: 1, wa: null, wl: [{ i: 0, m: 8 }], wmin: 5 }), true);
await t('waiting fee above the admin rate refused', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 1, total: 6 }), false);
await t('waiting fee cannot be added without raising the total correctly', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 0.25, total: 9 }), false);
await t('driver finishes with the waiting fee', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 0.25, total: 5.25 }), true);
await t('no waiting fee on a ride paid by wallet', drv.doc('orders/ms2').update({ status: 3, doneAt: 9, wfee: 0.1, total: 5.1, wmin: 2 }), false);
await t('client cannot change destination to a price below the tariff', cli.doc('orders/ms3').update({ to: 'b', km: 40, total: 3, dchg: 1, dchgAt: 1 }), false);
await t('client changes destination accepting the new price', cli.doc('orders/ms3').update({ to: 'b', km: 10, total: 4.5, dchg: 1, dchgAt: 1 }), true);
await t('driver cannot change the destination', drv.doc('orders/ms3').update({ to: 'c', dchg: 2 }), false);

// --- branches et employés de restaurant ---
{ const stfu = as('stf');
  await t('restaurant keeps up to 5 branches', res.doc('restos/res').update({ branches: [1, 2, 3, 4, 5].map(i => ({ id: 'b' + i, at: 'shahba', ph: '', on: true })) }), true);
  await t('restaurant cannot add a 6th branch', res.doc('restos/res').update({ branches: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'b' + i, at: 'shahba' })) }), false);
  await t('restaurant creates a staff invitation', res.doc('sinv/CODE1234').set({ rid: 'res', name: 'Ali', perms: ['orders'], used: false, at: 1, until: Date.now() + 86400000 }), true);
  await t('nobody else can invite staff for the restaurant', thief.doc('sinv/CODE9999').set({ rid: 'res', name: 'X', perms: ['orders', 'menu'], used: false, at: 1, until: Date.now() + 86400000 }), false);
  await t('staff cannot join with more rights than invited', (() => { const b = stfu.batch(); b.set(stfu.doc('private/stf'), { role: 'staff', staff: { rid: 'res' } }, { merge: true }); b.set(stfu.doc('staff/stf'), { rid: 'res', perms: ['orders', 'menu'], name: 'Ali', code: 'CODE1234', at: 1 }); b.set(stfu.doc('sinv/CODE1234'), { used: true, usedBy: 'stf', usedAt: 1 }, { merge: true }); return b.commit(); })(), false);
  await t('staff joins with the invitation code', (() => { const b = stfu.batch(); b.set(stfu.doc('private/stf'), { role: 'staff', staff: { rid: 'res' } }, { merge: true }); b.set(stfu.doc('staff/stf'), { rid: 'res', perms: ['orders'], name: 'Ali', code: 'CODE1234', at: 1 }); b.set(stfu.doc('sinv/CODE1234'), { used: true, usedBy: 'stf', usedAt: 1 }, { merge: true }); return b.commit(); })(), true);
  await t('a used code cannot be used again', (() => { const b = thief.batch(); b.set(thief.doc('staff/thief'), { rid: 'res', perms: ['orders'], name: 'T', code: 'CODE1234', at: 1 }); b.set(thief.doc('sinv/CODE1234'), { used: true, usedBy: 'thief', usedAt: 2 }, { merge: true }); return b.commit(); })(), false);
  await t('staff with "orders" reads the restaurant orders', stfu.collection('orders').where('rid', '==', 'res').get(), true);
  await t('staff with "orders" marks an order ready', stfu.doc('orders/o2').update({ rstatus: 'ready' }), true);
  await t('staff without "menu" cannot edit the restaurant', stfu.doc('restos/res').update({ desc: 'x' }), false);
  await t('staff cannot raise its own rights', stfu.doc('staff/stf').update({ perms: ['orders', 'menu', 'stats'] }), false);
  await t('owner gives the "menu" right', res.doc('staff/stf').update({ perms: ['orders', 'menu'] }), true);
  await t('staff with "menu" edits the menu', stfu.doc('restos/res').update({ desc: 'y' }), true);
  await t('staff cannot change the restaurant commission', stfu.doc('restos/res').update({ comm: 0 }), false);
  await t('owner removes the staff member', res.doc('staff/stf').delete(), true);
  await t('removed staff can no longer read orders', stfu.doc('orders/o2').get(), false);
}

// --- positions précises des chauffeurs (pos) et partage de course ---
await t('driver writes his precise position', drv.doc('pos/drv').set({ lat: 32.7, lon: 36.5, hd: 0, at: 1, on: true, veh: 0, fleet: '', vis: ['cli'] }), true);
await t('driver cannot write someone else position', drv.doc('pos/other').set({ lat: 1, lon: 1, at: 1 }), false);
await t('driver cannot add unknown fields to his position', drv.doc('pos/drv').set({ lat: 1, lon: 1, at: 1, note: 'x' }), false);
await t('client of the current ride reads the driver position', cli.doc('pos/drv').get(), true);
await t('another user cannot read the driver position', thief.doc('pos/drv').get(), false);
await t('another user cannot list driver positions', thief.collection('pos').get(), false);
await t('admin team reads driver positions', boss.collection('pos').get(), true);

// --- anti-abus : commandes en rafale ---
await t('order without the time stamp in the account refused', cli.doc('orders/rl0').set({ cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: lo() }), false);
{ const T = lo(), b = cli.batch(); b.set(cli.doc('orders/rl1'), { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: T }); b.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); await t('order with the time stamp accepted', b.commit(), true);
  const b2 = cli.batch(); b2.set(cli.doc('orders/rl2'), { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: T + 5000 }); b2.set(cli.doc('private/cli'), { lastOrd: T + 5000 }, { merge: true }); await t('second order 5 s later refused', b2.commit(), false); }
{ const b = cli.batch(); b.set(cli.doc('private/cli'), { lastOrd: Date.now() + 10 * 60e3 }, { merge: true }); await t('time stamp in the future refused', b.commit(), false); }

// --- rôles de l'équipe : auditeur en lecture seule, finance, espèces ---
await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/aud').set({ role: 'staff', active: true, perms: { audit: true } }); await f.doc('admins/fin').set({ role: 'staff', active: true, perms: { finance: true } }); await f.doc('admins/mkt').set({ role: 'staff', active: true, perms: { marketing: true } }); });
{ const aud = as('aud'), fin = as('fin'), mkt = as('mkt');
  await t('auditor reads orders', aud.collection('orders').get(), true);
  await t('auditor reads wallets', aud.doc('wallets/cli').get(), true);
  await t('auditor cannot change an order', aud.doc('orders/o1').update({ status: -1 }), false);
  await t('auditor cannot change a wallet', aud.doc('wallets/cli').set({ bal: 999999, op: 'adm', ref: 'x', at: 1 }), false);
  await t('finance records a cash settlement', fin.doc('cashset/c1').set({ who: 'drv', kind: 'd', amt: 12.5, exp: 12.5, ref: 'r', by: 'fin', at: 1 }), true);
  await t('cash settlements cannot be edited', fin.doc('cashset/c1').update({ amt: 1 }), false);
  await t('cash settlements cannot be deleted', fin.doc('cashset/c1').delete(), false);
  await t('driver sees his own settlements', drv.doc('cashset/c1').get(), true);
  await t('driver cannot record a settlement', drv.doc('cashset/c2').set({ who: 'drv', kind: 'd', amt: 99, by: 'drv', at: 1 }), false);
  await t('v30: finance reads but cannot change the cash limit or the cash formula', fin.doc('config/cash').set({ cashMax: 50, grpFrom: 1 }), false);
  await t('v30: the owner sets the cash limit', boss.doc('config/cash').set({ cashMax: 50 }), true);
  const CF = boss.doc('config/cash');
  await t('v30: the new cash formula cannot start in the past (old orders never recalculated)', CF.set({ grpFrom: 5 }, { merge: true }), false);
  await t('v30: no pause before it has started', CF.set({ grpSw: [Date.now()] }, { merge: true }), false);
  await t('v30: the owner starts the new cash formula, from now', CF.set({ grpFrom: Date.now() }, { merge: true }), true);
  await t('v30: finance team cannot suspend it', fin.doc('config/cash').set({ grpSw: [Date.now()] }, { merge: true }), false);
  await t('v30: a suspension cannot be dated in the past', CF.set({ grpSw: [Date.now() - 3600e3] }, { merge: true }), false);
  const SW1 = Date.now(); await t('v30: the owner suspends it for future orders', CF.set({ grpSw: [SW1] }, { merge: true }), true);
  await t('v30: a past suspension cannot be erased', CF.set({ grpSw: [] }, { merge: true }), false); await t('v30: nor moved', CF.set({ grpSw: [SW1 + 1] }, { merge: true }), false);
  await t('v30: the owner resumes it', CF.set({ grpSw: [SW1, Date.now()] }, { merge: true }), true);
  await t('v30: its start date can never move (old balances protected)', boss.doc('config/cash').set({ grpFrom: 1 }, { merge: true }), false);
  await t('v30: nor be erased', boss.doc('config/cash').set({ cashMax: 50 }), false); await t('v30: nor deleted', boss.doc('config/cash').delete(), false);
  await t('v30: the limit still changes afterwards', boss.doc('config/cash').set({ cashMax: 60 }, { merge: true }), true);
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('config/cash').set({ cashMax: 50 }); });
  await t('finance cannot change the tariffs', fin.doc('config/tarifs').set({ tb: 0.1 }, { merge: true }), false);
  await t('marketing creates a coupon', mkt.doc('coupons/MKT10').set({ on: true, pct: 10, max: 1, until: 9e12 }), true);
  await t('marketing cannot read wallets', mkt.doc('wallets/cli').get(), false);
  // remboursements, contre-écritures, soldes : seulement par des opérations prouvées
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/pw1').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' }); await f.doc('wallets/cli').set({ bal: 1000, op: 'x', ref: 'x', at: 1 }); });
  const refund = (amtc, bal) => { const b = fin.batch(); b.set(fin.doc('ledger/rf_pw1'), { kind: 'refund', oid: 'pw1', uid: 'cli', amt: amtc / 100, amtc, by: 'fin', at: 1 }); b.set(fin.doc('wallets/cli'), { bal, op: 'refund', ref: 'rf_pw1', at: 1 }); return b.commit(); };
  await t('finance cannot set a balance freely', fin.doc('wallets/cli').set({ bal: 999999, op: 'adm', ref: 'nothing', at: 1 }), false);
  await t('refund above the order price refused', refund(900, 1900), false);
  await t('refund with a wrong balance refused', refund(300, 2000), false);
  await t('finance refunds a wallet-paid order', refund(300, 1300), true);
  await t('second refund of the same order refused', refund(100, 1400), false);
  await t('ledger entry cannot be edited', fin.doc('ledger/rf_pw1').update({ amtc: 9 }), false);
  await t('ledger entry cannot be deleted', fin.doc('ledger/rf_pw1').delete(), false);
  const rev = (amtc, bal) => { const b = fin.batch(); b.set(fin.doc('ledger/rv_rf_pw1'), { kind: 'rev', orig: 'rf_pw1', uid: 'cli', amtc, amt: amtc / 100, why: 'erreur de saisie', by: 'fin', at: 2 }); b.set(fin.doc('wallets/cli'), { bal, op: 'rev', ref: 'rv_rf_pw1', at: 2 }); return b.commit(); };
  await t('reversal must be the exact opposite', rev(-100, 1200), false);
  await t('finance reverses the refund', rev(-300, 1000), true);
  await t('a reversal cannot be done twice', rev(-300, 700), false);
  await t('cash settlement reversal ok', fin.doc('cashset/rv_c1').set({ orig: 'c1', who: 'drv', kind: 'd', amt: -12.5, why: 'double saisie', by: 'fin', at: 3 }), true);
  await t('cash settlement reversal twice refused', fin.doc('cashset/rv_c1').set({ orig: 'c1', who: 'drv', kind: 'd', amt: -12.5, why: 'encore', by: 'fin', at: 4 }), false);
  await t('negative settlement without original refused', fin.doc('cashset/c9').set({ who: 'drv', kind: 'd', amt: -50, by: 'fin', at: 5 }), false);
  await t('payment trace cannot be deleted by finance', fin.doc('tx/whatever').delete(), false);
  await t('staff cannot give himself more rights', fin.doc('admins/fin').set({ role: 'owner', perms: { finance: true, orders: true } }, { merge: true }), false);
  await t('staff cannot create a new admin', fin.doc('admins/newbie').set({ role: 'owner', active: true }), false);
}

// --- opérations simultanées ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('pros/drv2').set({ name: 'D2', status: 'approved', online: true }); await f.doc('private/drv2').set({ role: 'pro', pro: { fn: 'D2' } });
    await f.doc('orders/cc1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi', disp: { pid: 'drv', until: Date.now() + 60000 } });
    await f.doc('orders/pw2').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' }); await f.doc('orders/pw3').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' });
    await f.doc('wallets/cli').set({ bal: 5000, op: 'x', ref: 'x', at: 1 }); });
  const fin = as('fin'), drv2 = as('drv2'), take = db => db.doc('orders/cc1').update({ status: 1, pid: db === drv ? 'drv' : 'drv2', pname: 'x' });
  const r = await Promise.allSettled([take(drv), take(drv2)]);
  await t('two drivers accept the same order: only the offered driver wins', Promise.resolve(r.filter(x => x.status === 'fulfilled').length === 1 && r[0].status === 'fulfilled' ? 1 : Promise.reject(new Error('both or none'))), true);
  await t('a second driver cannot take an already taken order', drv2.doc('orders/cc1').update({ status: 1, pid: 'drv2', pname: 'y' }), false);
  // deux remboursements calculés sur le même solde de départ : le second est refusé (solde périmé)
  const rf = (oid, amtc) => { const b = fin.batch(); b.set(fin.doc('ledger/rf_' + oid), { kind: 'refund', oid, uid: 'cli', amt: amtc / 100, amtc, by: 'fin', at: 1 }); b.set(fin.doc('wallets/cli'), { bal: 5000 + amtc, op: 'refund', ref: 'rf_' + oid, at: 1 }); return b.commit(); };
  const rr = await Promise.allSettled([rf('pw2', 100), rf('pw3', 200)]);
  await t('simultaneous balance changes: only one is applied', Promise.resolve(rr.filter(x => x.status === 'fulfilled').length === 1 ? 1 : Promise.reject(new Error(rr.map(x => x.status).join(',')))), true);
  // double saisie d'un versement : même identifiant séquentiel → refusée
  await t('cash settlement recorded once', fin.doc('cashset/cs_drv_7').set({ who: 'drv', kind: 'd', amt: 10, by: 'fin', at: 1 }), true);
  await t('double entry of the same settlement refused', fin.doc('cashset/cs_drv_7').set({ who: 'drv', kind: 'd', amt: 10, by: 'fin', at: 2 }), false);
}

// --- employés de flotte ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('fleets/fo').set({ name: 'F', status: 'approved', vehicles: [] }); await f.doc('private/fo').set({ role: 'fleet', fleet: { co: 'F' } });
    await f.doc('pros/fd').set({ name: 'FD', status: 'approved', fleet: 'fo' }); await f.doc('pos/fd').set({ lat: 1, lon: 1, at: 1, on: true, fleet: 'fo' }); await f.doc('private/fs').set({ role: 'fleet' }); });
  const fo = as('fo'), fs = as('fs'), fx = as('fx');
  await t('fleet owner creates an employee invitation', fo.doc('fsinv/FLT12345').set({ fleet: 'fo', name: 'Sami', perms: ['drivers'], used: false, at: 1, until: Date.now() + 86400000 }), true);
  await t('another account cannot invite for the fleet', fx.doc('fsinv/FLT99999').set({ fleet: 'fo', name: 'X', perms: ['accounts'], used: false, at: 1, until: Date.now() + 86400000 }), false);
  const join = (db, u, perms) => { const b = db.batch(); b.set(db.doc('private/' + u), { role: 'fstaff', fstaff: { fleet: 'fo' } }, { merge: true }); b.set(db.doc('fstaff/' + u), { fleet: 'fo', perms, name: 'Sami', code: 'FLT12345', at: 1 }); b.set(db.doc('fsinv/FLT12345'), { used: true, usedBy: u, usedAt: 1 }, { merge: true }); return b.commit(); };
  await t('fleet employee cannot join with more rights than invited', join(fs, 'fs', ['drivers', 'accounts']), false);
  await t('fleet employee joins with the code', join(fs, 'fs', ['drivers']), true);
  await t('a used fleet code cannot be reused', join(fx, 'fx', ['drivers']), false);
  await t('fleet employee cannot raise his own rights', fs.doc('fstaff/fs').update({ perms: ['drivers', 'accounts', 'map'] }), false);
  await t('v30: fleet employee without « accounts » cannot read the fleet finances (server view only)', fs.doc('fleets/fo').get(), false);
  await t('fleet employee (drivers) assigns a vehicle', fs.doc('pros/fd').update({ fleetVeh: 'v1' }), true);
  await t('fleet employee cannot remove a driver from the fleet', fs.doc('pros/fd').update({ fleet: '' }), false);
  await t('fleet employee without « map » cannot read positions', fs.doc('pos/fd').get(), false);
  await t('fleet employee without « accounts » cannot change shares', fs.doc('fleets/fo').update({ share: 50 }), false);
  await t('fleet employee cannot rename or approve the fleet', fs.doc('fleets/fo').update({ status: 'approved', name: 'Y' }), false);
  await t('owner gives the « map » right', fo.doc('fstaff/fs').update({ perms: ['drivers', 'map'] }), true);
  await t('fleet employee with « map » reads positions', fs.doc('pos/fd').get(), true);
  await t('activity log entry by the employee', fs.doc('fleetlog/000000000000001_abcd').set({ fleet: 'fo', by: 'fs', bn: 'Sami', a: 'veh-set', d: 'FD → v1', at: Date.now() }), true);
  await t('activity log cannot be forged for another person', fs.doc('fleetlog/000000000000002_abcd').set({ fleet: 'fo', by: 'fo', a: 'x', d: '', at: Date.now() }), false);
  await t('activity log cannot be changed', fo.doc('fleetlog/000000000000001_abcd').update({ d: 'rien' }), false);
  await t('activity log cannot be deleted', fo.doc('fleetlog/000000000000001_abcd').delete(), false);
  await t('owner reads the activity log', fo.collection('fleetlog').where('fleet', '==', 'fo').get(), true);
  await t('employee cannot read the activity log', fs.collection('fleetlog').where('fleet', '==', 'fo').get(), false);
  // --- confidentialité Speed Fleet (v30) : propriétaire, employé de travail, employé « Comptes », autre flotte, équipe Speed ---
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('fleets/fo').set({ name: 'F', status: 'approved', vehicles: [], share: 30, exp: [{ amt: 5 }], contracts: { fd: { t: 'rent', v: 100 } } });
    await f.doc('fleets/f2').set({ name: 'G', status: 'approved', vehicles: [], share: 10 }); await f.doc('fstaff/fc').set({ fleet: 'fo', perms: ['accounts'] }); await f.doc('fstaff/g2').set({ fleet: 'f2', perms: ['drivers', 'map', 'vehicles', 'accounts'] }); await f.doc('fstaff/fm').set({ fleet: 'fo', perms: ['map'] }); await f.doc('fstaff/fv').set({ fleet: 'fo', perms: ['vehicles'] });
    for (const [i, st] of [['fz1', 1], ['fz3', 3]]) await f.doc('orders/' + i).set({ cid: 'cli', pid: 'fd', status: st, total: 9, fee: 2, service: 'food', fleet: 'fo', createdAt: 1 }); await f.doc('reviews/fz3').set({ cid: 'cli', pid: 'fd', fleet: 'fo', stars: 5, txt: 'x' }); });
  const fc = as('fc'), g2 = as('g2'), fm = as('fm'), fv = as('fv'), lst = (d, f) => d.collection('orders').where('fleet', '==', f).get(), J = (d, a) => d.doc('fleetlog/' + Math.random().toString(36).slice(2)).set({ fleet: 'fo', by: d === fv ? 'fv' : d === fc ? 'fc' : 'fs', a, d: '', at: Date.now() });
  for (const [n, d, ok] of [['owner', fo, true], ['« accounts » employee', fc, true], ['« drivers » employee', fs, false], ['« map » employee', fm, false], ['« vehicles » employee', fv, false], ['another fleet with every right', g2, false], ['another fleet owner', as('f2'), false], ['outsider', fx, false]]) {
    await t('v30 fleet finances · ' + n, d.doc('fleets/fo').get(), ok); await t('v30 fleet current order · ' + n, d.doc('orders/fz1').get(), ok); await t('v30 fleet finished order · ' + n, d.doc('orders/fz3').get(), ok); await t('v30 fleet order list · ' + n, lst(d, 'fo'), ok); }
  await t('v30: nobody lists all fleets from Speed Fleet', fc.collection('fleets').get(), false);
  await t('v30: nobody rewrites the whole vehicle list from an app (server, one by one) · employee', fv.doc('fleets/fo').update({ vehicles: [{ id: 'v1', plate: 'A' }] }), false); await t('v30: … fleet owner', fo.doc('fleets/fo').update({ vehicles: [{ id: 'v2' }] }), false); await t('v30: the owner still edits the rest of his record', fo.doc('fleets/fo').update({ nv: 4 }), true); await t('v30: old finances cannot be removed from an app', fo.doc('fleets/fo').update({ share: firebase.firestore.FieldValue.delete() }), false); await t('v30: but not finances', fv.doc('fleets/fo').update({ share: 1 }), false);
  await t('v30: « accounts » employee still saves expenses', fc.doc('fleetx/fo').set({ exp: [] }), true); await t('v30: but not vehicles', fc.doc('fleets/fo').update({ vehicles: [] }), false);
  await t('v30: reviews for « drivers »', fs.doc('reviews/fz3').get(), true); await t('v30: no reviews for « map » only', fm.doc('reviews/fz3').get(), false);
  await t('v30: log limited to one’s own rights', J(fv, 'veh-add'), true); await t('v30: a vehicle employee cannot log an expense', J(fv, 'exp-add'), false); await t('v30: « accounts » logs an expense', J(fc, 'exp-add'), true); await t('v30: an employee cannot log an owner action', J(fc, 'staff-perm'), false);
  // repris de #41 : journal financier fermé à l'équipe « Chauffeurs », flotte supprimée, invitation normale toujours valable
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/eqd').set({ role: 'staff', active: true, perms: { drivers: true } }); await f.doc('fleetlog/lz').set({ fleet: 'fo', by: 'fo', a: 'share', d: '30', at: 1 });
    for (const [i, fl] of [['INVZ0001', 'fo'], ['INVZ0002', 'perdue']]) await f.doc('fsinv/' + i).set({ fleet: fl, name: 'N', perms: ['map'], used: false, until: Date.now() + 86400000 }); });
  await t('v30: fleet log (amounts in free text) closed to Speed staff without finance', as('eqd').doc('fleetlog/lz').get(), false); await t('v30: the fleet owner reads it', fo.doc('fleetlog/lz').get(), true); await t('v30: an employee never reads it', fs.doc('fleetlog/lz').get(), false);
  const jn = (u, code, fleet) => { const d = as(u), b = d.batch(); b.set(d.doc('fstaff/' + u), { fleet, name: 'N', perms: ['map'], code, at: Date.now() }); b.set(d.doc('fsinv/' + code), { used: true, usedBy: u, usedAt: Date.now() }, { merge: true }); return b.commit(); };
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleetx/fo').set({ share: 30 })); await t('v30: Speed staff cannot erase the accounts of a fleet', as('eqd').doc('fleetx/fo').delete(), false);
  await t('v30: no joining a fleet that no longer exists', jn('inv2', 'INVZ0002', 'perdue'), false); await t('v30: normal invitation still works', jn('inv1', 'INVZ0001', 'fo'), true);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('deleted/fo').set({ at: 1 })); await t('v30: fleet deleted by Speed: employees lose access', fc.doc('orders/fz3').get(), false); await t('v30: … to positions too', fm.doc('pos/fd').get(), false); await env.withSecurityRulesDisabled(c => c.firestore().doc('deleted/fo').delete());
  // flotte suspendue : employés sans aucun accès, carte fermée, le propriétaire garde ses commandes et ses comptes
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleets/fo').update({ status: 'suspended' }));
  for (const [n, p] of [['order', () => fc.doc('orders/fz3').get()], ['finances', () => fc.doc('fleetx/fo').get()], ['positions', () => fm.doc('pos/fd').get()], ['position list', () => fm.collection('pos').where('fleet', '==', 'fo').get()], ['hours', () => fs.doc('proswk/fd').get()], ['vehicle assignment', () => fs.doc('pros/fd').update({ fleetVeh: 'v9' })]]) await t('v30: suspended fleet, employee · ' + n, p(), false);
  await t('v30: suspended fleet, owner · no more tracking', fo.doc('pos/fd').get(), false); await t('v30: suspended fleet, owner · keeps his orders', fo.doc('orders/fz3').get(), true); await t('v30: suspended fleet, owner · keeps his accounts', fo.doc('fleetx/fo').get(), true);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleets/fo').update({ status: 'approved' })); await t('v30: fleet approved again: access is back', fm.doc('pos/fd').get(), true);
  // chauffeur parti : son ancienne flotte ne le suit plus, même avec une ancienne session
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('pros/px').set({ name: 'PX', status: 'approved', fleet: 'fo', skills: ['taxi'] }); await f.doc('pos/px').set({ lat: 1, lon: 1, at: 1, on: true, fleet: 'fo', vis: [] }); await f.doc('proswk/px').set({ fleet: 'fo', wk: { a: 1 } }); });
  const pxd = as('px'), gp = f => pxd.doc('pos/px').set({ lat: 2, lon: 2, at: 2, on: true, fleet: f, vis: [] }, { merge: true });
  await t('v30: ordinary position', gp('fo'), true); await t('v30: leaving without releasing position and hours refused', pxd.doc('pros/px').update({ fleet: '' }), false); await t('v30: the fleet removing him that way: refused too', fo.doc('pros/px').update({ fleet: '' }), false);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const p of ['pros/px', 'pos/px', 'proswk/px']) await f.doc(p).update({ fleet: '' }); });
  await t('v30: departed driver: old fleet no longer reads his position', fo.doc('pos/px').get(), false); await t('v30: … nor its « map » employee', fm.doc('pos/px').get(), false); await t('v30: … nor his hours', fo.doc('proswk/px').get(), false); await t('v30: an old session cannot give the position back to the old fleet', gp('fo'), false); await t('v30: he keeps sending his position', gp(''), true);
  // archives
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('fleetarch/z').set({ at: 1 }); await f.doc('privarch/z').set({ at: 1 }); });
  for (const p of ['fleetarch/z', 'privarch/z']) { await t('v30: archive ' + p + ' readable by the owner', boss.doc(p).get(), true); await t('v30: archive ' + p + ' never erased, even by the owner', boss.doc(p).delete(), false); await t('v30: archive ' + p + ' never changed', boss.doc(p).update({ at: 2 }), false); await t('v30: archive ' + p + ' closed to fleets', fo.doc(p).get(), false); }
  await t('v30: accounts of a fleet never erased, even by the owner', boss.doc('fleetx/fo').delete(), false); await t('v30: a fleet is removed by the server only', boss.doc('fleets/f2').delete(), false);
  // versement hebdomadaire d'un chauffeur : une seule fois par semaine, montant exact, jamais deux
  { await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('private/pvd').set({ role: 'pro' }); await f.doc('wallets/pvd').set({ bal: 4200, op: 'claim', ref: 'x', at: 1 }); await f.doc('admins/pfin').set({ role: 'staff', active: true, perms: { finance: true } }); await f.doc('private/pvr').set({ role: 'resto' }); await f.doc('restos/pvr').set({ name: 'R' }); await f.doc('wallets/pvr').set({ bal: 900, op: 'claim', ref: 'x', at: 1 }); });
    const W = Math.floor((Date.now() + 3 * 36e5 - 4 * 864e5) / (7 * 864e5)), pf = as('pfin'), pay = (d, by, u, amt, bal, w = W, id) => { const b = d.batch(), k = id || 'pv_' + u + '_' + w; b.set(d.doc('wd/' + k), { uid: u, amt, to: '', name: 'N', role: 'pro', status: 'done', at: 1, doneAt: 1, wk: w, by }); b.set(d.doc('wallets/' + u), { bal, op: 'pv', ref: k, at: 1 }, { merge: true }); return b.commit(); };
    await t('v30 payout: more or less than what leaves the balance refused', pay(pf, 'pfin', 'pvd', 4200, 100), false); await t('v30 payout: another week refused', pay(pf, 'pfin', 'pvd', 4200, 0, W - 1), false); await t('v30 payout: free identifier refused', pay(pf, 'pfin', 'pvd', 4200, 0, W, 'pv_autre'), false); await t('v30 payout: the driver himself refused', pay(as('pvd'), 'pvd', 'pvd', 4200, 0), false); await t('v30 payout: drivers team without finance refused', pay(as('sdrv'), 'sdrv', 'pvd', 4200, 0), false); await t('v30 payout: restaurant refused (weekly invoice)', pay(pf, 'pfin', 'pvr', 900, 0), false);
    await t('v30 payout: recorded once', pay(pf, 'pfin', 'pvd', 4200, 0), true); await env.withSecurityRulesDisabled(c => c.firestore().doc('wallets/pvd').set({ bal: 500, op: 'claim', ref: 'y', at: 2 })); await t('v30 payout: second one in the same week refused', pay(pf, 'pfin', 'pvd', 500, 0), false); await t('v30 payout: the driver sees it', as('pvd').doc('wd/pv_pvd_' + W).get(), true); await t('v30 payout: cannot be erased', boss.doc('wd/pv_pvd_' + W).delete(), false);
    const undo = (d, by, bal) => { const b = d.batch(), k = 'pv_pvd_' + W; b.set(d.doc('wd/' + k), { status: 'rejected', doneAt: 2, why: 'erreur', by }, { merge: true }); b.set(d.doc('wallets/pvd'), { bal, op: 'adm', ref: k, at: 2 }, { merge: true }); return b.commit(); };
    await t('v30 payout: cancelled by the finance team refused', undo(pf, 'pfin', 4700), false); await t('v30 payout: cancelled with a wrong amount refused', undo(boss, 'boss', 9999), false); await t('v30 payout: the owner cancels a mistake, exact amount back', undo(boss, 'boss', 4700), true); await t('v30 payout: … only once', undo(boss, 'boss', 8900), false); }
  // --- données privées des chauffeurs (v30) : fiche publique sans données privées ---
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('pros/pv').set({ name: 'PV', status: 'approved', fleet: 'fo', skills: ['taxi'], exp: { lic: '2027-01-01' }, cashMax: 30, wk: { a: 1 }, home: 'shahba', fleetCode: 'X' }); await f.doc('prosx/pw').set({ exp: { lic: '2027-01-01' }, cashMax: 30, home: 'shahba', chkAt: 5 }); await f.doc('pros/pw').set({ name: 'PW', status: 'approved', fleet: 'fo', skills: ['taxi'] }); await f.doc('proswk/pw').set({ fleet: 'fo', wk: { a: 60 } }); await f.doc('fleetx/fo').set({ share: 30, shares: { fd: 20 } });
    await f.doc('admins/sdrv').set({ role: 'staff', active: true, perms: { drivers: true } }); await f.doc('admins/sfin').set({ role: 'staff', active: true, perms: { finance: true } }); await f.doc('admins/smkt').set({ role: 'staff', active: true, perms: { marketing: true } }); await f.doc('admins/soff').set({ role: 'staff', active: false, perms: { drivers: true, finance: true } }); });
  const pw = as('pw'), pv = as('pv'), sd = as('sdrv'), sf = as('sfin'), sm = as('smkt'), so = as('soff');
  for (const [n, d, x, h, fx2] of [['driver himself', pw, true, true, false], ['client', cli, false, false, false], ['restaurant', res, false, false, false], ['another driver', pv, false, false, false], ['fleet owner', fo, false, true, true], ['« accounts » employee', fc, false, true, true], ['« drivers » employee', fs, false, true, false], ['« map » employee', fm, false, false, false], ['« vehicles » employee', fv, false, false, false], ['another fleet', g2, false, false, false], ['Speed owner', boss, true, true, true], ['Speed « drivers »', sd, true, true, false], ['Speed « finance »', sf, true, false, true], ['Speed « marketing »', sm, false, false, false], ['Speed employee disabled', so, false, false, false]]) {
    await t('v30 driver private record · ' + n, d.doc('prosx/pw').get(), x); await t('v30 driver hours · ' + n, d.doc('proswk/pw').get(), h); await t('v30 fleet finance record · ' + n, d.doc('fleetx/fo').get(), fx2); }
  await t('v30: nobody lists private records', cli.collection('prosx').get(), false); await t('v30: a fleet lists its own hours only', fo.collection('proswk').where('fleet', '==', 'fo').get(), true); await t('v30: … not another fleet’s', as('f2').collection('proswk').where('fleet', '==', 'fo').get(), false);
  for (const [k, v] of [['exp', { lic: 'x' }], ['home', 'a'], ['wk', { a: 1 }], ['lat', 32.7], ['chkAt', 1]]) await t('v30: « ' + k + ' » refused in the public record', pw.doc('pros/pw').update({ [k]: v }), false);
  await t('v30: driver still goes online with old fields present', pv.doc('pros/pv').update({ online: true, seen: 1 }), true); await t('v30: driver saves his document dates privately', pw.doc('prosx/pw').set({ exp: { lic: '2028-01-01' } }, { merge: true }), true); await t('v30: driver cannot raise his own limit', pw.doc('prosx/pw').set({ cashMax: 999 }, { merge: true }), false); await t('v30: first private record cannot contain a limit', pv.doc('prosx/pv').set({ cashMax: 999 }), false);
  await t('v30: driver saves his hours', pw.doc('proswk/pw').set({ fleet: 'fo', wk: { a: 90 } }), true); await t('v30: hours cannot be sent to a fleet he is not in', pw.doc('proswk/pw').set({ fleet: 'f2', wk: {} }), false); await t('v30: another driver cannot write them', pv.doc('proswk/pw').set({ fleet: 'fo', wk: {} }), false);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(), D = firebase.firestore.FieldValue.delete(); await f.doc('fleetx/fo').set({ exp: [{ amt: 5 }], contracts: {} }, { merge: true }); await f.doc('fleets/fo').update({ share: D, exp: D, contracts: D, px: true }); }); // rangement : par le serveur (tests/fleet_manage.test.mjs)
  await t('v30: fleet owner writes finances in the private record', fo.doc('fleetx/fo').update({ share: 25 }), true); await t('v30: … not in the shared one', fo.doc('fleets/fo').update({ share: 25 }), false); await t('v30: « drivers » employee cannot write finances', fs.doc('fleetx/fo').update({ share: 1 }), false);
  await t('v30: a removed driver: the fleet gives up his hours', fo.doc('proswk/pw').update({ fleet: '' }), true); await t('v30: … and no longer reads them', fo.doc('proswk/pw').get(), false);
  await t('outsider cannot write in the fleet log', fx.doc('fleetlog/000000000000003_abcd').set({ fleet: 'fo', by: 'fx', a: 'x', d: '', at: Date.now() }), false);
}

// --- villes, tarifs par ville, maintenance ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/setx').set({ role: 'staff', active: true, perms: { settings: true } }); });
  const setx = as('setx');
  await t('v30: settings team cannot change city prices', setx.doc('config/cities').set({ shahba: { tb: 3, tk: 1 }, qanawat: { on: false } }), false);
  await t('v30: the owner configures cities', boss.doc('config/cities').set({ shahba: { tb: 3, tk: 1 }, qanawat: { on: false } }), true);
  await t('v30: settings team cannot change the payment account', setx.doc('config/support').set({ sc: '0999' }), false);
  await t('v30: the owner changes the payment account', boss.doc('config/support').set({ sc: '0999' }), true);
  await t('v30: settings team still edits the other settings', setx.doc('config/connect').set({ max: 100 }), true);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('config/support').delete(); await f.doc('config/connect').delete(); await f.doc('admins/opsx').set({ role: 'staff', active: true, perms: { drivers: true, restos: true, settings: true } }); });
  await t('v30: driver team cannot change a driver cash limit', as('opsx').doc('pros/drv').update({ cashMax: 900 }), false);
  await t('v30: driver team still edits a driver', as('opsx').doc('pros/drv').update({ note: 'x' }), true);
  await t('v30: the owner changes a driver cash limit', boss.doc('prosx/drv').set({ cashMax: 40 }, { merge: true }), true); await t('v30: … never in the public record', boss.doc('pros/drv').update({ cashMax: 40 }), false); await t('v30: driver team cannot change it in the private record', as('opsx').doc('prosx/drv').set({ cashMax: 900 }, { merge: true }), false); await boss.doc('prosx/drv').set({ cashMax: null }, { merge: true });
  // les écoutes de commandes des sept applis (Go, Driver, Store, Fleet, Pro, Admin, Support) sont acceptées par les règles v30, et seulement pour leur propriétaire
  const q = (who, ...W) => W.reduce((a, [k, op, v]) => a.where(k, op, v), as(who).collection('orders')).get();
  await t('v30 Speed Go: own orders', q('cli', ['cid', '==', 'cli']), true);
  await t('v30 Speed Driver / Pro: own jobs', q('drv', ['pid', '==', 'drv']), true);
  await t('v30 Speed Driver: current job', q('drv', ['pid', '==', 'drv'], ['status', 'in', [1, 2]]), true);
  await t('v30 Speed Driver: offers sent to me', q('drv', ['disp.pid', '==', 'drv'], ['status', '==', 0]), true);
  await t('v30 Speed Store: restaurant orders', q('res', ['rid', '==', 'res']), true);
  await t('v30 Speed Store: current orders', q('res', ['rid', '==', 'res'], ['status', 'in', [0, 1, 2]]), true);
  await t('v30 Speed Fleet: fleet orders', q('fl1', ['fleet', '==', 'fl1']), true);
  await t('v30 Speed Admin: recent orders', q('boss', ['createdAt', '>=', 1]), true); await t('v30 Speed Admin: open orders', q('boss', ['status', '>=', 0], ['status', '<', 3]), true);
  await t('v30: nobody lists someone else’s orders', q('cli', ['cid', '==', 'drv']), false); await t('v30: a driver cannot list another driver’s jobs', q('drv', ['pid', '==', 'zz9']), false);
  await t('v30: settings team still reads prices', setx.doc('config/tarifs').get(), true);
  await t('v30: settings team cannot change prices or commissions', setx.doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  await t('v30: settings team cannot log a commission change', setx.doc('commlog/cz').set({ k: 'comm', from: 10, v: 1, at: 5, by: 'setx' }), false);
  await t('v30: settings team cannot touch Smart Dispatch', setx.doc('config/dispatch').set({ mode: 'sim' }), false);
  await t('v30: a driver cannot touch Smart Dispatch', drv.doc('config/dispatch').set({ auto: true }), false);
  await t('v30: the owner saves simulation settings', boss.doc('config/dispatch').set({ mode: 'sim', auto: false, liveOn: false }), true);
  await t('v30: the owner keeps automatic assignment on', boss.doc('config/dispatch').set({ mode: 'off', auto: true }), true);
  await t('v30: V2 real mode cannot be switched on from an app', boss.doc('config/dispatch').set({ mode: 'live', liveOn: true }), false);
  await t('v30: the owner can always switch off', boss.doc('config/dispatch').set({ mode: 'off', auto: false }), true);
  await t('v30: dispatch queue and driver locks are invisible to apps', cli.doc('dq/o1').get(), false); await t('v30: driver locks cannot be written', drv.doc('dlock/drv').set({ until: 1 }), false);
  await t('settings team cannot set maintenance (owner only)', setx.doc('config/maint').set({ all: true }), false);
  await t('owner sets maintenance', boss.doc('config/maint').set({ all: false, go: false, msg: 'x' }), true);
  await t('city tariff is enforced on new orders (too cheap refused)', mko(cli, 'cli', 'ct1', { cid: 'cli', status: 0, service: 'taxi', total: 3, km: 2, from: 'shahba', to: 'x' }), false);
  await t('order at the city tariff accepted', mko(cli, 'cli', 'ct2', { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 2, from: 'shahba', to: 'x' }), true);
  await t('no new order from a disabled city', mko(cli, 'cli', 'ct3', { cid: 'cli', status: 0, service: 'taxi', total: 9, km: 2, from: 'qanawat', to: 'x' }), false);
  await t('other cities keep the general tariff', mko(cli, 'cli', 'ct4', { cid: 'cli', status: 0, service: 'taxi', total: 2, km: 2, from: 'soueida-centre', to: 'x' }), true);
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('config/cities').delete(); });
}

// --- Speed Pro : devis avec date de rendez-vous ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/sp1').set({ cid: 'cli', status: 0, service: 'plumb', total: 10, from: 'shahba', to: 'shahba' });
    await f.doc('offers/qf1').set({ oid: 'sp1', cid: 'cli', pid: 'drv', pname: 'P', price: 12, when: 1900000000000, pro: true }); });
  await t('client cannot invent another appointment date', cli.doc('orders/sp1').update({ status: 1, pid: 'drv', pname: 'P', total: 12, offer: 'qf1', appt: 1900000009999 }), false);
  await t('client accepts the quote with its date', cli.doc('orders/sp1').update({ status: 1, pid: 'drv', pname: 'P', total: 12, offer: 'qf1', appt: 1900000000000 }), true);
  await t('chosen professional moves the appointment', drv.doc('orders/sp1').update({ appt: 1900000500000, apptBy: 'p' }), true);
  await t('professional cannot change the price with the date', drv.doc('orders/sp1').update({ appt: 1900000600000, apptBy: 'p', total: 99 }), false);
  await t('another account cannot move the appointment', thief.doc('orders/sp1').update({ appt: 1900000700000, apptBy: 'p' }), false);
  await t('professional documents stay private', thief.doc('ids/drv/photos/cert').get(), false);
}

// --- bannières marketing ---
{ await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('admins/mk2').set({ role: 'staff', active: true, perms: { marketing: true } }); });
  const mk2 = as('mk2');
  await t('marketing publishes a Speed Go banner', mk2.doc('banners/b1').set({ title: 'Promo', txt: 'x', on: true, at: 1 }), true);
  await t('anyone reads banners', env.unauthenticatedContext().firestore().doc('banners/b1').get(), true);
  await t('a client cannot publish a banner', cli.doc('banners/b2').set({ title: 'Pub', on: true }), false);
  await t('banner title length is limited', mk2.doc('banners/b3').set({ title: 'x'.repeat(80), on: true }), false);
}

// --- le restaurant envoie sa commande au livreur ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/rd1').set({ cid: 'cli', rid: 'res', status: 0, service: 'food', rstatus: 'ready', total: 5, tried: [] });
    await f.doc('orders/rd2').set({ cid: 'cli', rid: 'res', status: 0, service: 'food', rstatus: 'new', total: 5, tried: [] }); });
  await t('restaurant offers its ready order to the nearest driver', res.doc('orders/rd1').update({ disp: { pid: 'drv', until: Date.now() + 60000 }, tried: [] }), true);
  await t('restaurant cannot re-offer while the offer is still running', res.doc('orders/rd1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 }, tried: ['drv'] }), false);
  await t('restaurant cannot dispatch an order it has not accepted', res.doc('orders/rd2').update({ disp: { pid: 'drv', until: Date.now() + 60000 }, tried: [] }), false);
  await t('restaurant cannot assign the driver itself', res.doc('orders/rd1').update({ status: 1, pid: 'drv' }), false);
  await t('another restaurant cannot dispatch the order', thief.doc('orders/rd1').update({ disp: null, tried: [] }), false);
  await t('rules version marker readable', cli.doc('rulesv/v27-2026-12-14').get(), true);
  await t('old rules version marker refused', cli.doc('rulesv/2026-12-13').get(), false);
}

// --- erreurs réelles des téléphones → Centre technique ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/bot').set({ role: 'staff', active: true, perms: { tech: true, audit: true } });
    await f.doc('admins/aud').set({ role: 'staff', active: true, perms: { audit: true } }); });
  const bot = as('bot'), aud = as('aud'), now = Date.now();
  const e = { app: 'driver', v: 'abc12345', m: 'TypeError: x is null', src: 'app.js:10', dev: 'Android 12 Huawei', os: 'android', role: 'pro', sig: 'a1b2c3', at: now };
  await t('a phone reports an error', drv.doc('errlog/e1').set(e), true);
  await t('error reports cannot carry extra personal fields', drv.doc('errlog/e2').set({ ...e, phone: '0999' }), false);
  await t('error message length is limited', drv.doc('errlog/e3').set({ ...e, m: 'x'.repeat(400) }), false);
  await t('error time must be now', drv.doc('errlog/e4').set({ ...e, at: now - 3600000 }), false);
  await t('signed-out visitors cannot report', env.unauthenticatedContext().firestore().doc('errlog/e5').set(e), false);
  await t('a user cannot read error reports', drv.doc('errlog/e1').get(), false);
  await t('a user cannot change an error report', drv.doc('errlog/e1').update({ m: 'y' }), false);
  await t('the robot (tech) reads error reports', bot.doc('errlog/e1').get(), true);
  await t('the robot writes the analysed bug', bot.doc('bugs/a1b2c3').set({ m: 'TypeError', n: 3, sev: 'high', st: 'open' }), true);
  await t('audit reads bugs', aud.doc('bugs/a1b2c3').get(), true);
  await t('audit cannot approve a fix', aud.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('a client cannot read or approve bugs', cli.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('the robot cannot approve a fix itself', bot.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('the robot cannot create an approved bug', bot.doc('bugs/z9').set({ m: 'x', approve: true }), false);
  await t('the owner approves a sensitive fix', boss.doc('bugs/a1b2c3').update({ approve: true }), true);
  await t('the robot updates status but keeps the approval', bot.doc('bugs/a1b2c3').update({ st: 'fixed', approve: true }), true);
  // ce que vise l'autorisation (pull request, commit) : le propriétaire seul — sinon le robot pourrait « déplacer » une ancienne autorisation
  await t('the owner binds the approval to a PR and a commit', boss.doc('bugs/a1b2c3').update({ appPr: 41, appSha: 'abc', appAt: now, appBy: 'boss' }), true);
  await t('the robot cannot retarget the approval to another PR', bot.doc('bugs/a1b2c3').update({ appPr: 42 }), false);
  await t('the robot cannot retarget the approval to another commit', bot.doc('bugs/a1b2c3').update({ appSha: 'def' }), false);
  await t('the robot cannot refresh the approval date', bot.doc('bugs/a1b2c3').update({ appAt: now + 1 }), false);
  await t('the robot cannot remove the approval target', bot.doc('bugs/a1b2c3').update({ appSha: null }), false);
  await t('the robot still writes its own fields (pull request, commit to approve)', bot.doc('bugs/a1b2c3').update({ prn: 42, prsha: 'def', reapprove: true }), true);
  await t('the robot cannot create a bug with an approval target', bot.doc('bugs/z8').set({ m: 'x', appPr: 1, appSha: 'abc' }), false);
  // interdiction de modifier automatiquement les données financières : le robot (surveillance, sauvegarde) lit mais n'écrit jamais l'argent
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('wallets/cli').set({ bal: 10 }); await f.doc('orders/fin1').set({ cid: 'cli', status: 3, total: 9, service: 'taxi' }); });
  await t('the robot writes the monitoring status', bot.doc('bugs/_monitor').set({ at: now, ok: true, msg: 'ok' }), true);
  await t('the robot reads balances for the backup', bot.doc('wallets/cli').get(), true);
  await t('the robot cannot change a balance', bot.doc('wallets/cli').set({ bal: 999 }), false);
  await t('the robot cannot write the ledger', bot.doc('ledger/x1').set({ kind: 'refund', uid: 'cli', amt: 5, at: now }), false);
  await t('the robot cannot record cash', bot.doc('cashset/x1').set({ by: 'bot', who: 'drv', kind: 'd', amt: 5 }), false);
  await t('the robot cannot validate a withdrawal', bot.doc('wd/w2').update({ status: 'done' }), false);
  await t('the robot cannot change an order price', bot.doc('orders/fin1').update({ total: 1 }), false);
  await t('the robot cannot create vouchers', bot.doc('vouchers/v9').set({ amt: 50, used: false }), false);
}

// --- Trésorerie et dépenses (apports du propriétaire, dépenses, remboursements) ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/trfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('admins/traud').set({ role: 'staff', active: true, perms: { audit: true } });
    await f.doc('admins/trbot').set({ role: 'staff', active: true, perms: { tech: true, audit: true } });
    await f.doc('admins/trbot2').set({ role: 'staff', active: true, perms: { tech: true, finance: true } });
    await f.doc('wallets/drv').set({ bal: 1234 }); });
  const fin2 = as('trfin'), aud2 = as('traud'), bot2 = as('trbot'), botF = as('trbot2'), n = Date.now();
  const op = (by, x) => ({ kind: 'exp', date: '2026-12-09', amt: 100, cur: 'EUR', rate: 1.1, usd: 110, cat: 'mkt', desc: 'Affiches', pay: 'cash', proof: false, by, byName: 'X', at: n, ...x });
  await t('owner records a capital contribution', boss.doc('treso/c1').set(op('boss', { kind: 'cap', cat: 'capital', amt: 1000, usd: 1100 })), true);
  await t('owner records a repayable advance', boss.doc('treso/a1').set(op('boss', { kind: 'adv', cat: 'advance', amt: 500, cur: 'USD', rate: 1, usd: 500 })), true);
  await t('owner records an advance repayment', boss.doc('treso/r1').set(op('boss', { kind: 'rep', cat: 'repay', amt: 200, cur: 'USD', rate: 1, usd: 200 })), true);
  await t('owner records an expense', boss.doc('treso/e1').set(op('boss')), true);
  await t('finance staff records an expense', fin2.doc('treso/e2').set(op('trfin', { cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), true);
  await t('finance staff cannot record a contribution', fin2.doc('treso/c2').set(op('trfin', { kind: 'cap', cat: 'capital' })), false);
  await t('finance staff cannot record a repayment', fin2.doc('treso/r2').set(op('trfin', { kind: 'rep', cat: 'repay' })), false);
  await t('an operation cannot be signed by someone else', fin2.doc('treso/e3').set(op('boss')), false);
  await t('unknown currency refused', boss.doc('treso/e4').set(op('boss', { cur: 'GBP' })), false);
  await t('negative or zero amount refused', boss.doc('treso/e5').set(op('boss', { amt: 0 })), false);
  await t('backdated entry time refused', boss.doc('treso/e6').set(op('boss', { at: n - 3600000 })), false);
  await t('unknown type refused (no revenue entry)', boss.doc('treso/e7').set(op('boss', { kind: 'rev' })), false);
  await t('extra field refused', boss.doc('treso/e8').set(op('boss', { wallet: 'drv' })), false);
  await t('nobody can modify an operation', boss.doc('treso/e1').update({ amt: 1 }), false);
  await t('nobody can delete an operation', boss.doc('treso/e1').delete(), false);
  await t('an operation cannot be overwritten', boss.doc('treso/e1').set(op('boss', { amt: 5 })), false);
  await t('finance staff reverses an expense with a reason', fin2.doc('treso/void_e2').set(op('trfin', { kind: 'void', ref: 'e2', why: 'Doublon', cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), true);
  await t('a reversal happens only once', fin2.doc('treso/void_e2').set(op('trfin', { kind: 'void', ref: 'e2', why: 'Encore', cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), false);
  await t('a reversal needs a reason', boss.doc('treso/void_e1').set(op('boss', { kind: 'void', ref: 'e1', why: '' })), false);
  await t('a reversal must copy the amounts', boss.doc('treso/void_e1').set(op('boss', { kind: 'void', ref: 'e1', why: 'Erreur', amt: 50, usd: 55 })), false);
  await t('finance staff cannot reverse a contribution', fin2.doc('treso/void_c1').set(op('trfin', { kind: 'void', ref: 'c1', why: 'Erreur', amt: 1000, usd: 1100 })), false);
  await t('owner reverses a contribution', boss.doc('treso/void_c1').set(op('boss', { kind: 'void', ref: 'c1', why: 'Erreur de saisie', amt: 1000, usd: 1100 })), true);
  await t('a reversal cannot target a reversal', boss.doc('treso/void_void_c1').set(op('boss', { kind: 'void', ref: 'void_c1', why: 'Erreur', amt: 1000, usd: 1100 })), false);
  await t('audit reads the treasury', aud2.doc('treso/c1').get(), true);
  await t('audit cannot write the treasury', aud2.doc('treso/e9').set(op('traud')), false);
  await t('the Robot reads the treasury for the backup', bot2.doc('treso/c1').get(), true);
  await t('the Robot cannot write the treasury', bot2.doc('treso/e10').set(op('trbot')), false);
  await t('the Robot cannot write even with the finance right', botF.doc('treso/e11').set(op('trbot2')), false);
  await t('the Robot cannot add a receipt', botF.doc('tresoproof/e11').set({ d: 'data:x', n: 'a.jpg', ty: 'img', by: 'trbot2', at: n }), false);
  await t('a driver cannot read the treasury', drv.doc('treso/c1').get(), false);
  await t('a restaurant cannot write the treasury', res.doc('treso/e12').set(op('res')), false);
  await t('a client cannot read receipts', cli.doc('tresoproof/e1').get(), false);
  await t('owner adds a receipt', boss.doc('tresoproof/e1').set({ d: 'data:image/jpeg;base64,AAAA', n: 'ticket.jpg', ty: 'img', by: 'boss', at: n }), true);
  await t('a receipt cannot be replaced', boss.doc('tresoproof/e1').set({ d: 'data:image/jpeg;base64,BBBB', n: 'autre.jpg', ty: 'img', by: 'boss', at: n }), false);
  await t('a receipt cannot be deleted', boss.doc('tresoproof/e1').delete(), false);
  await t('receipt size is limited', boss.doc('tresoproof/e13').set({ d: 'x'.repeat(900001), n: 'gros.pdf', ty: 'pdf', by: 'boss', at: n }), false);
  await t('treasury entries never touch driver balances', boss.doc('wallets/drv').set({ bal: 99999 }), false);
}

// --- recharge par code envoyé par e-mail (service de recharge) ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/tfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('wallets/tcli').set({ bal: 0, op: 'adm', ref: 'x', at: 1 }); });
  const tc = env.authenticatedContext('tcli', { email: 'tcli@exemple.com' }).firestore(), tfin = as('tfin'), tthief = as('tthief');
  const T0 = Date.now() - 120000, br = x => ({ uid: 'tcli', amt: 1500, ref: 'SC-77', name: 'Lina', phone: '0999', status: 'pending', at: T0, ...x });
  await t('client asks for a top-up with his own e-mail', tc.doc('buyreq/tb1').set(br({ em: 'tcli@exemple.com' })), true);
  await t('client cannot send the code to another e-mail', tc.doc('buyreq/tb2').set(br({ em: 'pirate@exemple.com' })), false);
  await t('top-up request cannot carry extra fields', tc.doc('buyreq/tb3').set(br({ em: 'tcli@exemple.com', vh: 'x' })), false);
  await t('client warns the team once', tc.doc('topuplog/n_tb1').set({ op: 'notify', req: 'tb1', uid: 'tcli', amt: 1500, at: T0 }), true);
  await t('client cannot warn twice for the same request', tc.doc('topuplog/n_tb1').set({ op: 'notify', req: 'tb1', uid: 'tcli', amt: 1500, at: T0 + 1 }), false);
  await t('nobody can warn for someone else\'s request', tthief.doc('topuplog/n_tb1x').set({ op: 'notify', req: 'tb1', uid: 'tthief', amt: 1500, at: T0 }), false);
  const code = (vh, x = {}) => { const b = tfin.batch(); b.set(tfin.doc('buyreq/tb1'), { status: 'coded', vh, ce: 'chiffre', codedAt: T0, by: 'tfin', mail: 'sending', mailN: 1, mailAt: T0 }, { merge: true });
    b.set(tfin.doc('vouchers/' + vh), { amt: 1500, used: false, at: T0, by: 'tfin', uid: 'tcli', req: 'tb1', ...x }); b.set(tfin.doc('topuplog/L1'), { op: 'code', req: 'tb1', uid: 'tcli', amt: 1500, by: 'tfin', at: T0 }); return b.commit(); };
  await t('a code cannot be worth more than the payment', code('vhbad', { amt: 99999 }), false);
  await t('a code cannot be given to another client', code('vhbad2', { uid: 'tthief' }), false);
  await t('finance validates: one code, tied to the client, logged', code('vh1'), true);
  await t('the same request cannot get a second code', code('vh2'), false);
  { const b = tfin.batch(); b.set(tfin.doc('buyreq/tb1'), { status: 'done', doneAt: T0, by: 'tfin' }, { merge: true }); b.set(tfin.doc('wallets/tcli'), { bal: 1500, op: 'adm', ref: 'tb1', at: T0 }, { merge: true });
    await t('a coded request cannot also be credited directly (no double top-up)', b.commit(), false); }
  await t('a coded request cannot go back to pending', tfin.doc('buyreq/tb1').update({ status: 'pending' }), false);
  await t('finance records the e-mail result', tfin.doc('buyreq/tb1').update({ mail: 'failed', mailErr: 'SMTP 550' }), true);
  await t('resend refused before one minute', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 2, mailAt: T0 + 30000 }), false);
  await t('resend cannot skip the counter', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 5, mailAt: T0 + 61000 }), false);
  await t('resend of the same code after one minute', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 2, mailAt: T0 + 61000 }), true);
  await t('the client cannot change his request', tc.doc('buyreq/tb1').update({ mail: 'sent' }), false);
  await t('a top-up request cannot be deleted', boss.doc('buyreq/tb1').delete(), false);
  await t('history cannot be edited', tfin.doc('topuplog/L1').update({ amt: 1 }), false);
  await t('history cannot be deleted', boss.doc('topuplog/L1').delete(), false);
  await t('a client cannot read the history', tc.doc('topuplog/L1').get(), false);
  { const b = tthief.batch(); b.set(tthief.doc('vouchers/vh1'), { used: true, usedBy: 'tthief', usedAt: T0 }, { merge: true }); b.set(tthief.doc('wallets/tthief'), { bal: 1500, op: 'redeem', ref: 'vh1', at: T0 }, { merge: true });
    await t('someone else cannot use the client\'s code', b.commit(), false); }
  { const b = tc.batch(); b.set(tc.doc('vouchers/vh1'), { used: true, usedBy: 'tcli', usedAt: T0 }, { merge: true }); b.set(tc.doc('wallets/tcli'), { bal: 1500, op: 'redeem', ref: 'vh1', at: T0 }, { merge: true });
    await t('the client uses his code once (+$15)', b.commit(), true); }
  { const b = tc.batch(); b.set(tc.doc('vouchers/vh1'), { used: true, usedBy: 'tcli', usedAt: T0 + 1 }, { merge: true }); b.set(tc.doc('wallets/tcli'), { bal: 3000, op: 'redeem', ref: 'vh1', at: T0 + 1 }, { merge: true });
    await t('a code cannot be used twice', b.commit(), false); }
  await t('finance cannot re-open a used code', tfin.doc('vouchers/vh1').update({ used: false }), false);
}

// --- sécurité des comptes : codes et compteurs inaccessibles aux applis, état et historique en lecture seule pour l'équipe ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('seccode/v_cli').set({ h: 'x', exp: 1, tries: 0 }); await f.doc('secip/v_1').set({ n: 1 });
    await f.doc('secacct/cli').set({ em: 'c@x.com', ev: false }); await f.doc('seclog/s1').set({ op: 'v_send', em: 'c@x.com', at: 1 });
    await f.doc('admins/sup').set({ role: 'staff', active: true, perms: { support: true } }); await f.doc('admins/fin2').set({ role: 'staff', active: true, perms: { finance: true } }); });
  const sup = as('sup'), fin2 = as('fin2');
  await t('a user cannot read a verification code (even its hash)', cli.doc('seccode/v_cli').get(), false);
  await t('a user cannot write a verification code', cli.doc('seccode/v_cli').set({ h: 'y', exp: 9e15, tries: 0 }), false);
  await t('a user cannot reset the anti-abuse counters', cli.doc('secip/v_1').set({ n: 0 }), false);
  await t('the owner cannot read codes either', boss.doc('seccode/v_cli').get(), false);
  await t('a user sees his own verification state', cli.doc('secacct/cli').get(), true);
  await t('a user cannot mark himself verified', cli.doc('secacct/cli').set({ em: 'c@x.com', ev: true }), false);
  await t('another user cannot see the verification state', drv.doc('secacct/cli').get(), false);
  await t('support team sees verification states', sup.collection('secacct').get(), true);
  await t('support team sees the security history', sup.collection('seclog').get(), true);
  await t('support team cannot change the history', sup.doc('seclog/s1').update({ op: 'x' }), false);
  await t('finance-only team cannot see the security history', fin2.collection('seclog').get(), false);
  await t('a user cannot read the security history', cli.collection('seclog').get(), false);
  await t('support team edits help contents (guide, FAQ)', sup.doc('config/help').set({ faq: [], tour: [] }), true);
  await t('support team cannot change prices', sup.doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  await t('a client cannot edit help contents', cli.doc('config/help').set({ faq: [] }), false);
  await t('everyone reads help contents', cli.doc('config/help').get(), true);
  // Speed Support : disponibilité, commande accompagnée (confirmée par le client seulement), conversation ouverte par l'équipe
  await t('support agent sets own availability', sup.doc('agents/sup').set({ name: 'S', on: true, seen: Date.now() }), true);
  await t('a client cannot pose as an agent', cli.doc('agents/cli').set({ name: 'X', on: true, seen: 1 }), false);
  await t('agent cannot set another agent availability', sup.doc('agents/fin2').set({ name: 'S', on: true, seen: 1 }), false);
  const asd = { uid: 'cli', by: 'sup', byName: 'S', cname: 'C', svc: 'food', from: 'a', to: 'b', rid: 'res', rname: 'R', items: [{ mid: 'm1', n: 'X', q: 1 }], note: '', at: 1, st: 'sent' };
  await t('support prepares an order for a client', sup.doc('assist/as1').set(asd), true);
  await t('a client cannot create an assisted order', cli.doc('assist/as2').set({ ...asd, by: 'cli' }), false);
  await t('another client cannot read the proposal', drv.doc('assist/as1').get(), false);
  await t('the client reads the proposal', cli.doc('assist/as1').get(), true);
  await t('the client opens it', cli.doc('assist/as1').update({ st: 'opened', upd: 2 }), true);
  await t('accepted only with a real order', cli.doc('assist/as1').update({ st: 'accepted', oid: 'nope', upd: 3 }), false);
  await t('agent cannot mark it accepted for the client', sup.doc('assist/as1').update({ st: 'accepted', upd: 3 }), false);
  await t('the client declines it', cli.doc('assist/as1').update({ st: 'declined', upd: 4 }), true);
  await t('support opens a conversation with a client', sup.doc('tickets/k-sup1').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'answered', at: 1, upd: 1, asg: 'sup', by: 'sup', msgs: [{ by: 'a', txt: 'Bonjour', at: 1 }] }), true);
  await t('support cannot open a conversation as the client', sup.doc('tickets/k-sup2').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'open', at: 1, upd: 1, asg: 'sup', by: 'sup', msgs: [{ by: 'u', txt: 'x', at: 1 }] }), false);
  // heures réelles et temps de préparation
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('orders/tm1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 1, service: 'food', rstatus: 'accepted', prep: 15, prepAt: 1, total: 5, ts: { s1: 1 } }); });
  await t('restaurant extends its preparation time after accepting', res.doc('orders/tm1').update({ prep: 25, ts: { s1: 1, pc: 2, pc0: 15 } }), true);
  await t('v30: long preparation in busy mode (45 + 20 min) accepted', res.doc('orders/tm1').update({ prep: 65 }), true); await t('v30: more than 90 min refused', res.doc('orders/tm1').update({ prep: 95 }), false); await t('restaurant shortens it again', res.doc('orders/tm1').update({ prep: 25 }), true);
  await t('restaurant marks ready earlier (time recorded)', res.doc('orders/tm1').update({ rstatus: 'ready', ts: { s1: 1, pc: 2, pc0: 15, rdy: 3 } }), true);
  await t('driver records arrival at the restaurant', drv.doc('orders/tm1').update({ ts: { s1: 1, pc: 2, pc0: 15, rdy: 3, arr: 4 } }), true);
  await t('driver cannot rewrite other times', drv.doc('orders/tm1').update({ ts: { s1: 9, pc: 2, pc0: 15, rdy: 3, arr: 4 } }), false);
  await t('another driver cannot record times', d2.doc('orders/tm1').update({ ts: { s1: 1, pc: 2, pc0: 15, rdy: 3, arr: 4, arc: 5 } }), false);
  // notifications push : jetons de l'appareil
  await t('a user saves his device token', cli.doc('push/cli').set({ t: { web1: { tok: 'x', k: 'web', app: 'go', lang: 'ar', at: 1 } } }), true);
  await t('nobody else can read or replace it', drv.doc('push/cli').get(), false);
  await t('a user cannot save a token for someone else', drv.doc('push/cli').set({ t: {} }), false);
  await t('the push log is server-only', cli.doc('pushlog/o1_new').get(), false);
  // Live Chat Speed Support : chacun ses conversations ; l'équipe les traite ; notes internes invisibles pour le client
  const sc = { uid: 'cli', role: 'client', name: 'C', oid: 'o1', ono: '041', st: 'wait', at: 1, upd: 1, last: { txt: '', by: 'bot', at: 1 }, cU: 0, cA: 0, rU: 0, rA: 0, tU: 0, pri: 'h', app: 'go' };
  await t('a client opens a support conversation', cli.doc('sup/s1').set(sc), true);
  await t('a client cannot open a conversation for someone else', drv.doc('sup/s2').set({ ...sc, uid: 'cli' }), false);
  await t('a client writes a message', cli.doc('sup/s1/m/m1').set({ by: 'u', txt: 'Bonjour', at: 2 }), true);
  await t('a client cannot write as an agent', cli.doc('sup/s1/m/m2').set({ by: 'a', txt: 'x', at: 2 }), false);
  await t('another user cannot read the conversation', drv.doc('sup/s1').get(), false);
  await t('another user cannot read the messages', drv.collection('sup/s1/m').get(), false);
  await t('another user cannot write in it', drv.doc('sup/s1/m/m3').set({ by: 'u', txt: 'x', at: 3 }), false);
  await t('support agent reads the conversation and messages', sup.collection('sup/s1/m').get(), true);
  await t('support agent replies', sup.doc('sup/s1/m/m4').set({ by: 'a', txt: 'Bonjour, ici Speed', at: 4, aname: 'S', aid: 'sup' }), true);
  await t('support agent takes and updates the conversation', sup.doc('sup/s1').update({ asg: 'sup', aname: 'S', st: 'open', cA: 1, upd: 5 }), true);
  await t('the client marks read and types', cli.doc('sup/s1').update({ rU: 1, rUt: 6, tU: 6 }), true);
  await t('the client cannot assign the conversation', cli.doc('sup/s1').update({ asg: 'cli' }), false);
  await t('the client cannot change the agent counters', cli.doc('sup/s1').update({ cA: 9 }), false);
  await t('a client sends a photo (≤ 900 KB)', cli.doc('sup/s1/f/f1').set({ data: 'data:image/jpeg;base64,AAAA', mime: 'image/jpeg', name: 'p.jpg', size: 3, by: 'u', at: 7 }), true);
  await t('a too-large file is refused', cli.doc('sup/s1/f/f2').set({ data: 'x'.repeat(900001), mime: 'image/jpeg', name: 'p.jpg', size: 1, by: 'u', at: 7 }), false);
  await t('no new voice message to Speed Support (file)', cli.doc('sup/s1/f/f9').set({ data: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', name: 'v.webm', size: 3, by: 'u', at: 7 }), false);
  await t('no new voice message to Speed Support (message)', cli.doc('sup/s1/m/mv').set({ by: 'u', txt: '', at: 8, att: { fid: 'f9', kind: 'voice' } }), false);
  await t('internal notes: agent writes', sup.doc('sup/s1/notes/n1').set({ by: 'sup', bn: 'S', txt: 'client fidèle', at: 8 }), true);
  await t('internal notes: the client cannot read them', cli.collection('sup/s1/notes').get(), false);
  await t('messages cannot be edited or deleted', cli.doc('sup/s1/m/m1').delete(), false);
  // Speed Support v2 : réglée / terminée / rouverte ; l'employé ouvre une conversation ; chaque type de compte a ses conversations
  await t('agent marks the conversation resolved', sup.doc('sup/s1').update({ st: 'res', upd: 9 }), true);
  await t('the client cannot mark it resolved himself', cli.doc('sup/s1').update({ st: 'open', upd: 10 }), false);
  await t('the client writes again: a resolved conversation reopens (wait)', cli.doc('sup/s1').update({ st: 'wait', upd: 10, last: { txt: 'encore', by: 'u', at: 10 }, cU: 2 }), true);
  await t('the client ends the conversation', cli.doc('sup/s1').update({ st: 'closed', upd: 11 }), true);
  await t('the client reopens it by writing', cli.doc('sup/s1').update({ st: 'wait', upd: 12 }), true);
  await t('another user cannot close it', drv.doc('sup/s1').update({ st: 'closed', upd: 13 }), false);
  const sv = { uid: 'cli', role: 'client', name: 'C', oid: '', ono: '', st: 'open', at: 1, upd: 1, last: { txt: 'Bonjour', by: 'a', at: 1 }, cU: 0, cA: 1, rU: 0, rA: 0, tU: 0, pri: 'n', app: 'go', asg: 'sup', aname: 'S', by: 'sup' };
  await t('support agent opens a conversation with a user', sup.doc('sup/sv1').set(sv), true);
  await t('support agent cannot open it assigned to someone else', sup.doc('sup/sv2').set({ ...sv, asg: 'other' }), false);
  await t('a user cannot open an "agent" conversation', cli.doc('sup/sv3').set({ ...sv, asg: 'cli' }), false);
  await t('a user cannot create a conversation already answered', cli.doc('sup/sv4').set({ ...sc, uid: 'cli', cA: 1 }), false);
  await t('a driver opens his own support conversation', drv.doc('sup/sd1').set({ ...sc, uid: 'drv', role: 'pro', app: 'driver' }), true);
  await t('the client cannot read the driver conversation', cli.doc('sup/sd1').get(), false);
  await t('a restaurant opens its own support conversation', res.doc('sup/sr1').set({ ...sc, uid: 'res', role: 'resto', app: 'store' }), true);
  await t('the driver cannot read the restaurant conversation', drv.doc('sup/sr1').get(), false);
  // confidentialité : jamais d'adresse e-mail d'agent dans les données lues par l'utilisateur
  await t('agent name with an e-mail is refused (conversation)', sup.doc('sup/s1').update({ aname: 'agent@speedsweida.com' }), false);
  await t('agent name with an e-mail is refused (message)', sup.doc('sup/s1/m/m9').set({ by: 'a', txt: 'x', at: 9, aname: 'a@b.c', aid: 'sup' }), false);
  await t('agent public name accepted', sup.doc('sup/s1').update({ aname: 'Hiba', asg: 'sup', asgBy: 'sup', asgAt: 9 }), true);
  await t('agent fixes an old e-mail name in a message', sup.doc('sup/s1/m/m4').update({ aname: 'Hiba' }), true);
  await t('agent cannot rewrite a message text', sup.doc('sup/s1/m/m4').update({ txt: 'autre' }), false);
  await t('the client cannot edit an agent name', cli.doc('sup/s1/m/m4').update({ aname: 'X' }), false);
  await t('support agent cannot open a conversation signed with an e-mail', sup.doc('sup/sv5').set({ ...sv, aname: 'x@y.z' }), false);
}

// ---------- Speed Connect : appels (écrits par le serveur), signalisation, messagerie par commande, numéros masqués ----------
{
  const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await W(async d => {
    await d.doc('orders/cx1').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 2, service: 'food', total: 5 });
    await d.doc('orders/cx2').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 3, service: 'food', total: 5 });
    await d.doc('vcall/v1').set({ from: 'cli', to: 'drv', oid: 'cx1', st: 'live', at: 1, max: 120 });
    await d.doc('vcall/v2').set({ from: 'cli', to: 'drv', oid: 'cx1', st: 'ended', at: 1, max: 120 });
    await d.doc('vcallsec/v1').set({ uf: 'x', ut: 'y' });
    await d.doc('contacts/cx1').set({ cid: 'cli', cphone: '0999', pcode: '1234', rid: 'res' });
    await d.doc('contacts/cxold').set({ cid: 'cli', cphone: '0999', pphone: '0988', rid: 'res' });
    await d.doc('orders/cx3').set({ cid: 'cli', pid: 'drv', status: 1, service: 'taxi', total: 5 });
    await d.doc('contacts/cx3').set({ cid: 'cli', cphone: '0999' });
    await d.doc('staff/stfc').set({ rid: 'res', perms: ['orders'], name: 'Ali', at: 1 });
    await d.doc('staff/stfm').set({ rid: 'res', perms: ['menu'], name: 'Rami', at: 1 });
    await d.doc('chats/cx2_drv').set({ oid: 'cx2', cid: 'cli', pid: 'drv', at: 0, last: '', by: '' });
  });
  const ag = as('sup');
  await t('call: participants read it', drv.doc('vcall/v1').get(), true);
  await t('call: a stranger cannot read it', thief.doc('vcall/v1').get(), false);
  await W(d => d.doc('vcall/v3').set({ from: 'cli', to: 'res', tos: ['res', 'stf1'], oid: 'cx1', st: 'ring', at: 1, max: 120 }));
  await t('call: a restaurant employee who rings can read it', as('stf1').doc('vcall/v3').get(), true);
  await t('incoming calls query (tos array-contains)', as('stf1').collection('vcall').where('tos', 'array-contains', 'stf1').get(), true);
  await t('call: apps cannot create or change a call (server only)', cli.doc('vcall/v9').set({ from: 'cli', to: 'drv', st: 'live', at: 1, max: 999 }), false);
  await t('call: the duration limit cannot be changed by an app', cli.doc('vcall/v1').update({ max: 999 }), false);
  await t('TURN credentials never readable by apps', cli.doc('vcallsec/v1').get(), false);
  await t('signalling: participant sends an offer during the call', cli.doc('vcall/v1/sig/s1').set({ by: 'cli', t: 'offer', d: 'v=0', at: 2 }), true);
  await t('signalling: a stranger cannot inject or read', thief.doc('vcall/v1/sig/s2').set({ by: 'thief', t: 'cand', d: '{}', at: 2 }), false);
  await t('signalling: a stranger cannot read', thief.collection('vcall/v1/sig').get(), false);
  await t('signalling: nothing after the end of the call', cli.doc('vcall/v2/sig/s3').set({ by: 'cli', t: 'offer', d: 'v=0', at: 2 }), false);
  await t('statistics and quota: support team reads, apps cannot', ag.doc('connectusage/2026-12').get(), true);
  await t('statistics: a client cannot read them', cli.doc('vcallstats/2026-12-10').get(), false);
  // messagerie par commande
  await t('client ↔ restaurant conversation during the order', cli.doc('chats/cx1_res_c').set({ oid: 'cx1', cid: 'cli', pid: 'res', at: 0, last: '', by: '' }), true);
  await t('restaurant writes to the client (location, photo reference)', res.doc('chats/cx1_res_c/msgs/m1').set({ from: 'res', txt: '', at: 3, loc: { lat: 32.7, lon: 36.5 } }), true);
  await t('another restaurant cannot join', thief.doc('chats/cx1_thief_c').set({ oid: 'cx1', cid: 'cli', pid: 'thief', at: 0, last: '', by: '' }), false);
  await t('typing indicator', cli.doc('chats/cx1_res_c').update({ tc: 5 }), true);
  await t('photo in the conversation (≤ 900 KB)', cli.doc('chats/cx1_res_c/f/f1').set({ data: 'data:image/jpeg;base64,AA', mime: 'image/jpeg', by: 'cli', at: 4 }), true);
  await t('order finished → no new message', cli.doc('chats/cx2_drv/msgs/m2').set({ from: 'cli', txt: 'x', at: 5 }), false);
  await t('order finished → history still readable', cli.collection('chats/cx2_drv/msgs').get(), true);
  // numéros de téléphone : chauffeur ↔ client jamais ; le restaurant voit client et chauffeur ; l'équipe autorisée voit tout
  await t('the driver cannot read the client phone (food order)', drv.doc('contacts/cx1').get(), false);
  await t('the driver cannot read the client phone (taxi)', drv.doc('contacts/cx3').get(), false);
  await t('the driver cannot list client phones', drv.collection('contacts').where('cid', '==', 'cli').get(), false);
  await t('the driver cannot write his phone into the client contacts', drv.doc('contacts/cx1').update({ pphone: '0911' }), false);
  await t('the client cannot slip a driver phone into contacts', cli.doc('contacts/cx1').update({ pphone: '0911' }), false);
  await t('the client cannot move his contacts to another restaurant', cli.doc('contacts/cx1').update({ rid: 'thief' }), false);
  await t('the client reads his own contacts (pick-up code)', cli.doc('contacts/cx1').get(), true);
  await t('the client cannot read an old contacts doc holding the driver phone', cli.doc('contacts/cxold').get(), false);
  await t('the restaurant reads the client phone of an app order', res.doc('contacts/cx1').get(), true);
  await t('the restaurant lists the client phones of its orders', res.collection('contacts').where('rid', '==', 'res').get(), true);
  await t('a restaurant employee (orders) reads the client phone', as('stfc').doc('contacts/cx1').get(), true);
  await t('a restaurant employee without the orders right cannot read the client phone', as('stfm').doc('contacts/cx1').get(), false);
  await t('another restaurant cannot read the client phone', thief.doc('contacts/cx1').get(), false);
  await t('the restaurant reads the phone of an order it entered itself (phone order)', res.doc('contacts/st1').get(), true);
  await t('the support team reads the phones', ag.doc('contacts/cx1').get(), true);
  await t('the driver publishes his phone for the restaurant', drv.doc('dphone/cx1').set({ pid: 'drv', rid: 'res', ph: '0988', at: 1 }), true);
  await t('the driver cannot address his phone to another restaurant', drv.doc('dphone/cx1').set({ pid: 'drv', rid: 'thief', ph: '0988', at: 1 }), false);
  await t('a driver not assigned cannot publish a phone', thief.doc('dphone/cx1').set({ pid: 'thief', rid: 'res', ph: '0911', at: 1 }), false);
  await t('no driver phone for an order without restaurant (taxi)', drv.doc('dphone/cx3').set({ pid: 'drv', rid: '', ph: '0988', at: 1 }), false);
  await t('the restaurant reads the driver phone', res.doc('dphone/cx1').get(), true);
  await t('the restaurant lists the driver phones of its orders', res.collection('dphone').where('rid', '==', 'res').get(), true);
  await t('a restaurant employee (orders) reads the driver phone', as('stfc').doc('dphone/cx1').get(), true);
  await t('the client cannot read the driver phone', cli.doc('dphone/cx1').get(), false);
  await t('the client cannot list driver phones', cli.collection('dphone').where('rid', '==', 'res').get(), false);
  await t('another restaurant cannot read the driver phone', thief.doc('dphone/cx1').get(), false);
  await t('the support team reads the driver phone', ag.doc('dphone/cx1').get(), true);
  await t('the client cannot forge a driver phone', cli.doc('dphone/cx1').set({ pid: 'cli', rid: 'res', ph: '0911', at: 1 }), false);
  await t('restaurant business phone stays public (driver and client see it)', cli.doc('restos/res').get(), true);
  // plus de nouveaux messages vocaux (les photos, textes et positions restent)
  await t('voice file refused in the order chat', cli.doc('chats/cx1_res_c/f/f2').set({ data: 'data:audio/webm;base64,AA', mime: 'audio/webm', by: 'cli', at: 4 }), false);
  await t('voice message refused in the order chat', cli.doc('chats/cx1_res_c/msgs/m7').set({ from: 'cli', txt: '', at: 6, att: { fid: 'f2', kind: 'voice' } }), false);
  await t('photo message still allowed', cli.doc('chats/cx1_res_c/msgs/m8').set({ from: 'cli', txt: '', at: 6, att: { fid: 'f1', kind: 'img' } }), true);
  await t('only the settings team changes Speed Connect settings', cli.doc('config/connect').set({ on: true, max: 999 }), false);
  await W(d => d.doc('config/connect').delete());
}

// --- sécurité financière (audit décembre 2026) : chaque attaque trouvée doit être refusée ---
{ const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await W(async d => { await d.doc('orders/fx1').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, service: 'taxi', pname: 'Karim A' });
    await d.doc('orders/fx2').set({ cid: 'cli', status: 0, total: 12.5, km: 10, service: 'taxi', tried: [] });
    await d.doc('orders/fx3').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 3, rstatus: 'picked', total: 15, sub: 12, fee: 3, service: 'food' });
    await d.doc('orders/fx4').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 1, total: 15, sub: 12, fee: 3, service: 'food', rstatus: 'ready' });
    await d.doc('orders/fx5').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, km: 10, service: 'taxi', from: 'soueida-centre', fromPos: { lat: 32.70, lon: 36.56 }, to: 'shahba' }); });
  const neg = { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 1.6, rid: 'sample1', sub: -10000, tried: [] };
  await t('ATTACK refused: order with a negative sub-total', mko(cli, 'cli', 'fxa', neg), false);
  await t('ATTACK refused: discount without a promo code', mko(cli, 'cli', 'fxb', { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 0, cdisc: 10, tried: [] }), false);
  await t('ATTACK refused: negative distance', mko(cli, 'cli', 'fxc', { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: -50, total: 0.1, tried: [] }), false);
  await t('ATTACK refused: client takes the driver slot of an accepted order', cli.doc('orders/fx1').update({ pid: 'cli' }), false);
  await t('ATTACK refused: client renames the driver of an accepted order', cli.doc('orders/fx1').update({ pname: 'X' }), false);
  await t('ATTACK refused: client lowers the price before acceptance', cli.doc('orders/fx2').update({ total: 0.01 }), false);
  await t('client may still raise his offer before acceptance', cli.doc('orders/fx2').update({ total: 14 }), true);
  await t('client may still cancel before acceptance', cli.doc('orders/fx2').update({ status: -1 }), true);
  await t('ATTACK refused: new destination with a fake distance (km 0)', cli.doc('orders/fx5').update({ to: 'shahba', toPos: { lat: 32.85, lon: 36.63 }, km: 0, total: 1.0, dchg: 1, dchgAt: 1 }), false);
  await W(d => d.doc('orders/fx6').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, km: 10, service: 'taxi', from: 'soueida-centre', to: 'shahba' }));
  await t('ATTACK refused: village pickup, new destination dividing the price', cli.doc('orders/fx6').update({ to: 'x', toPos: { lat: 32.71, lon: 36.57 }, km: 0.1, total: 1.2, dchg: 1, dchgAt: 1 }), false);
  await t('new destination with the real distance accepted', cli.doc('orders/fx5').update({ to: 'shahba', toPos: { lat: 32.85, lon: 36.63 }, km: 19, total: 20, dchg: 1, dchgAt: 1 }), true);
  await t('ATTACK refused: restaurant cancels a delivered order', res.doc('orders/fx3').update({ status: -1 }), false);
  await t('restaurant may still cancel before pickup', res.doc('orders/fx4').update({ status: -1, rstatus: 'rejected' }), true);
  await W(d => d.doc('orders/fx4').update({ status: 1, rstatus: 'ready' }));
  await W(d => d.doc('wallets/cli').set({ bal: 5000 }, { merge: true }));
  const payX = (oid, amt, sh, fee, bal) => { const b = cli.batch(); b.set(cli.doc('tx/' + oid), { cid: 'cli', oid, amt, sh, to: Object.keys(sh), fee, c: 10, cl: {}, at: 4 }); b.set(cli.doc('wallets/cli'), { bal, op: 'pay', ref: oid, at: 4 }, { merge: true }); b.set(cli.doc('orders/' + oid), { paid: 'wallet' }, { merge: true }); return b.commit(); };
  await t('ATTACK refused: wallet payment that leaves out the restaurant', payX('fx4', 1500, { drv: 1350 }, 150, 3500), false);
  await t('ATTACK refused: driver raises his own cash-debt limit', drv.doc('pros/drv').update({ cashMax: 999999 }), false);
}

// --- numéros de commande séquentiels : un compteur par restaurant (r_<rid>), un pour les taxis ---
{ const F = { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 4.8, km: 2 };
  const X = { cid: 'cli', status: 0, service: 'taxi', total: 2.1, km: 3 };
  // commande + compteur dans le même lot (comme la transaction de l'appli)
  const sqo = (id, data, key, n, cnt = { n, oid: id }) => { const T = lo(), b = cli.batch(); b.set(cli.doc('orders/' + id), { ...data, createdAt: T }); b.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); if (key) b.set(cli.doc('counters/' + key), cnt); return b.commit(); };
  await t('restaurant n° 1: first order of the restaurant', sqo('sq1', { ...F, rno: 1, no: '0001' }, 'r_res', 1), true);
  await t('restaurant n° 2: next order', sqo('sq2', { ...F, rno: 2, no: '0002' }, 'r_res', 2), true);
  await t('ATTACK refused: reuse of n° 2', sqo('sq3', { ...F, rno: 2, no: '0002' }, 'r_res', 2), false);
  await t('ATTACK refused: number skipped (4 after 2)', sqo('sq3b', { ...F, rno: 4, no: '0004' }, 'r_res', 4), false);
  await t('ATTACK refused: number without the counter', sqo('sq3c', { ...F, rno: 3, no: '0003' }), false);
  await t('ATTACK refused: counter moved without its order', (() => { const b = cli.batch(); b.set(cli.doc('counters/r_res'), { n: 3, oid: 'ghost' }); return b.commit(); })(), false);
  await t('ATTACK refused: counter of another restaurant', sqo('sq3d', { ...F, rno: 1, no: '0001' }, 'r_other', 1), false);
  await t('ATTACK refused: counter linked to another order', sqo('sq3e', { ...F, rno: 3, no: '0003' }, 'r_res', 3, { n: 3, oid: 'sq1' }), false);
  await t('restaurant n° 3 after the refusals (no gap, no reuse)', sqo('sq4', { ...F, rno: 3, no: '0003' }, 'r_res', 3), true);
  await t('taxi n° 1 (independent counter)', sqo('tq1', { ...X, tno: 1, no: '0001' }, 'taxi', 1), true);
  await t('taxi n° 2', sqo('tq2', { ...X, tno: 2, no: '0002' }, 'taxi', 2), true);
  await t('ATTACK refused: taxi number on a food order', sqo('tq3', { ...F, tno: 3, no: '0003' }, 'taxi', 3), false);
  await t('ATTACK refused: restaurant number on a taxi', sqo('tq4', { ...X, rno: 4, no: '0004' }, 'r_res', 4), false);
  await t('older app: order without sequential number still accepted', sqo('sq5', { ...F, no: '0417' }), true);
  // annulée : garde son numéro ; le compteur ne recule jamais
  await t('client cancels n° 3', cli.doc('orders/sq4').update({ status: -1 }), true);
  await t('ATTACK refused: counter moved back after a cancellation', (() => { const b = cli.batch(); b.set(cli.doc('counters/r_res'), { n: 2, oid: 'sq4' }); return b.commit(); })(), false);
  await t('next order gets n° 4 (n° 3 never reused)', sqo('sq6', { ...F, rno: 4, no: '0004' }, 'r_res', 4), true);
  await t('ATTACK refused: client changes the number of his order', cli.doc('orders/sq6').update({ rno: 1, no: '0001' }), false);
  // le restaurant (commande reçue par téléphone) utilise le même compteur
  { const b = res.batch(); b.set(res.doc('orders/sq7'), { cid: 'res', src: 'store', rid: 'res', status: 0, service: 'food', rstatus: 'accepted', sub: 4, fee: 0.8, total: 4.8, km: 2, rno: 5, no: '0005' }); b.set(res.doc('counters/r_res'), { n: 5, oid: 'sq7' });
    await env.withSecurityRulesDisabled(c => c.firestore().doc('restos/res').update({ status: 'approved' }));
    await t('restaurant phone order: n° 5 on the same counter', b.commit(), true); }
  { let c = null; await env.withSecurityRulesDisabled(async x => { c = (await x.firestore().doc('counters/r_res').get()).data(); }); t2('restaurant counter = 5', c && c.n === 5, c); }
}

// --- photos des plats hors de la fiche restaurant (mimg/{sha256}) ---
{ const img = 'data:image/webp;base64,' + 'UklGRkAAAABXRUJQVlA4'.repeat(50), h = createHash('sha256').update(img).digest('hex'), now = Date.now();
  const other = 'data:image/jpeg;base64,/9j/4AAQ', ho = createHash('sha256').update(other).digest('hex');
  await t('restaurant stores a dish photo under its content hash', res.doc('mimg/' + h).set({ d: img, rid: 'res', at: now }), true);
  await t('anyone reads a dish photo', env.unauthenticatedContext().firestore().doc('mimg/' + h).get(), true);
  await t('dish photos cannot be listed', cli.collection('mimg').get(), false);
  await t('a dish photo cannot be replaced', res.doc('mimg/' + h).set({ d: img, rid: 'res', at: now + 1 }), false);
  await t('the id must be the hash of the photo', res.doc('mimg/' + ho).set({ d: img, rid: 'res', at: now }), false);
  await t('a client cannot store photos', cli.doc('mimg/' + ho).set({ d: other, rid: 'cli', at: now }), false);
  await t('a restaurant cannot store a photo for another restaurant', thief.doc('mimg/' + ho).set({ d: other, rid: 'res', at: now }), false);
  await t('only images are accepted', res.doc('mimg/' + createHash('sha256').update('data:text/html;base64,PGI+').digest('hex')).set({ d: 'data:text/html;base64,PGI+', rid: 'res', at: now }), false);
  await t('no extra fields on a dish photo', res.doc('mimg/' + ho).set({ d: other, rid: 'res', at: now, x: 1 }), false);
  await t('a restaurant employee with « menu » stores a photo', as('stfm').doc('mimg/' + ho).set({ d: other, rid: 'res', at: now }), true);
}


// --- facturation hebdomadaire des restaurants : statuts, historique obligatoire, pas de double facture ni double règlement ---
{
  const fin = as('fin'), fin2 = as('fin2'), aud = as('aud'), WK = 1795986000000, ID = 'i_' + WK + '_res', FP = 'a'.repeat(64);
  const base = { rid: 'res', wk: WK, no: 'SPD-20261130-RES', rate: 10, rates: [10], n: 2, salesC: 3000, commC: 300, directC: 0, nDirect: 0, cashC: 1000, elecC: 2000, walC: 1800, cashCommC: 100, prevC: 0, prevDueC: 0, wdbackC: 0, adj: [], adjC: 0, netC: 1700, lines: [] };
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/fin2').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('wallets/res').set({ bal: 2500, op: 'x', ref: 'x', at: 1 });
    await f.doc('orders/cx1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: -1, rstatus: 'accepted', service: 'food', total: 5, sub: 4 });
    await f.doc('orders/rf1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 12, sub: 10, no: '771' });
    await f.doc('orders/rf2').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 9, sub: 7, no: '772' });
    await f.doc('orders/rf3').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 9, sub: 7, no: '773' });
    await f.doc('restos/res2').set({ name: 'Autre', status: 'approved' }); await f.doc('wallets/res2').set({ bal: 900, op: 'x', ref: 'x', at: 1 }); });
  const lg = (db, by, rev, from, to, act = to) => [db.doc('invlog/' + ID + '_' + rev), { inv: ID, rev, act, from, to, by, at: rev }];
  const step = (db, upd, rev, from, to, extra = [], act = to, by = db === fin ? 'fin' : db === fin2 ? 'fin2' : 'x') => { const b = db.batch(); b.set(db.doc('inv/' + ID), { ...upd, rev }, { merge: true }); const [r, d] = lg(db, by, rev, from, to, act); b.set(r, d); extra.forEach(([p, d2, o]) => b.set(db.doc(p), d2, o || {})); return b.commit(); };
  const create = (db, data, by = 'fin', id = ID, extra = []) => { const b = db.batch(); b.set(db.doc('inv/' + id), data); b.set(db.doc('invlog/' + id + '_1'), { inv: id, rev: 1, act: 'gen', from: '', to: 'pending', by, at: 1 }); extra.forEach(([p, d]) => b.set(db.doc(p), d)); return b.commit(); };
  await t('restaurant cannot create its own invoice', create(res, { ...base, status: 'pending', pub: false, rev: 1 }, 'res'), false);
  await t('finance: invoice id must be week + restaurant', create(fin, { ...base, status: 'pending', pub: false, rev: 1 }, 'fin', 'i_1_res'), false);
  await t('finance: wrong total refused', create(fin, { ...base, netC: 9999, status: 'pending', pub: false, rev: 1 }), false);
  await t('finance: cannot create an invoice already published', create(fin, { ...base, status: 'validated', pub: true, rev: 1 }), false);
  // solde antérieur : une seule fois, jamais plus que le solde réel, avec son repère
  await t('previous balance without its marker refused', create(fin, { ...base, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }), false);
  await t('absurd previous balance refused', create(fin, { ...base, prevC: 200000000, netC: 200001700, status: 'pending', pub: false, rev: 1 }, 'fin', ID, [['invprev/res', { inv: ID, prevC: 200000000, at: 1 }]]), false);
  await t('negative previous balance refused', create(fin, { ...base, prevC: -100, netC: 1600, status: 'pending', pub: false, rev: 1 }), false);
  await t('finance creates the weekly invoice with its previous balance (once)', create(fin, { ...base, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }, 'fin', ID, [['invprev/res', { inv: ID, prevC: 700, at: 1 }]]), true);
  await t('second invoice for the same week refused (no double invoicing)', create(fin, { ...base, status: 'pending', pub: false, rev: 1 }), false);
  { const ID2 = 'i_' + (WK + 7 * 864e5) + '_res'; const b = fin.batch(); b.set(fin.doc('inv/' + ID2), { ...base, wk: WK + 7 * 864e5, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }); b.set(fin.doc('invlog/' + ID2 + '_1'), { inv: ID2, rev: 1, act: 'gen', from: '', to: 'pending', by: 'fin', at: 1 }); b.set(fin.doc('invprev/res'), { inv: ID2, prevC: 700, at: 2 });
    await t('previous balance can never be invoiced a second time', b.commit(), false); }
  await t('previous-balance marker cannot be removed', fin.doc('invprev/res').delete(), false);
  await t('previous balance frozen afterwards', step(fin, { prevC: 0, netC: 1700 }, 2, 'pending', 'pending', [], 'recalc'), false);
  await t('restaurant cannot read an invoice awaiting validation', res.doc('inv/' + ID).get(), false);
  await t('auditor reads invoices', aud.doc('inv/' + ID).get(), true);
  await t('change without history line refused', fin.doc('inv/' + ID).set({ adjC: -200, netC: 2200, rev: 2 }, { merge: true }), false);
  // remboursements : qui les prend en charge
  const rp = (db, oid, d) => db.doc('refresp/rp_' + oid).set({ oid, amtC: 500, why: 'plat oublié', inv: '', by: db === fin ? 'fin' : 'x', at: 1, ...d });
  await t('refund borne by the restaurant recorded', rp(fin, 'rf1', { bearer: 'resto', who: 'res' }), true);
  await t('refund borne by the driver recorded', rp(fin, 'rf2', { bearer: 'driver', who: 'drv' }), true);
  await t('refund borne by Speed recorded', rp(fin, 'rf3', { bearer: 'speed', who: '' }), true);
  await t('refund charged to someone not on the order refused', rp(fin, 'cx1', { bearer: 'resto', who: 'res2' }), false);
  await t('refund above the order price refused', fin.doc('refresp/rp_cx1').set({ oid: 'cx1', amtC: 9999, why: 'trop', inv: '', bearer: 'speed', who: '', by: 'fin', at: 1 }), false);
  await t('one refund record per order', rp(fin, 'rf1', { bearer: 'speed', who: '' }), false);
  await t('restaurant cannot record a refund', rp(res, 'cx1', { bearer: 'speed', who: '' }), false);
  await t('driver reads the refunds charged to him', drv.collection('refresp').where('who', '==', 'drv').get(), true);
  await t('refund applied to the pending invoice (same operation as the adjustment)', step(fin, { adj: [{ amtC: -500, why: 'Remboursement 771', rp: 'rp_rf1' }], adjC: -500, netC: 1900 }, 2, 'pending', 'pending', [['refresp/rp_rf1', { inv: ID, invAt: 2 }, { merge: true }]], 'adj'), true);
  await t('refund cannot be applied twice', step(fin, { adj: [{ amtC: -500 }, { amtC: -500 }], adjC: -1000, netC: 1400 }, 3, 'pending', 'pending', [['refresp/rp_rf1', { inv: 'i_1_res', invAt: 3 }, { merge: true }]], 'adj'), false);
  await t('refund cannot be applied without updating the invoice', fin.doc('refresp/rp_rf1').set({ inv: 'autre', invAt: 4 }, { merge: true }), false);
  await t('cannot pay before validation', step(fin, { status: 'paid', paidC: 1900, payAt: 1, payMode: 'cash', fp: FP }, 3, 'pending', 'paid'), false);
  // deux validations en même temps (deux employés) : une seule réussit
  { const r = await Promise.allSettled([step(fin, { status: 'validated', pub: true }, 3, 'pending', 'validated'), step(fin2, { status: 'validated', pub: true }, 3, 'pending', 'validated')]);
    t2('two simultaneous validations: exactly one succeeds', r.filter(x => x.status === 'fulfilled').length === 1, r.map(x => x.status)); }
  await t('restaurant reads its validated invoice', res.doc('inv/' + ID).get(), true);
  await t('restaurant lists its published invoices', res.collection('inv').where('rid', '==', 'res').where('pub', '==', true).get(), true);
  await t('other restaurant cannot read it', thief.doc('inv/' + ID).get(), false);
  await t('amounts frozen after validation', step(fin, { status: 'due', netC: 99999, walC: 99999 + 100 - 700 + 500 }, 4, 'validated', 'due'), false);
  await t('cannot unpublish', step(fin, { status: 'due', pub: false }, 4, 'validated', 'due'), false);
  await t('awaiting payment', step(fin, { status: 'due' }, 4, 'validated', 'due'), true);
  await t('history line cannot be rewritten', fin.doc('invlog/' + ID + '_4').set({ inv: ID, rev: 4, act: 'x', from: 'a', to: 'b', by: 'fin', at: 9 }), false);
  const PAY = { status: 'paid', paidC: 1900, payAt: 5, payMode: 'sham', payRef: 'SC-1', fp: FP }, share = 1800 + 700;
  const ok = (by = 'fin') => [['wallets/res', { bal: 2500 - share, op: 'inv', ref: ID, at: 5 }], ['cashset/inv_' + ID, { who: 'res', kind: 'r', amt: 1, by, at: 5 }]];
  await t('paid without taking the share (week + previous balance) from the balance refused', step(fin, PAY, 5, 'due', 'paid', [ok()[1]]), false);
  await t('balance taken only for the week (previous balance forgotten) refused', step(fin, PAY, 5, 'due', 'paid', [['wallets/res', { bal: 2500 - 1800, op: 'inv', ref: ID, at: 5 }], ok()[1]]), false);
  await t('balance would become negative: refused', step(fin, PAY, 5, 'due', 'paid', [['wallets/res', { bal: -1, op: 'inv', ref: ID, at: 5 }], ok()[1]]), false);
  await t('paid amount must equal the net', step(fin, { ...PAY, paidC: 1700 }, 5, 'due', 'paid', ok()), false);
  await t('paid without document fingerprint refused', step(fin, { ...PAY, fp: '' }, 5, 'due', 'paid', ok()), false);
  await t('auditor cannot record a payment', step(aud, PAY, 5, 'due', 'paid', ok('aud')), false);
  // deux règlements en même temps : un seul passe ; le solde n'est débité qu'une fois
  { const r = await Promise.allSettled([step(fin, PAY, 5, 'due', 'paid', ok()), step(fin2, PAY, 5, 'due', 'paid', ok('fin2'))]);
    t2('two simultaneous payments: exactly one succeeds', r.filter(x => x.status === 'fulfilled').length === 1, r.map(x => x.status)); }
  await env.withSecurityRulesDisabled(async c => { const w = (await c.firestore().doc('wallets/res').get()).data(); t2('balance debited once (25,00 − 18,00 − 7,00 = 0)', w.bal === 0 && w.op === 'inv', w); });
  // reprise après coupure : le même règlement renvoyé une 2e fois est refusé (rien n'est doublé)
  await t('payment sent again after a connection cut: refused', step(fin, PAY, 6, 'due', 'paid', ok()), false);
  await t('paid invoice cannot be modified', step(fin, { payRef: 'autre' }, 6, 'paid', 'paid'), false);
  await t('paid invoice cannot go back to dispute', step(fin, { status: 'dispute', dispute: 'x' }, 6, 'paid', 'dispute'), false);
  await t('no second payment on the balance with the same invoice', fin.doc('wallets/res').set({ bal: 0, op: 'inv', ref: ID, at: 7 }), false);
  await t('invoices cannot be deleted', fin.doc('inv/' + ID).delete(), false);
  // historique des commissions
  await t('commission change logged by the settings team', boss.doc('commlog/c1').set({ k: 'rcomm', from: 12, v: 20, at: 5, by: 'boss' }), true);
  await t('commission history cannot be rewritten', boss.doc('commlog/c1').set({ k: 'rcomm', from: 12, v: 5, at: 5, by: 'boss' }), false);
  await t('finance alone cannot log a commission change', fin.doc('commlog/c2').set({ k: 'rcomm', from: 12, v: 20, at: 5, by: 'fin' }), false);
  // coordonnées et logo de Speed
  await t('finance edits Speed official details', fin.doc('config/billing').set({ name: 'Speed', tid: 'SY-1' }, { merge: true }), true);
  await t('a restaurant cannot edit Speed details', res.doc('config/billing').set({ name: 'X' }, { merge: true }), false);
  await t('logo stored once under its fingerprint', fin.doc('brand/h1').set({ d: 'data:image/png;base64,AAAA', at: 1 }), true);
  await t('logo cannot be replaced (old invoices keep theirs)', fin.doc('brand/h1').set({ d: 'data:image/png;base64,BBBB', at: 2 }), false);
  await t('only images as logo', fin.doc('brand/h2').set({ d: 'data:text/html;base64,AAAA', at: 1 }), false);
  // comptes chauffeur et restaurant : soldes séparés ; retrait du chauffeur seulement
  const wdr = (db, u, id, amt, bal) => { const b = db.batch(); b.set(db.doc('wd/' + id), { uid: u, amt, to: '09', status: 'pending', at: 8 }); b.set(db.doc('wallets/' + u), { bal, op: 'wd', ref: id, at: 8 }, { merge: true }); return b.commit(); };
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('private/drv2').set({ role: 'pro', pro: { fn: 'Ali' } }); await f.doc('wallets/drv2').set({ bal: 1000, op: 'x', ref: 'x', at: 1 });
    await f.doc('private/res3').set({ role: 'resto', resto: { fn: 'Ali' } }); await f.doc('restos/res3').set({ name: 'Ali Food' }); await f.doc('wallets/res3').set({ bal: 4000, op: 'x', ref: 'x', at: 1 });
    await f.doc('private/hyb').set({ role: 'pro', pro: { fn: 'H' } }); await f.doc('restos/hyb').set({ name: 'Mélange' }); await f.doc('wallets/hyb').set({ bal: 500, op: 'x', ref: 'x', at: 1 }); });
  await t('driver account withdraws its earnings', wdr(as('drv2'), 'drv2', 'wd_d1', 300, 700), true);
  await t('restaurant account of the same person cannot withdraw', wdr(as('res3'), 'res3', 'wd_r1', 300, 3700), false);
  await t('driver cannot withdraw from the restaurant balance', wdr(as('drv2'), 'res3', 'wd_x1', 300, 3700), false);
  await t('driver cannot touch the restaurant balance', as('drv2').doc('wallets/res3').set({ bal: 0, op: 'wd', ref: 'wd_d1', at: 9 }), false);
  await t('an account that is also a restaurant cannot withdraw', wdr(as('hyb'), 'hyb', 'wd_h1', 100, 400), false);
  { const b = res.batch(); b.set(res.doc('wd/wr1'), { uid: 'res', amt: 100, to: '09', status: 'pending', at: 8 }); b.set(res.doc('wallets/res'), { bal: 0, op: 'wd', ref: 'wr1', at: 8 }, { merge: true }); await t('restaurant cannot request a withdrawal any more', b.commit(), false); }
  // anciennes demandes de retrait : traitées une seule fois, jamais effacées ; un retrait refusé de restaurant est imputé une seule fois
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('wd/old1').set({ uid: 'res2', amt: 300, to: '09', status: 'pending', at: 1 }); });
  { const b = fin.batch(); b.set(fin.doc('wd/old1'), { status: 'rejected', doneAt: 2, inv: '' }, { merge: true }); b.set(fin.doc('wallets/res2'), { bal: 1200, op: 'adm', ref: 'old1', at: 2 }, { merge: true });
    await t('old withdrawal refused once (money back on the balance)', b.commit(), true); }
  await t('a processed withdrawal cannot be processed again', fin.doc('wd/old1').set({ status: 'done', doneAt: 3 }, { merge: true }), false);
  await t('withdrawal amount cannot be changed', fin.doc('wd/old1').set({ amt: 1 }, { merge: true }), false);
  await t('withdrawal requests cannot be deleted', fin.doc('wd/old1').delete(), false);
  await t('refused withdrawal applied to an invoice', fin.doc('wd/old1').set({ inv: 'i_x_res2' }, { merge: true }), true);
  await t('refused withdrawal cannot be applied twice', fin.doc('wd/old1').set({ inv: 'i_y_res2' }, { merge: true }), false);
  // 1re facture avec commissions en espèces antérieures et retrait refusé repris : montants figés, règlement complet
  { const ID3 = 'i_' + WK + '_res2', b3 = { ...base, rid: 'res2', walC: 0, cashCommC: 0, prevC: 900, prevDueC: 200, wdbackC: 0, netC: 700 };
    const b = fin.batch(); b.set(fin.doc('inv/' + ID3), { ...b3, status: 'pending', pub: false, rev: 1 }); b.set(fin.doc('invlog/' + ID3 + '_1'), { inv: ID3, rev: 1, act: 'gen', from: '', to: 'pending', by: 'fin', at: 1 }); b.set(fin.doc('invprev/res2'), { inv: ID3, prevC: 900, prevDueC: 200, at: 1 });
    await t('first invoice with earlier cash commissions due', b.commit(), true);
    const b2 = fin.batch(); b2.set(fin.doc('inv/' + ID3), { prevDueC: 0, netC: 900, rev: 2 }, { merge: true }); b2.set(fin.doc('invlog/' + ID3 + '_2'), { inv: ID3, rev: 2, act: 'recalc', from: 'pending', to: 'pending', by: 'fin', at: 2 });
    await t('earlier commissions cannot be removed afterwards', b2.commit(), false);
    const bw = fin.batch(); bw.set(fin.doc('inv/' + ID3), { wdbackC: 300, netC: 1000, rev: 2 }, { merge: true }); bw.set(fin.doc('invlog/' + ID3 + '_2'), { inv: ID3, rev: 2, act: 'recalc', from: 'pending', to: 'pending', by: 'fin', at: 2 });
    await t('refused-withdrawal amount cannot be added after creation', bw.commit(), false); }
  // chaque restaurant ne voit que ses propres factures
  await t('a restaurant cannot list all invoices', res.collection('inv').get(), false);
  await t('a restaurant cannot list another restaurant’s invoices', res.collection('inv').where('rid', '==', 'res2').where('pub', '==', true).get(), false);
  await t('a restaurant cannot read invoice history', res.collection('invlog').get(), false);
  // commande annulée : le restaurant ne peut plus la marquer « remise au livreur »
  await t('cancelled order cannot be marked picked by the restaurant', res.doc('orders/cx1').update({ rstatus: 'picked' }), false);
}
// --- équipe Speed Admin : le rôle choisi est enregistré tel quel, historique obligatoire, aucun privilège non autorisé ---
{
  const PR = { region: ['orders', 'drivers', 'restos', 'clients'], finance: ['finance'], dispatch: ['orders'], sales: ['restos', 'drivers'], support: ['support', 'clients', 'orders'], marketing: ['marketing'], audit: ['audit'] };
  const ALL = ['orders', 'drivers', 'restos', 'clients', 'finance', 'settings', 'marketing', 'support', 'audit', 'tech'];
  const permsOf = k => Object.fromEntries(ALL.map(p => [p, PR[k].includes(p)]));
  let T0 = 1000;
  const tw = (db, by, uid, data, opt = {}) => { const at = ++T0, b = db.batch(); b.set(db.doc('admins/' + uid), { ...data, updAt: at }, { merge: true });
    if (!opt.nolog) b.set(db.doc('teamlog/' + uid + '_' + at), { uid, by, at, act: 'x' }); return b.commit(); };
  for (const k of Object.keys(PR)) await t(`owner creates a team member with the role « ${k} »`, tw(boss, 'boss', 'tm_' + k, { role: 'staff', name: k, perms: permsOf(k), preset: k, active: true }), true);
  await t('owner changes a member role (finance → support) and it is saved', tw(boss, 'boss', 'tm_finance', { role: 'staff', perms: permsOf('support'), preset: 'support' }), true);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(), d = (await f.doc('admins/tm_finance').get()).data(); t2('role stored exactly as chosen', d.preset === 'support' && d.perms.support && !d.perms.finance && d.role === 'staff', d);
    const L = await f.collection('teamlog').where('uid', '==', 'tm_finance').get(); t2('every role change kept in the history', L.size === 2, L.size); });
  await tw(boss, 'boss', 'tm_finance', { role: 'staff', perms: permsOf('finance'), preset: 'finance' });
  await t('role change without history line refused', tw(boss, 'boss', 'tm_sales', { role: 'staff', perms: permsOf('region'), preset: 'region' }, { nolog: true }), false);
  await t('history cannot be rewritten', boss.doc('teamlog/tm_region_1001').set({ uid: 'tm_region', by: 'boss', at: 1001, act: 'y' }), false);
  await t('history cannot be deleted', boss.doc('teamlog/tm_region_1001').delete(), false);
  await t('a member can never be made owner from the app', tw(boss, 'boss', 'tm_x', { role: 'owner', perms: {}, active: true }), false);
  await t('a member without role refused', tw(boss, 'boss', 'tm_y', { name: 'x', perms: { orders: true }, active: true }), false);
  await t('unknown right refused', tw(boss, 'boss', 'tm_z', { role: 'staff', perms: { orders: true, superadmin: true }, active: true }), false);
  await t('unknown role preset refused', tw(boss, 'boss', 'tm_z', { role: 'staff', perms: { orders: true }, preset: 'god', active: true }), false);
  await t('a team member cannot change his own role', tw(as('tm_dispatch'), 'tm_dispatch', 'tm_dispatch', { role: 'staff', perms: permsOf('region'), preset: 'region' }), false);
  await t('a team member cannot change another member', tw(as('tm_region'), 'tm_region', 'tm_audit', { role: 'staff', perms: permsOf('finance') }), false);
  await t('a team member cannot create an admin', tw(as('tm_support'), 'tm_support', 'tm_new', { role: 'staff', perms: permsOf('finance'), active: true }), false);
  await t('a team member cannot write the history', as('tm_audit').doc('teamlog/tm_audit_5').set({ uid: 'tm_audit', by: 'tm_audit', at: 5 }), false);
  // le propriétaire garde ses accès
  await t('owner cannot delete himself', boss.doc('admins/boss').delete(), false);
  await t('owner cannot demote himself', boss.doc('admins/boss').set({ role: 'staff' }, { merge: true }), false);
  await t('owner cannot deactivate himself', boss.doc('admins/boss').set({ active: false }, { merge: true }), false);
  await t('owner can update his public name', boss.doc('admins/boss').set({ pub: 'Équipe Speed' }, { merge: true }), true);
  await t('owner keeps full access (prices)', boss.doc('config/tarifs').set({ comm: 10 }, { merge: true }), true);
  await t('owner keeps full access (balances)', boss.doc('wallets/res').get(), true);
  // « owner » écrit sur une autre fiche que celle du propriétaire identifié par son UID : aucun droit
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('admins/fakeowner').set({ role: 'owner', active: true }); });
  await t('fake owner (role owner, other UID): cannot read balances', as('fakeowner').doc('wallets/res').get(), false);
  await t('fake owner: cannot manage the team', tw(as('fakeowner'), 'fakeowner', 'tm_hack2', { role: 'staff', perms: permsOf('finance'), active: true }), false);
  await t('fake owner: cannot change prices', as('fakeowner').doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  // comptes sans rôle ou au rôle inconnu : AUCUN droit (la faille « sans rôle = propriétaire » est fermée)
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/norole').set({ name: 'ancien', active: true }); await f.doc('admins/badrole').set({ role: 'superadmin', active: true, perms: { finance: true } });
    await f.doc('admins/permsnorole').set({ active: true, perms: { finance: true, settings: true } }); });
  for (const [u, lbl] of [['norole', 'without role'], ['badrole', 'with an unknown role'], ['permsnorole', 'with rights but no role']]) {
    await t(`account ${lbl}: cannot read balances`, as(u).doc('wallets/res').get(), false);
    await t(`account ${lbl}: cannot change prices`, as(u).doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
    await t(`account ${lbl}: cannot manage the team`, tw(as(u), u, 'tm_hack', { role: 'staff', perms: permsOf('finance'), active: true }), false);
    await t(`account ${lbl}: cannot give itself the owner role`, as(u).doc('admins/' + u).set({ role: 'owner' }, { merge: true }), false);
  }
  await t('owner assigns a role to an account without role (unblocks it)', tw(boss, 'boss', 'norole', { role: 'staff', perms: permsOf('dispatch'), preset: 'dispatch' }), true);
  await t('…then it gets only that role’s rights', as('norole').collection('orders').limit(1).get(), true);
  await t('…and still no balances', as('norole').doc('wallets/res').get(), false);
  // chaque rôle n'a que ses propres droits
  const can = async (k, name, p, ok) => t(`role « ${k} » ${ok ? 'can' : 'cannot'} ${name}`, p, ok);
  await can('finance', 'read balances', as('tm_finance').doc('wallets/res').get(), true);
  await can('finance', 'edit prices', as('tm_finance').doc('config/tarifs').set({ comm: 99 }, { merge: true }), false);
  await can('dispatch', 'read balances', as('tm_dispatch').doc('wallets/res').get(), false);
  await can('dispatch', 'read orders', as('tm_dispatch').collection('orders').limit(1).get(), true);
  await can('region', 'read balances', as('tm_region').doc('wallets/res').get(), false);
  await can('sales', 'read balances', as('tm_sales').doc('wallets/res').get(), false);
  await can('support', 'record a refund responsibility', as('tm_support').doc('refresp/rp_cx9').set({ oid: 'cx9', amtC: 1, why: 'xxx', inv: '', bearer: 'speed', who: '', by: 'tm_support', at: 1 }), false);
  await can('marketing', 'edit prices', as('tm_marketing').doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  await can('audit', 'read balances', as('tm_audit').doc('wallets/res').get(), true);
  await can('audit', 'change a balance', as('tm_audit').doc('wallets/res').set({ bal: 1, op: 'adm', ref: 'x', at: 1 }), false);
  // modification des droits personnalisés effectivement appliquée
  await tw(boss, 'boss', 'tm_marketing', { role: 'staff', perms: { ...permsOf('marketing'), settings: true }, preset: '' });
  await can('marketing + settings (custom)', 'edit prices (v30: owner only)', as('tm_marketing').doc('config/tarifs').set({ comm: 10 }, { merge: true }), false);
  await tw(boss, 'boss', 'tm_marketing', { role: 'staff', perms: permsOf('marketing'), preset: 'marketing' });
  await can('marketing (right removed again)', 'edit prices', as('tm_marketing').doc('config/tarifs').set({ comm: 10 }, { merge: true }), false);
  // membre désactivé : plus aucun droit
  await tw(boss, 'boss', 'tm_audit', { role: 'staff', active: false, perms: permsOf('audit'), preset: 'audit' });
  await can('audit (deactivated)', 'read balances', as('tm_audit').doc('wallets/res').get(), false);
}
// ---------- Taxi / Repas : 3 niveaux d'autorisation (Speed Admin → flotte → chauffeur → préférence) ----------
{
  const now = Date.now(), o = (id, svc) => ({ cid: 'cli', status: 0, total: 5, km: 1, service: svc, ...(svc === 'food' ? { rstatus: 'ready', sub: 4, fee: 1 } : {}), disp: { pid: id, until: now + 60000 } });
  await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
    await d.doc('private/wfl').set({ role: 'fleet', fleet: { fn: 'W' } }); await d.doc('fleets/wfl').set({ name: 'WF', status: 'approved', vehicles: [] });
    for (const [id, x] of Object.entries({ wtx: { skills: ['taxi', 'food'], pref: ['taxi'] }, wfd: { skills: ['taxi', 'food'], pref: ['food'] }, wboth: { skills: ['taxi', 'food'], pref: ['taxi', 'food'] },
      woff: { skills: ['taxi', 'food'], pref: [] }, wold: { skills: ['taxi', 'food'] }, wsk: { skills: ['taxi'] }, wf1: { skills: ['taxi', 'food'], fleet: 'wfl' }, wf2: { skills: ['taxi', 'food'], fleet: 'wfl' } })) {
      await d.doc('private/' + id).set({ role: 'pro', pro: { fn: id } }); await d.doc('pros/' + id).set({ name: id, status: 'approved', ...x });
      for (const s of ['taxi', 'food']) await d.doc(`orders/w_${id}_${s}`).set(o(id, s));
      for (const s of ['taxi', 'food']) await d.doc(`orders/ws_${id}_${s}`).set({ ...o(id, s), disp: null });
    }
    await d.doc('fleetperm/wfl').set({ svc: ['taxi'] }); await d.doc('fdsvc/wf2').set({ fleet: 'wfl', svc: ['food'] });
  });
  const acc = (id, s) => as(id).doc(`orders/w_${id}_${s}`).update({ status: 1, pid: id, pname: id, pveh: 0 });
  const self = (id, s) => as(id).doc(`orders/ws_${id}_${s}`).update({ disp: { pid: id, until: Date.now() + 60000 }, tried: [] });
  await t('taxi-only driver accepts a taxi', acc('wtx', 'taxi'), true);
  await t('taxi-only driver cannot accept a meal', acc('wtx', 'food'), false);
  await t('meal-only driver accepts a meal', acc('wfd', 'food'), true);
  await t('meal-only driver cannot accept a taxi', acc('wfd', 'taxi'), false);
  await t('driver with both accepts a taxi', acc('wboth', 'taxi'), true);
  await t('driver with both accepts a meal', acc('wboth', 'food'), true);
  await t('both services off: no taxi', acc('woff', 'taxi'), false);
  await t('both services off: no meal', acc('woff', 'food'), false);
  await t('both services off: cannot take a free order', self('woff', 'taxi'), false);
  await t('taxi-only driver cannot take a free meal', self('wtx', 'food'), false);
  await t('taxi-only driver takes a free taxi', self('wtx', 'taxi'), true);
  await t('old account (no preference) keeps taxi', acc('wold', 'taxi'), true);
  await t('old account (no preference) keeps meals', acc('wold', 'food'), true);
  await t('not qualified for meals: refused', acc('wsk', 'food'), false);
  await t('fleet allowed taxi only by Speed: no meal', acc('wf1', 'food'), false);
  await t('fleet allowed taxi only by Speed: taxi ok', acc('wf1', 'taxi'), true);
  await t('fleet gave meals only but Speed did not: refused', acc('wf2', 'food'), false);
  await t('fleet gave meals only: no taxi either', acc('wf2', 'taxi'), false);
  // contournements
  await t('fleet owner cannot change its Speed authorisation', as('wfl').doc('fleetperm/wfl').set({ svc: ['taxi', 'food'] }), false);
  await t('driver cannot write his fleet authorisation', as('wf1').doc('fdsvc/wf1').set({ fleet: 'wfl', svc: ['taxi', 'food'] }), false);
  await t('driver cannot write Speed authorisation', as('wf1').doc('fleetperm/wfl').set({ svc: ['taxi', 'food'] }), false);
  await t('driver cannot add a meal qualification once approved', as('wsk').doc('pros/wsk').update({ skills: ['taxi', 'food'] }), false);
  await t('driver cannot leave the fleet to escape (code required)', as('wf1').doc('pros/wf1').update({ fleet: 'other' }), false);
  await t('driver sets his own preference', as('wboth').doc('pros/wboth').update({ pref: ['food'] }), true);
  await t('driver preference limited to taxi / meals', as('wboth').doc('pros/wboth').update({ pref: ['taxi', 'admin'] }), false);
  await t('driver publishes his working services in his position', as('wboth').doc('pos/wboth').set({ lat: 1, lon: 1, at: 1, on: true, svc: ['food'] }), true);
  await t('position: only taxi / meals as services', as('wboth').doc('pos/wboth').set({ lat: 1, lon: 1, at: 1, on: true, svc: ['x'] }), false);
  await t('fleet owner gives taxi to his driver', as('wfl').doc('fdsvc/wf1').set({ fleet: 'wfl', svc: ['taxi'], at: 1 }), true);
  await t('fleet owner cannot set a driver of another fleet', as('wfl').doc('fdsvc/wtx').set({ fleet: 'wfl', svc: ['taxi'] }), false);
  await t('Speed Admin sets the fleet authorisation', boss.doc('fleetperm/wfl').set({ svc: ['taxi', 'food'], at: 1, by: 'boss' }), true);
  await t('driver reads his fleet authorisation', as('wf1').doc('fleetperm/wfl').get(), true);
  await t('stranger cannot read a fleet authorisation', as('wtx').doc('fleetperm/wfl').get(), false);
  // révocation : la préférence repasse à « taxi » pendant qu'une offre repas est ouverte → l'acceptation est refusée
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('orders/w_wboth_food2').set(o('wboth', 'food')); });
  await t('driver switches to taxi only', as('wboth').doc('pros/wboth').update({ pref: ['taxi'] }), true);
  await t('preference changed during an offer: meal refused at acceptance', as('wboth').doc('orders/w_wboth_food2').update({ status: 1, pid: 'wboth', pname: 'x', pveh: 0 }), false);
  // révocation par Speed : flotte remise en taxi seulement
  await env.withSecurityRulesDisabled(async c => { const d = c.firestore(); await d.doc('fleetperm/wfl').set({ svc: ['taxi'] }); await d.doc('orders/w_wf1_food2').set(o('wf1', 'food')); });
  await t('authorisation revoked: meal refused', as('wf1').doc('orders/w_wf1_food2').update({ status: 1, pid: 'wf1', pname: 'x', pveh: 0 }), false);
  // mission déjà acceptée : jamais interrompue (le chauffeur continue sa course après le changement)
  await t('accepted mission continues after revocation', as('wtx').doc('orders/w_wtx_taxi').update({ status: 2 }), true);
}

// --- fiche véhicule vérifiée (v28) : écrite seulement par Speed Admin, copiée telle quelle par le chauffeur de la course, lue seulement par le client de la course ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/vadm').set({ role: 'staff', active: true, perms: { drivers: true } }); await f.doc('admins/vfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('pros/vd1').set({ name: 'Kamal K', status: 'approved' }); await f.doc('private/vd1').set({ role: 'pro', pro: { fn: 'Kamal', ln: 'K', plate: 'PRIV-1', ph: '0933' } });
    await f.doc('pros/vd2').set({ name: 'Rami R', status: 'approved', fleet: 'vfl', fleetVeh: 'v1' }); await f.doc('pros/vd3').set({ name: 'Nour N', status: 'approved' });
    await f.doc('pros/vdp').set({ name: 'Pending P', status: 'pending' });
    for (const [id, o] of Object.entries({ vo1: { pid: 'vd1', status: 1 }, vo2: { pid: 'vd2', status: 1 }, vo3: { pid: 'vd1', status: 0 }, vo4: { pid: 'vd1', status: 1, service: 'food' }, vo5: { pid: 'vd3', status: 1 }, vo6: { pid: 'vd3', status: 2 }, vo7: { pid: 'vd1', status: 3 }, vo8: { pid: 'vdp', status: 1 } }))
      await f.doc('orders/' + id).set({ cid: 'vcl', service: 'taxi', total: 5, km: 3, ...o }); });
  const vadm = as('vadm'), vfin = as('vfin'), vd1 = as('vd1'), vd2 = as('vd2'), vd3 = as('vd3'), vcl = as('vcl'), vcl2 = as('vcl2'), vfl = as('vfl'), vdp = as('vdp');
  const C1 = { uid: 'vd1', name: 'Kamal K', plate: '12-34567', veh: 0, fv: '', model: 'Kia Rio', color: 'أبيض' }, V1 = { c: C1, by: 'vadm', byn: 'Équipe', at: 1 };
  const C2 = { uid: 'vd2', name: 'Rami R', plate: '45-67890', veh: 0, fv: 'v1', model: 'Hyundai Accent' };
  await t('ATTACK refused: driver creates his own verified card', vd1.doc('vcard/vd1').set({ c: C1, by: 'vd1', at: 1 }), false);
  await t('ATTACK refused: client creates a verified card', vcl.doc('vcard/vd1').set({ c: C1, by: 'vcl', at: 1 }), false);
  await t('ATTACK refused: staff without the drivers right', vfin.doc('vcard/vd1').set({ ...V1, by: 'vfin' }), false);
  await t('ATTACK refused: fleet owner writes the card of its driver', vfl.doc('vcard/vd2').set({ c: C2, by: 'vfl', at: 1 }), false);
  await t('ATTACK refused: card for another driver (uid mismatch)', vadm.doc('vcard/vd3').set(V1), false);
  await t('ATTACK refused: plate too long', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, plate: 'X'.repeat(21) } }), false);
  await t('ATTACK refused: private data in the card (phone)', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, ph: '0933' } }), false);
  await t('ATTACK refused: photo that is not an image', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, av: 'https://evil.example/x.png' } }), false);
  await t('ATTACK refused: card signed by another admin', vadm.doc('vcard/vd1').set({ ...V1, by: 'boss' }), false);
  await t('Speed Admin (drivers right) validates the card', vadm.doc('vcard/vd1').set(V1), true);
  await t('owner validates a fleet driver card (vehicle v1)', boss.doc('vcard/vd2').set({ c: C2, by: 'boss', at: 2 }), true);
  await t('ATTACK refused: driver changes his validated plate', vd1.doc('vcard/vd1').update({ 'c.plate': '99-99999' }), false);
  await t('ATTACK refused: driver deletes his card', vd1.doc('vcard/vd1').delete(), false);
  await t('driver reads his own card', vd1.doc('vcard/vd1').get(), true);
  await t('ATTACK refused: another driver reads the card', vd3.doc('vcard/vd1').get(), false);
  await t('ATTACK refused: client reads the card directly', vcl.doc('vcard/vd1').get(), false);
  await t('ATTACK refused: fleet owner reads the card', vfl.doc('vcard/vd2').get(), false);
  await t('ATTACK refused: client lists the cards', vcl.collection('vcard').get(), false);
  // copie sur la course
  await t('driver of the ride copies his verified card', vd1.doc('ocard/vo1').set({ c: C1 }), true);
  await t('ATTACK refused: copy with a forged plate', vd1.doc('ocard/vo1').set({ c: { ...C1, plate: 'FAKE-1' } }), false);
  await t('ATTACK refused: copy with a forged model', vd1.doc('ocard/vo1').set({ c: { ...C1, model: 'Mercedes' } }), false);
  await t('ATTACK refused: extra field next to the card', vd1.doc('ocard/vo1').set({ c: C1, plate2: 'X' }), false);
  await t('ATTACK refused: card on a ride of another driver', vd1.doc('ocard/vo5').set({ c: C1 }), false);
  await t('ATTACK refused: card on a ride not yet accepted', vd1.doc('ocard/vo3').set({ c: C1 }), false);
  await t('ATTACK refused: card on a finished ride', vd1.doc('ocard/vo7').set({ c: C1 }), false);
  await t('ATTACK refused: card on a food order', vd1.doc('ocard/vo4').set({ c: C1 }), false);
  await t('ATTACK refused: driver without a verified card copies another card', vd3.doc('ocard/vo5').set({ c: C1 }), false);
  await t('ATTACK refused: driver without a card writes one himself', vd3.doc('ocard/vo6').set({ c: { ...C1, uid: 'vd3', name: 'Nour N' } }), false);
  await t('ATTACK refused: driver not approved', vdp.doc('ocard/vo8').set({ c: C1 }), false);
  await t('ATTACK refused: client writes the card of his ride', vcl.doc('ocard/vo1').set({ c: C1 }), false);
  await t('fleet driver copies his card (vehicle still v1)', vd2.doc('ocard/vo2').set({ c: C2 }), true);
  await t('fleet owner assigns another vehicle (v2)', vfl.doc('pros/vd2').update({ fleetVeh: 'v2' }), true);
  await t('ATTACK refused: old card (vehicle v1) after the change to v2', vd2.doc('ocard/vo2').set({ c: C2 }), false);
  // lecture
  await t('client of the ride reads the verified card', vcl.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: another client reads it', vcl2.doc('ocard/vo1').get(), false);
  await t('driver reads the card of his ride', vd1.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: another driver reads it', vd3.doc('ocard/vo1').get(), false);
  await t('ATTACK refused: fleet owner reads it', vfl.doc('ocard/vo2').get(), false);
  await t('ATTACK refused: restaurant reads it', res.doc('ocard/vo1').get(), false);
  await t('ATTACK refused: staff without orders/drivers right reads it', vfin.doc('ocard/vo1').get(), false);
  await t('Speed Admin (drivers right) reads it', vadm.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: client lists all ride cards', vcl.collection('ocard').get(), false);
  await t('ATTACK refused: card of a ride not yet written (other client)', vcl2.doc('ocard/vo3').get(), false);
  await t('private file still closed to the client', vcl.doc('private/vd1').get(), false);
  await t('private file still closed to the fleet owner', vfl.doc('private/vd2').get(), false);
  await t('ATTACK refused: driver deletes the ride card', vd1.doc('ocard/vo1').delete(), false);
  await t('rules marker v28 readable', vcl.doc('rulesv/v28-2026-12-14').get(), true);
  await t('rules marker v27 still readable (order numbers)', vcl.doc('rulesv/v27-2026-12-14').get(), true);
  await t('rules marker v29 readable', vcl.doc('rulesv/v29-2026-12-15').get(), true); await t('rules marker v30 readable', vcl.doc('rulesv/v30-2026-12-17').get(), true);
  await t('unknown rules marker refused', vcl.doc('rulesv/v99').get(), false);
}
// ---------- v30 : chaque commande garde ses commissions ; comptes passés figés ; invitation Fleet ----------
{ let T0 = null, n = 0; await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); T0 = (await f.doc('config/tarifs').get()).data() || null;
    await f.doc('config/tarifs').set({ comm: 20, rcomm: 14, commH: [{ at: 0, v: 10 }, { at: 1000, v: 20 }], rcommH: [{ at: 0, v: null }, { at: 2000, v: 14 }] });
    await f.doc('restos/hr').set({ name: 'H', status: 'approved', comm: 8, commH: [{ at: 0, v: 12 }, { at: 3000, v: 8 }] }); await f.doc('restos/hg').set({ name: 'G', status: 'approved' });
    for (const [id, at, x] of [['ht1', 500, {}], ['ht2', 1500, {}], ['hf1', 2500, { service: 'food', rid: 'hr', sub: 10, fee: 2, total: 12 }], ['hf2', 3500, { service: 'food', rid: 'hr', sub: 10, fee: 2, total: 12 }], ['hf3', 1500, { service: 'food', rid: 'hg', sub: 10, fee: 2, total: 12 }], ['hf4', 2500, { service: 'food', rid: 'hg', sub: 10, fee: 2, total: 12 }]])
      await f.doc('orders/' + id).set({ cid: 'hc', pid: 'drv', status: 2, total: 10, service: 'taxi', createdAt: at, ...x }); });
  const hc = as('hc'), payH = async (oid, amt, sh, fee) => { await env.withSecurityRulesDisabled(c => c.firestore().doc('wallets/hc').set({ bal: 5000, op: 'x', ref: 'x', at: ++n })); const b = hc.batch(); b.set(hc.doc('tx/' + oid), { cid: 'hc', oid, amt, sh, to: Object.keys(sh), fee, c: 10, cl: {}, at: 4 }); b.set(hc.doc('wallets/hc'), { bal: 5000 - amt, op: 'pay', ref: oid, at: 4 }, { merge: true }); b.set(hc.doc('orders/' + oid), { paid: 'wallet' }, { merge: true }); return b.commit(); };
  await t('v30: taxi created before the change pays the old commission (10 %)', payH('ht1', 1000, { drv: 900 }, 100), true);
  await t('v30: taxi created after the change cannot pay the old commission', payH('ht2', 1000, { drv: 900 }, 100), false); await t('v30: … and pays the new one (20 %)', payH('ht2', 1000, { drv: 800 }, 200), true);
  await t('v30: old order of a restaurant: today’s lower rate refused', payH('hf1', 1200, { hr: 920, drv: 160 }, 120), false); await t('v30: … its own old rate accepted (12 %)', payH('hf1', 1200, { hr: 880, drv: 160 }, 160), true);
  await t('v30: new order of this restaurant at its new rate (8 %)', payH('hf2', 1200, { hr: 920, drv: 160 }, 120), true);
  await t('v30: restaurants rate added later: old order keeps the general rate (20 %)', payH('hf3', 1200, { hg: 800, drv: 160 }, 240), true); await t('v30: … next order at the restaurants rate (14 %)', payH('hf4', 1200, { hg: 860, drv: 160 }, 180), true);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); if (T0) await f.doc('config/tarifs').set(T0); else await f.doc('config/tarifs').delete(); await f.doc('admins/hops').set({ role: 'staff', active: true, perms: { orders: true, restos: true } }); await f.doc('orders/hz').set({ cid: 'hc', pid: 'drv', status: 3, total: 10, service: 'taxi', fleet: 'fA' }); await f.doc('orders/hx').set({ cid: 'hc', status: -1, total: 10, service: 'taxi' }); await f.doc('orders/hy').set({ cid: 'hc', pid: 'drv', status: 2, total: 10, service: 'taxi' });
    await f.doc('fleets/hfl').set({ name: 'H', status: 'approved', vehicles: [] }); await f.doc('fsinv/OLDBAD01').set({ fleet: 'hfl', perms: ['accounts'], used: false, usedBy: 'hbad', until: Date.now() + 864e5 }); });
  await t('v30: a restaurant cannot rewrite its commission history', as('hr').doc('restos/hr').update({ commH: [] }), false); await t('v30: nor can the team', as('hops').doc('restos/hr').update({ commH: [] }), false); await t('v30: the owner records the change and its history', boss.doc('restos/hr').update({ comm: 9, commH: [{ at: 0, v: 12 }, { at: 3000, v: 8 }, { at: 4000, v: 9 }] }), true);
  await t('v30: the team cannot reopen a finished order', as('hops').doc('orders/hz').update({ status: 2 }), false); await t('v30: nor move it to another fleet', as('hops').doc('orders/hz').update({ fleet: 'fB' }), false); await t('v30: nor reopen a cancelled order', as('hops').doc('orders/hx').update({ status: 0 }), false);
  await t('v30: the team still annotates or refunds a finished order', as('hops').doc('orders/hz').update({ refund: { amt: 1 } }), true); await t('v30: the team still closes a running order', as('hops').doc('orders/hy').update({ status: 3 }), true);
  await t('v30: fleet invitation cannot be created already assigned', as('hfl').doc('fsinv/BAD00001').set({ fleet: 'hfl', name: 'X', perms: ['accounts'], used: false, usedBy: 'hbad', at: 1, until: Date.now() + 864e5 }), false);
  await t('v30: nobody joins without really consuming the invitation', as('hbad').doc('fstaff/hbad').set({ fleet: 'hfl', perms: ['accounts'], name: 'X', code: 'OLDBAD01', at: 1 }), false);
  // les données d'argent et de personnel d'une flotte restent fermées à une AUTRE flotte, même avec tous les droits
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('fleets/hf2').set({ name: 'H2', status: 'approved', vehicles: [] }); await f.doc('private/hf2').set({ role: 'fleet' }); await f.doc('fstaff/hf2s').set({ fleet: 'hf2', perms: ['drivers', 'map', 'vehicles', 'accounts'] }); await f.doc('fstaff/hf1s').set({ fleet: 'hfl', perms: ['accounts'] });
    await f.doc('orders/hq').set({ cid: 'hc', pid: 'hd', status: 3, total: 9, service: 'taxi', fleet: 'hfl' }); await f.doc('cashset/hq').set({ who: 'hd', kind: 'd', amt: 5, at: 1 }); await f.doc('wallets/hd').set({ bal: 5, op: 'x', ref: 'x', at: 1 }); await f.doc('stmts/hq').set({ uid: 'hd', role: 'pro', lines: [] }); await f.doc('tx/hq').set({ cid: 'hc', to: ['hd'], sh: { hd: 1 }, cl: {} }); await f.doc('fleetlog/hq').set({ fleet: 'hfl', a: 'exp-add', d: '50', by: 'hfl', at: 1 }); await f.doc('refresp/hq').set({ who: 'hd', amtC: 100, bearer: 'driver' }); });
  for (const [n2, u] of [['owner', 'hf2'], ['employee', 'hf2s']]) for (const d of ['fleets/hfl', 'orders/hq', 'cashset/hq', 'wallets/hd', 'stmts/hq', 'tx/hq', 'fleetlog/hq', 'refresp/hq', 'fstaff/hf1s']) await t(`v30: another fleet (${n2}) cannot read ${d.split('/')[0]}`, as(u).doc(d).get(), false); }
// ---------- contrats électroniques (v29) ----------
{ const W = f => env.withSecurityRulesDisabled(c => f(c.firestore())), Q = (db, c, u) => db.collection(c).where('uid', '==', u).get();
  await W(async d => {
    await d.doc('admins/kd').set({ role: 'staff', active: true, perms: { drivers: true } }); await d.doc('admins/kr').set({ role: 'staff', active: true, perms: { restos: true } });
    await d.doc('admins/kc').set({ role: 'staff', active: true, perms: { contracts: true } }); await d.doc('admins/ks').set({ role: 'staff', active: true, perms: { settings: true } });
    await d.doc('private/kres').set({ role: 'resto', resto: { fn: 'S' } }); await d.doc('private/kflt').set({ role: 'fleet', fleet: { fn: 'N' } }); await d.doc('private/kdrv').set({ role: 'pro', pro: { fn: 'K' } });
    for (const x of ['kres', 'kres2']) await d.doc('restos/' + x).set({ name: 'R', phone: '1', owner: 'S', status: 'pending', open: false }); await d.doc('restos/kold').set({ name: 'O', phone: '1', owner: 'S', status: 'approved', open: true, comm: 9 });
    await d.doc('fleets/kflt').set({ name: 'F', status: 'pending' }); for (const x of ['kdrv', 'kdrv2']) await d.doc('pros/' + x).set({ name: 'K', status: 'pending', skills: ['food'], veh: 1 });
    await d.doc('pros/kspro').set({ name: 'P', status: 'pending', kind: 'spro', skills: ['plumb'] }); await d.doc('pros/kfake').set({ name: 'P', status: 'pending', kind: 'spro', skills: ['taxi'] }); await d.doc('pros/kact').set({ name: 'A', status: 'approved', skills: ['food'] });
    await d.doc('contracts/kc1').set({ uid: 'kres', st: 'sent', body: 'x', comm: 12 }); await d.doc('contracts/kc2').set({ uid: 'kres', st: 'signed', body: 'x' }); await d.doc('ctrsig/kc2').set({ uid: 'kres', path: 'M1 1' });
    await d.doc('ctpl/resto').set({ v: 1 }); await d.doc('ctrlog/l1').set({ uid: 'kres', op: 'x' }); await d.doc('ctrcnt/n').set({ n: 1 }); });
  const K = Object.fromEntries(['kres', 'kflt', 'kdrv', 'kdrv2', 'kspro', 'kfake', 'kact', 'kold', 'kd', 'kr', 'kc', 'ks'].map(x => [x, as(x)])), pic = { img: 'data:image/jpeg;base64,AAAA', at: 1 };
  // interrupteur absent : comme avant
  await t('contracts off: team approves a driver directly, as before', K.kd.doc('pros/kdrv2').update({ status: 'approved' }), true);
  await t('contracts off: team approves a restaurant directly, as before', K.kr.doc('restos/kres2').update({ status: 'approved' }), true);
  await t('staff « settings » cannot switch contracts on or off', K.ks.doc('config/contracts').set({ on: true }), false);
  await t('partner cannot switch contracts on or off', K.kres.doc('config/contracts').set({ on: false }), false);
  await t('owner switches contracts on', boss.doc('config/contracts').set({ on: true }), true);
  await t('staff « settings » still edits the other settings', K.ks.doc('config/ktest').set({ a: 1 }), true);
  // allumé : personne n'active un nouveau compte depuis une appli
  for (const [n, db] of [['partner', K.kres], ['staff', K.kr], ['owner', boss]]) await t(`ATTACK refused: ${n} activates a pending restaurant without a signed contract`, db.doc('restos/kres').update({ status: 'approved' }), false);
  for (const [n, db] of [['driver', K.kdrv], ['staff', K.kd], ['owner', boss]]) await t(`ATTACK refused: ${n} activates a pending driver without a signed contract`, db.doc('pros/kdrv').update({ status: 'approved' }), false);
  for (const [n, db] of [['fleet', K.kflt], ['staff', K.kd]]) await t(`ATTACK refused: ${n} activates a pending fleet without a signed contract`, db.doc('fleets/kflt').update({ status: 'approved' }), false);
  await t('ATTACK refused: pending → suspended → approved shortcut', K.kd.doc('pros/kdrv').update({ status: 'suspended' }), false);
  await t('ATTACK refused: driver disguised as Speed Pro', K.kdrv.doc('pros/kdrv').update({ kind: 'spro' }), false);
  await t('ATTACK refused: « Speed Pro » with taxi approved without a contract', K.kd.doc('pros/kfake').update({ status: 'approved' }), false);
  await t('Speed Pro trades: approved as before', K.kd.doc('pros/kspro').update({ status: 'approved' }), true);
  await t('team can still refuse', K.kr.doc('restos/kres2').update({ status: 'rejected', open: false }), true);
  // comptes déjà actifs : rien ne change
  await t('active driver: suspended…', K.kd.doc('pros/kact').update({ status: 'suspended' }), true); await t('…then reactivated, as before', K.kd.doc('pros/kact').update({ status: 'approved' }), true);
  await t('active driver still saves his profile', K.kact.doc('pros/kact').update({ online: true, seen: 5 }), true);
  await t('active restaurant still saves its menu', K.kold.doc('restos/kold').update({ menu: [], open: false }), true);
  await t('team still edits an active restaurant (commission field unchanged by this feature)', K.kr.doc('restos/kold').update({ cat: 'grill' }), true);
  await t('v30: team cannot change a restaurant commission', K.kr.doc('restos/kold').update({ comm: 10 }), false);
  await t('v30: the owner changes a restaurant commission', boss.doc('restos/kold').update({ comm: 10 }), true);
  await t('pending driver still saves his profile', K.kdrv.doc('pros/kdrv').update({ seen: 5 }), true);
  // documents
  await t('restaurant sends a document', K.kres.doc('pdocs/kres/f/lic').set(pic), true); await t('fleet sends a document', K.kflt.doc('pdocs/kflt/f/vehs').set(pic), true);
  await t('unknown document kind refused', K.kres.doc('pdocs/kres/f/virus').set(pic), false); await t('not an image refused', K.kres.doc('pdocs/kres/f/id').set({ img: 'javascript:x', at: 1 }), false);
  await t('nobody sends a document for someone else', K.kflt.doc('pdocs/kres/f/id').set(pic), false); await t('another partner cannot read the documents', K.kflt.doc('pdocs/kres/f/lic').get(), false);
  await t('staff « restos » reads restaurant documents', K.kr.doc('pdocs/kres/f/lic').get(), true); await t('staff « restos » cannot read fleet documents', K.kr.doc('pdocs/kflt/f/vehs').get(), false); await t('staff « drivers » cannot read restaurant documents', K.kd.doc('pdocs/kres/f/lic').get(), false);
  await W(d => d.doc('onb/kres').set({ uid: 'kres', st: 'review' })); await W(d => d.doc('onb/kdrv').set({ uid: 'kdrv', st: 'docsok' }));
  await t('documents locked once submitted', K.kres.doc('pdocs/kres/f/lic').set(pic), false); await t('driver photos locked once approved', K.kdrv.doc('ids/kdrv/photos/id').set(pic), false);
  await W(d => d.doc('onb/kres').update({ st: 'more' })); await t('documents open again when completion is requested', K.kres.doc('pdocs/kres/f/lic').set(pic), true);
  // compte actif : seul le document demandé par l'équipe se rouvre ; contrat terminé : plus de réactivation directe
  await W(async d => { await d.doc('onb/kold').set({ uid: 'kold', st: 'active', rst: 'open', redo: ['lic'] }); await d.doc('private/kold').set({ role: 'resto', resto: { fn: 'O' } }); await d.doc('onb/kact').set({ uid: 'kact', st: 'active', rst: 'open', redo: ['reg'] }); });
  await t('active restaurant: requested document can be replaced', K.kold.doc('pdocs/kold/f/lic').set(pic), true); await t('active restaurant: no other document', K.kold.doc('pdocs/kold/f/id').set(pic), false);
  await t('active driver: requested document can be replaced', K.kact.doc('ids/kact/photos/reg').set(pic), true); await t('active driver: no other document', K.kact.doc('ids/kact/photos/lic').set(pic), false);
  await W(d => d.doc('onb/kold').update({ rst: 'review' })); await t('locked again once sent', K.kold.doc('pdocs/kold/f/lic').set(pic), false);
  await W(async d => { await d.doc('onb/kold').set({ uid: 'kold', st: 'ended', re: true }); await d.doc('restos/kold').update({ status: 'suspended' }); await d.doc('ctrend/e1').set({ uid: 'kold', why: 'x' }); });
  for (const [n, db] of [['partner', K.kold], ['staff', K.kr], ['owner', boss]]) await t(`ATTACK refused: ${n} reactivates after the contract ended`, db.doc('restos/kold').update({ status: 'approved' }), false);
  await t('partner reads the decision that ended his contract', K.kold.doc('ctrend/e1').get(), true); await t('another partner cannot', K.kres.doc('ctrend/e1').get(), false); await t('nobody rewrites or deletes it', boss.doc('ctrend/e1').delete(), false);
  // dossier, contrats, signatures : lecture limitée, aucune écriture (propriétaire compris)
  for (const c of ['onb/kres', 'contracts/kc1', 'contracts/kc2', 'ctrsig/kc2', 'ctpl/resto', 'ctrlog/l1', 'ctrcnt/n']) for (const [n, db] of [['partner', K.kres], ['owner', boss]]) {
    await t(`ATTACK refused: ${n} modifies ${c}`, db.doc(c).set({ st: 'signed', uid: 'kres' }, { merge: true }), false); await t(`ATTACK refused: ${n} deletes ${c}`, db.doc(c).delete(), false); }
  await t('ATTACK refused: partner invents a signature', K.kres.doc('ctrsig/kc1').set({ uid: 'kres' }), false); await t('ATTACK refused: partner invents a contract', K.kres.doc('contracts/new').set({ uid: 'kres', st: 'signed' }), false);
  await t('partner lists his own contracts', Q(K.kres, 'contracts', 'kres'), true); await t('partner reads his signature', K.kres.doc('ctrsig/kc2').get(), true); await t('partner reads his file', K.kres.doc('onb/kres').get(), true);
  await t('another partner cannot list them', Q(K.kflt, 'contracts', 'kres'), false); await t('another partner cannot read a signature', K.kflt.doc('ctrsig/kc2').get(), false); await t('another partner cannot read the file', K.kflt.doc('onb/kres').get(), false);
  await t('partner cannot list everything', K.kres.collection('contracts').get(), false); await t('partner cannot read templates or the journal', K.kres.doc('ctpl/resto').get(), false); await t('partner cannot read the journal', K.kres.doc('ctrlog/l1').get(), false);
  await t('staff « contracts » reads contracts', K.kc.collection('contracts').get(), true); await t('staff « drivers » cannot read contracts', K.kd.collection('contracts').get(), false);
  // seul le serveur (compte de service) active : le compte fonctionne ensuite normalement
  await W(d => d.doc('restos/kres').update({ status: 'approved' })); await t('activated by the server: the restaurant opens', K.kres.doc('restos/kres').update({ open: true }), true);
  await W(d => d.doc('config/contracts').delete()); }
// rules.html, surveillance et vérification lisent le marqueur de version le plus récent (« v == 'x' » ou « v in [...] »)
{ const R = readFileSync('../firestore.rules', 'utf8'), H = readFileSync('../rules.html', 'utf8'), M = readFileSync('../scripts/monitor.py', 'utf8');
  const L = (/match \/rulesv\/\{v\}\s*\{\s*allow get: if v (?:==|in) ([^;]+);/.exec(R) || [])[1] || '', last = ((L.match(/'[^']+'/g) || []).pop() || '').slice(1, -1);
  t2('rules marker found in firestore.rules', /^v\d+-\d{4}-\d{2}-\d{2}$/.test(last), last);
  t2('rules.html reads the newest marker (list or single)', H.includes("allow get: if v (?:==|in) ([^;]+);/.exec(x)") && H.includes('L[L.length - 1]'), 'rules.html');
  t2('monitor reads the newest marker', M.includes('allow get: if v (?:==|in) ([^;]+);') && M.includes('[-1]'), 'monitor.py');
  t2('admin checks the newest marker', readFileSync('../js/admin.js', 'utf8').includes(`st.get('rulesv', '${last}')`), last); }
console.log(`\n${pass} OK, ${fail} FAIL`);
await env.cleanup();
process.exit(fail ? 1 : 0);
