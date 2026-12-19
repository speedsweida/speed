// Service de sécurité des comptes Speed (Cloudflare Worker « speed-security »).
// Rôle : codes à 6 chiffres envoyés depuis noreply@speedsweida.com (« Speed Security ») pour
//  1) confirmer l'adresse e-mail à l'inscription, 2) réinitialiser un mot de passe oublié.
// Sécurité :
//  - le compte de l'appelant est vérifié par Google (jeton Firebase contrôlé par Identity Toolkit) ;
//  - les codes ne sont JAMAIS stockés en clair : seule une empreinte HMAC (clé secrète CODE_KEY) est gardée ;
//  - code valable 5 minutes, renvoi après 60 s, 5 envois par heure, 5 essais par code, limites par adresse IP ;
//  - la demande « mot de passe oublié » répond toujours la même chose : on ne révèle jamais si une adresse a un compte ;
//  - mot de passe SMTP (SMTP_PASS) et compte de service Firebase (GCP_SA) : secrets Cloudflare, jamais dans GitHub ;
//  - les données de sécurité (seccode, secacct, seclog, secip) ne sont écrites que par ce service ; les applis ne peuvent pas les modifier.
import { revert } from '../invoices/revert.js';
import { fleetOps } from '../fleet/ops.js';
import { sendMail } from '../topup/smtp.js';
import { mime } from '../topup/mail.js';
import { verifyHtml, resetHtml, changedHtml } from './mail.js';
import { setDispatch } from '../dispatch/guard.js';
import { pushEvent } from '../push/push.js';
import { connectEvent, turnReady } from '../connect/connect.js';
import { contractsEvent } from '../contracts/contracts.js';

export const PROJECT = 'osgo-soueida';
export const TELDOM = '@tel.speed-sy.app';
const ORIGINS = /^https:\/\/(([a-z0-9-]+\.)?speedsweida\.com|([a-z0-9-]+\.)?speedsweida\.pages\.dev)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
import { pub } from './pub.js';
import { acToken } from './acheck.js';
export const LIM = { ttl: 5 * 60000, gap: 60000, sendsPerHour: 5, tries: 5, ipStart: 60, ipCheck: 600, mailHour: 170, ipWin: 3600000 };
// Des centaines de téléphones d'un même opérateur mobile sortent par UNE adresse IP : la vraie limite est par COMPTE (5 envois par heure, 5 essais par code,
// et par adresse e-mail pour le mot de passe oublié). Les limites par IP (ipStart, ipCheck) restent, plus hautes, contre les robots.
// mailHour : OVH refuse au-delà de 200 e-mails par heure et par boîte ; on s'arrête avant, avec un message clair, sans brûler le code de la personne.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------- utilitaires ----------
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export async function hmac(env, s) {
  if (!env.CODE_KEY) throw Object.assign(new Error('clé des codes absente'), { status: 503 });
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.CODE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(s)));
}
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export function newCode() { const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= 4294000000); return String(a[0] % 1000000).padStart(6, '0'); }
const mask = e => { const [u, d] = String(e).split('@'); return (u.length <= 2 ? u[0] + '*' : u.slice(0, 2) + '*'.repeat(Math.min(6, u.length - 2))) + '@' + d; };
const logId = () => 'S' + Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

// ---------- jeton d'accès Google (compte de service) ----------
let cached = null;
const b64u = s => btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
export async function gtoken(env, f) {
  if (env.EMU) return 'owner';
  if (cached && cached.exp > Date.now() + 60000) return cached.tok;
  if (!env.GCP_SA) throw Object.assign(new Error('compte de service Firebase non configuré'), { status: 503 });
  const sa = JSON.parse(env.GCP_SA), now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), body = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + body)))));
  const r = await f('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig });
  const j = await r.json(); if (!j.access_token) throw Object.assign(new Error('accès Google refusé'), { status: 503 });
  cached = { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return cached.tok;
}

// ---------- Identity Toolkit (comptes Firebase) ----------
export function idt(env, f) {
  const base = env.IDT_BASE || 'https://identitytoolkit.googleapis.com';
  const post = async (path, body, auth) => { const r = await f(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body) }); return [r.status, await r.json().catch(() => ({}))]; };
  return {
    // jeton de l'appelant → son compte (Google vérifie la signature et l'expiration)
    async me(idToken) { const [s, j] = await post('/v1/accounts:lookup?key=' + encodeURIComponent(env.API_KEY || 'x'), { idToken }); return s === 200 && j.users && j.users[0] || null; },
    async byEmail(email) { const [s, j] = await post(`/v1/projects/${env.PROJECT || PROJECT}/accounts:lookup`, { email: [email] }, await gtoken(env, f)); return s === 200 && j.users && j.users[0] || null; },
    async update(body) { const [s, j] = await post(`/v1/projects/${env.PROJECT || PROJECT}/accounts:update`, body, await gtoken(env, f)); if (s !== 200) throw Object.assign(new Error('mise à jour du compte impossible'), { status: 502, detail: JSON.stringify(j).slice(0, 200) }); return j; } };
}

// ---------- Firestore (droits du service ; les règles interdisent ces collections aux applis) ----------
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : null;
export function fsdb(env, f) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`;
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const h = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  return {
    async get(path) { const r = await f(`${base}/${path}`, { headers: await h() }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('base indisponible'), { status: 502 });
      const j = await r.json(); return { data: Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)])), updateTime: j.updateTime }; },
    async commit(writes) {
      const body = { writes: writes.map(w => w.del ? { delete: `${root}/${w.path}` } : { update: { name: `${root}/${w.path}`, fields: Object.fromEntries(Object.entries(w.data).map(([k, v]) => [k, enc(v)])) },
        ...(w.mask ? { updateMask: { fieldPaths: w.mask } } : {}), ...(w.pre ? { currentDocument: w.pre } : {}) }) };
      const r = await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: await h(), body: JSON.stringify(body) });
      if (!r.ok) throw Object.assign(new Error('déjà traité, réessayez'), { status: 409, detail: (await r.text()).slice(0, 200) });
    } };
}

// ---------- envoi (noreply@ · « Speed Security ») ----------
export const bigMail = env => !!(env.SMTP2_HOST && env.SMTP2_USER && env.SMTP2_PASS);
export async function mail(env, deps, to, subject, html, att) {
  if (!env.SMTP_PASS && !bigMail(env)) return { ok: false, err: 'messagerie non configurée (secret SMTP manquant)' };
  const from = env.SMTP_USER || 'noreply@speedsweida.com', data = mime({ from, fromName: env.SENDER_NAME || 'Speed Security', to, subject, html, att }), err = [];
  // Service d'envoi professionnel (SES, SMTP2GO, Scaleway… tous en SMTP) dès que ses secrets existent ; la boîte OVH reste le secours. Même expéditeur dans les deux cas.
  for (const s of [bigMail(env) && { host: env.SMTP2_HOST, port: +(env.SMTP2_PORT || 465), user: env.SMTP2_USER, pass: env.SMTP2_PASS, via: 'pro', timeoutMs: 9000 }, env.SMTP_PASS && { host: env.SMTP_HOST || 'ssl0.ovh.net', port: +(env.SMTP_PORT || 465), user: from, pass: env.SMTP_PASS, via: 'ovh' }].filter(Boolean))
    try { await sendMail({ connect: deps.connect, ...s, from, to, data }); return { ok: true, via: s.via }; } catch (e) { err.push(s.via + ' : ' + String(e.message || e)); if (/^SMTP 55[0134] .*(user|mailbox|recipient)/i.test(String(e.message))) break; } // adresse inexistante : inutile d'essayer l'autre
  return { ok: false, err: err.join(' | ').slice(0, 200) };
}

// limite par adresse IP (empreinte, jamais l'adresse elle-même)
async function ipOk(env, db, ip, kind, max) {
  const id = kind + '_' + (await sha('ip:' + ip)).slice(0, 32), now = Date.now(), d = await db.get('secip/' + id);
  const fresh = !d || now - (d.data.win || 0) > LIM.ipWin, n = fresh ? 1 : (d.data.n || 0) + 1;
  await db.commit([{ path: 'secip/' + id, data: { n, win: fresh ? now : d.data.win, at: now } }]);
  return n <= max;
}
// e-mails envoyés cette heure, toutes personnes confondues (1 lecture + 1 écriture par envoi) : une petite réserve reste pour les mots de passe oubliés
async function mailOk(db, env) {
  const id = 'secip/mail_' + Math.floor(Date.now() / 3600000), d = await db.get(id), n = (d && d.data.n || 0) + 1; if (n > (bigMail(env) ? +env.MAIL_HOUR || 5000 : LIM.mailHour)) return false;
  await db.commit([{ path: id, data: { n, win: Date.now(), at: Date.now() } }]).catch(() => {}); return true;
}
const log = (db, x) => db.commit([{ path: 'seclog/' + logId(), data: { at: Date.now(), ...x }, pre: { exists: false } }]).catch(() => {});

// crée (ou remplace) le code d'une clé, en respectant l'écart de 60 s et 5 envois par heure
async function issue(env, db, key, extra) {
  const now = Date.now(), d = await db.get('seccode/' + key), D = d ? d.data : {};
  if (d && now - (D.sent || 0) < LIM.gap) return { wait: Math.ceil((LIM.gap - (now - D.sent)) / 1000) };
  const fresh = !d || now - (D.win || 0) > 3600000, n = fresh ? 1 : (D.n || 0) + 1;
  if (n > LIM.sendsPerHour) return { limit: true };
  const code = newCode();
  await db.commit([{ path: 'seccode/' + key, data: { ...extra, h: await hmac(env, key + ':' + code), exp: now + LIM.ttl, tries: 0, sent: now, n, win: fresh ? now : D.win }, ...(d ? { pre: { updateTime: d.updateTime } } : { pre: { exists: false } }) }]);
  return { code };
}
// contrôle d'un code : 5 essais au plus, puis le code est effacé (il faut en demander un autre)
async function check(env, db, key, code) {
  const d = await db.get('seccode/' + key); if (!d) return 'none';
  const D = d.data, now = Date.now();
  if (!D.h) return 'none';
  if (now > D.exp) return 'expired';
  if (!/^\d{6}$/.test(code) || !same(await hmac(env, key + ':' + code), D.h)) {
    const t = (D.tries || 0) + 1;
    // au 5e essai, le code est effacé (le compteur d'envois est gardé : pas de contournement de la limite horaire)
    await db.commit([{ path: 'seccode/' + key, data: { tries: t, ...(t >= LIM.tries ? { h: '' } : {}) }, mask: t >= LIM.tries ? ['tries', 'h'] : ['tries'], pre: { updateTime: d.updateTime } }]).catch(() => {});
    return t >= LIM.tries ? 'locked' : 'bad';
  }
  // code bon : détruit tout de suite (utilisable une seule fois), à condition que personne ne l'ait utilisé entre-temps
  await db.commit([{ path: 'seccode/' + key, del: true, pre: { updateTime: d.updateTime } }]).catch(() => { throw Object.assign(new Error('code déjà utilisé'), { status: 409 }); });
  return 'ok';
}
const MSG = { none: 'code invalide ou expiré', expired: 'code expiré : demandez-en un nouveau', bad: 'code incorrect', locked: 'trop d’essais : demandez un nouveau code' };

// ---------- 1) confirmation de l'adresse à l'inscription ----------
async function vSend(env, deps, tok, ip) {
  const I = idt(env, deps.fetch), db = fsdb(env, deps.fetch), u = await I.me(tok);
  if (!u) return [401, 'connexion requise'];
  const em = String(u.email || '').toLowerCase();
  if (!EMAIL.test(em) || em.endsWith(TELDOM)) return [422, 'pas d’adresse e-mail sur ce compte'];
  if (u.emailVerified) return [200, { verified: true }];
  if (!await ipOk(env, db, ip, 'v', LIM.ipCheck)) { await log(db, { op: 'suspect', why: 'ip_v', uid: u.localId, em }); return [429, 'trop de demandes, réessayez plus tard']; }
  if (!await mailOk(db, env)) { await log(db, { op: 'limit', why: 'mail_hour', kind: 'v', uid: u.localId, em }); await db.commit([{ path: 'secacct/' + u.localId, data: { em, ev: false, at: Date.now() }, mask: ['em', 'ev', 'at'] }]);
    return [429, { err: 'beaucoup d’inscriptions en ce moment', full: true }]; } // l'appli laisse entrer la personne ; l'adresse reste « à confirmer » et sera redemandée à une prochaine ouverture
  const r = await issue(env, db, 'v_' + u.localId, { uid: u.localId, em, kind: 'v' });
  if (r.wait) return [429, { err: 'attendez avant de renvoyer', wait: r.wait }];
  if (r.limit) { await log(db, { op: 'limit', kind: 'v', uid: u.localId, em }); return [429, 'trop d’envois : réessayez dans une heure']; }
  await db.commit([{ path: 'secacct/' + u.localId, data: { em, ev: false, at: Date.now() }, mask: ['em', 'ev', 'at'] }]);
  const m = await mail(env, deps, em, 'رمز تأكيد بريدك الإلكتروني في Speed', verifyHtml({ code: r.code }));
  await log(db, { op: m.ok ? 'v_send' : 'send_fail', kind: 'v', uid: u.localId, em, ok: m.ok, err: m.ok ? '' : m.err });
  return m.ok ? [200, { sent: true, to: mask(em) }] : [502, 'e-mail non envoyé, réessayez dans une minute'];
}
async function vCheck(env, deps, tok, code, ip) {
  const I = idt(env, deps.fetch), db = fsdb(env, deps.fetch), u = await I.me(tok);
  if (!u) return [401, 'connexion requise'];
  if (u.emailVerified) return [200, { verified: true }];
  if (!await ipOk(env, db, ip, 'c', LIM.ipCheck)) { await log(db, { op: 'suspect', why: 'ip_c', uid: u.localId, em: u.email }); return [429, 'trop d’essais, réessayez plus tard']; }
  const r = await check(env, db, 'v_' + u.localId, String(code || '').trim());
  if (r !== 'ok') { await log(db, { op: r === 'locked' ? 'suspect' : 'v_fail', why: r, uid: u.localId, em: u.email }); return [400, MSG[r]]; }
  await I.update({ localId: u.localId, emailVerified: true });
  await db.commit([{ path: 'secacct/' + u.localId, data: { em: String(u.email).toLowerCase(), ev: true, vAt: Date.now() }, mask: ['em', 'ev', 'vAt'] }]);
  await log(db, { op: 'v_ok', uid: u.localId, em: u.email });
  return [200, { verified: true }];
}

// ---------- 2) mot de passe oublié (réponse identique que le compte existe ou non) ----------
const SAME = [200, { sent: true }];
async function rStart(env, deps, email, ip) {
  const em = String(email || '').trim().toLowerCase();
  if (!EMAIL.test(em) || em.length > 200) return [400, 'adresse e-mail invalide'];
  const db = fsdb(env, deps.fetch);
  if (!await ipOk(env, db, ip, 'r', LIM.ipStart)) { await log(db, { op: 'suspect', why: 'ip_r', em }); return [429, 'trop de demandes, réessayez plus tard']; }
  const key = 'r_' + (await sha('reset:' + em)).slice(0, 40);
  const u = em.endsWith(TELDOM) ? null : await idt(env, deps.fetch).byEmail(em);
  if (!u || u.disabled) { await log(db, { op: 'r_unknown', em }); return SAME; }
  const r = await issue(env, db, key, { uid: u.localId, em, kind: 'r' });
  if (r.wait) return [429, { err: 'attendez avant de renvoyer', wait: r.wait }];
  if (r.limit) { await log(db, { op: 'limit', kind: 'r', uid: u.localId, em }); return SAME; }
  const m = await mail(env, deps, em, 'رمز إعادة تعيين كلمة المرور في Speed', resetHtml({ code: r.code }));
  await log(db, { op: m.ok ? 'r_req' : 'send_fail', kind: 'r', uid: u.localId, em, ok: m.ok, err: m.ok ? '' : m.err });
  return SAME;
}
async function rFinish(env, deps, email, code, pw, ip) {
  const em = String(email || '').trim().toLowerCase();
  if (!EMAIL.test(em)) return [400, MSG.none];
  if (typeof pw !== 'string' || pw.length < 6 || pw.length > 128) return [400, 'mot de passe trop court (6 caractères minimum)'];
  const db = fsdb(env, deps.fetch);
  if (!await ipOk(env, db, ip, 'c', LIM.ipCheck)) { await log(db, { op: 'suspect', why: 'ip_c', em }); return [429, 'trop d’essais, réessayez plus tard']; }
  const key = 'r_' + (await sha('reset:' + em)).slice(0, 40), d = await db.get('seccode/' + key), uid = d && d.data.uid;
  const r = await check(env, db, key, String(code || '').trim());
  if (r !== 'ok') { await log(db, { op: r === 'locked' ? 'suspect' : 'r_fail', why: r, em }); return [400, MSG[r === 'none' ? 'none' : r]]; }
  await idt(env, deps.fetch).update({ localId: uid, password: pw });
  await log(db, { op: 'r_ok', uid, em });
  await mail(env, deps, em, 'تم تغيير كلمة المرور لحسابك في Speed', changedHtml({ date: new Date().toLocaleString('ar-SY', { timeZone: 'Asia/Damascus', dateStyle: 'long', timeStyle: 'short' }) }));
  return [200, { changed: true }];
}

// Protection contre les rafales (robots, boucles d'un téléphone), comptée dans la mémoire du service (gratuit : ni lecture ni écriture Firebase) :
//   - sans compte : RATE.max demandes par minute et par adresse IP ;
//   - avec compte : RATE.acct par minute et par COMPTE, et RATE.ip pour toute l'adresse (un opérateur mobile entier peut partager la même) ;
//   - faux comptes : un jeton est d'abord seulement LU (pas encore vérifié). Trop de jetons refusés par Google depuis une adresse (RATE.bad)
//     → pendant une minute, cette adresse ne passe plus qu'avec des comptes déjà vérifiés : les vrais clients connus ne sont pas coupés.
// (complément, à régler dans Cloudflare : une règle gratuite de « Rate limiting » sur le domaine du service)
export const RATE = { max: 120, acct: 60, ip: 1500, bad: 30, win: 60000 };
const RL = new Map(), KNOWN = new Map();
const hit = (k, now, add = 1) => { let e = RL.get(k); if (!e || now - e.t > RATE.win) { e = { t: now, n: 0 }; RL.set(k, e); } e.n += add; if (RL.size > 20000) for (const [x, v] of RL) if (now - v.t > RATE.win) RL.delete(x); return e.n; };
const uidOf = tok => { try { const p = JSON.parse(atob(String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return /^[\w-]{6,128}$/.test(p.sub || p.user_id || '') && (!p.exp || p.exp * 1000 > Date.now() - 300000) ? p.sub || p.user_id : ''; } catch (e) { return ''; } };
export function rateOk(ip, now = Date.now(), tok = '') {
  if (!ip || ip === '0') return true;
  const u = tok ? uidOf(tok) : ''; if (!u) return hit('i' + ip, now) <= RATE.max; // pas de jeton lisible : limite stricte par adresse
  if (hit('t' + ip, now) > RATE.ip) return false;
  if (hit('b' + ip, now, 0) > RATE.bad && !((KNOWN.get(u) || 0) > now)) return false;
  return hit('a' + u + '|' + ip, now) <= RATE.acct; // compte + adresse : un faux jeton au nom d'un autre, envoyé d'ailleurs, ne peut pas bloquer la vraie personne
}
/** après la réponse : 401 = jeton refusé par Google ; sinon compte vérifié, connu pendant 1 h */
export function rateSeen(ip, tok, status, now = Date.now()) {
  const u = tok ? uidOf(tok) : ''; if (!tok) return; if (status === 401) { hit('b' + ip, now); return; }
  if (u && status === 200) { if (KNOWN.size > 20000) for (const [k, v] of KNOWN) if (v <= now) KNOWN.delete(k); KNOWN.set(u, now + 3600000); }
}
export async function handle(req, env, deps = {}) {
  deps = { fetch: deps.fetch || fetch, connect: deps.connect, sent: deps.sent, auto: deps.auto, ctx: deps.ctx, cache: deps.cache, now: deps.now };
  const o = req.headers.get('Origin') || '', okO = ORIGINS.test(o) || (env.EXTRA_ORIGIN && o === env.EXTRA_ORIGIN);
  const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': okO ? o : 'https://speedsweida.com', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin', 'Cache-Control': 'no-store' };
  const out = (s, x) => new Response(JSON.stringify(s === 200 ? { ok: true, ...x } : { ok: false, ...(typeof x === 'string' ? { err: x } : x) }), { status: s, headers: H });
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  // catalogue public et photos (aucun compte, aucun secret). PUB_OFF = "1" sur le service : réserve coupée, les applis relisent Firebase directement
  if (req.method === 'GET' && url.pathname.startsWith('/pub/')) return env.PUB_OFF === '1' ? out(503, 'off') : pub(url, { ...env, TOKEN: f => gtoken(env, f) }, { fetch: deps.fetch, ctx: deps.ctx, cache: deps.cache, now: deps.now });
  if (req.method === 'GET' && url.pathname === '/health') return out(200, { smtp: !!env.SMTP_PASS || bigMail(env), mailPro: bigMail(env), appCheck: !!(env.TURNSTILE_SECRET && env.AC_APP), conso: env.CONSO === '1', key: !!env.CODE_KEY, sa: !!env.GCP_SA || !!env.EMU, turn: turnReady(env), cfUsage: !!(env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN), ntfy: !!env.NTFY_TOPIC, invoices: true, contracts: true });
  if (req.method !== 'POST') return out(405, 'méthode non autorisée');
  if (!okO) return out(403, 'origine non autorisée');
  const ip = req.headers.get('CF-Connecting-IP') || req.headers.get('X-Test-IP') || '0';
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!rateOk(ip, Date.now(), tok)) return out(429, 'trop de demandes, réessayez dans une minute');
  let b = {}; try { b = await req.json(); } catch (e) {}
  try {
    const p = url.pathname;
    const [s, x] = p === '/ac/token' ? await acToken(env, deps, b, ip) : p === '/v/send' ? await vSend(env, deps, tok, ip) : p === '/v/check' ? await vCheck(env, deps, tok, b.code, ip)
      : p === '/r/start' ? await rStart(env, deps, b.email, ip) : p === '/r/finish' ? await rFinish(env, deps, b.email, b.code, b.pw, ip)
      : p === '/d/set' ? await setDispatch(env, deps, tok, b) : p === '/f/ops' ? await fleetOps(env, deps, tok, b) : p === '/s/rev' ? await revert(env, deps, tok, b) : p === '/push/ev' ? await pushEvent(env, deps, tok, b) : p.startsWith('/c/') ? await connectEvent(env, deps, tok, p, b)
      : p.startsWith('/k/') ? await contractsEvent(env, deps, tok, p.slice(3), b, { ip, ua: req.headers.get('User-Agent') || '' }) : [404, 'inconnu'];
    rateSeen(ip, tok, s); return out(s, x);
  } catch (e) { return out(e.status || 500, e.status ? e.message : 'erreur du service'); }
}
