# Smart Dispatch V2 — regroupement de 1 à 5 commandes

Évolution du moteur V1 (`workers/dispatch/engine.js`, gardé tel quel). **Rien n'est actif après la fusion** : le moteur choisi reste V1 et le mode réel reste verrouillé.

| Fichier | Rôle |
|---|---|
| `workers/dispatch/v2.js` | moteur pur : répartition de toutes les commandes repas, coût, temps, km, qualité |
| `workers/dispatch/run2.js` | serveur : lecture limitée, simulation (`dsim`, `dstat`), mode réel verrouillé |
| `js/offer2.js` | Speed Driver : offre groupée et ajout à la tournée (offres `disp.srv === 2` seulement) |
| `js/dispatch2admin.js` | Speed Admin : réglages (`config/dispatch.v2`) et statistiques |
| `tests/dispatch2.test.mjs`, `tests/dispatch2_rules.test.mjs` | moteur + serveur ; règles Firestore (émulateur, sur GitHub) |
| `tests/sim/` | journées fictives : `node tests/sim/sim.mjs 100,400,1000,5000` |

## Principe
1. Toutes les commandes ouvertes sont réparties entre tous les chauffeurs : insertion de chaque retrait et livraison à toutes les positions possibles, puis déplacement des commandes tant que le coût total baisse.
2. Aucune distance fixe entre restaurants ou clients. Limites dures : retard par client (`maxDelayMin`), durée du repas dans le sac (`maxBagMin`), capacité du véhicule.
3. Regroupement seulement si le supplément du chauffeur coûte au moins `minSave` % de moins qu'une livraison séparée.
4. L'objectif (90 %) règle l'effort de recherche ; il ne dépasse jamais une limite de qualité.
5. Supplément = max(`minExtra`, `payKm` × km ajoutés + `payMin` × minutes ajoutées). Simulation seulement.

## Passer en mode réel (après accord du propriétaire)
1. PR finances séparée : le montant dû en espèces doit tenir compte de `stackPct` (voir ci-dessous).
2. Simulation V2 pendant au moins une semaine (Speed Admin › Smart Dispatch).
3. `config/dispatch` : `mode: 'live'`, `liveOn: true`, `engine: 'v2'` et variable `DISPATCH_LIVE = "1"` sur le service `speed-security`.
   Les taxis et autres services restent envoyés par les téléphones, comme aujourd'hui.
Retour arrière : `liveOn: false` (les téléphones reprennent l'envoi tout de suite) et `mode: 'sim'`.

## Point financier à corriger avant (non modifié ici)
Commande groupée payée en espèces : le chauffeur encaisse toute la livraison. Relevé hebdomadaire et paiement par solde calculent bien la part due à Speed, mais
Speed Driver (`cashState`, `js/app.js`) et Speed Admin › Espèces (`cashData`, `js/admin.js`) ne réclament que la commission.
Le regroupement actuel des téléphones est déjà concerné.
