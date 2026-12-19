// Règlement hebdomadaire des chauffeurs, contre l'émulateur Firebase avec les VRAIES règles (données fictives, aucun virement) :
// droits séparés, jamais deux paiements (double appui, deux employés, coupure), solde et dette justes, anciennes demandes, compte Sham Cash, flotte.
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import 'firebase/compat/app'; import 'firebase/compat/firestore';
import { runDrivers, resetMem } from '../workers/invoices/drivers.js';
import { weekStart, dsId, DAY } from '../js/drvcalc.js';
const PJ = 'speed-drv', env = await initializeTestEnvironment({ projectId: PJ, firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
await env.clearFirestore();
let pass = 0, fail = 0; const say = (n, ok, x) => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x ?? '').slice(0, 400)); };
async function t(n, p, ok) { try { await (ok ? assertSucceeds(p) : assertFails(p)); say(n, true); } catch (e) { say(n, false, e.message.split('\n')[0]); } }
const as = u => env.authenticatedContext(u, { email: u + '@x.y' }).firestore(), raw = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
const rd = async p => { let d; await raw(async f => { d = (await f.doc(p).get()).data(); }); return d; };
const NOW = Date.now(), W1 = weekStart(NOW) - 7 * DAY, W2 = W1 + 7 * DAY, ID = dsId(W1, 'drv'), ID2 = dsId(W1, 'drv2'), FP = 'a'.repeat(64);
await raw(async f => {
  const S = { 'admins/boss': { role: 'owner', active: true }, 'admins/ok': { role: 'staff', active: true, perms: { setok: true } }, 'admins/pay': { role: 'staff', active: true, perms: { setpay: true } }, 'admins/fin': { role: 'staff', active: true, perms: { finance: true } }, 'admins/aud': { role: 'staff', active: true, perms: { audit: true } }, 'admins/off': { role: 'staff', active: false, perms: { setpay: true, setok: true } },
    'config/tarifs': { comm: 20 }, 'config/dset': { on: true }, 'private/drv': { role: 'pro', pro: { fn: 'K' } }, 'private/drv2': { role: 'pro', pro: { fn: 'L' } },
    'pros/drv': { name: 'Karim', status: 'approved', fleet: 'fl' }, 'pros/drv2': { name: 'Lina', status: 'approved' }, 'fleets/fl': { name: 'Flotte', status: 'approved' }, 'fstaff/fa': { fleet: 'fl', perms: ['accounts'] }, 'fstaff/fd': { fleet: 'fl', perms: ['drivers'] },
    'wallets/drv': { bal: 5000, op: 'claim', ref: 'x', at: 1 }, 'wallets/drv2': { bal: 1000, op: 'claim', ref: 'x', at: 1 },
    'orders/a1': { pid: 'drv', status: 3, service: 'taxi', total: 25, createdAt: W1 + DAY, doneAt: W1 + DAY, paid: 'wallet', no: '1', fleet: 'fl' }, 'tx/a1': { oid: 'a1', cid: 'c', to: ['drv'], sh: { drv: 2000 }, cl: { drv: true }, at: 1 },
    'orders/a2': { pid: 'drv', status: 3, service: 'food', rid: 'r', sub: 10, fee: 5, total: 15, createdAt: W1 + DAY, doneAt: W1 + DAY + 5, no: '2', fleet: 'fl' },
    'orders/b1': { pid: 'drv2', status: 3, service: 'taxi', total: 12.5, createdAt: W1 + DAY, doneAt: W1 + DAY, paid: 'wallet', no: '3' }, 'tx/b1': { oid: 'b1', cid: 'c', to: ['drv2'], sh: { drv2: 1000 }, cl: { drv2: true }, at: 1 },
    'wd/old': { uid: 'drv', amt: 700, to: '0933', status: 'pending', at: 3 }, 'wd/own': { uid: 'drv3', amt: 100, to: '09', status: 'pending', at: 3 },
    'dsgen/state': { cur: W1, curId: '', fin: W1 - 7 * DAY, stage: 'd', fcur: '', scan: false, made: 0, sumC: 0, at: 1 } };
  for (const [p, d] of Object.entries(S)) await f.doc(p).set(d);
});
// ---------- création par le serveur, vrai accès REST ----------
const ENV = { EMU: '1', FS_BASE: `http://127.0.0.1:8080/v1/projects/${PJ}/databases/(default)/documents`, PROJECT: PJ };
const go = async now => { for (let i = 0; i < 60; i++) { resetMem(); const r = await runDrivers(ENV, { now, force: true, notify: async () => 0 }); if (r.idle) return; } throw new Error('boucle'); };
await go(W2 + 5 * 36e5); await go(W2 + 5 * 36e5);
let s = await rd('dset/' + ID); say('server creates the settlement through the real REST API: 50.00 − 1.00 debt + 7.00 old request', s && s.shareC === 5000 && s.offC === 100 && s.wdC === 700 && s.payC === 5600 && s.svc.taxi.n === 1 && s.svc.food.n === 1, s);
say('balances untouched by the server', (await rd('wallets/drv')).bal === 5000 && (await rd('wd/old')).status === 'pending' && (await rd('wd/old')).set === ID);
const boss = as('boss'), ok = as('ok'), pay = as('pay'), fin = as('fin'), aud = as('aud'), drv = as('drv'), drv2 = as('drv2'), off = as('off');
// ---------- lecture ----------
await t('driver reads his settlement before it is paid', drv.doc('dset/' + ID).get(), true); await t('another driver cannot', drv2.doc('dset/' + ID).get(), false);
await t('driver list of his own settlements', drv.collection('dset').where('uid', '==', 'drv').get(), true); await t('whole list refused to a driver', drv.collection('dset').get(), false);
await t('fleet owner cannot read the settlement itself (bank account)', as('fl').doc('dset/' + ID).get(), false); await t('fleet owner reads the summary of his own rides', as('fl').doc(`dsfl/${ID}_fl`).get(), true);
await t('fleet employee with “accounts” reads the summary', as('fa').doc(`dsfl/${ID}_fl`).get(), true); await t('fleet employee without it cannot', as('fd').doc(`dsfl/${ID}_fl`).get(), false); await t('another fleet cannot', as('fx').doc(`dsfl/${ID}_fl`).get(), false);
for (const [n, d] of [['approver', ok], ['payer', pay], ['finance', fin], ['auditor', aud]]) await t(n + ' reads settlements', d.doc('dset/' + ID).get(), true); await t('disabled employee reads nothing', off.doc('dset/' + ID).get(), false);
// ---------- compte Sham Cash ----------
const acc = (db, u, n, a, name = 'Karim A', x = {}) => { const b = db.batch(), at = Date.now(); b.set(db.doc('payacc/' + u), { acc: a, name, n, at, ...x }); b.set(db.doc(`payacclog/${u}_${n}`), { uid: u, n, acc: a, name, at }); return b.commit(); };
await t('driver saves his Sham Cash account', acc(drv, 'drv', 1, 'abc123def456'), true); await t('account change keeps its history (number must follow)', acc(drv, 'drv', 5, 'zzz999zzz'), false);
await t('history is compulsory', drv.doc('payacc/drv').set({ acc: 'zzz999zzz', name: 'Karim', n: 2, at: Date.now() }), false); await t('invalid account refused', acc(drv, 'drv', 2, '<x>'), false);
await t('another person cannot change it', acc(drv2, 'drv', 2, 'thief12345'), false); await t('not even the owner of Speed', acc(boss, 'drv', 2, 'thief12345'), false); await t('account hidden from the fleet', as('fl').doc('payacc/drv').get(), false); await t('account hidden from other drivers', drv2.doc('payacc/drv').get(), false); await t('payer reads the account', pay.doc('payacc/drv').get(), true);
await t('a client without a driver account cannot create one', acc(as('cli'), 'cli', 1, 'abc123def456'), false);
// ---------- étapes ----------
const PT = { acc: 'abc123def456', name: 'Karim A', at: 1 };
const step = (db, me, id, upd, o = {}) => { const b = db.batch(), from = o.from || 'pending', rev = o.rev || 2; b.set(db.doc('dset/' + id), { ...upd, rev, upd: 1 }, { merge: true }); if (!o.nolog) b.set(db.doc(`dsetlog/${id}_${rev}`), { set: id, rev, act: 'x', from, to: upd.status || from, by: o.by || me, byName: me, at: Date.now(), payC: upd.payC ?? (o.payC ?? 5600), ...(o.log || {}) }); (o.ops || []).forEach(([p, d]) => b.set(db.doc(p), d, { merge: true })); return b.commit(); };
const appr = (me, pt = PT) => ({ status: 'validated', payTo: pt, okBy: me, okByName: me, okAt: 1 });
await t('driver cannot approve his settlement', step(drv, 'drv', ID, appr('drv')), false); await t('“finance” alone cannot approve', step(fin, 'fin', ID, appr('fin')), false); await t('payer cannot approve', step(pay, 'pay', ID, appr('pay')), false); await t('auditor cannot approve', step(aud, 'aud', ID, appr('aud')), false);
await t('approval needs a log line', step(ok, 'ok', ID, appr('ok'), { nolog: true }), false); await t('log signed by someone else refused', step(ok, 'ok', ID, appr('ok'), { by: 'boss' }), false);
await t('approval with another bank account refused', step(ok, 'ok', ID, appr('ok', { ...PT, acc: 'other123456' })), false); await t('amount changed during approval refused', step(ok, 'ok', ID, { ...appr('ok'), payC: 9999 }), false);
const adj = [{ amtC: 200, why: 'prime', by: 'ok', at: 1 }]; await t('balance share can never be changed', step(ok, 'ok', ID, { shareC: 9000, payC: 9600 }), false); await t('wrong total refused', step(ok, 'ok', ID, { adj, adjC: 200, payC: 6000 }), false);
await t('adjustment with a reason', step(ok, 'ok', ID, { adj, adjC: 200, payC: 5800 }), true); await t('approval', step(ok, 'ok', ID, appr('ok'), { rev: 3, payC: 5800 }), true); await t('second approval on an old screen refused', step(ok, 'ok', ID, appr('ok'), { rev: 3, payC: 5800 }), false);
await t('amounts frozen once approved', step(ok, 'ok', ID, { adj: [], adjC: 0, payC: 5600 }, { from: 'validated', rev: 4 }), false);
// ---------- paiement ----------
const PAY = (me, id, o = {}) => { const ref = o.ref || 'SC-778899', rk = o.rk || ref.toLowerCase().replace(/[^a-z0-9]/g, ''), now = Date.now(), A = { payC: 5800, shareC: 5000, offC: 100, bal: 0, uid: 'drv', wds: ['old'], fls: ['fl'], rev: 4, ...o }, skip = o.skip || [];
  return [{ status: 'paid', ouid: '', paidC: o.paidC ?? A.payC, payAt: now, payRec: now, payMode: o.mode || 'sham', payRef: ref, payBy: me, payByName: me, fp: FP, ntf: 1 }, { from: 'validated', rev: A.rev, payC: A.payC, log: { rk, ref }, ops: [
    ['wallets/' + A.uid, { bal: A.bal, op: 'dset', ref: id, at: now }], ...(A.offC ? [['cashset/dst_' + id, { who: A.uid, kind: 'd', name: 'Karim', amt: A.offC / 100, ref: 'no', st: 'settlement', set: id, by: me, byName: me, at: now }]] : []),
    ['dsref/' + rk, { set: id, ref, by: me, at: now }], ...A.wds.map(w => ['wd/' + w, { status: 'done', doneAt: now, by: me }]), ...A.fls.map(f => [`dsfl/${id}_${f}`, { st: 'paid', payAt: now }])].filter(([p]) => !skip.some(k => p.startsWith(k))) }]; };
const doPay = (db, me, id = ID, o = {}) => { const [u, x] = PAY(me, id, o); return step(db, me, id, u, x); };
await t('approver cannot pay', doPay(ok, 'ok'), false); await t('“finance” alone cannot pay', doPay(fin, 'fin'), false); await t('driver cannot pay himself', doPay(drv, 'drv'), false); await t('disabled employee cannot pay', doPay(off, 'off'), false);
for (const [n, o] of [['without lowering the balance', { skip: ['wallets'] }], ['with a wrong new balance', { bal: 100 }], ['without recording the deducted debt', { skip: ['cashset'] }], ['with another deducted amount', { offC: 50 }], ['leaving the old withdrawal request open', { skip: ['wd'] }], ['without the transfer number registered', { skip: ['dsref'] }], ['with another paid amount', { paidC: 1 }], ['with an empty transfer number', { ref: '1', rk: '1' }]]) await t('payment refused ' + n, doPay(pay, 'pay', ID, o), false);
await t('old request cannot be paid separately', boss.doc('wd/old').set({ status: 'done', doneAt: 1 }, { merge: true }), false);
{ const b = boss.batch(); b.set(boss.doc('wd/old'), { status: 'rejected', doneAt: 1 }, { merge: true }); b.set(boss.doc('wallets/drv'), { bal: 5700, op: 'adm', ref: 'old', at: 1 }, { merge: true }); await t('nor refused and put back on the balance', b.commit(), false); }
await t('deducted debt cannot be recorded alone', pay.doc('cashset/dst_' + ID).set({ who: 'drv', kind: 'd', name: 'K', amt: 1, ref: '', st: 'settlement', set: ID, by: 'pay', byName: 'p', at: 1 }), false);
await t('finance cannot use that reserved number', fin.doc('cashset/dst_' + ID).set({ who: 'drv', kind: 'd', amt: 1, by: 'fin' }), false);
{ const R = await Promise.allSettled([doPay(pay, 'pay'), doPay(pay, 'pay'), doPay(boss, 'boss'), doPay(pay, 'pay', ID, { ref: 'SC-000111' })]); say('double click + two employees at the same moment: exactly one payment', R.filter(r => r.status === 'fulfilled').length === 1, R.map(r => r.status)); }
say('balance 0.00, debt 1.00 recorded once, old request paid once', (await rd('wallets/drv')).bal === 0 && (await rd('cashset/dst_' + ID)).amt === 1 && (await rd('wd/old')).status === 'done' && (await rd('dset/' + ID)).status === 'paid');
await t('sent again after a network cut: refused', doPay(pay, 'pay'), false); await t('paid settlement cannot be reopened, even by the owner', step(boss, 'boss', ID, { status: 'pending' }, { from: 'paid', rev: 5, payC: 5800 }), false); await t('nor deleted', boss.doc('dset/' + ID).delete(), false);
await t('history cannot be changed', boss.doc(`dsetlog/${ID}_4`).set({ act: 'z' }, { merge: true }), false); await t('nor deleted', boss.doc(`dsetlog/${ID}_4`).delete(), false);
await t('the deducted debt cannot be reversed alone', fin.doc('cashset/rv_dst_' + ID).set({ orig: 'dst_' + ID, who: 'drv', kind: 'd', amt: -1, why: 'test', by: 'fin' }), false);
// même n° de virement pour un autre chauffeur ; puis espèces
await t('cash settlement: approval without Sham Cash account', step(ok, 'ok', ID2, appr('ok', null), { payC: 1000 }), true);
const o2 = { uid: 'drv2', payC: 1000, shareC: 1000, offC: 0, wds: [], fls: [], rev: 3 };
await t('Sham Cash payment without a saved account refused', doPay(pay, 'pay', ID2, { ...o2, ref: 'SC-555' }), false); await t('same transfer number used twice refused', doPay(pay, 'pay', ID2, { ...o2, mode: 'sham' }), false);
{ const [u, x] = PAY('pay', ID2, { ...o2, mode: 'cash', ref: 'recu 12', skip: ['dsref'] }); await t('cash payment with a receipt number', step(pay, 'pay', ID2, u, x), true); }
// ---------- paiement confirmé par erreur : serveur seulement, double validation ----------
const { revert } = await import('../workers/invoices/revert.js'); globalThis.__SPEED_OWNER = 'boss';
await raw(async f => { await f.doc('admins/ok2').set({ role: 'staff', active: true, name: 'Ok2', perms: { setok: true } }); });
const call = (me, b) => revert(ENV, { me, now: Date.now() }, '', b), orig = JSON.stringify(await rd('dset/' + ID)), REF = (await rd('dset/' + ID)).payRef, RK = REF.toLowerCase().replace(/[^a-z0-9]/g, ''), PB = (await rd('dset/' + ID)).payBy;
await t('nobody writes a correction directly, not even the owner', boss.doc('dsrev/x').set({ set: ID, st: 'ask' }), false);
const rq = await call('ok', { op: 'ask', set: ID, why: 'virement jamais parti' }); say('correction requested', rq[0] === 200, rq); await t('team reads the request', pay.doc('dsrev/' + rq[1].id).get(), true); await t('driver and fleet do not', drv.doc('dsrev/' + rq[1].id).get(), false);
await t('request cannot be approved by writing in the database', pay.doc('dsrev/' + rq[1].id).set({ st: 'ok' }, { merge: true }), false); say('requester cannot approve', (await call('ok', { op: 'ok', id: rq[1].id }))[0] === 403); say('the person who paid cannot approve', (await call(PB, { op: 'ok', id: rq[1].id }))[0] === 403);
{ const R = await Promise.all([call('ok2', { op: 'ok', id: rq[1].id }), call('ok2', { op: 'ok', id: rq[1].id }), call('ok2', { op: 'ok', id: rq[1].id })]); say('real REST API, three approvals at the same moment: one only', R.filter(r => r[0] === 200).length === 1, R); }
const R1 = ID + '_r1', r1 = await rd('dset/' + R1); say('balance and debt back, old request waiting again, original identical', (await rd('wallets/drv')).bal === 5000 && (await rd('cashset/rv_dst_' + ID)).amt === -1 && (await rd('wd/old')).status === 'pending' && (await rd('wd/old')).set === R1 && r1.payC === 5800 && JSON.stringify(await rd('dset/' + ID)) === orig, r1);
await t('original still cannot be changed or deleted', boss.doc('dset/' + ID).delete(), false); await t('new statement: approval', step(ok, 'ok', R1, appr('ok'), { payC: 5800 }), true);
const oR = { rev: 3, ref: REF, rk: RK }; { const [u, x] = PAY('pay', R1, oR); x.ops = x.ops.map(([p, d]) => p.startsWith('dsref/') ? [p, { ...d, void: false }] : [p, d]); await t('new statement: paid, the number entered by mistake can be used', step(pay, 'pay', R1, u, x), true); }
say('balance 0.00 again, paid once', (await rd('wallets/drv')).bal === 0 && (await rd('dset/' + R1)).status === 'paid' && (await rd('dsref/' + RK)).set === R1);
// ---------- bénéficiaire : accord de la flotte ET du chauffeur ----------
const pye = (db, me, st, n, fleet = 'fl', u = 'drv') => { const b = db.batch(), x = { fleet, st, by: me, at: Date.now(), n }; b.set(db.doc('dpayee/' + u), x); b.set(db.doc(`dpayeelog/${u}_${n}`), { uid: u, ...x }); return b.commit(); }, fl = as('fl');
await t('driver cannot name a fleet that asked nothing', pye(drv, 'drv', 'ok', 1), false); await t('fleet cannot decide for the driver', pye(fl, 'fl', 'ok', 1), false); await t('fleet cannot ask for a driver of another fleet', pye(fl, 'fl', 'ask', 1, 'fl', 'drv2'), false); await t('employee of the fleet cannot ask', pye(as('fa'), 'fa', 'ask', 1), false);
await t('fleet asks', pye(fl, 'fl', 'ask', 1), true); await t('another driver cannot accept', pye(drv2, 'drv2', 'ok', 2), false); await t('history is compulsory', drv.doc('dpayee/drv').set({ fleet: 'fl', st: 'ok', by: 'drv', at: Date.now(), n: 2 }), false); await t('driver accepts', pye(drv, 'drv', 'ok', 2), true);
await t('fleet owner saves the Sham Cash account of the fleet', acc(fl, 'fl', 1, 'fleet123456', 'Flotte A'), true);
const ID3 = 'd_1_drvp'; const mk = x => raw(f => f.doc('dset/' + ID3).set({ uid: 'drv', ouid: 'drv', payee: 'fl', status: 'pending', rev: 1, shareC: 0, promoC: 300, offC: 0, wdC: 0, adj: [], adjC: 0, payC: 300, wds: [], fls: ['fl'], ...x })); await mk(); await raw(f => f.doc(`dsfl/${ID3}_fl`).set({ set: ID3, fleet: 'fl', uid: 'drv', st: 'pending', payee: true, payC: 250 }));
await t('fleet payee: the driver’s own account is refused', step(ok, 'ok', ID3, appr('ok'), { payC: 300 }), false); await t('fleet payee: the fleet account is accepted', step(ok, 'ok', ID3, appr('ok', { acc: 'fleet123456', name: 'Flotte A', at: 1 }), { payC: 300 }), true);
const o3 = { uid: 'drv', payC: 300, shareC: 0, offC: 0, wds: [], fls: ['fl'], rev: 3, ref: 'SC-FL-1', rk: 'scfl1', skip: ['wallets'] }, pay3 = v => { const [u, x] = PAY('pay', ID3, o3); x.ops = x.ops.map(([p, d]) => p.startsWith('dsfl/') ? [p, { ...d, payC: v }] : [p, d]); return step(pay, 'pay', ID3, u, x); };
await t('driver stops the agreement', pye(drv, 'drv', 'no', 3), true); await t('then the fleet can no longer be paid', pay3(300), false); await t('driver cannot accept again by himself', pye(drv, 'drv', 'ok', 4), false); await t('fleet asks again', pye(fl, 'fl', 'ask', 4), true); await t('driver accepts again', pye(drv, 'drv', 'ok', 5), true);
await t('wrong amount shown to the fleet refused', pay3(999), false); await t('fleet paid, exact amount', pay3(300), true);
await mk(); await raw(f => f.doc('pros/drv').set({ fleet: '' }, { merge: true })); await t('driver left the fleet: the fleet can no longer be approved', step(ok, 'ok', ID3, appr('ok', { acc: 'fleet123456', name: 'Flotte A', at: 1 }), { payC: 300, rev: 2 }), false);
await raw(async f => { await f.doc(`dsetlog/${ID3}_2`).delete(); }); await t('payee cannot be moved to somebody else', step(ok, 'ok', ID3, { payee: 'drv2', payC: 300, offC: 0, adj: [], adjC: 0 }), false); await t('payee goes back to the driver', step(ok, 'ok', ID3, { payee: 'drv', payeeWhy: 'ended', payC: 300, offC: 0, adj: [], adjC: 0 }, { payC: 300 }), true);
await t('refund of a discount cannot be changed by an employee', step(ok, 'ok', ID3, { promoC: 900, payC: 900, offC: 0, adj: [], adjC: 0 }, { rev: 3 }), false);
// ---------- réglage, anciennes applis ----------
await t('only the owner switches the system on or off', fin.doc('config/dset').set({ on: false }, { merge: true }), false); await t('owner switches it', boss.doc('config/dset').set({ on: true, at: 1 }, { merge: true }), true);
const ask = () => { const b = drv2.batch(); b.set(drv2.doc('wd/n1'), { uid: 'drv2', amt: 100, to: '09', status: 'pending', at: 6 }); b.set(drv2.doc('wallets/drv2'), { bal: 400, op: 'wd', ref: 'n1', at: 6 }, { merge: true }); return b.commit(); };
await raw(f => f.doc('wallets/drv2').set({ bal: 500 })); await t('switched on: an old app can no longer create a withdrawal request', ask(), false); await raw(f => f.doc('config/dset').set({ on: false })); await t('switched off: works as before', ask(), true);
await t('a request not taken by a settlement is still handled as before', fin.doc('wd/own').set({ status: 'done', doneAt: 2 }, { merge: true }), true);
for (const p of ['dset/zz', 'dacct/drv', 'dsdraft/x', 'dsgen/state', `dsfl/${ID}_fx`, 'dsrev/zz']) await t('nobody creates ' + p.split('/')[0] + ' from an app', boss.doc(p).set({ x: 1 }), false);
console.log(`\n${pass} réussis, ${fail} échoués`); await env.cleanup(); process.exit(fail ? 1 : 0);
