// Données FICTIVES pour les écrans du règlement chauffeurs : le vrai calcul du serveur est lancé sur une base en mémoire, puis la base est affichée en JSON.
import { mem } from './memio.mjs';
import { runDrivers, resetMem } from '../../workers/invoices/drivers.js';
import { weekStart, DAY } from '../../js/drvcalc.js';
const NOW = Date.now(), W0 = weekStart(NOW), W1 = W0 - 7 * DAY, H = 36e5, S = {}, bal = {};
const put = (p, d) => { S[p] = d; }; let n = 100;
const ride = (u, at, x, cl = true) => { const id = 'z' + ++n, o = { pid: u, pname: '', cid: 'c1', cname: 'زبون', status: 3, service: 'taxi', from: 'soueida-centre', to: 'shahba', km: 4, total: 1.2, createdAt: at - 1500e3, doneAt: at, no: String(n), pay: 'cash', ...x };
  put('orders/' + id, o); if (o.paid === 'wallet') { const sub = o.service === 'food' ? o.sub : 0, tip = o.tip || 0, sh = Math.round((o.total - sub - tip) * 85 + tip * 100); put('tx/' + id, { oid: id, cid: 'c1', to: [u], sh: { [u]: sh }, cl: cl ? { [u]: true } : {}, at }); if (cl) bal[u] = (bal[u] || 0) + sh; } };
const food = (fee, sub, x) => ({ service: 'food', rid: 'resto1', rname: 'مطعم الشام', fee, sub, total: +(fee + sub).toFixed(2), rstatus: 'picked', ...x });
[['drv1', 'كمال نصر', 'fl1'], ['drv2', 'رامي حمدان', ''], ['drv3', 'وائل عزام', ''], ['drv4', 'سامر الأطرش', 'fl1'], ['drv5', 'ليث غانم', ''], ['drv6', 'فادي الحلبي', 'fl1'], ['drv7', 'نادر شقير', '']].forEach(([u, name, fleet]) => { put('pros/' + u, { name, status: 'approved', skills: ['taxi', 'food'], at: 'soueida-centre', rad: 10, veh: 2, online: false, ...(fleet ? { fleet, fleetName: 'أسطول الجبل' } : {}), updatedAt: NOW }); put('private/' + u, { role: 'pro', pro: { fn: name.split(' ')[0], ln: name.split(' ')[1], ph: '0933000000', at: NOW - 90 * DAY } }); bal[u] = 0; });
put('config/tarifs', { comm: 15, rcomm: 12, rate: 110 }); put('config/dset', { on: true }); put('config/cash', {});
put('fleets/fl1', { name: 'أسطول الجبل', status: 'approved', owner: 'نزار', vehicles: [], code: 'ABC123' }); put('private/fl1', { role: 'fleet', fleet: { fn: 'نزار', ln: 'ب', ph: '0944' } });
for (let d = 0; d < 6; d++) { const t = W1 + d * DAY; [10, 12, 15, 18].forEach((h, i) => ride('drv1', t + h * H, i % 2 ? food(0.9 + i * .1, 4 + d, i === 3 ? { paid: 'wallet', pay: 'wallet', fleet: 'fl1' } : { fleet: 'fl1' }) : { total: 1.4 + i * .3, fleet: 'fl1', ...(i === 0 ? { paid: 'wallet', pay: 'wallet', tip: .2 } : {}) })); }
for (let d = 0; d < 4; d++) { ride('drv2', W1 + d * DAY + 11 * H, food(1.1, 6, { paid: 'wallet', pay: 'wallet' })); ride('drv2', W1 + d * DAY + 13 * H, { total: 2.1, paid: 'wallet', pay: 'wallet' }); }
for (let d = 0; d < 5; d++) ride('drv3', W1 + d * DAY + 11 * H, { total: 3 }); ride('drv3', W1 + 14 * H, { total: 1.5, paid: 'wallet', pay: 'wallet' });
ride('drv4', W1 + 2 * DAY, { total: 2.4, paid: 'wallet', pay: 'wallet', fleet: 'fl1' }); ride('drv4', W1 + 3 * DAY, food(1, 5, { fleet: 'fl1' }));
// drv6 : accord de flotte accepté ; drv7 : codes promo (Speed, puis restaurant) et une course en espèces envoyée en retard, sa semaine étant déjà réglée
for (let d = 0; d < 3; d++) ride('drv6', W1 + d * DAY + 12 * H, { total: 4, paid: 'wallet', pay: 'wallet', fleet: 'fl1' }); put('dspay/drv6', { uid: 'drv6', fleet: 'fl1', st: 'ok', n: 2, at: W1 - 2 * DAY, okAt: W1 - 2 * DAY, by: 'drv6' }); put('payacc/fl1', { acc: 'f1ee7acc0011', name: 'نزار ب', n: 1, at: W1 });
for (let d = 0; d < 2; d++) ride('drv7', W1 + d * DAY + 12 * H, { total: 5, paid: 'wallet', pay: 'wallet' }); ride('drv7', W1 + 3 * DAY, { total: 4, cdisc: 1, cpn: 'SPEED1' }); ride('drv7', W1 + 4 * DAY, { ...food(2, 6), total: 7.5, cdisc: 0.5, cpn: 'SHAM', cdby: 'resto1' });
ride('drv7', W1 - 2 * DAY, { total: 3 }); put('dacct/drv7', { name: 'نادر شقير', upto: W1, owedC: 0, respC: 0, cashC: 0, last: '', at: W1 }); put('payacc/drv7', { acc: '77aa88bb99cc', name: 'نادر شقير', n: 1, at: W1 });
bal.drv5 = 1450; put('wd/wOld', { uid: 'drv5', amt: 600, to: '0933111222', name: 'ليث غانم', status: 'pending', at: W1 - 9 * DAY }); put('wd/wDone', { uid: 'drv1', amt: 500, to: '0933', status: 'done', at: W1 - 20 * DAY });
put('cashset/v1', { who: 'drv1', kind: 'd', name: 'كمال', amt: 1, at: W1 + DAY, by: 'x' });
put('payacc/drv1', { acc: 'a7f39c21e5b84d60', name: 'كمال نصر', n: 1, at: W1 }); put('payacc/drv2', { acc: 'c0de5511aa902b7f', name: 'رامي حمدان', n: 2, at: NOW - 2 * DAY }); put('payacc/drv5', { acc: '99aa11bb22cc33dd', name: 'ليث غانم', n: 1, at: W1 });
Object.entries(bal).forEach(([u, b]) => put('wallets/' + u, { bal: b, op: 'claim', ref: 'x', at: W1 })); put('dsgen/state', { cur: W1, curId: '', fin: W1 - 7 * DAY, stage: 'd', fcur: '', scan: false });
const io = mem(S); for (let i = 0; i < 99; i++) { resetMem(); if ((await runDrivers({}, { io, now: Math.max(NOW, W0 + 3 * H), force: true, fetch: async () => ({ ok: true }), notify: async () => 0 })).idle) break; }
// courses de la semaine en cours : après le calcul
const before = new Set(io.M.keys()); n = 900; for (const k of Object.keys(S)) delete S[k]; const b0 = bal.drv1; ride('drv1', Math.max(W0 + 60e3, NOW - 3 * H), { total: 2, paid: 'wallet', pay: 'wallet' }); ride('drv1', Math.max(W0 + 61e3, NOW - 2 * H), food(1.2, 5)); Object.entries(S).forEach(([p, d]) => io.up(p, d)); io.up('wallets/drv1', { bal: io.d('wallets/drv1').bal + bal.drv1 - b0 });
const out = {}; for (const [p, e] of io.M) { const [c, id] = p.split('/'); (out[c] = out[c] || {})[id] = e.d; } console.log(JSON.stringify(out));
