// Règlement hebdomadaire des chauffeurs (tâche planifiée du service « speed-security », offre gratuite). Même méthode que les factures des restaurants
// (run.js), avec son propre état : une panne ici ne touche ni les factures ni les commandes.
//  0. ÉTEINT tant que le propriétaire n'a pas allumé config/dset.on dans Speed Admin : rien n'est lu (sauf ce réglage, toutes les 15 min) ni écrit.
//  1. ACCUMULATION : le lundi, 2 h après la fin de la semaine (courses envoyées en retard par un téléphone hors ligne comprises), chaque course
//     terminée de la semaine est lue une seule fois (curseur enregistré avec les brouillons « dsdraft », même opération).
//  2. CLÔTURE le lundi : un règlement « à vérifier » par chauffeur ; identifiant imposé (semaine + chauffeur) et création seulement s'il n'existe pas.
//     Le solde ne doit pas avoir changé pendant le calcul (version du document) : sinon tout est annulé et refait au passage suivant.
//     Juste avant la clôture : les 4 semaines précédentes sont recomptées par Firebase (4 requêtes). Si une course est arrivée en retard (téléphone resté hors
//     ligne), la semaine est relue et la course entre UNE seule fois dans le relevé suivant : sa commission en espèces n'est jamais oubliée ni comptée deux fois.
//  3. Chauffeurs sans course cette semaine mais avec un solde ou une ancienne demande de retrait : repris aussi.
// N'écrit QUE dset, dsetlog, dsfl, dacct, dsdraft, dsgen et la réservation d'une ancienne demande (wd.set). Ne change JAMAIS un solde ni une commande,
// ne fait AUCUN paiement : c'est un employé autorisé qui vire l'argent puis confirme.
import { restIO, ntfy } from './run.js';
import { DAY, TZ, weekStart, C, week, line, amounts, dsId, dsNo, moneyCfg, owedC, owedAdmC } from '../../js/drvcalc.js';
import { rest, sendTo } from '../push/push.js';
export const LAG = 2 * 36e5, PAGE = 100, DPAGE = 8, FIRSTMAX = 2, SCAN = 30, IDLE = 15 * 60e3, HIST = 5000, WDMAX = 3, BACK = 4;
const MEM = { next: 0, err: 0 };
export const resetMem = () => { MEM.next = 0; MEM.err = 0; };
const fq = s => '`' + String(s).replace(/[`\\]/g, '') + '`', okPid = p => typeof p === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(p) && !p.startsWith('sample');
const KEEP = ['pid', 'service', 'total', 'sub', 'fee', 'tip', 'cdisc', 'paid', 'stack', 'stackPct', 'fleet', 'no', 'createdAt', 'doneAt'];
const keep = o => ({ ...Object.fromEntries(KEEP.filter(k => o[k] !== undefined && o[k] !== null).map(k => [k, k === 'no' ? String(o[k]) : o[k]])), status: 3 });

export async function runDrivers(env, deps = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now();
  try { const r = await step(env, deps, f, now); MEM.err = 0; return r; }
  catch (e) {
    if (!MEM.err || now - MEM.err > 6 * 36e5) { MEM.err = now; await ntfy(env, f, 'Speed · chauffeurs', 'Échec du calcul des règlements chauffeurs : ' + String(e && e.message || e).slice(0, 120) + '. Nouvel essai automatique ; aucun montant perdu.', 'high'); }
    throw e;
  }
}
async function step(env, deps, f, now) {
  if (!deps.force && MEM.next > now) return { idle: true };
  const io = deps.io || restIO(env, f), D0 = await io.getAll(['config/dset', 'dsgen/state']), st0 = D0['dsgen/state'];
  if (!(D0['config/dset'] || {}).on) { MEM.next = now + IDLE; return { idle: true, off: true }; }
  // allumage : la semaine en cours est la première réglée (le lundi suivant) ; tout l'ancien solde entre dans ce premier règlement
  const st = st0 ? { ...st0 } : { cur: weekStart(now), curId: '', fin: weekStart(now) - 7 * DAY, stage: 'd', fcur: '', scan: false };
  const wk = st.fin + 7 * DAY, until = wk + 7 * DAY, over = now >= until + LAG;
  const save = (extra = []) => io.commit([...extra, { path: 'dsgen/state', data: { cur: st.cur, curId: st.curId || '', fin: st.fin, stage: st.stage || 'd', fcur: st.fcur || '', scan: !!st.scan, h: st.h || {}, lq: st.lq || [], lok: st.lok || 0, lc: st.lc || null, made: st.made || 0, sumC: st.sumC || 0, at: now } }]);

  if (!st0) { await save(); return { step: 'start' }; }
  // ---- 1. accumulation ----
  if (over && st.cur < until) {
    const rows = await io.query({ coll: 'orders', where: [['doneAt', '>=', st.cur], ['doneAt', '<', until]], order: ['doneAt', '__name__'], ...(st.curId ? { after: [st.cur, st.curId] } : {}), limit: PAGE }), by = {};
    rows.filter(o => o.status === 3 && okPid(o.pid) && typeof o.doneAt === 'number').forEach(o => { const w = weekStart(o.doneAt), k = w + '_' + o.pid; (by[k] = by[k] || { wk: w, uid: o.pid, o: {} }).o[o.id] = keep(o); });
    const W = Object.entries(by).map(([k, d]) => ({ path: 'dsdraft/' + k, data: d, mask: ['wk', 'uid', ...Object.keys(d.o).map(id => 'o.' + fq(id))] }));
    const h = st.h = { ...(st.h || {}) }; rows.forEach(o => { const k = String(weekStart(o.doneAt)), x = h[k] || { n: 0, s: 0 }; h[k] = { n: x.n + 1, s: x.s + o.doneAt }; });
    if (rows.length < PAGE) { st.cur = until; st.curId = ''; } else { const z = rows[rows.length - 1]; st.cur = z.doneAt; st.curId = z.id; }
    await save(W); return { step: 'accumulate', orders: rows.length, drafts: W.length };
  }
  // ---- 1 bis. courses arrivées en retard dans une semaine déjà close ----
  if (over && (st.lok || 0) < wk) {
    const Q = k => [['doneAt', '>=', k], ['doneAt', '<', k + 7 * DAY]];
    if (!(st.lq || []).length && !st.lc) { // st.h[semaine] : nombre et somme déjà vus. Seules les semaines entièrement lues par ce calcul sont contrôlées.
      const K = Array.from({ length: BACK }, (_, i) => wk - (i + 1) * 7 * DAY).filter(k => (st.h || {})[k]), R = await Promise.all(K.map(k => io.agg({ coll: 'orders', where: Q(k), sum: 'doneAt' })));
      st.lq = K.filter((k, i) => R[i].n !== st.h[k].n || R[i].s !== st.h[k].s); st.h = Object.fromEntries(Object.entries(st.h || {}).filter(([k]) => +k > wk - BACK * 7 * DAY)); if (!st.lq.length) st.lok = wk;
      else st.h = { ...st.h, ...Object.fromEntries(st.lq.map(k => [k, st.h[k] || { n: 0, s: 0 }])) };
      await save(); return { step: 'late', weeks: st.lq.length };
    }
    const k = st.lq[0], c = st.lc || { at: k, id: '', n: 0, s: 0 };
    const rows = await io.query({ coll: 'orders', where: Q(k).map((w, i) => i ? w : ['doneAt', '>=', c.at]), order: ['doneAt', '__name__'], ...(c.id ? { after: [c.at, c.id] } : {}), limit: PAGE }), ok = rows.filter(o => o.status === 3 && okPid(o.pid) && typeof o.doneAt === 'number');
    const P = [...new Set(ok.map(o => o.pid))], S = P.length ? await io.getAll(P.map(u => `dsdraft/${k}_${u}`)) : {}, by = {}; ok.filter(o => !(((S[`dsdraft/${k}_${o.pid}`] || {}).o || {})[o.id])).forEach(o => { (by[o.pid] = by[o.pid] || {})[o.id] = keep(o); });
    const W = Object.entries(by).flatMap(([u, o]) => { const ids = Object.keys(o); return [{ path: `dsdraft/${k}_${u}`, data: { wk: k, uid: u, o }, mask: ['wk', 'uid', ...ids.map(i => 'o.' + fq(i))] }, { path: `dsdraft/${wk}_${u}`, data: { wk, uid: u, l: o }, mask: ['wk', 'uid', ...ids.map(i => 'l.' + fq(i))] }]; });
    const N = { n: c.n + rows.length, s: c.s + rows.reduce((a, o) => a + o.doneAt, 0) };
    if (rows.length < PAGE) { st.h = { ...st.h, [k]: N }; if (k <= wk - BACK * 7 * DAY) delete st.h[k]; st.lq = st.lq.slice(1); st.lc = null; if (!st.lq.length) st.lok = wk; }
    else { const z = rows[rows.length - 1]; st.lc = { at: z.doneAt, id: z.id, ...N }; }
    await save(W); return { step: 'late', orders: rows.length, found: Object.values(by).reduce((a, o) => a + Object.keys(o).length, 0) };
  }
  // ---- 2 et 3. clôture : d = chauffeurs avec des courses ; a = autres chauffeurs déjà connus ; w = anciennes demandes ; b = anciens soldes (1re fois) ----
  if (over) {
    const after = st.fcur ? { after: [st.fcur] } : {}; let L = [], full = DPAGE;
    if (st.stage === 'd') L = (await io.query({ coll: 'dsdraft', where: [['wk', '==', wk]], order: ['__name__'], ...after, limit: DPAGE })).map(d => ({ uid: d.uid, key: d.id }));
    else if (st.stage === 'a') L = (await io.query({ coll: 'dacct', where: [['upto', '<', wk + 7 * DAY]], order: ['upto', '__name__'], limit: DPAGE })).map(d => ({ uid: d.id, key: d.id, quiet: true }));
    else if (st.stage === 'w') { full = SCAN; L = (await io.query({ coll: 'wd', where: [['status', '==', 'pending']], order: ['__name__'], ...after, limit: SCAN })).map(d => ({ uid: d.set ? '' : d.uid, key: d.id, quiet: true })); }
    else { full = SCAN; L = (await io.query({ coll: 'wallets', where: [['bal', '>', 0]], order: ['bal', '__name__'], ...(Array.isArray(st.fcur) ? { after: st.fcur } : {}), limit: SCAN })).map(d => ({ uid: d.id, key: [d.bal, d.id], quiet: true })); }
    const res = L.length ? await closeWeek(io, now, wk, L) : { writes: [], made: 0, sumC: 0, done: 0 };
    st.made = (st.made || 0) + res.made; st.sumC = (st.sumC || 0) + res.sumC;
    const fin = res.done >= L.length && L.length < full; if (res.done) st.fcur = L[res.done - 1].key;
    let end = false;
    if (fin) { const N = { d: 'a', a: 'w', w: st.scan ? '' : 'b', b: '' }[st.stage]; st.fcur = ''; if (N) st.stage = N; else { st.stage = 'd'; st.scan = true; st.fin = wk; end = true; } }
    const made = st.made, sumC = st.sumC; if (end) { st.made = 0; st.sumC = 0; }
    await save(res.writes);
    if (end && made) await ntfy(env, f, 'Speed · chauffeurs', `${made} règlement(s) chauffeurs de la semaine du ${new Date(wk + TZ).toISOString().slice(0, 10)} à vérifier dans Speed Admin › Règlements chauffeurs. Aucun virement n'est fait automatiquement.`);
    return { step: 'close', wk, stage: st.stage, made: res.made, ...(end ? { end } : {}) };
  }
  // ---- 4. notifications « payé » pas encore parties (l'écran de l'employé s'est fermé trop tôt) ----
  const N = await io.query({ coll: 'dset', where: [['ntf', '==', 1]], limit: 10 });
  if (N.length) { await (deps.notify || notifyPaid)(env, { ...deps, fetch: f }, N, now); await io.commit(N.map(d => ({ path: 'dset/' + d.id, data: { ntf: 0 }, mask: ['ntf'], pre: { updateTime: d._ut } }))); return { step: 'notify', n: N.length }; }
  MEM.next = now + IDLE; return { idle: true };
}
/** Le chauffeur est prévenu une seule fois par règlement payé (marque « pushlog »). */
export async function notifyPaid(env, deps, L, now) {
  const db = rest(env, deps.fetch || fetch); let n = 0;
  for (const d of L) if (d.status === 'paid' && await db.once(`${d.id}_dset_paid`, { at: now })) { await sendTo(env, deps, db, d.uid, 'dset_paid', d.no || '', { id: d.id, url: '/?app=driver' }).catch(e => console.log('avis chauffeur', e.message)); n++; }
  return n;
}
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
/** Règlements d'une page de chauffeurs : une seule opération atomique avec l'état (tout ou rien). */
export async function closeWeek(io, now, wk, list) {
  const end = wk + 7 * DAY, all = [...new Set(list.map(x => x.uid).filter(okPid))];
  const H = all.length ? await io.getAll(all.flatMap(u => ['pros/' + u, 'dacct/' + u, 'dset/' + dsId(wk, u)])) : {};
  // seulement des comptes chauffeur / prestataire (ou déjà réglés : un compte supprimé garde ce qui lui est dû) ; un règlement déjà créé pour cette semaine n'est jamais refait
  const todo = all.filter(u => (H['pros/' + u] || H['dacct/' + u]) && !H['dset/' + dsId(wk, u)] && !((H['dacct/' + u] || {}).upto >= end));
  // au plus DPAGE chauffeurs par passage, dont FIRSTMAX premières fois (historique à lire) : le reste au passage suivant
  const take = []; let first = 0, done = 0;
  for (const x of list) { const u = x.uid; if (todo.includes(u) && !take.includes(u)) { const isF = !H['dacct/' + u]; if (take.length >= DPAGE || (isF && first >= FIRSTMAX)) break; if (isF) first++; take.push(u); } done++; }
  if (!take.length) return { writes: [], made: 0, sumC: 0, done };
  const D = await io.getAll(['config/tarifs', 'config/cash', ...take.flatMap(u => ['wallets/' + u, 'private/' + u, 'dsdraft/' + wk + '_' + u, 'dpayee/' + u])]);
  // bénéficiaire convenu entre la flotte et le chauffeur (dpayee, accepté par les deux) : seulement si le chauffeur y est encore et si la flotte est validée
  const want = u => { const p = D['dpayee/' + u], x = H['pros/' + u] || {}; return p && p.st === 'ok' && p.fleet && p.fleet === x.fleet ? p.fleet : ''; }, FW = [...new Set(take.map(want).filter(okPid))], FD = FW.length ? await io.getAll(FW.flatMap(x => ['fleets/' + x, 'deleted/' + x])) : {};
  const cfg = moneyCfg(D['config/tarifs'], D['config/cash']), inU = (coll, k, limit) => io.query({ coll, where: [[k, 'in', take]], limit });
  const [OP, RESP, CASH, WD, LATE] = [await inU('dset', 'ouid', 500), await inU('refresp', 'who', 3000), await inU('cashset', 'who', 5000), await inU('wd', 'uid', 3000), []];
  for (let z = null, i = 0; ; i++) { const p = await io.query({ coll: 'orders', where: [['doneAt', '>=', end]], order: ['doneAt', '__name__'], ...(z ? { after: z } : {}), fields: [...KEEP, 'status'], limit: 500 }); LATE.push(...p);
    if (p.length < 500) break; if (i >= 5) throw new Error('trop de courses récentes'); z = [p[499].doneAt, p[499].id]; }
  // courses de la semaine et courses plus récentes (leurs parts sont sur le solde mais appartiennent à la semaine suivante)
  const O = {}; take.forEach(u => { const m = O[u] = new Map(); Object.entries((D['dsdraft/' + wk + '_' + u] || {}).o || {}).forEach(([id, o]) => m.set(id, { id, ...o })); Object.entries((D['dsdraft/' + wk + '_' + u] || {}).l || {}).forEach(([id, o]) => m.set(id, { id, ...o, late: 1 })); LATE.filter(o => o.pid === u && o.status === 3).forEach(o => m.set(o.id, o)); });
  const T = {}; for (const p of chunk([...new Set(take.flatMap(u => [...O[u].values()].filter(o => o.paid === 'wallet').map(o => 'tx/' + o.id)))], 100)) Object.assign(T, await io.getAll(p));
  const writes = []; let made = 0, sumC = 0;
  for (const uid of take) {
    const pro = H['pros/' + uid] || {}, ac = H['dacct/' + uid], wal = D['wallets/' + uid], priv = (D['private/' + uid] || {}).pro || {};
    let sinceC = 0, lateC = 0; const mine = [...O[uid].values()].map(o => { const t = o.paid === 'wallet' ? T['tx/' + o.id] : null, sh = t && t.sh && t.sh[uid] != null ? +t.sh[uid] : null, got = !!(t && t.cl && t.cl[uid]);
      if (sh != null) { if (o.doneAt >= end) { if (got) sinceC += sh; } else if (!got) lateC += sh; } return { ...o, share: sh }; });
    const w = week({ uid, wk, orders: mine, cfg });
    // courses arrivées en retard : semaines déjà closes. 1re fois d'un chauffeur : elles sont déjà dans tout son historique (owed0)
    const late = mine.filter(o => o.late).sort((a, b) => a.doneAt - b.doneAt).map(o => line(o, cfg, o.share)), lateDueC = ac ? late.reduce((a, l) => a + l.dueC, 0) : 0, promoC = w.tot.promoC + (ac ? late.reduce((a, l) => a + l.promoC, 0) : 0);
    // dette : cumul des commissions en espèces des semaines closes. 1re fois : tout l'historique, au plus petit des deux montants affichés
    // jusqu'ici (Speed Driver, Speed Admin) : aucune ancienne dette n'augmente.
    let owed0 = ac ? +ac.owedC || 0 : 0;
    if (!ac) { const AL = await io.query({ coll: 'orders', where: [['pid', '==', uid]], fields: [...KEEP, 'status'], limit: HIST }), OLD = AL.filter(o => o.status === 3 && (o.doneAt || 0) < wk); if (AL.length >= HIST) throw new Error('historique trop long ' + uid.slice(0, 6));
      owed0 = Math.min(OLD.reduce((a, o) => a + owedC(o, cfg), 0), OLD.reduce((a, o) => a + owedAdmC(o, cfg), 0)); }
    const owed = owed0 + w.tot.dueC + lateDueC, resp = RESP.filter(r => r.who === uid && r.bearer === 'driver').reduce((a, r) => a + Math.round(+r.amtC || 0), 0), cs = CASH.filter(x => x.who === uid), paid = cs.reduce((a, x) => a + C(x.amt), 0);
    const debtC = owed + resp - paid, open = OP.filter(d => d.ouid === uid), wds = WD.filter(x => x.uid === uid && x.status === 'pending' && !x.set).sort((a, b) => a.at - b.at).slice(0, WDMAX);
    const A = amounts({ balC: (wal && +wal.bal) || 0, openShareC: open.reduce((a, d) => a + (d.shareC || 0), 0), openOffC: open.reduce((a, d) => a + (d.offC || 0), 0), sinceC, debtC, promoC, wdC: wds.reduce((a, x) => a + (+x.amt || 0), 0) });
    const id = dsId(wk, uid), name = pro.name || [priv.fn, priv.ln].filter(Boolean).join(' ') || (ac || {}).name || '';
    writes.push({ path: 'dacct/' + uid, data: { name, upto: end, owedC: owed, respC: resp, cashC: paid, last: id, at: now }, ...(ac ? { pre: { updateTime: ac._ut } } : { pre: { exists: false } }) });
    // le solde lu doit être encore le bon au moment d'écrire (une part reçue pendant le calcul fait tout recommencer)
    if (wal) writes.push({ path: 'wallets/' + uid, data: { bal: +wal.bal || 0 }, mask: ['bal'], pre: { updateTime: wal._ut } });
    if (!w.tot.n && !A.shareC && !wds.length && !late.length) continue;   // rien de nouveau : aucun relevé vide
    const pay = A.payC > 0 || A.shareC > 0, status = pay ? 'pending' : 'zero', prevC = A.shareC - (w.tot.walC - lateC);
    // payer la flotte seulement si tout l'argent vient de ses courses ; sinon (autres courses, ancien solde) le chauffeur reste bénéficiaire et l'écran le signale
    const pf = want(uid), live = pf && (FD['fleets/' + pf] || {}).status === 'approved' && !FD['deleted/' + pf], mix = live && (prevC > 0 || wds.length > 0 || [...w.lines, ...late].some(l => l.fl !== pf && (l.walC || l.promoC))), payee = live && !mix ? pf : uid;
    const fls = Object.keys(w.fl).concat(payee !== uid && !w.fl[payee] ? [payee] : []).filter(okPid).sort((a, b) => (b === payee) - (a === payee)).slice(0, 3);
    const d = { id, uid, ouid: pay ? uid : '', no: dsNo(wk, uid), name, wk, wkEnd: end, n: w.tot.n, svc: w.svc, tot: w.tot, lines: w.lines, lateC, ...(late.length ? { late, lateDueC } : {}), payee, ...(mix ? { payeeWhy: 'mix' } : {}),
      owedC: owed, respC: resp, cashInC: paid, prevDebtC: debtC - w.tot.dueC - lateDueC, debtC, openOffC: open.reduce((a, x) => a + (x.offC || 0), 0),
      ...A, prevC, wds: wds.map(x => x.id), fls, flN: pro.fleet && fls.includes(pro.fleet) ? { [pro.fleet]: String(pro.fleetName || '') } : {}, status, rev: 1, at: now, upd: now, gen: 'auto', dueAt: end, ntf: 0 };
    writes.push({ path: 'dset/' + id, data: d, pre: { exists: false } },
      { path: 'dsetlog/' + id + '_1', data: { set: id, no: d.no, uid, rev: 1, act: 'gen', from: '', to: status, by: 'speed-auto', byName: 'Speed (automatique)', at: now, payC: d.payC, offC: d.offC, shareC: d.shareC }, pre: { exists: false } });
    wds.forEach(x => writes.push({ path: 'wd/' + x.id, data: { set: id }, mask: ['set'], pre: { updateTime: x._ut } }));
    // la flotte voit le résumé de SES courses (aucun compte bancaire, aucune autre course) : ce règlement est payé par Speed, jamais une 2e fois par elle
    fls.forEach(fl => writes.push({ path: 'dsfl/' + id + '_' + fl, data: { set: id, fleet: fl, uid, name, no: d.no, wk, ...(w.fl[fl] || { n: 0, taxiC: 0, foodC: 0, netC: 0 }), ...(fl === payee ? { payee: true, payC: A.payC } : {}), st: status, at: now }, pre: { exists: false } }));
    if (pay) { made++; sumC += Math.max(0, d.payC); }
  }
  return { writes, made, sumC, done };
}
