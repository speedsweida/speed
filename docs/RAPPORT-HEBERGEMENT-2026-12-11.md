# Speed : rapport de fin de migration vers Cloudflare (11 décembre 2026)

Contrôles faits en lecture seule depuis GitHub Actions, sur la version en ligne `9e03bff4`. Aucune fonctionnalité, aucun design, aucun tarif, aucune commission et aucun calcul financier n'a été modifié.

## 1. Avancement réel : 95 %

**Ce qui est terminé :**
- Le domaine `speedsweida.com` est servi par Cloudflare.
- Les serveurs de noms sont ceux de Cloudflare et DNSSEC est actif et validé.
- Les sept adresses web, les applications, Firebase, les Workers, l'e-mail OVH et les APK sont vérifiés.
- Le contrôle de migration donne **108 points conformes sur 108**.

**Ce qui manque pour arriver à 100 % :**
- l'e-mail du service de recharge (une action de votre côté, voir la section 7) ;
- le nettoyage de deux anciens enregistrements DNS d'OVH (voir la section 7) ;
- la fusion des corrections de cette PR, après votre accord.

## 2. État de chaque adresse

| Adresse | Servie par | Certificat | http → https | Version servie | En-têtes de sécurité |
|---|---|---|---|---|---|
| speedsweida.com (Go, Admin cachée, APK) | Cloudflare Pages | Google Trust Services, encore 59 j, renouvelé automatiquement | 301 | 9e03bff4 | complets |
| www.speedsweida.com | Cloudflare Pages | Let's Encrypt, encore 89 j | 301 | 9e03bff4 | complets |
| driver.speedsweida.com | Cloudflare Pages | Google Trust Services, encore 59 j | 301 | 9e03bff4 | complets |
| store.speedsweida.com | Cloudflare Pages | Let's Encrypt, encore 89 j | 301 | 9e03bff4 | complets |
| fleet.speedsweida.com | Cloudflare Pages | Let's Encrypt, encore 89 j | 301 | 9e03bff4 | complets |
| pro.speedsweida.com | Cloudflare Pages | Google Trust Services, encore 87 j | 301 | 9e03bff4 | complets |
| support.speedsweida.com | Cloudflare Pages | Google Trust Services, encore 59 j | 301 | 9e03bff4 | complets |
| speedsweida.pages.dev (adresse technique) | Cloudflare Pages | Cloudflare | — | 9e03bff4 | complets |
| GitHub Pages (secours) | publié à chaque version | voir la section 6 | — | 9e03bff4 | — |

**TLS sur toutes les adresses :**
- TLS 1.0 et TLS 1.1 sont refusés ;
- TLS 1.2 et TLS 1.3 sont acceptés.

**Applications** : Go, Driver, Store, Fleet, Pro, Support et Admin démarrent sans erreur sur Cloudflare, en 2,6 à 3,6 s depuis la machine de test. Le service worker est actif.

## 3. Services après la migration

| Service | Résultat |
|---|---|
| Firebase Auth | les 7 domaines et pages.dev sont autorisés, la clé est acceptée (HTTP 200) |
| speed-security (comptes, notifications, dispatch, facturation, Speed Connect) | accepte les 7 domaines ; SMTP, accès Firebase et TURN configurés |
| speed-topup (recharges) | accepte les 7 domaines ; clé de chiffrement présente ; **e-mail non configuré** (`smtp:false`) |
| Notifications ntfy | secret présent ; notification de test envoyée le 11/12 vers 21 h 29 (à confirmer sur votre téléphone) |
| Speed Connect (TURN) | identifiants présents côté serveur ; arrêt automatique à 95 % du quota gratuit |
| Localisation GPS | HTTPS partout ; aucun en-tête ne bloque la géolocalisation ; les parcours de la nuit sont rejoués chaque jour |
| E-mails automatiques | OVH : MX, SPF, DKIM (×2) et DMARC présents ; le serveur d'envoi `ssl0.ovh.net:465` répond |
| Facturation hebdomadaire | tâche toutes les 2 min dans speed-security ; alertes ntfy prévues en cas d'échec |
| Recharges et paiements | service joignable ; codes chiffrés ; e-mail du code bloqué tant que SMTP_PASS manque (section 7) |
| Messagerie et support | support.speedsweida.com en ligne ; démarrage vérifié |
| APK Android | 6 fichiers servis (taille identique à la version publiée `android-v1.0.28`) |

## 4. Problèmes détectés et corrigés (PR `hebergement/share-html-parite`, non publiée)

1. **Différence de `share.html` entre speedsweida.com et pages.dev : ce n'est pas une différence de code.**
   - **Cause exacte :** Cloudflare Web Analytics, actif seulement sur le domaine, insère son script juste avant `</body>`, suivi d'un saut de ligne qu'il ajoute lui-même. Le contrôle retirait le script mais pas ce saut de ligne. Dans `share.html`, `</script></body>` se touchent, d'où 1 octet d'écart (3 326 contre 3 325). Les autres pages avaient déjà un saut de ligne à cet endroit.
   - **Correction :** le contrôle retire exactement ce que Cloudflare ajoute (la balise et ce saut de ligne), rien d'autre. Une vraie différence de code reste détectée : c'est vérifié par un test et par une exécution réelle.
   - **Résultat :** « contenu identique » et 108 points conformes sur 108.
   - **Libellés :** depuis la migration, « GitHub » désignait en réalité speedsweida.com servi par Cloudflare. Ils sont renommés.
2. **Surveillance toutes les 30 minutes : les sous-domaines n'étaient pas contrôlés.**
   - Jusqu'ici, seuls speedsweida.com, pages.dev et pro étaient vérifiés.
   - Ajouté : www, driver, store, fleet et support. Le contrôle vérifie qu'ils sont en ligne, que le certificat est valide et que la version est la bonne. Un problème donne un avertissement, jamais de retour arrière automatique.
   - Une surveillance lancée depuis une autre branche que `main` ne fait plus aucune action : ni ticket, ni notification, ni retour arrière.
3. **Sauvegarde quotidienne : des données financières n'étaient pas sauvegardées.**
   - Collections ajoutées : `stmts` (relevés hebdomadaires figés), `topuplog` (historique des recharges : 2 documents qui n'étaient pas sauvegardés) et `cpnuse` (coupons utilisés).
   - Commandes gardées sur **8 jours au lieu de 3**, pour pouvoir recalculer la facture de la semaine en cours après une restauration.
   - Vérifié : sauvegarde chiffrée, puis restauration complète dans une base isolée, sans écart.

## 5. Tests exécutés le 11/12

| Test | Résultat |
|---|---|
| Contrôle complet de la migration (DNS, DNSSEC, TLS, versions, APK, Firebase, Workers, e-mail, secours) | 108 sur 108 ✔ |
| Comparaison speedsweida.com et pages.dev (34 fichiers), avec la correction | identique ✔ |
| Surveillance avec les nouveaux contrôles de sous-domaines (essai sans action) | tout fonctionne ✔ |
| Surveillance automatique toutes les 30 min (minuteur Cloudflare) | 53 contrôles réussis sur 24 h ✔ |
| Vérification de l'installation (Robot, droits limités, règles, ntfy…) | 16 réussis, 0 échec ✔ |
| Sauvegarde chiffrée et restauration isolée (avec les nouvelles collections) | complète ✔ |
| Sauvegarde quotidienne, robot horaire, publication GitHub Pages et Cloudflare | réussis ✔ |
| Recherche de secrets dans le dépôt | aucun mot de passe, jeton ni clé privée ✔ (voir la limite sur le keystore) |

## 6. Limites techniques restantes

- **Keystore Android dans le dépôt public** (`app-android/release.keystore`).
  - Le mot de passe n'est pas dans le dépôt : il est dans les secrets GitHub. Mais le fichier est public, donc une attaque hors ligne du mot de passe est possible.
  - Changer la clé obligerait chaque téléphone à réinstaller l'application.
  - **Recommandé :** un mot de passe d'au moins 20 caractères aléatoires.
- **Secours GitHub Pages :**
  - Le retour rapide par DNS vers GitHub fonctionne tant que le certificat GitHub de speedsweida.com est valide (jusqu'au 7 mars 2027). GitHub ne peut pas le renouveler tant que le domaine passe par Cloudflare.
  - Après cette date, un retour vers GitHub entraînerait jusqu'à environ 1 h d'avertissements HTTPS, le temps que GitHub émette un nouveau certificat.
  - Le **retour à une version précédente** passe par Cloudflare : il n'est pas concerné.
- **Services sur `*.workers.dev`** (`speed-security.maherkareeshe.workers.dev`, idem pour topup) :
  - ces adresses contiennent un nom personnel ;
  - le domaine workers.dev est parfois filtré par certains opérateurs.
  - Possible plus tard, gratuitement : une adresse `api.speedsweida.com`. Cela demande une nouvelle version des applis, à décider.
- **Publications Cloudflare Pages :** 81 publications du 1er au 11 décembre, pour 500 par mois sur l'offre gratuite. Au même rythme, cela fait environ 220 par mois : il reste de la marge.
- **Offre gratuite des Workers :**
  - 100 000 requêtes par jour pour tout le compte ;
  - 10 ms de temps de calcul par exécution, y compris pour la tâche des 2 minutes (dispatch simulé et facturation) ;
  - 50 sous-requêtes par exécution.
  - À partir d'environ 5 000 à 10 000 commandes par jour, il faudra l'offre Workers Paid (5 $ par mois), sinon les tâches risquent d'être coupées. **Rien n'est souscrit.**
- **Pas de Content-Security-Policy :** la protection supplémentaire contre l'injection de script n'est pas en place. À ajouter avec des tests, car un réglage trop strict casserait les applis.
- **DMARC en `p=none` :** les e-mails falsifiés au nom de speedsweida.com ne sont pas rejetés. On peut passer à `quarantine` après quelques semaines d'e-mails sans problème.

## 7. Actions manuelles de votre côté

1. **E-mail des recharges** (bloque l'envoi du code de recharge par e-mail) :
   - Ouvrez https://dash.cloudflare.com/?to=/:account/workers/services/view/speed-topup/production/settings
   - Allez dans **Variables and Secrets**, puis **+ Add**.
   - Choisissez le type **Secret**, nom `SMTP_PASS`, et saisissez comme valeur le mot de passe de `topup@speedsweida.com`.
   - Cliquez sur **Deploy**.
2. **Nettoyage DNS** :
   - Ouvrez https://dash.cloudflare.com/?to=/:account/speedsweida.com/dns/records
   - Supprimez `ftp` (CNAME vers speedsweida.com, inutile depuis OVH).
   - Supprimez le TXT `1|www.speedsweida.com` (ancienne redirection OVH).
   - Ne touchez à aucun autre enregistrement : MX, SPF, DKIM et les enregistrements `mail`, `autodiscover` et `autoconfig` doivent rester en mode « DNS only ».
3. **Mot de passe du keystore** : s'il fait moins de 20 caractères aléatoires, dites-le-moi avant de le changer. Il faut le faire en même temps que la clé, et cela a des conséquences sur les mises à jour.
4. **Vérifier la notification de test ntfy** reçue vers 21 h 29.
5. **Fusionner la PR** `hebergement/share-html-parite`, si vous êtes d'accord.

## 8. Coûts mensuels estimés

**Hébergement seul** : 0 $ avant la migration (GitHub Pages) et 0 $ après (Cloudflare Pages, DNS, SSL, Web Analytics). Le trafic des fichiers statiques et des APK est illimité et gratuit.

| Commandes par jour | Workers (requêtes/jour) | Speed Connect (Go/mois) | Cloudflare | Firebase (inchangé par la migration) | Total estimé |
|---|---|---|---|---|---|
| 1 000 | ~12 000 (offre gratuite) | ~30 (gratuit) | 0 $ | ~35 $ | **~35 $** |
| 5 000 | ~56 000 (gratuit, limite de 10 ms à surveiller) | ~150 (gratuit) | 0 à 5 $ | ~187 $ | **~190 $** |
| 10 000 | ~111 000 (au-delà du gratuit) | ~300 (gratuit) | 5 $ (Workers Paid) | ~389 $ | **~394 $** |
| 50 000 | ~551 000 | ~1 500 | ~7 $ + 25 $ de TURN (ou appels refusés à 95 %) | ~2 475 $ | **~2 500 $** |

Ce sont des estimations. Hypothèses :
- environ 11 requêtes Worker par commande (notifications, appels, divers), plus 768 tâches planifiées par jour ;
- 0,5 appel Speed Connect de 2 minutes par commande (2 Mo selon l'estimation prudente du serveur) ;
- Firebase calculé avec `docs/cout-firebase-model.py` dans son état optimisé actuel (1 commande pour 20 utilisateurs, pas de SMS) ;
- GitHub Actions et ntfy gratuits (dépôt public).

**Aucun abonnement n'a été souscrit et aucun service payant n'a été activé.**
