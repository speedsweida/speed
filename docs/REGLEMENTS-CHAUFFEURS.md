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

## Modifications du 19 décembre 2026 (avant publication, système toujours éteint)
1. **Codes promo.** Le chauffeur gagne le même montant avec ou sans code, en espèces comme par solde (`promoC`). Payeur choisi à la création du code : Speed (par défaut, et tous les codes existants) ou un restaurant (`coupons.rid`, droit « Finances », jamais modifiable ensuite). Dans ce cas le code ne marche que chez lui, la commande porte `cdby` et sa facture hebdomadaire contient une ligne d'ajustement. Aucun prix ni taux ne change. Les commandes des semaines d'avant l'allumage ne sont pas recalculées.
2. **Flottes.** Par défaut Speed paie le chauffeur. La flotte demande à recevoir (`dspay`, « ask »), le chauffeur accepte (« ok »), valable pour les semaines qui commencent après. Un relevé a un seul destinataire (`to`, `payee`), figé à l'approbation. Course hors flotte, ancien solde ou ancienne demande de retrait dans le relevé : il est versé au chauffeur.
3. **Correction.** `dsfix/{relevé}` : une personne demande (montant vraiment reçu, motif), une autre avec le droit « approuver » décide ; le propriétaire ne peut pas approuver sa propre demande. L'original n'est jamais modifié. Il manque de l'argent → relevé `c_…` à approuver et payer ; trop versé → dette `dsc_…` ; n° faux → bon n° réservé. Si rien n'a été reçu, le n° de virement peut servir au bon chauffeur. Journal `dsfixlog` : ajout seulement.
4. **Courses en retard.** Chaque lundi, les 5 semaines d'avant sont relues ; une course arrivée après la clôture entre dans le relevé de la semaine, une seule fois. Au-delà de 5 semaines : non reprise automatiquement.
5. **Relevé financier de la semaine** (Speed Admin) : dû, payé, reste, dettes, réductions par payeur, détail par chauffeur, PDF et tableur. Contrôle affiché si les totaux ne concordent pas : à payer = payé + reste − trop-versé.
6. **Droits.** Les règles refusaient au propriétaire de donner « approuver » et « payer » à un employé : corrigé.
