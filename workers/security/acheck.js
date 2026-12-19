// Firebase App Check par Cloudflare Turnstile : Firebase n'accepte plus que les demandes venant de NOS pages (robots et scripts qui copient la clé publique : refusés).
// Pourquoi pas reCAPTCHA de Google : gratuit jusqu'à 10 000 contrôles par mois seulement, et il dépend des services Google (Huawei, réseaux où Google passe mal).
// Parcours : la page obtient un jeton Turnstile (invisible en général) → ce service le fait vérifier par Cloudflare → il signe une demande avec le compte de service
// → Google rend un jeton App Check valable 1 jour. ÉTEINT tant que TURNSTILE_SECRET et AC_APP (identifiant Web Firebase) manquent.
// À activer D'ABORD en mode observation dans la console Firebase ; « Appliquer » seulement quand presque toutes les demandes sont vérifiées.
import { PROJECT } from './core.js';
const b64u = b => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
export const TTL = 86400;
let KEY = null, KID = '';
async function sign(sa, claims) {
  if (KID !== sa.private_key) { KEY = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']); KID = sa.private_key; }
  const h = b64u('{"alg":"RS256","typ":"JWT"}') + '.' + b64u(JSON.stringify(claims)); return h + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', KEY, new TextEncoder().encode(h)));
}
export async function acToken(env, deps, b, ip) {
  if (!env.TURNSTILE_SECRET || !env.AC_APP || !env.GCP_SA) return [503, 'off']; const f = deps.fetch, t = String((b && b.t) || ''); if (!t || t.length > 4000) return [400, 'jeton absent'];
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: t }); if (ip && ip !== '0') form.set('remoteip', ip);
  const v = await (await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })).json().catch(() => ({}));
  if (!v.success || (v.hostname && !/(^|\.)speedsweida\.(com|pages\.dev)$|(^|\.)speed-essai\.pages\.dev$/.test(v.hostname))) return [403, 'contrôle refusé'];
  const sa = JSON.parse(env.GCP_SA), now = Math.floor(Date.now() / 1000);
  const ct = await sign(sa, { iss: sa.client_email, sub: sa.client_email, app_id: env.AC_APP, aud: 'https://firebaseappcheck.googleapis.com/google.firebase.appcheck.v1.TokenExchangeService', exp: now + 300, iat: now, ttl: TTL + 's' });
  const r = await f(`https://firebaseappcheck.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/apps/${env.AC_APP}:exchangeCustomToken`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customToken: ct }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.token) return [502, 'App Check indisponible'];
  return [200, { token: j.token, ms: Math.round((parseFloat(j.ttl) || 3600) * 1000) }];
}
