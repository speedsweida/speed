// Règles proposées pour le mode réel de Smart Dispatch V2 (docs/rules-v29-dispatch-v2.md), appliquées EN MÉMOIRE aux règles actuelles
// (firestore.rules n'est pas modifié). Émulateur Firestore, aucune production.
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
const R0 = readFileSync('../firestore.rules', 'utf8');
const A1 = "    match /orders/{id} {\n", A2 = "                || (request.resource.data.disp != null && request.resource.data.disp.pid == me() && proOk() && wsOk(resource.data.get('service', ''))\n",
  A3 = "                || (request.resource.data.disp.pid is string && request.resource.data.disp.pid != me() && request.resource.data.disp.until is int\n";
for (const a of [A1, A2, A3]) if (R0.split(a).length !== 2) { console.log('✗ point d’insertion introuvable', a); process.exit(1); }
const NO = "!(resource.data.get('service', '') == 'food' && srvFood()) && ";
const RULES = R0.replace(A1, A1 + "      function srvFood() { return exists(/databases/$(db)/documents/config/dispatch) && get(/databases/$(db)/documents/config/dispatch).data.get('mode', '') == 'live' && get(/databases/$(db)/documents/config/dispatch).data.get('liveOn', false) == true && get(/databases/$(db)/documents/config/dispatch).data.get('engine', '') == 'v2'; }\n")
  .replace(A2, A2.replace('(request.resource.data.disp != null', '(' + NO + 'request.resource.data.disp != null'))
  .replace(A3, A3.replace('(request.resource.data.disp.pid is string', '(' + NO + 'request.resource.data.disp.pid is string'));
const env = await initializeTestEnvironment({ projectId: 'speed-d2live', firestore: { rules: RULES, host: '127.0.0.1', port: 8080 } });
let fail = 0; const t = async (n, p) => { try { await p; console.log('✓', n); } catch (e) { fail++; console.log('✗', n, String(e.message || e).slice(0, 200)); } };
const A = u => env.authenticatedContext(u).firestore(), W = f => env.withSecurityRulesDisabled(c => f(c.firestore())), now = Date.now();
const setMode = m => W(d => d.doc('config/dispatch').set(m));
const reset = () => W(async d => {
  for (const u of ['d1', 'd2']) { await d.doc('pros/' + u).set({ name: u, status: 'approved', online: true, skills: ['food', 'taxi'] }); await d.doc('private/' + u).set({ role: 'pro', pro: { fn: u } }); }
  await d.doc('restos/R').set({ name: 'R', status: 'approved' }); await d.doc('private/R').set({ role: 'resto', resto: { rn: 'R' } });
  await d.doc('orders/f1').set({ cid: 'c1', rid: 'R', service: 'food', status: 0, rstatus: 'ready', from: 'x', to: 'y', total: 5, sub: 4, fee: 1, tried: [] });
  await d.doc('orders/t1').set({ cid: 'c2', service: 'taxi', status: 0, from: 'x', to: 'y', total: 5, tried: [] });
  await d.doc('orders/f2').set({ cid: 'c3', rid: 'R', service: 'food', status: 0, rstatus: 'ready', from: 'x', to: 'y', total: 5, sub: 4, fee: 1, tried: [], disp: { pid: 'd1', until: now + 60000, srv: 2 } }); });
const self = (u, id) => A(u).doc('orders/' + id).update({ disp: { pid: u, until: now + 30000 }, tried: [] });
const V2LIVE = { mode: 'live', liveOn: true, engine: 'v2' };
await reset(); await W(d => d.doc('config/dispatch').delete());
await t('réglages Dispatch absents : un chauffeur peut toujours se proposer un repas', assertSucceeds(self('d1', 'f1')));
await reset(); await W(d => d.doc('config/dispatch').delete());
await t('réglages Dispatch absents : un restaurant peut toujours envoyer un repas', assertSucceeds(A('R').doc('orders/f1').update({ disp: { pid: 'd2', until: now + 30000 }, tried: [] })));
await reset(); await setMode({ mode: 'sim', engine: 'v2' });
await t('simulation : un chauffeur peut toujours se proposer un repas (comme aujourd’hui)', assertSucceeds(self('d1', 'f1')));
await reset(); await setMode(V2LIVE);
await t('mode réel V2 : un chauffeur ne peut PAS se proposer un repas', assertFails(self('d1', 'f1')));
await t('mode réel V2 : un restaurant ne peut PAS envoyer un repas à un livreur', assertFails(A('R').doc('orders/f1').update({ disp: { pid: 'd2', until: now + 30000 }, tried: [] })));
await t('mode réel V2 : les taxis restent proposés par les téléphones', assertSucceeds(self('d1', 't1')));
await t('mode réel V2 : le chauffeur peut toujours refuser l’offre du serveur', assertSucceeds(A('d1').doc('orders/f2').update({ disp: null, tried: ['d1'] })));
await reset(); await setMode(V2LIVE);
await t('mode réel V2 : le chauffeur choisi par le serveur accepte', assertSucceeds(A('d1').doc('orders/f2').update({ status: 1, pid: 'd1', pname: 'd1', pveh: 0, pav: '', ts: { s1: now } })));
await reset(); await setMode(V2LIVE);
await t('mode réel V2 : un autre chauffeur ne peut pas accepter l’offre du serveur', assertFails(A('d2').doc('orders/f2').update({ status: 1, pid: 'd2', pname: 'd2', pveh: 0, pav: '', ts: { s1: now } })));
await t('mode réel V2 : un téléphone ne peut pas écrire les réglages', assertFails(A('d1').doc('config/dispatch').set({ mode: 'off' })));
await reset(); await setMode({ mode: 'live', liveOn: false, engine: 'v2' });
await t('mode réel coupé (retour arrière) : les téléphones reprennent l’envoi tout de suite', assertSucceeds(self('d1', 'f1')));
await env.cleanup(); console.log(fail ? fail + ' FAIL' : 'dispatch2 règles mode réel OK'); process.exit(fail ? 1 : 0);
