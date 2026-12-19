# Publication de la version finale (PR #71)

Rien n'est publié tant que le propriétaire ne l'a pas autorisé. **Une seule PR : #71.** Elle contient #64 à #70, #72, les améliorations utiles de #77 (fermée, branche gardée), #80 et #84 (règlement hebdomadaire des chauffeurs), les corrections utiles de #41 et #65, et ce qui est déjà en ligne : Speed Go (#75), Speed Driver et fin du retrait manuel (#73, #74), repas 10 min avant (#76).

**État après publication, sans rien cocher :** attribution automatique **allumée** (comme aujourd'hui), regroupement V2 **éteint**, nouvelle formule des espèces **éteinte**, règlement hebdomadaire des chauffeurs **éteint**. Le moteur d'attribution (`workers/dispatch/auto.js`) est celui de #76 ; seule différence, demandée par le propriétaire le 19/12/2026 : il lit jusqu'à 3 000 chauffeurs en ligne au lieu de 300, avec les mêmes critères. Infrastructure de lancement (#85 et suite) : `docs/INFRASTRUCTURE.md`. Les réglages enregistrés dans `config/dispatch` ne sont ni lus autrement ni réécrits.

## Avant
- Aucune autre session ne fusionne sur `main`. Si `main` a changé depuis `25e6dbd`, refaire la réunion et tous les tests d'abord. Ne pas fusionner #41, #69, #70, #72, #77, #80 ou #84 : même contenu.
- Ne pas changer de commission entre les étapes 3 et 7.

## Ordre exact
| # | Étape | Qui | Durée |
|---|---|---|---|
| 0a | **Copie des règles en ligne** : console Firebase › Firestore › Règles, tout copier dans un fichier. La version en ligne doit être **v29-2026-12-15** ; sinon s'arrêter | propriétaire | 2 min |
| 0b | **Ouvrir la sauvegarde complète** : publier `docs/regles/v29-sauvegarde.rules` (les règles en ligne + un droit de lecture pour la sauvegarde, rien d'autre ; aucune appli ne change). Puis console › Firestore › Données › `admins` › fiche du Robot › `perms` › ajouter `backup` = true (booléen) | propriétaire, après accord | 5 min |
| 1 | **Sauvegarde complète** : GitHub › Actions › « Sauvegarde Speed » › Run workflow, case « tout » = 1. Elle est chiffrée, gardée 30 jours, puis **restaurée et comparée champ par champ** dans une base isolée, où le rangement et son retour arrière sont répétés. Tout doit être vert et finir par « SAUVEGARDE COMPLÈTE », sans « SAUF ». Noter la version en ligne (`speedsweida.com/v.json`) | Claude, après accord | 5 min |
| 3 | **Fusionner #71**, heure creuse (matin, hors repas) | après accord écrit | 1 min |
| 4 | Le service `speed-security` s'installe seul, puis le site après les tests | automatique | 30 à 40 min |
| 5 | **Contrôles** ci-dessous | propriétaire | 15 min |
| 6 | **Publier les règles v31-2026-12-19** : `speedsweida.com/rules.html`, Copier, console Firebase, Publier. Seulement quand le nouveau site est en ligne | propriétaire | 2 min |
| 7 | `rules.html` affiche v31 en vert ; ouvrir Speed Fleet, Speed Driver et Speed Admin | propriétaire | 5 min |
| 8 | **Le même jour** : refaire l'étape 1 (sauvegarde après les règles), puis Speed Admin, accueil › « Les déplacer à l'abri ». Aucune valeur ne change ; en cas de valeurs différentes, rien n'est effacé et Speed Admin demande | propriétaire | 5 min |
| 9 | Quand vous le décidez : Speed Admin › Espèces › « Activer le calcul unique ». Commandes créées ensuite seulement | propriétaire | 1 min |
| 10 | Quand vous le décidez, séparément : Équipe et accès, donner `setok` (approuver) et `setpay` (confirmer) à deux personnes, puis Speed Admin › Règlements chauffeurs › allumer. Premier relevé le lundi suivant (`docs/REGLEMENTS-CHAUFFEURS.md`) | propriétaire | 5 min |

**Pourquoi les règles passent après le site :** avec v31, un employé de flotte sans le droit « Comptes » ne lit plus les commandes complètes. Le nouveau site passe par le serveur ; l'ancien, non. Le nouveau site fonctionne aussi avec v29 : personne n'est coupé. **Entre les étapes 3 et 6, n'inviter aucun employé de flotte et ne créer aucun code promo payé par un restaurant** (il n'y en a aucun aujourd'hui) : tant que les anciennes règles sont en ligne, elles laissent un employé lire la fiche entière, comme aujourd'hui.

**Aucune attente de 48 h :** dès l'étape 6, les anciennes finances sont fermées aux employés et à l'équipe sans « Finances », même avant l'étape 8. L'équipe « Chauffeurs » sans « Finances » retrouve la liste des flottes après l'étape 8.

## Pourquoi l'attribution ne s'arrête jamais
- Entre 3 et 4, les anciennes applis envoient les mêmes événements ; le nouveau service y répond. Une offre déjà envoyée reste valable jusqu'à sa fin, une course acceptée n'est jamais touchée.
- Les commandes ouvertes sont reprises par le contrôle des oublis (2 min au plus), et les téléphones gardent leur rôle de secours (après 75 s sans offre).

## Contrôles (étape 5)
1. Un taxi d'essai, Speed Admin fermé : offre en moins de 10 s. 2. Un repas, 20 min de préparation : offre environ 10 min avant. 3. Speed Admin › Smart Dispatch : case « Attribution automatique » cochée, V2 non réel. 4. Espèces : mêmes montants qu'avant. 5. Cloudflare › speed-security › Metrics : calcul (CPU) sous 10 ms, aucune erreur « exceeded ».

## Retour en arrière
| Partie | Comment | Durée |
|---|---|---|
| Attribution seule | Speed Admin › Smart Dispatch, décocher : les téléphones reprennent | 1 min |
| Règlement hebdomadaire | Éteindre l'interrupteur dans Speed Admin › Règlements chauffeurs ; les relevés déjà créés restent | 1 min |
| Formule des espèces | Speed Admin › Espèces › « Suspendre pour les prochaines commandes ». Les commandes déjà comptées gardent leur montant | 1 min |
| Règles | **Avant l'étape 8 seulement** : console › Règles, recoller la copie de l'étape 0a (ou `v29-sauvegarde`), Publier. **Après l'étape 8 : garder v31**, l'ancien site fonctionne avec | 2 min |
| Données privées | Speed Admin › Centre technique › « Annuler le rangement des flottes » : les comptes ACTUELS sont recopiés pour l'ancien site, toujours invisibles pour les employés. Les valeurs d'origine restent archivées | 1 min |
| Applications (site) | GitHub › Actions › « Revenir à une version précédente », numéro noté à l'étape 1 (`25e6dbd` ou plus récent) | 5 min |
| Serveur | Cloudflare › Workers › speed-security › Deployments › version précédente › Rollback. **Puis** Settings › Triggers : remettre les deux tâches `* * * * *` et `*/2 * * * *` | 3 min |
| Tout | avant l'étape 8 : règles, site, serveur ; après : données privées, site, serveur (règles v31 gardées) | 10 min |

Les commandes en cours ne sont pas touchées : les champs et collections ajoutés (`dm`, `dq`, `dlock`, `commH`, `rcommH`, `grpSw`, `prosx`, `proswk`, `fleetx`) sont ignorés par l'ancienne version et restent dans la base.

**Limites du retour à l'ancien site après l'étape 8 :** les finances des flottes y sont lisibles mais plus modifiables ; les données privées des chauffeurs (dates des documents, domicile, limite d'espèces personnelle, heures) restent à l'abri et ne s'y affichent plus : la limite générale s'applique. Après l'étape 9, l'ancienne version réaffiche les anciens montants : utiliser la suspension plutôt que le retour.

## Suppression d'une flotte
Comptes (`fleetx`), véhicules et contrats (`fleetarch`), commandes et journal sont conservés ; les accès de la flotte et de ses employés sont coupés dans la même opération. Aucune règle ne permet d'effacer ces archives. La durée légale de conservation reste à décider par le propriétaire.

## Règlement hebdomadaire des chauffeurs
Depuis #74 (déjà en ligne), l'appli annonce un versement tous les 7 jours, mais la version en ligne ne peut pas l'enregistrer. **Avant l'étape 10, ne pas payer un chauffeur sans noter le versement** : son solde resterait affiché et il pourrait être payé deux fois.

## Sauvegarde : droits strictement nécessaires
- Le droit `backup` ne permet que de **lire**, et seulement les collections qu'aucun compte ne pouvait lister (équipe et journal, comptes supprimés, invitations, notifications, empreintes des codes, appels, compteurs, photos des menus). Aucune écriture. Pour le retirer : même fiche, `backup` = false.
- Le fichier est chiffré (AES-256) ; la clé reste chez le propriétaire. Le mot de passe du Robot donne désormais accès à plus de données : le changer en cas de doute.
- Toutes les lectures demandent l'état de la base **au même instant** (`readTime`). Si Firebase le refuse, la sauvegarde avant publication échoue clairement. Vérifié avec un faux serveur, pas encore sur le vrai Firebase : l'étape 1 le montrera (« Instantané : … »).

## Surveillance
La surveillance existante reste active (contrôle automatique et retour automatique du site si une appli ne démarre plus). Entre 3 et 6, elle signale « règles pas à jour » : c'est normal. Pendant 48 h, regarder aussi le quota Firebase.

Connu, hors de cette PR : la suite de nuit (`monitor.yml`) dépasse sa limite de 45 min et s'arrête sans ticket. La surveillance de jour n'est pas touchée.
