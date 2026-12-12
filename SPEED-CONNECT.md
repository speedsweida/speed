# Speed Connect — appels et messages dans les applis Speed

## Ce que fait Speed Connect
- **📞 اتصال / 💬 مراسلة** sur chaque commande **active** :
  - client ↔ chauffeur ;
  - client ↔ restaurant ;
  - chauffeur ↔ restaurant.
- Speed Support : l’agent appelle l’utilisateur depuis la console. L’utilisateur appelle l’agent de sa conversation.
- **Appels audio** WebRTC passant **uniquement par le relais TURN de Cloudflare** (`iceTransportPolicy: relay`) : les adresses IP des téléphones ne sont jamais échangées. RealtimeKit n’est pas utilisé.
- **Durée maximale de 120 s**, réglable dans Speed Admin entre 30 et 300 s :
  - compte à rebours, avertissement à 105 s, raccrochage automatique sur les deux téléphones ;
  - **côté serveur** : les identifiants TURN ne sont donnés qu’après l’acceptation, et ne valent que pour le temps restant + 10 s. À l’expiration, Cloudflare arrête de relayer. Ils sont ensuite révoqués à la fin de l’appel. La durée comptée est celle du serveur, plafonnée. Une tâche planifiée (toutes les 2 min) ferme les appels oubliés.
- **Anti-abus** :
  - un seul appel à la fois ;
  - 20 s minimum entre deux appels ;
  - 6 appels par personne et par heure vers le même correspondant ;
  - 40 appels par jour.
- **Messagerie par commande** :
  - texte, photos, partage de position (plus de nouveaux messages vocaux : refusés aussi par les règles Firebase ; les anciens restent lisibles) ;
  - « lu » ✓✓, « écrit… », notifications ;
  - historique conservé ;
  - **fermée** quand la commande est terminée ou annulée (vérifié aussi par les règles Firebase).
- **Confidentialité** :
  - numéros de téléphone, appliqué dans les applis **et** par les règles Firebase :

    | Qui | voit le numéro de |
    |---|---|
    | Chauffeur | restaurant (numéro professionnel, appel direct possible) — **jamais** le client |
    | Client | restaurant (numéro professionnel) — **jamais** le chauffeur |
    | Restaurant (propriétaire, employé « commandes ») | client et chauffeur de **ses** commandes |
    | Équipe Speed autorisée (commandes, support, clients, chauffeurs) | tous |

    Le numéro du client est dans `contacts/{commande}` (client, restaurant de la commande, équipe). Celui du chauffeur est dans `dphone/{commande}`, écrit par le chauffeur attribué (chauffeur, restaurant de la commande, équipe). Aucun e-mail n’est échangé ;
  - chauffeur ↔ client : uniquement Speed Connect (📞 / 💬). Chauffeur ↔ restaurant : Speed Connect **et** appel téléphonique direct ;
  - rien n’est enregistré : aucun son, aucun numéro dans les données d’appel ;
  - les identifiants Cloudflare restent **côté serveur** (secrets du Worker).
- **Quota Cloudflare** : 1 000 Go inclus par mois. Seule la sortie de Cloudflare vers les téléphones est facturée, 0,05 $ par Go au-delà.
  - Seuils : 50 % information, 75 % avertissement, 90 % alerte urgente, **95 % : les nouveaux appels sont refusés** par le serveur.
  - La consommation retenue est **la plus grande** des deux valeurs suivantes :
    - la mesure de Cloudflare (API GraphQL `callsTurnUsageAdaptiveGroups`, `egressBytes`), lue toutes les 10 minutes ;
    - l’estimation du serveur : durée réelle de chaque appel × 16 Ko/s, environ 1,6 fois le débit réel, + 64 Ko par appel.
  - Cloudflare ne publie **aucun délai garanti** de mise à jour de ses statistiques. L’estimation du serveur, mise à jour à la fin de chaque appel, couvre ce retard. Les 5 % restants (50 Go, soit environ 25 000 appels de 2 minutes au rythme estimé) servent de marge.
  - **Aucun service payant n’est souscrit.** Les alertes seules ne garantissent pas l’absence de frais : c’est l’arrêt à 95 % côté serveur qui protège.

## Enregistrer les identifiants Cloudflare (une seule fois)
Les secrets se saisissent **uniquement dans Cloudflare**. Ne les mettez jamais dans GitHub ni dans un message.

1. Ouvrez https://dash.cloudflare.com/?to=/:account/workers/services/view/speed-security/production/settings. Sinon : **Workers & Pages** › **speed-security** › **Settings**.
2. Allez dans **Variables and Secrets** et cliquez sur **+ Add** :
   - Type **Secret**, nom `TURN_KEY_ID` : l’identifiant de la clé TURN « Speed Connect » (Realtime › TURN).
   - Type **Secret**, nom `TURN_KEY_API_TOKEN` : le jeton API de cette clé TURN.
3. Facultatif mais recommandé, pour la consommation réelle :
   - Type **Secret**, nom `CF_ACCOUNT_ID` : l’identifiant du compte, affiché sur la page d’accueil du tableau de bord Cloudflare.
   - Type **Secret**, nom `CF_ANALYTICS_TOKEN` : un jeton créé dans **My Profile › API Tokens › Create Token › Custom**, avec **une seule permission : Account › Account Analytics › Read**.
4. Cliquez sur **Deploy**.
5. Vérification : `https://speed-security.<sous-domaine>.workers.dev/health` doit afficher `"turn": true`, et `"cfUsage": true` si l’étape 3 a été faite. Speed Admin › Speed Connect affiche la même chose.

## Mise en service (dans cet ordre)
1. Fusionner la pull request, puis publier les **règles Firebase 2026-12-20** via `speedsweida.com/rules.html`.
2. Enregistrer les secrets (ci-dessus).
3. Dans Speed Admin › Speed Connect, cocher **« Appels Speed Connect activés »** et garder 120 s.
4. **Essai réel entre deux téléphones** (un client et un chauffeur sur une vraie commande en cours) :
   - appel, sonnerie, réponse, son dans les deux sens ;
   - coupure à 120 s sur les deux téléphones ;
   - refus, appel manqué ;
   - essais avec l’application fermée et avec l’écran verrouillé ;
   - un essai sur Huawei et un sur iPhone si possible.

## Limites connues (à vérifier lors de l’essai réel)
- **Application fermée ou téléphone verrouillé** : l’appel arrive comme une **notification push prioritaire** (FCM sur Android, Huawei Push Kit sur Huawei, Web Push sur iPhone si Speed est installé sur l’écran d’accueil). Un appui ouvre l’appli, qui affiche l’appel s’il sonne encore (45 s), sinon « appel manqué ». Il n’y a **pas d’écran d’appel natif** plein écran sur écran verrouillé (Android ConnectionService / iPhone CallKit + PushKit VoIP) : cela demande une mise à jour des applis natives et, pour l’iPhone, un certificat VoIP Apple.
- **iPhone** : en arrière-plan, iOS peut couper le micro et le son d’une page web. L’appel est fiable appli ouverte.
- **Haut-parleur** : sur téléphone, le navigateur ne permet pas de choisir l’écouteur ou le haut-parleur. Le bouton règle le volume. Le choix réel de la sortie demande un module natif.
