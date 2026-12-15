# Règles réunies des PR #41, #62 et #63 — candidat, NE PAS FUSIONNER NI PUBLIER

Branche de coordination : elle prouve que les trois chantiers tiennent dans un seul fichier `firestore.rules`, avec tous leurs tests.

| Endroit | PR #41 (Fleet) | PR #63 (contrats) | Réunion |
|---|---|---|---|
| `pros` : rejoindre une flotte | flotte existante et non supprimée | activation par contrat, `kind` verrouillé | les deux conditions |
| `fleets` : modification | finances interdites aux applis | `ctrGate` : pas d’activation directe | les deux conditions |
| `fleets` : suppression, `fleetaccounts`, `fleetlog`, `orders` | règles de la PR #41 | non touché | PR #41 telle quelle |
| `onb`, `contracts`, `ctrsig`, `ctrend`, `ctpl`, `ctrlog`, `pdocs` | non touché | règles de la PR #63 | PR #63 telles quelles |
| marqueur | `v29-2026-12-14` | `v29-2026-12-15` | `v30-2026-12-16` |

PR #62 : ses 2 lignes (mode réel) s’appliquent sans conflit sur ce fichier (`tests/dispatch2_live_rules.test.mjs`).

Ordre : #63 d’abord (v29) ; #41 ensuite, rebasée sur ce fichier (v30), après sa migration ; #62 (mode réel) en dernier. Les règles de la PR #41 publiées seules retireraient la protection des contrats : ne pas le faire.
