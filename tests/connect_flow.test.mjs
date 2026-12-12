// Speed Connect (serveur) : autorisations, identifiants TURN temporaires (seulement après acceptation, valables la durée restante),
// limite de durée comptée par le serveur, protections contre les abus, quota Cloudflare (arrêt à 95 %), tâche planifiée (appels oubliés,
// seuils 50/75/90/95 %). Émulateurs Firebase ; TURN simulé (FAKE_TURN) ; aucun appel réel à Cloudflare.
import { handle } from '../workers/security/core.js';
import { connectCron, usageOf } from '../workers/connect/connect.js';
const AU = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1', PJ = 'speed-test', FS = `http://127.0.0.1:8080/v1/projects/speed-connect/databases/(default)/documents`;
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const post = async (u, b) => (await (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json());
const user = async e => post(AU + '/accounts:signUp?key=fake-key', { email: e, password: 'secret12', returnSecureToken: true });
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : typeof v === 'object' ? (Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } }) : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const put = (p, o) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async p => { const r = await fetch(`${FS}/${p}`, { headers: H }); if (r.status !== 200) return null; const j = await r.json(); return Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)])); };
const del = p => fetch(`${FS}/${p}`, { method: 'DELETE', headers: H });
const sent = [], ENV = { EMU: '1', PROJECT: PJ, IDT_BASE: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', FS_BASE: FS, API_KEY: 'fake-key', FAKE_PUSH: '1', FAKE_TURN: '1', TURN_KEY_ID: 'k', TURN_KEY_API_TOKEN: 't' };
const ev = async (tok, path, b, env = ENV) => { const r = await handle(new Request('https://x' + path, { method: 'POST', headers: { Origin: 'https://speedsweida.com', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), env, { sent }); return [r.status, await r.json()]; };
const [C, D, R, X, A, C2] = await Promise.all(['c@x.t', 'd@x.t', 'r@x.t', 'x@x.t', 'a@x.t', 'c2@x.t'].map(user));
const tok = u => put('push/' + u.localId, { t: { w1: { tok: 'w-' + u.localId, k: 'web', app: 'go', lang: 'fr', at: 1 } } });
await Promise.all([C, D, R, A].map(tok));
await put('admins/' + A.localId, { role: 'staff', active: true, perms: { support: true } });
const now = Date.now();
await put('orders/o1', { cid: C.localId, pid: D.localId, rid: R.localId, service: 'food', status: 2, no: '301' });
await put('orders/o2', { cid: C.localId, pid: D.localId, service: 'taxi', status: 3, no: '302' });
await put('orders/o3', { cid: C2.localId, rid: R.localId, service: 'food', status: 0, no: '303' });

// ---------- non configuré / désactivé ----------
let [s, j] = await ev(C.idToken, '/c/start', { oid: 'o1', with: 'p' }, { ...ENV, TURN_KEY_ID: '' }); t('no TURN secrets → calls unavailable', s === 503, [s, j]);
[s, j] = await ev(C.idToken, '/c/start', { oid: 'o1', with: 'p' }); t('calls disabled in Speed Admin → refused', s === 403, [s, j]);
await put('config/connect', { on: true, max: 120, hidePh: true });
// ---------- autorisations ----------
[s, j] = await ev(X.idToken, '/c/start', { oid: 'o1', with: 'p' }); t('a stranger cannot call the driver of an order', s === 403, [s, j]);
[s, j] = await ev(C.idToken, '/c/start', { oid: 'o2', with: 'p' }); t('finished order → no call', s === 403 && /terminée/.test(j.err), [s, j]);
[s, j] = await ev(C2.idToken, '/c/start', { oid: 'o3', with: 'p' }); t('no driver yet → no call to a driver', s === 403, [s, j]);
[s, j] = await ev(C.idToken, '/c/start', { oid: 'o1', with: 'c' }); t('cannot call oneself', s === 403, [s, j]);
[s, j] = await ev(C.idToken, '/c/start', { oid: 'o1', with: 'p' }); t('client → driver of an active order: allowed', s === 200 && j.id && j.max === 120, [s, j]);
const id1 = j.id;
t('the driver is notified of the incoming call', sent.some(x => x.uid === D.localId && x.title.includes('Appel entrant')), sent.slice(-2));
let v = await get('vcall/' + id1); t('call record: identifiers only, no phone number', v && v.from === C.localId && v.to === D.localId && v.st === 'ring' && !('cphone' in v) && !('pphone' in v) && !Object.values(v).some(x => typeof x === 'string' && /\d{8,}/.test(x)), v);
[s, j] = await ev(C.idToken, '/c/ice', { id: id1 }); t('no TURN credentials before the call is answered', s === 409, [s, j]);
[s, j] = await ev(C.idToken, '/c/answer', { id: id1 }); t('the caller cannot answer his own call', s === 403, [s, j]);
[s, j] = await ev(X.idToken, '/c/answer', { id: id1 }); t('a stranger cannot answer', s === 403, [s, j]);
[s, j] = await ev(D.idToken, '/c/answer', { id: id1 }); t('the driver answers', s === 200 && j.max === 120, [s, j]);
[s, j] = await ev(D.idToken, '/c/ice', { id: id1 }); t('TURN credentials: relay only, valid for the remaining time + 10 s', s === 200 && j.iceServers.length && j.ttl <= 130 && j.ttl >= 120 && j.iceServers.every(x => x.urls.every(u => /^turns?:/.test(u))), [s, j]);
[s, j] = await ev(X.idToken, '/c/ice', { id: id1 }); t('a stranger never gets TURN credentials', s === 403, [s, j]);
t('credentials stay server-side (vcallsec unreadable by apps, written)', !!(await get('vcallsec/' + id1)));
[s, j] = await ev(R.idToken, '/c/start', { oid: 'o1', with: 'p' }); t('busy: the driver is already in a call', s === 409, [s, j]);
// ---------- fin : durée comptée par le serveur, plafonnée à la durée maximale ----------
await put('vcall/' + id1, { ...(await get('vcall/' + id1)), startAt: Date.now() - 500000 });  // appel « oublié » bien au-delà de 120 s
[s, j] = await ev(C.idToken, '/c/end', { id: id1 }); t('server-side duration capped at 120 s', s === 200 && j.st === 'ended' && j.dur === 120, [s, j]);
const day = new Date().toISOString().slice(0, 10), mon = day.slice(0, 7);
let st = await get('vcallstats/' + day); t('statistics: calls, accepted, duration', st && st.n === 1 && st.acc === 1 && st.sec === 120, st);
let u = await get('connectusage/' + mon); t('server usage estimate (16 KB/s + set-up)', u && u.estBytes === 64000 + 120 * 16000, u);
[s, j] = await ev(C.idToken, '/c/end', { id: id1 }); t('ending twice changes nothing', s === 200 && j.dur === 120, [s, j]);
// ---------- abus ----------
[s, j] = await ev(C.idToken, '/c/start', { oid: 'o1', with: 'r' }); t('20 s between two calls (anti-abuse)', s === 429, [s, j]);
// ---------- client ↔ restaurant, refus, appel manqué ----------
[s, j] = await ev(C2.idToken, '/c/start', { oid: 'o3', with: 'r' }); t('client → restaurant (order not yet accepted): allowed', s === 200, [s, j]);
const id2 = j.id; [s, j] = await ev(R.idToken, '/c/end', { id: id2, why: 'decline' }); t('declined', j.st === 'declined', [s, j]);
await put('vcall/vold1', { from: D.localId, to: R.localId, oid: 'o1', kind: 'pr', label: 'n° 301', st: 'ring', at: Date.now() - 120000, max: 120 });
await put('vcall/vold2', { from: R.localId, to: D.localId, oid: 'o1', kind: 'pr', label: 'n° 301', st: 'live', at: Date.now() - 400000, startAt: Date.now() - 380000, max: 120 });
let out = await connectCron(ENV, { sent }); t('scheduled task: forgotten calls closed', out.swept === 2, out);
t('unanswered → missed (notified)', (await get('vcall/vold1')).st === 'missed' && sent.some(x => x.uid === R.localId && x.title.includes('manqué')));
t('forgotten live call → ended at the limit (120 s)', (await get('vcall/vold2')).dur === 120);
// ---------- Speed Support ----------
await put('sup/s1', { uid: C2.localId, st: 'open', name: 'Lina' });
[s, j] = await ev(C2.idToken, '/c/start', { sup: 's1' }); t('user → support without an assigned agent: refused (message instead)', s === 409, [s, j]);
[s, j] = await ev(A.idToken, '/c/start', { sup: 's1' }); t('support agent → user of the conversation: allowed', s === 200, [s, j]);
await ev(A.idToken, '/c/end', { id: j.id });
[s, j] = await ev(X.idToken, '/c/start', { sup: 's1' }); t('a stranger cannot call through someone else’s conversation', s === 403, [s, j]);
// ---------- quota : 95 % → nouveaux appels refusés ; seuils dans Speed Admin ----------
t('usage: the larger of measured / estimated is retained', usageOf({ cfBytes: 100e9, estBytes: 300e9 }).used === 300e9 && usageOf({ cfBytes: 500e9, estBytes: 1 }).level === 'info');
await put('connectusage/' + mon, { cfBytes: 951e9, estBytes: 10e9, cfAt: Date.now() });
await put('orders/o4', { cid: C2.localId, pid: D.localId, service: 'taxi', status: 1, no: '304' });
[s, j] = await ev(C2.idToken, '/c/start', { oid: 'o4', with: 'p' }); t('95 % of the Cloudflare quota → new calls suspended', s === 429 && j.err === 'quota', [s, j]);
await connectCron(ENV, { sent });
const al = await Promise.all([50, 75, 90, 95].map(p => get(`alerts/connect_${mon}_${p}`)));
t('alerts 50 / 75 / 90 / 95 % created once each', al.every(Boolean) && al[3].lvl === 'stop', al);
await put('connectusage/' + mon, { cfBytes: 0, estBytes: 0 });
// restaurant appelé : le propriétaire ET ses employés « commandes » sonnent ; le premier qui répond prend l'appel
await put('connectusage/' + mon, { cfBytes: 0, estBytes: 0 });
const [C3, S1] = await Promise.all(['c3@x.t', 's1@x.t'].map(user)); await tok(S1);
await put('staff/' + S1.localId, { rid: R.localId, perms: ['orders'], name: 'Employé' });
await put('orders/o5', { cid: C3.localId, rid: R.localId, service: 'food', status: 0, no: '305' });
[s, j] = await ev(C3.idToken, '/c/start', { oid: 'o5', with: 'r' }); const id5 = j.id;
v = await get('vcall/' + id5); t('restaurant staff ring too (tos)', s === 200 && JSON.stringify(v.tos || '').includes(S1.localId) && JSON.stringify(v.tos || '').includes(R.localId), [s, j, v]);
t('restaurant staff notified of the incoming call', sent.some(x => x.uid === S1.localId && x.title.includes('Appel entrant')));
[s, j] = await ev(S1.idToken, '/c/answer', { id: id5 }); t('a restaurant employee answers', s === 200, [s, j]);
v = await get('vcall/' + id5); t('the employee who answered becomes the participant', v.to === S1.localId && v.st === 'live', v);
[s, j] = await ev(S1.idToken, '/c/ice', { id: id5 }); t('… and gets TURN credentials', s === 200 && j.iceServers.length, [s, j]);
[s, j] = await ev(R.idToken, '/c/ice', { id: id5 }); t('the owner who did not answer gets none', s === 403, [s, j]);
[s, j] = await ev(S1.idToken, '/c/end', { id: id5, why: 'fail-rtc' }); t('a technical failure is recorded with its reason', j.st === 'failed' && (await get('vcall/' + id5)).why === 'fail-rtc', [s, j]);
// test réel de connexion (propriétaire seulement ; ici TURN simulé, statistiques non configurées)
[s, j] = await ev(A.idToken, '/c/diag', {}); t('connection test: owner only', s === 403, [s, j]);
await put('admins/boss', { role: 'owner' }); const B = await user('boss@x.t'); await put('admins/' + B.localId, { role: 'owner' }); globalThis.__SPEED_OWNER = B.localId;   // le propriétaire identifié par son UID
[s, j] = await ev(B.idToken, '/c/diag', {}); t('connection test: TURN credentials generated then revoked, no secret returned', s === 200 && j.turn.ok && j.turn.revoked && j.cf.set === false && !JSON.stringify(j).includes('credential'), [s, j]);
console.log(`\n${pass} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
