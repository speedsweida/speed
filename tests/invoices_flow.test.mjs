// Facturation hebdomadaire automatique, contre l'émulateur Firestore (données fictives) : calcul exact, une seule facture
// par restaurant et par semaine, jamais d'écriture dans les commandes ni les soldes, fenêtre du lundi (heure de Syrie).
import { runInvoices, resetMem } from '../workers/invoices/run.js';
import { computeInvoice, weekStart, verify, NEXT, rateFn, fingerprint } from '../js/invcalc.js';
const P = 'speed-inv', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } :
  v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const put = (p, o) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async p => { const r = await fetch(`${FS}/${p}`, { headers: H }); return r.status === 404 ? null : (await r.json()).fields; };
const del = p => fetch(`${FS}/${p}`, { method: 'DELETE', headers: H });
const DAY = 864e5, ENV = { EMU: '1', FS_BASE: FS, PROJECT: P };

// ---- calcul pur ----
const WK = weekStart(Date.UTC(2026, 11, 2, 12)), d = WK + 2 * DAY;
const O = [{ id: 'a', rid: 'R', status: 3, doneAt: d, sub: 10 }, { id: 'b', rid: 'R', status: 3, doneAt: d, sub: 20, paid: 'wallet' }, { id: 'c', rid: 'R', status: -1, doneAt: d, sub: 50 },
  { id: 'e', rid: 'R', status: 3, doneAt: d, sub: 8, src: 'store' }, { id: 'f', rid: 'X', status: 3, doneAt: d, sub: 99 }, { id: 'g', rid: 'R', status: 3, doneAt: WK + 7 * DAY, sub: 5 }, { id: 'h', rid: 'R', status: 3, doneAt: d, sub: 0.1, paid: 'wallet' }];
const c = computeInvoice({ rid: 'R', wk: WK, orders: O, rate: 15 });
t('weekStart: Monday 00:00 Syria time', new Date(WK + 3 * 36e5).getUTCDay() === 1 && new Date(WK + 3 * 36e5).getUTCHours() === 0);
t('only completed orders of the week and of this restaurant', c.n === 4 && c.lines.map(l => l.oid).join() === 'a,b,e,h', c.lines);
t('sales exclude direct orders, commission 15 %', c.salesC === 3010 && c.commC === 150 + 300 + 2 && c.directC === 800, c);
t('cash / electronic split', c.cashC === 1800 && c.elecC === 2010, c);
t('net = restaurant share on balance − cash commission', c.walC === (2000 - 300) + (10 - 2) && c.cashCommC === 150 && c.netC === c.walC - c.cashCommC, c);
t('integer cents everywhere', ['salesC', 'commC', 'cashC', 'elecC', 'walC', 'cashCommC', 'netC'].every(k => Number.isInteger(c[k])));
const ca = computeInvoice({ rid: 'R', wk: WK, orders: O, rate: 15, adj: [{ amtC: -500, why: 'remb.' }, { amtC: 0, why: 'vide' }, { amtC: 1.5, why: 'pas entier' }] });
t('adjustments: only non-zero integer cents', ca.adjC === -500 && ca.adj.length === 1 && ca.netC === c.netC - 500, ca);
t('verify: no difference on a fresh calculation', verify(c, computeInvoice({ rid: 'R', wk: WK, orders: O, rate: 15 })).length === 0);
t('verify: a changed amount is reported', verify({ ...c, commC: 1 }, c).some(x => x.k === 'commC'));
t('verify: wrong formula is reported', verify({ ...c, netC: c.netC + 1 }, { ...c, netC: c.netC + 1 }).some(x => x.k === 'formule'));
t('statuses: a paid invoice is final', NEXT.paid.length === 0 && !NEXT.pending.includes('paid') && NEXT.due.includes('paid'));
// ---- historique des commissions et empreinte ----
const rf = rateFn('R', {}, { rcomm: 20 }, [{ k: 'rcomm', from: 12, v: 20, at: 1000 }]);
t('commission history: before the change 12 %, after 20 %', rf({ createdAt: 999 }) === 12 && rf({ createdAt: 1001 }) === 20);
const fp1 = await fingerprint(c), fp2 = await fingerprint(JSON.parse(JSON.stringify(c)));
t('fingerprint: same document → same fingerprint, any change → different', fp1 === fp2 && fp1.length === 64 && fp1 !== await fingerprint({ ...c, commC: c.commC + 1 }));

// ---- service planifié contre l'émulateur (vrai accès REST) ----
const W0 = weekStart(Date.now()) - 14 * DAY, W1 = W0 + 7 * DAY, at = W0 + 3 * DAY;
await put('config/tarifs', { comm: 15, rcomm: 12 });
await put('config/billing', { name: 'Speed SARL', tid: 'SY-1', logo: 'h1' });
await put('restos/R1', { name: 'Chez Sami', comm: 10, at: 'soueida-centre' });
await put('restos/R2', { name: 'Pizza Nour', at: 'shahba' });
await put('restos/R3', { name: 'Café vide' });
await put('private/R1', { role: 'resto', resto: { fn: 'Sami', ln: 'A', ph: '0933' } });
await put('orders/o1', { rid: 'R1', status: 3, doneAt: at, createdAt: at - 1000, sub: 10, no: '1' });
await put('orders/o2', { rid: 'R1', status: 3, doneAt: at + 1, createdAt: at - 1000, sub: 20, paid: 'wallet', no: '2' });
await put('orders/o3', { rid: 'R1', status: -1, doneAt: at + 2, sub: 50, no: '3' });
await put('orders/o4', { rid: 'R2', status: 3, doneAt: at + 3, createdAt: at - 1000, sub: 40, no: '4' });
await put('orders/o6', { rid: 'sample1', status: 3, doneAt: at, sub: 7, no: '6' });
await put('wallets/R1', { bal: 2500, op: 'claim', ref: 'o2', at: 1 });
await put('wallets/R3', { bal: 700, op: 'claim', ref: 'old', at: 1 });
await put('tx/o2', { oid: 'o2', to: ['R1'], sh: { R1: 1800 }, cl: { R1: true }, at: at - 3600e3 });
await put('invgen/state', { cur: W0, curId: '', fin: W0 - 7 * DAY, fcur: '', scan: false, scur: null });
const before = JSON.stringify([await get('orders/o1'), await get('orders/o2'), await get('wallets/R1')]);
const run = async now => { for (let i = 0; i < 60; i++) { resetMem(); const r = await runInvoices(ENV, { now, force: true }); if (r.idle) return r; } throw new Error('boucle'); };
await run(W1 + 7 * DAY + 3 * 36e5);
const N = f => f && +(f.integerValue ?? f.doubleValue);
const i1 = await get(`inv/i_${W0}_R1`), i2 = await get(`inv/i_${W0}_R2`), i3 = await get(`inv/i_${W0}_R3`);
t('invoices created through the real Firestore REST API', !!(i1 && i2 && i3));
t('R1: amounts, own commission 10 %', i1 && N(i1.n) === 2 && N(i1.salesC) === 3000 && N(i1.commC) === 300 && N(i1.walC) === 1800 && N(i1.cashCommC) === 100, i1);
t('R1: previous balance on the first invoice (25,00 − 18,00)', i1 && N(i1.prevC) === 700 && N(i1.netC) === 1800 + 700 - 100, i1 && i1.prevC);
t('R2: general restaurant commission 12 %', i2 && N(i2.commC) === 480 && N(i2.netC) === -480, i2);
t('R3: no orders, old balance → previous-balance invoice', i3 && N(i3.n) === 0 && N(i3.prevC) === 700, i3);
t('awaiting validation, not visible to the restaurant', i1.status.stringValue === 'pending' && i1.pub.booleanValue === false && N(i1.rev) === 1);
const bf = i1.buyer?.mapValue?.fields || {};
t('buyer details frozen in the invoice', bf.ph?.stringValue === '0933' && /Soue/.test(bf.zone?.stringValue || '') && bf.name?.stringValue === 'Chez Sami', i1.buyer);
t('order lines stored as a real list (not text)', (i1.lines?.arrayValue?.values || []).length === 2 && i1.lines.arrayValue.values[0].mapValue.fields.oid.stringValue === 'o1', i1.lines);
t('Speed details and logo frozen', i1.seller?.mapValue?.fields?.name?.stringValue === 'Speed SARL' && i1.logo?.stringValue === 'h1', i1.seller);
const l1 = await get(`invlog/i_${W0}_R1_1`); t('history line written by the automatic service', l1 && l1.by.stringValue === 'speed-auto' && l1.act.stringValue === 'gen');
t('previous-balance marker', (await get('invprev/R1'))?.inv?.stringValue === `i_${W0}_R1`);
t('orders and balances untouched', JSON.stringify([await get('orders/o1'), await get('orders/o2'), await get('wallets/R1')]) === before);
t('no invoice for sample restaurants', !(await get(`inv/i_${W0}_sample1`)));
await fetch(`${FS}/inv/i_${W0}_R1?updateMask.fieldPaths=status`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { status: { stringValue: 'validated' } } }) });
await del('invgen/state'); await put('invgen/state', { cur: W0, curId: '', fin: W0 - 7 * DAY, fcur: '', scan: false, scur: null });
await run(W1 + 7 * DAY + 4 * 36e5);
t('re-run from scratch (state lost): no double invoice, no second previous balance, validated one untouched', (await get(`inv/i_${W0}_R1`)).status.stringValue === 'validated' && N((await get(`inv/i_${W1}_R1`))?.prevC || { integerValue: '0' }) === 0);
console.log(`\n${pass} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
