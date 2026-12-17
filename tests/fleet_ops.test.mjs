// Speed Fleet, côté serveur : un employé sans le droit « Comptes » ne reçoit que la vue de travail de SA flotte, jamais un montant. Base en mémoire.
import { fakeDb } from './sim/fakedb.mjs'; import { fleetOps } from '../workers/fleet/ops.js';
let pass = 0, fail = 0; const t = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const ord = x => ({ fleet: 'F', pid: 'd1', cid: 'client-secret', cname: 'Nom Client', cphone: '0999', status: 3, service: 'food', from: 'shahba', to: 'qanawat', fromPos: { lat: 32.7, lon: 36.5 }, toPos: { lat: 32.8, lon: 36.6 }, km: 4.2, total: 77.77, fee: 11.11, sub: 66.66, tip: 3.33, cdisc: 2.22, paid: 'wallet', stack: true, stackPct: 50, note: 'porte bleue', createdAt: 1000, doneAt: 2000, ...x });
const seed = () => ({ 'fleets/F': { name: 'Flotte F', owner: 'Patron', phone: '0933', code: 'ABC123', status: 'approved', share: 30, shares: { d1: 20 }, hmax: 9, exp: [{ amt: 55.5 }], contracts: { d1: { t: 'rent', v: 88.8 } }, vehicles: [{ id: 'v1', plate: 'P1', model: 'Kia', type: 0, ins: '2027-01-01', price: 999 }] },
  'fleets/G': { name: 'Flotte G', status: 'approved', share: 10, vehicles: [] }, 'fstaff/e': { fleet: 'F', perms: ['drivers'] }, 'fstaff/vide': { fleet: 'F', perms: [] }, 'fstaff/g': { fleet: 'G', perms: ['drivers', 'accounts'] }, 'fstaff/perdu': { fleet: 'Z', perms: ['drivers'] },
  'orders/a': ord({ status: 1 }), 'orders/b': ord(), 'orders/c': ord({ status: -1 }), 'orders/g1': ord({ fleet: 'G' }) });
const ENV = { EMU: '1', API_KEY: 'x', FS_BASE: 'http://fake/v1/projects/p/databases/(default)/documents', PROJECT: 'p' }, D = fakeDb(seed()), call = (who, b) => fleetOps(ENV, { fetch: D.f }, who, b);
const BAD = /77\.77|11\.11|66\.66|3\.33|2\.22|55\.5|88\.8|999|0933|client-secret|Nom Client|porte bleue|ABC123|Patron|wallet|"share|"exp"|contracts|stack|32\.7|36\.5/;
let [s, j] = await call('e', { full: true }); t('employé : toutes les courses de sa flotte, et seulement de la sienne', s === 200 && j.orders.length === 3 && j.orders.every(o => o.fleet === 'F'), j);
t('aucun montant, client, adresse, part, contrat, dépense ni code dans la réponse', !BAD.test(JSON.stringify(j)), j);
t('liste fermée de champs', j.orders.every(o => Object.keys(o).every(k => ['id', 'fleet', 'pid', 'status', 'service', 'from', 'to', 'km', 'createdAt', 'doneAt'].includes(k))) && Object.keys(j.fleet).sort().join() === 'id,name,status,vehicles', j);
t('trajet : seulement pendant la course', j.orders.find(o => o.id === 'a').from === 'shahba' && !j.orders.find(o => o.id === 'b').from);
[s, j] = await call('e', { ids: ['b', 'g1', '../x', 'inconnu'] }); t('mise à jour : courses en cours + demandées ; celle d’une autre flotte jamais renvoyée', s === 200 && j.orders.map(o => o.id).sort().join() === 'a,b', j);
[s, j] = await call('g', { full: true }); t('autre flotte : uniquement ses données', s === 200 && j.fleet.id === 'G' && j.orders.map(o => o.id).join() === 'g1', j);
t('étranger, client, propriétaire d’une autre flotte : refusés', (await call('client-secret', { full: true }))[0] === 403 && (await call('F', { full: true }))[0] === 403);
t('employé sans aucun droit, flotte inexistante : refusés', (await call('vide', { full: true }))[0] === 403 && (await call('perdu', { full: true }))[0] === 403);
D.set('deleted/F', { at: 1 }); t('flotte supprimée par Speed : accès coupé tout de suite', (await call('e', { full: true }))[0] === 403); D.M.delete('deleted/F');
D.upd('fleets/F', { status: 'suspended' }); [s, j] = await call('e', { full: true }); t('flotte suspendue : aucune course', s === 200 && !j.orders.length); D.upd('fleets/F', { status: 'approved' });
D.upd('fstaff/e', { fleet: 'G' }); [s, j] = await call('e', { full: true }); t('employé passé dans une autre flotte : plus rien de l’ancienne', j.orders.every(o => o.fleet === 'G'), j);
D.M.delete('fstaff/e'); t('employé retiré : accès coupé tout de suite', (await call('e', { full: true }))[0] === 403); t('aucune écriture dans la base', D.cnt.w === 0);
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
