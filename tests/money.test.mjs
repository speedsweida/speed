// Argent : formule unique (js/money.js) comparée au relevé hebdomadaire, au portefeuille (paiements réels) et à l'ancien calcul. Données fictives.
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { split, cashDue, speedPart, oldGaps, rateAt, rateLog, restoRate, paused } from '../js/money.js';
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
t('Speed Driver : ancienne dette d’une commande groupée inchangée (jamais relevée, donc aucun blocage)', eq(cashDue(food({ fee: 30, stack: true, stackPct: 20 }), 15, 0, 50), .9) && eq(cashDue(food({ fee: 30, stack: true, stackPct: 20, doneAt: 5 }), 15, 10, 50), .9));
t('Speed Driver : après l’activation, même montant que Speed Admin', eq(cashDue(food({ fee: 30, stack: true, stackPct: 20 }), 15, 1, 50), cashDue(food({ fee: 30, stack: true, stackPct: 20 }), 15, 1)));
{ // 5 000 anciennes courses : exactement le calcul d'avant (ofBase × commission × part groupée)
  let s = 7, n = 0; const R = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; for (let i = 0; i < 5000; i++) { const o = (i % 2 ? food : taxi)({ fee: Math.round(R() * 900) / 100, total: Math.round(R() * 2000) / 100, tip: i % 3 ? 0 : 1, cdisc: i % 5 ? 0 : .5, stack: i % 4 === 0, stackPct: i % 8 ? 10 + i % 80 : undefined });
    const b = o.service === 'food' && o.fee != null ? +o.fee : (+o.total || 0) + (+o.cdisc || 0) - Math.max(0, +o.tip || 0), was = Math.max(0, b) * 15 / 100 * (o.stack ? (+o.stackPct || 50) / 100 : 1); if (Math.abs(was - cashDue(o, 15, 0, 50)) > 1e-9) n++; } t('5 000 anciennes courses : dette de Speed Driver identique à avant', n === 0, n); }
{ // changement de commission : les anciennes dettes gardent leur taux
  const J = 864e5, H = rateLog(undefined, 15, 20, 10 * J), a = taxi({ total: 10, createdAt: 5 * J, doneAt: 5 * J }), b = taxi({ total: 10, createdAt: 11 * J, doneAt: 11 * J });
  t('commission 15 → 20 % : ancienne course toujours à 15 %, nouvelle à 20 %', rateAt(a, 20, H) === 15 && rateAt(b, 20, H) === 20 && eq(cashDue(a, rateAt(a, 20, H), 0), 1.5) && eq(cashDue(b, rateAt(b, 20, H), 0), 2));
  t('sans historique : taux actuel, comme avant', rateAt(a, 15, undefined) === 15 && rateAt(a, 15, [{ at: 0, v: 15 }]) === 15);
  let K = rateLog([{ at: 0, v: 15 }], 15, 1, J); K = rateLog(K, 1, 18, J + 900); t('saisie chiffre par chiffre (1 puis 18) : une seule ligne', K.length === 2 && K[1].v === 18 && K[0].v === 15, K);
  t('retour au taux d’origine pendant la saisie : aucune ligne', rateLog(K, 18, 15, J + 2000).length === 1); const L = rateLog(K, 18, 12, 3 * J); t('deux changements : trois périodes', [J / 2, 2 * J, 4 * J].map(x => rateAt({ createdAt: x }, 12, L)).join() === '15,18,12', L); }
t('commande déjà en cours à l’activation de la formule : ancien calcul jusqu’au bout', eq(cashDue(food({ stack: true, stackPct: 20, createdAt: 50, doneAt: 200 }), 15, 100), .3) && eq(cashDue(food({ stack: true, stackPct: 20, createdAt: 150, doneAt: 200 }), 15, 100), 1.66), cashDue(food({ stack: true, stackPct: 20, createdAt: 150, doneAt: 200 }), 15, 100));
{ const G = oldGaps([food({ stack: true, stackPct: 20 }), food(), food({ stack: true, stackPct: 20, paid: 'wallet' }), taxi({ total: 2, cdisc: 1 })], () => 15, 0); t('écarts historiques : seulement les commandes concernées, trois montants côte à côte', G.length === 2 && eq(G[0].adm, .3) && eq(G[0].drv, .06) && eq(G[0].one, 1.66) && eq(G[1].adm, .3) && eq(G[1].drv, .45) && eq(G[1].one, .45), G);
  t('écarts historiques : une commande de la nouvelle formule n’y figure jamais', oldGaps([food({ stack: true, stackPct: 20, createdAt: 9 })], () => 15, { from: 5 }).length === 0); }
{ // commission d'un restaurant modifiée : les anciennes commandes gardent leur taux (propre au restaurant, des restaurants, ou général)
  const J = 864e5, a = food({ createdAt: 5 * J, doneAt: 5 * J }), b = food({ createdAt: 11 * J, doneAt: 11 * J }), R0 = { comm: 12 }, R1 = { comm: 8, commH: rateLog(undefined, 12, 8, 10 * J) };
  t('restaurant 12 → 8 % : ancienne commande à 12 %, nouvelle à 8 %', restoRate(a, R1, { rcomm: 10 }, 15) === 12 && restoRate(b, R1, { rcomm: 10 }, 15) === 8 && restoRate(a, R0, { rcomm: 10 }, 15) === 12);
  const R2 = { comm: null, commH: rateLog(undefined, 12, null, 10 * J) }, R3 = { comm: 9, commH: rateLog(undefined, null, 9, 10 * J) }; t('taux propre supprimé ou ajouté : l’ancienne commande ne bouge pas', restoRate(a, R2, { rcomm: 10 }, 15) === 12 && restoRate(b, R2, { rcomm: 10 }, 15) === 10 && restoRate(a, R3, { rcomm: 10 }, 15) === 10 && restoRate(b, R3, { rcomm: 10 }, 15) === 9);
  const C = { rcomm: 14, rcommH: rateLog(undefined, null, 14, 10 * J), commH: rateLog(undefined, 15, 20, 8 * J) }; t('commission des restaurants puis générale modifiées : chaque commande à son taux', restoRate(a, {}, C, 20) === 15 && restoRate({ createdAt: 9 * J }, {}, C, 20) === 20 && restoRate(b, {}, C, 20) === 14);
  t('sans historique : taux actuel, comme en ligne aujourd’hui', restoRate(a, { comm: '' }, {}, 15) === 15 && restoRate(a, null, { rcomm: 0 }, 15) === 0);
  const { rateFn } = await import('../js/invcalc.js'); const log = [{ k: 'resto', rid: 'r', from: 12, v: 8, at: 10 * J }], f = rateFn('r', { comm: 8 }, { rcomm: 10, comm: 15 }, log); t('même taux que la facture hebdomadaire, avant et après', f(a) === restoRate(a, R1, { rcomm: 10 }, 15) && f(b) === restoRate(b, R1, { rcomm: 10 }, 15)); }
{ // suspendre puis reprendre la formule unique
  const g = x => food({ stack: true, stackPct: 20, createdAt: x, doneAt: x + 50 }), P = { from: 100, sw: [200, 300] }, v = x => cashDue(g(x), 15, P); t('suspension : seulement les commandes créées pendant la suspension reviennent à l’ancien calcul', eq(v(50), .3) && eq(v(150), 1.66) && eq(v(250), .3) && eq(v(350), 1.66), [50, 150, 250, 350].map(v));
  t('créée avant la suspension, terminée après : montant inchangé', eq(cashDue(g(180), 15, { from: 100, sw: [200] }), cashDue(g(180), 15, { from: 100, sw: [] })));
  t('ajouter une suspension ne change aucune commande existante', [10, 120, 199].every(x => cashDue(g(x), 15, { from: 100, sw: [] }) === cashDue(g(x), 15, { from: 100, sw: [200] })) && paused({ from: 1, sw: [2] }) && !paused({ from: 1, sw: [2, 3] }) && !paused({ from: 0, sw: [2] })); }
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
// plus aucune deuxième formule dans les applis
{ const src = ['app', 'admin', 'dispatchadmin', 'fleet', 'statements'].map(f => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n'); t('aucun autre calcul du montant dû en espèces dans les applis', !/ofBase\(o\) \* comm \/ 100 \* stackF|base\(o\) \* C \/ 100/.test(src)); }
// anciens montants : formules exactes de la version publiée le 17/12/2026 (25e6dbd), 5 000 courses tirées au hasard, écart nul dans Speed Admin ET Speed Driver
{ let seed = 5, mx = 0; const R = (a, b) => a + (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * (b - a), r = x => Math.round(x * 100) / 100;
  for (let i = 0; i < 5000; i++) { const food = i % 5 < 3, tip = i % 4 ? 0 : r(R(.1, 3)), fee = r(R(.5, 8)), sub = food ? r(R(1, 40)) : 0, cd = i % 7 ? 0 : r(R(.1, 1)), total = r((food ? sub + fee : R(1, 30)) + tip - cd), stack = food && i % 3 === 0, comm = [8, 12, 15, 17.5][i % 4], o = { service: food ? 'food' : 'taxi', total, tip, cdisc: cd, stack, stackPct: i % 2 ? 40 : undefined, status: 3, pid: 'd', createdAt: 1e12, ...(food ? { fee, sub } : {}) };
    const adm = (food ? fee : total - tip) * comm / 100, drv = (food ? fee : Math.max(0, total + cd - tip)) * comm / 100 * (stack ? (o.stackPct || 50) / 100 : 1); mx = Math.max(mx, Math.abs(cashDue(o, comm, { from: 0, sw: [] }) - adm), Math.abs(cashDue(o, comm, { from: 0, sw: [] }, 50) - drv)); }
  t('5 000 anciennes courses : dettes identiques à la version publiée', mx < 1e-9, mx); }
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
