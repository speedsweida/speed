# Smart Dispatch V2 — regroupement de 1 à 5 commandes

Évolution du moteur V1 (`workers/dispatch/engine.js`). **Rien ne change pour les commandes après la fusion** : le mode réel ne démarre que si on le choisit dans Speed Admin.

| Fichier | Rôle |
|---|---|
| `workers/dispatch/v2.js` | moteur pur : répartition de toutes les commandes repas, coût, temps, km, qualité |
| `workers/dispatch/run2.js` | serveur : lecture limitée, simulation (`dsim`, `dstat`), mode réel |
| `workers/dispatch/live.js` | mode réel : chauffeurs utilisables, refus, taxis de secours, notifications |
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

## Mode réel (envoi automatique par le serveur)
Cause de la correction de décembre 2026 : le serveur ne faisait que simuler ; l'envoi dépendait des téléphones (appli du restaurant, du client ou d'un
chauffeur ouverte à l'écran). Appli fermée ou en veille = aucune offre, d'où l'attribution à la main.

Activer : Speed Admin › Smart Dispatch › Mode « Réel » › Enregistrer › confirmer. **Compte propriétaire seulement** :
le service vérifie le compte (`POST /d/set`), écrit `config/dispatch` et le scelle (HMAC, `CODE_KEY`). Un réglage sans sceau valide n'est jamais
exécuté. Les règles v30 ferment aussi `config/dispatch` aux employés et refusent `liveOn: true` depuis une appli.
Retour arrière : choisir « Simulation » (possible même si le service est en panne) : les téléphones reprennent l'envoi tout de suite.
`DISPATCH_LIVE = "1"` reste dans `workers/security/wrangler.toml` (une variable ajoutée à la main dans Cloudflare est effacée à chaque installation).

**Regroupement séparé** : case « Regroupement des commandes » (`grouping`, éteinte par défaut). Sans elle, une commande = un chauffeur.

- Le serveur attribue les repas ET les taxis. Téléphones : secours seulement (taxi sans offre depuis 90 s, repas 4 min après l'heure d'envoi).
- Recherche immédiate à chaque taxi demandé, refus, ou repas déjà à envoyer (`/push/ev`) ; si un passage est en cours, nouvel essai après 1 à 2 s.
- Filet : passage chaque minute, et un 2e 30 s plus tard s'il reste des commandes (une offre sans réponse expire après 45 s).
- Repas : offre environ `lead` minutes (10) avant que ce soit prêt ; tout de suite si la préparation est plus courte.
- Chauffeurs (`live.js`) : compte validé, en ligne, services autorisés aux 3 niveaux, rayon et « retour maison » respectés, aucun signe depuis 45 min = exclu ;
  silencieux depuis 10 min ou refus récent = dernier recours.
- Silence ou refus : chauffeur suivant ; tous passés : nouveau tour ; personne : nouvelle recherche, rayon élargi jusqu'à 3 fois.
- Concurrence : chaque offre est écrite dans la même écriture que le bail du serveur (`dstat/_v2`) et à condition que la commande n'ait pas changé. Bail
  dépassé, acceptation, annulation, téléphone ou attribution manuelle au même instant : la base refuse l'offre. L'attribution manuelle est une transaction.
- Notification envoyée par le serveur à chaque offre (une par groupe).
- Limites Cloudflare gratuites : 50 requêtes par exécution (budget compté : 44, ou 34 quand d'autres tâches tournent), 10 ms de calcul.
- Rémunération inchangée : part des commandes ajoutées = règle actuelle des applis. Les montants V2 et la réparation de paie demandent `v2.payV2: true` (accord séparé).
- Règles Firebase : v30 (réglages réservés au propriétaire). Le durcissement de `docs/rules-v29-dispatch-v2.md` reste facultatif et empêcherait la reprise par les téléphones.
- Tests : `node tests/dispatch_live.test.mjs`.

## Point financier à corriger avant (non modifié ici)
Commande groupée payée en espèces : le chauffeur encaisse toute la livraison. Relevé hebdomadaire et paiement par solde calculent bien la part due à Speed, mais
Speed Driver (`cashState`, `js/app.js`) et Speed Admin › Espèces (`cashData`, `js/admin.js`) ne réclament que la commission.
Le regroupement actuel des téléphones est déjà concerné.
