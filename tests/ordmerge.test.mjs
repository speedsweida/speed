// États d'une commande lus par plusieurs écoutes : un ancien état (réseau lent) ne remplace jamais un état plus récent.
import { mergeLists } from '../js/ordmerge.js'; let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n); };
const o = (status, rstatus) => ({ id: 'a', status, rstatus }), one = (...L) => mergeLists(L)[0];
t('livrée puis ancienne écoute « en route » : reste livrée', one([o(3)], [o(2)]).status === 3 && one([o(2)], [o(3)]).status === 3);
t('annulée puis ancienne écoute « acceptée » : reste annulée', one([o(-1)], [o(1)]).status === -1);
t('« prêt » puis ancienne écoute « en préparation » : reste prêt', one([o(1, 'ready')], [o(1, 'accepted')]).rstatus === 'ready');
t('chauffeur retiré par l’équipe : retour en recherche visible quand toutes les écoutes l’ont reçu', one([o(0)], [o(0)]).status === 0);
t('même état : la dernière lecture gagne (montants, position à jour)', mergeLists([[{ ...o(1), total: 1 }], [{ ...o(1), total: 2 }]])[0].total === 2);
t('écoutes vides ou absentes, filtre', mergeLists([null, undefined, [], [o(1)]], x => x.status !== 1).length === 0);
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
