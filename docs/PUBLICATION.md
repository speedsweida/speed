# Publication de la version finale (PR #71)

Rien n'est publié tant que le propriétaire ne l'a pas autorisé.

**État après publication, sans rien cocher :** attribution automatique **allumée** (comme aujourd'hui), regroupement V2 **éteint**, nouvelle formule des espèces **éteinte**. Les réglages enregistrés dans `config/dispatch` ne sont ni lus autrement ni réécrits.

## Ordre exact
| # | Étape | Qui | Durée | Pourquoi dans cet ordre |
|---|---|---|---|---|
| 1 | **Sauvegarde** : GitHub › Actions › « Sauvegarde ». Noter la version en ligne (`bb3e379`, soit #67, au 17/12/2026) | propriétaire ou Claude | 5 min | point de retour |
| 2 | **Garder une copie des règles Firebase en ligne** : console Firebase › Firestore › Règles, copier tout le texte dans un fichier. `speedsweida.com/rules.html` indique la version. Plus récente que v29 : s'arrêter | propriétaire | 2 min | point de retour |
| 3 | **Fusionner #71**, heure creuse (matin, hors repas) | après accord écrit | 1 min | une seule fusion, rien d'autre |
| 4 | Le **service** `speed-security` s'installe seul | automatique | 1 à 2 min | il comprend les anciennes applis encore ouvertes |
| 5 | Le **site** (toutes les applis) se publie seul après les tests | automatique | 25 à 40 min | il comprend l'ancien et le nouveau service |
| 6 | **Contrôles** ci-dessous | propriétaire | 15 min | |
| 7 | **Publier les règles v30** : coller `firestore.rules` dans la console Firebase, Publier | propriétaire | 2 min | en dernier : le nouveau site fonctionne avec les anciennes règles, et les règles v30 acceptent les anciennes pages |
| 8 | Plus tard, quand vous le décidez : Speed Admin › Espèces › « Activer le calcul unique » | propriétaire | 1 min | définitif, nouvelles commandes seulement |

## Pourquoi aucune coupure
- Entre 4 et 5, les anciennes applis envoient les mêmes événements ; le nouveau service y répond tout de suite. Une offre déjà envoyée reste valable jusqu'à sa fin.
- Les commandes ouvertes au moment de l'installation sont reprises par le contrôle des oublis (2 min au plus), et les téléphones gardent leur rôle de secours.
- Service arrêté ou injoignable : les téléphones envoient eux-mêmes les commandes (essai `tpanne`).

## Contrôles après publication
1. Un taxi d'essai, Speed Admin fermé : offre en moins de 10 s. 2. Un repas d'essai, 20 min de préparation : offre environ 10 min avant. 3. Speed Admin › Smart Dispatch : case « Attribution automatique » cochée, V2 non réel. 4. Espèces : mêmes montants qu'avant. 5. Cloudflare › speed-security › Metrics : calcul (CPU) sous 10 ms, aucune erreur « exceeded ». 6. Après l'étape 7, avec un compte employé : tarifs visibles, grisés.

## Retour en arrière
| Partie | Comment | Durée |
|---|---|---|
| Attribution seule | Speed Admin › Smart Dispatch, décocher la case : les téléphones reprennent | 1 min |
| Applications (site) | GitHub › Actions › « Revenir à une version précédente », numéro `bb3e379f` | 5 min |
| Serveur | Cloudflare › Workers › speed-security › Deployments › version précédente › Rollback. **Puis** Settings › Triggers : remettre les deux tâches `* * * * *` et `*/2 * * * *` | 3 min |
| Règles Firebase | Console › Règles, recoller la copie de l'étape 2, Publier | 2 min |
| Tout | dans l'ordre : règles, site, serveur | 10 min |

Les commandes en cours ne sont pas touchées : les champs et collections ajoutés (`dm`, `dq`, `dlock`, `commH`) sont ignorés par l'ancienne version. Si la nouvelle formule des espèces a été activée (étape 8), l'ancienne version l'ignore et réaffiche les anciens montants.
