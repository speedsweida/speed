# Règlement hebdomadaire des chauffeurs

**État : éteint tant que le propriétaire ne l'allume pas** (Speed Admin › Règlements chauffeurs). Éteint, rien n'est calculé ni changé.

## Fonctionnement
1. Chaque lundi, 2 h après la fin de la semaine, le serveur crée un relevé par chauffeur (`dset/d_<semaine>_<chauffeur>`), statut « en vérification ».
2. Un employé avec le droit `setok` vérifie, ajoute si besoin une prime ou une retenue avec motif, puis approuve. Les montants et le compte Sham Cash sont alors figés.
3. Un employé avec le droit `setpay` fait le virement **à la main**, saisit le n° de virement et confirme. Dans la même opération : solde baissé, dette compensée enregistrée, ancienne demande de retrait soldée, historique écrit.
4. Le chauffeur reçoit une notification ; si l'écran de l'employé s'est fermé, le serveur l'envoie.

## Calcul
`montant = solde Speed dû + remises rendues − commission en espèces due + anciennes demandes de retrait ± primes et retenues`
- **Remises (codes promo)** : les codes sont créés par Speed, donc payés par Speed. Le chauffeur reçoit le même net qu'une course sans code, en espèces comme par solde. La commission ne change pas. La remise propre à un restaurant baisse le prix de ses plats : elle ne touche jamais le chauffeur. Seulement pour les semaines calculées après l'allumage, jamais sur le passé.
- **Course arrivée en retard** (téléphone hors ligne) : chaque lundi, les 4 semaines précédentes sont recomptées. Une course en retard entre une seule fois dans le relevé suivant, avec sa commission.
- Dette plus grande que le solde : 0 à verser, le reste de la dette reste dû.
- Relevé non payé : il reste dû. Le suivant ne reprend ni son argent ni sa dette.
- Première fois : tout l'ancien solde entre dans le premier relevé. Ancienne dette : le plus petit des deux montants affichés jusque-là par Speed Driver et Speed Admin.
- Part d'une course pas encore reçue sur le solde : relevé suivant.

## Jamais deux paiements
Identifiant unique par semaine et chauffeur, n° de révision, n° de virement unique, vérifiés par les règles Firebase (v31). Double appui, deux employés ou renvoi après une coupure : un seul passe. Un relevé payé ne change plus.

## Paiement confirmé par erreur
1. Une personne qui a `setok` ou `setpay` ouvre le relevé payé, « Corriger un paiement confirmé par erreur » : motif et montant réellement reçu (0 si rien).
2. **Une autre personne** accepte ou refuse. Ni le demandeur, ni celui qui avait confirmé le paiement. Le serveur le vérifie ; aucune appli ne peut écrire cette correction directement, pas même celle du propriétaire.
3. Si c'est accepté, dans une seule opération : solde rendu, écriture inverse de la dette, ancienne demande remise en attente, nouveau relevé « -R1 » à vérifier puis payer. Le relevé d'origine reste tel quel, avec son historique. Le n° de virement saisi par erreur redevient utilisable.

Trop versé : ajouter une retenue avec motif sur le relevé suivant. Il faut donc au moins deux personnes avec ces droits (trois si celui qui paie demande aussi la correction).

## Flottes
Sans accord, Speed paie le chauffeur. Si le contrat prévoit que la flotte encaisse (salaire, par exemple), la flotte le demande dans Speed Fleet › Comptes et **le chauffeur accepte** dans Speed Driver › Finances ; chacun peut arrêter à tout moment, et l'historique est gardé. Alors le relevé est versé au compte Sham Cash de la flotte.

Le chauffeur redevient bénéficiaire s'il quitte la flotte, si elle est suspendue ou supprimée, ou si le relevé contient de l'argent qui ne vient pas de ses courses pour elle (Speed Admin l'affiche). La flotte voit un résumé de ses propres courses (`dsfl`), sans compte bancaire du chauffeur.

## Mise en service (après l'accord du propriétaire)
1. Suivre `docs/PUBLICATION.md` : sauvegarde complète, site, service `speed-security`, **règles v31**.
2. Donner `setok` et `setpay` aux personnes choisies (Équipe et accès).
3. Allumer. Premier relevé le lundi suivant.

Retour arrière : éteindre l'interrupteur. Les relevés existants restent et peuvent être payés.

## Limites connues
- Une course en espèces envoyée plus de 4 semaines en retard n'est pas reprise automatiquement ; sa commission reste visible dans « Espèces ».
- Aucun virement n'est fait par l'appli.
