# Essais sur de vrais téléphones, dans une version isolée

Les tests automatiques simulent les téléphones dans un navigateur. **Aucun point de cette page n'a encore été vérifié sur un vrai téléphone.**
Elle se fait dans une version d'essai : mêmes applis, autre base, aucune vraie commande, aucun vrai solde.

## 1. Préparer la version d'essai (gratuit, une seule fois)
1. Console Firebase : nouveau projet `speed-essai` (formule Spark, sans carte). Activer Authentication (e-mail et anonyme) et Firestore.
2. Copier `firestore.rules`, remplacer l'identifiant du propriétaire (`ownerUid`) par celui du compte d'essai, publier **dans `speed-essai` seulement**.
3. Cloudflare : deuxième service gratuit `speed-essai` avec le code de `workers/security`, la variable `PROJECT = "speed-essai"`, la clé `GCP_SA` **du projet d'essai** et une nouvelle `CODE_KEY`.
4. Remplir `essai.json`, puis `python3 scripts/build_test.py _essai essai.json`. Le script refuse de construire s'il reste une adresse de production.
5. Déposer `_essai` sur un projet Cloudflare Pages séparé. Un bandeau rouge « ESSAI » s'affiche en bas de chaque écran : s'il n'y est pas, arrêter.

Limite : les notifications quand l'appli est fermée demandent aussi l'envoi Firebase (FCM) du projet d'essai. Les APK publiés sont liés à la production : pour tester un APK, en construire un avec l'adresse d'essai, sans le publier.

## 2. Téléphones
Au moins 2 téléphones chauffeur, 1 client, 1 restaurant. Faire la liste sur Android avec Google, Android Huawei, puis iPhone. Noter le modèle et la version.

## 3. Essais
| # | Essai | Résultat attendu |
|---|---|---|
| 1 | Un seul taxi, aucun repas. Speed Admin fermé | Offre au chauffeur le plus proche en moins de 10 s |
| 2 | Même essai, Speed Driver en arrière-plan, écran verrouillé | Notification avec son ; l'offre est encore valable à l'ouverture |
| 3 | Même essai, appli fermée depuis la liste des applis | Android : notification. iPhone : noter le résultat |
| 4 | Le client ferme Speed Go juste après la commande | Le chauffeur reçoit quand même l'offre |
| 5 | Un seul repas, 20 min de préparation, aucun taxi | Offre environ 10 min avant |
| 6 | Le premier chauffeur refuse, le deuxième ne répond pas | Le suivant tout de suite ; après un silence, 2 min au plus (offre de 60 s comprise) |
| 7 | Aucun chauffeur en ligne, puis un chauffeur se connecte | La course lui arrive sans intervention |
| 8 | Attribution à la main pendant la recherche | Le choix de Speed Admin reste |
| 9 | Chauffeur en livraison, puis demande de taxi | Il ne reçoit pas le taxi |
| 10 | Course acceptée sans bouger | Le client voit le véhicule en moins de 10 s, au bon endroit |
| 11 | Trajet de 2 km, écran verrouillé | Le véhicule avance sans arrêt de plus de 30 s |
| 12 | Mode avion 1 min pendant le trajet | « Signal perdu » chez le client, puis reprise automatique |
| 13 | Localisation coupée, puis rendue | Message clair chez le chauffeur, puis reprise |
| 14 | Écrire en arabe, français et anglais dans chaque messagerie pendant que l'autre répond | Lettres dans l'ordre, clavier toujours ouvert |
| 15 | Correction automatique, copier-coller, photo | Rien de perdu ni de doublé |
| 16 | Annulation par chaque côté | Même statut dans toutes les applis |
| 17 | Réseau limité à 2G ou 3G | Pas de retour à un ancien statut |
| 18 | Mise à jour du site d'essai pendant une course | La course continue |
| 19 | iPhone : Speed Go et Speed Driver ajoutés à l'écran d'accueil (Safari › Partager), clavier arabe, texte au milieu d'un mot | Le curseur reste en place, le champ n'est jamais caché par le clavier |
| 20 | iPhone : Speed Driver en arrière-plan 10 min pendant une course | Noter si la position s'arrête : limite connue des pages web sur iPhone |
| 21 | Android : économie de batterie activée, écran éteint 20 min, puis une offre | Notification avec son en moins de 10 s |
| 22 | Deux chauffeurs acceptent au même instant | Un seul obtient la course, l'autre lit un message clair |
| 23 | Chauffeur qui termine une course pendant qu'une autre attend | La course en attente lui arrive en moins de 10 s |
| 24 | Cloudflare, service d'essai, Metrics, après une heure d'essais | Calcul sous 10 ms, aucune erreur « exceeded » |

Pour chaque échec : heure exacte, numéro de commande, capture d'écran des deux téléphones.
