// Speed Connect — appels audio internes (WebRTC + Cloudflare TURN, relais uniquement) : côté serveur (Worker « speed-security »).
// Ce service est le SEUL à connaître les identifiants Cloudflare (secrets TURN_KEY_ID et TURN_KEY_API_TOKEN, saisis par le propriétaire
// dans Cloudflare, jamais dans GitHub ni dans les applis). Il :
//  - vérifie que l'appel est autorisé : deux participants d'une commande ACTIVE (client ↔ chauffeur, client ↔ restaurant,
//    chauffeur ↔ restaurant), ou un employé de Speed Support ↔ un utilisateur (et l'utilisateur ↔ l'agent de sa conversation) ;
//  - limite les abus (un appel à la fois, 20 s entre deux appels, 6 par commande et par heure, 40 par jour) ;
//  - donne des identifiants TURN TEMPORAIRES seulement quand l'appel est accepté, valables la durée restante (+10 s) :
//    à l'expiration, Cloudflare arrête de relayer (coupure côté serveur), puis ils sont révoqués à la fin de l'appel ;
//  - compte la durée réelle (côté serveur) et estime les données consommées ; suspend les nouveaux appels à 95 % du quota.
// Rien n'est enregistré : ni le son, ni les numéros de téléphone. Les données d'appel (vcall) ne contiennent que les identifiants Speed.
import { OWNER_UID } from '../../js/config.js';
// propriétaire : identifiant Firebase fixé (js/config.js) ; les tests de l'émulateur le remplacent par leur compte de test
const OWNER = () => globalThis.__SPEED_OWNER || OWNER_UID;
import { idt, gtoken } from '../security/core.js';
import { rest, enc, sendTo } from '../push/push.js';

export const QUOTA_GB = 1000;                 // inclus chaque mois par Cloudflare (TURN + SFU + MoQ)
export const LEVELS = [[0.5, 'info'], [0.75, 'warn'], [0.9, 'urgent'], [0.95, 'stop']];
export const RING_MS = 45000;                 // sonnerie sans réponse → « manqué »
export const DEF_MAX = 120, MAX_MAX = 300;    // durée maximale (secondes), réglable dans Speed Admin
// estimation PRUDENTE des données facturées (sortie Cloudflare → téléphones) : 2 flux audio Opus ≈ 2 × 40 kbit/s avec
// en-têtes IP/UDP/RTP/TURN, arrondis à 16 Ko/s par seconde d'appel (marge ≈ ×1,6), + 64 Ko d'établissement par appel
export const EST_BPS = 16000, EST_SETUP = 64000;
export const LIM = { gap: 20000, perPairHour: 6, perDay: 40 };
const GB = 1e9;
const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10), month = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);
const cid = () => 'v' + Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

// ---------- petites écritures Firestore (service) ----------
// commit : mises à jour (avec condition) et compteurs (increment) en une seule fois
async function commit(env, f, writes) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || 'osgo-soueida'}/databases/(default)/documents`;
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const W = writes.map(w => w.inc ? { update: { name: `${root}/${w.path}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: Object.entries(w.inc).map(([k, v]) => ({ fieldPath: k, increment: Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v } })) }
    : { update: { name: `${root}/${w.path}`, fields: Object.fromEntries(Object.entries(w.set).map(([k, v]) => [k, enc(v)])) }, ...(w.merge ? { updateMask: { fieldPaths: Object.keys(w.set) } } : {}), ...(w.ifNew ? { currentDocument: { exists: false } } : w.ifExists ? { currentDocument: { exists: true } } : {}) });
  const r = await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: W }) });
  if (!r.ok) throw Object.assign(new Error('écriture ' + r.status), { status: r.status === 409 || r.status === 400 ? 409 : 502 });
  return true;
}
async function list(env, f, coll, field, op, value, limit = 50) { return rest(env, f).query(coll, field, op, value, limit); }

// ---------- Cloudflare TURN (secrets côté serveur uniquement) ----------
export const turnReady = env => !!(env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN);
async function turnCreds(env, f, ttl) {
  if (env.FAKE_TURN) return { username: 'fake-' + Math.random().toString(36).slice(2, 8), iceServers: [{ urls: ['turn:turn.example:3478?transport=udp'], username: 'u', credential: 'c' }], ttl };
  const r = await f(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl }) });
  if (!r.ok) throw Object.assign(new Error('Cloudflare TURN ' + r.status), { status: 502 });
  const j = await r.json(), L = Array.isArray(j.iceServers) ? j.iceServers : [j.iceServers];
  // relais seulement (pas de STUN : les adresses IP des téléphones ne sont jamais échangées) ; sans le port 53, bloqué par les navigateurs
  const T = L.filter(s => s && s.username).map(s => ({ urls: [].concat(s.urls).filter(u => /^turns?:/.test(u) && !/:53(\?|$)/.test(u)), username: s.username, credential: s.credential })).filter(s => s.urls.length);
  if (!T.length) throw Object.assign(new Error('Cloudflare TURN : aucun relais'), { status: 502 });
  return { username: T[0].username, iceServers: T, ttl };
}
async function turnRevoke(env, f, username) {
  if (!username || env.FAKE_TURN || !turnReady(env)) return;
  await f(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/${encodeURIComponent(username)}/revoke`, { method: 'POST', headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN } }).catch(() => {});
}

// ---------- qui peut appeler qui ----------
const ACTIVE = [0, 1, 2];
async function staffOf(db, uid) { const a = await db.get('admins/' + uid).catch(() => null); return !!(a && a.active !== false && ((a.role === 'owner' && uid === OWNER()) || (a.role === 'staff' && a.perms && (a.perms.support || a.perms.orders || a.perms.clients)))); }
async function restoMember(db, uid, rid) { if (!rid) return false; if (uid === rid) return true; const s = await db.get('staff/' + uid).catch(() => null); return !!(s && s.rid === rid && (s.perms || []).includes('orders')); }
// rôle de chacun dans la commande : 'c' client, 'p' chauffeur, 'r' restaurant
async function roleIn(db, o, uid) { return o.cid === uid ? 'c' : o.pid === uid ? 'p' : (o.rid && !String(o.rid).startsWith('sample') && await restoMember(db, uid, o.rid)) ? 'r' : ''; }
export async function allowed(db, me, b) {
  // Speed Support : l'agent appelle l'utilisateur d'une conversation ; l'utilisateur appelle l'agent de SA conversation
  if (b.sup) {
    const c = await db.get('sup/' + b.sup); if (!c) return [404, 'conversation introuvable'];
    if (await staffOf(db, me)) return c.uid ? [200, { to: c.uid, kind: 's', fr: 's', label: c.ono ? 'n° ' + c.ono : '' }] : [404, 'utilisateur inconnu'];
    if (c.uid !== me) return [403, 'non autorisé'];
    if (!c.asg) return [409, 'aucun agent'];
    return [200, { to: c.asg, kind: 's', fr: 'c', label: (c.name ? c.name + ' · ' : '') + (c.ono ? 'n° ' + c.ono : '') }];
  }
  const o = b.oid && await db.get('orders/' + b.oid); if (!o) return [404, 'commande introuvable'];
  if (!ACTIVE.includes(o.status)) return [403, 'commande terminée'];
  const a = await roleIn(db, o, me), want = String(b.with || '');
  if (!a || !['c', 'p', 'r'].includes(want) || want === a) return [403, 'non autorisé'];
  const pair = [a, want].sort().join('');
  // client ↔ chauffeur et chauffeur ↔ restaurant : une fois la commande acceptée ; client ↔ restaurant : dès la commande
  if ((pair === 'cp' || pair === 'pr') && !(o.pid && (o.status === 1 || o.status === 2))) return [403, 'pas encore de chauffeur'];
  if (pair.includes('r') && !(o.rid && !String(o.rid).startsWith('sample'))) return [403, 'non autorisé'];
  const to = want === 'c' ? o.cid : want === 'p' ? o.pid : o.rid;
  return to ? [200, { to, kind: pair, fr: a, label: o.no ? 'n° ' + o.no : '' }] : [403, 'non autorisé'];
}

// ---------- réglages et quota ----------
async function cfg(db) { const c = await db.get('config/connect').catch(() => null) || {}; return { on: c.on === true, max: Math.min(MAX_MAX, Math.max(30, +c.max || DEF_MAX)) }; }
export function usageOf(u) {
  const cf = +(u && u.cfBytes) || 0, est = +(u && u.estBytes) || 0, used = Math.max(cf, est);   // le plus grand des deux (marge de sécurité)
  const pct = used / (QUOTA_GB * GB);
  return { cf, est, used, pct, level: (LEVELS.filter(([x]) => pct >= x).pop() || [0, ''])[1], stop: pct >= 0.95, feeUsd: Math.max(0, used / GB - QUOTA_GB) * 0.05 };
}

// ---------- actions ----------
export async function connectEvent(env, deps, tok, path, b) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const me = u.localId, db = rest(env, f), now = Date.now();
  if (path === '/c/diag') return connectDiag(env, f, db, me);
  if (path === '/c/start') {
    if (!turnReady(env)) return [503, 'Speed Connect non configuré'];
    const C = await cfg(db); if (!C.on) return [403, 'appels désactivés'];
    const U = usageOf(await db.get('connectusage/' + month()).catch(() => null)); if (U.stop) return [429, 'quota'];
    const [s, x] = await allowed(db, me, b); if (s !== 200) return [s, x];
    // un appel à la fois, et pas d'appel vers quelqu'un qui est déjà en ligne
    const mine = (await list(env, f, 'vcall', 'from', 'EQUAL', me, 60)).concat(await list(env, f, 'vcall', 'to', 'EQUAL', me, 30));
    const live = c => (c.st === 'ring' && now - c.at < RING_MS) || (c.st === 'live' && now - (c.startAt || 0) < (c.max || DEF_MAX) * 1000);
    if (mine.some(live)) return [409, 'appel en cours'];
    const busy = (await list(env, f, 'vcall', 'to', 'EQUAL', x.to, 30)).concat(await list(env, f, 'vcall', 'from', 'EQUAL', x.to, 30)).some(live);
    if (busy) return [409, 'occupé'];
    // protection contre les abus (appels répétés)
    const out = mine.filter(c => c.from === me);
    if (out.some(c => now - c.at < LIM.gap)) return [429, 'attendez un peu'];
    if (out.filter(c => c.to === x.to && now - c.at < 3600e3).length >= LIM.perPairHour) return [429, 'trop d’appels'];
    if (out.filter(c => now - c.at < 864e5).length >= LIM.perDay) return [429, 'trop d’appels aujourd’hui'];
    // restaurant appelé : le téléphone du propriétaire ET ceux de ses employés « commandes » sonnent (le premier qui répond prend l'appel)
    let tos = [x.to];
    if (b.oid && x.kind && x.kind.includes('r') && x.fr !== 'r') { const o = await db.get('orders/' + b.oid); if (o && o.rid === x.to) tos = tos.concat((await list(env, f, 'staff', 'rid', 'EQUAL', o.rid, 20)).filter(s0 => (s0.perms || []).includes('orders')).map(s0 => s0.id)).slice(0, 10); }
    const id = cid(), doc = { from: me, to: x.to, tos, oid: b.oid || '', sup: b.sup || '', kind: x.kind, fr: x.fr, label: x.label, st: 'ring', at: now, max: C.max };
    await commit(env, f, [{ path: 'vcall/' + id, set: doc, ifNew: true }, { path: 'vcallstats/' + day(now), inc: { n: 1 } }]);
    for (const t of tos) await sendTo(env, deps, db, t, 'call', x.label || 'Speed', { id, url: '/' }).catch(() => {});
    return [200, { id, max: C.max }];
  }
  const id = String(b.id || ''); if (!/^v[a-z0-9]{4,30}$/.test(id)) return [400, 'appel inconnu'];
  const c = await db.get('vcall/' + id); if (!c) return [404, 'appel introuvable'];
  const part = c.from === me || c.to === me || (c.st === 'ring' && (c.tos || []).includes(me)); if (!part) return [403, 'non autorisé'];
  if (path === '/c/answer') {
    if (c.to !== me && !(c.tos || []).includes(me)) return [403, 'non autorisé'];
    if (c.st !== 'ring' || now - c.at > RING_MS) return [409, 'appel terminé'];
    await commit(env, f, [{ path: 'vcall/' + id, set: { st: 'live', startAt: now, to: me }, merge: true }, { path: 'vcallstats/' + day(now), inc: { acc: 1 } }]);
    return [200, { startAt: now, max: c.max || DEF_MAX }];
  }
  if (path === '/c/ice') {
    // identifiants TURN : seulement pour un appel accepté, valables le temps restant (+10 s) → coupure par Cloudflare à la limite
    if (c.st !== 'live') return [409, 'appel non accepté'];
    const left = Math.floor(((c.max || DEF_MAX) * 1000 - (now - c.startAt)) / 1000); if (left <= 2) return [409, 'durée dépassée'];
    if (!turnReady(env)) return [503, 'Speed Connect non configuré'];
    const k = c.from === me ? 'uf' : 'ut', sec = await db.get('vcallsec/' + id).catch(() => null) || {};
    if (sec[k]) await turnRevoke(env, f, sec[k]);                              // un seul jeu d'identifiants valable par personne
    const T = await turnCreds(env, f, left + 10);
    await commit(env, f, [{ path: 'vcallsec/' + id, set: { [k]: T.username, at: now }, merge: true }]);
    return [200, { iceServers: T.iceServers, ttl: T.ttl, left, startAt: c.startAt, max: c.max || DEF_MAX }];
  }
  if (path === '/c/end') {
    const r = await endCall(env, f, deps, id, c, me, String(b.why || ''), now); return [200, r];
  }
  if (path === '/c/report') {
    const txt = String(b.txt || '').slice(0, 300); if (!txt) return [400, 'texte vide'];
    await commit(env, f, [{ path: 'vcall/' + id, set: { rep: txt, repBy: me, repAt: now }, merge: true }, { path: 'vcallstats/' + day(now), inc: { rep: 1 } }]);
    return [200, {}];
  }
  return [404, 'inconnu'];
}
// fin d'appel : durée comptée par le serveur (plafonnée), identifiants révoqués, statistiques, appel manqué notifié
export async function endCall(env, f, deps, id, c, me, why, now) {
  if (['ended', 'declined', 'missed', 'cancelled', 'failed'].includes(c.st)) return { st: c.st, dur: c.dur || 0 };
  const max = (c.max || DEF_MAX) * 1000;
  const st = c.st === 'live' ? (/^fail/.test(why) ? 'failed' : 'ended') : why === 'decline' && (me === c.to || (c.tos || []).includes(me)) ? 'declined' : /^fail|^mic/.test(why) ? 'failed' : (now - c.at >= RING_MS || why === 'timeout') ? 'missed' : me === c.from ? 'cancelled' : 'declined';
  const dur = c.st === 'live' ? Math.max(0, Math.min(max, now - (c.startAt || now))) : 0, sec = Math.round(dur / 1000);
  const est = c.st === 'live' ? EST_SETUP + sec * EST_BPS : 0;
  await commit(env, f, [{ path: 'vcall/' + id, set: { st, endAt: now, dur: sec, by: me || 'srv', ...(why ? { why: why.slice(0, 40) } : {}) }, merge: true },
    { path: 'vcallstats/' + day(now), inc: { ...(st === 'ended' ? { sec } : {}), ...(st === 'declined' ? { dec: 1 } : {}), ...(st === 'missed' ? { miss: 1 } : {}), ...(st === 'failed' ? { err: 1 } : {}), ...(est ? { est } : {}) } },
    ...(est ? [{ path: 'connectusage/' + month(now), inc: { estBytes: est, calls: 1, sec } }] : [])]);
  const s = await rest(env, f).get('vcallsec/' + id).catch(() => null);
  if (s) { await turnRevoke(env, f, s.uf); await turnRevoke(env, f, s.ut); }
  if (st === 'missed') await sendTo(env, deps, rest(env, f), c.to, 'call_miss', c.label || 'Speed', { id, url: '/' }).catch(() => {});
  return { st, dur: sec };
}

// consommation TURN du mois (API GraphQL de Cloudflare, jeton « Account Analytics : Read »)
async function cfUsage(env, f, from, to) {
  const q = `query($a:String!,$f:Date!,$t:Date!){viewer{accounts(filter:{accountTag:$a}){callsTurnUsageAdaptiveGroups(limit:10000,filter:{date_geq:$f,date_leq:$t}){sum{egressBytes ingressBytes}}}}}`;
  const r = await f('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, variables: { a: env.CF_ACCOUNT_ID, f: from, t: to } }) });
  const j = await r.json().catch(() => ({ errors: [{ message: 'réponse illisible (HTTP ' + r.status + ')' }] })); if (!r.ok && !j.errors) j.errors = [{ message: 'HTTP ' + r.status }]; return j;
}
// test réel (propriétaire seulement) : génère des identifiants TURN de 30 s puis les révoque, et lit la consommation du mois.
// Aucun secret n'est renvoyé : seulement « ça marche » ou le message d'erreur de Cloudflare.
export async function connectDiag(env, f, db, me) {
  const a = await db.get('admins/' + me).catch(() => null); if (!(a && a.active !== false && a.role === 'owner' && me === OWNER())) return [403, 'propriétaire seulement'];
  const out = { at: Date.now(), turn: { set: turnReady(env) }, cf: { set: !!(env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN) } };
  if (out.turn.set) { try { const T = await turnCreds(env, f, 30); out.turn.ok = true; out.turn.relays = T.iceServers.reduce((n, x) => n + x.urls.length, 0); out.turn.proto = [...new Set(T.iceServers.flatMap(x => x.urls.map(u => u.split(':')[0] + (/transport=tcp/.test(u) ? '/tcp' : /transport=udp/.test(u) ? '/udp' : ''))))]; await turnRevoke(env, f, T.username); out.turn.revoked = true; }
    catch (e) { out.turn.ok = false; out.turn.err = String(e.message).slice(0, 200); } }
  if (out.cf.set) { try { const now = Date.now(), m = month(now), j = await cfUsage(env, f, m + '-01', day(now));
      if (j.errors) { out.cf.ok = false; out.cf.err = String(j.errors[0].message || 'erreur').slice(0, 200); }
      else { const rows = ((((j.data || {}).viewer || {}).accounts || [])[0] || {}).callsTurnUsageAdaptiveGroups || []; out.cf.ok = true; out.cf.egressBytes = rows.reduce((x, r) => x + (+((r.sum || {}).egressBytes) || 0), 0); out.cf.rows = rows.length;
        await commit(env, f, [{ path: 'connectusage/' + m, set: { cfBytes: out.cf.egressBytes, cfAt: now, cfErr: '' }, merge: true }]); } }
    catch (e) { out.cf.ok = false; out.cf.err = String(e.message).slice(0, 200); } }
  await commit(env, f, [{ path: 'connectusage/diag', set: { at: out.at, turnOk: !!out.turn.ok, turnErr: out.turn.err || '', cfOk: !!out.cf.ok, cfErr: out.cf.err || '', by: me }, merge: true }]).catch(() => {});
  return [200, out];
}

// ---------- tâche planifiée (toutes les 2 minutes) : appels oubliés, consommation Cloudflare, seuils ----------
export async function connectCron(env, deps = {}) {
  const f = deps.fetch || fetch, db = rest(env, f), now = Date.now(), out = { swept: 0 };
  for (const st of ['ring', 'live']) {
    for (const c of await list(env, f, 'vcall', 'st', 'EQUAL', st, 100)) {
      const late = st === 'ring' ? now - c.at > RING_MS + 15000 : now - (c.startAt || c.at) > (c.max || DEF_MAX) * 1000 + 15000;
      if (late) { await endCall(env, f, deps, c.id, c, '', 'timeout', now).catch(() => {}); out.swept++; }
    }
  }
  // consommation réelle (API d'analyse de Cloudflare) : facultative (secrets CF_ACCOUNT_ID + CF_ANALYTICS_TOKEN, droit « Account Analytics : Read »)
  const m = month(now), u0 = await db.get('connectusage/' + m).catch(() => null) || {};
  if (env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN && now - (u0.cfAt || 0) > 10 * 60e3) {
    try {
      const j = await cfUsage(env, f, m + '-01', day(now)), G = (((j.data || {}).viewer || {}).accounts || [])[0] || {}, rows = G.callsTurnUsageAdaptiveGroups || [];
      if (!j.errors) { const eg = rows.reduce((a, x) => a + (+((x.sum || {}).egressBytes) || 0), 0); await commit(env, f, [{ path: 'connectusage/' + m, set: { cfBytes: eg, cfAt: now, cfErr: '' }, merge: true }]); u0.cfBytes = eg; }
      else await commit(env, f, [{ path: 'connectusage/' + m, set: { cfErr: String(j.errors[0].message || 'erreur').slice(0, 200), cfAt: now }, merge: true }]);
    } catch (e) { await commit(env, f, [{ path: 'connectusage/' + m, set: { cfErr: String(e.message).slice(0, 200), cfAt: now }, merge: true }]).catch(() => {}); }
  }
  // seuils 50 / 75 / 90 / 95 % : une alerte par seuil et par mois dans Speed Admin ; à 95 % les nouveaux appels sont refusés (voir /c/start)
  const U = usageOf(u0);
  for (const [x, lvl] of LEVELS) if (U.pct >= x) await commit(env, f, [{ path: `alerts/connect_${m}_${Math.round(x * 100)}`, set: { kind: 'connect', lvl, pct: Math.round(U.pct * 1000) / 10, at: now, seen: false }, ifNew: true }]).catch(() => {});
  out.pct = U.pct; return out;
}
