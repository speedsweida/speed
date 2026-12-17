# Prépare le site publié (dossier _site) : Speed Go (racine), Speed Driver (/driver/), Speed Store (/store/)
import os, shutil, sys, json, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else f'{R}/_site'; V = sys.argv[2] if len(sys.argv) > 2 else 'dev'
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
for f in ['index.html', 'support.html', 'legal.html', 'diag.html', 'share.html', 'rules.html', 'firestore.rules', 'manifest.webmanifest', 'sw.js', '_headers', '404.html']: shutil.copy(f'{R}/{f}', out)
for d in ['css', 'js', 'icons', 'img', 'sounds', 'fonts']: shutil.copytree(f'{R}/{d}', f'{out}/{d}')
APPS = {'go': ('Speed Go', 'client', '#00c2ff', 'Taxi, repas, colis et services à Soueïda.'),
        'driver': ('Speed Driver', 'pro', '#0b0b0b', 'L’application des chauffeurs et prestataires Speed.'),
        'store': ('Speed Store', 'resto', '#0f5a3a', 'L’application des restaurants et commerces Speed.'),
        'fleet': ('Speed Fleet', 'fleet', '#1d3fbf', 'L’espace des propriétaires de flotte Speed.'),
        'pro': ('Speed Pro', 'spro', '#6d28d9', 'L’application des prestataires professionnels Speed (سبيد برو).')}
base = open(f'{out}/index.html').read()
for app, (name, view, color, desc) in APPS.items():
    json.dump({'name': name + ' – Soueïda', 'short_name': name, 'description': desc, 'id': f'./{app}/', 'start_url': f'./{"" if app == "go" else app + "/"}?app={app}#{view}',
               'scope': './' if app == 'go' else f'./{app}/', 'display': 'standalone', 'background_color': color, 'theme_color': color, 'lang': 'fr',
               'icons': [{'src': f'icons/{app}-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': f'icons/{app}-512.png', 'sizes': '512x512', 'type': 'image/png'},
                         {'src': f'icons/{app}-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}]},
              open(f'{out}/manifest-{app}.webmanifest', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if app == 'go': continue
    # /driver/ et /store/ : pages de présentation « Devenir partenaire » (l'appli elle-même est dans l'APK)
    # Speed Fleet : le tableau de bord lui-même (ce n'est pas « recevoir des courses »)
    h = base.replace('<head>', f'<head>\n<base href="../">\n<script>window.{"SPEED_APP" if app in ("fleet", "pro") else "SPEED_PAGE"} = "{app}";</script>', 1)
    h = re.sub(r'<title>[^<]*</title>', f'<title>{name} – Soueïda</title>', h, count=1)
    h = h.replace('href="manifest.webmanifest"', f'href="manifest-{app}.webmanifest"').replace('href="icons/icon-192.png"', f'href="icons/{app}-192.png"')
    os.makedirs(f'{out}/{app}'); open(f'{out}/{app}/index.html', 'w').write(h)
# --- 1) Fichiers plus légers : JavaScript et CSS minifiés (esbuild ; sans lui, le site reste tel quel) ---
#     Les bibliothèques (vendor) le sont déjà. Le code source du dépôt ne change pas.
import subprocess, hashlib
def minify():
    if os.environ.get('SPEED_MINIFY', '1') == '0': return 'désactivé'
    cmd = os.environ.get('ESBUILD') or shutil.which('esbuild')
    if not cmd:
        for c in [os.path.join(R, 'node_modules', '.bin', 'esbuild'), os.path.join(R, 'tests', 'node_modules', '.bin', 'esbuild')]:
            if os.path.exists(c): cmd = c; break
    if not cmd: return 'esbuild absent : fichiers non minifiés'
    n = 0
    for root, _, files in os.walk(out):
        if '/vendor' in root.replace(os.sep, '/') or '/apk' in root: continue
        for f in files:
            if not f.endswith(('.js', '.css')) or f == 'sw.js': continue
            p = os.path.join(root, f); src = open(p, 'rb').read()
            r = subprocess.run([cmd, p, '--minify', '--charset=utf8', '--log-level=error'] + (['--format=esm'] if f.endswith('.js') and '/js' in root.replace(os.sep, '/') else []), capture_output=True)
            if r.returncode == 0 and r.stdout and len(r.stdout) < len(src): open(p, 'wb').write(r.stdout); n += 1
            elif r.returncode != 0: print('minification ignorée', f, r.stderr.decode()[:200])
    return f'{n} fichiers minifiés'
print('minification :', minify())
# --- 2) Version de chaque fichier = empreinte de son contenu (et de ce qu'il importe) ---
#     Après une mise à jour, le téléphone ne retélécharge que les fichiers qui ont vraiment changé (au lieu de tout).
REF = re.compile(r"(['\"(])((?:\.{1,2}/)?[\w./-]+\.(?:js|css))\?v=__V__")
def base_dir(p):  # pages des sous-dossiers (/driver/, /store/…) : <base href="../"> → adresses relatives à la racine
    d = os.path.dirname(p)
    return out if p.endswith('.html') else d
FV = {}
def fver(p, stack=()):
    if p in FV: return FV[p]
    if p in stack or not os.path.isfile(p): return V
    t = open(p, encoding='utf-8').read()
    t2 = REF.sub(lambda m: m.group(1) + m.group(2) + '?v=' + fver(os.path.normpath(os.path.join(base_dir(p), m.group(2))), stack + (p,)), t)
    FV[p] = hashlib.sha1(t2.encode()).hexdigest()[:10]; return FV[p]
for root, _, files in os.walk(out):
    for f in files:
        p = os.path.join(root, f)
        if f.endswith(('.html', '.js', '.css', '.webmanifest')):
            t = open(p, encoding='utf-8').read()
            if '__V__' in t:
                t = REF.sub(lambda m: m.group(1) + m.group(2) + '?v=' + fver(os.path.normpath(os.path.join(base_dir(p), m.group(2)))), t)
                open(p, 'w', encoding='utf-8').write(t.replace('__V__', V))
# --- 3) Préchargement : toutes les pièces du démarrage sont demandées en même temps (au lieu d'une cascade
#     « app.js, puis ses imports, puis leurs imports… », qui coûte un aller-retour réseau de plus à chaque niveau)
def static_graph(entry):
    seen, todo = [], [entry]
    while todo:
        f = todo.pop(0)
        if f in seen or not os.path.isfile(os.path.join(out, f.split('?')[0])): continue
        seen.append(f); t = open(os.path.join(out, f.split('?')[0]), encoding='utf-8').read()
        for m in re.finditer(r"(?:^|[;}\n])\s*import\s*(?:[\w*{}\s,$]+from\s*)?['\"](\./[\w./-]+\.js\?v=\w+)['\"]", t):
            todo.append(os.path.normpath(os.path.join(os.path.dirname(f.split('?')[0]), m.group(1))).replace(os.sep, '/'))
    return seen[1:]
for root, _, files in os.walk(out):
    for f in files:
        if f not in ('index.html', 'support.html'): continue
        p = os.path.join(root, f); t = open(p, encoding='utf-8').read()
        m = re.search(r'<script type="module" src="(js/(?:app|supportapp)\.js\?v=\w+)"', t)
        if not m or 'rel="modulepreload"' in t: continue
        deps = static_graph(m.group(1))
        links = ''.join(f'<link rel="modulepreload" href="{d}">' for d in [m.group(1)] + deps)
        # Firebase : demandé dès la lecture de la page (avant : seulement après le téléchargement ET l'exécution de app.js), en priorité
        # basse pour laisser passer l'interface ; connexions vers Google ouvertes d'avance (aucune donnée, aucune lecture Firebase)
        links += ''.join(f'<link rel="modulepreload" href="js/vendor/firebase/firebase-{x}.js" fetchpriority="low">' for x in ('app', 'auth', 'firestore'))
        links += ''.join(f'<link rel="preconnect" href="https://{h}.googleapis.com" crossorigin>' for h in ('identitytoolkit', 'firestore'))
        if f == 'index.html':  # module propre à l'appli ouverte (Store, Fleet, Pro, Driver ; administration sur un appareil de l'équipe)
            src = open(os.path.join(out, m.group(1).split('?')[0]), encoding='utf-8').read()
            lz = lambda *n: [x.group(0)[2:] for k in n for x in [re.search(r'\./' + k + r'\.js\?v=\w+', src)] if x]
            own = {'store': lz('storehome', 'invoices'), 'fleet': lz('fleet'), 'driver': lz('fleet'), 'pro': lz('spro'), '': lz('admin', 'admin-i18n', 'invoices')}
            links += ('<script>try{var a=window.SPEED_APP||new URLSearchParams(location.search).get("app")||(/^pro\\./.test(location.hostname)?"pro":"");'
                      'if(!window.SPEED_PAGE&&(a||localStorage.getItem("osgo-adm")))(' + json.dumps(own) + '[a]||[]).forEach(function(h){var l=document.createElement("link");l.rel="modulepreload";l.href="js/"+h;document.head.appendChild(l)})}catch(e){}</script>')
        open(p, 'w', encoding='utf-8').write(t.replace('</head>', links + '\n</head>', 1))
# réserve du service worker pour les bibliothèques / polices / icônes / sons / images : renouvelée seulement si l'un d'eux change
_h = hashlib.sha1()
for d in ['js/vendor', 'fonts', 'icons', 'sounds', 'img']:
    for root, _, files in sorted(os.walk(os.path.join(out, d))):
        for f in sorted(files): _h.update(f.encode()); _h.update(open(os.path.join(root, f), 'rb').read())
_sw = os.path.join(out, 'sw.js'); _t = open(_sw, encoding='utf-8').read(); open(_sw, 'w', encoding='utf-8').write(_t.replace('__AV__', _h.hexdigest()[:10]))
# version publiée : l'appli compare (« a » = version de app.js) et se met à jour si elle tourne sur une ancienne copie
# Intégrité : chaque empreinte ?v=… doit être celle du contenu réellement publié. Sinon un téléphone (ou le cache du CDN)
# garderait une ancienne copie sous la même empreinte. Toute différence arrête la publication.
_bad = [os.path.relpath(p, out) for p, h in FV.items() if h != V and os.path.isfile(p) and hashlib.sha1(open(p, 'rb').read()).hexdigest()[:10] != h]
if _bad: print('ERREUR empreinte différente du contenu publié :', ', '.join(_bad)); sys.exit(1)
print('empreintes vérifiées :', sum(1 for h in FV.values() if h != V), 'fichiers')
json.dump({'v': V, 'a': FV.get(os.path.normpath(os.path.join(out, 'js', 'app.js')), V)}, open(f'{out}/v.json', 'w'))
open(f'{out}/.nojekyll', 'w').close()
print('site ->', out)
