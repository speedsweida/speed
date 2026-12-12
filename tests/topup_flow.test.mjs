// Parcours complet de recharge par e-mail, contre l'émulateur Firestore avec les VRAIES règles et un faux serveur SMTP :
// demande du client → alerte à l'équipe → validation finance → code unique par e-mail → utilisation unique → renvoi limité.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { handle, hashCode } from '../workers/topup/core.js';
import { fakeSmtp, nodeConnect, htmlOf } from './smtp_fake.mjs';
const P = 'speed-topup';
const env0 = await initializeTestEnvironment({ projectId: P, firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = (uid, email) => { const n = Math.floor(Date.now() / 1000); return b64u({ alg: 'none', typ: 'JWT' }) + '.' + b64u({ iss: 'https://securetoken.google.com/' + P, aud: P, sub: uid, user_id: uid, email, email_verified: true, iat: n, exp: n + 3600, auth_time: n, firebase: { sign_in_provider: 'password', identities: {} } }) + '.'; };
const S = await fakeSmtp({ pass: 'secret-ovh' });
const KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
const ENV = { FS_BASE: `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(S.port), SMTP_USER: 'topup@speedsweida.com', SMTP_PASS: 'secret-ovh', TOPUP_KEY: KEY, ADMIN_TO: 'topup@speedsweida.com' };
const call = async (path, t, id, env = ENV) => { const r = await handle(new Request('https://speed-topup.example' + path, { method: 'POST', headers: { Origin: 'https://speedsweida.com', Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }), env, { connect: nodeConnect }); return [r.status, await r.json()]; };
await env0.withSecurityRulesDisabled(async c => { const f = c.firestore();
  await f.doc('admins/fin').set({ role: 'staff', active: true, perms: { finance: true } });
  await f.doc('config/tarifs').set({ rate: 134.5, cur: 'SYP' }); });
const cli = env0.authenticatedContext('lina', { email: 'lina@exemple.com' }).firestore();
const TC = tok('lina', 'lina@exemple.com'), TF = tok('fin', 'fin@speedsweida.com'), TX = tok('pirate', 'p@x.y');

await cli.doc('buyreq/r1').set({ uid: 'lina', amt: 1500, ref: 'SC-2026-77', name: 'لينا', phone: '0999', status: 'pending', at: Date.now(), em: 'lina@exemple.com' });
let [s, j] = await call('/topup/notify', TC, 'r1');
t('client request → the team is alerted by e-mail', s === 200 && S.mails.length === 1 && S.mails[0].to === 'topup@speedsweida.com', [s, j]);
const ah = htmlOf(S.mails[0]?.data || '');
t('alert shows identity, e-mail, amount and payment reference', ah.includes('لينا') && ah.includes('lina@exemple.com') && ah.includes('$15.00') && ah.includes('SC-2026-77'));
[s, j] = await call('/topup/notify', TC, 'r1'); t('alert sent only once per request', s !== 200 && S.mails.length === 1, [s, j]);
[s, j] = await call('/topup/approve', TC, 'r1'); t('a client cannot validate his own request', s === 403 && S.mails.length === 1, [s, j]);
[s, j] = await call('/topup/approve', TX, 'r1'); t('a stranger cannot validate', s >= 400 && S.mails.length === 1, [s, j]);
[s, j] = await call('/topup/approve', TF, 'r1');
t('finance validates → code e-mailed to the client from topup@', s === 200 && j.mail === 'sent' && S.mails.length === 2 && S.mails[1].to === 'lina@exemple.com' && S.mails[1].from === 'topup@speedsweida.com', [s, j]);
const h = htmlOf(S.mails[1]?.data || ''), code = (h.match(/SPD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/) || [])[0];
t('sender shown as « Speed Top-Up »', (S.mails[1]?.data || '').includes('From: =?UTF-8?B?' + Buffer.from('Speed Top-Up').toString('base64')));
t('Arabic e-mail with logo, amount and code', !!code && h.includes('dir="rtl"') && h.includes('cid:speedlogo') && h.includes('201,750 ل.س'));
[s, j] = await call('/topup/approve', TF, 'r1'); t('second validation refused (one code per request)', s === 409 && S.mails.length === 2, [s, j]);
let st = {}; await env0.withSecurityRulesDisabled(async c => { st = (await c.firestore().doc('buyreq/r1').get()).data(); });
t('request is coded, the code is stored only encrypted', st.status === 'coded' && st.mail === 'sent' && st.vh && !JSON.stringify(st).includes(code), st);
[s, j] = await call('/topup/resend', TF, 'r1'); t('resend refused before one minute', s === 429 && S.mails.length === 2, [s, j]);
await env0.withSecurityRulesDisabled(async c => { await c.firestore().doc('buyreq/r1').update({ mailAt: Date.now() - 120000 }); });
[s, j] = await call('/topup/resend', TF, 'r1');
const code2 = (htmlOf(S.mails[2]?.data || '').match(/SPD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/) || [])[0];
t('resend sends THE SAME code', s === 200 && code2 === code, [s, j, code2]);
const h1 = await hashCode(code);
{ const b = cli.batch(); b.set(cli.doc('vouchers/' + h1), { used: true, usedBy: 'lina', usedAt: Date.now() }, { merge: true }); b.set(cli.doc('wallets/lina'), { bal: 1500, op: 'redeem', ref: h1, at: Date.now() }, { merge: true });
  let ok = true; try { await b.commit(); } catch (e) { ok = false; } t('the client tops up his wallet with the code (+$15)', ok); }
{ const b = cli.batch(); b.set(cli.doc('vouchers/' + h1), { used: true, usedBy: 'lina', usedAt: Date.now() + 1 }, { merge: true }); b.set(cli.doc('wallets/lina'), { bal: 3000, op: 'redeem', ref: h1, at: Date.now() }, { merge: true });
  let ok = true; try { await b.commit(); } catch (e) { ok = false; } t('the same code cannot be used twice', !ok); }
await env0.withSecurityRulesDisabled(async c => { await c.firestore().doc('buyreq/r1').update({ mailAt: Date.now() - 120000 }); });
[s, j] = await call('/topup/resend', TF, 'r1'); t('no resend once the code is used', s === 409, [s, j]);
// échec de livraison : mauvais mot de passe SMTP → la demande garde son code, marquée « échec », renvoyable
await cli.doc('buyreq/r2').set({ uid: 'lina', amt: 500, ref: 'SC-2', name: 'لينا', status: 'pending', at: Date.now(), em: 'lina@exemple.com' });
[s, j] = await call('/topup/approve', TF, 'r2', { ...ENV, SMTP_PASS: 'faux' });
await env0.withSecurityRulesDisabled(async c => { st = (await c.firestore().doc('buyreq/r2').get()).data(); });
t('delivery failure is recorded (code kept for a resend)', s === 502 && st.status === 'coded' && st.mail === 'failed' && /535/.test(st.mailErr), [s, j, st]);
await env0.withSecurityRulesDisabled(async c => { await c.firestore().doc('buyreq/r2').update({ mailAt: Date.now() - 120000 }); });
[s, j] = await call('/topup/resend', TF, 'r2'); t('resend after a failure works', s === 200 && j.mail === 'sent', [s, j]);
// sans e-mail : pas de code (le crédit direct reste possible)
await cli.doc('buyreq/r3').set({ uid: 'lina', amt: 500, ref: 'SC-3', name: 'لينا', status: 'pending', at: Date.now() });
[s, j] = await call('/topup/approve', TF, 'r3'); t('no e-mail address → no code, explicit message', s === 422, [s, j]);
[s, j] = await call('/topup/test', TF, 'test');
t('test e-mail to the team mailbox (fake code marked TEST)', s === 200 && S.mails.at(-1).to === 'topup@speedsweida.com' && htmlOf(S.mails.at(-1).data).includes('SPD-TEST-TEST-TEST'), [s, j]);
[s, j] = await call('/topup/test', TC, 'test'); t('a client cannot trigger a test e-mail', s === 403, [s, j]);
let logs = []; await env0.withSecurityRulesDisabled(async c => { logs = (await c.firestore().collection('topuplog').get()).docs.map(d => d.data().op); });
t('every step is in the admin history', ['notify', 'code', 'mail', 'resend'].every(o => logs.includes(o)), logs);
const bad = await handle(new Request('https://x/topup/approve', { method: 'POST', headers: { Origin: 'https://pirate.example', Authorization: 'Bearer ' + TF }, body: '{"id":"r1"}' }), ENV, { connect: nodeConnect });
t('calls from another website refused', bad.status === 403);
S.close(); await env0.cleanup(); console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
