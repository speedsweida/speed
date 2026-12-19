// Confirmation d'e-mail et « mot de passe oublié » de bout en bout, contre les émulateurs Firebase
// (Authentication + Firestore) et un faux serveur SMTP : aucun vrai compte, aucun vrai e-mail.
import { handle, LIM } from '../workers/security/core.js';
import { fakeSmtp, nodeConnect, htmlOf } from './smtp_fake.mjs';
const AU = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1', PJ = 'speed-test', FSP = 'speed-sec';
const FS = `http://127.0.0.1:8080/v1/projects/${FSP}/databases/(default)/documents`;
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
const S = await fakeSmtp({ user: 'noreply@speedsweida.com', pass: 'secret-noreply' });
const ENV = { EMU: '1', PROJECT: PJ, IDT_BASE: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com'.replace('/identitytoolkit.googleapis.com', '/identitytoolkit.googleapis.com'), FS_BASE: FS, API_KEY: 'fake-key',
  SMTP_HOST: '127.0.0.1', SMTP_PORT: String(S.port), SMTP_USER: 'noreply@speedsweida.com', SMTP_PASS: 'secret-noreply', SENDER_NAME: 'Speed Security', CODE_KEY: 'k-' + Math.random() };
ENV.IDT_BASE = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com';
const post = async (u, b, h = {}) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) }); return [r.status, await r.json().catch(() => ({}))]; };
const signUp = async (email, password) => (await post(AU + '/accounts:signUp?key=fake-key', { email, password, returnSecureToken: true }))[1];
const signIn = async (email, password) => post(AU + '/accounts:signInWithPassword?key=fake-key', { email, password, returnSecureToken: true });
const lookup = async idToken => (await post(AU + '/accounts:lookup?key=fake-key', { idToken }))[1].users[0];
const doc = async p => { const r = await fetch(FS + '/' + p, { headers: { Authorization: 'Bearer owner' } }); return r.status === 404 ? null : (await r.json()).fields; };
const list = async c => { const r = await fetch(FS + '/' + c + '?pageSize=300', { headers: { Authorization: 'Bearer owner' } }); return ((await r.json()).documents || []).map(d => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, Object.values(v)[0]]))); };
const call = async (path, body, { tok = '', env = ENV, ip = '10.0.0.1', origin = 'https://speedsweida.com' } = {}) => {
  const r = await handle(new Request('https://speed-security.example' + path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Test-IP': ip, ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) }), env, { connect: nodeConnect });
  return [r.status, await r.json()]; };
const codeOf = m => (htmlOf(m.data).match(/letter-spacing:10px[^>]*>(\d{6})</) || [])[1];
const last = () => S.mails[S.mails.length - 1];

// ---------- 1) confirmation de l'adresse ----------
const A = await signUp('amal@exemple.com', 'ancien-mdp');
let [s, j] = await call('/v/send', {}, { tok: A.idToken });
t('sign-up → 6-digit code e-mailed to the new address', s === 200 && S.mails.length === 1 && last().to === 'amal@exemple.com' && /^\d{6}$/.test(codeOf(last()) || ''), [s, j]);
const raw = last().data, html = htmlOf(raw), C1 = codeOf(last());
t('sent from noreply@ as « Speed Security » (not topup@)', last().from === 'noreply@speedsweida.com' && raw.includes(Buffer.from('Speed Security').toString('base64')), raw.slice(0, 200));
t('Arabic RTL e-mail with Speed logo, 5-minute validity and « never share » warning', html.includes('dir="rtl"') && html.includes('cid:speedlogo') && html.includes('5 دقائق') && html.includes('لا تشارك') && html.includes('رسالة آلية'));
const cd = await doc('seccode/v_' + A.localId);
t('code is never stored in clear (only an HMAC)', cd && !JSON.stringify(cd).includes(C1) && cd.h.stringValue.length === 64, cd);
[s, j] = await call('/v/send', {}, { tok: A.idToken });
t('resend refused before 60 seconds (with countdown)', s === 429 && j.wait > 0 && S.mails.length === 1, [s, j]);
[s, j] = await call('/v/check', { code: C1 === '000000' ? '111111' : '000000' }, { tok: A.idToken });
t('wrong code refused', s === 400 && /incorrect/.test(j.err), [s, j]);
[s, j] = await call('/v/check', { code: C1 }, { tok: A.idToken });
t('right code → account verified', s === 200 && j.verified === true, [s, j]);
const A2 = (await signIn('amal@exemple.com', 'ancien-mdp'))[1];
t('Firebase account now shows e-mail verified', (await lookup(A2.idToken)).emailVerified === true);
t('admin view: account marked verified', (await doc('secacct/' + A.localId)).ev.booleanValue === true);
t('code destroyed after use (single use)', (await doc('seccode/v_' + A.localId)) === null);

// ---------- essais limités, expiration, envois limités ----------
const B = await signUp('bilal@exemple.com', 'mdp-bilal');
await call('/v/send', {}, { tok: B.idToken, ip: '10.0.0.2' }); const CB = codeOf(last());
const wrong = CB === '999999' ? '888888' : '999999';
for (let i = 0; i < 4; i++) await call('/v/check', { code: wrong }, { tok: B.idToken, ip: '10.0.0.2' });
[s, j] = await call('/v/check', { code: wrong }, { tok: B.idToken, ip: '10.0.0.2' });
t('5th wrong attempt locks the code', s === 400 && /trop/.test(j.err), [s, j]);
[s, j] = await call('/v/check', { code: CB }, { tok: B.idToken, ip: '10.0.0.2' });
t('after lock, even the right code is refused (new code needed)', s === 400, [s, j]);
LIM.gap = 0; await call('/v/send', {}, { tok: B.idToken, ip: '10.0.0.2' }); const CB2 = codeOf(last());
await fetch(FS + '/seccode/v_' + B.localId + '?updateMask.fieldPaths=exp', { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { exp: { integerValue: String(Date.now() - 1000) } } }) });
[s, j] = await call('/v/check', { code: CB2 }, { tok: B.idToken, ip: '10.0.0.2' });
t('code expires after 5 minutes', s === 400 && /expir/.test(j.err), [s, j]);
let n = 0; for (let i = 0; i < 6; i++) { const [x] = await call('/v/send', {}, { tok: B.idToken, ip: '10.0.0.3' }); if (x === 200) n++; }
t('at most 5 codes per hour for one account', n <= 3 && S.mails.filter(m => m.to === 'bilal@exemple.com').length === 5, n);
LIM.gap = 60000;
{ const D = await signUp('dana@exemple.com', 'mdp-dana'), m0 = LIM.mailHour, k = S.mails.length; LIM.mailHour = 0; const [x, y] = await call('/v/send', {}, { tok: D.idToken, ip: '10.0.0.7' }); LIM.mailHour = m0; t('mailbox limit reached: clear answer, nobody locked out, address still to confirm', x === 429 && y.full === true && S.mails.length === k && (await doc('secacct/' + D.localId)).ev.booleanValue === false, [x, y]); }
[s, j] = await call('/v/send', {}, { tok: 'faux.jeton.x' });
t('no code without a real signed-in account', s === 401, [s, j]);
const P1 = await signUp('0991234567@tel.speed-sy.app', 'mdp-tel');
[s, j] = await call('/v/send', {}, { tok: P1.idToken });
t('phone-number accounts are not sent e-mails', s === 422, [s, j]);

// ---------- 2) mot de passe oublié ----------
const before = S.mails.length;
const [s1, j1] = await call('/r/start', { email: 'personne@exemple.com' }, { ip: '10.1.0.1' });
const [s2, j2] = await call('/r/start', { email: 'Amal@Exemple.com' }, { ip: '10.1.0.1' });
t('same answer whether the address has an account or not', s1 === 200 && s2 === 200 && JSON.stringify(j1) === JSON.stringify(j2), [j1, j2]);
t('no e-mail for an unknown address, one for the real account', S.mails.length === before + 1 && last().to === 'amal@exemple.com');
const R1 = codeOf(last());
t('reset e-mail in Arabic from « Speed Security »', htmlOf(last().data).includes('إعادة تعيين كلمة المرور') && last().from === 'noreply@speedsweida.com');
[s, j] = await call('/r/finish', { email: 'amal@exemple.com', code: R1 === '123123' ? '321321' : '123123', pw: 'nouveau-mdp' }, { ip: '10.1.0.1' });
t('wrong reset code refused, password unchanged', s === 400 && (await signIn('amal@exemple.com', 'ancien-mdp'))[0] === 200, [s, j]);
[s, j] = await call('/r/finish', { email: 'amal@exemple.com', code: R1, pw: '123' }, { ip: '10.1.0.1' });
t('too-short new password refused', s === 400, [s, j]);
[s, j] = await call('/r/finish', { email: 'amal@exemple.com', code: R1, pw: 'nouveau-mdp' }, { ip: '10.1.0.1' });
t('right code + new password → password changed', s === 200 && j.changed, [s, j]);
t('sign-in works with the new password', (await signIn('amal@exemple.com', 'nouveau-mdp'))[0] === 200);
t('old password no longer works', (await signIn('amal@exemple.com', 'ancien-mdp'))[0] !== 200);
t('confirmation e-mail sent after the change', htmlOf(last().data).includes('تم تغيير كلمة المرور') && last().to === 'amal@exemple.com');
[s, j] = await call('/r/finish', { email: 'amal@exemple.com', code: R1, pw: 'pirate-mdp' }, { ip: '10.1.0.1' });
t('reset code cannot be used twice', s === 400 && (await signIn('amal@exemple.com', 'nouveau-mdp'))[0] === 200, [s, j]);
const b2 = S.mails.length; [s, j] = await call('/r/start', { email: '0991234567@tel.speed-sy.app' }, { ip: '10.1.0.2' });
t('phone accounts: same neutral answer, no e-mail', s === 200 && S.mails.length === b2, [s, j]);
let lim = 0; for (let i = 0; i < LIM.ipStart + 2; i++) { const [x] = await call('/r/start', { email: 'x' + i + '@exemple.com' }, { ip: '10.9.9.9' }); if (x === 429) lim++; }
t('automated attempts from one address are blocked', lim >= 2, lim);
[s, j] = await call('/r/start', { email: 'amal@exemple.com' }, { origin: 'https://pirate.example', ip: '10.1.0.5' });
t('calls from another website refused', s === 403);
const b3 = S.mails.length; [s, j] = await call('/v/send', {}, { tok: (await signUp('cyrine@exemple.com', 'mdp-cyrine')).idToken, env: { ...ENV, SMTP_PASS: 'faux' }, ip: '10.2.0.1' });
t('delivery failure reported and logged', s === 502 && S.mails.length === b3, [s, j]);

// ---------- historique pour Speed Admin ----------
const L = await list('seclog'), ops = new Set(L.map(x => x.op)), all = JSON.stringify(L);
t('history has sends, verifications, failures, reset requests and suspicious attempts', ['v_send', 'v_ok', 'v_fail', 'send_fail', 'r_req', 'r_ok', 'r_fail', 'suspect'].every(o => ops.has(o)), [...ops]);
t('history never contains a code or a password', ![C1, CB, CB2, R1].some(c => all.includes(c)) && !/nouveau-mdp|ancien-mdp|pirate-mdp/.test(all));
// rafales : au-delà de 120 requêtes par minute depuis la même adresse, refus immédiat (sans lecture Firebase)
{ let last = 0; for (let i = 0; i < 125; i++) last = (await call('/inconnu', {}, { ip: '203.0.113.9' }))[0];
  t('a burst from one address is refused (429)', last === 429, last);
  t('another address is not affected', (await call('/inconnu', {}, { ip: '203.0.113.10' }))[0] === 404); }
const [hs] = [await (await handle(new Request('https://x/health'), ENV, {})).json()];
t('health shows configuration without secrets', hs.ok && hs.smtp === true && !JSON.stringify(hs).includes('secret'), hs);
S.close();
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
