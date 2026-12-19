// Banc de mesure du démarrage des 7 applis Speed (Go, Driver, Store, Fleet, Pro, Admin, Support).
// AUCUN accès à la production : le site construit (build_site.py) est servi en local sous le nom speedsweida.com, la connexion
// (Firebase Auth) est imitée et les données viennent de l'émulateur Firestore, avec les VRAIES règles (firestore.rules).
//  - réseau : latence et débit appliqués au niveau TCP (poignées de main comprises), débit partagé entre toutes les connexions ;
//  - téléphone : processeur ralenti 4 fois, écran 390 × 844, identité d'un Android ;
//  - « 1re » ouverture : compte connecté mais rien en cache ; « retour » : l'appli a déjà été ouverte (service worker, cache).
// Usage : firebase emulators:exec --only firestore --project osgo-soueida "node perf/bench.mjs avant=/tmp/a apres=/tmp/b"
// Réglages : PROFILS=wifi,4g,lente  APPS=go,store…  N=3  GOOGLE=reel|bloque|local  SORTIE=fichier.json
import http2 from 'node:http2'; import http from 'node:http'; import net from 'node:net'; import zlib from 'node:zlib';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { execSync } from 'node:child_process';
import { join, extname } from 'node:path'; import { tmpdir } from 'node:os'; import { chromium } from 'playwright';

const PROFILES = { wifi: { rtt: 40, down: 30e6, up: 10e6, cpu: 4, l: 'Wi-Fi (30 Mbit/s, 40 ms)' }, '4g': { rtt: 90, down: 9e6, up: 3e6, cpu: 4, l: '4G (9 Mbit/s, 90 ms)' },
  lente: { rtt: 300, down: 0.7e6, up: 0.3e6, cpu: 4, l: 'Connexion lente (0,7 Mbit/s, 300 ms)' }, pc: { rtt: 40, down: 30e6, up: 10e6, cpu: 1, pc: true, l: 'Ordinateur, Wi-Fi' } };
const E = process.env, N = +(E.N || 3), EMU = E.FIRESTORE_EMULATOR_HOST || '', GOOGLE = E.GOOGLE || 'local', MAX = +(E.MAX || 30000);
const builds = process.argv.slice(2).map(a => { const i = a.indexOf('='); return { n: a.slice(0, i), dir: a.slice(i + 1) }; });
const OWNER = 'fR2BDxSjx6hP5JDmZs4l9LXd7Ws1', NOW = Date.now(), PROJ = 'osgo-soueida', KEY = 'AIzaSyBj2JmKFIIzfe_ZdPNMHOGEJTPRWRQ5WJI';
const ADMIN = (/ADMIN_ROUTE = '([^']+)'/.exec(readFileSync(join(import.meta.dirname, '../../js/config.js'), 'utf8')) || [])[1];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// « prêt » = l'écran utile de l'appli est affiché avec les données de la personne (pas un cadre vide)
const txt = s => `(document.querySelector('${s}')||{}).innerText||''`;
const APPS = {
  go: { l: 'Speed Go', url: '/?app=go', uid: null, ui: `document.querySelectorAll('#cgrid [data-s],#cgrid [data-gx]').length>3`, data: `/Resto \\d/.test(${txt('#v-client')})` },
  driver: { l: 'Speed Driver', url: '/?app=driver', uid: 'drv1', native: true, ui: `!document.querySelector('#v-pro').hidden&&(${txt('#ponl')}).trim().length>1`, data: `!document.querySelector('#v-pro').classList.contains('needreg')&&(${txt('#ponl')}).trim().length>1&&(window.__boot.s||[]).some(x=>x[0]==='data')` },
  store: { l: 'Speed Store', url: '/?app=store', uid: 'res1', ui: `!document.querySelector('#v-resto').hidden&&!document.querySelector('#v-resto').classList.contains('needreg')&&(${txt('#rname2')}).trim().length>1`, data: `/4242/.test(${txt('#rboard')})||/4242/.test((document.querySelector('#rboard')||{}).textContent||'')` },
  fleet: { l: 'Speed Fleet', url: '/?app=fleet', uid: 'flt1', ui: `(${txt('#fleetbody')}).trim().length>40`, data: `/Flotte Banc/.test((document.querySelector('#fleetbody')||{}).textContent||'')` },
  pro: { l: 'Speed Pro', url: '/?app=pro', uid: 'spr1', ui: `(${txt('#sprobody')}).trim().length>40`, data: `/Nabil/.test((document.querySelector('#sprobody')||{}).textContent||'')` },
  admin: { l: 'Speed Admin', url: '/#' + ADMIN, uid: OWNER, ui: `!document.querySelector('#adminbody').hidden&&(${txt('#as-dash')}).trim().length>40`, data: `!document.querySelector('#adminbody').hidden&&(${txt('#as-dash')}).trim().length>40` },
  support: { l: 'Speed Support', url: '/support.html', uid: OWNER, ui: `!document.querySelector('#desk').hidden&&document.querySelector('#desk').children.length>0`, data: `/Lina Banc/.test((document.querySelector('#desk')||{}).textContent||'')` }
};

// ---------- données fictives dans l'émulateur ----------
const enc = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
const HIST = +(E.HIST || 300), NRESTO = +(E.NRESTO || 40);
async function seed() {
  const W = [], put = (p, d) => W.push({ update: { name: `projects/${PROJ}/databases/(default)/documents/${p}`, fields: enc(d).mapValue.fields } });
  put('admins/' + OWNER, { role: 'owner', active: true, name: 'Banc' });
  put('config/tarifs', { comm: 15, rcomm: 10, cur: 'SYP', rate: 134.5 }); put('config/support', { tel: '0990' });
  for (let i = 1; i <= NRESTO; i++) put('restos/' + (i === 1 ? 'res1' : 'r' + i), { name: 'Resto ' + i, owner: 'Banc', phone: '0990', status: 'approved', open: true, at: 'soueida-centre', cui: 'grill', updatedAt: NOW - 864e5, menu: Array.from({ length: 25 }, (_, k) => ({ id: 'm' + k, n: 'Plat ' + k, p: 2 + k % 7, av: true, cat: 'Cat ' + (k % 5), d: 'Description du plat numéro ' + k })) });
  put('private/res1', { role: 'resto', login: 'res1@banc.test', resto: { fn: 'Sami', ln: 'B', ph: '0990', rn: 'Resto 1', ra: 'soueida-centre' } });
  put('private/drv1', { role: 'pro', login: 'drv1@banc.test', pro: { fn: 'Karim', ln: 'B', ph: '0991', em: 'k@banc.test' } });
  put('private/flt1', { role: 'fleet', login: 'flt1@banc.test', fleet: { fn: 'Wissam', co: 'Flotte Banc', ph: '0992' } });
  put('private/spr1', { role: 'pro', login: 'spr1@banc.test', pro: { fn: 'Nabil', ln: 'B', ph: '0993', em: 'n@banc.test' } });
  put('pros/drv1', { name: 'Karim B', status: 'approved', online: false, skills: ['taxi', 'food'], at: 'soueida-centre', av: 'x', fleet: 'flt1', fleetName: 'Flotte Banc', veh: 1, updatedAt: NOW });
  put('pros/spr1', { name: 'Nabil B', status: 'approved', online: false, skills: ['plumb', 'elec'], at: 'soueida-centre', av: 'x', updatedAt: NOW });
  for (let i = 2; i < 30; i++) put('pros/d' + i, { name: 'Chauffeur ' + i, status: 'approved', online: i % 2 === 0, skills: ['taxi', 'food'], at: 'soueida-centre', updatedAt: NOW - i * 1e5 });
  put('fleets/flt1', { name: 'Flotte Banc', owner: 'Wissam', phone: '0992', status: 'approved', nv: 4, code: 'ABC234', share: 20, vehicles: [{ id: 'v1', plate: '1234', model: 'Kia', type: 0 }] });
  for (let i = 0; i < HIST; i++) { const food = i % 2 === 0, cur = i < 2; put('orders/o' + String(i).padStart(4, '0'), { service: food ? 'food' : 'taxi', cid: 'cli' + i % 9, cname: 'Lina', from: 'soueida-centre', to: 'shahba', status: cur ? 0 : 3, km: 4, createdAt: NOW - i * 36e5, no: i === 0 ? '4242' : String(1000 + i), pay: 'cash', total: 7.5, ...(food ? { rid: 'res1', rname: 'Resto 1', sub: 6, fee: 1.5, rstatus: cur ? 'new' : 'ready', items: [{ mid: 'm1', n: 'Plat 1', p: 2, q: 3 }] } : {}), ...(cur ? {} : { pid: 'drv1', pname: 'Karim', fleet: 'flt1', doneAt: NOW - i * 36e5 + 18e5 }) }); }
  put('sup/s1', { uid: 'cli1', name: 'Lina Banc', role: 'client', app: 'go', st: 'open', upd: NOW, at: NOW, last: 'Bonjour' });
  for (let i = 0; i < W.length; i += 400) { const r = await fetch(`http://${EMU}/v1/projects/${PROJ}/databases/(default)/documents:commit`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: W.slice(i, i + 400) }) }); if (!r.ok) throw new Error('émulateur : ' + await r.text()); }
  console.log(`émulateur : ${W.length} documents fictifs (${NRESTO} restaurants, ${HIST} commandes)`);
}

// ---------- serveur local (HTTP/2 + brotli, comme Cloudflare) ----------
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (uid, anon) => { const t = Math.floor(Date.now() / 1000); return b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + PROJ, aud: PROJ, auth_time: t, user_id: uid, sub: uid, iat: t, exp: t + 3600, ...(anon ? {} : { email: uid + '@banc.test', email_verified: true }), firebase: { identities: {}, sign_in_provider: anon ? 'anonymous' : 'password' } }) + '.'; };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wav': 'audio/wav' };
let ROOT = '', stats = null, HI = 0, STALL = null, stalled = 0; const BR = new Map();
const tmp = mkdtempSync(join(tmpdir(), 'banc-'));
execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${tmp}/k.pem -out ${tmp}/c.pem -days 2 -subj /CN=speedsweida.com -addext "subjectAltName=DNS:speedsweida.com,DNS:*.speedsweida.com,DNS:*.googleapis.com,DNS:apis.google.com,DNS:*.gstatic.com,DNS:*.firebaseapp.com,DNS:*.arcgisonline.com,DNS:*.openstreetmap.org"`, { stdio: 'ignore' });
const SPKI = execSync(`openssl x509 -in ${tmp}/c.pem -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl base64`).toString().trim(); // certificat de test accepté sans désactiver le cache
const TILE = Buffer.alloc(14000, 7);
function count(chunk) { if (!stats) return; const s = chunk.toString('latin1'); stats.reads += (s.match(/"documentChange"/g) || []).length; }
const srv = http2.createSecureServer({ key: readFileSync(tmp + '/k.pem'), cert: readFileSync(tmp + '/c.pem'), allowHTTP1: true }, (q, r) => {
  q.on('error', () => {}); r.on('error', () => {});
  const host = String(q.headers[':authority'] || q.headers.host || '').split(':')[0], url = new URL(q.url, 'https://x'), p = url.pathname, cors = { 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-headers': q.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': '*', 'access-control-max-age': '3600' };
  if (STALL && STALL.test(p)) { STALL = null; stalled++; return; } // panne du 17/12 : cette réponse n'arrive jamais (le fichier redemandé arrive)
  if (stats) stats.req[host] = (stats.req[host] || 0) + 1;
  const json = (o, c = 200) => { r.writeHead(c, { 'content-type': 'application/json', ...cors }); r.end(JSON.stringify(o)); };
  if (q.method === 'OPTIONS') { r.writeHead(204, cors); r.end(); return; }
  if (host === 'identitytoolkit.googleapis.com' || host === 'securetoken.googleapis.com') {
    let b = ''; q.on('data', d => b += d); q.on('end', () => {
      if (p.endsWith('accounts:signUp')) { const u = 'anon' + Math.random().toString(36).slice(2, 10); return json({ idToken: jwt(u, true), refreshToken: 'R:' + u, expiresIn: '3600', localId: u }); }
      if (p.endsWith('accounts:lookup')) { let u = 'x'; try { u = JSON.parse(Buffer.from(JSON.parse(b).idToken.split('.')[1], 'base64url')).sub; } catch (e) {} return json({ users: [{ localId: u, ...(u.startsWith('anon') ? {} : { email: u + '@banc.test', emailVerified: true, providerUserInfo: [{ providerId: 'password', email: u + '@banc.test', federatedId: u, rawId: u }], passwordHash: 'x' }), lastLoginAt: String(NOW), createdAt: String(NOW) }] }); }
      if (p.endsWith('/token')) { const u = (new URLSearchParams(b).get('refresh_token') || 'R:x').slice(2), k = jwt(u, u.startsWith('anon')); return json({ access_token: k, id_token: k, refresh_token: 'R:' + u, expires_in: '3600', token_type: 'Bearer', user_id: u }); }
      json({ authorizedDomains: ['speedsweida.com'] }); });
    return;
  }
  if (host === 'firestore.googleapis.com') {
    if (!EMU) return; // sans émulateur : Firestore muet (pire cas)
    const h = { ...q.headers }; for (const k of Object.keys(h)) if (k.startsWith(':') || k === 'connection' || k === 'accept-encoding') delete h[k]; h.host = EMU;
    const [eh, ep] = EMU.split(':'), u = http.request({ host: eh, port: +ep, method: q.method, path: q.url, headers: h }, x => { const o = {}; for (const [k, v] of Object.entries(x.headers)) if (!['connection', 'transfer-encoding', 'keep-alive'].includes(k)) o[k] = v; r.writeHead(x.statusCode, { ...cors, ...o }); if (r.flushHeaders) r.flushHeaders(); x.on('data', d => { count(d); r.write(d); }); x.on('end', () => r.end()); });
    u.on('error', () => { try { r.writeHead(502); r.end(); } catch (e) {} }); q.pipe(u); r.on('close', () => u.destroy()); return;
  }
  if (host !== 'speedsweida.com') { if (/arcgis|openstreetmap/.test(host)) { r.writeHead(200, { 'content-type': 'image/png', ...cors }); r.end(TILE); return; } return json({ ok: false }, 200); }
  let f = join(ROOT, decodeURIComponent(p)); if (p.endsWith('/')) f = join(f, 'index.html');
  if (!existsSync(f) || !extname(f)) { r.writeHead(404); r.end(); return; }
  const ext = extname(f), cc = /^\/(js|css|fonts)\//.test(p) ? 'public, max-age=31536000, immutable' : /^\/(icons|sounds)\//.test(p) ? 'public, max-age=86400' : 'no-cache', h = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cc };
  let body; if (/\.(html|js|css|json|webmanifest|svg|wav)$/.test(f)) { if (!BR.has(f)) BR.set(f, zlib.brotliCompressSync(readFileSync(f), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })); body = BR.get(f); h['content-encoding'] = 'br'; } else body = readFileSync(f);
  h['content-length'] = body.length;
  // priorités HTTP/2 respectées (comme Cloudflare) : un fichier en priorité basse part après ceux de l'interface
  const low = /u=[4-7]/.test(String(q.headers.priority || '')); if (!low) { HI++; r.on('close', () => { HI--; }); }
  const go = () => { if (low && HI > 0 && !r.destroyed) return setTimeout(go, 15); if (!r.destroyed) { r.writeHead(200, h); r.end(body); } }; low ? setTimeout(go, 15) : go();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));

// ---------- réseau simulé : mandataire TCP (aller-retour + débit partagé) ----------
let prof = PROFILES.wifi; const lanes = { down: 0, up: 0 };
function pipeSlow(from, to, lane) {
  const Q = []; let last = 0, timer = null, ended = false; // file ordonnée : un paquet n'en dépasse jamais un autre
  const flush = () => { timer = null; const now = Date.now(); while (Q.length && Q[0][0] <= now + 0.5) { const c = Q.shift()[1]; if (!to.destroyed) to.write(c); } if (Q.length) timer = setTimeout(flush, Math.max(1, Q[0][0] - now)); else if (ended) to.end(); };
  from.on('data', d => { for (let o = 0; o < d.length; o += 4096) { const c = d.subarray(o, o + 4096), now = Date.now(); lanes[lane] = Math.max(lanes[lane], now) + c.length * 8000 / prof[lane]; last = Math.max(last, lanes[lane] + prof.rtt / 2); if (lane === 'down' && stats) stats.bytes += c.length; Q.push([last, c]); }
    if (!timer) timer = setTimeout(flush, Math.max(0, Q[0][0] - Date.now())); if (lanes[lane] - Date.now() > 400) { from.pause(); setTimeout(() => from.resume(), 200); } });
  const end = () => { ended = true; if (!timer) flush(); }; from.on('end', end); from.on('close', end); from.on('error', () => to.destroy());
}
const relay = (host, port) => new Promise(ok => { const s = net.createServer({ pauseOnConnect: true }, c => { c.on('error', () => {}); if (!host) { c.resume(); return; } // hôte muet : accepte la connexion, ne répond jamais
    setTimeout(() => { const u = net.connect(port, host); u.on('error', () => c.destroy()); pipeSlow(c, u, 'up'); pipeSlow(u, c, 'down'); c.resume(); }, prof.rtt); }); s.listen(0, '127.0.0.1', () => ok(s.address().port)); });
const MAIN = await relay('127.0.0.1', srv.address().port), map = [];
for (const h of ['apis.google.com', PROJ + '.firebaseapp.com', 'www.gstatic.com', 'ssl.gstatic.com']) map.push(GOOGLE === 'reel' ? `MAP ${h} 127.0.0.1:${await relay(h, 443)}` : GOOGLE === 'bloque' ? `MAP ${h} 127.0.0.1:${await relay(null)}` : `MAP ${h} 127.0.0.1:${MAIN}`);
map.push(`MAP * 127.0.0.1:${MAIN}`);

// ---------- une ouverture ----------
const browser = await chromium.launch({ executablePath: E.CHROME || undefined, args: ['--host-resolver-rules=' + map.join(','), '--ignore-certificate-errors-spki-list=' + SPKI, '--no-proxy-server', '--disable-quic'] });
const UA = 'Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const probe = a => `(()=>{window.__m={};window.__acct=()=>true;const T={ui:()=>${a.ui},data:()=>${a.data}};const f=()=>{for(const k in T)if(!__m[k]){try{if(T[k]())__m[k]=performance.now()}catch(e){}}if(!__m.ui||!__m.data)setTimeout(f,30)};f();addEventListener('load',()=>{__m.load=performance.now()});
 new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='first-contentful-paint')__m.fcp=e.startTime}).observe({type:'paint',buffered:true});__m.lt=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lt+=Math.max(0,e.duration-50)}).observe({type:'longtask',buffered:true})}catch(e){}})()`;
async function context(a) {
  const ctx = await browser.newContext({ viewport: prof.pc ? { width: 1280, height: 860 } : { width: 390, height: 844 }, userAgent: prof.pc ? undefined : UA, isMobile: !prof.pc, hasTouch: !prof.pc, locale: 'ar' });
  if (a.uid) { // session déjà ouverte : même enregistrement que le SDK Firebase (IndexedDB)
    const keep = prof; prof = { ...prof, rtt: 0, down: 1e9, up: 1e9 }; const s = await ctx.newPage(); await s.goto('https://speedsweida.com/manifest.webmanifest');
    const t = jwt(a.uid, false), u = { uid: a.uid, email: a.uid + '@banc.test', emailVerified: true, isAnonymous: false, providerData: [{ providerId: 'password', uid: a.uid, email: a.uid + '@banc.test', displayName: null, phoneNumber: null, photoURL: null }], stsTokenManager: { refreshToken: 'R:' + a.uid, accessToken: t, expirationTime: Date.now() + (E.EXPIRE ? -1000 : 3600e3) }, createdAt: String(NOW), lastLoginAt: String(NOW), apiKey: KEY, appName: '[DEFAULT]' };
    await s.evaluate(([k, v]) => new Promise((ok, ko) => { localStorage.setItem('osgo-known', '1'); const q = indexedDB.open('firebaseLocalStorageDb', 1); q.onupgradeneeded = () => q.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' }); q.onerror = ko; q.onsuccess = () => { const x = q.result.transaction('firebaseLocalStorage', 'readwrite'); x.objectStore('firebaseLocalStorage').put({ fbase_key: `firebase:authUser:${k}:[DEFAULT]`, value: v }); x.oncomplete = () => { q.result.close(); ok(); }; }; }), [KEY, u]);
    await s.close(); prof = keep; }
  return ctx;
}
async function open(ctx, a) {
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  if (a.native) await pg.addInitScript(`window.Capacitor={isNativePlatform:()=>true,Plugins:{},nativePromise:()=>Promise.reject(new Error('banc')),registerPlugin:()=>({})}`);
  await pg.addInitScript(probe(a)); const cdp = await ctx.newCDPSession(pg); if (prof.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  stats = { bytes: 0, reads: 0, req: {} }; const me = stats; await pg.goto('https://speedsweida.com' + a.url, { waitUntil: 'commit', timeout: MAX }).catch(e => errs.push(String(e).slice(0, 90)));
  const t0 = Date.now(); let m = {}, vu = 0; while (Date.now() - t0 < MAX) { await sleep(150); m = await pg.evaluate('window.__m').catch(() => m) || m; if (m.ui) vu = vu || Date.now() - t0; if (m.ui && m.data && m.load) break; }
  if (m.ui) { m.depuis = vu; m.depuisLoad = Date.now() - t0; } // temps réel écoulé, rechargement compris
  const bytesReady = me.bytes; await sleep(prof.rtt > 200 ? 5000 : 2500);
  const boot = await pg.evaluate(`(window.__boot||{s:[]}).s.map(x=>x.join(':')).join(' ')`).catch(() => ''), cnt = { bytes: bytesReady, reads: me.reads, req: Object.values(me.req).reduce((x, y) => x + y, 0), gapi: me.req['apis.google.com'] || 0 };
  if (!m.data && m.load) errs.push('données non vues : ' + await pg.evaluate(`[...document.querySelectorAll('body>[id^=v-],#desk,#sdlogin')].filter(e=>!e.hidden).map(e=>e.id+'['+e.className+'] '+e.innerText.replace(/\\s+/g,' ').slice(0,260)).join(' || ')+' WERR '+JSON.stringify(window.__werr||{})`).catch(e => String(e)));
  return { pg, r: { ...m, ...cnt, boot, errs } };
}
// fermeture comme dans la réalité : la page est quittée avant d'être fermée (Firestore rend sa place ; sinon 5 s d'attente artificielle)
const leave = async pg => { await pg.goto('about:blank').catch(() => {}); await sleep(300); await pg.close(); };
const med = L => { const v = L.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };
const sum = L => ({ ...Object.fromEntries(['fcp', 'ui', 'data', 'load', 'lt', 'bytes', 'reads', 'req'].map(k => [k, med(L.map(x => x[k]))])), n: L.length, echecs: L.filter(x => !x.ui).length, boot: L[0].boot, errs: [...new Set(L.flatMap(x => x.errs))] });
if (EMU) await seed();
const OUT = [];
for (const pn of (E.PROFILS || 'wifi,4g,lente').split(',')) for (const an of (E.APPS || Object.keys(APPS).join()).split(',')) for (const b of builds) {
  prof = PROFILES[pn]; ROOT = b.dir; const a = APPS[an], C = [], W = [];
  for (let i = 0; i < N; i++) { const ctx = await context(a); const x = await open(ctx, a); C.push(x.r); if (E.SHOT && i === 0) await x.pg.screenshot({ path: `${E.SHOT}/${b.n}-${pn}-${an}.png` }); await leave(x.pg);
    const y = await open(ctx, a); W.push(y.r); if (E.SHOT && i === 0) await y.pg.screenshot({ path: `${E.SHOT}/${b.n}-${pn}-${an}-retour.png` }); await ctx.close(); }
  const row = { version: b.n, profil: pn, appli: an, froid: sum(C), retour: sum(W) }; OUT.push(row);
  const s = x => x == null ? '   —  ' : (x / 1000).toFixed(2).padStart(6), f = x => `1er affichage ${s(x.fcp)} · utilisable ${s(x.ui)} · données ${s(x.data)} · load ${s(x.load)} · ${Math.round(x.bytes / 1024)} Ko · ${x.reads} lect. · ${x.req} req.${x.echecs ? ' · ÉCHECS ' + x.echecs : ''}`;
  console.log(`${pn.padEnd(5)} ${an.padEnd(7)} ${b.n.padEnd(6)} 1re    ${f(row.froid)}\n${' '.repeat(21)}retour ${f(row.retour)}`); if (E.BOOT) console.log('   ', row.froid.boot, '|', row.retour.boot); const er = [...row.froid.errs, ...row.retour.errs]; if (er.length) console.log('    erreurs :', er.slice(0, 4).join(' | '));
}
// ---------- cas particuliers ----------
if (E.CAS) { prof = PROFILES['4g'];
  for (const [l, re] of [['une image bloquée', /taxi\.webp$/], ['une feuille de style bloquée', /^\/css\//], ['un module JavaScript bloqué', /^\/js\/(maps|part4)\.js$/]]) for (const b of builds) for (const an of ['store', 'go']) {
    ROOT = b.dir; const ctx = await context(APPS[an]); STALL = re; stalled = 0; const x = await open(ctx, APPS[an]), s = v => v == null ? '> ' + MAX / 1000 + ' s' : (v / 1000).toFixed(2) + ' s';
    const nav = await x.pg.evaluate(`sessionStorage.getItem('osgo-relance')`).catch(() => null); STALL = null;
    console.log(`PANNE ${l} · ${an} · ${b.n} : ${stalled ? '' : '(fichier non demandé) '}utilisable ${s(nav ? x.r.depuis : x.r.ui)} · load ${s(nav ? x.r.depuisLoad : x.r.load)}${nav ? ' (rechargée une fois par le garde-fou)' : ''}`); await leave(x.pg); await ctx.close(); }
  for (const b of builds) { ROOT = b.dir; const ctx = await context({ uid: OWNER }), x = await open(ctx, { ...APPS.store, ui: `document.querySelector('#v-resto').classList.contains('needreg')&&/🔒/.test(document.querySelector('#reg-resto').innerText)`, data: '__m.ui' });
    console.log(`ADMIN dans Speed Store · ${b.n} : écran « compte administrateur » ${x.r.ui ? 'affiché' : 'ABSENT'} · reconnu ${await x.pg.evaluate(`localStorage.getItem('osgo-adm')||'-'`)}`); await leave(x.pg); await ctx.close(); }
}
// ---------- plusieurs personnes en même temps ----------
if (+E.SIMUL) for (const b of builds) { prof = { ...PROFILES['4g'], down: 100e6, up: 30e6, cpu: 1 }; ROOT = b.dir; const K = +E.SIMUL, keys = Object.keys(APPS), t0 = Date.now();
  const L = await Promise.all(Array.from({ length: K }, async (_, i) => { const a = APPS[keys[i % keys.length]], ctx = await context(a), x = await open(ctx, a); await ctx.close(); return x.r; }));
  const row = { version: b.n, profil: 'simultane', appli: K + ' personnes', froid: sum(L) }; OUT.push(row); console.log(`${K} personnes en même temps, ${b.n} : médiane utilisable ${(row.froid.ui / 1000).toFixed(2)} s, la plus lente ${(Math.max(...L.map(x => x.ui || MAX)) / 1000).toFixed(2)} s, échecs ${row.froid.echecs}, erreurs JS ${row.froid.errs.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }
if (E.SORTIE) writeFileSync(E.SORTIE, JSON.stringify(OUT));
console.log('RAPPORT_PERF ' + JSON.stringify(OUT.map(({ froid: { boot, ...f }, retour, ...x }) => ({ ...x, froid: f, ...(retour ? { retour: (({ boot, ...z }) => z)(retour) } : {}) }))));
await browser.close(); rmSync(tmp, { recursive: true, force: true }); process.exit(0);
