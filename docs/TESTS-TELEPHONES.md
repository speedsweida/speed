# Essais à faire sur de vrais téléphones avant d'activer le mode réel

Aucun de ces points ne peut être validé par les tests automatiques. Cocher Android (Google), Android (Huawei) et iPhone séparément.

| # | Essai | Résultat attendu |
|---|---|---|
| 1 | Speed Driver en ligne, appli en arrière-plan, écran verrouillé ; un client demande un taxi | Notification avec son en quelques secondes |
| 2 | Même essai, appli fermée depuis la liste des applis | Android : notification ; iPhone : noter le résultat |
| 3 | Le chauffeur accepte sans bouger | Le client voit la voiture en moins de 10 s |
| 4 | Trajet réel de 2 km, écran du chauffeur verrouillé | La voiture avance chez le client, sans arrêt de plus de 30 s |
| 5 | Repas accepté par le restaurant avec 20 min de préparation | Offre au chauffeur vers 10 min avant |
| 6 | Le chauffeur refuse, puis un autre ne répond pas | L'offre passe au suivant ; après un silence, en 1 min 15 au plus |
| 7 | Speed Admin, Speed Store et Speed Go fermés pendant l'essai 5 | L'offre part quand même |
| 8 | Attribution manuelle pendant que le serveur cherche | Le choix de Speed Admin reste |
| 9 | Chauffeur « taxi seulement » et chauffeur « repas seulement » | Chacun ne reçoit que son service |
| 10 | Cloudflare › speed-security › Metrics, après une heure d'activité | Temps de calcul sous 10 ms, aucune erreur « exceeded » |

Iphone ou Android sans notification : vérifier l'autorisation de l'appli, puis le jeton dans Firebase (`push/{compte}`).
