# Infrastructure de lancement

Rien ici n'est publié ni activé sans l'accord du propriétaire. Tout fonctionne aussi avec la formule gratuite.

## Ce qui change
| Sujet | Avant | Maintenant | Interrupteur |
|---|---|---|---|
| Restaurants, menus, photos (Speed Go) | chaque ouverture relit tout dans Firebase | copie gardée par Cloudflare (`workers/security/pub.js`), changements repris chaque minute ; le restaurant ouvert est suivi en direct ; prix relu avant l'envoi | `PUB_OFF = "1"` sur `speed-security` : retour immédiat aux lectures directes |
| Historique (Driver, Store, Fleet, Admin) | tout repayé à chaque ouverture ; au-delà de la limite, les commandes récentes manquaient | 8 derniers jours en direct, le reste relu une fois par jour puis gardé par le téléphone. Rien n'est effacé ni coupé | aucun |
| Attribution | 300 chauffeurs en ligne au plus | 3 000, mêmes critères (`DRV_MAX` dans `workers/dispatch/auto.js`) | Smart Dispatch, comme avant |
| Limites du service | 120 demandes par minute et 30 e-mails par heure et par adresse IP | 60 par minute et par compte, 1 500 par adresse, faux jetons filtrés ; e-mails : 5 par heure et par compte, 600 par adresse, 170 au total (OVH en accepte 200) | valeurs `RATE` et `LIM` |
| Dépenses | aucune mesure | `workers/security/conso.js`, éteint par défaut | `CONSO = "1"` |

**Jamais dans la copie Cloudflare :** comptes, commandes, soldes, positions, messages, nom du propriétaire d'un restaurant, commission.

Une correction faite par l'équipe sur une commande de plus de 8 jours peut mettre jusqu'à un jour à s'afficher sur un téléphone qui l'a déjà lue. Les soldes et les paiements ne viennent pas de cette copie.

## Activer Blaze (propriétaire, 10 minutes)
1. `console.firebase.google.com` › projet Speed › en bas à gauche « Spark » › **Upgrade** › **Blaze**.
2. Créer un compte de facturation au nom de l'entreprise, carte bancaire. Ne donner la carte à personne, ni à Claude.
3. À la demande de budget : **100 €**. Puis Google Cloud › Facturation › Budgets et alertes › ce budget : seuils **50 %, 80 %, 100 %**, e-mail coché. (Ou `scripts/budget-alertes.sh` dans Cloud Shell.)
4. Google Cloud › IAM › compte de service du secret `GCP_SA` › ajouter le rôle **Monitoring Viewer** (lecture des compteurs seulement).
5. Cloudflare › speed-security › Settings › Variables : `CONSO` = `1`, `CONSO_EUR_MOIS` = `100`.
6. Ne relier aucun budget à une coupure de facturation.

Les quotas gratuits restent compris dans Blaze : on ne paie que le dépassement.

## Frein des dépenses
50 % du budget du jour : notification. 80 % : économie. 100 % : les visiteurs sans compte n'utilisent plus que la copie Cloudflare. Commandes, paiements, attribution, suivi, discussions et appels continuent toujours. Limite : un robot qui interroge Firebase directement, sans passer par les applis, n'est pas arrêté par ce frein ; la réponse est Firebase App Check (à activer d'abord en mode observation).

Calendrier complet, projet d'essai, e-mails et App Check : `docs/LANCEMENT.md`. Sauvegardes : `docs/SAUVEGARDE.md`.

## Charge réelle
`Actions › Charge réelle (base d'essai)`. Refuse la production, refuse une base contenant de vraies commandes, demande `oui`, s'arrête au plafond de lectures. Projet d'essai en Blaze, secrets `CHARGE_GCP_SA` et `CHARGE_WEB_KEY`.
