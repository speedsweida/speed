// Règlement hebdomadaire des chauffeurs : calcul et service planifié, base en mémoire (aucun réseau, aucune donnée réelle).
import { runDrivers, resetMem } from '../workers/invoices/drivers.js';
import { week, amounts, payOf, offNow, weekStart, dsId, moneyCfg, refKey, accOk, fingerprint, C, DAY, SK } from '../js/drvcalc.js';
import { cashDue } from '../js/money.js';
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

// ---------- remises, courses en retard, bénéficiaire, correction d'un paiement ----------
import { revert } from '../workers/invoices/revert.js';
import { line, promoOf, revWrites } from '../js/drvcalc.js';
{ const c20 = moneyCfg({ comm: 20 }, {}), b = { status: 3, pid: 'D', createdAt: at, doneAt: at };
  const full = line({ ...b, id: 'n', service: 'taxi', total: 10 }, c20), cut = line({ ...b, id: 'p', service: 'taxi', total: 7, cdisc: 3 }, c20);
  t('promo code, cash taxi: the driver nets the same as without the code, commission unchanged', cut.netC === full.netC && cut.dueC === full.dueC && cut.promoC === 300, [full, cut]);
  const wf = line({ ...b, id: 'n', service: 'taxi', total: 10, paid: 'wallet' }, c20), wc = line({ ...b, id: 'p', service: 'taxi', total: 7, cdisc: 3, paid: 'wallet' }, c20);
  t('promo code, paid by balance: same net as without the code', wc.netC === wf.netC && wc.walC === 560 && wc.promoC === 240, [wf, wc]);
  const ff = line({ ...b, id: 'n', service: 'food', rid: 'R', sub: 20, fee: 5, total: 25 }, c20), fc = line({ ...b, id: 'p', service: 'food', rid: 'R', sub: 20, fee: 5, total: 18, cdisc: 7 }, c20);
  t('promo code larger than the delivery fee, cash meal: the driver is made whole', fc.netC === ff.netC && fc.promoC === 700, [ff, fc]);
  t('no code: nothing changes', full.promoC === 0 && promoOf({ paid: 'wallet' }, 1000, 0, 20) === 0);
  let bad = 0; for (let i = 0; i < 3000; i++) { const fee = 1 + (i % 97) / 10, sub = (i * 7) % 60, food = i % 2, base = { ...b, id: 'q', service: food ? 'food' : 'taxi', ...(food ? { rid: 'R', sub, fee } : {}), ...(i % 3 ? { paid: 'wallet' } : {}), ...(i % 5 ? {} : { stack: true, stackPct: 60 }), tip: (i % 4) / 2 }, T = (food ? sub : 0) + fee + base.tip, d = +Math.min(T - base.tip, (i % 31) / 7).toFixed(2), x = line({ ...base, total: T }, c20), y = line({ ...base, total: +(T - d).toFixed(4), cdisc: d }, c20); if (Math.abs(x.netC - y.netC) > 1) { if (!bad) console.log(base, d, x, y); bad++; } }
  t('3 000 rides: with or without a code the driver nets the same (1 cent of rounding)', bad === 0, bad);
  t('debt is first deducted from the refund of the promo code', (() => { const a = amounts({ balC: 0, promoC: 300, debtC: 200 }); return a.offC === 200 && a.payC === 100 && payOf(a) === 100; })()); }
// courses envoyées en retard
{ const x = mem(seed()); await go(x, NOW0); await go(x, W2 + 5 * 36e5); const owed1 = x.d('dacct/A').owedC;
  const add = (...a) => { const [k, v] = O(...a); x.up(k, v); }; add('late1', 'A', W1 + 3 * DAY, { total: 10 }); add('late2', 'G', W1 + 4 * DAY, { total: 7, cdisc: 3 }); add('a3', 'A', W2 + DAY, { total: 5 });
  const r = await go(x, W3 + 5 * 36e5), A = x.all('dset').find(d => d.uid === 'A' && d.wk === W2), G = x.all('dset').find(d => d.uid === 'G');
  t('late cash ride: its commission enters the next statement', A.late.length === 1 && A.late[0].oid === 'late1' && A.lateDueC === 200 && x.d('dacct/A').owedC === owed1 + 200 + 100 && A.n === 1, A);
  t('late ride of a driver without any other ride: new statement too', G && G.late.length === 1 && G.promoC === 0, G); // 1re fois : historique entier, aucune remise ancienne
  await go(x, W3 + 7 * DAY + 5 * 36e5); t('late ride counted once only, weeks after too', x.d('dacct/A').owedC === owed1 + 300, x.d('dacct/A')); t('requests per run stay low with late rides', r.mx <= 20, r.mx);
  add('late3', 'A', W1 + 5 * DAY, { total: 10 }); const c = x.commit; let n = 0; x.commit = async W => { if (W.some(z => z.mask && z.mask.some(m => m.startsWith('l.'))) && !n++) throw Object.assign(new Error('coupure'), { status: 503 }); return c(W); };
  for (let i = 0; i < 90; i++) { resetMem(); try { if ((await runDrivers({}, { io: x, now: W3 + 14 * DAY + 5 * 36e5, force: true, fetch: async () => ({ ok: true }) })).idle) break; } catch (e) {} }
  t('second late ride, with a network cut: once only', n === 2 && x.d('dacct/A').owedC === owed1 + 500, [n, x.d('dacct/A')]); }
// bénéficiaire : flotte ou chauffeur
{ const run = async o => { const x = mem({ ...seed(), 'fleets/FL': { status: 'approved' }, 'dpayee/B': { fleet: 'FL', st: 'ok' }, ...o }); await go(x, NOW0); await go(x, W2 + 5 * 36e5); return [x.all('dset').find(d => d.uid === 'B'), x.all('dsfl')[0]]; };
  const [d, f] = await run({}); t('agreed by both: Speed pays the fleet', d.payee === 'FL' && f.payee === true && f.payC === d.payC, d);
  t('not accepted by the driver: the driver is paid', (await run({ 'dpayee/B': { fleet: 'FL', st: 'ask' } }))[0].payee === 'B');
  t('driver left the fleet: the driver is paid', (await run({ 'pros/B': { name: 'B', status: 'approved', fleet: '' } }))[0].payee === 'B');
  t('suspended or deleted fleet: the driver is paid', (await run({ 'fleets/FL': { status: 'suspended' } }))[0].payee === 'B' && (await run({ 'deleted/FL': { at: 1 } }))[0].payee === 'B');
  const [m] = await run({ 'wallets/B': { bal: 900 } }); t('money that does not come from the fleet: never sent to the fleet, shown to the team', m.payee === 'B' && m.payeeWhy === 'mix', m); }
// paiement confirmé par erreur
{ const x = mem({ ...seed(), 'admins/ask': { role: 'staff', active: true, name: 'Ask', perms: { setpay: true } }, 'admins/ok': { role: 'staff', active: true, name: 'Ok', perms: { setok: true } }, 'admins/payer': { role: 'staff', active: true, perms: { setpay: true } }, 'admins/fin': { role: 'staff', active: true, perms: { finance: true } }, 'admins/off': { role: 'staff', active: false, perms: { setok: true } } });
  await go(x, NOW0); await go(x, W2 + 5 * 36e5); const pay = (u, ref, by = 'payer') => { const d = x.all('dset').find(z => z.uid === u && z.status === 'pending'), p = 'dset/' + d.id; x.up(p, { status: 'paid', paidC: d.payC, ouid: '', payBy: by, payMode: 'sham', payRef: ref, payAt: 5, fp: 'f', rev: 3 }); if (d.shareC) x.up('wallets/' + u, { bal: x.d('wallets/' + u).bal - d.shareC, op: 'dset', ref: d.id }); if (d.offC) x.up('cashset/dst_' + d.id, { who: u, kind: 'd', amt: d.offC / 100 }); x.up('dsref/' + ref.toLowerCase(), { set: d.id, ref }); d.wds.forEach(w => x.up('wd/' + w, { status: 'done' })); d.fls.forEach(f => x.up(`dsfl/${d.id}_${f}`, { st: 'paid' })); return { ...x.d(p), id: d.id }; };
  const call = (me, b) => revert({}, { me, io: x, now: W2 + 6 * 36e5 }, '', b), bal0 = x.d('wallets/A').bal, p = pay('A', 'SC100'), orig = JSON.stringify(x.d('dset/' + p.id));
  t('finance without the right, disabled employee, unknown account: refused', (await call('fin', { op: 'ask', set: p.id, why: 'erreur' }))[0] === 403 && (await call('off', { op: 'ask', set: p.id, why: 'erreur' }))[0] === 403 && (await call('x', { op: 'ask', set: p.id, why: 'erreur' }))[0] === 403);
  t('reason is compulsory, amount received cannot exceed the payment', (await call('ask', { op: 'ask', set: p.id, why: '' }))[0] === 400 && (await call('ask', { op: 'ask', set: p.id, why: 'erreur', sentC: p.paidC }))[0] === 400 && (await call('ask', { op: 'ask', set: p.id, why: 'erreur', sentC: -5 }))[0] === 400);
  const q = (await call('ask', { op: 'ask', set: p.id, why: 'virement jamais parti' }))[1].id; t('request recorded, nothing else moves', x.d('dsrev/' + q).st === 'ask' && x.d('wallets/A').bal === bal0 - p.shareC && x.all('dset').filter(d => d.uid === 'A').length === 1);
  t('a second request waits for the first', (await call('ok', { op: 'ask', set: p.id, why: 'encore' }))[0] === 409);
  t('the requester cannot accept his own request, nor the person who confirmed the payment', (await call('ask', { op: 'ok', id: q }))[0] === 403 && (await call('payer', { op: 'ok', id: q }))[0] === 403);
  const two = await Promise.all([call('ok', { op: 'ok', id: q }), call('ok', { op: 'ok', id: q })]); t('accepted twice at the same moment: once only', two.map(r => r[0]).sort().join() === '200,409', two);
  const n = x.all('dset').find(d => d.of === p.id); t('balance back, debt back, new statement of the same amount to check and pay', x.d('wallets/A').bal === bal0 && x.d('cashset/rv_dst_' + p.id).amt === -p.offC / 100 && n.status === 'pending' && n.payC === p.paidC && n.no.endsWith('-R1') && n.ouid === 'A' && !n.payRef && !n.payBy, n);
  t('original payment untouched, permanent history', JSON.stringify(x.d('dset/' + p.id)) === orig && x.d(`dsetlog/${n.id}_1`).by === 'ok' && x.d(`dsetlog/${n.id}_1`).ask === 'ask' && x.d('cashset/dst_' + p.id).amt === p.offC / 100);
  t('transfer number of the mistake can be used by its real payment', x.d('dsref/sc100').void === true); t('a corrected payment cannot be corrected again', (await call('ask', { op: 'ask', set: p.id, why: 'encore une' }))[0] === 409);
  const p2 = pay('A', 'SC200', 'ok'), q2 = (await call('ask', { op: 'ask', set: p2.id, why: 'une partie seulement', sentC: 1000 }))[1].id; await call('payer', { op: 'ok', id: q2 }); const n2 = x.all('dset').find(d => d.of === p2.id); t('partly received: only the rest is due, second correction of the same week works', n2.payC === p2.paidC - 1000 && n2.no.endsWith('-R2') && n2.id.endsWith('_r2') && x.d('wallets/A').bal === bal0, n2);
  const e = pay('E', 'SC300'), q3 = (await call('ask', { op: 'ask', set: e.id, why: 'mauvais compte' }))[1].id; await call('ok', { op: 'ok', id: q3 }); t('old withdrawal request waits again, tied to the new statement', x.d('wd/w1').status === 'pending' && x.d('wd/w1').set === e.id + '_r1');
  const bb = pay('B', 'SC400'), q4 = (await call('ask', { op: 'ask', set: bb.id, why: 'à refuser' }))[1].id; await call('ok', { op: 'no', id: q4, why: 'paiement bien reçu' }); t('refused: nothing moves, the request stays in the history', x.d('dsrev/' + q4).st === 'no' && x.d('dset/' + bb.id).status === 'paid' && (await call('ask', { op: 'ask', set: bb.id, why: 'nouvelle demande' }))[1].id === bb.id + '_2');
  x.hook = async () => x.up('wallets/B', { bal: 777 }); const b5 = await call('ok', { op: 'ok', id: bb.id + '_2' }); t('balance changed during the operation: recalculated on the real balance', b5[0] === 200 && x.d('wallets/B').bal === 777 + bb.shareC, [b5, x.d('wallets/B')]);
  // semaine suivante : rien n'est compté deux fois
  await go(x, W3 + 5 * 36e5); const op = x.all('dset').filter(d => d.uid === 'A' && d.ouid === 'A'); t('next week: the corrected money is not taken a second time', op.reduce((a, d) => a + d.shareC, 0) === x.d('wallets/A').bal && op.length === 1, op); }

// trop versé : dette du chauffeur ; remise absorbée par la dette ; code payé par un restaurant ; relevé financier
import { summary, overWrites, revOk } from '../js/drvcalc.js';
import { computeInvoice, verify, promoAdj } from '../js/invcalc.js';
{ const x = mem({ ...seed(), 'admins/ask': { role: 'staff', active: true, name: 'Ask', perms: { setpay: true } }, 'admins/ok': { role: 'staff', active: true, name: 'Ok', perms: { setok: true } } });
  await go(x, NOW0); await go(x, W2 + 5 * 36e5); const d = x.all('dset').find(z => z.uid === 'A'), p = 'dset/' + d.id; x.up(p, { status: 'paid', paidC: d.payC, ouid: '', payBy: 'payer', payMode: 'sham', payRef: 'SC1', payAt: 5, rev: 3 }); x.up('wallets/A', { bal: x.d('wallets/A').bal - d.shareC, op: 'dset', ref: d.id }); if (d.offC) x.up('cashset/dst_' + d.id, { who: 'A', kind: 'd', amt: d.offC / 100 });
  const call = (me, b) => revert({}, { me, io: x, now: W2 + 6 * 36e5 }, '', b), orig = JSON.stringify(x.d(p)), bal = x.d('wallets/A').bal, owed = x.d('dacct/A').owedC;
  const q = await call('ask', { op: 'ask', set: d.id, why: 'zéro en trop', sentC: d.payC + 450 }); t('over-payment: request accepted, nothing moves', q[0] === 200 && !x.d('cashset/dsx_' + d.id), q); t('over-payment: the requester cannot approve', (await call('ask', { op: 'ok', id: q[1].id }))[0] === 403);
  const two = await Promise.all([call('ok', { op: 'ok', id: q[1].id }), call('ok', { op: 'ok', id: q[1].id })]); t('over-payment approved twice at once: debt +4.50 once, balance and payment untouched, no second statement', two.map(r => r[0]).sort().join() === '200,409' && x.d('cashset/dsx_' + d.id).amt === -4.5 && x.d('wallets/A').bal === bal && JSON.stringify(x.d(p)) === orig && x.all('dset').filter(z => z.uid === 'A').length === 1, two);
  t('over-payment cannot be corrected again', (await call('ask', { op: 'ask', set: d.id, why: 'encore une', sentC: 0 }))[0] === 409);
  const [k, v] = O('a9', 'A', W2 + DAY, { total: 5 }); x.up(k, v); await go(x, W3 + 5 * 36e5); const e = x.all('dset').find(z => z.uid === 'A' && z.wk === W2); t('next statement takes the extra amount back, once', x.d('dacct/A').owedC - x.d('dacct/A').cashC === e.debtC && e.prevDebtC === 450 + owed - d.offC - (x.all('cashset').filter(c => c.who === 'A' && !/^(dst|dsx)_/.test(c.id)).reduce((a, c) => a + Math.round(c.amt * 100), 0)), [e.prevDebtC, owed, d.offC]);
  t('same amount, negative or fractional amounts refused', !revOk({ status: 'paid', paidC: 500 }, 500) && !revOk({ status: 'paid', paidC: 500 }, -1) && !revOk({ status: 'paid', paidC: 500 }, 1.5) && overWrites({ set: { id: 'i', uid: 'A', paidC: 500 }, req: { id: 'q', sentC: 700, why: '' } }, { id: 'm' }, 1).W[1].data.amt === -2); }
{ const c15 = moneyCfg({ comm: 20 }, {}), b = { status: 3, pid: 'D', service: 'food', rid: 'R', sub: 20, fee: 5, total: 23, cdisc: 2, cpn: 'X', createdAt: at, doneAt: at }, l = line({ ...b, id: '1', cdby: 'R' }, c15), m = line({ ...b, id: '2' }, c15);
  t('code paid by the restaurant: same refund for the driver, marked as the restaurant’s', l.promoC === 200 && l.proRC === 200 && m.promoC === 200 && m.proRC === 0 && l.netC === m.netC, [l, m]);
  const os = [{ id: '1', rid: 'R', status: 3, sub: 20, fee: 5, total: 23, cdisc: 2, cdby: 'R', doneAt: W1 + 5, createdAt: W1 + 5 }, { id: '2', rid: 'R', status: 3, sub: 10, fee: 5, total: 14, cdisc: 1, doneAt: W1 + 6, createdAt: W1 + 6 }, { id: '3', rid: 'R', status: -1, sub: 10, cdisc: 1, cdby: 'R', doneAt: W1 + 7 }];
  const adj = promoAdj('R', W1, os), i0 = computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10 }), i1 = computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10, adj });
  t('restaurant invoice: only the codes it funds, finished orders only, commission unchanged', i1.netC === i0.netC - 200 && i1.commC === i0.commC && adj.length === 1 && !promoAdj('S', W1, os).length && !verify(i1, computeInvoice({ rid: 'R', wk: W1, orders: os, rate: 10, adj: i1.adj })).length, [i0.netC, i1.netC]); }
{ const z = { n: 0, grossC: 0, tipC: 0, commC: 0, discC: 0, promoC: 0, proRC: 0, cashC: 0, restC: 0, walC: 0, dueC: 0, netC: 0 }, D = (id, uid, x) => ({ id, uid, name: uid, payee: uid, status: 'pending', shareC: 0, offC: 0, promoC: 0, wdC: 0, adj: [], payC: 0, debtC: 0, openOffC: 0, svc: { taxi: z, food: z, other: z }, tot: z, ...x });
  const L = [D('a', 'a', { status: 'paid', shareC: 5000, offC: 500, promoC: 200, tot: { ...z, proRC: 50 }, payC: 4700, paidC: 4700, debtC: 500 }), D('b', 'b', { shareC: 800, payC: 800, payee: 'FL' }), D('c', 'c', { status: 'paid', shareC: 1000, payC: 1000, paidC: 1000 }), D('d', 'd', { status: 'paid', shareC: 700, payC: 700, paidC: 700 }), D('e', 'e', { status: 'zero', debtC: 300 }), D('c_r1', 'c', { of: 'c', payC: 400, shareC: 1000 })];
  const R = summary(L, { c: { st: 'ok', sentC: 600 }, d: { st: 'ok', sentC: 900, overC: 200 } });
  t('weekly statement: due, paid, left, over-paid, remaining debt — corrections counted once', R.ok && R.duesC === 7700 && R.toPayC === 7200 && R.paidC === 4700 + 600 + 900 && R.leftC === 1200 && R.overC === 200 && R.debtC === 300 && R.promoRC === 50 && R.promoSC === 150 && R.fleetC === 800 && R.nFix === 2, R);
  const R2 = summary([...L.slice(0, 5), { ...L[5], status: 'paid', paidC: 400 }], { c: { st: 'ok', sentC: 600 } }); t('correction paid: nothing left for that driver', R2.ok && R2.by.find(x => x.uid === 'c').leftC === 0 && R2.by.find(x => x.uid === 'c').paidC === 1000, R2.by); }
{ const x = mem({ ...seed() }); await go(x, NOW0); await go(x, W2 + 5 * 36e5); const [k, v] = O('p1', 'G', W2 + DAY, { total: 7, cdisc: 3 }); x.up(k, v); x.up('cashset/zz', { who: 'G', kind: 'd', amt: -50 }); await go(x, W3 + 5 * 36e5); const g = x.all('dset').find(d => d.uid === 'G' && d.wk === W2);
  t('refund fully absorbed by the debt: still a statement to confirm, so the debt really goes down', g && g.promoC === 300 && g.offC === 300 && g.payC === 0 && g.status === 'pending' && g.ouid === 'G', g); }

console.log(`\n${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
