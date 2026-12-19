# Speed Moto Taxi — موتو تاكسي : rapport avant publication

PR #82, branche `service/moto-taxi`, remise à jour le 19/12/2026 sur la version finale #71 (`e6f9d76`), tous les conflits réglés. **Rien n'est fusionné ni publié. Service éteint par défaut.**

## Fonctionnement
| Appli | Ajout |
|---|---|
| Speed Go | Carte « Speed Moto Taxi » sous Repas et Taxi, visible seulement si le service est allumé. Même parcours que le taxi ; 1 passager, casque obligatoire |
| Speed Driver | Offre « موتو تاكسي » aux motos seulement ; même préférence que le taxi |
| Speed Fleet | Filtre Moto Taxi, affiché si la flotte a une moto ; autorisation : celle du taxi |
| Speed Admin | Réglages : marche / arrêt, tarifs, commission, 4 compteurs. Commandes : filtre, attribution manuelle bloquée pour les autres véhicules |
| Speed Support | Commande accompagnée Moto Taxi (le client confirme lui-même) ; service affiché dans la conversation |

- **Réglages** : champ `moto` de `config/tarifs` (`on, tb, tk, min, wm, comm, commH`), propriétaire seulement. Impossible à allumer sans prise en charge, prix au km et commission. Aucun prix n'est proposé d'office.
- **Arrêt** : plus de nouvelle demande ; les courses déjà demandées ou en cours se terminent.
- **Commission** : propre au service, avec historique ; une course garde le taux du moment où elle a été demandée.
- **Communs avec le taxi** : majorations (nuit, zones), minutes d'attente gratuites, numéros de course. Le tarif moto est le même dans toutes les villes ; une ville fermée l'est aussi pour la moto. Dans le règlement hebdomadaire, les courses moto sont comptées avec le taxi, à leur propre commission.
- **Code promo** : un code « taxi » ne s'applique pas à la moto ; « tous » et « Moto Taxi » s'appliquent.

## Coût Firebase
- Aucune écoute ajoutée, aucun document de plus au démarrage : les réglages sont dans un document déjà lu.
- Les demandes de moto ne sont lues que par les chauffeurs à moto, jamais par les voitures.
- Attribution mesurée (3 chauffeurs, base simulée) : taxi 16 lectures et 4 écritures ; moto 16 lectures et 3 écritures.
- Réglages : une écriture par enregistrement, pas une par frappe ; une de plus quand la commission change (journal).

## Tests, sur `3552083` (exécution GitHub 50333241442)
- Règles, serveur et calculs sur l'émulateur Firebase : environ 2 120 vérifications, 0 échec, dont 104 nouvelles pour Moto Taxi.
- Taxi et repas : commission et dette identiques au centime sur 5 000 courses fictives ; prix et écran du taxi identiques avant et après.
- Parcours navigateur `tmoto` : réglage, allumage, commande, offre à la moto alors qu'une voiture est plus proche, course complète, arrêt pendant une course, arrêt formulaire ouvert, Admin, Fleet, Support, trois langues. Réussi aussi sur le site minifié.
- Suite complète du projet : 11 groupes sur 11 réussis (tous les parcours existants, charge jusqu’à 5 000 clients, numéros de commande). Le parcours GPS `tgps` a échoué une fois (délai de 15 s dépassé), puis réussi sans changement de code ; il avait aussi réussi à l’exécution précédente avec la même appli.

**Non vérifié** : vrais téléphones, notifications réelles, échanges entre deux téléphones. L'environnement d'essai en ligne n'a pas encore de projet Firebase (`docs/TESTS-TELEPHONES.md`, partie B) et porte la version #71 : il n'a pas été remplacé.

## Modifié en plus
Un chauffeur validé qui ouvrait l'appli sur un téléphone vidé, encore « en ligne » dans la base, perdait ses activités et son véhicule. Corrigé dans `js/app.js` : la fiche validée est gardée.

## Constaté, non modifié
1. Un chauffeur à moto qualifié « taxi » reçoit aussi les courses de taxi normales, comme aujourd'hui.
2. Sur Android, l'offre de taxi part dans le canal de notification « infos » et non « commandes » (`workers/push/push.js`). L'offre Moto Taxi utilise bien « commandes ».
3. Le véhicule déclaré n'est pas verrouillé par les règles Firebase après validation : l'appli ne permet pas de le changer, une requête fabriquée le pourrait.

## Publication, après accord écrit
1. Réunir cette PR dans #71, relancer tous les tests.
2. Suivre `docs/PUBLICATION.md` ; à l'étape des règles, publier **v32-2026-12-19** à la place de v31.
3. Speed Admin › Réglages : saisir les tarifs et la commission, enregistrer, puis allumer.

**Retour arrière** : le bouton d'arrêt suffit. Retirer le code : annuler la fusion de #82 ; les courses moto terminées restent dans l'historique.
