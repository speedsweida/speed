# Essais sur de vrais téléphones, dans une version isolée

Les tests automatiques simulent les téléphones dans un navigateur. **Aucun point de cette page n'a encore été vérifié sur un vrai téléphone.**
Elle se fait dans une version d'essai : mêmes applis, autre base, aucune vraie commande, aucun vrai solde.

## 1. Mettre la version d'essai en ligne (gratuit)
Le montage est automatique (`.github/workflows/essai.yml`). Il ne démarre que si une branche `essai/…` est envoyée. Autre site (`final.speed-essai.pages.dev`), autre service (`speed-essai-final`), autre base ; il s'arrête s'il trouve une adresse de production.

**Code d'accès.** Toute page demande le code de l'équipe d'essai. Il n'est écrit nulle part sur GitHub ; le propriétaire le donne à son équipe. Pour le changer : nouvelle empreinte dans `essai/empreinte.txt`.

**A. Démonstration, sans aucune préparation (en ligne).** Chaque téléphone garde ses propres données fictives. Permet d'essayer : clavier, écriture arabe, affichage, carte, GPS du téléphone. Pas les échanges entre deux téléphones, ni les notifications.

**B. Version complète, pour les 19 essais.** À faire une fois par le propriétaire, environ 10 minutes :
1. `console.firebase.google.com` › Ajouter un projet › nom `speed-essai` › sans Google Analytics. Garder la formule gratuite Spark.
2. Authentication › Commencer › activer « Adresse e-mail/Mot de passe » et « Anonyme ». Onglet Users › Add user : une adresse et un mot de passe réservés aux essais. Ce sera le propriétaire d'essai.
3. Firestore Database › Créer une base › région Europe › mode production.
4. Paramètres du projet › Général › Vos applications › icône Web › nom `essai` › copier le bloc `firebaseConfig`.
5. Paramètres du projet › Comptes de service › Générer une nouvelle clé privée. Ne l'envoyer à personne.
6. GitHub › dépôt speed › Settings › Secrets and variables › Actions › New repository secret, trois fois : `ESSAI_FIREBASE_CONFIG` (bloc de l'étape 4), `ESSAI_GCP_SA` (contenu du fichier de l'étape 5), `ESSAI_OWNER_EMAIL` (adresse de l'étape 2).
7. Prévenir Claude : le site, le service et les règles v31 d'essai se mettent en place seuls.

| Appli | Lien (actif après la mise en ligne) |
|---|---|
| Speed Go | `https://final.speed-essai.pages.dev/?app=go` |
| Speed Driver | `https://final.speed-essai.pages.dev/?app=driver` |
| Speed Store | `https://final.speed-essai.pages.dev/?app=store` |
| Speed Fleet | `https://final.speed-essai.pages.dev/?app=fleet` |
| Speed Pro | `https://final.speed-essai.pages.dev/?app=pro` |
| Speed Support | `https://final.speed-essai.pages.dev/support.html` |
| Speed Admin | `https://final.speed-essai.pages.dev/#gestion-be34863c` |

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
| 6 | Le premier chauffeur refuse, le deuxième ne répond pas | Le suivant tout de suite ; après un silence, en 2 min au plus |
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
| 19 | Cloudflare, service d'essai, Metrics, après une heure d'essais | Calcul sous 10 ms, aucune erreur « exceeded » |
| 20 | iPhone : Speed Go et Speed Driver ajoutés à l'écran d'accueil (Safari › Partager), clavier arabe, texte au milieu d'un mot | Le curseur reste en place, le champ n'est jamais caché par le clavier |
| 21 | iPhone : Speed Driver en arrière-plan 10 min pendant une course | Noter si la position s'arrête : limite connue des pages web sur iPhone |
| 22 | Android : économie de batterie activée, écran éteint 20 min, puis une offre | Notification avec son en moins de 10 s |
| 23 | Deux chauffeurs acceptent au même instant | Un seul obtient la course, l'autre lit un message clair |
| 24 | Chauffeur qui termine une course pendant qu'une autre attend | La course en attente lui arrive en moins de 10 s |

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
| E3 | Payer une commande avec le solde Speed, la terminer, noter le solde du chauffeur | La part du chauffeur arrive une seule fois sur son solde |

## 6. Règlement hebdomadaire (version complète seulement, aucun argent réel)
Dans l'essai seulement, le propriétaire d'essai allume Speed Admin › Règlements chauffeurs. Le premier relevé se crée le lundi suivant : commencer ces essais avant un lundi.
| # | Essai | Résultat attendu |
|---|---|---|
| R1 | Le chauffeur saisit un compte Sham Cash fictif dans son profil | Speed Admin l'affiche ; l'équipe ne peut pas le changer |
| R2 | Le lundi, ouvrir les règlements | Un seul relevé par chauffeur, taxi et repas séparés, statut « en vérification » |
| R3 | Approuver avec un employé, confirmer avec un autre et un n° fictif | Le solde baisse une seule fois, le chauffeur est prévenu |
| R4 | Confirmer le même relevé sur deux téléphones en même temps, puis réutiliser le même n° de virement | Un seul paiement passe ; le n° déjà utilisé est refusé |
| R5 | Éteindre l'interrupteur | Plus aucun nouveau relevé ; l'écran du solde redevient comme avant |
| R6 | Sur chaque téléphone (Android Google, Huawei, iPhone) : Speed Admin › Règlements chauffeurs › « Notification d'essai », puis écran verrouillé | La notification apparaît avec son en quelques secondes. Impossible dans la démonstration (pas de serveur) |
| R7 | « PDF d'essai », puis un vrai relevé dans Speed Driver et le relevé financier dans Speed Admin ; l'ouvrir et le partager par WhatsApp | Le fichier s'ouvre, l'arabe est lisible, les pages sont complètes. Possible aussi dans la démonstration |
| R8 | Commande en espèces avec un code payé par Speed, puis une avec un code payé par le restaurant | Le relevé du chauffeur rembourse la réduction ; la 2e apparaît sur la facture du restaurant, pas la 1re |
| R9 | La flotte demande à recevoir l'argent ; le chauffeur accepte dans Speed Driver | Dès la semaine suivante, un seul relevé, versé à la flotte ; le chauffeur le voit |
| R10 | Confirmer un paiement par erreur, demander la correction, essayer de l'approuver avec le même compte, puis avec un autre | Refusé, puis accepté une seule fois ; l'original reste ; le reste dû apparaît dans un relevé « -C » |
| R11 | Couper Internet au moment de « Confirmer : paiement effectué » et de « Approuver la correction » | Message clair ; après le retour du réseau, une seule opération enregistrée |
| R12 | Terminer une course en espèces hors ligne, rallumer le téléphone après le lundi | La commission est dans le relevé suivant, une seule fois |
