// Envoi automatique côté serveur (secours du système actuel) : fausse base en mémoire, aucun réseau.
import { autoDispatch, autoCron, waiting, rankDrivers } from '../workers/dispatch/auto.js';
import { pushEvent } from '../workers/push/push.js';
import { offsetOf } from '../js/clock.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)?.slice(0, 500)); };
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: F(v) } } : { stringValue: v }, F = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
function fake(seed) { const M = new Map(); let ver = 1; const c = { r: 0, w: 0, coll: new Set() }, B = 'http://fake/v1/projects/p/databases/(default)/documents', set = (p, d) => M.set(p, { d, v: 'v' + ver++ }); Object.entries(seed).forEach(([p, d]) => set(p, d)); let hook = null;
  const J = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) });
  const f = async (u, o = {}) => { u = String(u); if (u.includes('accounts:lookup')) return J({ users: [{ localId: JSON.parse(o.body).idToken }] }); if (!u.startsWith(B)) throw new Error('réseau interdit ' + u); const q0 = u.slice(B.length);
    if (q0 === ':runQuery') { const q = JSON.parse(o.body).structuredQuery, w = q.where.fieldFilter, x = dec(w.value), L = [...M].filter(([p, e]) => p.startsWith(q.from[0].collectionId + '/') && e.d[w.field.fieldPath] === x).slice(0, q.limit); c.r += Math.max(1, L.length); return J(L.map(([p, e]) => ({ document: { name: 'x/documents/' + p, updateTime: e.v, fields: F(e.d) } }))); }
    if (q0 === ':commit') { const W = JSON.parse(o.body).writes, nm = w => w.update.name.split('/documents/')[1]; if (hook && W.some(w => nm(w).startsWith('orders/'))) { const h = hook; hook = null; h(); }
      for (const w of W) { const k = w.currentDocument, e = M.get(nm(w)); if (k && ((k.updateTime && (!e || e.v !== k.updateTime)) || (k.exists === false && e))) return J({}, 409); }
      W.forEach(w => { const e = M.get(nm(w)), d = { ...(e ? e.d : {}) }; Object.entries(w.update.fields).forEach(([a, b]) => { d[a] = dec(b); }); set(nm(w), d); c.w++; c.coll.add(nm(w).split('/')[0]); if (nm(w).startsWith('orders/')) c.fields = [...new Set([...(c.fields || []), ...w.updateMask.fieldPaths])]; }); return J({}); }
    c.r++; const e = M.get(q0.slice(1)); return e ? J({ fields: F(e.d), updateTime: e.v }) : J({}, 404); };
  return { f, c, B, set, get: p => (M.get(p) || {}).d, race: h => { hook = h; } }; }
const now = Date.now(), C = { lat: 32.7089, lon: 36.5694 }, at = k => ({ lat: C.lat + k / 111, lon: C.lon });
const taxi = x => ({ service: 'taxi', cid: 'cli', status: 0, from: 'soueida-centre', to: 'shahba', fromPos: C, toPos: at(10), total: 3, createdAt: now - 60e3, no: '0001', ...x });
const drv = (k, x) => ({ name: 'D', status: 'approved', online: true, skills: ['taxi', 'food'], at: 'soueida-centre', rad: 10, cl: at(k), seen: now, ...x });
const go = (db, x = {}, tm = now, env = {}) => autoDispatch({ EMU: '1', FS_BASE: db.B, PROJECT: 'p', FAKE_PUSH: '1', ...env }, { fetch: db.f, now: tm, sent: db.sent = db.sent || [] }, x);
// 1) LE test demandé : UN taxi, aucune commande repas, téléphone du client fermé
let db = fake({ 'orders/t1': taxi(), 'pros/d1': drv(3), 'pros/d2': drv(1), 'push/d2': { t: { a: { tok: 'tk', k: 'and', app: 'driver', lang: 'ar', at: 1 } } } }), r = await go(db);
t('UN taxi seul, sans aucune commande repas : proposé tout seul au chauffeur le plus proche', r.offers === 1 && db.get('orders/t1').disp.pid === 'd2', [r, db.get('orders/t1')]);
t('le chauffeur est prévenu par notification (appli en arrière-plan)', db.sent.length === 1 && db.sent[0].uid === 'd2', db.sent);
t('seuls « disp » et « tried » changent : ni prix, ni statut, ni solde', db.c.fields.sort().join() === 'disp,tried' && [...db.c.coll].sort().join() === 'orders,pushlog' && db.get('orders/t1').total === 3 && db.get('orders/t1').status === 0, [db.c.fields, [...db.c.coll]]);
r = await go(db, {}, now + 10e3); t('offre en cours : aucune 2e offre', !r.offers && db.get('orders/t1').disp.pid === 'd2', r);
r = await go(db, {}, now + 75e3); t('sans réponse : proposé au chauffeur suivant', db.get('orders/t1').disp.pid === 'd1' && db.get('orders/t1').tried.includes('d2'), db.get('orders/t1'));
r = await go(db, {}, now + 150e3); t('tous ont laissé passer : le tour recommence, la commande n’est jamais bloquée', r.offers === 1 && db.get('orders/t1').disp.pid === 'd2', db.get('orders/t1'));
// 2) refus → suivant tout de suite (événement envoyé par le chauffeur qui refuse)
db = fake({ 'orders/t1': taxi({ disp: null, tried: ['d2'] }), 'pros/d1': drv(3), 'pros/d2': drv(1) }); const E = { EMU: '1', FS_BASE: db.B, PROJECT: 'p', FAKE_PUSH: '1', IDT_BASE: 'http://id' };
let ev = await pushEvent(E, { fetch: db.f, auto: autoDispatch }, 'd2', { type: 'order', id: 't1' }); t('refus : le suivant reçoit la course immédiatement', ev[0] === 200 && db.get('orders/t1').disp?.pid === 'd1', [ev, db.get('orders/t1').disp]);
db = fake({ 'orders/t1': taxi({ tried: ['d2'] }), 'pros/d1': drv(3) }); ev = await pushEvent({ ...E, FS_BASE: db.B }, { fetch: db.f, auto: autoDispatch }, 'intrus', { type: 'order', id: 't1' }); t('une personne étrangère à la commande ne déclenche rien', ev[0] === 403 && !db.get('orders/t1').disp, ev);
// 3) qui peut recevoir
const one = async (p, o) => { const d = fake({ 'orders/t1': taxi(o), 'pros/d1': drv(1, p), ...(p && p.fleet ? { 'fleetperm/f1': { svc: ['food'] } } : {}) }); await go(d); return !!d.get('orders/t1').disp; };
t('hors ligne, occupé, non validé, autre métier, trop loin : pas d’offre', !(await one({ online: false })) && !(await one({ busy: true })) && !(await one({ status: 'pending' })) && !(await one({ skills: ['food'] })) && !(await one({ cl: at(30) })));
t('préférence « repas seulement » : pas de taxi ; flotte autorisée repas seulement : pas de taxi', !(await one({ wsvc: ['food'] })) && !(await one({ fleet: 'f1' })));
t('« seen » ancien mais GPS récent : le chauffeur reste joignable', await one({ seen: now - 3600e3, gpsAt: now - 60e3 })); t('aucun signe de vie depuis 20 min : ignoré', !(await one({ seen: now - 20 * 60e3 })));
t('téléphone hors de la zone Speed : village choisi (comme sur sa carte)', await one({ cl: { lat: 49.6, lon: 6.1 } }));
t('commande de plus de 3 h : oubliée, jamais envoyée', !(await one({}, { createdAt: now - 4 * 3600e3 }))); t('programmée dans 2 h : pas encore', !(await one({}, { sched: now + 2 * 3600e3 })));
t('repas pas encore accepté par le restaurant : pas d’offre ; accepté : offre', !(await one({}, { service: 'food', rid: 'R', rstatus: 'new' })) && await one({}, { service: 'food', rid: 'R', rstatus: 'accepted', prepAt: now - 30e3 }));
// 4) simultanéité
db = fake({ 'orders/t1': taxi(), 'pros/d1': drv(1) }); db.race(() => db.set('orders/t1', { ...db.get('orders/t1'), status: 1, pid: 'x' })); r = await go(db); t('acceptée au même instant : rien n’est écrasé', r.lost === 1 && db.get('orders/t1').pid === 'x' && !db.get('orders/t1').disp, r);
db = fake({ 'orders/t1': taxi(), 'orders/t2': taxi({ createdAt: now - 50e3 }), 'pros/d1': drv(1) }); r = await go(db); t('2 commandes, 1 chauffeur : une seule offre à la fois', r.offers === 1 && r.none === 1 && db.get('orders/t1').disp.pid === 'd1', r);
db = fake({ 'orders/t1': taxi(), 'pros/d1': drv(1), 'config/dispatch': { auto: false } }); r = await go(db); t('interrupteur de Speed Admin : arrêté', r.skipped === 'off' && !db.get('orders/t1').disp);
db = fake({ 'orders/t1': taxi(), 'pros/d1': drv(1), 'config/dispatch': { mode: 'sim', engine: 'v2' } }); r = await go(db); t('simulation V2 en cours : l’envoi actuel continue normalement', r.offers === 1);
// 5) coût au repos et tâche planifiée
db = fake({}); r = await autoCron({ EMU: '1', FS_BASE: db.B, PROJECT: 'p' }, { fetch: db.f, now, sleep: async () => {} }); t('aucune commande : 1 lecture, 0 écriture', db.c.r === 1 && !db.c.w, db.c);
db = fake({ 'orders/t1': taxi() }); let k = 0; await autoCron({ EMU: '1', FS_BASE: db.B, PROJECT: 'p' }, { fetch: db.f, now, sleep: async () => { k++; } }); t('commande en attente : 3 contrôles en 2 minutes', k === 2);
// 6) horloge des téléphones
const d0 = Date.UTC(2027, 0, 1, 12); t('horloge juste : aucune correction', offsetOf(new Date(d0).toUTCString(), d0 + 400, d0 + 600) === 0); t('téléphone en avance de 2 min : corrigé', Math.abs(offsetOf(new Date(d0).toUTCString(), d0 + 120e3, d0 + 120e3 + 200) + 120e3) < 1500); t('réponse trop lente ou sans date : ignorée', offsetOf(new Date(d0).toUTCString(), d0, d0 + 9000) === null && offsetOf('', 1, 2) === null);
{ const O = {}; for (let i = 0; i < 25; i++) { O['orders/b' + i] = taxi({ createdAt: now - 60e3 - i }); O['pros/z' + i] = drv(i % 5); O['push/z' + i] = { t: { a: { tok: 'tk', k: 'and', app: 'driver', lang: 'ar', at: 1 } } }; }
  db = fake(O); let n = 0; const real = db.f, env = { EMU: '1', FS_BASE: db.B, PROJECT: 'p', FAKE_PUSH: '1' }, deps = { fetch: (...a) => { n++; return real(...a); }, sent: [], sleep: async () => {} };
  r = await autoCron(env, deps); t('25 commandes d’un coup : sous la limite gratuite de 50 requêtes par tâche', n < 45 && r.offers >= 5, [n, r]); console.log('  requêtes :', n, '| offres :', r.offers);
  let left = 25, k = 0; while (left && k++ < 10) { await autoCron(env, { ...deps, now: now + 1e3 * k }); left = [...Array(25)].filter((_, i) => !db.get('orders/b' + i).disp).length; } t('les autres partent aux contrôles suivants, aucune oubliée', !left, [left, k]); }
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
