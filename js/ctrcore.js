// Speed — contrats électroniques : TOUTES les règles métier, au même endroit.
// Exécuté par le serveur (Worker « speed-security », workers/contracts/contracts.js), avec les droits du service :
// les applis ne peuvent écrire ni l'état d'activation, ni les contrats, ni les signatures (règles Firestore : write = false).
// Le même fichier sert au mode démo (tests dans le navigateur) et aux tests Node. Aucun secret ici, aucun import.
//
// Étapes d'un dossier (onb/{uid}.st), dans cet ordre, jamais sautées :
//   (rien) → review (documents envoyés) ⇄ more (à compléter) → docsok (acceptés) → sent (contrat envoyé) → active (signé, compte activé)
//   active → ended : contrat terminé (a/end), compte arrêté ; il faut un nouveau contrat signé pour le réactiver
//   rejected : dossier refusé (l'équipe peut le rouvrir).
// Contrat (contracts/{id}.st) : sent → viewed → signed | declined | cancelled. Un contrat « signed » n'est plus jamais écrit.
export const COL = { pro: 'pros', resto: 'restos', fleet: 'fleets' };
export const PERM = { pro: 'drivers', resto: 'restos', fleet: 'drivers' };
export const TYPES = { resto: ['resto', 'shop'], pro: ['delivery', 'taxi', 'driver'], fleet: ['fleet'] };
export const ALLTYPES = Object.values(TYPES).flat();
// documents possibles ; ceux des chauffeurs restent à leur place actuelle (ids/{uid}/photos), restaurants et flottes : pdocs/{uid}/f
export const DOCS = { pro: ['id', 'selfie', 'car_out', 'car_in', 'reg', 'lic', 'cert'], resto: ['id', 'shop', 'lic', 'creg', 'other'], fleet: ['id', 'creg', 'vehs', 'other'] };
export const DEFNEED = { resto: ['id', 'shop', 'lic'], fleet: ['id', 'creg', 'vehs'] };
export const ACKS = ['read', 'terms', 'comm', 'esign'];
export const PEND = ['sent', 'viewed'];
export const SIGW = 600, SIGH = 200, DAY = 86400000;
export const WARN = [30, 7, 0];   // alertes avant l'échéance d'un contrat ou d'un document (jours)
/** Même jour, n mois plus tard (dernier jour du mois si besoin) */
export const addMonths = (ts, n) => { const d = new Date(ts), j = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(j, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime(); };
export const durText = n => !n ? 'لمدة غير محددة' : n === 1 ? 'لمدة شهر واحد' : n === 2 ? 'لمدة شهرين' : n === 12 ? 'لمدة سنة واحدة' : n === 24 ? 'لمدة سنتين' : `لمدة ${n} ${n <= 10 ? 'أشهر' : 'شهراً'}`;
/** Prochaine échéance d'un dossier : document, contrat ou fin programmée (0 = aucune) */
export const nextOf = o => { const L = [...Object.values(o.dx || {}), o.cEnd || 0, o.tEnd || 0].filter(x => x > 0); return L.length ? Math.min(...L) : 0; };
/** Échéances d'un dossier → [{ k: 'contract' | 'end' | 'doc', d, at }] */
export const dues = o => [...(o.tEnd ? [{ k: 'end', at: o.tEnd }] : o.cEnd ? [{ k: 'contract', at: o.cEnd }] : []), ...Object.entries(o.dx || {}).filter(([, v]) => v > 0).map(([d, at]) => ({ k: 'doc', d, at }))];

export const docPath = (kind, uid, k) => kind === 'pro' ? `ids/${uid}/photos/${k}` : `pdocs/${uid}/f/${k}`;
const str = (v, n) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const newId = p => p + Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');

/** Documents exigés pour un compte. needCfg = config/contracts.need ; photos = requiredPhotos (js/account.js) */
export function needDocs(kind, D, needCfg, photos) {
  if (kind === 'pro') return photos(Array.isArray(D.skills) ? D.skills : [], +D.veh || 0);
  const L = needCfg && Array.isArray(needCfg[kind]) ? needCfg[kind].filter(k => DOCS[kind].includes(k)) : DEFNEED[kind];
  return [...new Set(['id', ...L])];   // pièce d'identité : toujours
}
/** Modèle proposé par défaut (l'équipe peut en choisir un autre de la même catégorie) */
export function guessType(kind, D) {
  if (kind !== 'pro') return kind;
  const s = D.skills || [], tx = s.includes('taxi'), dl = s.some(x => ['food', 'parcel', 'move'].includes(x));
  return tx && dl ? 'driver' : tx ? 'taxi' : 'delivery';
}
/** Comparaison d'un nom tapé au nom du dossier : espaces, majuscules, accents et voyelles arabes ignorés */
export const normName = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0655\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().replace(/\s+/g, ' ').trim();

/** Ce que l'équipe a sous les yeux au moment de décider (comparé à la base par le serveur) */
export const seenPro = D => [...(D.skills || [])].sort().join(',') + '|' + (+D.veh || 0);
export const seenParty = p => [p.name, p.rep, p.ph].join('|');

// ---------- texte du contrat ----------
export const VARS = ['company', 'company_rep', 'company_addr', 'company_reg', 'partner', 'partner_rep', 'partner_phone', 'partner_email', 'partner_addr', 'partner_plate', 'commission', 'terms', 'duration', 'number', 'version', 'date'];
/** Remplace {{champ}} ; un champ inconnu est une erreur (jamais un contrat avec un trou) */
export function fill(body, vars) {
  const bad = []; const out = String(body).replace(/\{\{\s*([\w]+)\s*\}\}/g, (m, k) => { if (!(k in vars)) { bad.push(k); return m; } return String(vars[k] ?? '') || '—'; });
  return { out, bad };
}
export const unknownVars = body => fill(body, Object.fromEntries(VARS.map(k => [k, 'x']))).bad;
export const dateAr = ts => { const d = new Date(ts + 3 * 3600000); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };   // heure de Syrie (UTC+3)
/** Forme unique d'un contrat : tout ce à quoi le partenaire s'engage. Son empreinte SHA-256 est affichée, signée et revérifiée. */
const CANON = ['no', 'rev', 'uid', 'kind', 'type', 'tpl', 'tplv', 'title', 'body', 'comm', 'terms', 'dur', 'party', 'co', 'sentAt', 'exp', 'activate', 'prev'];
const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v ?? null;
export const canonical = c => JSON.stringify(CANON.map(k => [k, stable(c[k])]));
export const hashContract = c => sha256(canonical(c));

// ---------- signature dessinée ----------
/** Traits [[ [x,y], … ], …] dans un cadre 600 × 200 → chemin SVG, ou null si vide / trop petit / invalide */
export function strokesPath(S) {
  if (!Array.isArray(S) || !S.length || S.length > 60) return null;
  let n = 0, len = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, d = '';
  for (const s of S) {
    if (!Array.isArray(s) || !s.length) return null;
    for (let i = 0; i < s.length; i++) {
      const p = s[i]; if (!Array.isArray(p) || p.length !== 2) return null;
      const [x, y] = p; if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > SIGW || y < 0 || y > SIGH) return null;
      if (++n > 4000) return null;
      if (i) len += Math.hypot(x - s[i - 1][0], y - s[i - 1][1]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); d += (i ? 'L' : 'M') + x + ' ' + y;
    }
  }
  return n >= 12 && len >= 120 && x1 - x0 >= 50 && y1 - y0 >= 10 ? d : null;
}
export const okPath = d => typeof d === 'string' && d.length < 60000 && /^(?:[ML]\d{1,3} \d{1,3})+$/.test(d);
export const sealText = (c, s) => ['speed-ctr-1', c.id, c.no, c.rev, c.uid, s.hash, s.name, s.at, s.path, s.ipH, s.ua, s.acks.join(',')].join('|');

// ---------- moteur ----------
const E = (status, err, x) => Object.assign(new Error(err), { status, code: err, x });
const need = (c, s, e) => { if (!c) throw E(s, e); };

/** Dossier d'un partenaire : catégorie, fiche publique, coordonnées privées. Employés et Speed Pro : non concernés. */
async function account(db, uid) {
  need(typeof uid === 'string' && /^[\w-]{1,128}$/.test(uid), 400, 'bad_uid');
  const pv = await db.get('private/' + uid); need(pv, 404, 'no_account');
  need(!await db.get('deleted/' + uid), 403, 'deleted');
  const P = pv.data, kind = P.role ? (COL[P.role] ? P.role : null) : ['pro', 'resto', 'fleet'].find(k => P[k]); need(kind, 403, 'not_partner');
  const d = await db.get(COL[kind] + '/' + uid); need(d, 404, 'no_account');
  need(!(kind === 'pro' && d.data.kind === 'spro' && !(d.data.skills || []).some(s => s === 'taxi' || s === 'food')), 403, 'not_partner');
  return { kind, D: d.data, at: d.updateTime, me: P[kind] || {} };
}
const onbOf = async (db, uid) => { const o = await db.get('onb/' + uid); return o ? { ...o.data, _at: o.updateTime } : null; };
const pre = o => o ? (o._at ? { updateTime: o._at } : undefined) : { exists: false };
const log = (X, uid, op, x = {}) => ({ path: 'ctrlog/' + newId('l'), data: { uid, op, at: X.now, by: X.uid, ...x }, pre: { exists: false } });
async function conf(db) { const c = await db.get('config/contracts'); return (c && c.data) || {}; }

async function admin(db, X, perm) {
  const a = await db.get('admins/' + X.uid), A = a && a.data; need(X.demoOwner || (A && A.active !== false), 403, 'forbidden');
  const owner = X.demoOwner || (A.role === 'owner' && X.uid === X.ownerUid), ok = owner || (A.role === 'staff' && A.perms && A.perms[perm] === true);
  need(ok, 403, 'forbidden'); return { owner, name: (A && A.name) || X.uid };
}

// --- partenaire : « mes documents sont envoyés » (aussi pour l'équipe, à sa place : dossiers inscrits avant la mise en service) ---
async function submit(db, X, uid, by) {
  const C = await conf(db); need(C.on === true, 409, 'off');
  const a = await account(db, uid); need((a.D.status || 'pending') === 'pending', 409, 'bad_state');
  const O = await onbOf(db, uid); need(!O || O.st === 'more', 409, 'bad_state');
  const L = [...new Set([...needDocs(a.kind, a.D, C.need, X.photos), ...Object.keys((O && O.docs) || {}).filter(k => O.docs[k].s === 'no')])];
  const got = await Promise.all(L.map(k => db.has(docPath(a.kind, uid, k))));
  const miss = L.filter((k, i) => !got[i]); if (miss.length) throw E(422, 'docs_missing', { miss });
  // document refusé : il faut vraiment un nouvel envoi, postérieur à la décision de l'équipe
  const same = L.filter((k, i) => O && O.docs && O.docs[k] && O.docs[k].s === 'no' && got[i].t && got[i].t <= O.revAt); if (same.length) throw E(422, 'docs_same', { miss: same });
  // document déjà accepté mais remplacé depuis : il repasse en vérification
  const docs = Object.fromEntries(L.map((k, i) => [k, O && O.docs && O.docs[k] && O.docs[k].s === 'ok' && !(got[i].t > O.revAt) ? O.docs[k] : { s: 'new', n: '' }]));
  await db.commit([{ path: 'onb/' + uid, data: { uid, kind: a.kind, name: a.D.name || '', st: 'review', docs, note: '', sub: X.now, upd: X.now, n: ((O && O.n) || 0) + 1 }, pre: pre(O) },
    log(X, uid, 'submit', { docs: L.join(','), ...(by ? { byn: by } : {}) })]);
  return { st: 'review' };
}

// --- équipe : accepter, demander un complément, refuser, rouvrir ---
async function review(db, X, b) {
  const a = await account(db, b.uid), A = await admin(db, X, PERM[a.kind]), O = await onbOf(db, b.uid), uid = b.uid, note = str(b.note, 600), st = a.D.status || 'pending';
  if (b.act === 'take') return submit(db, X, uid, A.name);
  need(O, 409, 'bad_state');
  if (b.act === 'reopen') {
    need(O.st === 'rejected' && st === 'rejected', 409, 'bad_state');
    await db.commit([{ path: 'onb/' + uid, data: { st: 'review', sub: X.now, upd: X.now, note: '' }, mask: 1, pre: pre(O) }, { path: `${COL[a.kind]}/${uid}`, data: { status: 'pending' }, mask: 1, pre: a.at ? { updateTime: a.at } : undefined }, log(X, uid, 'reopen', { byn: A.name })]);
    return { st: 'review' };
  }
  need(st === 'pending', 409, 'bad_state');
  // la décision porte sur l'envoi que l'équipe a réellement regardé (sinon : recharger)
  if (b.act === 'reject') {
    need(['review', 'more', 'docsok'].includes(O.st), 409, 'bad_state'); need(note.length >= 3, 422, 'note_required');
    await db.commit([{ path: 'onb/' + uid, data: { st: 'rejected', note, revAt: X.now, upd: X.now }, mask: 1, pre: pre(O) }, { path: `${COL[a.kind]}/${uid}`, data: { status: 'rejected' }, mask: 1, pre: a.at ? { updateTime: a.at } : undefined }, log(X, uid, 'reject', { note, byn: A.name })]);
    X.out.push(['push', uid, 'ctr_rej', '']); return { st: 'rejected' };
  }
  need(b.sub === O.sub, 409, 'changed');
  const C = await conf(db), L = [...new Set([...needDocs(a.kind, a.D, C.need, X.photos), ...Object.keys(O.docs || {})])], docs = {};
  const inD = b.docs && typeof b.docs === 'object' ? b.docs : {};
  for (const k of L) { const d = inD[k] || {}; docs[k] = { s: d.s === 'ok' ? 'ok' : d.s === 'no' ? 'no' : 'new', n: str(d.n, 200) }; }
  const dx = {}; for (const k of L) { const x = inD[k] && inD[k].x; if (Number.isInteger(x) && x > 0 && x < X.now + 40 * 366 * DAY) dx[k] = x; }
  if (b.act === 'ok') {
    need(O.st === 'review', 409, 'bad_state');
    // activités / véhicule modifiés pendant l'examen : l'équipe doit revoir le dossier
    if (a.kind === 'pro') need(b.seen === seenPro(a.D), 409, 'changed');
    const nok = L.filter(k => docs[k].s !== 'ok'); if (nok.length) throw E(422, 'docs_not_all_ok', { miss: nok });
    const old = L.filter(k => dx[k] && dx[k] <= X.now); if (old.length) throw E(422, 'doc_expired', { miss: old });
    const got = await Promise.all(L.map(k => db.has(docPath(a.kind, uid, k)))), miss = L.filter((k, i) => !got[i]); if (miss.length) throw E(422, 'docs_missing', { miss });
    // activités et véhicule tels que vérifiés : ce sont eux, et seulement eux, qui seront activés
    const snap = a.kind === 'pro' ? { skills: [...(a.D.skills || [])], veh: +a.D.veh || 0 } : {};
    await db.commit([{ path: 'onb/' + uid, data: { st: 'docsok', docs, dx, nx: nextOf({ dx }), note: '', snap, revAt: X.now, upd: X.now }, mask: 1, pre: pre(O) }, log(X, uid, 'docs_ok', { docs: L.join(','), byn: A.name })]);
    X.out.push(['push', uid, 'ctr_docs', '']); return { st: 'docsok' };
  }
  if (b.act === 'more') {
    need(['review', 'docsok'].includes(O.st), 409, 'bad_state');
    for (const k of Array.isArray(b.extra) ? b.extra : []) if (DOCS[a.kind].includes(k) && !docs[k]) docs[k] = { s: 'no', n: '' };
    need(Object.values(docs).some(d => d.s === 'no') || note.length >= 3, 422, 'note_required');
    // une remarque sans document précis : tout le dossier est à renvoyer
    if (!Object.values(docs).some(d => d.s === 'no')) for (const k of L) docs[k] = { s: 'new', n: '' };
    await db.commit([{ path: 'onb/' + uid, data: { st: 'more', docs, note, revAt: X.now, upd: X.now }, mask: 1, pre: pre(O) }, log(X, uid, 'docs_more', { docs: Object.keys(docs).filter(k => docs[k].s === 'no').join(','), note, byn: A.name })]);
    X.out.push(['push', uid, 'ctr_more', '']); return { st: 'more' };
  }
  throw E(400, 'bad_act');
}

// --- équipe : modèles (une modification = une nouvelle version ; les anciennes restent) ---
async function saveTpl(db, X, b) {
  const A = await admin(db, X, 'contracts'); need(ALLTYPES.includes(b.type), 400, 'bad_type');
  const title = str(b.title, 160), body = str(b.body, 40000); need(title.length >= 3 && body.length >= 200, 422, 'tpl_short');
  const bad = unknownVars(body); if (bad.length) throw E(422, 'tpl_vars', { miss: bad });
  const must = ['company', 'partner', 'commission', 'terms', 'duration'].filter(k => !new RegExp('\\{\\{\\s*' + k + '\\s*\\}\\}').test(body)); if (must.length) throw E(422, 'tpl_must', { miss: must });
  const h = await db.get('ctpl/' + b.type), v = ((h && +h.data.v) || 0) + 1, id = b.type + '_v' + v, d = { type: b.type, v, title, body, at: X.now, by: X.uid, byn: A.name };
  // ctpl/{type} = version en cours ; ctpl/{type}_v{n} = copie définitive de chaque version
  await db.commit([{ path: 'ctpl/' + id, data: { ...d, hist: true }, pre: { exists: false } }, { path: 'ctpl/' + b.type, data: { ...d, hist: false }, pre: h ? (h.updateTime ? { updateTime: h.updateTime } : undefined) : { exists: false } }, log(X, '', 'tpl', { tpl: id, byn: A.name })]);
  return { id, v };
}

const addr = (kind, me, D) => str(me.ra || me.vil || D.at || '', 120);
/** Contenu du contrat (aussi utilisé pour l'aperçu dans Speed Admin) */
export function buildContract({ uid, kind, D, me, email, T, co, comm, terms, dur = 0, days, now, no, rev, activate, prev, place }) {
  const rep = `${me.fn || ''} ${me.ln || ''}`.trim() || D.owner || D.name || '', a = addr(kind, me, D);
  const party = { name: kind === 'pro' ? rep : (D.name || me.rn || me.co || rep), rep, ph: String(me.ph || D.phone || '').replace(/(\d)\s+(?=\d)/g, '$1'), em: email || '', addr: (place && place(a)) || a, plate: kind === 'pro' ? (me.plate || '') : '' };
  const CO = { name: co.name || '', rep: co.rep || '', addr: co.addr || '', reg: co.reg || '' };
  const V = { company: CO.name, company_rep: CO.rep, company_addr: CO.addr, company_reg: CO.reg, partner: party.name, partner_rep: party.rep, partner_phone: party.ph, partner_email: party.em, partner_addr: party.addr, partner_plate: party.plate,
    commission: comm + ' %', terms: terms || 'لا توجد شروط خاصة إضافية.', duration: durText(dur), number: no, version: String(rev), date: dateAr(now) };
  return { uid, kind, type: T.type, tpl: T.type + '_v' + T.v, tplv: T.v, no, rev, title: T.title, body: fill(T.body, V).out, comm, terms, dur, party, co: CO, sentAt: now, exp: now + days * DAY, activate, prev: prev || '' };
}

// --- équipe : envoyer le contrat ---
async function send(db, X, b) {
  const A = await admin(db, X, 'contracts'), C = await conf(db); need(C.on === true, 409, 'off');
  const co = C.co || {}; need(co.name && co.rep && co.addr, 422, 'company_missing');
  const uid = b.uid, a = await account(db, uid), O = await onbOf(db, uid), st = a.D.status || 'pending'; need(TYPES[a.kind].includes(b.type), 400, 'bad_type');
  const again = !!(O && O.re), activate = st === 'pending' || (again && st === 'suspended');
  // nouveau compte : documents acceptés obligatoires ; compte déjà actif : contrat facultatif, qui ne touche jamais à son activation
  if (activate) need(O && ['docsok', 'sent', 'ended'].includes(O.st), 409, 'docs_first'); else need(st === 'approved', 409, 'bad_state');
  need(typeof b.comm === 'number' && b.comm >= 0 && b.comm <= 50, 422, 'bad_comm');
  const dur = b.dur === undefined ? 0 : b.dur; need(Number.isInteger(dur) && dur >= 0 && dur <= 60, 422, 'bad_dur');
  const days = Number.isInteger(b.days) && b.days >= 1 && b.days <= 90 ? b.days : 14, terms = str(b.terms, 4000), T = await db.get('ctpl/' + b.type); need(T, 422, 'tpl_missing');
  // l'équipe envoie la version du modèle qu'elle a relue
  need(b.tplv === T.data.v, 409, 'changed');
  const old = O && O.cid ? await db.get('contracts/' + O.cid) : null, cnt = await db.get('ctrcnt/n'), y = new Date(X.now + 3 * 3600000).getUTCFullYear(), n = ((cnt && cnt.data.y === y && +cnt.data.n) || 0) + 1;
  const no = `SPD-${y}-${String(n).padStart(5, '0')}`, rev = ((O && +O.rev) || 0) + 1, id = newId('c');
  const c = buildContract({ uid, kind: a.kind, D: a.D, me: a.me, email: X.mailOf ? await X.mailOf(uid) : '', T: T.data, co, comm: b.comm, terms, dur, days, now: X.now, no, rev, activate, prev: (O && O.cur) || '', place: X.place });
  need(c.party.rep.length >= 2, 422, 'name_missing'); need(b.seen === seenParty(c.party), 409, 'changed');
  c.hash = await hashContract(c);
  const W = [{ path: 'contracts/' + id, data: { ...c, st: 'sent', by: X.uid, byn: A.name }, pre: { exists: false } }, { path: 'ctrcnt/n', data: { y, n }, pre: cnt ? (cnt.updateTime ? { updateTime: cnt.updateTime } : undefined) : { exists: false } },
    { path: 'onb/' + uid, data: O ? { ...(activate ? { st: 'sent' } : {}), cid: id, rev, upd: X.now, dec: '' } : { uid, kind: a.kind, name: a.D.name || '', st: 'active', legacy: true, docs: {}, note: '', cid: id, rev, upd: X.now, dec: '' }, mask: O ? 1 : 0, pre: pre(O) },
    log(X, uid, 'send', { cid: id, no, rev, tpl: c.tpl, comm: b.comm, hash: c.hash, byn: A.name })];
  if (old && PEND.includes(old.data.st)) W.push({ path: 'contracts/' + O.cid, data: { st: 'cancelled', endAt: X.now }, mask: 1, pre: old.updateTime ? { updateTime: old.updateTime } : undefined });
  await db.commit(W); X.out.push(['push', uid, 'ctr_sign', no, id]);
  return { id, no, rev };
}
async function mine(db, X, b) {
  need(typeof b.cid === 'string' && /^\w{6,60}$/.test(b.cid), 400, 'bad_id'); const c = await db.get('contracts/' + b.cid);
  need(c && c.data.uid === X.uid, 404, 'not_found'); return { id: b.cid, ...c.data, _at: c.updateTime };
}
async function cancel(db, X, b) {
  const A = await admin(db, X, 'contracts'); need(typeof b.cid === 'string' && /^\w{6,60}$/.test(b.cid), 400, 'bad_id');
  const c0 = await db.get('contracts/' + b.cid); need(c0, 404, 'not_found'); const c = { ...c0.data, _at: c0.updateTime }; need(PEND.includes(c.st), 409, c.st === 'signed' ? 'locked' : 'bad_state');
  const O = await onbOf(db, c.uid), W = [{ path: 'contracts/' + b.cid, data: { st: 'cancelled', endAt: X.now }, mask: 1, pre: pre(c) }, log(X, c.uid, 'cancel', { cid: b.cid, no: c.no, byn: A.name })];
  if (O && O.cid === b.cid) W.push({ path: 'onb/' + c.uid, data: { ...(O.st === 'sent' ? { st: O.re ? 'ended' : 'docsok' } : {}), cid: '', upd: X.now }, mask: 1, pre: pre(O) });
  await db.commit(W); return { st: 'cancelled' };
}

// --- partenaire : ouvrir, refuser, signer ---
async function view(db, X, b) {
  const c = await mine(db, X, b); if (c.st !== 'sent') return { st: c.st };
  await db.commit([{ path: 'contracts/' + c.id, data: { st: 'viewed', viewedAt: X.now }, mask: 1, pre: pre(c) }, log(X, X.uid, 'view', { cid: c.id, no: c.no })]); return { st: 'viewed' };
}
async function decline(db, X, b) {
  const c = await mine(db, X, b), why = str(b.why, 400); need(PEND.includes(c.st), 409, c.st === 'signed' ? 'locked' : 'bad_state'); need(why.length >= 3, 422, 'note_required');
  const O = await onbOf(db, X.uid), W = [{ path: 'contracts/' + c.id, data: { st: 'declined', endAt: X.now, why }, mask: 1, pre: pre(c) }, log(X, X.uid, 'decline', { cid: c.id, no: c.no, note: why })];
  if (O && O.cid === c.id) W.push({ path: 'onb/' + X.uid, data: { ...(O.st === 'sent' ? { st: O.re ? 'ended' : 'docsok' } : {}), cid: '', dec: why, upd: X.now }, mask: 1, pre: pre(O) });
  await db.commit(W); return { st: 'declined' };
}
async function sign(db, X, b) {
  const c = await mine(db, X, b);
  if (c.st === 'signed') return { st: 'signed', already: true };
  need(PEND.includes(c.st), 409, 'bad_state'); need(X.now <= c.exp, 409, 'expired');
  // 1) le texte signé est exactement celui envoyé (et celui affiché au partenaire)
  const h = await hashContract(c); need(h === c.hash && b.hash === h, 409, 'changed');
  // 2) toutes les cases, le nom du titulaire, une vraie signature
  need(b.acks && ACKS.every(k => b.acks[k] === true), 422, 'acks_missing');
  const name = str(b.name, 120); need(name && normName(name) === normName(c.party.rep), 422, 'name_mismatch');
  const path = strokesPath(b.strokes); need(path, 422, 'sig_empty');
  // 3) l'état du dossier côté serveur (jamais celui envoyé par l'appli)
  const [a, O] = [await account(db, X.uid), await onbOf(db, X.uid)], st = a.D.status || 'pending'; need(O && O.cid === c.id, 409, 'bad_state');
  if (c.activate) {
    need(O.st === 'sent' && st === (O.re ? 'suspended' : 'pending'), 409, 'bad_state');
    const D = a.kind === 'pro' ? { ...a.D, ...O.snap } : a.D, L = needDocs(a.kind, D, a.kind === 'pro' ? null : { [a.kind]: Object.keys(O.docs || {}) }, X.photos);
    if (!O.legacy) need(L.every(k => O.docs && O.docs[k] && O.docs[k].s === 'ok'), 409, 'docs_first');
  } else need(st === 'approved', 409, 'bad_state');
  const sig = { cid: c.id, uid: X.uid, no: c.no, rev: c.rev, hash: h, name, email: X.email || '', path, acks: ACKS.slice(), at: X.now, ipH: X.ipH || '', ua: str(X.ua, 250) };
  sig.seal = await X.seal(sealText(c, sig));
  const endsAt = c.dur ? addMonths(X.now, c.dur) : 0;
  // 4) tout ou rien : signature, contrat verrouillé, dossier, compte activé, journal
  const W = [{ path: 'ctrsig/' + c.id, data: sig, pre: { exists: false } },
    { path: 'contracts/' + c.id, data: { st: 'signed', signedAt: X.now, signer: name, seal: sig.seal, endsAt }, mask: 1, pre: pre(c) },
    { path: 'onb/' + X.uid, data: { cid: '', cur: c.id, curNo: c.no, comm: c.comm, cEnd: endsAt, tEnd: 0, tWhy: '', re: false, endReq: '', nx: nextOf({ dx: O.dx, cEnd: endsAt }), mailq: c.id, mqn: 0, upd: X.now, ...(c.activate ? { st: 'active', okAt: X.now } : {}) }, mask: 1, pre: pre(O) },
    log(X, X.uid, 'sign', { cid: c.id, no: c.no, rev: c.rev, hash: h })];
  if (c.activate) { W.push({ path: `${COL[a.kind]}/${X.uid}`, data: { status: 'approved', okAt: X.now, ...(a.kind === 'pro' && O.snap && O.snap.skills ? { skills: O.snap.skills, veh: O.snap.veh } : {}) }, mask: 1, pre: a.at ? { updateTime: a.at } : undefined }, log(X, X.uid, 'activate', { cid: c.id, no: c.no })); }
  await db.commit(W);
  if (c.activate) X.out.push(['push', X.uid, 'ctr_on', c.no]);
  return { st: 'signed', activated: !!c.activate };
}
/** Copie signée : demandée par l'appli juste après la signature (une seule fois) ; sinon la tâche planifiée s'en charge */
async function copy(db, X, b) { const c = await mine(db, X, b), O = await onbOf(db, X.uid); need(c.st === 'signed' && O, 409, 'bad_state'); if (O.mailq !== c.id) return { queued: false }; X.out.push(['mail', c.id, X.uid]); return { queued: true }; }

// --- fin d'un contrat : décision motivée de l'équipe « contrats », à effet immédiat ou à une date ; le contrat signé n'est pas touché (ctrend + journal) ---
const stopData = k => ({ status: 'suspended', ...(k === 'resto' ? { open: false } : k === 'pro' ? { online: false } : {}) });
async function applyEnd(db, X, uid, O, a, extra = []) {
  await db.commit([...extra, { path: 'onb/' + uid, data: { st: 'ended', re: true, cEnd: 0, tEnd: 0, nx: nextOf({ dx: O.dx }), rv: false, endReq: '', upd: X.now, ...(extra.length ? { tWhy: extra.why } : {}) }, mask: 1, pre: pre(O) },
    ...((a.D.status || '') === 'approved' ? [{ path: `${COL[a.kind]}/${uid}`, data: stopData(a.kind), mask: 1, pre: a.at ? { updateTime: a.at } : undefined }] : []), log(X, uid, 'ended', { cid: O.cur || '', no: O.curNo || '' })]);
  X.out.push(['push', uid, 'ctr_ended', O.curNo || '']);
}
async function end(db, X, b) {
  const A = await admin(db, X, 'contracts'), a = await account(db, b.uid), O = await onbOf(db, b.uid), why = str(b.why, 600), uid = b.uid; need(O && O.cur && O.st === 'active', 409, 'bad_state'); need(why.length >= 3, 422, 'note_required');
  const eff = b.eff ? b.eff : X.now; need(Number.isInteger(eff) && eff <= X.now + 366 * DAY, 422, 'bad_date');
  const rec = { path: 'ctrend/' + newId('e'), data: { uid, cid: O.cur, no: O.curNo || '', eff: Math.max(eff, X.now), why, by: X.uid, byn: A.name, at: X.now, req: O.endReq ? O.endReq : '' }, pre: { exists: false } }, L = log(X, uid, 'end', { cid: O.cur, no: O.curNo || '', note: why, eff: Math.max(eff, X.now), byn: A.name });
  if (eff <= X.now) { await applyEnd(db, X, uid, O, a, Object.assign([rec, L], { why })); return { st: 'ended' }; }
  await db.commit([rec, L, { path: 'onb/' + uid, data: { tEnd: eff, tWhy: why, rv: false, endReq: '', nx: nextOf({ dx: O.dx, tEnd: eff }), upd: X.now }, mask: 1, pre: pre(O) }]); X.out.push(['push', uid, 'ctr_end', dateAr(eff)]); return { st: 'active', tEnd: eff };
}
async function endCancel(db, X, b) {
  const A = await admin(db, X, 'contracts'), O = await onbOf(db, b.uid); need(O && O.st === 'active' && (O.tEnd || O.endReq), 409, 'bad_state');
  await db.commit([{ path: 'onb/' + b.uid, data: { tEnd: 0, tWhy: '', endReq: '', rv: O.rst === 'review', nx: nextOf({ dx: O.dx, cEnd: O.cEnd }), upd: X.now }, mask: 1, pre: pre(O) }, log(X, b.uid, 'end_cancel', { no: O.curNo || '', byn: A.name })]); return { st: 'active' };
}
async function endReq(db, X, b) {
  const O = await onbOf(db, X.uid), why = str(b.why, 400); need(O && O.st === 'active' && O.cur && !O.tEnd && !O.endReq, 409, 'bad_state'); need(why.length >= 3, 422, 'note_required');
  await db.commit([{ path: 'onb/' + X.uid, data: { endReq: why, endReqAt: X.now, rv: true, upd: X.now }, mask: 1, pre: pre(O) }, log(X, X.uid, 'end_req', { no: O.curNo || '', note: why })]); return { st: 'active' };
}
// --- compte actif : document à renouveler. Le compte reste actif ; seuls les documents demandés se rouvrent. ---
async function redo(db, X, b) {
  const a = await account(db, b.uid), A = await admin(db, X, PERM[a.kind]), O = await onbOf(db, b.uid), K = [...new Set(Array.isArray(b.kinds) ? b.kinds : [])].filter(k => DOCS[a.kind].includes(k)), note = str(b.note, 400);
  need(O && O.st === 'active', 409, 'bad_state'); need(K.length, 422, 'note_required');
  await db.commit([{ path: 'onb/' + b.uid, data: { redo: K, rst: 'open', rnote: note, rrev: X.now, rv: !!O.endReq, upd: X.now }, mask: 1, pre: pre(O) }, log(X, b.uid, 'redo', { docs: K.join(','), note, byn: A.name })]); X.out.push(['push', b.uid, 'ctr_more', '']); return { rst: 'open' };
}
async function redoSend(db, X) {
  const a = await account(db, X.uid), O = await onbOf(db, X.uid); need(O && O.st === 'active' && O.rst === 'open', 409, 'bad_state');
  const got = await Promise.all(O.redo.map(k => db.has(docPath(a.kind, X.uid, k)))), miss = O.redo.filter((k, i) => !got[i] || !(got[i].t > O.rrev)); if (miss.length) throw E(422, 'docs_same', { miss });
  await db.commit([{ path: 'onb/' + X.uid, data: { rst: 'review', rsub: X.now, rv: true, upd: X.now }, mask: 1, pre: pre(O) }, log(X, X.uid, 'submit', { docs: O.redo.join(',') })]); return { rst: 'review' };
}
async function redoOk(db, X, b) {
  const a = await account(db, b.uid), A = await admin(db, X, PERM[a.kind]), O = await onbOf(db, b.uid); need(O && O.st === 'active' && O.rst === 'review', 409, 'bad_state'); need(b.sub === O.rsub, 409, 'changed');
  const d = b.docs && typeof b.docs === 'object' ? b.docs : {}, nok = O.redo.filter(k => !d[k] || d[k].s !== 'ok'); if (nok.length) throw E(422, 'docs_not_all_ok', { miss: nok });
  const docs = { ...O.docs }, dx = { ...(O.dx || {}) }; for (const k of O.redo) { docs[k] = { s: 'ok', n: '' }; const x = d[k].x; if (Number.isInteger(x) && x > 0) { if (x <= X.now) throw E(422, 'doc_expired', { miss: [k] }); dx[k] = x; } else delete dx[k]; }
  await db.commit([{ path: 'onb/' + b.uid, data: { docs, dx, redo: [], rst: '', rnote: '', rv: !!O.endReq, nx: nextOf({ dx, cEnd: O.cEnd, tEnd: O.tEnd }), upd: X.now }, mask: 1, pre: pre(O) }, log(X, b.uid, 'docs_ok', { docs: O.redo.join(','), byn: A.name })]); X.out.push(['push', b.uid, 'ctr_redo', '']); return { rst: '' };
}
/** Tâche planifiée (serveur) : fins de contrat arrivées à terme, alertes 30 / 7 / 0 jours avant, copies e-mail en attente.
 *  io : { due(max), mailq(), alert(liste) → vrai si l'e-mail à l'équipe est parti } */
export async function ctrCron(db, X, io) {
  X.out = X.out || []; const C = await conf(db); if (C.on !== true) return { off: true }; const R = { ended: 0, alerts: 0, mails: 0 }, A = [];
  for (const o of await io.due(X.now + WARN[0] * DAY)) {
    const uid = o.uid;
    if (o.tEnd && o.tEnd <= X.now) { if (R.ended >= 10) continue; try { const O = await onbOf(db, uid); if (O && O.st === 'active' && O.tEnd && O.tEnd <= X.now) { await applyEnd(db, X, uid, O, await account(db, uid)); R.ended++; } } catch (e) { if (!e.status) throw e; } continue; }
    if (o.st !== 'active') continue; const al = { ...(o.al || {}) }; let n = 0;
    for (const x of dues(o)) { const left = Math.ceil((x.at - X.now) / DAY), lv = [...WARN].reverse().find(w => left <= w); if (lv === undefined) continue; const key = x.k + (x.d || ''), v = x.at + ':' + lv; if (al[key] === v) continue; al[key] = v; n++; A.push({ uid, name: o.name || '', kind: o.kind, no: o.curNo || '', ...x, left }); }
    if (n) (A.up = A.up || []).push({ uid, al });
  }
  if (A.length && await io.alert(A)) { for (const u of A.up.slice(0, 100)) await db.commit([{ path: 'onb/' + u.uid, data: { al: u.al }, mask: 1, pre: { exists: true } }]); for (const x of A) if (x.k !== 'end') X.out.push(['push', x.uid, x.k === 'doc' ? 'ctr_docexp' : 'ctr_exp', dateAr(x.at)]); R.alerts = A.length; }
  for (const o of await io.mailq()) if (X.now - (o.upd || 0) > 300000) { X.out.push(['mail', o.mailq, o.uid]); R.mails++; }
  return R;
}

// --- vérification d'un contrat archivé : texte, signature et sceau du serveur ---
async function verify(db, X, b) {
  need(typeof b.cid === 'string' && /^\w{6,60}$/.test(b.cid), 400, 'bad_id'); const c0 = await db.get('contracts/' + b.cid); need(c0, 404, 'not_found'); const c = { id: b.cid, ...c0.data };
  if (c.uid !== X.uid) await admin(db, X, 'contracts');
  need(c.st === 'signed', 409, 'bad_state'); const s = await db.get('ctrsig/' + b.cid);
  const text = await hashContract(c) === c.hash, ends = (c.endsAt || 0) === (c.dur && s ? addMonths(s.data.at, c.dur) : 0), seal = !!s && ends && s.data.hash === c.hash && s.data.seal === c.seal && await X.seal(sealText(c, s.data)) === c.seal;
  return { valid: text && seal, text, seal };
}
async function mailAgain(db, X, b) { await admin(db, X, 'contracts'); const c = typeof b.cid === 'string' && /^\w{6,60}$/.test(b.cid) ? await db.get('contracts/' + b.cid) : null; need(c && c.data.st === 'signed', 409, 'bad_state'); X.out.push(['mail', b.cid, c.data.uid]); return { queued: true }; }

/** Point d'entrée unique. db : { get, has, commit } ; X : appelant et horloge du serveur. → [statut HTTP, réponse] */
export async function ctrApi(db, X, p, b) {
  X.out = X.out || []; b = b && typeof b === 'object' ? b : {};
  const R = { submit: () => submit(db, X, X.uid), view: () => view(db, X, b), sign: () => sign(db, X, b), decline: () => decline(db, X, b), copy: () => copy(db, X, b), endreq: () => endReq(db, X, b), redosend: () => redoSend(db, X), verify: () => verify(db, X, b),
    'a/review': () => review(db, X, b), 'a/tpl': () => saveTpl(db, X, b), 'a/send': () => send(db, X, b), 'a/cancel': () => cancel(db, X, b), 'a/mail': () => mailAgain(db, X, b), 'a/end': () => end(db, X, b), 'a/endcancel': () => endCancel(db, X, b), 'a/redo': () => redo(db, X, b), 'a/redook': () => redoOk(db, X, b) };
  if (!Object.prototype.hasOwnProperty.call(R, p)) return [404, { err: 'unknown' }];
  // un document modifié entre la lecture et l'écriture (ex. position d'un chauffeur) : tout est relu et revérifié, 3 essais
  for (let i = 0; ; i++) try { X.out.length = 0; return [200, await R[p]()]; }
  catch (e) { if (!e.status) throw e; if (e.status === 409 && !e.code && i < 2) continue; return [e.status, { err: e.code || (e.status === 409 ? 'conflict' : 'error'), ...(e.x || {}) }]; }
}
