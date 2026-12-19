# Speed Teams — rapport technique

Application interne (équipe, partenaires, documents, rapports, missions, dépenses, messages). **État : version d'essai. Rien n'est fusionné, aucune règle Firebase de production n'est modifiée.**

## 1. Analyse de l'existant
| Sujet | Constat | Choix pour Speed Teams |
|---|---|---|
| Code | Sept applis dans un même site (`js/app.js`), sans bibliothèque | Site **séparé** dans `teams/` : aucun fichier des sept applis n'est modifié |
| Comptes | Firebase Authentication, propriétaire fixé par son identifiant | Même connexion, même propriétaire ; fiches d'équipe dans `tmUsers` |
| Rôles `staff` (Store), `fstaff` (Fleet), `admins` | Réservés aux commandes, flottes et Speed Admin | Non réutilisés : un employé Teams n'obtient aucun accès aux commandes ni aux soldes |
| Contrats électroniques | Système complet (`js/ctrcore.js`), serveur seul autorisé à signer et activer | **Aucun système parallèle** : lecture de l'étape du dossier seulement |
| Firebase Storage | Non utilisé ; demande aujourd'hui la formule payante | Documents rangés par morceaux dans Firestore (8 Mo par fichier) |
| PDF arabe, polices, logo | `js/ctrfont.js`, `fonts/`, `icons/` | Réutilisés tels quels |
| PR en cours | #71 (version candidate), #82 (Moto Taxi), #77, #65, #41 modifient `firestore.rules` | Règles Teams dans un fichier à part, réunies par script ; testées avec `main`, #71 et #82 |

## 2. Architecture
- `teams/js/` : `app` (connexion, menu), `core` (droits, formulaires, brouillons, journal), `db` (Firestore ou démonstration), `logic` (règles métier pures), `files`, `pdf`, `xlsx`, un fichier `p-…` par écran, chargé à la demande.
- Données : collections `tmUsers`, `tmPriv`, `tmDay`, `tmAct`, `tmPartners`, `tmKeys`, `tmFiles`, `tmExp`, `tmReports`, `tmTasks`, `tmGoals`, `tmGoalP`, `tmConv`, `tmNotif`, `tmEv`, `tmConf`, `tmAudit`.
- Règles : `teams/rules/teams.rules`. `teams/scripts/rules.py` les réunit aux règles Speed dans un **nouveau** fichier.
- Aucun index composite à créer : toute requête qui en demanderait un est refusée par `db.js`.

### Écrans simples et affichage
- Employé : quatre gros boutons (visite, missions, dépense, fin de journée). Une visite = lieu, résultat, enregistrer ; un lieu inconnu crée son dossier. « Fin de journée » arrête les heures et envoie le rapport.
- Direction : donner une mission, ajouter un employé, « à valider » (rapports et dépenses), équipe du jour. Le reste est dans « Plus », rien n'est supprimé.
- Jour, nuit ou automatique (`js/theme.js`, choix gardé sur l'appareil). Même site dans le navigateur ou installé (PWA).

## 3. Droits (contrôlés par le serveur)
- **Propriétaire** : tout, sauf les messages privés dont il ne fait pas partie. Seul à pouvoir nommer un directeur et effacer définitivement un document archivé.
- **Directeur** : tout sauf journal et réglages par défaut ; ne donne pas un droit qu'il n'a pas ; ne valide ni son rapport ni ses dépenses.
- **Employé** : ses données, ses dossiers, ses missions. 17 droits réglables un par un.
- **Journal** : chaque opération sensible doit écrire sa ligne dans le même envoi, sinon elle est refusée. Personne ne peut modifier ni effacer une ligne, propriétaire compris.

## 4. Lien avec les comptes Speed
Recherche par téléphone ou nom dans `restos`, `pros`, `fleets`, avec les droits Speed Admin de la personne. Speed Teams **lit** l'état du compte et l'étape du contrat, n'écrit jamais dans ces fiches. « Partenaire actif » par ce lien seulement si Speed Admin a validé le compte ; l'état est rafraîchi à la demande. Une personne sans droits Speed Admin ne voit que le nom et l'état copiés dans le dossier.

## 5. Version d'essai
Adresse : `https://teams.speed-essai.pages.dev` (code d'accès donné au propriétaire). Mise en ligne par la branche `essai/teams`, après réussite des tests.

**A. Aujourd'hui : démonstration.** Toutes les fonctions marchent, avec des données fictives gardées sur chaque appareil. Deux téléphones ne partagent rien.

**B. Vraie base partagée : projet Firebase `speed-teams`**, séparé du projet Speed. Un seul secret GitHub, `TEAMS_ESSAI_SA` (clé du compte de service), ajouté par le propriétaire. Le workflow lit la configuration Web, fixe le propriétaire (le seul compte existant au premier passage), publie les règles dans ce projet, contrôle la protection et la synchronisation avec des comptes provisoires effacés ensuite, puis met l'essai à jour. La clé du projet Speed est refusée.

- Règles de ce projet : bloc Teams seul, tout le reste est fermé (`rules.py seul`).
- Dans ce mode, la partie 4 (lien avec les comptes Speed) est masquée.
- Les mots « essai » et le code d'accès restent jusqu'à l'accord du propriétaire.

## 6. Consommation Firebase
- Une seule écoute permanente : ses propres alertes non lues, coupée quand l'écran est caché. La messagerie n'écoute que la conversation ouverte.
- 1 fiche par employé et par jour pour les statistiques, au lieu de relire toutes les activités.
- Tableau de bord, période précédente comprise : environ 14 lectures par employé sur 7 jours, 60 sur 30 jours. À 100 employés, une vue de 30 jours coûte environ 6 000 lectures, sur les 50 000 gratuites par jour que partagent les applis du même projet. À surveiller au-delà de 30 employés.
- Documents : 1 Go gratuit au total pour toute la base. Photos réduites avant l'envoi.

## 7. Limites connues
- Rappels et alertes : quand l'application est ouverte ou en arrière-plan. Les notifications **application fermée** demandent le service serveur et un vrai projet Firebase : non faites.
- Heures, visites et compteurs sont déclarés par l'employé ; la direction les vérifie dans le détail de sa journée.
- Word et Excel : aperçu du texte et du premier tableau. Anciens formats .doc et .xls : téléchargement seulement.
- Taux de l'euro : saisi à la main dans Paramètres.
- La recherche de l'équipe se fait sur les 60 premiers débuts de mots de chaque fiche.
- Non vérifié : vrais téléphones, règles réunies dans un vrai projet Firebase (l'émulateur ne contrôle pas la limite de taille compilée).

## 8. Version officielle (autorisée par le propriétaire le 19/12/2026)
- Site : projet Cloudflare Pages `speed-teams` (`speed-teams.pages.dev`, puis `teams.speedsweida.com`), publié par la branche `teams/officiel` après tous les tests. Rien n'est fusionné dans `main`.
- Base : projet Firebase `speed-teams`. Les données saisies pendant l'essai sont les mêmes.
- DNS à créer une fois par le propriétaire : CNAME `teams` vers `speed-teams.pages.dev`, proxy activé (le jeton GitHub n'a pas accès aux DNS).
- Android : `teams/android`, `com.speedsweida.teams`, même clé de signature que les autres applis, téléchargeable à `/apk/SpeedTeams.apk`. Elle ouvre `teams.speedsweida.com` en plein écran dans le navigateur du téléphone.
- Retour arrière : Cloudflare › speed-teams › Deployments › version précédente › Rollback.
- Sauvegarde : Paramètres › Sauvegarde (propriétaire) ; restauration : `teams/scripts/restore.mjs`.
