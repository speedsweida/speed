// Facturation hebdomadaire automatique (tâche planifiée du service Cloudflare « speed-security », offre gratuite).
// Fonctionne par petites étapes, à chaque passage (toutes les 2 minutes) et seulement s'il y a du travail :
//  1. ACCUMULATION : lit une seule fois chaque commande terminée (jamais l'historique), par pages de 100, avec un curseur
//     (heure de fin + identifiant) enregistré dans la MÊME opération que les brouillons par restaurant et par semaine
//     (« invdraft ») : une coupure du serveur reprend exactement où elle s'était arrêtée, rien n'est perdu ni compté deux fois.
//     Les commandes sont lues avec 2 h de décalage (synchronisation tardive d'un téléphone hors ligne).
//  2. CLÔTURE : quand le curseur a dépassé la fin d'une semaine, crée une facture « en attente de validation » par restaurant
//     (15 par passage), avec le solde antérieur sur la 1re facture du restaurant (repère « invprev », une seule fois).
//  3. ANCIENS SOLDES (une seule fois) : restaurants sans commande mais avec un solde Speed → facture « solde antérieur ».
// 1re facture d'un restaurant : solde antérieur (solde Speed − parts reçues pour la période + parts anciennes pas encore reçues),
// commissions en espèces antérieures encore dues, et repère « invprev » : une seule fois. Le solde Speed est contrôlé au moment
// de l'écriture (version du document) : une part reçue pendant le calcul fait recommencer, jamais de double compte.
// Anciens retraits refusés après la 1re facture : repris une seule fois sur la facture suivante (champ « inv » du retrait).
// Notifications ntfy (secret NTFY_TOPIC du service) : « factures prêtes à valider » et alerte en cas d'échec (sans donnée personnelle).
// Il n'écrit QUE inv, invlog, invprev, invdraft et l'état (invgen/state) : jamais les commandes, soldes ni paiements.
// Offre gratuite : au plus ~12 requêtes vers Firebase par passage ; quand il n'y a rien à faire, une seule lecture
// de l'état toutes les 15 minutes (mémoire du service).
import { computeInvoice, promoAdj, weekStart, invId, rateFn, prevOf, sellerOf, C, DAY, TZ } from '../../js/invcalc.js';
import { gtoken, PROJECT } from '../security/core.js';
import { enc, dec } from '../push/push.js';
import { PLD } from '../../js/places.js';
const PN = Object.fromEntries(PLD.map(([id, fr, ar]) => [id, fr + ' · ' + ar]));
export const LAG = 2 * 36e5, STEP = 30 * 60e3, PAGE = 100, FPAGE = 15, PREVMAX = 2, SCAN = 4, IDLE = 15 * 60e3;
const MEM = { next: 0 };
export const resetMem = () => { MEM.next = 0; };

// ---------- accès Firestore (REST) : cartes et listes complètes ----------
export function restIO(env, f) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  const pathOf = n => n.slice(n.indexOf('/documents/') + 11);
  const docOf = d => ({ id: d.name.split('/').pop(), _path: pathOf(d.name), _ut: d.updateTime, ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)])) });
  const OPS = { '==': 'EQUAL', in: 'IN', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', '<': 'LESS_THAN', 'array-contains': 'ARRAY_CONTAINS' };
  return {
    async get(p) { const r = await f(`${base}/${p}`, { headers: await H() }); if (r.status === 404) return null; if (!r.ok) throw new Error('lecture ' + r.status); return docOf(await r.json()); },
    async getAll(paths) {
      if (!paths.length) return {};
      const r = await f(base + ':batchGet', { method: 'POST', headers: await H(), body: JSON.stringify({ documents: paths.map(p => `${root}/${p}`) }) });
      if (!r.ok) throw new Error('lecture groupée ' + r.status); const out = {};
      for (const x of await r.json()) { if (x.found) out[pathOf(x.found.name)] = docOf(x.found); else if (x.missing) out[pathOf(x.missing)] = null; }
      return out;
    },
    // q : { coll, where: [[champ, op, valeur]], order: [champ…, '__name__'], after: [valeurs…], limit }
    async query(q) {
      const W = (q.where || []).map(([fp, op, v]) => ({ fieldFilter: { field: { fieldPath: fp }, op: OPS[op], value: enc(v) } }));
      const sq = { from: [{ collectionId: q.coll }], limit: q.limit || 100, ...(q.fields ? { select: { fields: q.fields.map(fieldPath => ({ fieldPath })) } } : {}),
        ...(W.length ? { where: W.length === 1 ? W[0] : { compositeFilter: { op: 'AND', filters: W } } } : {}),
        ...(q.order ? { orderBy: q.order.map(fp => ({ field: { fieldPath: fp }, direction: 'ASCENDING' })) } : {}),
        ...(q.after ? { startAt: { values: q.after.map((v, i) => q.order[i] === '__name__' ? { referenceValue: `${root}/${q.coll}/${v}` } : enc(v)), before: false } } : {}) };
      const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: sq }) });
      if (!r.ok) throw new Error('requête ' + q.coll + ' ' + r.status);
      return (await r.json()).filter(x => x.document).map(x => docOf(x.document));
    },
    // nombre et somme, calculés par Firebase (1 lecture pour 1 000 fiches)
    async agg({ coll, where, sum }) {
      const r = await f(base + ':runAggregationQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: coll }], where: { compositeFilter: { op: 'AND', filters: where.map(([fp, op, v]) => ({ fieldFilter: { field: { fieldPath: fp }, op: OPS[op], value: enc(v) } })) } } }, aggregations: [{ alias: 'n', count: {} }, { alias: 's', sum: { field: { fieldPath: sum } } }] } }) });
      if (!r.ok) throw new Error('comptage ' + r.status); const a = ((await r.json()).find(x => x.result) || { result: {} }).result.aggregateFields || {}; return { n: +(dec(a.n || { integerValue: 0 })) || 0, s: +(dec(a.s || { integerValue: 0 })) || 0 };
    },
    // écritures atomiques (tout ou rien) ; pre : { exists: false } ; mask : champs mis à jour (fusion)
    async commit(W) {
      const r = await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: await H(), body: JSON.stringify({ writes: W.map(w => ({
        update: { name: `${root}/${w.path}`, fields: Object.fromEntries(Object.entries(w.data).map(([k, v]) => [k, enc(v)])) },
        ...(w.mask ? { updateMask: { fieldPaths: w.mask } } : {}), ...(w.pre ? { currentDocument: w.pre } : {}) })) }) });
      if (!r.ok) throw Object.assign(new Error('écriture refusée ' + r.status), { status: r.status });
    } };
}
const fq = s => '`' + String(s).replace(/[`\\]/g, '') + '`';

// notification ntfy (aucune donnée personnelle) ; sans secret NTFY_TOPIC, rien n'est envoyé
export async function ntfy(env, f, title, msg, prio = 'default') {
  if (!env.NTFY_TOPIC) return false;
  try { const r = await f('https://ntfy.sh/' + encodeURIComponent(env.NTFY_TOPIC), { method: 'POST', body: msg, headers: { Title: title, Priority: prio, Tags: prio === 'high' ? 'rotating_light' : 'receipt' } }); return r.ok; } catch (e) { return false; }
}
export async function runInvoices(env, deps = {}) {
  const f = deps.fetch || fetch, now = deps.now || Date.now();
  try { const r = await step(env, deps, f, now); if (MEM.err) { MEM.err = 0; await ntfy(env, f, 'Speed · factures', 'Facturation automatique rétablie.'); } return r; }
  catch (e) {
    // alerte au plus toutes les 6 heures tant que le problème dure (le service réessaie à chaque passage)
    if (!MEM.err || now - MEM.err > 6 * 36e5) { MEM.err = now; await ntfy(env, f, 'Speed · factures', 'Échec de la facturation automatique : ' + String(e && e.message || e).slice(0, 120) + '. Nouvel essai automatique toutes les 2 minutes.', 'high'); }
    throw e;
  }
}
async function step(env, deps, f, now) {
  const io = deps.io || restIO(env, f);
  if (!deps.force && MEM.next > now) return { idle: true };
  const st0 = await io.get('invgen/state');
  // premier démarrage : la semaine en cours est la première facturée (factures le lundi suivant)
  const st = st0 ? { ...st0 } : { cur: weekStart(now), curId: '', fin: weekStart(now) - 7 * DAY, fcur: '', scan: false, scur: null };
  const until = now - LAG, wkF = st.fin + 7 * DAY;
  const save = (extra = []) => io.commit([...extra, { path: 'invgen/state', data: { cur: st.cur, curId: st.curId || '', fin: st.fin, fcur: st.fcur || '', scan: !!st.scan, scur: st.scur || null, made: st.fin === wkF ? 0 : st.made || 0, at: now } }]);

  // ---- 1. accumulation des commandes terminées (une seule lecture par commande) ----
  // lecture par tranches d'au moins 30 minutes (≈ 48 petites lectures par jour), sans attendre s'il reste des pages
  if (st.cur < until && (until - st.cur >= STEP || st.curId)) {
    const rows = await io.query({ coll: 'orders', where: [['doneAt', '>=', st.cur], ['doneAt', '<', until]], order: ['doneAt', '__name__'], ...(st.curId ? { after: [st.cur, st.curId] } : {}), limit: PAGE });
    const by = {};
    rows.filter(o => o.status === 3 && o.rid && !String(o.rid).startsWith('sample') && typeof o.doneAt === 'number').forEach(o => {
      const k = weekStart(o.doneAt) + '_' + o.rid; (by[k] = by[k] || { wk: weekStart(o.doneAt), rid: o.rid, o: {} }).o[o.id] =
        { sub: +o.sub || 0, paid: o.paid || '', src: o.src || '', no: String(o.no || ''), doneAt: o.doneAt, createdAt: o.createdAt || o.doneAt, status: 3, ...(o.cdby ? { cdby: String(o.cdby), cdisc: +o.cdisc || 0 } : {}) }; });
    const W = Object.entries(by).map(([k, d]) => ({ path: 'invdraft/' + k, data: d, mask: ['wk', 'rid', ...Object.keys(d.o).map(id => 'o.' + fq(id))] }));
    if (rows.length < PAGE) { st.cur = until; st.curId = ''; } else { const z = rows[rows.length - 1]; st.cur = z.doneAt; st.curId = z.id; }
    await save(W);
    return { step: 'accumulate', orders: rows.length, drafts: W.length };
  }
  // ---- 2. clôture d'une semaine dès que toutes ses commandes ont été lues ----
  if (wkF + 7 * DAY <= st.cur && wkF < weekStart(now)) {
    if (st.fcur !== '#scan') {
      const drafts = await io.query({ coll: 'invdraft', where: [['wk', '==', wkF]], order: ['__name__'], ...(st.fcur ? { after: [st.fcur] } : {}), limit: FPAGE });
      const res = await closeWeek(io, now, wkF, drafts.map(d => ({ rid: d.rid, key: d.id, orders: Object.entries(d.o || {}).map(([id, o]) => ({ id, rid: d.rid, ...o })) })));
      st.made = (st.made || 0) + res.made;
      if (res.done < drafts.length || drafts.length === FPAGE) st.fcur = res.lastKey;
      else if (!st.scan) st.fcur = '#scan';
      else { st.fcur = ''; st.fin = wkF; }
      await save(res.writes);
      if (st.fin === wkF) await ready(env, f, wkF, st);
      return { step: 'close', wk: wkF, made: res.made, skip: res.skip };
    }
    // ---- 3. anciens soldes des restaurants sans commande cette semaine (une seule fois) ----
    const W = await io.query({ coll: 'wallets', where: [['bal', '>', 0]], order: ['bal', '__name__'], ...(Array.isArray(st.scur) ? { after: st.scur } : {}), limit: SCAN });
    const res = await closeWeek(io, now, wkF, W.map(w => ({ rid: w.id, key: w.id, orders: [], onlyResto: true })));
    st.made = (st.made || 0) + res.made;
    if (res.done < W.length) { const z = W[res.done - 1]; st.scur = z ? [z.bal, z.id] : st.scur; }
    else if (W.length < SCAN) { st.scan = true; st.fcur = ''; st.scur = null; st.fin = wkF; }
    else { const z = W[W.length - 1]; st.scur = [z.bal, z.id]; }
    await save(res.writes);
    if (st.fin === wkF) await ready(env, f, wkF, st);
    return { step: 'scan', wk: wkF, made: res.made };
  }
  MEM.next = now + IDLE;
  return { idle: true, cur: st.cur, fin: st.fin };
}

async function ready(env, f, wk, st) {
  const d = new Date(wk + TZ).toISOString().slice(0, 10), n = st.made || 0;
  await ntfy(env, f, 'Speed · factures', n ? `${n} facture(s) de la semaine du ${d} prête(s) à valider dans Speed Admin › Facturation hebdomadaire. Aucun paiement n'est effectué automatiquement.` : `Semaine du ${d} : aucune facture à créer.`);
}
// factures d'une page de restaurants : une seule opération atomique avec l'état (tout ou rien)
async function closeWeek(io, now, wk, list) {
  const rids = list.map(x => x.rid);
  const P = [...new Set(['config/tarifs', 'config/billing', ...rids.flatMap(r => ['restos/' + r, 'private/' + r, 'invprev/' + r, 'wallets/' + r, 'inv/' + invId(wk, r)])])];
  const D = await io.getAll(P), log = await io.query({ coll: 'commlog', limit: 500 });
  const WD = (await io.query({ coll: 'wd', where: [['inv', '==', '']], limit: 500 })).filter(w => w.status === 'rejected');
  const tarifs = D['config/tarifs'] || {}, bill = D['config/billing'] || {}, seller = sellerOf(bill), logo = bill.logo || '';
  const writes = []; let made = 0, skip = 0, done = 0, prevN = 0, lastKey = '';
  for (const x of list) {
    const rid = x.rid, id = invId(wk, rid), resto = D['restos/' + rid], wal = D['wallets/' + rid], bal = +((wal || {}).bal || 0);
    const first = !!resto && !D['invprev/' + rid] && !D['inv/' + id];
    if (first && prevN >= PREVMAX) break;   // limite de requêtes par passage : la suite au prochain passage
    done++; lastKey = x.key;
    if ((x.onlyResto && !resto) || String(rid).startsWith('sample')) continue;
    if (D['inv/' + id]) { skip++; continue; }
    const r = resto || {}, rateAt = rateFn(rid, r, tarifs, log), myWd = WD.filter(w => w.uid === rid);
    let prevC = 0, prevDueC = 0, wdbackC = 0, adj = [];
    if (first) {
      prevN++; const h = await history(io, rid, wk, rateAt);
      prevC = prevOf(bal, h.claimedC - h.unclaimedOldC); prevDueC = Math.max(0, h.dueC - h.paidC);
      if (h.paidC > h.dueC) adj.push({ amtC: h.paidC - h.dueC, why: 'Trop-perçu antérieur (commissions en espèces)', kind: 'over', by: 'speed-auto', at: now });
      // les retraits refusés avant ce calcul sont déjà dans le solde : repris dans le solde antérieur (marqués, montant 0)
    } else wdbackC = myWd.reduce((a, w) => a + (+w.amt || 0), 0);
    adj.push(...promoAdj(rid, wk, x.orders, 'speed-auto', now));
    const pv = (D['private/' + rid] || {}).resto || {};
    const c = computeInvoice({ rid, wk, orders: x.orders, rateAt, resto: r, prevC, prevDueC, wdbackC, adj });
    if (!c.n && !c.prevC && !c.prevDueC && !c.wdbackC && !c.adjC) continue;
    const buyer = { name: r.name || pv.rn || '', owner: [pv.fn, pv.ln].filter(Boolean).join(' ') || r.owner || '', zone: PN[r.at] || r.at || '', ph: pv.ph || '' };
    writes.push({ path: 'inv/' + id, data: { ...c, id, seller, logo, buyer, status: 'pending', pub: false, rev: 1, at: now, upd: now, gen: 'auto', wds: myWd.map(w => w.id) }, pre: { exists: false } },
      { path: 'invlog/' + id + '_1', data: { inv: id, no: c.no, rid, rev: 1, act: 'gen', from: '', to: 'pending', by: 'speed-auto', byName: 'Speed (automatique)', at: now, netC: c.netC }, pre: { exists: false } });
    if (first) {   // repère écrit même à zéro : l'historique n'est lu qu'une fois par restaurant
      writes.push({ path: 'invprev/' + rid, data: { inv: id, prevC: c.prevC, prevDueC: c.prevDueC, at: now }, pre: { exists: false } });
      // le solde Speed ne doit pas avoir changé pendant le calcul (sinon tout est annulé et recalculé au passage suivant)
      if (wal && wal._ut) writes.push({ path: 'wallets/' + rid, data: { bal }, mask: ['bal'], pre: { updateTime: wal._ut } });
    }
    for (const w of myWd) writes.push({ path: 'wd/' + w.id, data: { inv: id }, mask: ['inv'], ...(w._ut ? { pre: { updateTime: w._ut } } : {}) });
    made++;
  }
  return { writes, made, skip, done, lastKey };
}
// 1re facture : historique du restaurant (une seule fois) — parts reçues sur le solde, parts anciennes pas encore reçues,
// commissions en espèces dues avant la période et déjà versées
export async function history(io, rid, wk, rateAt) {
  const T = await io.query({ coll: 'tx', where: [['to', 'array-contains', rid]], limit: 2000 });
  const O = Object.fromEntries((await io.query({ coll: 'orders', where: [['rid', '==', rid]], limit: 5000 })).map(o => [o.id, o]));
  const CS = await io.query({ coll: 'cashset', where: [['who', '==', rid]], limit: 2000 });
  let claimedC = 0, unclaimedOldC = 0;
  for (const t of T) { const o = O[t.oid || t.id], sh = t.sh && t.sh[rid]; if (sh == null || !o) continue;
    if (t.cl && t.cl[rid]) { if ((o.doneAt || 0) >= wk) claimedC += +sh; }
    else if (o.status === 3 && (o.doneAt || 0) < wk) unclaimedOldC += +sh; }
  const dueC = Object.values(O).filter(o => o.status === 3 && (o.doneAt || 0) < wk && o.paid !== 'wallet' && o.src !== 'store').reduce((a, o) => a + Math.round(C(o.sub) * rateAt(o) / 100), 0);
  const paidC = CS.filter(x => !String(x.id).startsWith('inv_')).reduce((a, x) => a + C(x.amt), 0);
  return { claimedC, unclaimedOldC, dueC, paidC };
}
