// Service de recharge Speed (Cloudflare Worker « speed-topup »).
// Rôle : générer côté serveur un code de recharge unique pour une demande validée par l'équipe finance,
// l'envoyer par e-mail depuis topup@speedsweida.com, le renvoyer si besoin, et prévenir l'équipe d'une nouvelle demande.
// Sécurité :
//  - chaque appel porte le jeton Firebase de la personne connectée ; toutes les lectures/écritures passent par les
//    règles Firestore avec CE jeton (le serveur n'a aucun droit propre sur la base) ;
//  - aucun e-mail ne part sans une écriture préalable acceptée par les règles (équipe finance, ou le client pour sa propre demande) ;
//  - mot de passe SMTP et clé de chiffrement : secrets du Worker uniquement (jamais dans GitHub ni dans les applis) ;
//  - un code par demande (condition sur la version du document), utilisable une seule fois et lié au compte du client ;
//  - le code n'est stocké que chiffré (pour pouvoir renvoyer LE MÊME code) ; seule son empreinte sert à l'utiliser.
import { sendMail } from './smtp.js';
import { topupHtml, adminHtml, mime } from './mail.js';

export const PROJECT = 'osgo-soueida';
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normCode = s => { let c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 15 && c.startsWith('SPD')) c = c.slice(3); return c; };
export const hashCode = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('speed:' + normCode(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newCode = () => { const r = crypto.getRandomValues(new Uint32Array(12)), c = [...r].map(x => ALPH[x % ALPH.length]).join(''); return `SPD-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`; };
const ORIGINS = /^https:\/\/(([a-z0-9-]+\.)?speedsweida\.com|([a-z0-9-]+\.)?speedsweida\.pages\.dev)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const RESEND_GAP = 60000, MAX_MAILS = 5;

// ---------- Firestore REST (avec le jeton de l'appelant) ----------
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
function fs(env, token, f = fetch) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  return {
    async get(path) {
      const r = await f(`${base}/${path}`, { headers: h });
      if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('lecture refusée'), { status: r.status === 403 ? 403 : 502 });
      const j = await r.json(); return { data: Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)])), updateTime: j.updateTime };
    },
    async commit(writes) {
      const body = { writes: writes.map(w => ({ update: { name: `${root}/${w.path}`, fields: Object.fromEntries(Object.entries(w.data).map(([k, v]) => [k, enc(v)])) },
        ...(w.mask ? { updateMask: { fieldPaths: w.mask } } : {}), ...(w.pre ? { currentDocument: w.pre } : {}) })) };
      const r = await f(`${base.replace(/\/documents$/, '/documents:commit')}`, { method: 'POST', headers: h, body: JSON.stringify(body) });
      if (!r.ok) { const t = await r.text(); throw Object.assign(new Error(/PERMISSION|403/.test(t) || r.status === 403 ? 'refusé par les règles' : /FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND/.test(t) ? 'déjà traité' : 'écriture impossible'), { status: r.status === 403 ? 403 : 409, detail: t.slice(0, 300) }); }
      return r.json();
    } };
}
const uidOf = tok => { try { return JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch (e) { return ''; } };

// ---------- chiffrement du code (AES-GCM, clé secrète du Worker) ----------
async function key(env) { if (!env.TOPUP_KEY) throw Object.assign(new Error('clé de chiffrement absente'), { status: 503 }); return crypto.subtle.importKey('raw', Uint8Array.from(atob(env.TOPUP_KEY), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function seal(env, s) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), new TextEncoder().encode(s))); return btoa(String.fromCharCode(...iv, ...ct)); }
async function open(env, b) { const a = Uint8Array.from(atob(b), c => c.charCodeAt(0)); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, await key(env), a.slice(12))); }

// ---------- envoi ----------
async function mail(env, deps, to, subject, html) {
  if (!env.SMTP_PASS) return { ok: false, err: 'messagerie non configurée (secret SMTP manquant)' };
  try {
    const from = env.SMTP_USER || 'topup@speedsweida.com';
    const r = await sendMail({ connect: deps.connect, host: env.SMTP_HOST || 'ssl0.ovh.net', port: +(env.SMTP_PORT || 465), user: from, pass: env.SMTP_PASS, from, to, data: mime({ from, fromName: env.SENDER_NAME || 'Speed Top-Up', to, subject, html }) });
    return { ok: true, id: r.id };
  } catch (e) { return { ok: false, err: String(e.message || e).slice(0, 200) }; }
}
const logId = () => 'L' + Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
const dateAr = t => new Date(t).toLocaleString('ar-SY', { timeZone: 'Asia/Damascus', dateStyle: 'long', timeStyle: 'short' });

// validation par l'équipe finance → code unique → e-mail au client
async function approve(env, deps, tok, id) {
  const db = fs(env, tok, deps.fetch), by = uidOf(tok), now = Date.now();
  const b = await db.get('buyreq/' + id); if (!b) return [404, 'demande introuvable'];
  const B = b.data;
  if (B.status !== 'pending') return [409, 'demande déjà traitée'];
  if (!B.em) return [422, 'pas d’adresse e-mail pour ce client : utilisez « Créditer directement »'];
  const code = newCode(), vh = await hashCode(code), ce = await seal(env, code);
  // une seule écriture atomique : demande « codée » + carte liée au client + historique (refusée si quelqu'un a déjà validé)
  await db.commit([
    { path: 'buyreq/' + id, data: { status: 'coded', vh, ce, codedAt: now, by, mail: 'sending', mailN: 1, mailAt: now }, mask: ['status', 'vh', 'ce', 'codedAt', 'by', 'mail', 'mailN', 'mailAt'], pre: { updateTime: b.updateTime } },
    { path: 'vouchers/' + vh, data: { amt: B.amt, used: false, at: now, by, uid: B.uid, req: id }, pre: { exists: false } },
    { path: 'topuplog/' + logId(), data: { op: 'code', req: id, uid: B.uid, amt: B.amt, by, at: now }, pre: { exists: false } }]);
  return deliver(env, deps, db, id, B, code, by, 'mail');
}
async function deliver(env, deps, db, id, B, code, by, op) {
  const cfg = await db.get('config/tarifs').catch(() => null), rate = +((cfg && cfg.data.rate) || 0);
  const m = await mail(env, deps, B.em, 'رمز شحن رصيدك في Speed', topupHtml({ name: B.name, amt: B.amt, rate, code, ref: B.ref, date: dateAr(Date.now()) }));
  const t = Date.now();
  await db.commit([
    { path: 'buyreq/' + id, data: { mail: m.ok ? 'sent' : 'failed', mailErr: m.ok ? '' : m.err }, mask: ['mail', 'mailErr'] },
    { path: 'topuplog/' + logId(), data: { op, req: id, uid: B.uid, amt: B.amt, by, at: t, ok: m.ok, err: m.ok ? '' : m.err, to: B.em }, pre: { exists: false } }]).catch(() => {});
  return m.ok ? [200, { mail: 'sent' }] : [502, 'e-mail non envoyé : ' + m.err];
}
// renvoi du MÊME code (échec de livraison, client qui ne le trouve pas)
async function resend(env, deps, tok, id) {
  const db = fs(env, tok, deps.fetch), by = uidOf(tok), now = Date.now();
  const b = await db.get('buyreq/' + id); if (!b) return [404, 'demande introuvable'];
  const B = b.data;
  if (B.status !== 'coded' || !B.ce) return [409, 'aucun code pour cette demande'];
  if ((B.mailN || 0) >= MAX_MAILS) return [429, 'nombre maximal d’envois atteint'];
  if (now - (B.mailAt || 0) < RESEND_GAP) return [429, 'attendez une minute avant de renvoyer'];
  const v = await db.get('vouchers/' + B.vh); if (v && v.data.used) return [409, 'code déjà utilisé par le client'];
  // écriture d'abord (équipe finance seulement, compteur +1, une minute d'écart) : sans elle, rien n'est envoyé
  await db.commit([{ path: 'buyreq/' + id, data: { mail: 'sending', mailN: (B.mailN || 0) + 1, mailAt: now }, mask: ['mail', 'mailN', 'mailAt'], pre: { updateTime: b.updateTime } }]);
  return deliver(env, deps, db, id, B, await open(env, B.ce), by, 'resend');
}
// e-mail de test (équipe finance) : le vrai message, avec un faux code marqué TEST, envoyé à la boîte de l'équipe
async function test(env, deps, tok) {
  const db = fs(env, tok, deps.fetch), by = uidOf(tok), now = Date.now(), to = env.ADMIN_TO || env.SMTP_USER || 'topup@speedsweida.com';
  await db.commit([{ path: 'topuplog/' + logId(), data: { op: 'test', by, at: now, to }, pre: { exists: false } }]);
  const cfg = await db.get('config/tarifs').catch(() => null), rate = +((cfg && cfg.data.rate) || 0);
  const m = await mail(env, deps, to, '[TEST] رمز شحن رصيدك في Speed', topupHtml({ name: 'فريق Speed', amt: 1000, rate, code: 'SPD-TEST-TEST-TEST', ref: 'TEST', date: dateAr(now) }));
  await db.commit([{ path: 'topuplog/' + logId(), data: { op: 'test', by, at: Date.now(), to, ok: m.ok, err: m.ok ? '' : m.err }, pre: { exists: false } }]).catch(() => {});
  return m.ok ? [200, { mail: 'sent', to }] : [502, 'e-mail non envoyé : ' + m.err];
}
// nouvelle demande : le client prévient l'équipe (une seule fois par demande)
async function notify(env, deps, tok, id) {
  const db = fs(env, tok, deps.fetch), uid = uidOf(tok), now = Date.now();
  const b = await db.get('buyreq/' + id); if (!b) return [404, 'demande introuvable'];
  const B = b.data; if (B.uid !== uid || B.status !== 'pending') return [403, 'non autorisé'];
  await db.commit([{ path: 'topuplog/n_' + id, data: { op: 'notify', req: id, uid, amt: B.amt, at: now }, pre: { exists: false } }]);
  const cfg = await db.get('config/tarifs').catch(() => null), rate = +((cfg && cfg.data.rate) || 0);
  const m = await mail(env, deps, env.ADMIN_TO || env.SMTP_USER || 'topup@speedsweida.com', `طلب شحن رصيد جديد — ${B.name || ''} — $${(B.amt / 100).toFixed(2)}`, adminHtml({ name: B.name, email: B.em, phone: B.phone, amt: B.amt, rate, ref: B.ref, id }));
  if (env.NTFY_TOPIC) try { await (deps.fetch || fetch)('https://ntfy.sh/' + env.NTFY_TOPIC, { method: 'POST', body: `Nouvelle demande de recharge : ${B.name || ''} · $${(B.amt / 100).toFixed(2)} · réf. ${B.ref || ''}`, headers: { Title: 'Speed - recharge', Priority: 'high' } }); } catch (e) {}
  return [200, { mail: m.ok ? 'sent' : 'failed' }];
}

export async function handle(req, env, deps = {}) {
  const o = req.headers.get('Origin') || '', okO = ORIGINS.test(o) || (env.EXTRA_ORIGIN && o === env.EXTRA_ORIGIN);
  const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': okO ? o : 'https://speedsweida.com', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
  const out = (s, x) => new Response(JSON.stringify(s === 200 ? { ok: true, ...x } : { ok: false, err: x }), { status: s, headers: H });
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method === 'GET' && url.pathname === '/health') return out(200, { smtp: !!env.SMTP_PASS, key: !!env.TOPUP_KEY });
  if (req.method !== 'POST') return out(405, 'méthode non autorisée');
  if (o && !okO) return out(403, 'origine non autorisée');
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok || tok.split('.').length !== 3) return out(401, 'connexion requise');
  let body = {}; try { body = await req.json(); } catch (e) {}
  const id = String(body.id || ''); if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return out(400, 'demande invalide');
  try {
    const fn = { '/topup/approve': approve, '/topup/resend': resend, '/topup/notify': notify, '/topup/test': test }[url.pathname];
    if (!fn) return out(404, 'introuvable');
    const [s, x] = await fn(env, deps, tok, id); return out(s, x);
  } catch (e) { return out(e.status || 500, e.message || 'erreur'); }
}
