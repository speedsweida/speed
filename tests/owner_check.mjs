// Garde-fou avant publication : le propriétaire est identifié par son UID Firebase, le même dans les règles et dans l'appli.
import { readFileSync } from 'node:fs';
const r = readFileSync('../firestore.rules', 'utf8').match(/function ownerUid\(\) \{ return '([^']*)'; \}/), c = readFileSync('../js/config.js', 'utf8').match(/OWNER_UID = '([^']*)'/);
const a = r && r[1], b = c && c[1], ok = a && b && a === b && /^[A-Za-z0-9]{20,40}$/.test(a);
console.log(ok ? `✓ propriétaire identifié : UID ${a.slice(0, 4)}…${a.slice(-3)} (règles = appli)` : `✗ UID du propriétaire absent ou différent (règles : ${a}, appli : ${b})`);
process.exit(ok ? 0 : 1);
