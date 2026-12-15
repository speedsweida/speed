// Contrats électroniques : parcours complet par le vrai code du serveur (Worker), attaques comprises.
// Avec les émulateurs Firebase (GitHub Actions) ; sans eux, une petite base en mémoire qui respecte les mêmes préconditions.
import { handle } from '../workers/security/core.js';
import { runContracts } from '../workers/contracts/contracts.js'; import { contractPdf, runs } from '../js/ctrpdf.js';
import { addMonths, durText, strokesPath, hashContract, normName, fill, unknownVars, seenPro, seenParty, guessType } from '../js/ctrcore.js';
import { TPL } from '../js/ctrtpl.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const PJ = 'speed-test', AU = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', FS = 'http://127.0.0.1:8080/v1/projects/speed-ctr/databases/(default)/documents';
const emu = await fetch('http://127.0.0.1:8080/').then(() => true).catch(() => false);
console.log(emu ? '— émulateurs Firebase' : '— base en mémoire (émulateurs absents)');
// ---------- base en mémoire : GET avec masque, :commit atomique avec préconditions ----------
const DB = new Map(), US = new Map(); let clock = Date.now(), race = null;
const stamp = () => new Date(clock = Math.max(clock + 1, Date.now())).toISOString(), J = (s, o) => new Response(JSON.stringify(o), { status: s });
const fake = async (u, o = {}) => {
  u = String(u); const b = o.body ? JSON.parse(o.body) : null;
  if (u.includes('accounts:lookup')) { const x = [...US.values()].find(v => (b.idToken && v.idToken === b.idToken) || (b.localId && b.localId[0] === v.localId)); return x ? J(200, { users: [x] }) : J(400, {}); }
  if (u.endsWith('/documents:commit')) {
    if (race) { const r = race; race = null; r(); }
    for (const w of b.writes) { const k = w.update.name.split('/documents/')[1], d = DB.get(k), p = w.currentDocument; if (p && 'exists' in p && p.exists !== !!d) return J(400, { error: { status: 'FAILED_PRECONDITION' } }); if (p && p.updateTime && (!d || d.updateTime !== p.updateTime)) return J(400, { error: { status: 'FAILED_PRECONDITION' } }); }
    for (const w of b.writes) { const k = w.update.name.split('/documents/')[1], d = DB.get(k); DB.set(k, { fields: w.updateMask ? { ...((d && d.fields) || {}), ...w.update.fields } : w.update.fields, updateTime: stamp() }); } return J(200, {});
  }
  if (u.endsWith(':runQuery')) { const q = b.structuredQuery, c = q.from[0].collectionId + '/', OP = { GREATER_THAN: (a, v) => a > v, LESS_THAN_OR_EQUAL: (a, v) => a <= v };
    return J(200, [...DB].filter(([k, d]) => k.startsWith(c) && q.where.compositeFilter.filters.every(({ fieldFilter: x }) => { const v = d.fields[x.field.fieldPath]; return v && Object.keys(v)[0] === Object.keys(x.value)[0] && OP[x.op](dec(v), dec(x.value)); })).slice(0, q.limit).map(([, document]) => ({ document }))); }
  const k = decodeURIComponent(u.split('/documents/')[1] || '').split('?')[0]; if (o.method === 'PATCH') { DB.set(k, { fields: b.fields, updateTime: stamp() }); return J(200, {}); }
  const d = DB.get(k); return d ? J(200, d) : J(404, {});
};
const F = emu ? fetch : fake;
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const own = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const put = (p, o) => F(`${FS}/${p}`, { method: 'PATCH', headers: own, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async p => { const r = await F(`${FS}/${p}`, { headers: own }); if (!r.ok) return null; return Object.fromEntries(Object.entries((await r.json()).fields || {}).map(([k, v]) => [k, dec(v)])); };
const upd = async (p, o) => put(p, { ...(await get(p)), ...o });
let un = 0; const user = async email => { if (emu) return (await fetch(AU + '/v1/accounts:signUp?key=fake-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secret12', returnSecureToken: true }) })).json(); const x = { localId: 'uid' + (++un) + 'x', idToken: 'tok' + un, email }; US.set(x.localId, x); return x; };
const sent = [], ENV = { EMU: '1', PROJECT: PJ, IDT_BASE: AU, FS_BASE: FS, API_KEY: 'fake-key', FAKE_PUSH: '1', CODE_KEY: 'cle-de-test-tres-secrete', SMTP_PASS: 'x', SMTP_HOST: 'fake' };
// faux serveur SMTP : garde les messages envoyés
const mails = []; let smtpOn = true;
const connect = () => { if (!smtpOn) throw new Error('SMTP coupé'); let ctl, buf = '', data = false, to = '', au = 0; const te = new TextEncoder(), td = new TextDecoder(), say = s => ctl.enqueue(te.encode(s + '\r\n'));
  const readable = new ReadableStream({ start(c) { ctl = c; say('220 ok'); } });
  const writable = new WritableStream({ write(ch) { buf += td.decode(ch);
    for (;;) { if (data) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; mails.push({ to, raw: buf.slice(0, i) }); buf = buf.slice(i + 5); data = false; say('250 ok'); continue; }
      const i = buf.indexOf('\r\n'); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^RCPT/i.test(l)) to = (l.match(/<(.*)>/) || [])[1]; if (/^DATA/i.test(l)) { data = true; say('354 go'); } else if (/^AUTH LOGIN$/i.test(l)) say('334 VXNlcm5hbWU6'); else if (/^QUIT/i.test(l)) say('221 bye'); else if (/^[A-Za-z0-9+/=]+$/.test(l)) say(au++ ? '235 ok' : '334 UGFzc3dvcmQ6'); else say('250 ok'); } } });
  return { readable, writable, close: async () => {}, opened: Promise.resolve() }; };
let ipN = 0; const api = async (tok, p, b = {}, h = {}) => { const r = await handle(new Request('https://x/k/' + p, { method: 'POST', headers: { Origin: 'https://speedsweida.com', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'X-Test-IP': '10.0.' + (ipN++ >> 6) + '.1', 'User-Agent': 'Test/1.0', ...h }, body: JSON.stringify(b) }), ENV, { fetch: F, connect, sent }); return [r.status, await r.json()]; };
const is = ([s, j], S, e) => s === S && (!e || j.err === e);
const SIG = [[[40, 120], [60, 60], [90, 130], [120, 50], [150, 140], [190, 70], [230, 130]], [[260, 100], [300, 80], [340, 120], [390, 90], [430, 110], [480, 100]]];
const ACK = { read: true, terms: true, comm: true, esign: true };
const img = { img: 'data:image/jpeg;base64,AAAA', at: 1 };

// ---------- fonctions pures ----------
t('signature: a real drawing is accepted', !!strokesPath(SIG));
t('signature: empty, a dot, a tiny mark, out of frame, not integers → refused', [[], [[[5, 5]]], [Array.from({ length: 20 }, (_, i) => [100 + i % 3, 100])], [[[0, 0], [9999, 5]]], [[['a', 1]]], null, 'x'].every(s => !strokesPath(s)));
t('names: accents, case, spaces, Arabic variants ignored; another name is different', normName('  Élias  KHOURY') === normName('elias khoury') && normName('أحمد  الخَطيب') === normName('احمد الخطيب') && normName('Ahmad') !== normName('Samer'));
t('unknown placeholder detected', unknownVars('a {{company}} {{toto}}').join() === 'toto' && fill('{{company}}', { company: 'S' }).out === 'S');
t('all default templates: known placeholders, mandatory clauses', Object.values(TPL).length === 6 && Object.values(TPL).every(x => !unknownVars(x.body).length && ['company', 'partner', 'commission', 'terms', 'duration'].every(k => x.body.includes('{{' + k + '}}'))));
t('template proposed by activity', guessType('pro', { skills: ['taxi', 'food'] }) === 'driver' && guessType('pro', { skills: ['taxi'] }) === 'taxi' && guessType('pro', { skills: ['food'] }) === 'delivery');

// ---------- comptes ----------
const [OW, ST, NO, R, D, D2, FL, SP, EX, EM] = await Promise.all(['own', 'staffd', 'nothing', 'resto', 'driver', 'driver2', 'fleet', 'spro', 'existing', 'employee'].map(x => user(x + '@ctr.test')));
globalThis.__SPEED_OWNER = OW.localId; const U = x => x.localId, K = x => x.idToken;
await put('admins/' + U(OW), { role: 'owner', active: true, name: 'Maher' }); await put('admins/' + U(ST), { role: 'staff', active: true, name: 'Rana', perms: { drivers: true } }); await put('admins/' + U(NO), { role: 'staff', active: true, name: 'Zed', perms: { finance: true } });
await put('private/' + U(R), { role: 'resto', resto: { fn: 'سامي', ln: 'الأطرش', ph: '0933', em: 'autre@x.y', rn: 'مطعم سامي', ra: 'shahba' } }); await put('restos/' + U(R), { name: 'مطعم سامي', owner: 'سامي الأطرش', phone: '0933', status: 'pending', open: false, at: 'shahba' });
const pro = async (x, skills, o = {}) => { await put('private/' + U(x), { role: 'pro', pro: { fn: 'Karim', ln: 'Nasr', ph: '0944', plate: '123' } }); await put('pros/' + U(x), { name: 'Karim Nasr', status: 'pending', skills, veh: 1, at: 'shahba', ...o }); };
await pro(D, ['food']); await pro(D2, ['food', 'taxi']); await pro(SP, ['plumb'], { kind: 'spro' }); await pro(EX, ['food'], { status: 'approved', veh: 1 });
await put('private/' + U(FL), { role: 'fleet', fleet: { fn: 'Nour', ln: 'Azzam', co: 'Nour Cars', ph: '0955' } }); await put('fleets/' + U(FL), { name: 'Nour Cars', owner: 'Nour Azzam', phone: '0955', nv: 3, status: 'pending' });
await put('private/' + U(EM), { role: 'staff', staff: { rid: U(R) } });
await put('push/' + U(R), { t: { web1: { tok: 'tr', k: 'web', app: 'store', lang: 'ar', at: 1 } } });
const seenOf = async x => { const p = await get('private/' + U(x)), P = p[p.role], d = await get({ pro: 'pros', resto: 'restos', fleet: 'fleets' }[p.role] + '/' + U(x)), rep = `${P.fn} ${P.ln}`; return seenParty({ name: p.role === 'pro' ? rep : d.name, rep, ph: P.ph }); };
const onb = x => get('onb/' + U(x)), okAll = async x => Object.fromEntries(Object.keys((await onb(x)).docs).map(k => [k, { s: 'ok' }]));

// ---------- interrupteur, droits ----------
t('switch off: nothing can be submitted', is(await api(K(R), 'submit'), 409, 'off'));
await put('config/contracts', { on: true, co: { name: 'Speed Sweida', rep: 'Maher K.', addr: 'السويداء', reg: '', em: 'societe@ctr.test' } });
t('no token → 401', (await api('faux', 'submit'))[0] === 401);
t('an unknown origin is refused', (await api(K(R), 'submit', {}, { Origin: 'https://evil.test' }))[0] === 403);
t('missing documents are listed', (r => is(r, 422, 'docs_missing') && r[1].miss.join() === 'id,shop,lic')(await api(K(R), 'submit')));
t('restaurant employee / Speed Pro: not concerned', is(await api(K(EM), 'submit'), 403, 'not_partner') && is(await api(K(SP), 'submit'), 403, 'not_partner'));
t('an already active account cannot be pushed back into the process', is(await api(K(EX), 'submit'), 409, 'bad_state') && (await get('pros/' + U(EX))).status === 'approved');
for (const k of ['id', 'shop', 'lic']) await put(`pdocs/${U(R)}/f/${k}`, img);
t('complete file submitted → under review', is(await api(K(R), 'submit'), 200) && (await onb(R)).st === 'review');
t('submitting twice is refused', is(await api(K(R), 'submit'), 409, 'bad_state'));
for (const [n, x] of [['partner', R], ['staff without the right', NO], ['staff « drivers » on a restaurant', ST]]) t(`${n} cannot approve documents`, is(await api(K(x), 'a/review', { uid: U(R), act: 'ok', sub: (await onb(R)).sub, docs: await okAll(R) }), 403, 'forbidden'));
for (const p of ['a/send', 'a/tpl', 'a/cancel', 'a/mail']) t(`staff without « contracts » cannot call ${p}`, is(await api(K(ST), p, { uid: U(R), type: 'resto', cid: 'abcdefgh', title: 'xxxx', body: 'x' }), 403, 'forbidden'));
t('a false « owner » (role written on another account) has no right', await (async () => { await put('admins/' + U(NO), { role: 'owner', active: true }); const r = await api(K(NO), 'a/tpl', { type: 'resto', ...TPL.resto }); await put('admins/' + U(NO), { role: 'staff', active: true, perms: { finance: true } }); return is(r, 403, 'forbidden'); })());

// ---------- documents ----------
let o = await onb(R);
t('approval impossible while one document is not accepted', is(await api(K(OW), 'a/review', { uid: U(R), act: 'ok', sub: o.sub, docs: { id: { s: 'ok' }, shop: { s: 'ok' } } }), 422, 'docs_not_all_ok'));
t('decision on an outdated file refused', is(await api(K(OW), 'a/review', { uid: U(R), act: 'ok', sub: 1, docs: await okAll(R) }), 409, 'changed'));
t('completion requested for one document', is(await api(K(OW), 'a/review', { uid: U(R), act: 'more', sub: o.sub, note: 'صورة غير واضحة', docs: { id: { s: 'ok' }, shop: { s: 'ok' }, lic: { s: 'no', n: 'غير مقروءة' } } }), 200) && (await onb(R)).docs.lic.n === 'غير مقروءة');
t('resubmitting without sending the document again is refused', (r => is(r, 422, 'docs_same') && r[1].miss.join() === 'lic')(await api(K(R), 'submit')));
await new Promise(r => setTimeout(r, 30)); await put(`pdocs/${U(R)}/f/lic`, { ...img, at: 2 }); await put(`pdocs/${U(R)}/f/shop`, { ...img, at: 2 });
t('resubmitted; an accepted document that was replaced goes back to review', is(await api(K(R), 'submit'), 200) && (o = await onb(R)).docs.id.s === 'ok' && o.docs.shop.s === 'new' && o.docs.lic.s === 'new', o);
t('contract impossible before the documents are approved', is(await api(K(OW), 'a/send', { uid: U(R), type: 'resto', tplv: 1, comm: 12, days: 10 }), 409, 'docs_first'));
t('documents approved', is(await api(K(OW), 'a/review', { uid: U(R), act: 'ok', sub: o.sub, docs: await okAll(R) }), 200) && (await onb(R)).st === 'docsok');
t('account still NOT active after document approval', (await get('restos/' + U(R))).status === 'pending');
t('partner notified (documents approved)', sent.some(x => x.uid === U(R) && x.title.includes('وثائقك')), sent);

// ---------- modèles ----------
t('template without mandatory fields refused', is(await api(K(OW), 'a/tpl', { type: 'resto', title: 'عقد', body: 'x'.repeat(300) }), 422, 'tpl_must') && is(await api(K(OW), 'a/tpl', { type: 'resto', title: 'عقد', body: TPL.resto.body + ' {{toto}}' }), 422, 'tpl_vars'));
t('contract impossible without a template', is(await api(K(OW), 'a/send', { uid: U(R), type: 'resto', tplv: 1, comm: 12 }), 422, 'tpl_missing'));
for (const k of Object.keys(TPL)) await api(K(OW), 'a/tpl', { type: k, title: TPL[k].title, body: TPL[k].body });
t('a change creates a new version, the old one is kept', is(await api(K(OW), 'a/tpl', { type: 'resto', title: 'عقد ثان', body: TPL.resto.body }), 200) && (await get('ctpl/resto')).v === 2 && (await get('ctpl/resto_v1')).title === TPL.resto.title);

// ---------- envoi ----------
const S0 = { uid: U(R), type: 'resto', tplv: 2, comm: 12.5, terms: 'دفع أسبوعي', dur: 12, days: 10, seen: await seenOf(R) };
t('commission out of range / text refused', is(await api(K(OW), 'a/send', { ...S0, comm: 80 }), 422, 'bad_comm') && is(await api(K(OW), 'a/send', { ...S0, comm: '12' }), 422, 'bad_comm'));
t('wrong category or outdated template refused', is(await api(K(OW), 'a/send', { ...S0, type: 'taxi' }), 400, 'bad_type') && is(await api(K(OW), 'a/send', { ...S0, tplv: 1 }), 409, 'changed'));
t('party details changed since the preview → refused', is(await api(K(OW), 'a/send', { ...S0, seen: 'x|y|z' }), 409, 'changed'));
let [s, c1] = await api(K(OW), 'a/send', S0); t('contract sent', s === 200 && /^SPD-\d{4}-\d{5}$/.test(c1.no), c1);
let c = await get('contracts/' + c1.id);
t('contract text complete: company, partner, commission, terms, place, version', ['Speed Sweida', 'مطعم سامي', '12.5 %', 'دفع أسبوعي', 'شهبا'].every(x => c.body.includes(x)) && !c.body.includes('{{') && c.tplv === 2 && c.hash === await hashContract(c), c.body);
t('partner notified to sign', sent.some(x => x.uid === U(R) && x.text.includes(c.no)));
t('contract e-mail address = address of the account, never the typed one', c.party.em === 'resto@ctr.test', c.party);

// ---------- signature : toutes les façons de tricher ----------
const G = { cid: c1.id, hash: c.hash, name: 'سامي الأطرش', strokes: SIG, acks: ACK }, pend = async () => (await get('restos/' + U(R))).status === 'pending' && !await get('ctrsig/' + c1.id);
const cheat = async (n, tok, x, st, e) => t('ATTACK refused: ' + n, is(await api(tok, 'sign', { ...G, ...x }), st, e) && await pend());
await cheat('another account signs', K(D), {}, 404, 'not_found'); await cheat('the administrator signs for the partner', K(OW), {}, 404, 'not_found');
await cheat('no signature drawn', K(R), { strokes: [] }, 422, 'sig_empty'); await cheat('one box not ticked', K(R), { acks: { ...ACK, comm: false } }, 422, 'acks_missing'); await cheat('boxes as text', K(R), { acks: { ...ACK, comm: 'true' } }, 422, 'acks_missing');
await cheat('another name', K(R), { name: 'Autre Personne' }, 422, 'name_mismatch'); await cheat('another text hash', K(R), { hash: 'f'.repeat(64) }, 409, 'changed');
await cheat('invented contract', K(R), { cid: 'cinventexxxx' }, 404, 'not_found'); await cheat('path injection in the contract id', K(R), { cid: '../restos/x' }, 400, 'bad_id');
await upd('contracts/' + c1.id, { comm: 1 }); await cheat('commission changed in the database after sending', K(R), {}, 409, 'changed'); await upd('contracts/' + c1.id, { comm: 12.5 });
await upd('contracts/' + c1.id, { exp: 5 }); await cheat('expired contract', K(R), {}, 409, 'expired'); await upd('contracts/' + c1.id, { exp: c.exp });
await upd('onb/' + U(R), { st: 'docsok' }); await cheat('step skipped', K(R), {}, 409, 'bad_state'); await upd('onb/' + U(R), { st: 'sent' });
await upd('restos/' + U(R), { status: 'suspended' }); t('ATTACK refused: suspended account', is(await api(K(R), 'sign', G), 409, 'bad_state')); await upd('restos/' + U(R), { status: 'pending' });
await put('deleted/' + U(R), { at: 1 }); await cheat('deleted account', K(R), {}, 403, 'deleted');
if (emu) await F(`${FS}/deleted/${U(R)}`, { method: 'DELETE', headers: own }); else DB.delete('deleted/' + U(R));
t('opening marks the contract « viewed »', is(await api(K(R), 'view', { cid: c1.id }), 200) && (await get('contracts/' + c1.id)).st === 'viewed');

// ---------- signature valide ----------
if (!emu) race = () => { const k = 'restos/' + U(R), d = DB.get(k); DB.set(k, { ...d, updateTime: stamp() }); };   // fiche modifiée au même instant : le serveur relit et réussit
const both = await Promise.all([api(K(R), 'sign', G), api(K(R), 'sign', G)]);
t('valid signature (even sent twice at once) → one signature, account activated by the server', both.some(r => r[0] === 200 && r[1].activated) && both.filter(r => r[1].activated).length === 1, both);
const r1 = await get('restos/' + U(R)), g1 = await get('ctrsig/' + c1.id); c = await get('contracts/' + c1.id);
t('restaurant active, no other field touched (commission included)', r1.status === 'approved' && r1.name === 'مطعم سامي' && !('comm' in r1) && r1.open === false, r1);
t('recorded: date, signer, version, hash, seal; IP only as a fingerprint', c.st === 'signed' && c.signer === 'سامي الأطرش' && Math.abs(c.signedAt - Date.now()) < 60000 && g1.hash === c.hash && g1.rev === 1 && g1.uid === U(R) && /^[0-9a-f]{64}$/.test(g1.seal) && /^[0-9a-f]{32}$/.test(g1.ipH) && !JSON.stringify(g1).includes('10.0.'), g1);
// copie PDF par e-mail
t('copy waiting to be sent, recorded with the signature itself', (await onb(R)).mailq === c1.id && !mails.length);
t('nobody else can trigger the copy', is(await api(K(D), 'copy', { cid: c1.id }), 404));
await api(K(R), 'copy', { cid: c1.id });
t('signed copy sent to both parties, at the account address', mails.length === 2 && mails.some(m => m.to === 'resto@ctr.test') && mails.some(m => m.to === 'societe@ctr.test'), mails.map(m => m.to));
const pdfOf = m => { const x = m.raw.split(/Content-Disposition: attachment; filename="[\w.-]+\.pdf"\r\n\r\n/)[1]; return x ? Buffer.from(x.split('\r\n--')[0].replace(/\s/g, ''), 'base64') : null; };
{ const P = pdfOf(mails[0]), same = Buffer.from(contractPdf(await get('contracts/' + c1.id), await get('ctrsig/' + c1.id))); t('PDF attached: valid file, strictly identical to the one downloaded in the app', P && P.subarray(0, 5).toString() === '%PDF-' && P.equals(same), P && P.length); if (process.env.PDF_OUT && P) (await import('node:fs')).writeFileSync(process.env.PDF_OUT, P); }
await api(K(R), 'copy', { cid: c1.id }); t('copy sent only once', mails.length === 2 && (await onb(R)).mailq === '');
t('12-month contract: end date computed by the server', c.dur === 12 && c.endsAt === addMonths(g1.at, 12) && (await onb(R)).cEnd === c.endsAt && c.body.includes('لمدة سنة واحدة'));
t('integrity check OK for the partner and the team', (await api(K(R), 'verify', { cid: c1.id }))[1].valid === true && (await api(K(OW), 'verify', { cid: c1.id }))[1].valid === true && is(await api(K(D), 'verify', { cid: c1.id }), 403));

// ---------- verrou après signature ----------
const snap = JSON.stringify([c, g1]), same = async () => JSON.stringify([await get('contracts/' + c1.id), await get('ctrsig/' + c1.id)]) === snap;
t('signing again changes nothing', (await api(K(R), 'sign', G))[1].already === true && await same());
t('signed contract cannot be cancelled, declined or « viewed » again', is(await api(K(OW), 'a/cancel', { cid: c1.id }), 409, 'locked') && is(await api(K(R), 'decline', { cid: c1.id, why: 'non merci' }), 409, 'locked') && is(await api(K(R), 'view', { cid: c1.id }), 200) && await same());
await api(K(OW), 'a/tpl', { type: 'resto', title: 'عقد ثالث', body: TPL.resto.body }); t('changing the template does not change a signed contract', await same());
await upd('contracts/' + c1.id, { body: c.body + ' ' }); t('text altered directly in the database → detected', (await api(K(OW), 'verify', { cid: c1.id }))[1].valid === false); await put('contracts/' + c1.id, c);
await put('ctrsig/' + c1.id, { ...g1, at: g1.at - 1 }); t('signature date altered → detected', (await api(K(OW), 'verify', { cid: c1.id }))[1].valid === false); await put('ctrsig/' + c1.id, g1);

// ---------- avenant = nouveau contrat ----------
[s, j2] = await api(K(OW), 'a/send', { ...S0, tplv: 3, comm: 10 }); var j2; const c2 = await get('contracts/' + j2.id);
t('amendment: a NEW contract, version 2, linked to the previous one', s === 200 && c2.rev === 2 && c2.prev === c1.id && c2.activate === false && await same(), [s, j2]);
t('active account stays active while waiting', (await get('restos/' + U(R))).status === 'approved' && (await onb(R)).st === 'active');
t('declined with a reason: the account stays active', is(await api(K(R), 'decline', { cid: j2.id, why: 'العمولة مرتفعة' }), 200) && (await get('restos/' + U(R))).status === 'approved' && (await onb(R)).cid === '');
let [, j3] = await api(K(OW), 'a/send', { ...S0, tplv: 3, comm: 10 }), [, j4] = await api(K(OW), 'a/send', { ...S0, tplv: 3, comm: 9 });
t('sending again cancels the previous unsigned contract', (await get('contracts/' + j3.id)).st === 'cancelled' && is(await api(K(R), 'sign', { ...G, cid: j3.id, hash: (await get('contracts/' + j3.id)).hash }), 409, 'bad_state'));
t('numbers never repeat', new Set([c1.no, j2.no, j3.no, j4.no]).size === 4);
t('amendment signed; current contract updated, first one intact', is(await api(K(R), 'sign', { ...G, cid: j4.id, hash: (await get('contracts/' + j4.id)).hash }), 200) && (await onb(R)).cur === j4.id && await same());

// ---------- chauffeur : activités verrouillées sur ce qui a été vérifié ----------
for (const k of ['id', 'selfie', 'car_out', 'reg', 'lic']) { await put(`ids/${U(D)}/photos/${k}`, img); await put(`ids/${U(D2)}/photos/${k}`, img); }
await api(K(D), 'submit'); let od = await onb(D), dp = await get('pros/' + U(D));
await upd('pros/' + U(D), { skills: ['food', 'taxi'] });
t('activities changed during the review → team must look again', is(await api(K(ST), 'a/review', { uid: U(D), act: 'ok', sub: od.sub, seen: seenPro(dp), docs: await okAll(D) }), 409, 'changed')); await upd('pros/' + U(D), { skills: ['food'] });
t('staff « drivers » approves the driver', is(await api(K(ST), 'a/review', { uid: U(D), act: 'ok', sub: od.sub, seen: seenPro(dp), docs: await okAll(D) }), 200));
let [, jd] = await api(K(OW), 'a/send', { uid: U(D), type: 'delivery', tplv: 1, comm: 15, days: 5, seen: await seenOf(D) });
await upd('pros/' + U(D), { skills: ['food', 'taxi'], veh: 0 });   // triche : s'ajouter le taxi juste avant de signer
t('driver signs → activated ONLY with the verified activities and vehicle', is(await api(K(D), 'sign', { cid: jd.id, hash: (await get('contracts/' + jd.id)).hash, name: 'karim NASR', strokes: SIG, acks: ACK }), 200) && (r => r.status === 'approved' && r.skills.join() === 'food' && r.veh === 1)(await get('pros/' + U(D))), await get('pros/' + U(D)));

// ---------- refus, réouverture, inscription ancienne ----------
t('team takes charge of an older pending file', is(await api(K(ST), 'a/review', { uid: U(D2), act: 'take' }), 200) && (await onb(D2)).st === 'review');
t('refusal needs a reason', is(await api(K(ST), 'a/review', { uid: U(D2), act: 'reject', note: '' }), 422, 'note_required'));
t('file refused → account refused', is(await api(K(ST), 'a/review', { uid: U(D2), act: 'reject', note: 'رخصة منتهية' }), 200) && (await get('pros/' + U(D2))).status === 'rejected' && is(await api(K(D2), 'submit'), 409));
t('reopened → under review, still not active', is(await api(K(ST), 'a/review', { uid: U(D2), act: 'reopen' }), 200) && (await get('pros/' + U(D2))).status === 'pending' && (await onb(D2)).st === 'review');

// ---------- flotte, e-mail en panne ----------
for (const k of ['id', 'creg', 'vehs']) await put(`pdocs/${U(FL)}/f/${k}`, img);
await api(K(FL), 'submit'); await api(K(OW), 'a/review', { uid: U(FL), act: 'ok', sub: (await onb(FL)).sub, docs: await okAll(FL) });
let [, jf] = await api(K(OW), 'a/send', { uid: U(FL), type: 'fleet', tplv: 1, comm: 15, days: 5, seen: await seenOf(FL) }); smtpOn = false;
t('fleet signs; e-mail service down does not block activation', is(await api(K(FL), 'sign', { cid: jf.id, hash: (await get('contracts/' + jf.id)).hash, name: 'Nour Azzam', strokes: SIG, acks: ACK }), 200) && (await get('fleets/' + U(FL))).status === 'approved');
await api(K(FL), 'copy', { cid: jf.id }); t('failed copy stays in the queue', (await onb(FL)).mailq === jf.id && (await onb(FL)).mqn === 1); smtpOn = true;
let T0 = Date.now() + 600000; const cron = async at => runContracts(ENV, { fetch: F, connect, sent }, at, true);
const mq = mails.length; await cron(T0); t('the scheduled task sends it again by itself, with the PDF', mails.slice(mq).filter(m => m.to === 'fleet@ctr.test' && pdfOf(m)).length === 1 && (await onb(FL)).mailq === '', mails.slice(mq).map(m => m.to));
const m0 = mails.length; t('copy sent again by the team', is(await api(K(OW), 'a/mail', { cid: jf.id }), 200) && mails.length === m0 + 2);
t('existing active driver: a contract can be sent, it never changes the account', await (async () => { const [st, j] = await api(K(OW), 'a/send', { uid: U(EX), type: 'delivery', tplv: 1, comm: 15, days: 5, seen: await seenOf(EX) }), b0 = JSON.stringify(await get('pros/' + U(EX))); const r = await api(K(EX), 'sign', { cid: j.id, hash: (await get('contracts/' + j.id)).hash, name: 'Karim Nasr', strokes: SIG, acks: ACK }); return st === 200 && is(r, 200) && r[1].activated === false && JSON.stringify(await get('pros/' + U(EX))) === b0; })());
// ---------- durée, renouvellement, fin, échéances ----------
t('durations in words; months added without overflow', durText(0) === 'لمدة غير محددة' && durText(6) === 'لمدة 6 أشهر' && durText(18) === 'لمدة 18 شهراً' && new Date(addMonths(Date.UTC(2027, 0, 31), 1)).toISOString().startsWith('2027-02-28'));
t('PDF text order: Latin words, numbers and dates kept left to right', runs('رقم SPD-2026-00001 — 15/12/2026 من Speed Sweida 12.5 %').filter(x => x.ltr).map(x => x.t).join('|') === 'SPD-2026-00001|15/12/2026|Speed Sweida 12.5' || runs('من Speed Sweida و 12.5 %').filter(x => x.ltr).map(x => x.t).join('|') === 'Speed Sweida|12.5');
for (const [n, p, x] of [['end', 'a/end', { why: 'xxxx' }], ['end undo', 'a/endcancel', {}], ['documents', 'a/redo', { kinds: ['id'] }]]) t(`ATTACK refused: partner calls « ${n} »`, is(await api(K(D), p, { uid: U(R), ...x }), 403, 'forbidden'));
t('staff « drivers » cannot end a contract', is(await api(K(ST), 'a/end', { uid: U(D), why: 'xxxx' }), 403, 'forbidden'));
const day = 86400000, act = async (x, c) => (await get(c + '/' + U(x))).status;
t('partner asks to end his contract: account still active, team notified', is(await api(K(D), 'endreq', { why: 'سفر' }), 200) && (await onb(D)).rv === true && await act(D, 'pros') === 'approved' && is(await api(K(D), 'endreq', { why: 'سفر' }), 409));
t('ending needs a reason', is(await api(K(OW), 'a/end', { uid: U(D), why: '' }), 422, 'note_required'));
const eff = Date.now() + 15 * day; t('end scheduled in 15 days: account still active, recorded', is(await api(K(OW), 'a/end', { uid: U(D), why: 'بطلب من الشريك', eff }), 200) && (await onb(D)).tEnd === eff && await act(D, 'pros') === 'approved');
t('end undone then scheduled again', is(await api(K(OW), 'a/endcancel', { uid: U(D) }), 200) && (await onb(D)).tEnd === 0 && is(await api(K(OW), 'a/end', { uid: U(D), why: 'بطلب من الشريك', eff }), 200));
await cron(eff - day); t('day before: nothing stopped', await act(D, 'pros') === 'approved');
const cd0 = JSON.stringify(await get('contracts/' + jd.id)); await cron(eff + 1000);
t('end date reached: account stopped by the server, signed contract untouched', await act(D, 'pros') === 'suspended' && (await onb(D)).st === 'ended' && JSON.stringify(await get('contracts/' + jd.id)) === cd0);
t('partner cannot sign or submit his way back', is(await api(K(D), 'submit'), 409) && is(await api(K(D), 'sign', { cid: jd.id }), 200) && await act(D, 'pros') === 'suspended');
let [sr, jr] = await api(K(OW), 'a/send', { uid: U(D), type: 'delivery', tplv: 1, comm: 15, dur: 6, days: 5, seen: await seenOf(D) });
t('renewal after the end: new contract → signature reactivates', sr === 200 && await act(D, 'pros') === 'suspended' && is(await api(K(D), 'sign', { cid: jr.id, hash: (await get('contracts/' + jr.id)).hash, name: 'Karim Nasr', strokes: SIG, acks: ACK }), 200) && await act(D, 'pros') === 'approved' && (await onb(D)).re === false, [sr, jr]);
// renouvellement anticipé : le compte ne s'arrête jamais
const e0 = (await onb(R)).cEnd; let [, jn] = await api(K(OW), 'a/send', { ...S0, tplv: 3, dur: 24 });
t('early renewal signed: new end date, account never interrupted', is(await api(K(R), 'sign', { ...G, cid: jn.id, hash: (await get('contracts/' + jn.id)).hash }), 200) && (await onb(R)).cEnd > Date.now() + 700 * day && await act(R, 'restos') === 'approved' && e0 !== (await onb(R)).cEnd); await api(K(R), 'copy', { cid: jn.id });
// documents à échéance
t('document renewal requested: account stays active, only that document reopens', is(await api(K(OW), 'a/redo', { uid: U(R), kinds: ['lic'], note: 'تجديد' }), 200) && (await onb(R)).redo.join() === 'lic' && await act(R, 'restos') === 'approved');
t('old document not accepted as the new one', is(await api(K(R), 'redosend'), 422, 'docs_same')); await new Promise(r => setTimeout(r, 30)); await put(`pdocs/${U(R)}/f/lic`, { ...img, at: 3 });
t('new document sent', is(await api(K(R), 'redosend'), 200) && (await onb(R)).rst === 'review'); const ob = await onb(R), x0 = Date.now() + 25 * day;
t('expired document refused', is(await api(K(OW), 'a/redook', { uid: U(R), sub: ob.rsub, docs: { lic: { s: 'ok', x: 1000 } } }), 422, 'doc_expired'));
t('document accepted with its expiry date', is(await api(K(OW), 'a/redook', { uid: U(R), sub: ob.rsub, docs: { lic: { s: 'ok', x: x0 } } }), 200) && (o = await onb(R)).dx.lic === x0 && o.nx === x0 && o.rst === '', o);
const alertsTo = () => mails.filter(m => m.to === 'societe@ctr.test' && !pdfOf(m)).length; let a0 = alertsTo(); smtpOn = false; await cron(Date.now()); smtpOn = true;
t('alert e-mail that fails is not considered sent', alertsTo() === a0 && !((await onb(R)).al || {}).doclic); await cron(Date.now());
t('team alerted 30 days before, partner too', alertsTo() === a0 + 1 && sent.some(x => x.uid === U(R) && x.text.includes('صلاحية')), alertsTo());
await cron(Date.now() + day); t('not repeated the next day', alertsTo() === a0 + 1); await cron(x0 - 6 * day); t('alerted again 7 days before', alertsTo() === a0 + 2); await cron(x0 + 1000); t('…and on the expiry day; the account is not stopped automatically', alertsTo() === a0 + 3 && await act(R, 'restos') === 'approved');
await upd('config/contracts', { on: false }); const snapAll = JSON.stringify([await onb(R), await onb(D)]); await cron(Date.now() + 900 * day);
t('switch off: the scheduled task does nothing at all', JSON.stringify([await onb(R), await onb(D)]) === snapAll && is(await api(K(OW), 'a/send', { ...S0, tplv: 3 }), 409, 'off')); await upd('config/contracts', { on: true });
t('all earlier contracts are still archived and intact', (await Promise.all([c1.id, j4.id, jn.id].map(id => api(K(OW), 'verify', { cid: id })))).every(x => x[1].valid === true));
t('unknown route', is(await api(K(R), 'activate', {}), 404) && is(await api(K(R), 'constructor', {}), 404));
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
