// Catalogue public (restaurants validés, réglages d'affichage, bannières, annonce) et photos des plats, gardés dans la réserve de Cloudflare.
// But : 1 000 personnes qui ouvrent l'appli ne lisent plus 1 000 fois les mêmes fiches dans Firebase. Uniquement des données que les règles
// rendent DÉJÀ publiques (« allow read: if true ») : lecture SANS compte de service, donc jamais plus que ce que n'importe qui peut lire.
// Coût : au pire, par centre Cloudflare, 1 lecture/min (changements) + la liste complète toutes les 10 min, quel que soit le nombre de clients.
// Les réponses de Firebase sont transmises telles quelles (pas de JSON.parse du catalogue : temps de calcul gratuit limité à 10 ms).
const PROJ = 'osgo-soueida', MIN = 60e3, BASE = 10 * MIN, CFG = 5 * MIN, SOFT = 3 * MIN, HASH = /^[0-9a-f]{64}$/;
const DOCS = env => env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJ}/databases/(default)/documents`;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json; charset=utf-8' };
const key = k => 'https://cache.speed.internal/' + k;
// App Check appliqué (AC_ON = "1") : une lecture anonyme serait refusée, le service lit alors avec son compte. Mêmes collections publiques, mêmes champs.
const HD = async (env, f) => ({ 'Content-Type': 'application/json', ...(env.AC_ON === '1' && env.GCP_SA ? { Authorization: 'Bearer ' + await env.TOKEN(f) } : {}) });
const q = async (env, f, coll, where, limit) => { const r = await f(DOCS(env) + ':runQuery', { method: 'POST', headers: await HD(env, f), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], ...(coll === 'restos' ? { select: { fields: RF } } : {}), ...(where ? { where: { fieldFilter: where } } : {}), limit } }) });
  if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status }); return r.text(); };
// fiches restaurant : uniquement ce que Speed Go affiche. Nom du propriétaire et commission (« comm ») : JAMAIS gardés ici ; l'appli les lit dans Firebase au moment de payer.
const RF = ['name', 'phone', 'status', 'at', 'open', 'cui', 'menu', 'hours', 'minOrd', 'busy', 'promo', 'branches', 'cov', 'pos', 'rav', 'rcnt', 'pLate', 'pAvg', 'updatedAt'].map(fieldPath => ({ fieldPath }));
const eq = (p, v) => ({ field: { fieldPath: p }, op: 'EQUAL', value: v });

// mémoire du service (isolat) : évite même la réserve quand beaucoup de demandes arrivent ensemble ; un seul rafraîchissement à la fois
// (une promesse d'une autre demande ne peut pas être attendue dans Cloudflare : un simple verrou daté, pas de promesse partagée)
const M = { s: null, lock: 0, retry: 0 }; export const resetPub = () => { M.s = null; M.lock = M.retry = 0; };
const pack = s => `{"v":${s.at},"base":${s.base},"delta":${s.delta},"config":${s.config},"banners":${s.banners},"announce":${s.announce}}`;
async function refresh(env, f, cache, old, now) {
  const s = old ? { ...old } : { baseAt: 0, cfgAt: 0 }, jobs = [];
  if (now - s.baseAt >= BASE) jobs.push(q(env, f, 'restos', eq('status', { stringValue: 'approved' }), 300).then(x => { s.base = x; s.delta = '[]'; s.baseAt = now; }));
  // changements depuis la liste complète (ouvert / fermé, menu) ; 2 min de marge pour les horloges des téléphones
  else jobs.push(q(env, f, 'restos', { field: { fieldPath: 'updatedAt' }, op: 'GREATER_THAN', value: { integerValue: String(s.baseAt - 2 * MIN) } }, 100).then(x => { s.delta = x; }));
  if (now - s.cfgAt >= CFG) jobs.push(Promise.all([q(env, f, 'config', null, 30), q(env, f, 'banners', eq('on', { booleanValue: true }), 10), q(env, f, 'announce', null, 3)]).then(([c, b, a]) => { s.config = c; s.banners = b; s.announce = a; s.cfgAt = now; }));
  await Promise.all(jobs); s.at = now; M.s = s;
  if (cache) await cache.put(key('cat'), new Response(JSON.stringify(s), { headers: { 'Cache-Control': 'public, max-age=3600' } })).catch(() => {});
  return s;
}
async function cat(env, deps) {
  const f = deps.fetch, cache = deps.cache, now = deps.now ? deps.now() : Date.now();
  if (!M.s && cache) { const r = await cache.match(key('cat')).catch(() => null); if (r) M.s = await r.json().catch(() => null); }
  const age = M.s ? now - M.s.at : Infinity;
  if (age >= SOFT && M.lock > Date.now()) for (let i = 0; i < 25 && M.lock > Date.now() && !(M.s && now - M.s.at < SOFT); i++) await new Promise(r => setTimeout(r, 120)); // premier chargement déjà demandé par quelqu'un d'autre
  if ((!M.s || now - M.s.at >= MIN) && M.lock <= Date.now() && now >= M.retry) { M.lock = Date.now() + 8000;
    const run = refresh(env, f, cache, M.s, now).catch(e => { M.retry = now + 20e3; console.log('catalogue', e.message); }).finally(() => { M.lock = 0; });
    // réponse immédiate avec la copie récente ; on n'attend que s'il n'y a rien d'assez frais
    if (age >= SOFT || !deps.ctx) await run; else deps.ctx.waitUntil(run); }
  if (!M.s) return new Response('{"err":"busy"}', { status: 503, headers: { ...CORS, 'Retry-After': '20', 'Cache-Control': 'no-store' } });
  return new Response(pack(M.s), { headers: { ...CORS, 'Cache-Control': 'public, max-age=30', 'X-Age': String(Math.round((now - M.s.at) / 1000)) } });
}
// photos : nom = empreinte du contenu, donc jamais périmées ; réponse { empreinte: "data:image/…" }, 12 au plus par demande
async function imgs(env, deps, hs) {
  const L = [...new Set(hs.split(','))].filter(h => HASH.test(h)).slice(0, 12), out = {}, f = deps.fetch, cache = deps.cache; if (!L.length) return new Response('{}', { status: 400, headers: CORS });
  if (cache) await Promise.all(L.map(async h => { const r = await cache.match(key('i/' + h)).catch(() => null); if (r) out[h] = await r.text(); }));
  const miss = L.filter(h => !out[h]);
  if (miss.length) { const root = DOCS(env).replace(/^https?:\/\/[^/]+\/v1\//, ''), r = await f(DOCS(env) + ':batchGet', { method: 'POST', headers: await HD(env, f), body: JSON.stringify({ documents: miss.map(h => `${root}/mimg/${h}`) }) });
    if (!r.ok && !Object.keys(out).length) return new Response('{"err":"busy"}', { status: 503, headers: { ...CORS, 'Cache-Control': 'no-store' } });
    if (r.ok) for (const x of await r.json()) { const d = x.found && x.found.fields && x.found.fields.d && x.found.fields.d.stringValue, h = x.found && x.found.name.split('/').pop();
      if (d && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(d)) { out[h] = d; if (cache) { const p = cache.put(key('i/' + h), new Response(d, { headers: { 'Cache-Control': 'public, max-age=31536000' } })).catch(() => {}); deps.ctx ? deps.ctx.waitUntil(p) : await p; } } } }
  return new Response('{' + Object.entries(out).map(([h, d]) => `"${h}":"${d}"`).join(',') + '}', { headers: { ...CORS, 'Cache-Control': Object.keys(out).length === L.length ? 'public, max-age=31536000, immutable' : 'no-store' } });
}
// Applis Android hors ligne (RushWorker.java) : « heure de pointe » et « une commande vous attend » (une simple date, déjà publique). Gardé 30 s.
async function now(env, deps, u) {
  const p = u === '' ? 'rush/now' : /^[A-Za-z0-9_-]{6,64}$/.test(u) ? 'calls/' + u : ''; if (!p) return new Response('{}', { status: 400, headers: CORS }); const c = deps.cache, k = key('n/' + p), hit = c && await c.match(k).catch(() => null); if (hit) return new Response(await hit.text(), { headers: CORS });
  const r = await deps.fetch(DOCS(env) + '/' + p, { headers: await HD(env, deps.fetch) }); if (!r.ok && r.status !== 404) return new Response('{"err":"busy"}', { status: 503, headers: CORS }); const t = r.ok ? await r.text() : '{}';
  if (c) { const w = c.put(k, new Response(t, { headers: { 'Cache-Control': 'public, max-age=30' } })).catch(() => {}); deps.ctx ? deps.ctx.waitUntil(w) : await w; } return new Response(t, { headers: { ...CORS, 'Cache-Control': 'no-store' } });
}
/** GET /pub/cat · GET /pub/img?h=… · GET /pub/now[?u=chauffeur] */
export async function pub(url, env, deps) {
  const d = { ...deps, cache: deps.cache !== undefined ? deps.cache : typeof caches !== 'undefined' ? caches.default : null };
  try { return url.pathname === '/pub/cat' ? await cat(env, d) : url.pathname === '/pub/now' ? await now(env, d, url.searchParams.get('u') || '') : url.pathname === '/pub/img' ? await imgs(env, d, url.searchParams.get('h') || '') : new Response('{}', { status: 404, headers: CORS }); }
  catch (e) { return new Response('{"err":"busy"}', { status: 503, headers: { ...CORS, 'Cache-Control': 'no-store' } }); }
}
