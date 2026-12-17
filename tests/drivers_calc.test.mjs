// Règlement hebdomadaire des chauffeurs : calcul et service planifié, base en mémoire (aucun réseau, aucune donnée réelle).
import { runDrivers, resetMem } from '../workers/invoices/drivers.js';
import { week, amounts, payOf, offNow, weekStart, dsId, moneyCfg, refKey, accOk, fingerprint, C, DAY, SK } from '../js/drvcalc.js';
import { cashDue } from '../js/money.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 500)); };
const NOW0 = Date.UTC(2026, 11, 16, 9), W1 = weekStart(NOW0), W0 = W1 - 7 * DAY, W2 = W1 + 7 * DAY, W3 = W2 + 7 * DAY;

// ---- base en mémoire avec versions de documents (mêmes refus que Firestore) ----
function mem(seed) {
  const M = new Map(); let v = 1; const rd = (p, e) => ({ ...structuredClone(e.d), id: p.split('/').pop(), _path: p, _ut: e.v }), cnt = { q: 0, r: 0, w: 0 };
  Object.entries(seed).forEach(([p, d]) => M.set(p, { d, v: 'v' + v++ }));
  const ok = (d, [k, op, x]) => { const y = k === 'x' ? 0 : d[k]; return op === '==' ? y === x : op === 'in' ? x.includes(y) : op === '>=' ? typeof y === 'number' && y >= x : op === '<' ? typeof y === 'number' && y < x : op === '>' ? typeof y === 'number' && y > x : op === 'array-contains' ? (y || []).includes(x) : false; };
  const io = { hook: null, cnt, M,
    async get(p) { cnt.q++; const e = M.get(p); return e ? rd(p, e) : null; },
    async getAll(P) { cnt.q++; return Object.fromEntries(P.map(p => [p, M.has(p) ? rd(p, M.get(p)) : null])); },
    async query(q) { cnt.q++; if ((q.where || []).some(w => w[1] === 'in' && w[2].length > 30)) throw new Error('in > 30');
      let L = [...M].filter(([p, e]) => p.startsWith(q.coll + '/') && (q.where || []).every(w => ok(e.d, w))).map(([p, e]) => rd(p, e));
      const O = q.order || ['__name__'], key = d => O.map(k => k === '__name__' ? d.id : d[k]), cmp = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
      L.sort((a, b) => cmp(key(a), key(b))); if (q.after) L = L.filter(d => cmp(key(d), q.after) > 0); return L.slice(0, q.limit || 100); },
    async commit(W) { cnt.q++; if (io.hook) { const h = io.hook; io.hook = null; await h(); }
      const seen = new Set(); for (const w of W) { if (seen.has(w.path)) throw new Error('double écriture ' + w.path); seen.add(w.path); const e = M.get(w.path); if (w.pre && ((w.pre.exists === false && e) || (w.pre.updateTime && (!e || e.v !== w.pre.updateTime)))) throw Object.assign(new Error('refus'), { status: 409 }); }
      if (io.cut) { io.cut = false; throw new Error('coupure'); }
      for (const w of W) { cnt.w++; const e = M.get(w.path), d = w.mask ? { ...(e ? e.d : {}) } : {}; if (!w.mask) Object.assign(d, w.data); else w.mask.forEach(k => { if (k.startsWith('o.`')) { d.o = { ...(d.o || {}), [k.slice(3, -1)]: w.data.o[k.slice(3, -1)] }; } else d[k] = w.data[k]; }); M.set(w.path, { d: structuredClone(d), v: 'v' + v++ }); } } };
  io.d = p => (M.get(p) || {}).d; io.up = (p, x) => M.set(p, { d: { ...(io.d(p) || {}), ...x }, v: 'v' + v++ }); io.all = c => [...M].filter(([p]) => p.startsWith(c + '/')).map(([p, e]) => ({ id: p.split('/')[1], ...e.d })); return io;
}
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
console.log(`\n${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
