#!/usr/bin/env bash
# Budget Speed : 100 € par mois, alertes par e-mail à 50 %, 80 % et 100 %. À lancer par le propriétaire (Google Cloud Shell), après l'activation de Blaze.
# ATTENTION : une alerte prévient, elle n'arrête RIEN, et elle peut arriver avec plusieurs heures de retard. Le frein est workers/security/conso.js.
# Ne JAMAIS relier ce budget à une coupure de la facturation : toutes les commandes en cours s'arrêteraient.
set -euo pipefail
BILLING="${1:?Donner le numéro du compte de facturation, format XXXXXX-XXXXXX-XXXXXX}"; DEVISE="${2:-EUR}"
gcloud billing budgets create --billing-account="$BILLING" --display-name="Speed 100 par mois" --budget-amount="100${DEVISE}" \
  --filter-projects="projects/osgo-soueida" --threshold-rule=percent=0.5 --threshold-rule=percent=0.8 --threshold-rule=percent=1.0
echo "Budget créé. Vérifier : console Google Cloud › Facturation › Budgets et alertes."
