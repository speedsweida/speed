# Règles Firebase proposées pour le mode réel de Smart Dispatch V2 (NON publiées)

À publier seulement avec l'autorisation du propriétaire, **au moment où le mode réel V2 est activé** (pas avant).
Testées par `tests/dispatch2_live_rules.test.mjs` (émulateur, sur GitHub), qui applique exactement ce changement aux règles actuelles.

Objet : quand Speed Admin a activé le mode réel V2 pour les repas (`config/dispatch` : `mode: 'live'`, `liveOn: true`, `engine: 'v2'`),
seul le serveur propose les repas. Un chauffeur ne peut plus se proposer un repas à lui-même, et un restaurant ne peut plus envoyer
lui-même un repas à un livreur. Il peut toujours refuser une offre ou laisser passer le délai. Taxis et autres services : inchangés.
Hors mode réel V2 : rien ne change.

Changement (2 lignes ajoutées dans `match /orders/{id}`) :

1. fonction : `function srvFood() { let c = get(/databases/$(db)/documents/config/dispatch).data; return c.get('mode', '') == 'live' && c.get('liveOn', false) == true && c.get('engine', '') == 'v2'; }`
2. dans « envoi automatique » (le chauffeur se propose la course) et « le restaurant envoie la commande acceptée » :
   `&& !(resource.data.get('service', '') == 'food' && srvFood())` sur la partie qui POSE une offre (pas sur le refus).
