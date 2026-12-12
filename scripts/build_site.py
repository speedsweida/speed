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
for root, _, files in os.walk(out):
    for f in files:
        p = os.path.join(root, f)
        if f.endswith(('.html', '.js', '.css', '.webmanifest')):
            t = open(p, encoding='utf-8').read()
            if '__V__' in t: open(p, 'w', encoding='utf-8').write(t.replace('__V__', V))
json.dump({'v': V}, open(f'{out}/v.json', 'w'))  # version publiée : l'appli compare et se met à jour si elle tourne sur une ancienne copie
open(f'{out}/.nojekyll', 'w').close()
print('site ->', out)
