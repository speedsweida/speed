# Lancement : Blaze une semaine avant, puis les vrais essais

Rien n'est payé ni activé aujourd'hui. Tout ce qui suit est prêt ; chaque étape dit qui la fait.

## Maintenant, gratuit (J-30 à J-8)
| Qui | Quoi |
|---|---|
| Propriétaire | Dépôt privé pour les sauvegardes : `docs/SAUVEGARDE.md`, 10 minutes |
| Propriétaire | Firebase des applis Android : console Firebase › Paramètres du projet › Vos applications › Ajouter Android, une fois par appli (`com.speedsweida.*`), télécharger `google-services.json`, coller son contenu dans le secret GitHub `GOOGLE_SERVICES_JSON`. Sans lui, les APK ne reçoivent aucune notification application fermée |
| Propriétaire | Huawei (facultatif) : AppGallery Connect, secrets `AGCONNECT_SERVICES_JSON` et ceux de `workers/push` |
| Propriétaire + équipe | Vrais téléphones : `docs/TESTS-TELEPHONES.md` |

## J-7 : activer Blaze sur Speed
`docs/INFRASTRUCTURE.md`, « Activer Blaze ». Carte saisie par le propriétaire seul. Budget 100 €, alertes 50, 80, 100 %. Google prévient, mais **ne coupe pas** au budget : le frein est `CONSO`.

## J-7 : créer le projet d'essai de charge (15 minutes)
1. `console.firebase.google.com` › Ajouter un projet › nom **speed-charge** › sans Google Analytics.
2. En bas à gauche › Upgrade › Blaze, même compte de facturation. Budget : **10 €**, alertes 50, 80, 100 %.
3. Firestore Database › Créer › mode production › **même région que le projet Speed** (Speed › Firestore › Paramètres) : une autre région fausserait les temps de réponse.
4. Authentication › Commencer › activer E-mail/Mot de passe.
5. Google Cloud, projet speed-charge › IAM › Comptes de service › Créer `charge` › rôles **Cloud Datastore User**, **Firebase Rules Admin**, **Firebase Authentication Admin** › Clés › Ajouter une clé JSON.
6. Firebase › Paramètres du projet › Général › ajouter une application Web › copier `apiKey`.
7. GitHub › speedsweida/speed › Settings › Secrets and variables › Actions : `CHARGE_GCP_SA` = tout le fichier JSON ; `CHARGE_WEB_KEY` = apiKey. Supprimer le fichier du téléphone ou de l'ordinateur. Ne jamais l'envoyer dans une discussion.

## J-6 : essais réels, dans cet ordre
`Actions › Charge réelle (base d'essai)`. Un essai à la fois ; passer au suivant seulement si tout est vert.

| Essai | Arrivée en même temps | Présents en continu | Minutes | Commandes par minute |
|---|---|---|---|---|
| 1 | 1 000 | 1 000 | 15 | 60 |
| 2 | 5 000 | 5 000 | 15 | 100 |
| 3 | 10 000 | 10 000 | 15 | 200 |

**Réussi si :** aucune commande perdue ni doublée, argent exact au centime, moins de 0,5 % d'erreurs, commande envoyée en moins de 3 s pour 95 % des personnes, catalogue en moins de 2 s.

**Budget :** dépense cumulée notée dans la base d'essai (`charge/budget`), calculée au tarif le plus cher, sans compter le gratuit et avec 15 % de marge. Arrêt propre à 10 €, refus de repartir à 9,50 €. Le code n'accepte jamais plus de 10 €. La facture Google arrive quelques heures plus tard : la vérifier après chaque essai.

**Limite de l'essai :** les milliers de téléphones sont simulés depuis quelques machines GitHub. Il mesure la base, les règles, l'attribution et l'argent ; pas le réseau mobile syrien ni la batterie.

## J-5 : e-mails
Aujourd'hui OVH : 200 par heure. Le code accepte un service professionnel en plus, avec OVH en secours automatique. Rien à publier : secrets Cloudflare de `speed-security` : `SMTP2_HOST`, `SMTP2_PORT` (465), `SMTP2_USER`, `SMTP2_PASS`, `MAIL_HOUR` (5000).
1. Choisir le service (comparaison dans le rapport) et **demander par écrit : « mes destinataires sont en Syrie, acceptez-vous ? »** avant de payer.
2. Ajouter chez OVH les lignes DNS (SPF, DKIM) données par le service. Garder celles d'OVH.
3. Essai : 20 adresses (Gmail, Outlook, Yahoo, Syriatel, MTN), puis montée sur 3 à 5 jours.

## J-5 : Firebase App Check (gratuit, par Cloudflare Turnstile)
1. Cloudflare › Turnstile › Add widget › mode Invisible › domaines speedsweida.com et sous-domaines. La clé publique va dans `js/config.js` (`APPCHECK.sitekey`), la secrète dans `TURNSTILE_SECRET` de `speed-security`, avec `AC_APP` = identifiant de l'application Web.
2. Google Cloud › IAM › compte de `GCP_SA` ; API « Firebase App Check » activée. Si le service répond 403, ajouter à ce compte le rôle **Firebase App Check Admin**.
3. Firebase › App Check › Applications › application Web › Gérer les jetons de débogage › en créer un › secret GitHub `SPEED_AC_DEBUG` (robots, sauvegarde).
4. Cloudflare : `AC_ON` = `1`.
5. **Observer** 7 jours : App Check › Firestore › demandes vérifiées. Ne pas appuyer sur « Appliquer » sous 98 %.
6. Appliquer seulement quand les nouveaux APK sont installés partout : les anciens seraient bloqués. Retour arrière : même bouton, effet en quelques minutes.

## J-1
Sauvegarde complète verte, surveillance verte, `docs/PUBLICATION.md`, accord écrit du propriétaire.

## En cas de problème
| Signal | Réaction automatique | Décision du propriétaire |
|---|---|---|
| Site en panne après une publication | retour à la version précédente **déjà publiée** | nouvelle correction |
| 50, 80, 100 % du budget du jour | alerte, économie, visiteurs sur la copie Cloudflare | augmenter le budget ou non |
| E-mails refusés | passage à OVH, alerte | recharger le service |
| Pas de sauvegarde depuis 30 h | alerte | relancer `Sauvegarde` |
| Erreurs en hausse | alerte et fiche GitHub | valider la correction |

Aucune correction écrite par un robot n'est publiée sans tests et sans accord.
