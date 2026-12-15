// Coordination PR #41 / Smart Dispatch V2 (branche de vérification, jamais fusionnée) :
// écrit dans firestore.rules la règle proposée srvFood() (docs/rules-v29-dispatch-v2.md) pour faire tourner
// TOUS les tests de confidentialité Fleet de la PR #41 sur les règles combinées.
import { readFileSync, writeFileSync } from 'node:fs';
const R0 = readFileSync('../firestore.rules', 'utf8');
const A1 = "    match /orders/{id} {\n", A2 = "                || (request.resource.data.disp != null && request.resource.data.disp.pid == me() && proOk() && wsOk(resource.data.get('service', ''))\n",
  A3 = "                || (request.resource.data.disp.pid is string && request.resource.data.disp.pid != me() && request.resource.data.disp.until is int\n";
for (const a of [A1, A2, A3]) if (R0.split(a).length !== 2) { console.log('✗ point d’insertion introuvable', a); process.exit(1); }
const NO = "!(resource.data.get('service', '') == 'food' && srvFood()) && ";
writeFileSync('../firestore.rules', R0.replace(A1, A1 + "      function srvFood() { return exists(/databases/$(db)/documents/config/dispatch) && get(/databases/$(db)/documents/config/dispatch).data.get('mode', '') == 'live' && get(/databases/$(db)/documents/config/dispatch).data.get('liveOn', false) == true && get(/databases/$(db)/documents/config/dispatch).data.get('engine', '') == 'v2'; }\n")
  .replace(A2, A2.replace('(request.resource.data.disp != null', '(' + NO + 'request.resource.data.disp != null'))
  .replace(A3, A3.replace('(request.resource.data.disp.pid is string', '(' + NO + 'request.resource.data.disp.pid is string')));
console.log('règles combinées PR #41 + Smart Dispatch V2 écrites');
