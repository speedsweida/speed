// Tâche planifiée : une seule signature du jeton Google pour toutes les tâches (limite de calcul gratuite de Cloudflare). Aucune connexion réelle.
import { generateKeyPairSync } from 'node:crypto'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const root = new URL('../workers/security/', import.meta.url), src = readFileSync(new URL('index.js', root), 'utf8').replace(/import \{ connect \}.*\n/, 'const connect = null;\n').replace(/from '(\.[^']+)'/g, (m, p) => `from '${new URL(p, root).href}'`);
const f = mkdtempSync('/tmp/cron-') + '/index.mjs'; writeFileSync(f, src);
let tok = 0, n = 0; globalThis.fetch = async u => { n++; if (String(u).includes('oauth2')) { tok++; await new Promise(r => setTimeout(r, 20)); return new Response(JSON.stringify({ access_token: 'x', expires_in: 3600 })); } return /runQuery/.test(u) ? new Response('[]') : new Response('{}', { status: 404 }); };
let sign = 0; const S = crypto.subtle.sign.bind(crypto.subtle); crypto.subtle.sign = (...a) => { if (String(a[0].name || a[0]).startsWith('RSA')) sign++; return S(...a); };
const pk = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }), jobs = [];
const env = { GCP_SA: JSON.stringify({ client_email: 'a@b.c', private_key: pk }) }; let bad = 0;
const toml = readFileSync(new URL('wrangler.toml', root), 'utf8'), crons = JSON.parse(toml.match(/^crons = (\[.*\])/m)[1]);
for (const cron of crons) { sign = tok = n = 0; const w = (await import(pathToFileURL(f).href + '?x=' + encodeURIComponent(cron))).default; w.scheduled({ cron }, env, { waitUntil: p => jobs.push(p) }); await Promise.all(jobs); console.log(cron, '| signatures', sign, '| requêtes', n); if (sign > 1 || tok > 1 || n < 1) bad++; }
const un = crons.includes('* * * * *') && crons.includes('*/2 * * * *') && crons.length === 2 && src.includes("ev.cron === '* * * * *'"); if (bad || !un) { console.error('✗ une signature au plus par tâche, deux tâches séparées'); process.exit(1); } console.log('✓ tâches séparées, une signature au plus par exécution'); process.exit(0);
