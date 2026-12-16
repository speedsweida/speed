// Smart Dispatch V2 contre l'émulateur Firestore et les VRAIES règles (inchangées) : le chauffeur accepte un groupe en une seule écriture,
// tout ou rien ; jamais deux chauffeurs ; refuser un ajout ne touche pas aux commandes déjà acceptées.
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
const env = await initializeTestEnvironment({ projectId: 'speed-d2', firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
let fail = 0; const t = async (n, p) => { try { await p; console.log('✓', n); } catch (e) { fail++; console.log('✗', n, String(e.message || e).slice(0, 200)); } };
const A = u => env.authenticatedContext(u).firestore(), W = f => env.withSecurityRulesDisabled(c => f(c.firestore())), now = Date.now();
const reset = () => W(async d => { for (const u of ['d1', 'd2']) { await d.doc('pros/' + u).set({ name: u, status: 'approved', online: true, skills: ['food'] }); await d.doc('private/' + u).set({ role: 'pro', pro: { fn: u } }); }
  for (let i = 1; i <= 5; i++) await d.doc('orders/g' + i).set({ cid: 'c' + i, rid: 'R', service: 'food', status: 0, rstatus: 'ready', from: 'x', to: 'y', total: 5, sub: 4, fee: 1, tried: [], disp: { pid: 'd1', until: now + 100000, srv: 2, at: now, n: 5, grp: 'g1', prim: 'g1', seq: ['p:g1'], ...(i > 1 ? { stack: 1, sp: 25 } : {}) } });
  await d.doc('orders/cur').set({ cid: 'c9', service: 'food', status: 2, pid: 'd1', total: 5, sub: 4, fee: 1 }); });
const take = (u, ids) => { const d = A(u), b = d.batch(); ids.forEach(i => b.set(d.doc('orders/' + i), { status: 1, pid: u, pname: u, pveh: 0, pav: '', ts: { s1: now }, ...(i !== 'g1' ? { stack: true, stackPct: 25 } : {}) }, { merge: true })); return b.commit(); }, G = ['g1', 'g2', 'g3', 'g4', 'g5'];
await reset(); await t('un autre chauffeur ne peut pas prendre le groupe', assertFails(take('d2', G)));
await t('le chauffeur choisi accepte 5 commandes en une seule écriture', assertSucceeds(take('d1', G)));
// après l'acceptation : un autre chauffeur ne peut plus rien prendre ; la même écriture répétée par le même chauffeur ne change rien (écriture identique)
await t('deuxième acceptation par un autre chauffeur refusée', assertFails(take('d2', G)));
await W(async d => { for (const i of G) { const x = (await d.doc('orders/' + i).get()).data(); if (x.pid !== 'd1' || x.status !== 1) { fail++; console.log('✗ groupe modifié après acceptation', i, x.pid, x.status); } } });
await t('le chauffeur ne peut pas changer sa paie en « réacceptant »', assertFails(A('d1').doc('orders/g2').update({ stackPct: 100 })));
await reset(); await W(d => d.doc('orders/g3').update({ status: -1 })); await t('une commande annulée : tout le groupe est refusé', assertFails(take('d1', G)));
await W(async d => { if ((await d.doc('orders/g1').get()).data().status !== 0) { fail++; console.log('✗ groupe à moitié pris'); } });
await reset(); await t('refus d’une commande en plus', assertSucceeds(A('d1').doc('orders/g2').update({ disp: null, tried: ['d1'] })));
await t('un chauffeur ne peut pas changer la paie d’une commande acceptée', assertFails(A('d1').doc('orders/cur').update({ stackPct: 100 })));
await t('décisions et compteurs : jamais écrits par un téléphone', assertFails(A('d1').doc('dstat/_v2').set({ n: 1 })));
{ const { peakOut, clean2 } = await import('../js/dispatch2admin.js');
  await t('réglages V2 (heures de pointe) réellement enregistrables dans Firestore', W(d => d.doc('config/dispatch').set({ mode: 'sim', engine: 'v2', v2: peakOut(clean2({})) })));
  let refused = false; await W(async d => { try { await d.doc('config/dispatch').set({ v2: clean2({}) }); } catch (e) { refused = true; } }); if (!refused) { fail++; } console.log(refused ? '✓' : '✗', 'ancien format (liste de listes) bien refusé par Firestore : défaut confirmé'); }
await env.cleanup(); console.log(fail ? fail + ' FAIL' : 'dispatch2 règles OK'); process.exit(fail ? 1 : 0);
