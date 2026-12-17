# Publication de la version finale

Rien n'est publié tant que le propriétaire ne l'a pas autorisé.

**État après publication, sans rien cocher :** attribution automatique **allumée, comme aujourd'hui** ; regroupement V2 **en simulation seulement, mode réel verrouillé** ; nouvelle formule des espèces **éteinte**.

## Ordre exact
| # | Étape | Qui | Durée |
|---|---|---|---|
| 1 | **Sauvegarde** : GitHub › Actions › « Sauvegarde ». Version en ligne à noter : `bb3e379` (#67, publiée le 17/12 à 1 h 25) | Claude, après accord | 5 min |
| 2 | **Copie des règles en ligne** : console Firebase › Firestore › Règles, tout copier dans un fichier. `speedsweida.com/rules.html` doit dire v29 ; sinon s'arrêter | propriétaire | 2 min |
| 3 | **Fusionner #70**, à une heure creuse | accord écrit | 1 min |
| 4 | Le service `speed-security` s'installe seul, puis le site après les tests | automatique | 30 à 40 min |
| 5 | **Contrôles** ci-dessous | propriétaire | 15 min |
| 6 | **Publier les règles v30**, seulement quand le nouveau site est en ligne : `speedsweida.com/rules.html`, Copier, Ouvrir la console, Publier | accord séparé | 2 min |
| 7 | Vérifier que `rules.html` affiche v30 en vert, puis un employé de flotte et le propriétaire ouvrent Speed Fleet | propriétaire | 5 min |
| 8 | Plus tard : fusionner #72 (finances). Aucun montant ne change à la fusion | accord séparé | 1 min |
| 9 | Plus tard encore : Speed Admin › Espèces › « Activer le calcul unique » | propriétaire | 1 min |

**Pourquoi les règles passent après le site :** v30 interdit à un employé de flotte sans le droit « Comptes » de lire directement les commandes et les finances. Le nouveau site passe par le serveur ; l'ancien, non. Publier v30 avant lui laisserait ces employés devant un écran vide. Dans l'ordre ci-dessus, personne n'est coupé. Un onglet Speed Fleet ouvert depuis la veille se recharge à la prochaine ouverture.

## Attribution automatique : aucun paramètre à convertir
- Même réglage qu'en production (`config/dispatch.auto`), même sens : absent ou vrai = allumée, faux = éteinte. La publication ne l'écrit pas.
- Une offre envoyée par la version en ligne reste valable jusqu'à sa fin ; la nouvelle version prend ensuite la suite sans reproposer le même chauffeur. Une course acceptée n'est jamais touchée.
- Pendant l'installation, les téléphones gardent leur rôle de secours.

## Contrôles après l'étape 4
1. Un taxi, Speed Admin fermé : offre en moins de 10 s. 2. Un repas, 20 min de préparation : offre environ 10 min avant. 3. Speed Admin › Smart Dispatch : case cochée, V2 non réel. 4. Espèces : mêmes montants qu'avant. 5. Cloudflare › speed-security › Metrics : calcul sous 10 ms, aucune erreur « exceeded ».

## Retour en arrière
| Partie | Comment |
|---|---|
| Attribution seule | Speed Admin › Smart Dispatch, décocher : les téléphones reprennent en une minute |
| Règles | **en premier** si l'on revient à l'ancien site : recoller la copie de l'étape 2, Publier |
| Site | GitHub › Actions › « Revenir à une version précédente », `bb3e379` |
| Service | Cloudflare › speed-security › Deployments › version précédente › Rollback, **puis** Settings › Triggers : les deux tâches `* * * * *` et `*/2 * * * *` |
| Formule des espèces | Speed Admin › Espèces › « Suspendre pour les prochaines commandes ». Les commandes déjà comptées gardent leur montant |

Les nouveaux champs et collections (`dm`, `dlock`, `grpSw`, `commH`) sont ignorés par l'ancienne version. Après activation de la formule des espèces, ne pas revenir au site d'avant #72 : utiliser la suspension, sinon l'ancien calcul s'applique à l'affichage de toutes les commandes.

## Surveillance
La surveillance existante reste active. Pendant 48 h, regarder aussi le quota Firebase et le centre technique.
