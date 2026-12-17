# Règlement hebdomadaire des chauffeurs

**État : éteint tant que le propriétaire ne l'allume pas** (Speed Admin › Règlements chauffeurs). Éteint, rien n'est calculé ni changé.

## Fonctionnement
1. Chaque lundi, 2 h après la fin de la semaine, le serveur crée un relevé par chauffeur (`dset/d_<semaine>_<chauffeur>`), statut « en vérification ».
2. Un employé avec le droit `setok` vérifie, ajoute si besoin une prime ou une retenue avec motif, puis approuve. Les montants et le compte Sham Cash sont alors figés.
3. Un employé avec le droit `setpay` fait le virement **à la main**, saisit le n° de virement et confirme. Dans la même opération : solde baissé, dette compensée enregistrée, ancienne demande de retrait soldée, historique écrit.
4. Le chauffeur reçoit une notification ; si l'écran de l'employé s'est fermé, le serveur l'envoie.

## Calcul
`montant = solde Speed dû − commission en espèces due (au plus le solde dû) + anciennes demandes de retrait ± primes et retenues`
- Dette plus grande que le solde : 0 à verser, le reste de la dette reste dû.
- Relevé non payé : il reste dû. Le suivant ne reprend ni son argent ni sa dette.
- Première fois : tout l'ancien solde entre dans le premier relevé. Ancienne dette : le plus petit des deux montants affichés jusque-là par Speed Driver et Speed Admin.
- Part d'une course pas encore reçue sur le solde : relevé suivant.

## Jamais deux paiements
Identifiant unique par semaine et chauffeur, n° de révision, n° de virement unique, vérifiés par les règles Firebase (v31). Double appui, deux employés ou renvoi après une coupure : un seul passe. Un relevé payé ne change plus.

## Flottes
Speed paie le chauffeur. La flotte voit un résumé de ses propres courses (`dsfl`), sans compte bancaire, avec la consigne de ne pas payer une deuxième fois. Son accord de partage ne change pas.

## Mise en service (après l'accord du propriétaire)
1. Fusionner cette PR dans `finale/version-unique` (#71), puis suivre `docs/PUBLICATION.md` : sauvegarde complète, site, service `speed-security`, **règles v31**.
2. Donner `setok` et `setpay` aux personnes choisies (Équipe et accès).
3. Allumer. Premier relevé le lundi suivant.

Retour arrière : éteindre l'interrupteur. Les relevés existants restent et peuvent être payés.

## Limites connues
- Un paiement confirmé par erreur ne s'annule pas depuis l'appli.
- Une course envoyée plus de 2 h après la fin de la semaine par un téléphone hors ligne : sa part par solde entre dans le relevé suivant ; sa commission en espèces reste visible dans « Espèces », mais n'est pas déduite automatiquement.
- Codes promo sur une course en espèces : la remise reste à la charge du chauffeur, comme aujourd'hui ; elle est affichée dans le relevé, pas remboursée.
