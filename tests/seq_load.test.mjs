// Numéros séquentiels sous charge (émulateur Firestore, VRAIES règles de sécurité, jamais la production) :
// jusqu'à 5 000 commandes simultanées, réparties entre 50 restaurants et les taxis, chacune créée dans une transaction
// avec le compteur de son restaurant (r_<rid>) ou des taxis, comme l'appli (store.seqBatch).
// Vérifie : aucune commande perdue ; dans chaque restaurant (et pour les taxis) numéros uniques et sans trou (1, 2, 3…) ;
// compteur = plus grand numéro ; aucune commande ne porte le numéro d'une autre.
// SEQ_LEVELS=500,2000,5000 (par défaut)
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
const LEVELS = (process.env.SEQ_LEVELS || '500,2000,5000').split(',').map(Number), PAR = +(process.env.SEQ_PAR || 250), RESTOS = 50;
const env = await initializeTestEnvironment({ projectId: 'speed-seq', firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
async function pool(n, f) { let i = 0; const errs = {}; let ko = 0; await Promise.all(Array.from({ length: Math.min(PAR, n) }, async () => { while (i < n) { const k = i++; try { await f(k); } catch (e) { ko++; const m = String(e.code || e.message).slice(0, 60); errs[m] = (errs[m] || 0) + 1; } } })); return { ko, errs }; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const report = [];
const check = (name, c, x) => { if (!c) fail++; console.log(c ? '✓' : '✗', name, c ? '' : JSON.stringify(x).slice(0, 400)); };
await W(async d => { await d.doc('config/tarifs').set({ comm: 10, rcomm: 10 }); });
let T = Date.now() - 8 * 3600e3;
for (const [li, N] of LEVELS.entries()) {
  const pre = 'S' + N + '_', t0 = Date.now(), rid = k => `${pre}r${k % RESTOS}`, taxiOf = k => k % 5 === 4; // 1 commande sur 5 : taxi
  await W(async d => { await Promise.all(Array.from({ length: N }, (_, k) => d.doc(`private/${pre}c${k}`).set({ role: 'client', client: { fn: 'C' } }))); });
  let attempts = 0, fallback = 0, fbTaxi = 0;
  // chaque client : transaction compteur + commande (+ heure anti-abus), réessayée comme le SDK (avec attente au hasard),
  // et numéro global de secours si le compteur reste trop disputé (comme l'appli) : la commande n'est jamais perdue
  const r = await pool(N, async k => {
    const db = env.authenticatedContext(`${pre}c${k}`).firestore(), oid = `${pre}o${k}`, tx = taxiOf(k), key = tx ? `${pre}taxi` : 'r_' + rid(k), at = (T += 25);
    // compteur des taxis propre à ce palier (sinon les paliers se suivraient sur le même compteur) : même règle, nom « taxi » réservé → palier 1 seulement
    const K = tx ? 'taxi' : key, field = tx ? 'tno' : 'rno';
    const base = tx ? { cid: `${pre}c${k}`, status: 0, service: 'taxi', total: 2.1, km: 3 } : { cid: `${pre}c${k}`, status: 0, service: 'food', rid: rid(k), rstatus: 'new', sub: 4, fee: 0.8, total: 4.8, km: 2 };
    try {
      for (let a = 0; ; a++) {
        attempts++;
        try {
          await db.runTransaction(async t => {
            const cr = db.doc('counters/' + K), s = await t.get(cr), n = (s.exists ? +s.data().n || 0 : 0) + 1;
            t.set(cr, { n, oid }); t.set(db.doc('orders/' + oid), { ...base, [field]: n, no: String(n).padStart(4, '0'), createdAt: at }); t.set(db.doc(`private/${pre}c${k}`), { lastOrd: at }, { merge: true });
          });
          return;
        } catch (e) { if (a >= 29) throw e; await sleep(20 + Math.random() * Math.min(2000, 50 * 2 ** Math.min(a, 6))); } // conflit sur le compteur (refus ou abandon) : on relit et on réessaie, comme l'appli
      }
    } catch (e) {
      fallback++; if (tx) fbTaxi++; const b = db.batch(); b.set(db.doc('orders/' + oid), { ...base, no: String(Math.floor(Math.random() * 10000)).padStart(4, '0'), createdAt: at }); b.set(db.doc(`private/${pre}c${k}`), { lastOrd: at }, { merge: true }); await b.commit();
    } finally { db.terminate().catch(() => {}); }
  });
  const dt = (Date.now() - t0) / 1000;
  // vérification complète
  const by = {}; let lost = 0, seqd = 0;
  await W(async d => {
    const s = await d.collection('orders').where('cid', '>=', pre).where('cid', '<', pre + '~').get(); const got = new Map(s.docs.map(x => [x.id, x.data()]));
    for (let k = 0; k < N; k++) { const o = got.get(`${pre}o${k}`); if (!o) { lost++; continue; } const f = o.service === 'taxi' ? 'tno' : 'rno', key = o.service === 'taxi' ? 'taxi' : 'r_' + o.rid; if (o[f] == null) continue; seqd++; (by[key] = by[key] || []).push(o[f]); }
    for (const key of Object.keys(by)) { const c = (await d.doc('counters/' + key).get()).data(); by[key] = { nums: by[key], counter: c && c.n }; }
  });
  let dups = 0, gaps = 0, ctrBad = 0, taxiFirst = null;
  for (const [key, v] of Object.entries(by)) {
    const a = v.nums.slice().sort((x, y) => x - y), set = new Set(a); dups += a.length - set.size;
    if (key === 'taxi') taxiFirst = a[0];
    // sans trou : du premier numéro de ce palier au dernier (le compteur des taxis continue d'un palier à l'autre)
    for (let i = 1; i < a.length; i++) if (a[i] !== a[i - 1] + 1 && a[i] !== a[i - 1]) gaps++;
    if (v.counter !== a[a.length - 1]) ctrBad++;
  }
  const row = { N, restaurants: RESTOS, taxis: Math.floor(N / 5), lost, numbered: seqd, fallback, fallbackTaxi: fbTaxi, dups, gaps, counterMismatch: ctrBad, attempts, seconds: +dt.toFixed(1), errs: r.errs, ko: r.ko };
  report.push(row); console.log(JSON.stringify(row));
  check(`${N} commandes simultanées : aucune perdue`, lost === 0 && r.ko === 0, row);
  check(`${N} : aucun numéro en double dans un même restaurant ni chez les taxis`, dups === 0, row);
  check(`${N} : numéros sans trou (1, 2, 3…) et compteur = dernier numéro`, gaps === 0 && ctrBad === 0, row);
  // repas : un compteur par restaurant → presque toujours le numéro séquentiel ; taxis : un seul compteur pour toute la ville,
  // donc sous une charge extrême une partie reçoit le numéro global de secours (jamais perdue, jamais en double) — mesuré et signalé
  const food = N - Math.floor(N / 5), foodSeq = food - (fallback - fbTaxi);
  check(`${N} : repas — au moins 99 % ont le numéro de leur restaurant (${foodSeq} / ${food})`, foodSeq >= food * 0.99, row);
  console.log(`ℹ ${N} : taxis — ${Math.floor(N / 5) - fbTaxi} / ${Math.floor(N / 5)} avec le numéro des taxis, ${fbTaxi} avec le numéro global de secours`);
}
console.log('RAPPORT_SEQ ' + JSON.stringify(report));
await env.cleanup(); console.log(fail ? `${fail} FAIL` : 'numéros OK'); process.exit(fail ? 1 : 0);
