#!/usr/bin/env python3
# Construit le site Speed Teams (séparé des sept applications). Rien n'est publié par ce script.
#   python3 teams/scripts/build.py <dossier> demo              démonstration sans base (données sur l'appareil)
#   python3 teams/scripts/build.py <dossier> test essai.json   version d'essai sur un projet Firebase d'ESSAI (refuse la production)
#   python3 teams/scripts/build.py <dossier> prod essai.json   version officielle, sans bandeau ni code : seulement après accord écrit du propriétaire (variable ACCORD_PROPRIETAIRE=oui)
import hashlib, json, os, re, shutil, subprocess, sys, time
T = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = os.path.dirname(T); out, mode = os.path.abspath(sys.argv[1]), sys.argv[2]
PROD = ['osgo-soueida', 'api.speedsweida.com', 'topup.speedsweida.com', '463208514442', 'AIzaSyBj2JmKFIIzfe', 'gestion-be34863c']
src = open(R + '/js/config.js', encoding='utf-8').read(); fb, owner, alone, vap = {'apiKey': ''}, '', False, ''
if mode == 'prod' and os.environ.get('ACCORD_PROPRIETAIRE') != 'oui': sys.exit('REFUSÉ : la production demande l’accord écrit du propriétaire.')
if mode in ('test', 'prod'):
    C = json.load(open(sys.argv[3], encoding='utf-8')); fb, owner, alone = C['firebase'], C['owner_uid'], C.get('alone') is True; vap = C.get('vapid', '')
    if any(p in json.dumps(C) for p in PROD): sys.exit('REFUSÉ : projet de PRODUCTION dans essai.json.')
    if not (fb.get('apiKey') and fb.get('projectId') and owner): sys.exit('essai.json incomplet.')
elif mode != 'demo': sys.exit('mode : demo, test ou prod')
shutil.rmtree(out, ignore_errors=True)
for d in ('js', 'css', 'icons'): shutil.copytree(f'{T}/{d}', f'{out}/teams/{d}')
if mode != 'demo': os.remove(out + '/teams/js/demo.js')
os.makedirs(out + '/js/vendor'); os.makedirs(out + '/icons'); shutil.copy(R + '/js/ctrfont.js', out + '/js/'); shutil.copy(R + '/icons/icon.svg', out + '/icons/'); shutil.copytree(R + '/fonts', out + '/fonts')
if mode != 'demo': shutil.copytree(R + '/js/vendor/firebase', out + '/js/vendor/firebase', ignore=shutil.ignore_patterns('firebase-messaging.js'))
open(out + '/js/config.js', 'w').write(f'export const FIREBASE={json.dumps(fb)};export const OWNER_UID={json.dumps(owner)};export const TEAMS_ALONE={json.dumps(alone)};export const TEAMS_APK={json.dumps(mode == 'prod')};export const TEAMS_VAPID={json.dumps(vap)};\n')
shutil.copy(T + '/manifest.webmanifest', out); shutil.copy(T + '/sw.js', out)
h = open(T + '/index.html', encoding='utf-8').read().replace('<base href="../">', '<base href="./">').replace('href="teams/manifest', 'href="manifest')
if mode != 'prod': h = h.replace('</body>', '<div id="essai" style="position:fixed;top:0;inset-inline-start:0;z-index:2147483647;background:#b00020;color:#fff;font:700 10px/15px system-ui;padding:0 8px;border-radius:0 0 8px 8px;margin-inline-start:40%;pointer-events:none">ESSAI · نسخة تجريبية</div></body>')
open(out + '/index.html', 'w', encoding='utf-8').write(h)
esb = os.environ.get('ESBUILD') or shutil.which('esbuild') or next((p for p in [R + '/tests/node_modules/.bin/esbuild'] if os.path.exists(p)), None); n = 0
if esb:
    for d in ('teams/js', 'teams/css'):
        for f in os.listdir(f'{out}/{d}'):
            p = f'{out}/{d}/{f}'; r = subprocess.run([esb, p, '--minify', '--charset=utf8', '--log-level=error'] + (['--format=esm'] if f.endswith('.js') else []), capture_output=True); assert r.returncode == 0, r.stderr.decode(); open(p, 'wb').write(r.stdout); n += 1
# une seule version pour tout le site = empreinte de son contenu : une mise à jour remplace tout d'un coup, jamais de mélange
H, L = hashlib.sha1(), []
for d, _, F in sorted(os.walk(out)):
    for f in sorted(F): p = os.path.join(d, f); H.update(open(p, 'rb').read()); L.append(os.path.relpath(p, out))
V = H.hexdigest()[:10]
for f in L:
    p = os.path.join(out, f)
    if f.endswith(('.js', '.css', '.html')): t = open(p, encoding='utf-8').read(); t2 = t.replace('__V__', V); open(p, 'w', encoding='utf-8').write(t2) if t2 != t else None
shell = ['./'] + [f + ('?v=' + V if re.search(r'^(teams/(js|css)/|js/(config|ctrfont)|fonts/fonts\.css)', f) else '') for f in L if not re.search(r'index\.html|sw\.js|-512|manifest', f)]
p = out + '/sw.js'; t = open(p, encoding='utf-8').read().replace('__FILES__', json.dumps(shell)); open(p, 'w', encoding='utf-8').write(t)
fbh = '' if mode == 'demo' else ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com'
CSP = f"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; frame-src blob:; worker-src 'self'; connect-src 'self' blob:{fbh}; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'"
HD = {'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=()', 'Strict-Transport-Security': 'max-age=15552000', 'X-Robots-Tag': 'noindex, nofollow'}
open(out + '/_headers', 'w').write('/*\n' + ''.join(f'  {k}: {v}\n' for k, v in HD.items()) + '/teams/js/*\n  Cache-Control: public, max-age=31536000, immutable\n/teams/css/*\n  Cache-Control: public, max-age=31536000, immutable\n/sw.js\n  Cache-Control: no-cache\n/apk/*\n  Content-Type: application/vnd.android.package-archive\n  Cache-Control: no-cache\n')
PU = open(T + '/push/push.js', encoding='utf-8').read().replace('__PROJ__', fb.get('projectId', ''))   # /api/push : alertes application fermée
if mode == 'prod' and vap: open(out + '/_worker.js', 'w', encoding='utf-8').write(PU + open(T + '/push/site.js', encoding='utf-8').read()); json.dump({'version': 1, 'include': ['/api/push'], 'exclude': []}, open(out + '/_routes.json', 'w'))
if mode != 'prod':
    ci = os.environ.get('ESSAI_CI_HASH', ''); w = open(T + '/essai/_worker.js', encoding='utf-8').read().replace('__HASH__', open(T + '/essai/empreinte.txt').read().strip()).replace("'__CSP__'", json.dumps(CSP)).replace('__HASHCI__', ci).replace('__UNTILCI__', str(int(time.time() * 1000) + 900000) if ci else '0'); open(out + '/_worker.js', 'w', encoding='utf-8').write((PU if vap else 'const teamsPush = () => new Response("", { status: 404 });\n') + w)
    json.dump({'version': 1, 'include': ['/', '/__essai', '/index*', '/api/push'], 'exclude': []}, open(out + '/_routes.json', 'w'))
bad = [f'{f} : {x}' for f in L if f.endswith(('.js', '.html')) and 'vendor' not in f for x in PROD if x in open(os.path.join(out, f), encoding='utf-8').read()]
if bad: shutil.rmtree(out); sys.exit('REFUSÉ, adresse de production trouvée : ' + ', '.join(bad))
json.dump({'v': V, 'mode': mode}, open(out + '/v.json', 'w')); print(f'Speed Teams {mode} : version {V}, {len(L)} fichiers, {n} minifiés, {sum(os.path.getsize(os.path.join(out, f)) for f in L) // 1024} Ko')
