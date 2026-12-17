// Argent : formule unique (js/money.js) comparée au relevé hebdomadaire, au portefeuille (paiements réels) et à l'ancien calcul. Données fictives.
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { split, cashDue, speedPart, oldGap, rateAt, rateLog, paused } from '../js/money.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)?.slice(0, 400)); };
globalThis.window = globalThis.window || {}; globalThis.document = globalThis.document || { addEventListener() {}, querySelector: () => null };
// les modules de l'appli portent « ?v=__V__ » : Node les charge tels quels
const { initStatements, weekStart } = await import('../js/statements.js');
const ST = (c, rc) => initStatements({ comm: () => c, rcomm: () => rc, lang: () => 'fr', orders: () => [], esc: x => x });
const now = Date.now(), wk = weekStart(now), at = wk + 3600e3, food = x => ({ service: 'food', status: 3, pid: 'd', rid: 'r', sub: 5, fee: 2, total: 7, doneAt: at, ...x }), taxi = x => ({ service: 'taxi', status: 3, pid: 'd', total: 3, doneAt: at, ...x });
const eq = (a, b) => Math.abs(a - b) < 1e-9;
t('exemple du rapport : 15 000 livres, 20 %, commission 15 % → 12 450 à reverser', eq(cashDue(food({ fee: 150, stack: true, stackPct: 20 }), 15, 1), 124.5));
t('commande seule : commission seulement, comme avant', eq(cashDue(food(), 15, 1), .3) && eq(cashDue(food(), 15, 0), .3));
t('avant la date choisie (ou sans date) : ancien montant gardé, aucun ancien solde ne change', eq(cashDue(food({ stack: true, stackPct: 20 }), 15, 0), .3) && eq(cashDue(food({ stack: true, stackPct: 20, doneAt: 5 }), 15, 10), .3));
{ const O = []; for (let i = 0; i < 3000; i++) { const st = i % 2 ? { stack: true, stackPct: 10 + i % 91 } : {}, o = i % 3 ? food({ fee: 1 + i / 37, ...st }) : taxi({ total: 2 + i / 50, tip: i % 4 ? 0 : .5, cdisc: i % 7 ? 0 : .3, ...st }); O.push(o); }
  const oldDrv = o => (o.service === 'food' && o.fee != null ? +o.fee : (+o.total || 0) + (+o.cdisc || 0) - Math.max(0, +o.tip || 0)) * 15 / 100 * (o.stack ? +o.stackPct / 100 : 1), P = o => o.stack ? +o.stackPct / 100 : 1;
  t('chauffeur : avant l’activation, sa dette ne bouge pas (3 000 courses, groupées et codes promo compris) : jamais bloqué par un recalcul', O.every(o => Math.abs(cashDue(o, 15, 0, P(o)) - oldDrv(o)) < .0016) && Math.abs(O.reduce((a, o) => a + cashDue(o, 15, 0, P(o)) - oldDrv(o), 0)) < .5);
  t('après l’activation : même montant pour tous', O.every(o => cashDue(o, 15, 1, P(o)) === cashDue(o, 15, 1))); }
t('écart ancien affiché pour information', eq(oldGap([food({ stack: true, stackPct: 20 }), food(), food({ stack: true, stackPct: 20, paid: 'wallet' })], 15, 0), 1.36), oldGap([food({ stack: true, stackPct: 20 })], 15, 0));
t('annulée, refusée, en cours ou payée par solde : rien à reverser en espèces', [{ status: -1 }, { status: 0 }, { status: 1 }, { status: 2 }, { paid: 'wallet' }].every(x => cashDue(food({ stack: true, stackPct: 20, ...x }), 15, 1) === 0));
t('remboursement du client par Speed : la part du chauffeur et ce qu’il reverse ne changent pas', eq(cashDue(food({ refund: { amt: 7 } }), 15, 1), cashDue(food(), 15, 1)));
t('pourboire : entièrement au chauffeur', eq(split(taxi({ total: 4, tip: 1 }), 15).driver, 3.55) && eq(split(taxi({ total: 4, tip: 1 }), 15).speed, .45));
t('code promo : ancien montant gardé avant la date, formule unique ensuite', eq(cashDue(taxi({ total: 2, cdisc: 1 }), 15, 0), .3) && eq(cashDue(taxi({ total: 2, cdisc: 1 }), 15, 1), .45));
t('code promo : même base partout (prix avant réduction)', eq(split(taxi({ total: 2, cdisc: 1 }), 15).base, 3));
// portefeuille : extrait de la formule réelle du paiement
const W = readFileSync(new URL('../js/wallet.js', import.meta.url), 'utf8'); t('portefeuille (paiements réels) : code inchangé, même formule', /const f = o\.stack \? Math\.min\(1, Math\.max\(0, \(\+o\.stackPct \|\| 50\) \/ 100\)\) : 1, dsh = Math\.round\(\(base - dfee\) \* f\)/.test(W));
let s = 12345; const R = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const bad = [];
for (let i = 0; i < 20000; i++) { const c = Math.round(R() * 40), f = R() < .5, st = R() < .5 ? { stack: true, stackPct: 10 + Math.floor(R() * 91) } : {}, tip = R() < .3 ? Math.round(R() * 100) / 100 : 0, cd = R() < .2 ? Math.round(R() * 100) / 100 : 0, fee = Math.round(R() * 900 + 20) / 100, sub = Math.round(R() * 3000) / 100;
  const o = f ? food({ fee, sub, tip, total: +(sub + fee + tip).toFixed(2), ...st }) : taxi({ total: +(fee + cd + tip).toFixed(2), tip, cdisc: cd, ...st }), x = split(o, c);
  if (Math.round((x.driver + x.speed) * 100) !== Math.round((x.base + x.tip) * 100)) bad.push(['somme', o]);
  const b = Math.round(x.base * 100), w = Math.round((b - Math.round(b * c / 100)) * (o.stack ? Math.min(1, Math.max(0, (+o.stackPct || 50) / 100)) : 1)); if (Math.round((x.driver - x.tip) * 100) !== w) bad.push(['portefeuille', o]);
  if (x.speed < b * c / 10000 - .0051 || x.driver < 0) bad.push(['commission', o, x]); }
t('20 000 courses au hasard : chauffeur + Speed = prix, identique au portefeuille au centime, jamais moins que la commission', !bad.length, bad.slice(0, 2));
// relevé hebdomadaire = somme des montants dus
{ const O = []; for (let i = 0; i < 300; i++) O.push({ id: 'o' + i, ...(i % 3 ? food({ fee: 1 + i / 37, stack: i % 2 === 0, stackPct: 10 + i % 90, paid: i % 5 ? '' : 'wallet' }) : taxi({ total: 2 + i / 50, tip: i % 4 ? 0 : .5, cdisc: i % 7 ? 0 : .3 })), ...(i % 11 ? {} : { status: -1 }) });
  const S = ST(15, 10).compute('d', 'pro', wk, O), due = O.reduce((a, o) => a + cashDue(o, 15, 1), 0); t('relevé du chauffeur = montant réclamé par Speed Admin et Speed Driver (300 courses)', Math.abs(S.cashComm - due) < .011, [S.cashComm, due]);
  t('relevé : net du chauffeur + part Speed = brut', Math.abs(S.net + S.comm - S.gross) < .011); t('recettes de Speed = espèces dues + part des paiements par solde', Math.abs(O.filter(o => o.status === 3).reduce((a, o) => a + speedPart(o, 15, 1), 0) - S.comm) < .011);
  const rs = ST(15, 10).compute('r', 'resto', wk, [food({ id: 'a' }), food({ id: 'b', src: 'store' })]); t('relevé du restaurant : inchangé, aucune commission sur ses commandes par téléphone', eq(rs.comm, .5), rs.comm); }
// suspension en cas d'erreur : les commandes suivantes reviennent à l'ancien calcul, celles déjà comptées ne bougent pas
{ const g = x => food({ fee: 2, stack: true, stackPct: 20, ...x }), O = Array.from({ length: 400 }, (_, i) => g({ fee: 1 + i / 40, doneAt: i * 10 })), amt = P => O.map(o => cashDue(o, 15, P, .2)), A0 = amt({ from: 1000, sw: [] }), A1 = amt({ from: 1000, sw: [2000] }), A2 = amt({ from: 1000, sw: [2000, 3000] }), old = amt(0);
  t('suspendre : aucune commande terminée avant la pause ne change', O.every((o, i) => o.doneAt >= 2000 || A1[i] === A0[i])); t('suspendre : les suivantes reprennent l’ancien montant', O.every((o, i) => o.doneAt < 2000 || A1[i] === old[i]));
  t('reprendre : ni les commandes d’avant, ni celles de la pause ne changent', O.every((o, i) => o.doneAt >= 3000 ? A2[i] === A0[i] : A2[i] === A1[i])); t('état affiché', paused({ from: 1, sw: [2] }) && !paused({ from: 1, sw: [2, 3] }) && !paused({ from: 0, sw: [] })); }
{ // changement de commission : les anciennes dettes gardent leur taux
  const J = 864e5, H = rateLog(undefined, 15, 20, 10 * J), a = taxi({ total: 10, createdAt: 5 * J, doneAt: 5 * J }), b = taxi({ total: 10, createdAt: 11 * J, doneAt: 11 * J });
  t('commission 15 → 20 % : ancienne course toujours à 15 %, nouvelle à 20 %', rateAt(a, 20, H) === 15 && rateAt(b, 20, H) === 20 && eq(cashDue(a, rateAt(a, 20, H), 0), 1.5) && eq(cashDue(b, rateAt(b, 20, H), 0), 2));
  t('sans historique : taux actuel, comme avant', rateAt(a, 15, undefined) === 15 && rateAt(a, 15, [{ at: 0, v: 15 }]) === 15);
  let K = rateLog([{ at: 0, v: 15 }], 15, 1, J); K = rateLog(K, 1, 18, J + 900); t('saisie chiffre par chiffre (1 puis 18) : une seule ligne', K.length === 2 && K[1].v === 18 && K[0].v === 15, K);
  t('retour au taux d’origine pendant la saisie : aucune ligne', rateLog(K, 18, 15, J + 2000).length === 1); const L = rateLog(K, 18, 12, 3 * J); t('deux changements : trois périodes', [J / 2, 2 * J, 4 * J].map(x => rateAt({ createdAt: x }, 12, L)).join() === '15,18,12', L); }
// plus aucune deuxième formule dans les applis
{ const src = ['app', 'admin', 'dispatchadmin', 'fleet', 'statements'].map(f => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n'); t('aucun autre calcul du montant dû en espèces dans les applis', !/ofBase\(o\) \* comm \/ 100 \* stackF|base\(o\) \* C \/ 100/.test(src)); }
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
