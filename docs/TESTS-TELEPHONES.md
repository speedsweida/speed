# Essais sur de vrais téléphones, dans une version isolée

Les tests automatiques simulent les téléphones dans un navigateur. **Aucun point de cette page n'a encore été vérifié sur un vrai téléphone.**
Elle se fait dans une version d'essai : mêmes applis, autre base, aucune vraie commande, aucun vrai solde.

## 1. Mettre la version d'essai en ligne (gratuit)
Le montage est automatique (`.github/workflows/essai.yml`). Il ne démarre que si une branche `essai/…` est envoyée. Autre site (`speed-essai-unique.pages.dev`), autre service (`speed-essai`), autre base ; il s'arrête s'il trouve une adresse de production.

**A. Démonstration, sans aucune préparation.** Chaque téléphone garde ses propres données fictives. Permet d'essayer : clavier, écriture arabe, affichage, carte, GPS du téléphone. Pas les échanges entre deux téléphones, ni les notifications. Essais possibles : 14 (écriture seulement), 15, 19 (clavier), plus la carte, le GPS et l'affichage de chaque appli.

**B. Version complète, pour les 24 essais.** À faire une fois par le propriétaire, environ 10 minutes :
1. `console.firebase.google.com` › Ajouter un projet › nom `speed-essai` › sans Google Analytics. Garder la formule gratuite Spark.
2. Authentication › Commencer › activer « Adresse e-mail/Mot de passe » et « Anonyme ». Onglet Users › Add user : une adresse et un mot de passe réservés aux essais. Ce sera le propriétaire d'essai.
3. Firestore Database › Créer une base › région Europe › mode production.
4. Paramètres du projet › Général › Vos applications › icône Web › nom `essai` › copier le bloc `firebaseConfig`.
5. Paramètres du projet › Comptes de service › Générer une nouvelle clé privée. Ne l'envoyer à personne.
6. GitHub › dépôt speed › Settings › Secrets and variables › Actions › New repository secret, trois fois : `ESSAI_FIREBASE_CONFIG` (bloc de l'étape 4), `ESSAI_GCP_SA` (contenu du fichier de l'étape 5), `ESSAI_OWNER_EMAIL` (adresse de l'étape 2).
7. Prévenir Claude : le site, le service et les règles v30 d'essai se mettent en place seuls.

| Appli | Lien (actif après la mise en ligne) |
|---|---|
| Speed Go | `https://speed-essai-unique.pages.dev/?app=go` |
| Speed Driver | `https://speed-essai-unique.pages.dev/?app=driver` |
| Speed Store | `https://speed-essai-unique.pages.dev/?app=store` |
| Speed Fleet | `https://speed-essai-unique.pages.dev/?app=fleet` |
| Speed Pro | `https://speed-essai-unique.pages.dev/?app=pro` |
| Speed Support | `https://speed-essai-unique.pages.dev/support.html` |
| Speed Admin | `https://speed-essai-unique.pages.dev/#gestion-be34863c` |

**Code d'accès :** chaque page le demande une fois par appareil (valable 30 jours). Il n'est pas écrit dans GitHub ; le propriétaire l'a reçu de Claude, avec le mot de passe de Speed Admin pour la démonstration.

**Bandeau rouge « ESSAI » en bas de chaque écran : s'il n'y est pas, arrêter.** Ouvrir dans Chrome (Android, Huawei) ou Safari (iPhone), puis « Ajouter à l'écran d'accueil » et accepter position et notifications.

Comptes : s'inscrire dans chaque appli avec une adresse différente, puis valider restaurant, chauffeurs et flotte dans Speed Admin avec le compte propriétaire d'essai.

Limites : les APK publiés sont liés à la production ; ces essais portent sur les applis web installées. Les e-mails de confirmation ne partent pas de la version d'essai.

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

## 4. Speed Fleet (confidentialité)
| # | Essai | Résultat attendu |
|---|---|---|
| F1 | Employé avec le droit « Chauffeurs » seulement | Il voit chauffeurs, courses et véhicules, **aucun montant** |
| F2 | Lui retirer son droit pendant qu'il est connecté | Il perd l'accès en une minute au plus |
| F3 | Deux flottes, chacune sur son téléphone | Aucune course, aucun chauffeur ni montant de l'autre |

## 5. Espèces (version complète seulement)
| # | Essai | Résultat attendu |
|---|---|---|
| E1 | Noter la dette d'un chauffeur, puis changer la commission | La dette ne change pas ; la commande suivante prend le nouveau taux |
| E2 | Activer le calcul unique, faire une commande groupée, puis le suspendre | Les montants déjà comptés ne bougent pas ; la commande suivante suit l'ancien calcul |
