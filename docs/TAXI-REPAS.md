# Speed — Séparation Taxi / Repas (préférences de travail type Uber Driver)

Branche `driver-service-preferences`, PR #48 (brouillon). Rien n'est publié, aucune donnée réelle n'est modifiée.

## Les 3 niveaux d'autorisation

| Niveau | Où | Qui écrit | Données |
|---|---|---|---|
| 0. Qualifications | fiche du chauffeur | Speed (à la validation) | `pros/{chauffeur}.skills` : un chauffeur validé ne peut plus s'ajouter Taxi ou Repas |
| 1. Speed Admin → flotte | Speed Admin › Flottes | équipe « Chauffeurs » seulement | `fleetperm/{flotte}.svc` : Taxi uniquement / Repas uniquement / les deux |
| 2. Flotte → chauffeur | Speed Fleet › Chauffeurs | propriétaire ou employé « Chauffeurs » | `fdsvc/{chauffeur}` = { fleet, svc } |
| 3. Préférence | Speed Driver, bouton près de « GO » | le chauffeur | `pros/{chauffeur}.pref` (gardée dans le compte : autre téléphone, réouverture) |

Un service est reçu seulement s'il passe les 4 contrôles. Calcul commun : `js/svcperm.js` (applis, serveur, tests).

## Vérifications côté serveur
- Règles Firebase `wsOk(service)` : à l'acceptation d'une mission et quand un chauffeur se propose une mission libre.
- `fleetperm` : jamais écrit par la flotte ni par un chauffeur ; `fdsvc` : jamais écrit par le chauffeur lui-même.
- Préférences et listes publiées (`pos.svc`, `pros.wsvc`) limitées à `taxi` / `food`.
- Smart Dispatch serveur (`workers/dispatch`) : ignore un chauffeur qui ne fait pas ce service.
- Notification de proposition (`workers/push`) : pas envoyée pour un service désactivé ou non autorisé.

## Comportement
- Offre déjà envoyée mais non acceptée pour un service désactivé : rendue automatiquement, sans sonnerie ni notification.
- Les deux services désactivés : plus aucune nouvelle mission (message clair dans le panneau).
- Mission déjà acceptée : jamais interrompue (changement de préférence ou retrait d'autorisation pendant la course).
- Jamais de repas pendant le transport d'un passager ; regroupement des repas conservé.
- Envoi automatique (client, restaurant, chauffeur de secours) et attribution manuelle dans Speed Admin (chauffeur grisé « service désactivé »).
- Speed Fleet : filtres Tous / Taxi / Repas sur l'aperçu, les chauffeurs, les relevés, les comptes et les rapports (affichage seulement, mêmes calculs).

## Compatibilité
- Ancien compte (sans préférence) : il reçoit les mêmes services qu'avant, rien de nouveau n'est accordé.
- Flotte sans choix de Speed : « — à choisir — » dans Speed Admin, droits actuels conservés jusqu'au choix.
- Ancienne version de l'appli chauffeur : l'acceptation reste vérifiée par les règles ; elle ne publie pas de liste, donc les autres applis la traitent comme avant.
- Les APK Speed Driver / Fleet chargent le site : aucune nouvelle APK n'est nécessaire, la fonction arrive avec la mise en ligne du site.

## Tests
- Règles (émulateur Firebase) : 717 OK — dont 38 nouveaux sur Taxi / Repas (taxi seul, repas seul, polyvalent, tout désactivé, changement pendant une offre, révocation par Speed, contournements, ancien compte, mission en cours).
- Moteur de dispatch : 29 OK (7 nouveaux). Calcul des autorisations et notifications : 17 OK (nouveau).
- Applis (Playwright) : `tws` (Speed Driver), `twsf` (Speed Admin + Speed Fleet) + tous les scénarios existants sur GitHub.
- Aucune modification des tarifs, commissions, soldes ni calculs financiers. Pas de conflit avec la PR #41 (vérifié par fusion d'essai).

## Étapes manuelles après accord
1. Fusionner la PR #48 (publication automatique, règles comprises).
2. Dans Speed Admin › Flottes, choisir les services de chaque flotte.
3. Les chauffeurs choisissent leurs services avec le nouveau bouton près de « GO ».
