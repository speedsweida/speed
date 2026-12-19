# Sauvegardes

| Quoi | Quand | Contrôle | Où |
|---|---|---|---|
| Speed, données courantes | chaque nuit | collections exigées, sinon échec | coffre privé (sans coffre : GitHub, chiffrée, comme avant) |
| Speed, **toute** la base et les documents | dimanche | restaurée dans une base isolée, relue champ par champ | coffre privé seulement |
| Speed Teams, toute la base | chaque nuit | restaurée dans une base isolée, relue champ par champ | coffre privé seulement |

Chiffrement AES-256. Le dépôt `speed` est **public** : une sauvegarde complète n'y est jamais rangée, même chiffrée. Sans coffre, elle est testée, jetée, et la tâche échoue exprès.

Les tâches automatiques démarrent quand la version finale est sur `main`.

## Coffre privé gratuit (propriétaire, 10 minutes, sans carte)
1. GitHub › New repository › `speed-coffre` › **Private** › cocher « Add a README ».
2. GitHub › Settings (compte) › Developer settings › Fine-grained tokens › Generate : propriétaire `speedsweida`, **Only select repositories : speed-coffre**, permission **Contents : Read and write**, 1 an.
3. Dépôt `speed` › Settings › Secrets › Actions : `COFFRE_REPO` = `speedsweida/speed-coffre`, `COFFRE_TOKEN` = le jeton.
4. Garder `SPEED_BACKUP_KEY` et `TEAMS_BACKUP_KEY` sur papier, hors de GitHub. **Sans la clé, une sauvegarde est perdue.**

Autre choix : Cloudflare R2 (`R2_BUCKET`, `R2_KEY_ID`, `R2_SECRET`), qui demande une carte.

## Speed Teams
Google Cloud, projet `speed-teams` › Comptes de service › Créer `sauvegarde` › rôles **Cloud Datastore Viewer** et **Firebase Authentication Viewer** seulement › clé JSON › secret `TEAMS_BACKUP_SA`. Puis `TEAMS_BACKUP_KEY` : phrase longue au hasard.

## Droits du robot de Speed
Compte `robot`, droits `backup` (lecture) et ceux de la surveillance. Il ne peut modifier ni commande, ni solde, ni compte (contrôlé par `tests/rules.test.mjs`).

## Restaurer
`scripts/restore_backup.py` (Speed) et `teams/scripts/restore.mjs` (Teams) refusent la vraie base sans accord. Une restauration réelle se fait à deux, après une sauvegarde de l'état présent.
