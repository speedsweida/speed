// Règlement hebdomadaire des chauffeurs : calcul et service planifié, base en mémoire (aucun réseau, aucune donnée réelle).
import { runDrivers, resetMem } from '../workers/invoices/drivers.js';
import { week, amounts, payOf, offNow, weekStart, dsId, moneyCfg, refKey, accOk, fingerprint, lates, payeeOf, summary, fixId, C, DAY, SK } from '../js/drvcalc.js';
import { cashDue, split } from '../js/money.js';
import { computeInvoice, promoAdj, verify } from '../js/invcalc.js';
import { mem } from './sim/memio.mjs';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 500)); };
const NOW0 = Date.UTC(2026, 11, 16, 9), W1 = weekStart(NOW0), W0 = W1 - 7 * DAY, W2 = W1 + 7 * DAY, W3 = W2 + 7 * DAY;

const said = []; const go = async (io, now, n = 200) => { let mx = 0; for (let i = 0; i < n; i++) { resetMem(); const q0 = io.cnt.q; const r = await runDrivers({}, { io, now, force: true, notify: async (e, d, L) => { said.push(...L.map(x => x.id)); }, fetch: async () => ({ ok: true }) }); mx = Math.max(mx, io.cnt.q - q0); if (r.idle) return { r, mx }; } throw new Error('boucle'); };

// ---------- calcul pur ----------
const cfg = moneyCfg({ comm: 20 }, {}), at = W1 + 2 * DAY;
const taxiCash = { id: 't1', pid: 'D', status: 3, service: 'taxi', total: 10, createdAt: at, doneAt: at, fleet: 'F1' }, taxiWal = { id: 't2', pid: 'D', status: 3, service: 'taxi', total: 12, tip: 2, paid: 'wallet', share: 1000, createdAt: at, doneAt: at + 1 };
const foodCash = { id: 'f1', pid: 'D', status: 3, service: 'food', rid: 'R', sub: 20, fee: 5, total: 25, createdAt: at, doneAt: at + 2 }, foodWal = { id: 'f2', pid: 'D', status: 3, service: 'food', rid: 'R', sub: 8, fee: 5, total: 13, paid: 'wallet', share: 400, createdAt: at, doneAt: at + 3 };
const w = week({ uid: 'D', wk: W1, cfg, orders: [taxiCash, taxiWal, foodCash, foodWal, { ...taxiCash, id: 'x', status: -1 }, { ...taxiCash, id: 'y', pid: 'E' }, { ...taxiCash, id: 'z', doneAt: W2 }, taxiCash] });
t('only finished rides of this driver and week, each once', w.tot.n === 4, w.lines);
t('taxi and food separated', w.svc.taxi.n === 2 && w.svc.food.n === 2 && w.svc.taxi.netC === 800 + 1000 && w.svc.food.netC === 400 + 400, w.svc);
t('cash: collected, paid to the restaurant, commission due', w.tot.cashC === 3500 && w.tot.restC === 2000 && w.tot.dueC === 200 + 100, w.tot);
t('wallet share: the amount really written at payment', w.tot.walC === 1400, w.tot);
t('totals = taxi + food + other, integer cents', SK.every(k => Number.isInteger(w.tot[k]) && w.tot[k] === w.svc.taxi[k] + w.svc.food[k] + w.svc.other[k]));
t('fleet part: only the rides made for that fleet', w.fl.F1.n === 1 && w.fl.F1.netC === 800 && Object.keys(w.fl).length === 1, w.fl);
t('wallet formula without the written share = same share', week({ uid: 'D', wk: W1, cfg, orders: [{ ...taxiWal, share: undefined }, { ...foodWal, share: undefined }] }).tot.walC === 1400);
const A1 = amounts({ balC: 5000, debtC: 1200 }); t('debt is deducted: 50.00 − 12.00 = 38.00', A1.payC === 3800 && A1.offC === 1200, A1);
const A2 = amounts({ balC: 500, debtC: 1200 }); t('debt larger than the balance: 0 to pay, never negative; the rest stays due', A2.payC === 0 && A2.offC === 500, A2);
const A3 = amounts({ balC: 9000, openShareC: 4000, openOffC: 300, sinceC: 1000, debtC: 500 }); t('late payment: money and debt already reserved by older settlements are not taken again', A3.shareC === 4000 && A3.offC === 200 && A3.payC === 3800, A3);
t('already overpaid cash is never turned into a debt', amounts({ balC: 100, debtC: -700 }).offC === 0);
t('adjustment and old withdrawal request included', (() => { const a = amounts({ balC: 1000, wdC: 700, adj: [{ amtC: -200 }, { amtC: 0 }, { amtC: 1.5 }] }); return a.payC === 1500 && payOf(a) === 1500; })());
t('driver paid cash meanwhile: the deduction drops', offNow({ id: 'a', wk: W1, shareC: 1000, offC: 800, owedC: 800 }, { cash: [{ amt: 5 }] }) === 300);
t('driver paid cash meanwhile: older open settlement first', offNow({ id: 'b', wk: W2, shareC: 1000, offC: 200, owedC: 1000 }, { cash: [], open: [{ id: 'a', wk: W1, offC: 800 }] }) === 200);
t('same transfer number written differently = same key', refKey(' SC-12 34/ab ') === refKey('sc1234AB') && accOk('a1b2c3d4') && !accOk('12') && !accOk('<b>'));
const fp = await fingerprint({ id: 'a', payC: 5, lines: [{ b: 1, a: 2 }] }); t('document fingerprint', fp.length === 64 && fp === await fingerprint({ payC: 5, id: 'a', lines: [{ a: 2, b: 1 }] }) && fp !== await fingerprint({ id: 'a', payC: 6, lines: [{ a: 2, b: 1 }] }));

// ---------- service planifié ----------
const O = (id, pid, doneAt, x) => ['orders/' + id, { pid, status: 3, service: 'taxi', total: 10, createdAt: doneAt - 6e5, doneAt, no: id, ...x }], TX = (id, sh, cl = true) => ['tx/' + id, { oid: id, sh, cl: cl ? Object.fromEntries(Object.keys(sh).map(k => [k, true])) : {}, at: 1 }];
const seed = () => Object.fromEntries([
  ['config/tarifs', { comm: 20 }], ['config/cash', {}], ['config/dset', { on: true }],
  ...['A', 'B', 'C', 'D', 'E', 'G'].map(u => ['pros/' + u, { name: 'Chauffeur ' + u, status: 'approved', ...(u === 'B' ? { fleet: 'FL' } : {}) }]),
  // A : ancien solde 30, course payée par solde (8) et course en espèces (dette 2) ; ancienne dette 3 − versement 1
  O('a0', 'A', W1 - 20 * DAY, { total: 15 }), ['cashset/c1', { who: 'A', kind: 'd', amt: 1, at: 1 }], O('a1', 'A', W1 + DAY, { paid: 'wallet' }), TX('a1', { A: 800 }), O('a2', 'A', W1 + DAY, {}), ['wallets/A', { bal: 3800 }],
  // B : flotte ; repas par solde
  O('b1', 'B', W1 + DAY, { service: 'food', rid: 'R', sub: 20, fee: 5, total: 25, paid: 'wallet', fleet: 'FL' }), TX('b1', { B: 400, R: 1800 }), O('b2', 'B', W1 + DAY, {}), ['wallets/B', { bal: 400 }],
  // C : seulement une grosse dette en espèces ; D : sans course, ancien solde ; E : ancienne demande de retrait en attente ; G : rien ; K : client avec un solde
  O('c1', 'C', W1 + DAY, { total: 100 }), ['wallets/D', { bal: 1234 }], ['wd/w1', { uid: 'E', amt: 700, to: '0933', status: 'pending', at: 5 }], ['wd/w2', { uid: 'E', amt: 300, to: '0933', status: 'done', at: 4 }], ['wallets/E', { bal: 100 }], ['wallets/K', { bal: 9999 }], ['wallets/R', { bal: 1800 }], ['restos/R', {}]]);
const io = mem(seed()), S = () => io.all('dset'), by = u => S().filter(d => d.uid === u).sort((a, b) => a.wk - b.wk), before = JSON.stringify([...io.all('orders'), ...io.all('wallets'), ...io.all('tx'), ...io.all('cashset')]);
{ const x = mem({ ...seed(), 'config/dset': { on: false } }); await go(x, NOW0); await go(x, W2 + 5 * 36e5); t('switched off: nothing is read or written', x.all('dset').length === 0 && x.cnt.w === 0); }
await go(io, NOW0); t('first week not finished: no settlement yet', S().length === 0);
const g1 = await go(io, W2 + 5 * 36e5); t('requests per run stay low (free plan)', g1.mx <= 16, g1.mx);
const a = by('A')[0]; t('A: whole old balance + this week, debt deducted (38.00 − 4.00)', a && a.shareC === 3800 && a.offC === 400 && a.payC === 3400 && a.prevC === 3000 && a.debtC === 400 && a.status === 'pending' && a.ouid === 'A', a);
const b = by('B')[0]; t('B: fleet driver, one settlement, paid by Speed', by('B').length === 1 && b.payC === 200 && b.svc.food.walC === 400 && b.fls[0] === 'FL', b);
const bf = io.all('dsfl')[0]; t('fleet summary: only its own rides, no bank account', io.all('dsfl').length === 1 && bf.fleet === 'FL' && bf.n === 1 && bf.netC === 400 && !('payTo' in bf) && !('lines' in bf), bf);
const c = by('C')[0]; t('C: only a cash debt → statement with 0 to pay, debt unchanged', c.status === 'zero' && c.payC === 0 && c.debtC === 2000 && c.ouid === '', c);
t('D: old balance without any ride is settled', by('D')[0].payC === 1234 && by('D')[0].n === 0, by('D'));
t('E: old withdrawal request taken once, balance kept', by('E')[0].wdC === 700 && by('E')[0].payC === 800 && io.d('wd/w1').set === by('E')[0].id && io.d('wd/w1').status === 'pending' && !io.d('wd/w2').set, by('E'));
t('no settlement for clients, restaurants or drivers with nothing', !by('K').length && !by('R').length && !by('G').length);
t('orders, balances, payments and cash entries never changed', before === JSON.stringify([...io.all('orders'), ...io.all('wallets'), ...io.all('tx'), ...io.all('cashset')]));
const n1 = S().length; await go(io, W2 + 6 * 36e5); await go(io, W2 + 3 * DAY); t('run again: no duplicate', S().length === n1 && io.all('dsetlog').length === n1);
// A n'est pas payé ; nouvelles courses : 5,00 par solde, 10,00 en espèces
const [k1, v1] = O('a3', 'A', W2 + DAY, { paid: 'wallet', total: 6.25 }), [k2, v2] = TX('a3', { A: 500 }), [k3, v3] = O('a4', 'A', W2 + DAY, {}); io.up(k1, v1); io.up(k2, v2); io.up(k3, v3); io.up('wallets/A', { bal: 4300 });
// part reçue après la fin de semaine (course de la semaine suivante) : elle n'est pas payée trop tôt
const [k4, v4] = O('a5', 'A', W3 + 36e5, { paid: 'wallet' }), [k5, v5] = TX('a5', { A: 800 }); io.up(k4, v4); io.up(k5, v5); io.up('wallets/A', { bal: 5100 });
// F : solde pas encore reçu (téléphone éteint)
io.up('pros/F', { name: 'F' }); const [k6, v6] = O('f9', 'F', W2 + DAY, { paid: 'wallet' }), [k7, v7] = TX('f9', { F: 800 }, false); io.up(k6, v6); io.up(k7, v7);
await go(io, W3 + 5 * 36e5); const a2 = by('A')[1];
t('late payment: first settlement still due, second one holds only the new money and new debt', by('A').length === 2 && by('A')[0].payC === 3400 && a2.shareC === 500 && a2.offC === 200 && a2.payC === 300, a2);
t('sum of open settlements never exceeds the balance', by('A').reduce((x, d) => x + d.shareC, 0) + 800 === io.d('wallets/A').bal);
t('F: share not received yet → statement says so, nothing lost', by('F')[0].lateC === 800 && by('F')[0].shareC === 0 && by('F')[0].status === 'zero', by('F'));
io.up('tx/f9', { cl: { F: true } }); io.up('wallets/F', { bal: 800 }); await go(io, W3 + 7 * DAY + 5 * 36e5);
t('F: received later → paid in the next settlement, even without a new ride', by('F').length === 2 && by('F')[1].payC === 800, by('F'));
t('A: the Monday ride is in its own week', by('A')[2].shareC === 800 && by('A')[2].n === 1, by('A')[2]);
// part reçue pendant le calcul : tout est refait avec le bon solde
{ const x = mem(seed()); await go(x, NOW0); let hit = 0; const c0 = x.commit; x.commit = async W => { if (!hit && W.some(z => z.path.startsWith('dset/') && z.data.uid === 'A')) { hit = 1; x.up('wallets/A', { bal: 3900 }); } return c0(W); };
  let err = 0; for (let i = 0; i < 80; i++) { resetMem(); try { const r = await runDrivers({}, { io: x, now: W2 + 5 * 36e5, force: true, fetch: async () => ({ ok: true }) }); if (r.idle) break; } catch (e) { err++; } }
  const d = x.all('dset').filter(z => z.uid === 'A'); t('balance changed during the calculation: refused, then recalculated', err === 1 && d.length === 1 && d[0].shareC === 3900, [err, d]); }
// coupure à chaque étape : même résultat final
{ const x = mem(seed()); await go(x, NOW0); let i = 0, cuts = 0; for (; i < 200; i++) { resetMem(); x.cut = i % 2 === 0; try { const r = await runDrivers({}, { io: x, now: W2 + 5 * 36e5, force: true, fetch: async () => ({ ok: true }) }); if (r.idle) break; } catch (e) { cuts++; } }
  const key = L => L.filter(d => d.wk === W1).map(d => [d.id, d.payC, d.shareC, d.offC].join()).sort().join('|'); t('network cut at every step: identical settlements, none twice', cuts > 3 && key(x.all('dset')) === key(S()), [cuts, key(x.all('dset'))]); }
// chauffeur supprimé : ce qui lui est dû reste
{ const x = mem(seed()); await go(x, NOW0); await go(x, W2 + 5 * 36e5); x.M.delete('pros/A'); x.up('wallets/A', { bal: 4000 }); await go(x, W3 + 5 * 36e5); t('deleted driver: the money due is still settled, with his name', x.all('dset').filter(d => d.uid === 'A').length === 2 && x.all('dset').find(d => d.uid === 'A' && d.wk === W2).name === 'Chauffeur A'); }
// ancienne dette : jamais plus que le plus petit montant déjà affiché (course groupée)
{ const x = mem({ 'config/tarifs': { comm: 20, stackPct: 50 }, 'config/dset': { on: true }, 'pros/A': { name: 'A' }, 'wallets/A': { bal: 1000 }, 'orders/g': { pid: 'A', status: 3, service: 'food', sub: 5, fee: 10, total: 15, stack: true, stackPct: 50, createdAt: 1, doneAt: W1 - DAY } }); await go(x, NOW0); await go(x, W2 + 5 * 36e5);
  const o = x.d('orders/g'); t('old debt never increases (smallest amount shown before)', x.all('dset')[0].offC === C(Math.min(cashDue(o, 20, {}, 50), cashDue(o, 20, {}))), x.all('dset')[0]); }
// 60 chauffeurs : plusieurs passages, tout le monde une seule fois
{ const sd = { 'config/tarifs': { comm: 20 }, 'config/dset': { on: true } }; for (let i = 0; i < 60; i++) { const u = 'u' + i; sd['pros/' + u] = { name: u }; sd['wallets/' + u] = { bal: 800 }; const [p, d] = O('q' + i, u, W1 + DAY + i, { paid: 'wallet' }), [p2, d2] = TX('q' + i, { [u]: 800 }); sd[p] = d; sd[p2] = d2; }
  const x = mem(sd); await go(x, NOW0); const g = await go(x, W2 + 5 * 36e5); t('60 drivers: one settlement each', x.all('dset').length === 60 && new Set(x.all('dset').map(d => d.uid)).size === 60 && x.all('dset').every(d => d.payC === 800) && g.mx <= 16, [x.all('dset').length, g.mx]); }
// notification rattrapée
io.up('dset/' + a.id, { status: 'paid', ntf: 1 }); await go(io, W3 + 8 * DAY); t('“paid” notice sent later if the screen was closed, once', said.filter(i => i === a.id).length === 1 && io.d('dset/' + a.id).ntf === 0);
// ========== modifications demandées le 19 décembre ==========
// 1. codes promo : le gain du chauffeur est le même avec ou sans code, quel que soit le paiement
{ const mk = (x, sh) => ({ id: 'p' + Math.random(), pid: 'D', status: 3, createdAt: at, doneAt: at, ...x, ...(sh === undefined ? {} : { share: sh }) }), wk1 = o => week({ uid: 'D', wk: W1, cfg, orders: [o] }).tot;
  const wshare = o => { const sub = o.service === 'food' ? C(o.sub) : 0, tip = C(o.tip), net = C(o.total) - sub - tip, f = o.stack ? o.stackPct / 100 : 1; return Math.round((net - Math.round(net * .2)) * f) + tip; }; // js/wallet.js
  let bad = [], k = 0;
  for (const fee of [1, 1.37, 5, 9.99]) for (const d of [0.1, 0.33, 1]) for (const tip of [0, 0.5]) for (const svc of ['taxi', 'food']) for (const stack of [false, true]) for (const wal of [false, true]) {
    if (stack && svc === 'taxi') continue; const b = svc === 'food' ? { service: 'food', rid: 'R', sub: 7.5, fee } : { service: 'taxi' }, base = (svc === 'food' ? 7.5 : 0) + fee + tip, S = stack ? { stack: true, stackPct: 50 } : {};
    const p0 = { ...b, ...S, tip, total: +base.toFixed(4) }, p1 = { ...b, ...S, tip, total: +(base - d).toFixed(4), cdisc: d, cpn: 'X' }, f = o => wal ? mk({ ...o, paid: 'wallet' }, wshare(o)) : mk(o);
    const a = wk1(f(p0)), c = wk1(f(p1)); k++; if (Math.abs(a.netC - c.netC) > 1 || c.promoC > C(d) || a.promoC) bad.push([fee, d, tip, svc, stack, wal, a.netC, c.netC]); }
  t(`promo code: same driver earnings with and without the code (${k} cases, cash and balance, batched, tip)`, !bad.length, bad.slice(0, 4));
  const cash = wk1(mk({ service: 'food', rid: 'R', sub: 20, fee: 5, total: 23, cdisc: 2, cpn: 'X', cdby: 'R' })); t('cash food with a 2.00 code paid by the restaurant: driver gets 2.00 back, marked as paid by the restaurant', cash.promoC === 200 && cash.proRC === 200 && cash.netC === 400, cash);
  const A = amounts({ balC: 0, debtC: 1000, promoC: 300 }); t('refund first lowers the cash debt, never invents money', A.offC === 300 && A.payC === 0 && payOf(A) === 0, A); const B = amounts({ balC: 500, debtC: 100, promoC: 300 }); t('refund is paid with the balance', B.payC === 700 && payOf(B) === 700, B);
  const os = [{ id: '1', rid: 'R', status: 3, sub: 20, fee: 5, total: 23, cdisc: 2, cdby: 'R', doneAt: at, createdAt: at }, { id: '2', rid: 'R', status: 3, sub: 10, fee: 5, total: 14, cdisc: 1, doneAt: at, createdAt: at }, { id: '3', rid: 'R', status: -1, sub: 10, cdisc: 1, cdby: 'R', doneAt: at }];
  const adj = promoAdj('R', W1, os), i0 = computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10 }), i1 = computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10, adj });
  t('restaurant invoice: only the codes it funds, finished orders only; commission unchanged', i1.netC === i0.netC - 200 && i1.commC === i0.commC && adj.length === 1 && !promoAdj('S', W1, os).length && !verify(i1, computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10, adj: i1.adj })).length, [i0.netC, i1.netC]);
}
// 2. destinataire
{ const L = [{ fl: 'F' }, { fl: 'F' }], P = { uid: 'D', fleet: 'F', st: 'ok', okAt: W1 - 5 }, b = { uid: 'D', p: P, fleet: 'F', fleetOk: true, wk: W1, lines: L }, f = x => payeeOf({ ...b, ...x }).to;
  t('fleet receives only with an agreement accepted by the driver before the week', f({}) === 'fleet' && f({ p: null }) === 'driver' && f({ p: { ...P, st: 'ask' } }) === 'driver' && f({ p: { ...P, st: 'off' } }) === 'driver' && f({ p: { ...P, okAt: W1 + 5 } }) === 'driver' && f({ p: { ...P, okAt: 0 } }) === 'driver');
  t('never the fleet for money not earned for it, after leaving, or when it is suspended', f({ lines: [...L, { fl: '' }] }) === 'driver' && f({ lines: [...L, { fl: 'G' }] }) === 'driver' && f({ fleet: 'G' }) === 'driver' && f({ fleet: '' }) === 'driver' && f({ fleetOk: false }) === 'driver' && f({ prevC: 5 }) === 'driver' && f({ wds: [{}] }) === 'driver' && f({ lines: [] }) === 'driver'); }
// 4. courses en espèces arrivées en retard + 2 : service planifié
{ const late = (id, u, at0, x = {}) => O(id, u, at0, { ...x }), base = { 'config/tarifs': { comm: 20 }, 'config/dset': { on: true }, 'fleets/FL': { name: 'Flotte', status: 'approved' }, 'dspay/A': { uid: 'A', fleet: 'FL', st: 'ok', n: 2, okAt: W1 - 1, by: 'A' }, 'pros/A': { name: 'A', fleet: 'FL' }, 'pros/B': { name: 'B' } };
  const run = async cut => { const x = mem(base); const put = ([p, d]) => x.up(p, d); put(late('w1', 'A', W1 + DAY, { paid: 'wallet', fleet: 'FL' })); put(TX('w1', { A: 800 })); put(late('w2', 'B', W1 + DAY, {})); x.up('wallets/A', { bal: 800 });
    const G = async now => { if (!cut) return go(x, now); for (let i = 0; i < 400; i++) { resetMem(); x.cut = i % 3 !== 2; try { if ((await runDrivers({}, { io: x, now, force: true, notify: async () => 0, fetch: async () => ({ ok: true }) })).idle) return; } catch (e) {} } throw new Error('boucle'); };
    await G(NOW0); await G(W2 + 5 * 36e5);
    // après la clôture : téléphone de A rallumé (espèces, code promo), B (espèces) ; puis une vieille course de 4 semaines
    put(late('l1', 'A', W1 + 2 * DAY, { fleet: 'FL', total: 9, cdisc: 1 })); put(late('l2', 'B', W1 + 2 * DAY, {})); put(late('n1', 'A', W2 + DAY, { paid: 'wallet', fleet: 'FL' })); put(TX('n1', { A: 800 })); x.up('wallets/A', { bal: 1600 });
    await G(W3 + 5 * 36e5); await G(W3 + 6 * 36e5); await G(W3 + 7 * DAY + 5 * 36e5); await G(W3 + 14 * DAY + 5 * 36e5); return x; };
  const x = await run(false), d = (u, w) => x.d('dset/' + dsId(w, u)), a1 = d('A', W1), a2 = d('A', W2), b2 = d('B', W2);
  t('late cash job: its commission is in the next statement (2.00), with its promo refund (1.00)', a2.late.n === 1 && a2.late.dueC === 200 && a2.offC === 200 && a2.promoC === 100 && a2.payC === 800 + 100 - 200 && a2.n === 1, a2);
  t('driver with only a late job gets a statement, his debt is complete', b2 && b2.status === 'zero' && b2.debtC === 400 && b2.late.n === 1, b2);
  t('late commission counted exactly once, also two weeks later', x.d('dacct/A').owedC === 200 && x.d('dacct/B').owedC === 400 && x.all('dset').reduce((s, z) => s + ((z.late || {}).n || 0), 0) === 2, [x.d('dacct/A'), x.d('dacct/B')]);
  t('first statement is not changed afterwards', a1.n === 1 && a1.payC === 800 && !a1.late);
  t('fleet agreement: one statement, one recipient, the fleet sees its amount', a2.to === 'fleet' && a2.payee === 'FL' && x.d(`dsfl/${a2.id}_FL`).to === 'fleet' && x.d(`dsfl/${a2.id}_FL`).payC === a2.payC && x.all('dset').filter(z => z.uid === 'A' && z.wk === W2).length === 1 && !x.all('dset').some(z => z.uid === 'FL'), a2);
  const y = await run(true), K = z => z.all('dset').map(q => [q.id, q.payC, q.offC, q.promoC, (q.late || {}).n || 0, q.to].join()).sort().join('|'); t('network cut at every step: same statements, nothing twice', K(x) === K(y) && y.d('dacct/A').owedC === 200 && y.d('dacct/B').owedC === 400, [K(x), K(y)]); }
// historique déjà compté au premier règlement : jamais repris comme retardataire
{ const x = mem({ 'config/tarifs': { comm: 20 }, 'config/dset': { on: true }, 'pros/A': { name: 'A' }, ...Object.fromEntries([O('h1', 'A', W1 - 3 * DAY, {}), O('h2', 'A', W1 - 20 * DAY, {}), O('h3', 'A', W1 + DAY, {})]) }); await go(x, NOW0); for (const w of [W2, W3, W3 + 7 * DAY]) await go(x, w + 5 * 36e5);
  t('old history is never taken again as “late”', x.d('dacct/A').owedC === 600 && x.all('dset').every(d => !d.late), x.d('dacct/A')); }
// 5. relevé de la direction : toujours équilibré, corrections comprises
{ const Z = week({ uid: '', wk: W1, orders: [], cfg }), D = (id, x) => { const d = { id, uid: id, name: id, wk: W1, shareC: 0, offC: 0, adj: [], svc: Z.svc, tot: Z.tot, status: 'pending', debtC: 0, ...x }; d.adjC = d.adj.reduce((a, q) => a + q.amtC, 0); d.payC = payOf(d); if (d.status === 'paid') d.paidC = d.payC; return d; };
  const L = [D('a', { shareC: 5000, offC: 300, debtC: 500, status: 'paid' }), D('b', { shareC: 2000, promoC: 150, tot: { ...Z.tot, proRC: 50 }, adj: [{ amtC: -100 }, { amtC: 40 }] }), D('c', { shareC: 1000, status: 'paid', to: 'fleet' }), D('d', { shareC: 700, status: 'paid' }), D('e', { status: 'zero', debtC: 900 }), { ...D('c_c', {}), id: fixId('c'), of: 'c', uid: 'c', corrC: 400, payC: 400 }];
  const R = summary(L, { c: { st: 'done', paidC: 1000, realC: 600 }, d: { st: 'done', paidC: 700, realC: 900 }, a: { st: 'ask', paidC: 4700, realC: 0 } });
  t('weekly report: dues, payments, debts, discounts, remaining', R.duesC === 8850 && R.paidC === 4700 + 600 + 900 && R.leftC === 2090 + 400 && R.overC === 200 && R.debtC === 200 + 900 && R.promoSC === 100 && R.promoRC === 50 && R.offC === 300 && R.plusC === 40 && R.minusC === 100 && R.fleetC === 1000, R);
  t('weekly report is balanced: to pay = paid + left − overpaid', R.ok && R.by.reduce((a, x) => a + x.paidC, 0) === R.paidC && R.by.reduce((a, x) => a + x.leftC, 0) === R.leftC); 
  const R2 = summary([...L.filter(d => !d.of), { ...L[5], status: 'paid', paidC: 400 }], { c: { st: 'done', paidC: 1000, realC: 600 } }); t('once the correction is paid, nothing is left for that driver', R2.ok && R2.by.find(x => x.uid === 'c').leftC === 0 && R2.by.find(x => x.uid === 'c').paidC === 1000, R2.by); }
console.log(`\n${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
