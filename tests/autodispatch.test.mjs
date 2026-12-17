// Attribution automatique côté serveur (workers/dispatch/auto.js) : parcours taxi et repas, refus, expirations, doubles attributions.
// Base Firestore simulée en mémoire, avec les vraies conditions d'écriture (updateTime, exists) et des écritures « tout ou rien ».
import { pushEvent } from '../workers/push/push.js';
import { autoOne, autoTick, dueAt, retryIn, resetCfg, countDemand } from '../workers/dispatch/auto.js';
import { setDispatch } from '../workers/dispatch/guard.js';
import { signed, KEY } from './sim/fakedb.mjs';
const ON = await signed({ auto: true });
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const dec = v => 'nullValue' in v ? null : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
function mk() {
  const D = new Map(); let ver = 0, reads = 0, writes = 0, before = null;
  const doc = (p, d) => ({ name: 'projects/x/databases/(default)/documents/' + p, updateTime: d.v, fields: Object.fromEntries(Object.entries(d.o).map(([k, x]) => [k, enc(x)])) });
  const ok = w => { const p = (w.update ? w.update.name : w.delete).split('/documents/')[1], c = w.currentDocument, d = D.get(p); return !c || ('exists' in c ? !!d === c.exists : !!d && d.v === c.updateTime); };
  const ap = w => { writes++; if (w.delete) { D.delete(w.delete.split('/documents/')[1]); return; } const p = w.update.name.split('/documents/')[1], o = { ...((D.get(p) || {}).o || {}) }; (w.updateMask ? w.updateMask.fieldPaths : Object.keys(w.update.fields)).forEach(k => { if (w.update.fields[k]) o[k] = dec(w.update.fields[k]); else delete o[k]; }); (w.updateTransforms || []).forEach(x => { o[x.fieldPath] = (o[x.fieldPath] || 0) + +x.increment.integerValue; }); D.set(p, { o, v: 'v' + ++ver }); };
  const J = (s, j) => ({ ok: s < 300, status: s, json: async () => j, text: async () => JSON.stringify(j) });
  const fetch = async (u, q = {}) => {
    const path = u.split('/documents')[1] || '', b = q.body ? JSON.parse(q.body) : null;
    if (path === ':runQuery') { const s = b.structuredQuery, F = s.where.compositeFilter ? s.where.compositeFilter.filters : [s.where], OP = { EQUAL: (a, x) => a === x, IN: (a, x) => x.includes(a), GREATER_THAN_OR_EQUAL: (a, x) => a >= x, GREATER_THAN: (a, x) => a > x, LESS_THAN_OR_EQUAL: (a, x) => a <= x };
      const r = [...D].filter(([p, d]) => p.split('/')[0] === s.from[0].collectionId && F.every(({ fieldFilter: g }) => g.field.fieldPath in d.o && OP[g.op](d.o[g.field.fieldPath], dec(g.value)))).slice(0, s.limit); reads += Math.max(1, r.length); return J(200, r.map(([p, d]) => ({ document: doc(p, d) }))); }
    if (path === ':commit') { if (before) { const g = before; before = null; await g(); } if (!b.writes.every(ok)) return J(409, {}); b.writes.forEach(ap); return J(200, {}); }
    if (path === ':batchGet') { reads += b.documents.length; return J(200, b.documents.map(n => { const p = n.split('/documents/')[1], d = D.get(p); return d ? { found: doc(p, d) } : { missing: n }; })); }
    if (path === ':batchWrite') { b.writes.forEach(w => { if (ok(w)) ap(w); }); return J(200, {}); }
    reads++; const d = D.get(path.slice(1)); return d ? J(200, doc(path.slice(1), d)) : J(404, {});
  };
  return { D, fetch, set: (p, o) => D.set(p, { o, v: 'v' + ++ver }), get: p => (D.get(p) || {}).o, stat: () => ({ reads, writes }), zero: () => { reads = writes = 0; }, hook: g => { before = g; } };
}
const T0 = 1766000000000, C = { lat: 32.709, lon: 36.5695 }, ENV = { EMU: '1', CODE_KEY: KEY, FS_BASE: 'http://x/v1/projects/x/databases/(default)/documents' };
const world = (n = 3) => { resetCfg(); const w = mk(); w.sent = []; w.set('config/dispatch', ON); for (let i = 1; i <= n; i++) drv(w, 'd' + i, i * 0.005); return w; };
const drv = (w, id, off, p = {}, pos = {}) => { w.set('pros/' + id, { status: 'approved', online: true, skills: ['taxi', 'food'], rad: 10, seen: T0, at: 'soueida-centre', ...p }); if (pos) w.set('pos/' + id, { lat: C.lat + off, lon: C.lon, on: true, at: T0, vis: [], ...pos }); };
const deps = (w, now) => ({ fetch: w.fetch, now, sleep: async () => {}, notify: async (pid, o) => { w.sent.push(pid + ':' + o.id); } });
const taxi = x => ({ service: 'taxi', status: 0, cid: 'c1', from: 'soueida-centre', to: 'shahba', createdAt: T0, no: '0231', total: 7.4, ...x });
const food = x => ({ service: 'food', status: 0, cid: 'c1', rid: 'r1', rstatus: 'accepted', prep: 25, prepAt: T0, from: 'soueida-centre', to: 'shahba', createdAt: T0 - 60e3, no: '0107', total: 6.4, fee: 1.4, sub: 5, ...x });

// ---------- taxi ----------
let w = world(); w.set('orders/t1', taxi());
let r = await autoOne(ENV, deps(w, T0), 't1'), o = w.get('orders/t1');
t('taxi immédiat : proposé tout de suite au chauffeur le plus proche, sans aucune appli ouverte', r.act === 'offer' && o.disp.pid === 'd1' && o.disp.until === T0 + 45e3 && o.disp.srv === 1, [r, o]);
t('le chauffeur est prévenu par notification (appli fermée)', w.sent.join() === 'd1:t1', w.sent);
t('aucun montant modifié, commande non attribuée tant que le chauffeur n’a pas accepté', o.total === 7.4 && o.status === 0 && !o.pid);
r = await autoOne(ENV, deps(w, T0 + 5e3), 't1'); t('offre en cours : aucune deuxième proposition', r.act === 'running' && w.get('orders/t1').disp.pid === 'd1' && w.sent.length === 1, r);
w.set('orders/t1', { ...w.get('orders/t1'), disp: null, tried: ['d1'] }); r = await autoOne(ENV, deps(w, T0 + 8e3), 't1');
t('refus : le chauffeur suivant est proposé tout de suite', r.act === 'offer' && r.pid === 'd2', r);
r = await autoTick(ENV, { ...deps(w, T0 + 55e3), passes: 1 }); o = w.get('orders/t1');
t('expiration sans réponse : passage automatique au troisième, sans Speed Admin', o.disp.pid === 'd3' && o.tried.includes('d1') && o.tried.includes('d2'), o);
await autoTick(ENV, { ...deps(w, T0 + 102e3), passes: 1 }); o = w.get('orders/t1'); const n1 = o.disp;
for (let k = 1; k < 6; k++) { ['d1', 'd2', 'd3'].forEach(d => { w.get('pos/' + d).at = T0 + 102e3 + k * 30e3; w.get('pros/' + d).seen = T0 + 102e3 + k * 30e3; }); await autoTick(ENV, { ...deps(w, T0 + 102e3 + k * 30e3), passes: 1 }); }
t('tous ont laissé passer : nouveau tour automatique, la commande ne reste jamais bloquée', n1 === null && w.get('orders/t1').disp && ['d1', 'd2', 'd3'].includes(w.get('orders/t1').disp.pid) && w.sent.length >= 4, [n1, w.get('orders/t1')]);
w.set('orders/t1', { ...w.get('orders/t1'), status: 1, pid: 'd1' }); r = await autoOne(ENV, deps(w, T0 + 400e3), 't1'); t('course acceptée : plus aucune proposition', r.act === 'closed', r);

// ---------- doubles attributions ----------
w = world(1); w.set('orders/a', taxi({ cid: 'c1' })); w.set('orders/b', taxi({ cid: 'c2' }));
const [ra, rb] = await Promise.all([autoOne(ENV, deps(w, T0), 'a'), autoOne(ENV, deps(w, T0), 'b')]);
t('deux commandes au même instant, un seul chauffeur : une seule proposition', [ra, rb].filter(x => x.act === 'offer').length === 1 && [w.get('orders/a'), w.get('orders/b')].filter(x => x.disp).length === 1, [ra, rb]);
w = world(3); w.set('orders/a', taxi()); await Promise.all([1, 2, 3, 4, 5].map(() => autoOne(ENV, deps(w, T0), 'a')));
t('même commande signalée 5 fois en même temps : un seul chauffeur, une seule notification', w.sent.length === 1 && w.get('orders/a').disp.pid === 'd1', w.sent);
w = world(2); w.set('orders/a', taxi()); w.hook(() => w.set('orders/a', { ...w.get('orders/a'), status: 1, pid: 'zz' })); r = await autoOne(ENV, deps(w, T0), 'a');
t('commande acceptée pendant le calcul : jamais de proposition par-dessus', r.act === 'closed' && w.get('orders/a').pid === 'zz' && !w.get('orders/a').disp && !w.sent.length, [r, w.get('orders/a')]);
w = world(2); w.set('orders/a', taxi()); w.hook(() => w.set('orders/a', { ...w.get('orders/a'), status: -1 })); r = await autoOne(ENV, deps(w, T0), 'a'); t('client qui annule pendant le calcul : aucune proposition', r.act === 'closed' && !w.sent.length, r);

// ---------- éligibilité ----------
const only = async (p, pos, ord = taxi()) => { const z = world(0); drv(z, 'x', 0.005, p, pos); z.set('orders/a', ord); return (await autoOne(ENV, deps(z, T0), 'a')).act; };
t('chauffeur validé, en ligne, libre : proposé', await only({}, {}) === 'offer');
t('hors ligne / non validé / occupé : jamais proposé', (await Promise.all([only({ online: false }, {}), only({ status: 'pending' }, {}), only({ busy: true }, {}), only({}, { vis: ['autre-client'] })])).every(x => x === 'none'));
t('« Repas uniquement » : ne reçoit pas de taxi ; « Taxi uniquement » : ne reçoit pas de repas', await only({ pref: ['food'] }, {}) === 'none' && await only({ pref: ['taxi'] }, {}, food({ rstatus: 'ready' })) === 'none');
{ const z = world(0); drv(z, 'x', 0.005, { fleet: 'F' }); z.set('fleetperm/F', { svc: ['food'] }); z.set('orders/a', taxi()); t('flotte non autorisée pour le taxi : jamais proposé', (await autoOne(ENV, deps(z, T0), 'a')).act === 'none'); }
t('hors du rayon choisi par le chauffeur : non proposé', await only({ rad: 2 }, { lat: C.lat + 0.1 }) === 'none');
t('position GPS trop ancienne (> 10 min) et aucun signe de vie : non proposé', await only({ seen: T0 - 3600e3 }, { at: T0 - 3600e3 }) === 'none');
t('GPS pas encore reçu mais appli active : position approchée utilisée', await only({}, null) === 'offer');
t('le client n’est jamais son propre chauffeur', await only({}, {}, taxi({ cid: 'x' })) === 'none');
w = world(2); w.get('pros/d1').refAt = T0 - 60e3; w.set('orders/a', taxi()); t('refus récent : servi après les autres', (await autoOne(ENV, deps(w, T0), 'a')).pid === 'd2');

// ---------- repas ----------
w = world(); w.set('orders/f', food({ rstatus: 'new', prep: undefined, prepAt: undefined })); r = await autoOne(ENV, deps(w, T0), 'f'); t('repas pas encore accepté par le restaurant : aucun chauffeur dérangé', r.act === 'resto' && !w.sent.length, r);
w.set('orders/f', food()); r = await autoOne(ENV, deps(w, T0), 'f'); t('prêt dans 25 min : attente, recherche prévue 10 min avant', r.act === 'wait' && r.at === T0 + 15 * 60e3 && !w.sent.length, r);
await autoTick(ENV, { ...deps(w, T0 + 14 * 60e3), passes: 1 }); t('14 min après : toujours rien', !w.sent.length);
['d1', 'd2', 'd3'].forEach(d => { w.get('pos/' + d).at = T0 + 15 * 60e3; }); await autoTick(ENV, { ...deps(w, T0 + 15 * 60e3), passes: 1 }); t('15 min après (10 min avant la fin) : chauffeur proposé automatiquement', w.sent.join() === 'd1:f', w.sent);
w = world(); w.set('orders/f', food({ prep: 8 })); t('préparation courte (8 min) : tout de suite', (await autoOne(ENV, deps(w, T0), 'f')).act === 'offer');
w = world(); w.set('orders/f', food({ rstatus: 'ready' })); t('plat prêt plus tôt que prévu : tout de suite', (await autoOne(ENV, deps(w, T0), 'f')).act === 'offer');
t('course programmée : recherche 15 min avant l’heure', dueAt(taxi({ sched: T0 + 3600e3 }), T0) === T0 + 45 * 60e3);

{ const z = world(); for (let i = 0; i < 4; i++) z.set('orders/q' + i, i < 3 ? taxi({ cid: 'c' + i }) : food({ rstatus: 'ready' })); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) await autoOne(ENV, deps(z, T0 + k), 'q' + i);
  const D = [...z.D].filter(([k]) => k.startsWith('demand/')).map(([k, d]) => k + '=' + d.o.n).sort(); t('demande réelle : chaque commande comptée une seule fois, taxi et repas séparés', D.length === 2 && D[0].startsWith('demand/f') && D[0].endsWith('=1') && D[1].startsWith('demand/t') && D[1].endsWith('=3'), D); }

// ---------- événements envoyés par les applis (service de notifications) ----------
{ const z = world(2); z.set('orders/t', taxi({ createdAt: Date.now() })); ['d1', 'd2'].forEach(d => { z.get('pos/' + d).at = Date.now(); z.get('pros/' + d).seen = Date.now(); }); ['c1', 'd1', 'd2'].forEach(u => z.set('push/' + u, { t: { a: { tok: 'tok-' + u, k: 'web', lang: 'ar' } } }));
  const sent = [], f = async (u, q) => /accounts:lookup/.test(u) ? { ok: true, status: 200, json: async () => ({ users: [{ localId: JSON.parse(q.body).idToken }] }) } : z.fetch(u, q), ev = who => pushEvent({ ...ENV, FAKE_PUSH: '1', API_KEY: 'x' }, { fetch: f, sent }, who, { type: 'order', id: 't' });
  let [s, j] = await ev('c1'); t('client qui commande : chauffeur proposé et prévenu dans la seconde', s === 200 && j.auto === 'offer' && sent.some(x => x.uid === 'd1'), [s, j, sent]);
  t('notification taxi : mots d’une course', sent[0].title.includes('رحلة'), sent);
  z.set('orders/t', { ...z.get('orders/t'), disp: null, tried: ['d1'] }); [s, j] = await ev('d1'); t('chauffeur qui refuse : accepté par le service (avant : 403), suivant prévenu', s === 200 && j.auto === 'offer' && sent.some(x => x.uid === 'd2'), [s, j, sent]);
  [s] = await ev('intrus'); t('personne étrangère à la commande : refusée', s === 403); const n = sent.length; z.set('orders/t', { ...z.get('orders/t'), status: 3, pid: 'd2', disp: null }); await ev('d2'); t('fin de course : « وصلت بالسلامة », jamais « صحتين »', sent.length === n + 1 && sent[n].title.includes('وصلت') && !sent[n].text.includes('صحتين'), sent.slice(n)); }

{ const z = world(0); for (let i = 0; i < 40; i++) drv(z, 'k' + i, i * 0.001 + 0.001); for (let i = 0; i < 40; i++) z.set('orders/b' + i, taxi({ cid: 'c' + i, createdAt: T0 - i })); const r2 = await autoTick(ENV, deps(z, T0)); t('longue file : une exécution reste bornée (16 offres au plus), les plus anciennes d’abord', r2.done === 16 && z.get('orders/b39').disp && !z.get('orders/b0').disp, r2); }
{ const z = world(1); z.set('orders/r', taxi({ disp: null, tried: ['d1'] })); z.set('dlock/d1', { oid: 'r', until: T0 + 40e3 }); z.set('orders/s', taxi({ cid: 'c2' })); await autoTick(ENV, { ...deps(z, T0), passes: 1 }); t('chauffeur qui vient de refuser : libre tout de suite pour une autre commande', z.get('orders/s').disp && z.get('orders/s').disp.pid === 'd1' && !z.get('orders/r').disp, z.get('orders/s')); }
{ const z = world(1); z.set('orders/r', taxi({ disp: { pid: 'd1', until: T0 + 40e3 } })); z.set('dlock/d1', { oid: 'r', until: T0 + 40e3 }); z.set('orders/s', taxi({ cid: 'c2' })); await autoTick(ENV, { ...deps(z, T0), passes: 1 }); t('offre encore en cours : aucune deuxième commande', !z.get('orders/s').disp); }
// ---------- coûts, arrêt, file ----------
w = world(20); w.zero(); for (let i = 0; i < 720; i++) await autoTick(ENV, deps(w, T0 + i * 120e3)); t('journée sans commande : 720 lectures, 0 écriture (une toutes les 2 minutes)', w.stat().reads === 720 && w.stat().writes === 0, w.stat());
w = world(0); w.set('orders/a', taxi()); await autoOne(ENV, deps(w, T0), 'a'); w.zero(); for (let i = 1; i < 40; i++) await autoOne(ENV, deps(w, T0 + i * 5e3), 'a'); t('commande qui attend un chauffeur : aucune écriture, quel que soit le nombre d’essais', w.stat().writes === 0, w.stat());
{ const z = world(3), log = []; z.set('orders/t', taxi()); let sl = 0; await autoOne(ENV, deps(z, T0 - 10e3), 't'); await autoTick(ENV, { ...deps(z, T0), sleep: async ms => { sl += ms; log.push(Math.round(sl / 1000)); } }); t('toutes les applis fermées : la tâche se réveille à l’expiration exacte et propose au suivant', z.sent.join() === 'd1:t,d2:t,d3:t' && log[0] <= 37, [z.sent, log]); }
w = world(); w.set('config/dispatch', { auto: false }); w.set('orders/a', taxi()); t('interrupteur Speed Admin : arrêt immédiat, commande intacte', (await autoOne(ENV, deps(w, T0), 'a')).act === 'off' && !w.get('orders/a').disp && (await autoTick(ENV, deps(w, T0))).off);
w = world(); w.set('orders/a', taxi()); await autoTick(ENV, { ...deps(w, T0), rush: true, passes: 1 }); t('événement perdu (réseau coupé) : la commande est retrouvée en 2 minutes au plus', w.sent.length === 1, w.sent);
w = world(0); for (const k of ['a', 'b']) w.set('orders/' + k, taxi({ createdAt: T0 - 120e3 })); r = await autoTick(ENV, { ...deps(w, T0), rush: true, passes: 1 }); t('2 commandes en attente : aucune « heure de pointe » annoncée', !w.get('rush/now'), r);
w.set('orders/c', taxi({ createdAt: T0 - 120e3 })); r = await autoTick(ENV, { ...deps(w, T0), rush: true, passes: 1 }); t('3 commandes réellement en attente depuis plus de 90 s : heure de pointe signalée', w.get('rush/now') && r.rush === 3, r);
t('vieille commande : essais de plus en plus espacés, puis arrêt', retryIn(60e3) === 20e3 && retryIn(30 * 60e3) === 120e3 && retryIn(2 * 3600e3) === 360e3 && retryIn(5 * 3600e3) === 0);
w = world(0); w.set('orders/a', taxi()); r = await autoOne(ENV, deps(w, T0), 'a'); drv(w, 'n', 0.004, { seen: T0 + 20e3 }, { at: T0 + 20e3 }); await autoTick(ENV, { ...deps(w, T0 + 21e3), passes: 1 }); t('aucun chauffeur libre, puis un chauffeur arrive : proposé tout seul', r.act === 'none' && w.sent.join() === 'n:a', [r, w.sent]);
// 200 commandes, 40 chauffeurs, événements simultanés : jamais deux commandes proposées au même chauffeur
w = world(0); for (let i = 0; i < 40; i++) drv(w, 'k' + i, (i % 20) * 0.002 + 0.001); for (let i = 0; i < 200; i++) w.set('orders/z' + i, taxi({ cid: 'c' + i }));
await Promise.all(Array.from({ length: 200 }, (_, i) => autoOne(ENV, deps(w, T0), 'z' + i))); { const P = [...w.D].filter(([k, d]) => k.startsWith('orders/') && d.o.disp).map(([, d]) => d.o.disp.pid); t(`200 commandes simultanées, 40 chauffeurs : ${P.length} propositions, aucun chauffeur en double`, P.length >= 4 && new Set(P).size === P.length, P); }
// arrivée groupée réaliste : 8 commandes en même temps, 12 chauffeurs libres → toutes proposées en moins de 2 passages
w = world(0); for (let i = 0; i < 12; i++) drv(w, 'k' + i, i * 0.002 + 0.001); for (let i = 0; i < 8; i++) w.set('orders/z' + i, taxi({ cid: 'c' + i }));
await Promise.all(Array.from({ length: 8 }, (_, i) => autoOne(ENV, deps(w, T0), 'z' + i))); await autoTick(ENV, { ...deps(w, T0 + 6e3), passes: 1 });
{ const P = [...w.D].filter(([k, d]) => k.startsWith('orders/') && d.o.disp).map(([, d]) => d.o.disp.pid); t('8 commandes simultanées, 12 chauffeurs : toutes proposées, à 8 chauffeurs différents', P.length === 8 && new Set(P).size === 8, P); }
// ---------- activation réservée au propriétaire, trois interrupteurs indépendants ----------
const OFF = async c => { const z = world(1); if (c === null) z.D.delete('config/dispatch'); else z.set('config/dispatch', c); z.set('orders/a', taxi()); z.zero(); const r1 = await autoOne(ENV, deps(z, T0), 'a'), r2 = await autoTick(ENV, deps(z, T0)); return r1.act === 'off' && r2.off === true && !z.get('orders/a').disp && z.stat().writes === 0; };
const RUN = async c => { const z = world(1); if (c === null) z.D.delete('config/dispatch'); else z.set('config/dispatch', c); z.set('orders/a', taxi()); resetCfg(); return (await autoOne(ENV, deps(z, T0), 'a')).act === 'offer'; };
t('après la publication, sans réglage : reste ALLUMÉE, comme en production', await RUN(null));
t('anciens réglages de simulation, sans interrupteur : reste ALLUMÉE', await RUN({ mode: 'sim', engine: 'v2' }) && await RUN({ auto: true }));
t('éteinte par le propriétaire avant la publication : reste ÉTEINTE', await OFF({ auto: false }) && await OFF(await signed({ auto: false })));
{ const z = world(2); z.D.delete('config/dispatch'); resetCfg(); z.set('orders/a', { ...taxi(), disp: { pid: 'd1', until: T0 + 30e3, srv: 3, at: T0 - 30e3 } }); z.set('orders/b', { ...taxi({ cid: 'c5' }), status: 1, pid: 'd2' }); z.zero(); await autoTick(ENV, { ...deps(z, T0), passes: 1 }); t('publication pendant une commande : l’offre en cours de #68 et la course commencée ne sont pas touchées', z.stat().writes === 0 && z.get('orders/a').disp.pid === 'd1' && z.get('orders/b').status === 1); await autoTick(ENV, { ...deps(z, T0 + 32e3), passes: 1 }); t('offre de #68 expirée : la nouvelle version prend la suite, sans reproposer le même chauffeur', z.get('orders/a').tried.includes('d1') && !z.sent.includes('d1:a'), z.get('orders/a')); }
t('mode réel V2 écrit à la main (sans sceau) : reste verrouillé, la production continue', await RUN({ auto: true, mode: 'live', liveOn: true, engine: 'v2' }));
t('V2 (simulation, ou « réel » verrouillé) n’allume pas l’attribution automatique', await OFF(await signed({ auto: false, mode: 'live', liveOn: true, engine: 'v2' })));
{ const z = world(1); z.set('config/dispatch', await signed({ auto: true, mode: 'live', liveOn: true, engine: 'v2' })); resetCfg(); z.set('orders/f', food({ rstatus: 'ready' })); z.set('orders/x', taxi({ cid: 'c9' }));
  t('V2 verrouillé (aucun DISPATCH_LIVE) : l’attribution automatique garde les repas', (await autoOne(ENV, deps(z, T0), 'f')).act === 'offer'); z.set('orders/f', food({ rstatus: 'ready' })); z.D.delete('dlock/d1'); resetCfg();
  t('V2 réellement allumé plus tard : repas à V2, taxis ici, jamais deux moteurs', (await autoOne({ ...ENV, DISPATCH_LIVE: '1' }, deps(z, T0), 'f')).act === 'v2' && (await autoOne({ ...ENV, DISPATCH_LIVE: '1' }, deps(z, T0), 'x')).act === 'offer'); }
{ const z = world(0), E = { ...ENV, API_KEY: 'x' }, f = async (u, q) => /accounts:lookup/.test(u) ? { ok: true, status: 200, json: async () => ({ users: [{ localId: JSON.parse(q.body).idToken }] }) } : z.fetch(u, q), O = globalThis.__SPEED_OWNER; z.D.delete('config/dispatch');
  z.set('admins/' + O, { role: 'owner' }); z.set('admins/emp', { role: 'staff', perms: { settings: true } }); z.set('admins/faux', { role: 'owner' });
  const C1 = { auto: true, mode: 'sim', engine: 'v2', lead: 12, v2: { maxOrders: 3, peak: [{ a: 12, b: 15 }, { a: 18, b: 22 }] } };
  t('employé « réglages » et faux propriétaire : refusés par le serveur, rien n’est écrit', (await setDispatch(E, { fetch: f }, 'emp', { cfg: C1 }))[0] === 403 && (await setDispatch(E, { fetch: f }, 'faux', { cfg: C1 }))[0] === 403 && !z.get('config/dispatch'));
  const R1 = await setDispatch(E, { fetch: f }, O, { cfg: C1 }), K = z.get('config/dispatch'); t('propriétaire : réglages V2 enregistrés (heures de pointe comprises) et relus à l’identique', R1[0] === 200 && K.v2.maxOrders === 3 && JSON.stringify(K.v2.peak) === JSON.stringify(C1.v2.peak) && K.lead === 12 && K.auto === true && K.liveOn === false, K);
  resetCfg(); drv(z, 'd1', 0.005); z.set('orders/a', taxi()); t('allumée par le propriétaire : prise en compte', (await autoOne(E, deps(z, T0), 'a')).act === 'offer');
  t('mode réel V2 : refusé, même au propriétaire, tant que le service est verrouillé', (await setDispatch(E, { fetch: f }, O, { cfg: { ...C1, mode: 'live' } }))[0] === 409 && z.get('config/dispatch').mode === 'sim');
  const raw = JSON.stringify(z.get('config/dispatch')); t('aucune liste de listes (refusée par Firestore)', !/\[\[/.test(raw)); }
{ const z = world(1); z.set('orders/cours', food({ status: 1, pid: 'd1', cid: 'c7' })); z.set('orders/a', taxi()); t('chauffeur qui livre un repas (même si sa position ne le dit pas) : jamais de taxi en plus', (await autoOne(ENV, deps(z, T0), 'a')).act === 'none'); }
{ const z = world(0); drv(z, 'x', 0, { cl: { lat: C.lat, lon: C.lon } }, { lat: 49.6, lon: 6.1 }); z.set('orders/a', taxi()); t('GPS hors de la zone Speed (téléphone de test) : village choisi, comme dans l’appli', (await autoOne(ENV, deps(z, T0), 'a')).act === 'offer'); }
{ const z = world(0), T = { fetch: z.fetch }; await Promise.all([1, 2, 3].map(() => countDemand(ENV, T, { ...taxi(), id: 'a' }))); await countDemand(ENV, T, { ...food(), id: 'b' }); const D = [...z.D].filter(([k]) => k.startsWith('demand/')).map(([, d]) => d.o.n);
  t('attribution éteinte : demande réelle comptée une seule fois par commande, commande intacte', D.length === 2 && D.every(n => n === 1) && !z.get('orders/a'), D); }
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
