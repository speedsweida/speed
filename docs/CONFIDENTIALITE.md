# Données sensibles hors connexion

## Qui est concerné
Équipe Speed (sauf le propriétaire), employés de flotte, employés « Statistiques » d'un restaurant (`js/rights.js`).

## Ce qui est fait
- **Rien n'est gardé par le téléphone** : pour ces comptes, la base reste en mémoire vive. La copie laissée par une ancienne version est effacée à la première ouverture.
- **Droits vérifiés en direct.** Connexion coupée depuis 3 minutes : l'écran est masqué. Téléphone sorti de veille : masqué tout de suite, jusqu'à une nouvelle vérification. Après 15 minutes masqué : la page est rechargée, la mémoire est vidée.
- **Droit retiré** : l'accès est coupé par les règles Firebase à l'instant même, puis l'appli se recharge avec les nouveaux droits.
- **Déconnexion** (tous les comptes) : les copies locales sont effacées. Une action pas encore envoyée est d'abord envoyée.

## Ce qui ne peut pas être repris
- Fichiers déjà téléchargés (PDF, Excel), captures d'écran, photos, textes copiés.
- Ce qui est affiché pendant les 3 premières minutes de coupure.
- Téléphone resté hors ligne depuis avant cette version : l'ancienne copie y reste jusqu'à la prochaine ouverture avec Internet.
- Un téléphone modifié (root) ou un navigateur modifié par son utilisateur.

Au départ d'un employé : retirer son droit, puis vérifier avec lui qu'aucun fichier n'est resté sur son téléphone.

## Coût
Ces comptes relisent leurs données à chaque ouverture. Le propriétaire, les clients, les chauffeurs, les restaurants et les propriétaires de flotte gardent le cache normal.
