# Mise à jour après publication : chaque fichier ?v=empreinte a exactement ce contenu (la publication s'arrête sinon) ;
# deux publications du même code donnent les mêmes fichiers (rien n'est retéléchargé pour rien) ;
# appli ouverte pendant une nouvelle publication : le fichier plus récent n'est pas gardé sous l'ancienne empreinte
# et l'appli passe d'elle-même à la nouvelle version (pas d'ancienne version incompatible).
from playwright.sync_api import sync_playwright
import os, re, sys, shutil, subprocess, tempfile, hashlib, threading, http.server, functools
def _root():  # sources du dépôt (run.py copie ce test dans /tmp : on cherche depuis le dossier courant)
    for d in [os.environ.get('SPEED_SRC', ''), os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), os.getcwd()] + [os.path.dirname(os.getcwd())] * 1:
        while d and d != '/':
            if os.path.isfile(os.path.join(d, 'scripts', 'build_site.py')) and os.path.isfile(os.path.join(d, 'sw.js')): return d
            d = os.path.dirname(d)
    raise SystemExit('sources introuvables')
R = _root()
T = tempfile.mkdtemp(); S = os.path.join(T, 'src'); shutil.copytree(R, S, ignore=shutil.ignore_patterns('.git', 'node_modules', '_site', 'tests', 'app-android', 'app-ios'))
# copie de test seulement : le contrôle de version est actif aussi sur « localhost »
p = os.path.join(S, 'js', 'app.js'); t = open(p, encoding='utf-8').read(); assert '/localhost|127\\.0\\.0\\.1/.test(location.hostname)' in t
open(p, 'w', encoding='utf-8').write(t.replace('/localhost|127\\.0\\.0\\.1/.test(location.hostname)', '/^nohost$/.test(location.hostname)'))
def build(out, v):
    r = subprocess.run([sys.executable, os.path.join(S, 'scripts', 'build_site.py'), out, v], capture_output=True, text=True); assert r.returncode == 0, r.stdout + r.stderr; return out
A, A2 = build(os.path.join(T, 'a'), 'aaaaaaaa'), build(os.path.join(T, 'a2'), 'bbbbbbbb')
same = [os.path.relpath(os.path.join(d, f), A) for d, _, fs in os.walk(A) for f in fs if open(os.path.join(d, f), 'rb').read() != open(os.path.join(d, f).replace(A, A2, 1), 'rb').read()]
assert sorted(same) == ['sw.js', 'v.json'], ('même code, deux publications : seuls sw.js et v.json changent', same)
n = 0
for d, _, fs in os.walk(A):
    for f in fs:
        if not f.endswith(('.html', '.js', '.css')): continue
        for m in re.finditer(r'([\w./-]+\.(?:js|css))\?v=([0-9a-f]{10})\b', open(os.path.join(d, f), encoding='utf-8', errors='ignore').read()):
            fp = os.path.normpath(os.path.join(A if f.endswith('.html') else d, m.group(1)))
            if os.path.isfile(fp): n += 1; assert hashlib.sha1(open(fp, 'rb').read()).hexdigest()[:10] == m.group(2), (f, m.group(0))
print('empreintes = contenu :', n, 'références')
# la publication refuse une empreinte qui ne couvre pas tout le contenu
open(p, 'a', encoding='utf-8').write("\nconst __pv = '__' + 'V__';\n")
bad = subprocess.run([sys.executable, os.path.join(S, 'scripts', 'build_site.py'), os.path.join(T, 'x'), 'xxxxxxxx'], capture_output=True, text=True)
minified = bool(shutil.which('esbuild'))
assert (bad.returncode != 0 and 'empreinte' in bad.stdout) or not minified, ('publication bloquée', bad.stdout[-300:])
t = open(p, encoding='utf-8').read(); open(p, 'w', encoding='utf-8').write(t.replace("\nconst __pv = '__' + 'V__';\n", ''))
sp = os.path.join(S, 'js', 'spro.js'); open(sp, 'a', encoding='utf-8').write('\nexport const __pub2 = 2;\n'); C = build(os.path.join(T, 'c'), 'cccccccc')
CUR = os.path.join(T, 'cur'); os.symlink(A, CUR)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=os.path.realpath(CUR), **k)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('', 8777), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
old = re.search(r'spro\.js\?v=([0-9a-f]{10})', open(os.path.join(A, 'js', 'app.js')).read()).group(1)
newa = __import__('json').load(open(os.path.join(C, 'v.json')))['a']; assert os.path.getsize(os.path.join(C, 'js', 'app.js')) > 100000
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for pat in ['**/vendor/firebase/**', '**/gstatic.com/**', '**/arcgisonline.com/**', '**/openstreetmap.org/**', '**/project-osrm.org/**', '**/openstreetmap.de/**', '**/unpkg.com/**']: pg.route(pat, lambda r: r.abort())
    pg.goto('http://localhost:8777/?app=go'); pg.wait_for_timeout(4000); pg.reload(); pg.wait_for_timeout(5000)
    assert pg.evaluate('!!navigator.serviceWorker.controller'), 'service worker actif'
    av = lambda: pg.evaluate("document.querySelector('script[src*=\"app.js\"]').src.split('v=')[1]")
    a0 = av(); os.remove(CUR); os.symlink(C, CUR)  # nouvelle publication pendant que l'appli est ouverte
    pg.evaluate("(h) => fetch('js/spro.js?v=' + h)", old); pg.wait_for_timeout(10000)
    ks = pg.evaluate("async () => { const o = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const k of await c.keys()) if (k.url.includes('spro.js')) o.push(k.url.split('/').pop()); } return o; }")
    a1 = av(); print('app.js', a0, '→', a1, '| attendu', newa, '| spro gardé', ks)
    assert not any(old in k for k in ks), 'fichier plus récent jamais gardé sous l’ancienne empreinte'
    assert a1 == newa, 'appli ouverte passée à la nouvelle version'
    assert not errs, errs; b.close()
srv.shutdown(); shutil.rmtree(T, ignore_errors=True); print('OK tupd')
