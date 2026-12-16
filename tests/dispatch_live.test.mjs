// Envoi automatique aux chauffeurs (mode réel) : serveur complet sur une base en mémoire, téléphones des chauffeurs simulés.
// Aucun téléphone ne lance de recherche et Speed Admin n'existe pas : tout vient du serveur.
import { runDispatch, isLive } from '../workers/dispatch/run.js';
import { resetMem } from '../workers/dispatch/run2.js';
import { hav } from '../workers/dispatch/engine.js';
import { pushEvent } from '../workers/push/push.js';
import { fakeDb } from './sim/fakedb.mjs';
import { rng } from './sim/sim.mjs';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)?.slice(0, 700)); };
const T0 = Date.UTC(2027, 0, 12, 9), min = 60e3, C = { lat: 32.7089, lon: 36.5694 }, at = (n, e) => ({ lat: C.lat + n / 111, lon: C.lon + e / 93.4 });
const LIVE = { mode: 'live', liveOn: true, engine: 'v2', lead: 10, v2: { peakOn: false } };
const drv = (id, P, x = {}, g = {}, now = T0) => ({ ['pros/' + id]: { name: id, status: 'approved', online: true, busy: false, skills: ['food'], rad: 5, veh: 0, cl: P, seen: now, ...x }, ['pos/' + id]: { ...P, on: true, at: now, veh: 0, ...g }, ['push/' + id]: { t: { a: { tok: 'T-' + id, k: 'fcm', app: 'driver', lang: 'ar' } } } });
const food = (id, A, B, x = {}) => ({ ['orders/' + id]: { no: id, cid: 'c-' + id, rid: 'R' + id, service: 'food', status: 0, rstatus: 'accepted', prep: 20, prepAt: T0, createdAt: T0 - min, fromPos: A, toPos: B, sub: 5, fee: 1, total: 6, tried: [], ...x } });
const taxi = (id, A, B, x = {}) => ({ ['orders/' + id]: { no: id, cid: 'c-' + id, service: 'taxi', status: 0, createdAt: T0 - min, fromPos: A, toPos: B, total: 3, tried: [], ...x } });
const mk = (...L) => { resetMem(); return fakeDb(Object.assign({ 'config/dispatch': LIVE, 'config/tarifs': { comm: 15, rate: 134.5, fb: .5, fk: .15 } }, ...L)); };
const sent = [], go = (db, now, env = {}) => runDispatch({ EMU: '1', FS_BASE: db.B, PROJECT: 'p', NO_ROADS: '1', DISPATCH_LIVE: '1', TICK_MIN: '1', FAKE_PUSH: '1', ...env }, { fetch: db.f, now, sent });
const disp = (db, id) => (db.get('orders/' + id) || {}).disp;
// téléphone du chauffeur : mêmes champs que les applis (js/offer2.js, take / refuse2)
const take = (db, id, pid, now) => { const o = db.get('orders/' + id); if (!(o.status === 0 && o.disp && o.disp.pid === pid && o.disp.until > now)) return false; db.upd('orders/' + id, { status: 1, pid, ...(o.disp.stack ? { stack: true, stackPct: o.disp.sp } : {}) }); return true; };
const refuse = (db, id, pid, now) => { const o = db.get('orders/' + id); db.upd('orders/' + id, { disp: null, tried: [...o.tried, pid] }); db.upd('pros/' + pid, { refAt: now }); };
const beat = (db, now, ids) => [...db.M.keys()].filter(p => p.startsWith('pros/') && (!ids || ids.includes(p.slice(5)))).forEach(p => { db.upd(p, { seen: now }); const g = 'pos/' + p.slice(5); if (db.get(g)) db.upd(g, { at: now }); });

// 1) interrupteurs
{ const S = [drv('d1', at(0, .2)), food('o1', at(0, 0), at(2, 0), { rstatus: 'ready' })];
  let db = mk(...S); await go(db, T0, { DISPATCH_LIVE: undefined }); t('sans l’interrupteur du service : aucune commande touchée (situation d’avant la correction)', !disp(db, 'o1'));
  db = mk(...S, { 'config/dispatch': { ...LIVE, liveOn: false } }); await go(db, T0); t('liveOn éteint (téléphones aux commandes) : le serveur ne propose rien', !disp(db, 'o1'));
  db = mk(...S, { 'config/dispatch': { ...LIVE, mode: 'sim' } }); await go(db, T0); t('simulation : aucune commande touchée', !disp(db, 'o1'));
  db = mk(...S, { 'config/dispatch': { ...LIVE, engine: 'v1' } }); await go(db, T0); t('mode réel avec l’ancien moteur choisi : V2 prend quand même la main', disp(db, 'o1')?.srv === 2, disp(db, 'o1'));
  t('lecture de l’interrupteur', !isLive({ DISPATCH_LIVE: '1' }, { mode: 'live' }) && isLive({ DISPATCH_LIVE: '1' }, LIVE)); }
// 2) environ 10 minutes avant que ce soit prêt, notification comprise
{ const db = mk(drv('d1', at(0, .3)), food('o1', at(0, 0), at(2, 0))); let when = null; sent.length = 0;
  for (let m = 0; m <= 20 && when == null; m++) { beat(db, T0 + m * min); await go(db, T0 + m * min); if (disp(db, 'o1')) when = m; }
  t(`préparation 20 min : envoyé ${20 - when} min avant (attendu ≈ 10)`, when >= 9 && when <= 10, when);
  t('notification envoyée au chauffeur par le serveur, une seule', sent.length === 1 && sent[0].uid === 'd1' && sent[0].data.id === 'o1', sent);
  const r0 = db.cnt.r; await go(db, T0 + 9.5 * min); t('offre en attente : 4 lectures au plus, aucune écriture', db.cnt.r - r0 <= 4, db.cnt.r - r0);
  const e = mk(drv('d1', at(0, .3)), food('o1', at(0, 0), at(2, 0), { prep: 5 })); await go(e, T0); t('préparation courte (5 min) : envoyé dès l’acceptation du restaurant', disp(e, 'o1')?.pid === 'd1');
  const n = mk(drv('d1', at(0, .3)), food('o1', at(0, 0), at(2, 0), { rstatus: 'new', prepAt: undefined })); await go(n, T0); t('pas encore acceptée par le restaurant : jamais envoyée', !disp(n, 'o1'));
  const s = mk(drv('d1', at(0, .3)), food('o1', at(0, 0), at(2, 0), { sched: T0 + 60 * min, rstatus: 'ready' })); await go(s, T0); const a = !disp(s, 'o1'); beat(s, T0 + 46 * min); await go(s, T0 + 46 * min); t('commande programmée : pas avant 15 min de l’heure prévue, puis envoyée', a && disp(s, 'o1')?.pid === 'd1', [a, disp(s, 'o1')]); }
// 3) choix du chauffeur
const R1 = x => food('o1', at(0, 0), at(2, 0), { rstatus: 'ready', ...x }), pick = async (...L) => { const db = mk(...L); await go(db, T0); return disp(db, 'o1')?.pid || null; };
t('le plus proche', await pick(drv('loin', at(3, 0)), drv('pres', at(.4, 0)), R1()) === 'pres');
t('hors ligne, suspendu, occupé (photo de contrôle) : jamais', await pick(drv('a', at(.1, 0), { online: false }), drv('b', at(.1, 0), { status: 'blocked' }), drv('c', at(.1, 0), { busy: true }), drv('ok', at(2, 0)), R1()) === 'ok');
t('en course de taxi : pas de repas', await pick(drv('a', at(.1, 0), { skills: ['food', 'taxi'], busy: true }), drv('ok', at(2, 0)), taxi('t', at(0, 0), at(3, 0), { status: 2, pid: 'a' }), R1()) === 'ok');
t('chauffeur « taxi seulement » : jamais un repas', await pick(drv('a', at(.1, 0), { skills: ['taxi'] }), R1()) === null);
t('polyvalent qui a désactivé les repas : jamais un repas', await pick(drv('a', at(.1, 0), { skills: ['taxi', 'food'], pref: ['taxi'] }), R1()) === null);
t('service retiré par Speed à sa flotte : jamais un repas', await pick(drv('a', at(.1, 0), { skills: ['taxi', 'food'], fleet: 'F' }), { 'fleetperm/F': { svc: ['taxi'] } }, R1()) === null);
t('service retiré par la flotte au chauffeur : jamais un repas', await pick(drv('a', at(.1, 0), { skills: ['taxi', 'food'], fleet: 'F' }), { 'fdsvc/a': { fleet: 'F', svc: ['taxi'] } }, R1()) === null);
t('hors du rayon choisi par le chauffeur', await pick(drv('a', at(8, 0)), R1()) === null);
t('« retour maison » dans l’autre sens : pas proposé', await pick(drv('a', at(.1, 0), { homeOn: true, home: 'shahba' }), R1({ toPos: at(-5, 0) })) === null);
t('immobile : GPS ancien mais appli active → utilisé', await pick(drv('a', at(.1, 0), {}, { at: T0 - 25 * min }), R1()) === 'a');
t('appli en veille (12 min sans signe) : gardé en dernier recours', await pick(drv('v', at(.1, 0), { seen: T0 - 12 * min }, { at: T0 - 12 * min }), drv('actif', at(3, 0)), R1()) === 'actif' && await pick(drv('v', at(.1, 0), { seen: T0 - 12 * min }, { at: T0 - 12 * min }), R1()) === 'v');
t('sans signe depuis 1 h : jamais', await pick(drv('a', at(.1, 0), { seen: T0 - 60 * min }, { at: T0 - 60 * min }), R1()) === null);
t('sans GPS précis : position approchée utilisée', await pick({ 'pros/a': { ...drv('a', at(.1, 0))['pros/a'], approx: true } }, R1()) === 'a');
// 4) refus, silence, personne de libre
{ const db = mk(drv('d1', at(.1, 0)), drv('d2', at(1, 0)), R1()); await go(db, T0); refuse(db, 'o1', 'd1', T0 + 5e3); await go(db, T0 + 6e3); t('refus : proposé tout de suite au suivant', disp(db, 'o1').pid === 'd2');
  const now = T0 + 2 * min; beat(db, now); await go(db, now); t('silence de d2 : d1 (refus récent) pas dérangé, nouvel essai chez d2', disp(db, 'o1').pid === 'd2' && disp(db, 'o1').until > now, disp(db, 'o1')); }
{ const db = mk(drv('d1', at(.1, 0)), R1()); await go(db, T0); let n = 0, last = 0; for (let m = 1; m <= 5; m++) { beat(db, T0 + m * min); await go(db, T0 + m * min); const d = disp(db, 'o1'); if (d.at !== last) { n++; last = d.at; } } t('un seul chauffeur qui ne répond pas : la commande n’est jamais bloquée (avant : bloquée pour toujours)', n >= 4, n); }
{ const db = mk(drv('d1', at(.1, 0)), R1()); await go(db, T0); refuse(db, 'o1', 'd1', T0); beat(db, T0 + min); await go(db, T0 + min); const a = !disp(db, 'o1'); beat(db, T0 + 6 * min); await go(db, T0 + 6 * min); t('un seul chauffeur qui refuse : laissé tranquille 5 min, puis nouvelle recherche', a && disp(db, 'o1')?.pid === 'd1', [a, disp(db, 'o1')]); }
{ const db = mk(R1()); for (let m = 0; m < 4; m++) await go(db, T0 + m * min); const a = !disp(db, 'o1'); Object.entries(drv('neuf', at(.5, 0), {}, {}, T0 + 4 * min)).forEach(([p, d]) => db.set(p, d)); await go(db, T0 + 4 * min); t('personne de libre, puis un chauffeur se connecte : envoyé au passage suivant', a && disp(db, 'o1')?.pid === 'neuf'); }
{ const db = mk(drv('loin', at(8, 0)), R1({ prepAt: T0 - 25 * min })); await go(db, T0); t('commande qui attend : le rayon s’élargit peu à peu', disp(db, 'o1')?.pid === 'loin', disp(db, 'o1')); }
// 5) doubles attributions, attribution manuelle
{ const db = mk(drv('d1', at(.1, 0)), drv('d2', at(.2, 0)), R1()); const r = await Promise.all([go(db, T0), go(db, T0), go(db, T0)]); t('3 passages en même temps : une seule offre', r.reduce((a, x) => a + (x.offers || 0), 0) === 1, r); }
{ const db = mk(drv('d1', at(.1, 0)), drv('d2', at(.2, 0)), R1({ disp: { pid: 'd2', until: T0 + 2 * min, adm: 1 } })); await go(db, T0); const a = disp(db, 'o1'); t('attribution manuelle en cours : jamais remplacée', a.pid === 'd2' && a.adm === 1, a); beat(db, T0 + 3 * min); await go(db, T0 + 3 * min); t('attribution manuelle sans réponse : l’automatique reprend', disp(db, 'o1').pid === 'd1' && disp(db, 'o1').srv === 2, disp(db, 'o1')); }
{ const db = mk(drv('d1', at(.1, 0)), R1()); const f0 = db.f; let k = 0; db.f = async (u, o) => { if (String(u).endsWith(':commit') && String(o.body).includes('/orders/') && !k++) db.upd('orders/o1', { disp: { pid: 'manuel', until: T0 + 2 * min, adm: 1 } }); return f0(u, o); }; await go(db, T0); t('Speed Admin attribue pendant le calcul : son choix gagne', disp(db, 'o1').pid === 'manuel'); }
// 6) regroupement, paie inchangée
{ const db = mk(drv('d1', at(.2, 0)), drv('d2', at(.3, 0)), food('a', at(0, 0), at(4, 0), { rid: 'R', rstatus: 'ready' }), food('b', at(0, 0), at(4.2, .2), { rid: 'R', rstatus: 'ready' })); sent.length = 0; await go(db, T0); const a = disp(db, 'a'), b = disp(db, 'b'), x = [a, b].find(d => d.stack);
  t('2 commandes proches : un seul chauffeur, une seule notification', a.pid === b.pid && a.grp === b.grp && x && sent.length === 1, [a, b, sent.length]);
  const km = hav(at(4, 0), at(4.2, .2)) * 1.25; t('part de la commande ajoutée = règle actuelle des applis', x.sp === Math.min(100, Math.max(10, Math.round(100 * (.5 + .15 * km)))), [x.sp, km]);
  t('commandes écrites : seulement disp et tried (ni prix, ni paie, ni solde)', db.log.every(l => l.keys.every(k => ['disp', 'tried'].includes(k))), db.log.map(l => l.keys)); 
  const z = mk(drv('d1', at(.2, 0)), drv('d2', at(0, .2)), food('a', at(0, 0), at(9, 0), { rstatus: 'ready' }), food('b', at(0, 0), at(-9, 0), { rstatus: 'ready' })); await go(z, T0); t('directions opposées : deux chauffeurs', disp(z, 'a').pid !== disp(z, 'b').pid); }
{ const db = mk(drv('d1', at(.2, 0), { busy: true }), food('a', at(0, 0), at(5, 0), { status: 1, pid: 'd1', rstatus: 'ready', rid: 'R' }), food('b', at(0, 0), at(5.2, 0), { rstatus: 'ready', rid: 'R' })); await go(db, T0); t('commande proche ajoutée à la tournée en cours du chauffeur', disp(db, 'b')?.pid === 'd1' && disp(db, 'b').stack === 1 && db.get('orders/a').status === 1, disp(db, 'b')); }
// 7) taxis
{ const db = mk(drv('repas', at(.1, 0)), drv('tx', at(1, 0), { skills: ['taxi'] }), taxi('t1', at(0, 0), at(3, 0))); sent.length = 0; const r = await go(db, T0); t('taxi resté sans offre : envoyé au chauffeur taxi, jamais au livreur', disp(db, 't1')?.pid === 'tx' && r.taxi === 1 && sent[0]?.uid === 'tx', [disp(db, 't1'), r]);
  const e = mk(drv('tx', at(1, 0), { skills: ['taxi'] }), taxi('t1', at(0, 0), at(3, 0), { createdAt: T0 - 5e3 })); await go(e, T0); t('taxi tout juste commandé : le téléphone du client garde la priorité', !disp(e, 't1'));
  const p = mk(drv('x', at(.1, 0), { skills: ['taxi', 'food'] }), taxi('t1', at(0, 0), at(3, 0)), R1()); await go(p, T0); t('polyvalent : une seule offre à la fois (taxi ou repas)', !!disp(p, 't1') !== !!disp(p, 'o1'), [disp(p, 't1'), disp(p, 'o1')]);
  const h = mk(drv('x', at(.1, 0), { skills: ['taxi', 'food'] }), taxi('t1', at(0, 0), at(3, 0), { disp: { pid: 'x', until: T0 + 20e3 } }), R1()); await go(h, T0); t('taxi déjà proposé par un téléphone : pas de repas en plus', !disp(h, 'o1')); }
// 8) recherche immédiate après un refus (événement envoyé par l'appli du chauffeur)
{ const db = mk(drv('d1', at(.1, 0)), drv('d2', at(1, 0)), R1()); await go(db, T0); const N = Date.now(); db.upd('orders/o1', { disp: null, tried: ['d1'], rid: 'd1' }); let k = 0; const ev = (id = 'o1', who = 'd1') => pushEvent({ EMU: '1', FS_BASE: db.B, PROJECT: 'p', FAKE_PUSH: '1' }, { fetch: db.f, sent: [], kick: () => k++ }, who, { type: 'order', id });
  await ev(); t('refus signalé : recherche relancée tout de suite', k === 1, k); db.upd('orders/o1', { disp: { pid: 'd2', until: N + 30e3 } }); await ev(); t('offre en cours : pas de recherche inutile', k === 1); db.upd('orders/o1', { disp: null, rstatus: 'accepted', prep: 40, prepAt: N }); await ev(); t('repas prêt dans 40 min : pas de recherche inutile', k === 1); const r = await ev('o1', 'inconnu'); t('un inconnu ne peut pas lancer de recherche', r[0] === 403 && k === 1, r); }
// 9) panne de notification, aucune commande
{ const db = mk(drv('d1', at(.1, 0)), R1()); const f0 = db.f; db.f = async (u, o) => { if (String(o && o.body).includes('/pushlog/')) throw new Error('panne'); return f0(u, o); }; await go(db, T0); t('service de notifications en panne : la commande est quand même attribuée', disp(db, 'o1')?.pid === 'd1');
  const e = mk(); await go(e, T0); t('aucune commande : 3 lectures au plus par passage', e.cnt.r <= 3 && !e.cnt.w, e.cnt); }
// 9 bis) pointe : 30 repas d'un coup, limite gratuite de 50 requêtes par passage jamais dépassée, tout part en quelques minutes
{ const S = []; for (let i = 0; i < 40; i++) S.push(drv('d' + i, at(i % 8 / 4, i / 30))); for (let i = 0; i < 30; i++) S.push(food('o' + i, at(i % 6 / 3, 0), at(i % 6 / 3 + (i % 2 ? 4 : -4), i / 5 - 3), { rid: 'r' + i % 6, rstatus: 'ready' })); const db = mk(...S), f0 = db.f; let n = 0, max = 0, passes = 0; db.f = (u, o) => { n++; return f0(u, o); };
  while (passes < 12 && [...db.M].some(([p, e]) => p.startsWith('orders/') && e.d.status === 0)) { const now = T0 + passes * min; n = 0; beat(db, now); n = 0; await go(db, now); max = Math.max(max, n); passes++; for (const [p, e] of [...db.M]) if (p.startsWith('orders/') && e.d.status === 0 && e.d.disp) take(db, p.slice(7), e.d.disp.pid, now + 5e3); }
  t(`30 repas prêts en même temps : tous attribués en ${passes} min, ${max} requêtes au plus par passage`, passes < 9 && max <= 45, [passes, max]); }
// 10) soirée complète : 8 restaurants, 15 livreurs, 5 taxis, 130 commandes ; refus, silences, déconnexions ; AUCUNE action de Speed Admin
for (const seedN of [1, 2, 3]) {
  const G = rng(seedN * 97), u = (a, b) => a + (b - a) * G(), S = []; for (let i = 0; i < 15; i++) S.push(drv('L' + i, at(u(-2, 2), u(-2, 2)), { skills: i < 3 ? ['food', 'taxi'] : ['food'], veh: i % 4 === 0 ? 1 : 0 })); for (let i = 0; i < 5; i++) S.push(drv('T' + i, at(u(-2, 2), u(-2, 2)), { skills: ['taxi'] }));
  const db = mk(...S), RS = Array.from({ length: 8 }, () => at(u(-1.5, 1.5), u(-1.5, 1.5))), plan = [], taken = {}, bad = [], lead = [], wait = []; let grp = 0, ref = 0, sil = 0, reads0 = 0; sent.length = 0;
  for (let i = 0; i < 130; i++) { const tx = i % 5 === 4, m = u(0, 120), r = Math.floor(u(0, 8)), id = (tx ? 't' : 'f') + i, A = tx ? at(u(-2, 2), u(-2, 2)) : RS[r], B = { lat: A.lat + u(-3, 3) / 111, lon: A.lon + u(-3, 3) / 93.4 }; plan.push({ id, t: T0 + m * min, d: Object.values(tx ? taxi(id, A, B, { createdAt: T0 + m * min }) : food(id, A, B, { rid: 'R' + r, createdAt: T0 + m * min, prepAt: T0 + m * min, prep: [10, 15, 20, 30][Math.floor(u(0, 4))] }))[0] }); }
  const N = 200, offers = new Map(), done = [];
  for (let s = 0; s <= N * 4; s++) { const now = T0 + s * 15e3;
    plan.filter(p => !p.in && p.t <= now).forEach(p => { p.in = 1; db.set('orders/' + p.id, p.d); });
    // livraisons : récupérée quand c'est prêt, livrée 10 min après
    [...db.M].filter(([p, e]) => p.startsWith('orders/') && (e.d.status === 1 || e.d.status === 2)).forEach(([p, e]) => { const o = e.d, rdy = Math.max(taken[p.slice(7)].at + 4 * min, o.service === 'food' ? o.prepAt + o.prep * min : 0); if (o.status === 1 && now >= rdy) db.upd(p, { status: 2, ts: { pk: now } }); else if (o.status === 2 && now >= rdy + 10 * min) { db.upd(p, { status: 3 }); done.push(p); } });
    const load = {}; [...db.M].forEach(([p, e]) => { if (p.startsWith('orders/') && (e.d.status === 1 || e.d.status === 2)) load[e.d.pid] = (load[e.d.pid] || 0) + 1; });
    if (s % 4 === 0) { for (const p of [...db.M.keys()].filter(x => x.startsWith('pros/'))) { const id = p.slice(5); if (db.get(p).online && G() < .01) db.upd(p, { online: false, back: now + 6 * min }); else if (!db.get(p).online && db.get(p).back <= now) db.upd(p, { online: true }); db.upd(p, { seen: now, busy: !!load[id] }); db.upd('pos/' + id, { at: now }); } }
    // deux serveurs en même temps une minute sur cinq
    if (s % 4 === 0) await Promise.all(s % 20 === 0 ? [go(db, now), go(db, now)] : [go(db, now)]);
    // contrôles à chaque instant : un chauffeur = une seule offre (ou un seul groupe) ; jamais taxi + repas
    const P = {}; [...db.M].filter(([p, e]) => p.startsWith('orders/') && e.d.status === 0 && e.d.disp && e.d.disp.until > now).forEach(([p, e]) => { const id = p.slice(7), d = e.d.disp, o = e.d; (P[d.pid] = P[d.pid] || []).push(o); const k = id + d.at; if (!offers.has(k)) { offers.set(k, 1); const pr = db.get('pros/' + d.pid); if (!pr.skills.includes(o.service)) bad.push(['mauvais service', id, d.pid]); if (d.at === now && o.service === 'food' && !o.tried.length) lead.push((o.prepAt + o.prep * min - now) / min); } });
    for (const [pid, L] of Object.entries(P)) { if (new Set(L.map(o => o.disp.grp || o.no)).size > 1) bad.push(['2 offres', pid]); const cur = [...db.M].filter(([p, e]) => p.startsWith('orders/') && e.d.pid === pid && (e.d.status === 1 || e.d.status === 2)).map(([, e]) => e.d); if (cur.some(o => o.service === 'taxi') || (cur.length && L.some(o => o.service === 'taxi'))) bad.push(['mélange taxi / repas', pid]); if (cur.length + L.length > 5) bad.push(['plus de 5', pid]);
      const g = G(), ids = L.map(o => o.no); if (now - L[0].disp.at < 10e3) { L[0]._; } if (g < .12) { ids.forEach(i => refuse(db, i, pid, now)); ref++; await go(db, now + 1e3); } else if (g < .25) sil++; else { if (ids.length > 1 || cur.length) grp += ids.length; ids.forEach(i => { if (taken[i]) bad.push(['prise deux fois', i]); if (take(db, i, pid, now)) { taken[i] = { pid, at: now }; const p = plan.find(x => x.id === i); wait.push((now - (p.d.service === 'food' ? Math.max(p.t, p.t + (p.d.prep - 10) * min) : p.t)) / min); } }); } } }
  const miss = plan.filter(p => !taken[p.id]), far = lead.filter(x => x > 12.1), q = [...wait].sort((a, b) => a - b);
  t(`soirée ${seedN} : 130 commandes sur 130 attribuées sans administrateur (${ref} refus, ${sil} silences, ${grp} groupées)`, !miss.length && ref > 5 && grp > 10, miss.map(p => [p.id, db.get('orders/' + p.id)]).slice(0, 2));
  t(`soirée ${seedN} : aucune double attribution, aucun mélange taxi / repas, 5 commandes au plus`, !bad.length, bad.slice(0, 5));
  t(`soirée ${seedN} : jamais envoyé plus de 12 min avant que ce soit prêt`, !far.length, far); t(`soirée ${seedN} : seuls disp et tried écrits dans les commandes`, db.log.every(l => l.keys.every(k => ['disp', 'tried'].includes(k))));
  console.log(`    attente avant acceptation : moitié < ${q[q.length >> 1].toFixed(1)} min, 95 % < ${q[Math.floor(q.length * .95)].toFixed(1)} min, max ${q.at(-1).toFixed(1)} min ; base : ${db.cnt.r} lectures et ${db.cnt.w} écritures du serveur en ${N} min ; notifications ${sent.length}`);
}
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
