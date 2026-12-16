// Demande affichée dans Speed Driver (js/demand.js) : uniquement des commandes réelles, taxi et repas séparés.
import { readFileSync, writeFileSync, mkdtempSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path'; import { pathToFileURL } from 'url';
const dir = mkdtempSync(join(tmpdir(), 'dem')); for (const f of ['demand.js', 'svcperm.js']) writeFileSync(join(dir, f.replace('.js', '.mjs')), readFileSync(new URL('../js/' + f, import.meta.url), 'utf8').replace(/\.js\?v=__V__/g, '.mjs'));
const { waits, forecast, foodDue, waiting } = await import(pathToFileURL(join(dir, 'demand.mjs')));
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x)); };
const N = 1766000000000, tx = x => ({ service: 'taxi', status: 0, cid: 'c', createdAt: N - 60e3, ...x }), fd = x => ({ service: 'food', rid: 'r', rstatus: 'accepted', prep: 25, prepAt: N, status: 0, cid: 'c', createdAt: N - 60e3, ...x });
let w = waits([tx()], { now: N }); t('une seule commande de taxi : taxi 1, repas 0, pas de forte demande', w.taxi === 1 && w.food === 0 && !w.busy.length, w);
w = waits([tx(), tx(), tx()], { now: N }); t('3 taxis : forte demande Taxi seulement', w.busy.join() === 'taxi', w);
w = waits([tx(), tx(), fd({ rstatus: 'ready' })], { now: N }); t('2 taxis + 1 repas : jamais additionnés en « forte demande »', !w.busy.length && w.total === 3, w);
t('commande acceptée, annulée, ancienne ou de soi-même : non comptée', waits([tx({ status: 1, pid: 'x' }), tx({ status: -1 }), tx({ createdAt: N - 5 * 3600e3 }), tx({ cid: 'moi' })], { now: N, uid: 'moi' }).total === 0);
t('commande trop loin : non comptée', waits([tx()], { now: N, near: () => false }).total === 0);
t('service que le chauffeur ne fait pas : non affiché', waits([tx(), fd({ rstatus: 'ready' })], { now: N, svc: ['food'] }).taxi === 0);
t('repas prêt dans 25 min : pas encore « en attente »', !waiting(fd(), N) && !foodDue(fd(), N)); t('repas à 10 min de la fin, ou prêt : en attente', foodDue(fd(), N + 15 * 60e3, 10) && foodDue(fd({ rstatus: 'ready' }), N)); t('repas non accepté par le restaurant : non compté', !waiting(fd({ rstatus: 'new' }), N));
t('course programmée dans 2 h : non comptée', !waiting(tx({ sched: N + 7200e3 }), N));
t('aucune donnée, anciens compteurs mélangés ou moins de 20 commandes : aucune prévision', forecast(null, 'taxi', N) === null && forecast({ h12: 500 }, 'taxi', N) === null && forecast({ t12: 19 }, 'taxi', N) === null);
const D = { t12: 18, t13: 4, f20: 30 }, F = forecast(D, 'taxi', N); t('heures fortes : taxi et repas ne se mélangent pas', F.find(b => b.h === 12).peak && !F.find(b => b.h === 13).peak && !F.find(b => b.h === 20).n && forecast(D, 'food', N).find(b => b.h === 20).peak, F);
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
