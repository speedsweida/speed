// Contrats électroniques Speed (routes /k/… du Worker « speed-security »).
// La logique est dans js/ctrcore.js ; ici : qui appelle (jeton vérifié par Google), accès à la base avec les droits du service,
// sceau HMAC (clé secrète CODE_KEY), notifications push et copie du contrat signé par e-mail aux deux parties.
import { ctrApi, ctrCron, dateAr } from '../../js/ctrcore.js';
import { requiredPhotos } from '../../js/account.js';
import { OWNER_UID } from '../../js/config.js';
import { PLD } from '../../js/places.js';
import { gtoken, idt, hmac, mail, PROJECT, TELDOM } from '../security/core.js';
import { enc, dec, rest, sendTo } from '../push/push.js';
import { signedHtml, alertHtml } from './mail.js';
import { contractPdf, pdfName, toB64 } from '../../js/ctrpdf.js';

const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const err = (status, m) => Object.assign(new Error(m), { status });
export function ctrDb(env, f) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  const read = async (path, q = '') => { const r = await f(`${base}/${path}${q}`, { headers: await H() }); if (r.status === 404) return null; if (!r.ok) throw err(502, 'base indisponible'); return r.json(); };
  return {
    async get(path) { const j = await read(path); return j && { data: Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)])), updateTime: j.updateTime }; },
    // existence et date d'envoi d'un document, sans télécharger la photo
    async has(path) { const j = await read(path, '?mask.fieldPaths=at'); return j && { t: Date.parse(j.updateTime) }; },
    async find(col, W, max) {
      const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: { compositeFilter: { op: 'AND', filters: W.map(([k, op, v]) => ({ fieldFilter: { field: { fieldPath: k }, op, value: enc(v) } })) } }, limit: max } }) });
      if (!r.ok) throw err(502, 'base indisponible'); return (await r.json()).filter(x => x.document).map(x => Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, dec(v)])));
    },
    async commit(W) {
      const r = await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: await H(), body: JSON.stringify({ writes: W.map(w => ({ update: { name: `${root}/${w.path}`, fields: fields(w.data) }, ...(w.mask ? { updateMask: { fieldPaths: Object.keys(w.data) } } : {}), ...(w.pre ? { currentDocument: w.pre } : {}) })) }) });
      if (r.ok) return; const t = (await r.text()).slice(0, 300);
      throw err(r.status >= 500 ? 502 : /FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED|NOT_FOUND/.test(t) || r.status === 409 ? 409 : 502, 'écriture refusée');
    } };
}
const APPURL = { pro: '/?app=driver', resto: '/?app=store', fleet: '/?app=fleet' };
const placeAr = id => { const p = PLD.find(x => x[0] === id); return p ? p[2] : ''; };

/** Copie du contrat signé en PDF : au partenaire (adresse de SON compte, jamais une adresse tapée) et à l'entreprise (config/contracts.co.em).
 *  Le PDF est écrit ici, à partir du contrat archivé : jamais un fichier venu d'un téléphone. */
async function sendCopies(env, deps, db, cid, uid, by) {
  const [c, s, cf, o] = await Promise.all([db.get('contracts/' + cid), db.get('ctrsig/' + cid), db.get('config/contracts'), db.get('onb/' + uid)]); if (!c || !s) return;
  const C = c.data, S = s.data, co = ((cf && cf.data.co) || {}).em || '', to = [['partner', S.email && !S.email.endsWith(TELDOM) ? S.email : ''], ['company', co]], html = signedHtml(C, S);
  const att = { name: pdfName(C, S), type: 'application/pdf', b64: toB64(contractPdf(C, S)) }, O = o && o.data, wait = O && O.mailq === cid, done = (wait && O.mqd) || ''; let ok = true, sent = done;
  for (const [who, em] of to) {
    if (done.includes(who)) continue;   // déjà parti lors d'un essai précédent
    const has = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(em), r = has ? await mail(env, deps, em, `نسخة العقد الموقّع ${C.no} — Speed`, html, att) : { ok: false, err: 'no_email' };
    if (r.ok) sent += who + ' '; else if (has) ok = false;
    await db.commit([{ path: 'ctrlog/' + 'm' + Date.now().toString(36) + crypto.randomUUID().slice(0, 8), data: { uid: C.uid, op: 'mail', cid, no: C.no, who, ok: r.ok, err: r.ok ? '' : r.err, at: Date.now(), by }, pre: { exists: false } }]).catch(() => {});
  }
  // échec : la tâche planifiée réessaie, 5 fois au plus
  if (wait) { const n = (O.mqn || 0) + 1, end = ok || n >= 5; await db.commit([{ path: 'onb/' + uid, data: { mailq: end ? '' : cid, mqn: n, mqd: end ? '' : sent }, mask: 1, pre: { exists: true } }]); }
}
async function after(env, deps, db, out, by) {
  for (const [k, a, kind, n, id] of out) try {
    if (k === 'mail') await sendCopies(env, deps, db, a, kind, by);
    else { const p = await db.get('private/' + a), role = (p && p.data.role) || 'pro'; await sendTo(env, deps, rest(env, deps.fetch || fetch), a, kind, n || '', { id: id || '', url: APPURL[role] || '/' }); }
  } catch (e) { console.log('contrats', k, e.message); }
}
/** Tâche planifiée : une fois par heure (le Worker est réveillé toutes les 2 minutes), 1 lecture quand le système est éteint */
export async function runContracts(env, deps = {}, now = Date.now(), force = false) {
  if (!force && new Date(now).getUTCMinutes() >= 2) return null;
  const f = deps.fetch || fetch, db = ctrDb(env, f), X = { uid: 'server', now, out: [], photos: requiredPhotos, place: placeAr };
  const r = await ctrCron(db, X, { due: max => db.find('onb', [['nx', 'GREATER_THAN', 0], ['nx', 'LESS_THAN_OR_EQUAL', max]], 200), mailq: () => db.find('onb', [['mailq', 'GREATER_THAN', '']], 3),
    alert: async L => { const cf = await db.get('config/contracts'), em = ((cf && cf.data.co) || {}).em; return !!em && (await mail(env, deps, em, `تنبيه: ${L.length} عقد أو وثيقة بحاجة إلى متابعة — Speed`, alertHtml(L.map(x => ({ ...x, date: dateAr(x.at) }))))).ok; } });
  await after(env, deps, db, X.out, 'server'); return r;
}
export async function contractsEvent(env, deps, tok, path, b, { ip, ua }) {
  const f = deps.fetch || fetch, I = idt(env, f), u = await I.me(tok); if (!u || u.disabled) return [401, { err: 'auth' }];
  const db = ctrDb(env, f), emailOf = x => x && x.email && !x.email.endsWith(TELDOM) ? x.email.toLowerCase() : '';
  const X = { uid: u.localId, email: emailOf(u), ownerUid: globalThis.__SPEED_OWNER || OWNER_UID, now: Date.now(), ua, photos: requiredPhotos, place: placeAr, out: [],
    ipH: ip && ip !== '0' ? (await hmac(env, 'ctr-ip:' + ip)).slice(0, 32) : '',   // empreinte de l'adresse IP, jamais l'adresse
    seal: s => hmac(env, s),
    mailOf: async uid => { const r = await f(`${env.IDT_BASE || 'https://identitytoolkit.googleapis.com'}/v1/projects/${env.PROJECT || PROJECT}/accounts:lookup`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await gtoken(env, f) }, body: JSON.stringify({ localId: [uid] }) }); const j = await r.json().catch(() => ({})); return emailOf(j.users && j.users[0]); } };
  const [s, r] = await ctrApi(db, X, path, b);
  // après l'écriture seulement ; un envoi raté n'annule jamais une signature (il est inscrit au journal et réessayé)
  if (s === 200) await after(env, deps, db, X.out, X.uid);
  return [s, r];
}
