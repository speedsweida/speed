// Tâche planifiée : une seule signature du jeton Google pour toutes les tâches (limite de calcul gratuite de Cloudflare). Aucune connexion réelle.
import { generateKeyPairSync } from 'node:crypto'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const root = new URL('../workers/security/', import.meta.url), src = readFileSync(new URL('index.js', root), 'utf8').replace(/import \{ connect \}.*\n/, 'const connect = null;\n').replace(/from '(\.[^']+)'/g, (m, p) => `from '${new URL(p, root).href}'`);
const f = mkdtempSync('/tmp/cron-') + '/index.mjs'; writeFileSync(f, src);
let tok = 0, n = 0; globalThis.fetch = async u => { n++; if (String(u).includes('oauth2')) { tok++; await new Promise(r => setTimeout(r, 20)); return new Response(JSON.stringify({ access_token: 'x', expires_in: 3600 })); } return /runQuery/.test(u) ? new Response('[]') : new Response('{}', { status: 404 }); };
let sign = 0; const S = crypto.subtle.sign.bind(crypto.subtle); crypto.subtle.sign = (...a) => { if (String(a[0].name || a[0]).startsWith('RSA')) sign++; return S(...a); };
const pk = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }), jobs = [];
const w = (await import(pathToFileURL(f).href)).default; w.scheduled({ cron: '*/2 * * * *' }, { GCP_SA: JSON.stringify({ client_email: 'a@b.c', private_key: pk }) }, { waitUntil: p => jobs.push(p) }); await Promise.all(jobs);
const toml = readFileSync(new URL('wrangler.toml', root), 'utf8'), cr = JSON.parse(/^crons = (\[.*\])/m.exec(toml)[1]), H = /HALF = '([^']+)'/.exec(src)[1], O = /OTHERS = '([^']+)'/.exec(src)[1];
if (cr.length !== 3 || !cr.includes(H) || !cr.includes(O) || !cr.includes('* * * * *')) { console.error('✗ tâches planifiées différentes entre index.js et wrangler.toml'); process.exit(1); } console.log('✓ trois tâches planifiées séparées');
console.log('signatures', sign, '| demandes de jeton', tok, '| requêtes', n); if (sign !== 1 || tok !== 1 || n < 4) { console.error('✗ une seule signature attendue'); process.exit(1); } console.log('✓ une seule signature par exécution'); process.exit(0);
