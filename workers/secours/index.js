// Speed Secours : sert le site Speed depuis la copie GitHub Pages (publiée à chaque version, même code que Cloudflare Pages).
// Toujours en ligne sur https://secours.speedsweida.com (contrôlé toutes les 30 min).
// En cas de panne de Cloudflare Pages, on l'active sur speedsweida.com et les sous-domaines (workflow « Secours », mode activer) :
// les applications et les APK (qui ouvrent speedsweida.com) continuent de fonctionner, avec le même Firebase et les mêmes services.
// Aucun certificat GitHub n'est nécessaire (Cloudflare garde le certificat de speedsweida.com) : rien n'expire en mars 2027.
export const ORIGIN = 'https://speedsweida.github.io/speed';
const SEC = {
  'Strict-Transport-Security': 'max-age=15552000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};
function cacheFor(path) {
  if (/^\/(js|css|fonts)\//.test(path)) return 'public, max-age=31536000, immutable';
  if (/^\/(icons|sounds)\//.test(path)) return 'public, max-age=86400';
  if (path === '/' || /\.(html|json|rules)$/.test(path) || path === '/sw.js') return 'no-cache';
  return null;
}
export async function handle(req) {
  const u = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Méthode non autorisée', { status: 405, headers: { Allow: 'GET, HEAD', ...SEC } });
  const longCache = /^\/(js|css|fonts|icons|sounds)\//.test(u.pathname);
  const r = await fetch(ORIGIN + u.pathname + u.search, {
    method: req.method,
    headers: { 'User-Agent': req.headers.get('User-Agent') || 'speed-secours', Accept: req.headers.get('Accept') || '*/*' },
    redirect: 'manual',
    // fichiers versionnés : gardés 1 h au bord de Cloudflare, jamais une redirection ni une erreur ;
    // tout le reste (pages, v.json…) : jamais mis en cache, pour toujours servir la copie GitHub actuelle
    ...(longCache ? { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } } : { cache: 'no-store' }),
  });
  const h = new Headers(r.headers);
  const loc = h.get('Location');
  if (loc) {
    // redirections internes de GitHub Pages (ex. /dossier → /dossier/) : rester sur l'adresse demandée
    const l = new URL(loc, ORIGIN + '/');
    if (l.origin === new URL(ORIGIN).origin && l.pathname.startsWith('/speed')) h.set('Location', (l.pathname.slice('/speed'.length) || '/') + l.search);
  }
  for (const k of ['x-github-request-id', 'x-fastly-request-id', 'x-served-by', 'x-cache', 'x-cache-hits', 'x-timer', 'via', 'access-control-allow-origin']) h.delete(k);
  for (const [k, v] of Object.entries(SEC)) h.set(k, v);
  const cc = cacheFor(u.pathname); if (cc) h.set('Cache-Control', cc);
  if (u.pathname === '/firestore.rules') h.set('Content-Type', 'text/plain; charset=utf-8');
  h.set('X-Speed-Secours', '1');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
export default { fetch: handle };
