# Smart Dispatch V2 — regroupement de 1 à 5 commandes

Évolution du moteur V1 (`workers/dispatch/engine.js`, gardé tel quel). **Rien n'est actif après la fusion** : le moteur choisi reste V1 et le mode réel reste verrouillé.

## Attribution automatique et V2 : deux choses séparées
- **Attribution automatique** (`workers/dispatch/auto.js`, réglage `auto`) : une commande, un chauffeur, taxi et repas. **Allumée, comme depuis #68, et elle le reste à chaque mise à jour** ; le propriétaire peut l'éteindre (`auto = false`), ce choix est gardé. Ne dépend pas de V2 : elle marche que V2 soit arrêté, en simulation ou verrouillé.
- **V2** (`run2.js`, `mode`) : regroupement des repas. Simulation seulement. Le mode réel demande la variable `DISPATCH_LIVE`, absente du service, et le réglage du propriétaire.
- Les deux réglages sont dans `config/dispatch`, écrits par le serveur (`POST /d/set`) pour le compte propriétaire et scellés (`guard.js`). Le sceau est exigé pour le mode réel V2 ; l'attribution automatique n'en dépend pas, pour ne jamais s'arrêter après une mise à jour.
- Si V2 devient réel un jour, il prend les repas et l'attribution automatique garde les taxis : jamais deux moteurs sur la même commande.
- File `dq/{commande}`, verrou `dlock/{chauffeur}` : lus et écrits par le serveur seulement.

| Fichier | Rôle |
|---|---|
| `workers/dispatch/v2.js` | moteur pur : répartition de toutes les commandes repas, coût, temps, km, qualité |
| `workers/dispatch/run2.js` | serveur : lecture limitée, simulation (`dsim`, `dstat`), mode réel verrouillé |
| `js/offer2.js` | Speed Driver : offre groupée et ajout à la tournée (offres `disp.srv === 2` seulement) |
| `js/dispatch2admin.js` | Speed Admin : réglages (`config/dispatch.v2`) et statistiques |
| `tests/dispatch2.test.mjs`, `tests/dispatch2_rules.test.mjs` | moteur + serveur ; règles Firestore (émulateur, sur GitHub) |
| `tests/sim/` | journées fictives : `node tests/sim/sim.mjs 100,400,1000,5000,10000` ; rapport complet : `node tests/sim/report2.mjs sortie.json` |
| `tests/dispatch2_load.test.mjs` | charge : 5 000 et 10 000 commandes par jour (qualité, calcul borné, argent) |
| `tests/dispatch2_live_rules.test.mjs`, `docs/rules-v29-dispatch-v2.md` | règles proposées pour le mode réel (non publiées) |
| `workers/dispatch/index.js`, `wrangler.toml` | service séparé « speed-dispatch » toutes les minutes (offre gratuite, NON publié) |

## Principe
1. Toutes les commandes ouvertes sont réparties entre tous les chauffeurs : insertion de chaque retrait et livraison à toutes les positions possibles, puis déplacement des commandes tant que le coût total baisse.
2. Aucune distance fixe entre restaurants ou clients. Limites dures : retard par client (`maxDelayMin`), durée du repas dans le sac (`maxBagMin`), capacité du véhicule.
3. Regroupement seulement si le supplément du chauffeur coûte au moins `minSave` % de moins qu'une livraison séparée.
4. L'objectif (90 %) règle l'effort de recherche ; il ne dépasse jamais une limite de qualité.
5. Supplément = max(`minExtra`, `payKm` × km ajoutés + `payMin` × minutes ajoutées). Simulation seulement.

## Calcul et coûts du serveur (offre gratuite)
- Horizon : une commande n'est planifiée que si son repas est prêt dans moins de `horizonMin` minutes (12).
- Budget de calcul par passage (`maxOps`, 12 000 trajets estimés ≈ 3 à 6 ms) : au-delà, les commandes les moins urgentes attendent le passage suivant ; en forte affluence, moins de tournées comparées par commande.
- Index spatial (grille de 2 km), ordre des tournées en cours repris tel quel (`disp.seq`), borne basse avant chaque essai d'insertion.
- Lectures : seulement les repas acceptés par le restaurant (`status == 0`, `service == 'food'`, `rstatus` accepté ou prêt), champs utiles seulement ; passage arrêté si rien n'a changé et qu'aucune décision n'est due (au plus tard toutes les 6 minutes).
- Cloudflare offre gratuite : 10 ms de calcul par passage, partagés aujourd'hui avec les autres tâches de speed-security. Au-delà d'environ 1 000 commandes par jour, publier le service séparé `speed-dispatch` (toutes les minutes, budget divisé par deux) et poser `DISPATCH_SOLO = "1"` sur speed-security.
- Réglage `listFood` (Speed Admin) : en mode réel, masquer la liste des repas sur les téléphones supprime l'essentiel des lectures Firebase (voir rapport).

## Passer en mode réel (après accord du propriétaire)
1. PR finances séparée : le montant dû en espèces doit tenir compte de `stackPct` (voir ci-dessous).
2. Simulation V2 pendant au moins une semaine (Speed Admin › Smart Dispatch).
3. Publier les règles proposées (`docs/rules-v29-dispatch-v2.md`) : seul le serveur propose les repas.
4. `config/dispatch` : `mode: 'live'`, `liveOn: true`, `engine: 'v2'` et variable `DISPATCH_LIVE = "1"` sur le service qui calcule (`speed-dispatch` ou `speed-security`).
   Les taxis et autres services restent envoyés par les téléphones, comme aujourd'hui.
Retour arrière : `liveOn: false` (les téléphones reprennent l'envoi tout de suite) et `mode: 'sim'`.

## Point financier à corriger avant (non modifié ici)
Commande groupée payée en espèces : le chauffeur encaisse toute la livraison. Relevé hebdomadaire et paiement par solde calculent bien la part due à Speed, mais
Speed Driver (`cashState`, `js/app.js`) et Speed Admin › Espèces (`cashData`, `js/admin.js`) ne réclament que la commission.
Le regroupement actuel des téléphones est déjà concerné.
