// Horloge commune des téléphones (js/clock.js) : décalage mesuré sur l'en-tête Date du site.
import { offsetOf } from '../js/clock.js'; let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log(ok ? '✓' : '✗', n); };
const d0 = Date.UTC(2027, 0, 1, 12); t('horloge juste : aucune correction', offsetOf(new Date(d0).toUTCString(), d0 + 400, d0 + 600) === 0); t('téléphone en avance de 2 min : corrigé', Math.abs(offsetOf(new Date(d0).toUTCString(), d0 + 120e3, d0 + 120e3 + 200) + 120e3) < 1500); t('réponse trop lente ou sans date : ignorée', offsetOf(new Date(d0).toUTCString(), d0, d0 + 9000) === null && offsetOf('', 1, 2) === null);
console.log(`\n${pass} OK, ${fail} FAIL`); process.exit(fail ? 1 : 0);
