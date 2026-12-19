# Charge et croissance

Trois sources, à ne pas confondre :
- **Testé** : `tests/load.test.mjs` (100 à 5 000 clients en même temps, vraies règles, émulateur), `tests/auto.test.mjs` (rafale de 200 commandes), `tests/worker_runtime.mjs` (vrai moteur Cloudflare, en local).
- **Estimé** : `docs/charge-modele.py`, tiré de la fréquence GPS et des écoutes du code. Aucune mesure de production.
- **Pas testé** : vrai réseau, vrais téléphones, vraie base à fort trafic.

## Où sont les limites
| Élément | Limite gratuite | Atteinte vers (estimation) |
|---|---|---|
| Lectures Firebase | 50 000 par jour | 25 à 50 commandes par jour selon l'historique |
| Écritures Firebase | 20 000 par jour | 90 commandes par jour (surtout la position GPS) |
| Appels du serveur Cloudflare | 100 000 par jour | plus de 5 000 commandes par jour |
| Calcul du serveur | 10 ms par appel | attribution : 5 à 10 ms, ne dépend pas du nombre de chauffeurs (20 à 300 testés) |

Au-delà du quota Firebase gratuit, la base refuse les demandes jusqu'au lendemain : les applis s'arrêtent. La formule Blaze (paiement à l'usage) supprime cet arrêt. **Elle n'est pas activée par cette version ; c'est une décision du propriétaire.** Voir l'état réel : console Firebase › Firestore › Utilisation.

## Coût Firebase estimé avec Blaze
| Commandes par jour | Après 30 jours | Après 1 an | Après 1 an, avec les allègements |
|---|---|---|---|
| 50 | moins de 1 $ | 1 $ | moins de 1 $ |
| 100 | 1 $ | 2 $ | moins de 1 $ |
| 300 | 5 $ | 13 $ | 3 $ |
| 1 000 | 36 $ | 74 $ | 22 $ |
| 5 000 | 598 $ | 1 248 $ | 351 $ |

Par mois, hors SMS. Prix relevés le 08/12/2026.

## Allègements proposés (pas faits : ils changent ce que les écrans chargent)
1. Speed Admin relit 90 jours de commandes à chaque ouverture : charger 7 jours, le reste à la demande. Premier poste de lecture.
2. Speed Driver et Speed Store relisent tout leur historique : charger 30 jours, le reste à la demande. Pour les chauffeurs, la dette en espèces doit d'abord venir du serveur (`dacct`).
3. Position en course toutes les 8 à 10 s au lieu de 4 à 6 s, le véhicule restant animé entre deux points : environ 35 % d'écritures en moins.

## Paliers
- **Jusqu'à 25 commandes par jour** : formule gratuite suffisante.
- **25 à 300** : Blaze avec une alerte de budget, allègement 1.
- **300 à 1 000** : allègements 2 et 3, Cloudflare payant (5 $ par mois) pour la marge de calcul.
- **Au-delà de 1 000** : archiver les commandes de plus de 90 jours, service d'attribution séparé (prêt, non publié).

## Comptes anonymes
Speed Go crée un compte Firebase anonyme à la première ouverture. Firebase limite la création de comptes par adresse IP (environ 100 par heure), et un opérateur mobile peut partager une adresse entre beaucoup de clients. Une grosse campagne pourrait donc bloquer de nouveaux visiteurs pendant un moment. Désormais ils voient « forte affluence, nouvel essai automatique » et plus jamais de données fictives. La branche `perf/lancement-charge` supprime la cause (visiteur sans compte) et économise le GPS : à relire et à tester après #71, pas réunie ici.
