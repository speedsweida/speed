# Comparaison des deux hébergements de Speed (lecture seule, aucun compte, aucune donnée touchée) :
#   domaine speedsweida.com (servi par Cloudflare depuis la migration du domaine)  ↔  Cloudflare Pages direct (speedsweida.pages.dev)
#   GitHub Pages reste publié en secours : son état est contrôlé par scripts/migration_check.py (section « Secours GitHub Pages »).
# 1. mêmes fichiers servis (empreinte du contenu), mêmes types, en-têtes de cache et de sécurité ;
# 2. chaque appli (Go, Driver, Store, Fleet, Pro, Support, Admin) démarre sans erreur sur Cloudflare (base Firebase bloquée : mode démo) ;
# 3. Firebase accepte le domaine (liste des domaines autorisés, lue sans se connecter) ; services Cloudflare (Worker) joignables depuis ce domaine ;
# 4. temps de réponse depuis la machine de test.
import hashlib, json, os, re, sys, time, urllib.request, urllib.error, ssl
GH, CF = os.environ.get('GH_HOST', 'https://speedsweida.com'), os.environ.get('CF_HOST', 'https://speedsweida.pages.dev')
EXTRA = [h for h in os.environ.get('CF_EXTRA', 'https://pro.speedsweida.com').split(',') if h]
ok_all = True
def get(url, method='GET', headers=None, follow=True):
    req = urllib.request.Request(url, method=method, headers={'User-Agent': 'speed-hosting-check', **(headers or {})})
    class NoRedir(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    op = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedir)
    t0 = time.time()
    try:
        r = op.open(req, timeout=30); b = r.read() if method == 'GET' else b''; return r.status, dict(r.headers), b, time.time() - t0, r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read() if method == 'GET' else b'', time.time() - t0, url
def mark(ok, msg):
    global ok_all
    if not ok: ok_all = False
    print(('  ✔ ' if ok else '  ✘ ') + msg)
# ---------- 1. mêmes fichiers ----------
st, _, vb, _, _ = get(CF + '/v.json?d=%d' % time.time()); V = json.loads(vb).get('v') if st == 200 else ''
st2, _, vb2, _, _ = get(GH + '/v.json?d=%d' % time.time()); V2 = json.loads(vb2).get('v') if st2 == 200 else ''
print(f'Version : speedsweida.com {V2} · speedsweida.pages.dev {V}'); mark(V and V == V2, 'les deux hébergements servent la même version')
paths = ['/', '/index.html', '/driver/', '/store/', '/fleet/', '/pro/', '/support.html', '/legal.html', '/diag.html', '/share.html', '/rules.html', '/firestore.rules',
         '/sw.js', '/v.json', '/manifest.webmanifest', '/manifest-driver.webmanifest', '/manifest-store.webmanifest', '/manifest-fleet.webmanifest', '/manifest-pro.webmanifest',
         f'/js/app.js?v={V}', f'/js/store.js?v={V}', f'/js/admin.js?v={V}', f'/js/connect.js?v={V}', '/css/app.css?d=%d' % time.time(), '/icons/icon-192.png', '/apk/version.json', '/js/vendor/firebase/firebase-app.js', '/404.html']
# fichiers JS/CSS réellement référencés par la page (au cas où la liste ci-dessus serait incomplète)
_, _, page, _, _ = get(CF + '/')
for m in re.findall(r'(?:src|href)="([^"]+\.(?:js|css)(?:\?v=[^"]*)?)"', page.decode('utf-8', 'ignore')):
    if not m.startswith('http'): p = '/' + m.lstrip('./'); paths.append(p) if p not in paths else None
print(f'\n1. Fichiers comparés : {len(paths)}')
diff = []
for p in paths:
    a, b = get(GH + p), get(CF + p)
    # Cloudflare Web Analytics (gratuit) insère, sur les domaines speedsweida.com seulement (pas sur *.pages.dev), son script de mesure
    # juste avant </body>, suivi d'UN saut de ligne qu'il ajoute lui-même : on retire exactement ce que Cloudflare ajoute (balise + ce saut
    # de ligne), rien d'autre, pour que toute vraie différence de code reste visible (cas de share.html, où </script></body> se touchent).
    strip = lambda x: re.sub(rb'\s+', b' ', re.sub(rb'<script[^>]*static\.cloudflareinsights\.com[^>]*>\s*</script>\n?', b'', x))
    a, b = (a[0], a[1], strip(a[2])) + a[3:], (b[0], b[1], strip(b[2])) + b[3:]
    if a[0] != b[0] or hashlib.sha256(a[2]).hexdigest() != hashlib.sha256(b[2]).hexdigest():
        diff.append(f'{p} : speedsweida.com {a[0]} ({len(a[2])} o) · pages.dev {b[0]} ({len(b[2])} o)')
        if p == '/':
            import difflib
            d = [l for l in difflib.unified_diff(a[2].decode('utf-8', 'ignore').splitlines(), b[2].decode('utf-8', 'ignore').splitlines(), lineterm='', n=0) if l[:1] in '+-' and l[:3] not in ('+++', '---')]
            diff.extend('   ' + l[:220] for l in d[:8])
    ta, tb = (a[1].get('Content-Type') or '').split(';')[0], (b[1].get('Content-Type') or '').split(';')[0]
    if ta != tb and not (p.endswith('.rules') or p.endswith('.webmanifest')): diff.append(f'{p} : type speedsweida.com {ta} · pages.dev {tb}')
# Intégrité : chaque fichier versionné (?v=empreinte de 10 caractères) doit avoir exactement ce contenu sur les deux hébergements
# (l'empreinte = début du SHA-1 du fichier publié). Une copie ancienne gardée sous la même empreinte serait détectée ici.
_integ, _nv = [], 0
for p in paths:
    m = re.search(r'\?v=([0-9a-f]{10})$', p)
    if not m: continue
    for host in (GH, CF):
        r = get(host + p); _nv += 1
        if r[0] != 200 or hashlib.sha1(r[2]).hexdigest()[:10] != m.group(1): _integ.append(f'{host.split("//")[1]}{p} : contenu ≠ empreinte (HTTP {r[0]})')
mark(not _integ, f'empreintes vérifiées : {_nv} fichiers servis = leur contenu' if not _integ else 'empreintes fausses :\n      ' + '\n      '.join(_integ))
mark(not diff, 'contenu identique sur les deux hébergements' if not diff else 'différences :\n      ' + '\n      '.join(diff))
for p in ['/js/app.js?v=' + V, '/', '/sw.js']:
    h = get(CF + p)[1]; print(f'  Cloudflare {p} → Cache-Control: {h.get("Cache-Control", "—")}')
for name in ['SpeedGo', 'SpeedDriver', 'SpeedStore', 'SpeedFleet', 'SpeedPro', 'Speed']:
    s = get(CF + f'/apk/{name}.apk', 'HEAD'); mark(s[0] == 200, f'APK {name}.apk sur Cloudflare : {s[0]}, {int(s[1].get("Content-Length", 0)) // 1024} Ko')
r = get(CF + '/index.html', follow=False); print(f'  /index.html sur Cloudflare : {r[0]} {r[1].get("Location", "")} (Cloudflare retire « .html » : liens internes à vérifier)')
r = get(CF + '/rules.html', follow=False); print(f'  /rules.html sur Cloudflare : {r[0]} {r[1].get("Location", "")}')
r = get(CF + '/page-inexistante.js'); mark(r[0] == 404, f'fichier inexistant : {r[0]} (doit être 404, pas la page d’accueil)')
sec = {k.lower(): v for k, v in get(CF + '/')[1].items()}; mark(all(sec.get(k) for k in ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options']), 'en-têtes de sécurité présents'); print('  En-têtes de sécurité Cloudflare : ' + ', '.join(f'{k}={sec.get(k.lower())}' for k in ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy'] if sec.get(k.lower())) or '  (aucun)')
# ---------- 3. Firebase et services ----------
print('\n3. Firebase et services')
# réglages lus dans le dépôt (le fichier publié est minifié : noms raccourcis) ; sinon le fichier publié
try: cfgjs = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'js', 'config.js'), encoding='utf-8').read()
except Exception: cfgjs = get(CF + f'/js/config.js?v={V}')[2].decode()
key = re.search(r'apiKey:\s*"([^"]+)"', cfgjs).group(1)
ADMIN = (re.search(r"ADMIN_ROUTE = '([^']+)'", cfgjs) or [None, ''])[1]   # jamais affiché dans le journal
for host in [GH, CF] + EXTRA + ['https://support.speedsweida.com']:
    s, h, b, _, _ = get(f'https://identitytoolkit.googleapis.com/v1/projects?key={key}', headers={'Referer': host + '/', 'Origin': host})
    dom = json.loads(b).get('authorizedDomains', []) if s == 200 else []
    hn = host.split('//')[1]
    mark(s == 200, f'Firebase accepte les demandes venant de {hn} (clé du projet) : HTTP {s}' + ('' if s == 200 else ' ' + b.decode()[:160]))
    if s == 200: mark(hn in dom, f'{hn} dans les domaines autorisés de Firebase Auth' + ('' if hn in dom else f' (liste : {", ".join(dom)})'))
for u, path in [(re.search(r"SEC_URL = '([^']+)'", cfgjs).group(1), '/health'), (re.search(r"TOPUP_URL = '([^']+)'", cfgjs).group(1), '/')]:
    for host in [GH, CF]:
        s, h, _, dt, _ = get(u + '/v/send', 'OPTIONS', {'Origin': host, 'Access-Control-Request-Method': 'POST'})
        mark(s in (200, 204) and h.get('Access-Control-Allow-Origin') == host, f'{u.split("//")[1].split(".")[0]} accepte {host.split("//")[1]} (CORS {s}, {h.get("Access-Control-Allow-Origin")})')
# ---------- inventaire DNS (à recopier tel quel chez Cloudflare avant de changer les serveurs de noms) ----------
import subprocess
print('\nInventaire DNS actuel de speedsweida.com (serveur 1.1.1.1)')
names = ['speedsweida.com', 'www', 'pro', 'support', 'driver', 'store', 'fleet', 'mail', 'webmail', 'autodiscover', 'autoconfig', 'ftp', '_dmarc', 'ovhmo-selector-1._domainkey', 'ovhmo-selector-2._domainkey', '_autodiscover._tcp', '_imaps._tcp', '_submission._tcp']
for n in names:
    fq = n if n.endswith('speedsweida.com') else n + '.speedsweida.com'
    for t in (['NS', 'SOA', 'A', 'AAAA', 'MX', 'TXT', 'CAA'] if n == 'speedsweida.com' else ['CNAME', 'A', 'TXT'] if not n.startswith('_') or n == '_dmarc' else ['SRV']):
        out = subprocess.run(['dig', '+short', '@1.1.1.1', fq, t], capture_output=True, text=True).stdout.strip().replace('\n', ' | ')
        if out: print(f'  {fq:42} {t:5} {out}')
ds = subprocess.run(['dig', '+short', '@1.1.1.1', 'speedsweida.com', 'DS'], capture_output=True, text=True).stdout.strip()
print(f'  DNSSEC (enregistrement DS chez le registre) : {ds or "aucun — le changement de serveurs de noms ne demande pas de le désactiver"}')
print('\nSous-domaines web aujourd’hui')
for n in ['www', 'pro', 'support', 'driver', 'store', 'fleet']:
    try: s0, h0, _, _, u0 = get(f'https://{n}.speedsweida.com/'); print(f'  {n}.speedsweida.com → {s0} {h0.get("Server", "")} {u0 if u0 != f"https://{n}.speedsweida.com/" else ""}')
    except Exception as e: print(f'  {n}.speedsweida.com → injoignable ({str(e)[:80]})')
# ---------- 4. temps de réponse ----------
print('\n4. Temps de réponse (machine de test GitHub, 5 essais, médiane)')
for host in [GH, CF] + EXTRA:
    T = sorted(get(host + f'/?t={i}')[3] for i in range(5)); print(f'  {host.split("//")[1]} : page {T[2]*1000:.0f} ms')
    T = sorted(get(host + f'/js/app.js?v={V}&t={i}')[3] for i in range(5)); print(f'  {host.split("//")[1]} : app.js {T[2]*1000:.0f} ms')
# ---------- 2. démarrage des applis sur Cloudflare ----------
print('\n2. Démarrage des applis sur Cloudflare (Firebase bloqué : mode démo, aucune donnée touchée)')
from playwright.sync_api import sync_playwright
apps = [('Speed Go', '/?app=go', '#v-client'), ('Speed Driver', '/?app=driver', '#v-pro'), ('Speed Store', '/?app=store', '#v-resto'), ('Speed Fleet', '/fleet/', '#v-fleet'), ('Speed Pro', '/pro/', '#v-spro'),
        ('Page Driver', '/driver/', 'body'), ('Page Store', '/store/', 'body'), ('Speed Support', '/support.html', 'body'), ('Diagnostic', '/diag.html', 'body'), ('Règles', '/rules.html', 'body')]
if ADMIN: apps.append(('Administration', '/#' + ADMIN, '#v-admin'))
with sync_playwright() as p:
    b = p.chromium.launch()
    for host in [CF] + EXTRA:
        for name, path, sel in apps:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
            pg.on('console', lambda m: errs.append('console: ' + m.text[:160]) if m.type == 'error' and 'firebase' not in m.text.lower() and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text else None)
            pg.route('**/vendor/firebase/**', lambda r: r.abort()); pg.route('**/*.googleapis.com/**', lambda r: r.abort())
            t0 = time.time()
            try: pg.goto(host + path, wait_until='load', timeout=45000); pg.wait_for_timeout(2500); vis = pg.is_visible(sel) if sel != 'body' else True
            except Exception as e: vis = False; errs.append(str(e)[:160])
            sw = pg.evaluate("navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => !!r) : false") if path.startswith('/?') or path.endswith('/') else None
            errs = [e.replace(ADMIN, '…') for e in errs] if ADMIN else errs
            mark(vis and not errs, f'{host.split("//")[1]} {name} : {"affichée" if vis else "NON affichée"} en {time.time()-t0:.1f} s' + (f', service worker {"actif" if sw else "absent"}' if sw is not None else '') + (f' — {errs[:2]}' if errs else ''))
            ctx.close()
    b.close()
print('\nRÉSULTAT :', 'tout est conforme' if ok_all else 'des points sont à corriger (✘)')
sys.exit(0 if ok_all else 1)
