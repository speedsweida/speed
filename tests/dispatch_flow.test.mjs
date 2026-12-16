// Smart Dispatch côté serveur, contre l'émulateur Firestore : la simulation écrit seulement dans « dsim » / « dstat »,
// jamais dans les commandes ; rien ne tourne quand le mode est « off ».
import { runDispatch } from '../workers/dispatch/run.js';
import { signed, KEY } from './sim/fakedb.mjs';
const P = 'speed-disp', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
const enc = v => typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { stringValue: String(v) };
const put = (p, o) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async p => { const r = await fetch(`${FS}/${p}`, { headers: H }); return r.status === 404 ? null : (await r.json()).fields; };
const now = Date.now(), ENV = { EMU: '1', FS_BASE: FS, PROJECT: P };
await put('config/dispatch', { mode: 'off' });
await put('orders/o1', { service: 'food', status: 0, rid: 'R1', rstatus: 'ready', from: 'soueida-centre', to: 'soueida-hay-al-maqasim', no: '101', prepAt: now, prep: 10 });
await put('orders/o2', { service: 'taxi', status: 1, pid: 'd2', from: 'soueida-centre', to: 'shahba', no: '102' });
await put('pos/d1', { lat: 32.705, lon: 36.569, hd: 0, at: now, on: true, veh: 0 });
await put('pos/d2', { lat: 32.70, lon: 36.57, hd: 0, at: now, on: true, veh: 0 });
let r = await runDispatch(ENV, { now });
t('mode off: nothing runs', r.skipped === 'off' && !(await get('dsim/o1')), r);
await put('config/dispatch', { mode: 'sim', lead: 10, maxBatch: 2 });
const before = JSON.stringify(await get('orders/o1'));
r = await runDispatch(ENV, { now }); const s = await get('dsim/o1');
t('simulation: decision recorded for the open order', s && s.action.stringValue === 'offer' && s.best.mapValue.fields.pid.stringValue === 'd1', s);
t('simulation compares with the old system (nearest as the crow flies)', s && s.old && s.old.mapValue.fields.pid, s && s.old);
t('simulation never touches the order', JSON.stringify(await get('orders/o1')) === before);
const a = await get('dsim/o2'); t('real outcome recorded for comparison (driver who accepted)', a && a.actual.stringValue === 'd2', a);
const st = await get('dstat/' + new Date(now).toISOString().slice(0, 10)); t('daily counters updated', st && +st.runs.integerValue === 1, st);
await put('config/dispatch', await signed({ mode: 'live', liveOn: true }));
const b2 = JSON.stringify(await get('orders/o1')); await runDispatch(ENV, { now: now + 1000 });
t('« live » requested but not authorized: still simulation only, orders untouched', JSON.stringify(await get('orders/o1')) === b2);
// mode réel préparé : seulement avec l'autorisation explicite (DISPATCH_LIVE) — test sur des données fictives de l'émulateur
await put('pros/d1', { status: 'approved', online: true, skills: ['food'], rad: 12, at: 'soueida-centre', seen: now });
r = await runDispatch({ ...ENV, DISPATCH_LIVE: '1', CODE_KEY: KEY, NO_ROADS: '1', FAKE_PUSH: '1' }, { now: now + 2000 });
const o1 = await get('orders/o1');
t('authorized live mode: the server offers the order to the chosen driver', r.offers === 1 && o1.disp && o1.disp.mapValue.fields.pid.stringValue === 'd1' && o1.disp.mapValue.fields.srv, [r, o1 && o1.disp]);
r = await runDispatch({ ...ENV, DISPATCH_LIVE: '1', CODE_KEY: KEY, NO_ROADS: '1', FAKE_PUSH: '1' }, { now: now + 3000 });
t('no second offer while the first one is running', !r.offers, r);
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
