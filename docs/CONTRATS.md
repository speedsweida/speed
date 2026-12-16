# Contrats électroniques

Éteint par défaut (`config/contracts.on`). Éteint : inscriptions et validations comme avant.

Étapes : documents envoyés → examen (accepter / compléter / refuser) → contrat envoyé → signé → compte activé par le serveur, dans la même opération.

- `js/ctrcore.js` : toutes les règles métier, exécutées par le Worker « speed-security » (`workers/contracts/`, routes `/k/…`).
- `js/contracts.js` : écrans du partenaire. `js/contractsadmin.js` : Speed Admin › العقود والوثائق. `js/ctrdoc.js` : PDF. `js/ctrtpl.js` : textes de départ (à faire relire par un avocat).
- Données : `onb` (dossier), `contracts`, `ctrsig` (signatures), `ctpl` (modèles versionnés), `ctrlog` (journal), `pdocs` (documents restaurants et flottes). Aucune appli ne peut y écrire, sauf l’envoi de ses propres documents.
- Contrat signé : texte scellé par une empreinte SHA-256 et un HMAC (secret `CODE_KEY` : **ne jamais le remplacer**, sinon la vérification des anciens contrats échoue).
- La commission du contrat n’est jamais appliquée automatiquement : Speed Admin signale l’écart.

- PDF : `js/ctrpdf.js` écrit le document (sans bibliothèque), le même sur le serveur (pièce jointe) et dans les applis. Police : `js/ctrfont.js`, générée par `scripts/build_ctrfont.py`.
- Copie e-mail : demandée juste après la signature ; en cas d’échec, la tâche planifiée réessaie (5 fois au plus).
- Fin de contrat : `a/end` (motif obligatoire, date), décision gardée dans `ctrend` ; à la date, le serveur arrête le compte. Réactivation : seulement par un nouveau contrat signé. Renouvellement : nouveau contrat, compte jamais interrompu.
- Échéances (contrats et documents) : alertes 30, 7 et 0 jours avant (e-mail de l’entreprise, partenaire, onglet « Alertes »). Aucun compte n’est arrêté automatiquement pour une échéance.
- Contrats, signatures, décisions et journal : aucune modification ni suppression depuis une appli, propriétaire compris.

## Règles Firebase : ordre avec les PR #41 et #62
Les règles v29 de cette PR partent de la v28 publiée et n’enlèvent rien. La PR #41 devra s’y rebaser et passer en v30 ; la version réunie est prête et testée dans la branche `coordination/regles-41-62-63`. Les 2 lignes de la PR #62 (mode réel) s’ajoutent ensuite sans conflit.

## Mise en service (dans cet ordre)
1. Fusionner la PR (site et Worker, système encore éteint). 2. Publier les règles Firebase v29. 3. Speed Admin › العقود والوثائق : enregistrer les 6 modèles, remplir l’entreprise, puis allumer.

Retour arrière : éteindre l’interrupteur. Les contrats signés restent archivés.
