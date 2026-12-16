# Publication de la version finale

Rien n'est publié tant que le propriétaire ne l'a pas autorisé. Après la publication, **l'attribution automatique, le regroupement V2 et la formule des espèces sont éteints**.

> **Point de départ.** #68 a été fusionnée dans `main` le 16/12/2026 à 22 h 50. Sa première version de l'attribution automatique est **allumée par défaut**.
> La version finale la remplace par un seul système, éteint par défaut. À sa publication, l'attribution par le serveur s'arrête donc et les téléphones reprennent l'envoi,
> jusqu'à ce que le propriétaire coche la case. Les offres déjà envoyées restent valables jusqu'à leur fin.

## Ordre
1. **Sauvegarde.** GitHub › Actions › « Sauvegarde » (`backup.yml`). Noter le commit en ligne (`126e47c`, soit #68, au 16/12/2026). La branche `retour/avant-68` pointe sur `897d02e`, la version d'avant.
2. **Règles Firebase.** Ouvrir `speedsweida.com/rules.html` et la console Firebase : noter la version en ligne. Garder une copie. Si elle est plus récente que v29, s'arrêter et comparer.
3. **Fusionner la version finale.** GitHub publie alors seul le site et le service `speed-security`, après ses tests. À faire à une heure creuse.
4. **Publier les règles v30**, copiées depuis `firestore.rules`. Elles acceptent les anciennes pages encore ouvertes.
5. **Contrôles** (30 min) : une commande de taxi et une de repas, suivi, messagerie, Speed Admin, page Surveillance.
6. **Finances**, plus tard et séparément : fusionner la branche des finances. Aucun montant dû ne change à la fusion.

Les règles v30 peuvent passer avant ou après le site. Entre les deux, rien ne casse ; seule la protection « propriétaire seulement » attend.

## Trois interrupteurs indépendants
| Interrupteur | Où | Effet | Arrêt |
|---|---|---|---|
| Attribution automatique | Speed Admin › Smart Dispatch, case « Attribution automatique » | Le serveur propose taxis et repas | Décocher : une minute au plus, les téléphones reprennent |
| Regroupement V2 réel | Verrouillé : variable `DISPATCH_LIVE` absente du service | Aucun aujourd'hui | Déjà éteint |
| Formule des espèces | Speed Admin › Espèces (branche finances) | Nouvelles commandes seulement | Définitif : ne l'activer qu'après vérification |

Allumer l'attribution automatique d'abord une heure, aux heures creuses, avec l'équipe présente. Regarder : commandes sans offre, durée de recherche, Cloudflare › Metrics (calcul sous 10 ms), lectures Firebase.

## Retour en arrière
- Attribution : décocher la case.
- Site : GitHub › Actions › « Retour » (`rollback.yml`), version précédente.
- Service `speed-security` : Cloudflare › Deployments › version précédente › Rollback.
- Règles : republier la copie gardée à l'étape 2.
- Les commandes en cours ne sont pas touchées : les nouveaux champs (`dm`) et collections (`dq`, `dlock`) sont ignorés par l'ancienne version.

## Surveillance après publication
La surveillance existante reste active (toutes les 30 min). Pendant 48 h, regarder aussi les erreurs du centre technique et le quota Firebase.
