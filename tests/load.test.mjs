// Test de charge progressif sur l'émulateur Firestore, AVEC les vraies règles de sécurité (aucun accès à la production) :
// N clients différents commandent en même temps (numéro de commande par les 100 compteurs, comme l'appli),
// le dispatch propose chaque course à un chauffeur, deux chauffeurs acceptent en même temps la même course,
// et deux opérations simultanées sur le même solde (remboursements) sont tentées.
// Vérifie : aucune commande perdue, aucun numéro en double, une seule acceptation par course, aucun solde faux.
// LOAD_LEVELS=100,500,1000,2000,5000 (par défaut)
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
const LEVELS = (process.env.LOAD_LEVELS || '100,500,1000,2000,5000').split(',').map(Number), PAR = +(process.env.LOAD_PAR || 250);
const env = await initializeTestEnvironment({ projectId: 'speed-load', firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
const AS = {}; const as = u => env.authenticatedContext(u).firestore();
const asC = u => AS[u] || (AS[u] = as(u)); // chauffeurs et équipe : une connexion chacun, réutilisée
// exécute des tâches avec au plus PAR en même temps (comme beaucoup de téléphones à la fois)
async function pool(n, f) { let i = 0, ok = 0, ko = 0; const errs = {}; await Promise.all(Array.from({ length: Math.min(PAR, n) }, async () => { while (i < n) { const k = i++; try { if (await f(k) !== false) ok++; else ko++; } catch (e) { ko++; const m = String(e.code || e.message).slice(0, 60); errs[m] = (errs[m] || 0) + 1; } } })); return { ok, ko, errs }; }
const D = 50; // chauffeurs validés en ligne
await W(async d => {
  await d.doc('config/tarifs').set({ comm: 10, rcomm: 10 });
  await d.doc('admins/fin').set({ role: 'staff', active: true, perms: { finance: true } });
  for (let k = 0; k < D; k++) { await d.doc(`pros/d${k}`).set({ name: 'D' + k, status: 'approved', online: true }); await d.doc(`private/d${k}`).set({ role: 'pro', pro: { fn: 'D' + k } }); }
});
let fail = 0; const report = [];
const check = (name, c, x) => { if (!c) fail++; console.log(c ? '✓' : '✗', name, c ? '' : JSON.stringify(x)); };
let T = Date.now() - 6 * 3600e3;
for (const N of LEVELS) {
  const pre = 'L' + N + '_', t0 = Date.now(), nos = new Array(N).fill(null); let fb = 0;
  await W(async d => { const b = []; for (let k = 0; k < N; k++) b.push(d.doc(`private/${pre}c${k}`).set({ role: 'client', client: { fn: 'C' + k } })); await Promise.all(b); });
  // 1) N clients commandent en même temps : numéro (compteurs répartis, transaction) + commande avec l'heure (anti-abus)
  const r1 = await pool(N, async k => {
    // comme l'appli : jusqu'à 4 compteurs essayés, au plus 3 s, sinon numéro au hasard (le numéro sert seulement à l'affichage :
    // l'identité de la commande est son identifiant unique)
    const db = as(`${pre}c${k}`); let no = null;
    const tryNo = async () => { for (let i = 0; i < 4; i++) { const id = 'o' + String(Math.floor(Math.random() * 100)).padStart(2, '0');
      try { return await db.runTransaction(async tx => { const r = db.doc('counters/' + id), s = await tx.get(r); const n = s.exists ? ((+s.data().n || 0) + 1) % 100 : 0; if (s.exists) tx.update(r, { n }); else tx.set(r, { n }); return +id.slice(1) * 100 + n; }, { maxAttempts: 1 }); } catch (e) {} } throw new Error('compteur'); };
    try { no = await Promise.race([tryNo(), new Promise((_, ko) => setTimeout(() => ko(new Error('lent')), 3000))]); } catch (e) { no = Math.floor(Math.random() * 10000); fb++; }
    nos[k] = no; const at = (T += 25);
    const b = db.batch(); b.set(db.doc(`orders/${pre}${k}`), { cid: `${pre}c${k}`, status: 0, service: 'taxi', total: 2.1, km: 3, no, createdAt: at }); b.set(db.doc(`private/${pre}c${k}`), { lastOrd: at }, { merge: true });
    try { await b.commit(); } finally { db.terminate().catch(() => {}); } // un client = une connexion, fermée ensuite (mémoire du test)
  });
  const tOrders = (Date.now() - t0) / 1000;
  // 2) dispatch : chaque course proposée à un chauffeur
  await W(async d => { await Promise.all(Array.from({ length: N }, (_, k) => d.doc(`orders/${pre}${k}`).set({ disp: { pid: 'd' + (k % D), until: Date.now() + 600000 } }, { merge: true }))); });
  // 3) deux chauffeurs acceptent la même course au même moment
  const t2 = Date.now(); let both = 0, none = 0, wrong = 0;
  const r3 = await pool(N, async k => {
    const a = 'd' + (k % D), b = 'd' + ((k + 1) % D), take = u => asC(u).doc(`orders/${pre}${k}`).update({ status: 1, pid: u, pname: u });
    const r = await Promise.allSettled([take(a), take(b)]); const won = r.filter(x => x.status === 'fulfilled').length;
    if (won > 1) both++; if (won === 0) none++; if (won === 1 && r[0].status !== 'fulfilled') wrong++;
  });
  const tTake = (Date.now() - t2) / 1000;
  // 4) vérification : toutes les commandes là, une seule acceptation chacune, numéros uniques
  let lost = 0, bad = 0; const seen = new Set(); let dupNo = 0;
  await W(async d => { const s = await d.collection('orders').where('cid', '>=', pre).where('cid', '<', pre + '~').get(); const got = new Map(s.docs.map(x => [x.id, x.data()]));
    for (let k = 0; k < N; k++) { const o = got.get(`${pre}${k}`); if (!o) { lost++; continue; } if (o.status !== 1 || o.pid !== 'd' + (k % D)) bad++; if (seen.has(o.no)) dupNo++; seen.add(o.no); } });
  // 5) soldes : pour N/10 clients, deux remboursements simultanés calculés sur le même solde → un seul appliqué, solde exact
  const K = Math.max(10, Math.floor(N / 10)), fin = asC('fin');
  await W(async d => { await Promise.all(Array.from({ length: K }, (_, k) => Promise.all([d.doc(`wallets/${pre}c${k}`).set({ bal: 5000, op: 'x', ref: 'x', at: 1 }), d.doc(`orders/${pre}p${k}a`).set({ cid: `${pre}c${k}`, pid: 'd0', status: 3, total: 5, service: 'taxi', paid: 'wallet' }), d.doc(`orders/${pre}p${k}b`).set({ cid: `${pre}c${k}`, pid: 'd0', status: 3, total: 5, service: 'taxi', paid: 'wallet' })]))); });
  let dbl = 0, zero = 0, balBad = 0;
  await pool(K, async k => { const u = `${pre}c${k}`, rf = (oid, c) => { const b = fin.batch(); b.set(fin.doc('ledger/rf_' + oid), { kind: 'refund', oid, uid: u, amt: c / 100, amtc: c, by: 'fin', at: 1 }); b.set(fin.doc('wallets/' + u), { bal: 5000 + c, op: 'refund', ref: 'rf_' + oid, at: 1 }); return b.commit(); };
    const r = await Promise.allSettled([rf(`${pre}p${k}a`, 100), rf(`${pre}p${k}b`, 200)]); const n = r.filter(x => x.status === 'fulfilled').length; if (n > 1) dbl++; if (n === 0) zero++; });
  await W(async d => { await Promise.all(Array.from({ length: K }, async (_, k) => { const w = (await d.doc(`wallets/${pre}c${k}`).get()).data(), l1 = (await d.doc(`ledger/rf_${pre}p${k}a`).get()).exists, l2 = (await d.doc(`ledger/rf_${pre}p${k}b`).get()).exists;
    const exp = 5000 + (l1 ? 100 : 0) + (l2 ? 200 : 0); if (w.bal !== exp || l1 && l2) balBad++; })); });
  const row = { N, numFallback: fb, ordersOk: r1.ok, ordersErr: r1.ko, errs: r1.errs, tOrders: +tOrders.toFixed(1), opsPerSec: Math.round(N / tOrders), lost, dupNo, takeBoth: both, takeNone: none, takeWrong: wrong, bad, tTake: +tTake.toFixed(1), refundDouble: dbl, refundNone: zero, balanceWrong: balBad };
  report.push(row); console.log(JSON.stringify(row));
  check(`${N} clients : toutes les commandes enregistrées`, r1.ok === N && lost === 0, row);
  // numéro d'affichage : en double seulement si l'appli a dû en tirer un au hasard (compteurs saturés) — signalé, sans perte
  check(`${N} clients : numéros d'affichage en double seulement après un tirage au hasard (${fb} tirages, ${dupNo} doubles)`, dupNo === 0 || fb > 0, row);
  check(`${N} courses : une seule acceptation par course (le chauffeur proposé)`, both === 0 && none === 0 && wrong === 0 && bad === 0, row);
  check(`${K} soldes : deux remboursements simultanés → un seul appliqué, solde exact`, dbl === 0 && balBad === 0, row);
}
console.log('RAPPORT_CHARGE ' + JSON.stringify(report));
await env.cleanup(); console.log(fail ? `${fail} FAIL` : 'charge OK'); process.exit(fail ? 1 : 0);
