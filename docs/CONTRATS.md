# Contrats électroniques

Éteint par défaut (`config/contracts.on`). Éteint : inscriptions et validations comme avant.

Étapes : documents envoyés → examen (accepter / compléter / refuser) → contrat envoyé → signé → compte activé par le serveur, dans la même opération.

- `js/ctrcore.js` : toutes les règles métier, exécutées par le Worker « speed-security » (`workers/contracts/`, routes `/k/…`).
- `js/contracts.js` : écrans du partenaire. `js/contractsadmin.js` : Speed Admin › العقود والوثائق. `js/ctrdoc.js` : PDF. `js/ctrtpl.js` : textes de départ (à faire relire par un avocat).
- Données : `onb` (dossier), `contracts`, `ctrsig` (signatures), `ctpl` (modèles versionnés), `ctrlog` (journal), `pdocs` (documents restaurants et flottes). Aucune appli ne peut y écrire, sauf l’envoi de ses propres documents.
- Contrat signé : texte scellé par une empreinte SHA-256 et un HMAC (secret `CODE_KEY` : **ne jamais le remplacer**, sinon la vérification des anciens contrats échoue).
- La commission du contrat n’est jamais appliquée automatiquement : Speed Admin signale l’écart.

## Mise en service (dans cet ordre)
1. Fusionner la PR (site et Worker, système encore éteint). 2. Publier les règles Firebase v29. 3. Speed Admin › العقود والوثائق : enregistrer les 6 modèles, remplir l’entreprise, puis allumer.

Retour arrière : éteindre l’interrupteur. Les contrats signés restent archivés.
