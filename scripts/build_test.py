#!/usr/bin/env python3
# Version d'ESSAI isolée pour de vrais téléphones : mêmes applis, mais branchées sur un AUTRE projet Firebase et un AUTRE service Cloudflare (gratuits).
# Elle ne peut pas toucher aux vraies commandes, soldes ou clients : la construction s'arrête si une seule adresse de production reste dans le résultat.
# Usage : python3 scripts/build_test.py <dossier> essai.json
#   essai.json : {"firebase": {apiKey, authDomain, projectId, …}, "sec_url": "https://speed-essai.<compte>.workers.dev", "owner_uid": "…"}
# Étapes complètes : docs/TESTS-TELEPHONES.md. Rien n'est publié par ce script.
import json, os, re, shutil, subprocess, sys, tempfile, time
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) < 3: sys.exit(__doc__ or 'usage : build_test.py <dossier> essai.json')
out, C = os.path.abspath(sys.argv[1]), json.load(open(sys.argv[2], encoding='utf-8')); F = C.get('firebase') or {}; PROD = ['osgo-soueida', 'api.speedsweida.com', 'topup.speedsweida.com', '463208514442', 'https://speedsweida.com', 'AIzaSyBj2JmKFIIzfe']
if any(p in json.dumps(C) for p in PROD): sys.exit('REFUSÉ : essai.json contient une adresse ou un projet de PRODUCTION.')
DEMO = C.get('demo') is True  # sans base : chaque téléphone garde ses propres données fictives (écrans, clavier, arabe, carte, GPS)
if DEMO: F, C = {'apiKey': ''}, {**C, 'sec_url': '', 'owner_uid': ''}
if not DEMO and not (F.get('apiKey') and F.get('projectId') and str(C.get('sec_url', '')).startswith('https://')): sys.exit('essai.json incomplet (firebase.apiKey, firebase.projectId, sec_url).')
tmp = tempfile.mkdtemp(); src = os.path.join(tmp, 's'); shutil.copytree(R, src, ignore=shutil.ignore_patterns('.git', 'node_modules', '_site', 'app-android', 'app-ios', 'essai'))
p = os.path.join(src, 'js/config.js'); s = open(p, encoding='utf-8').read()
s = re.sub(r'export const FIREBASE = \{.*?\};', lambda m: 'export const FIREBASE = ' + json.dumps(F) + ';', s, flags=re.S)
s = re.sub(r"(export const SEC_URL = )'[^']*'", lambda m: m[1] + json.dumps(C['sec_url']), s); s = re.sub(r"(export const TOPUP_URL = )'[^']*'", lambda m: m[1] + json.dumps(C.get('topup_url') or C['sec_url']), s)
if DEMO: s = re.sub(r"passSha256: '[0-9a-f]{64}'", "passSha256: '" + open(os.path.join(R, 'essai/admin.txt')).read().strip() + "'", s)
if C.get('owner_uid'): s = re.sub(r"(export const OWNER_UID = )'[^']*'", lambda m: m[1] + json.dumps(C['owner_uid']), s)
s = re.sub(r'^\s*//.*$', '', s, flags=re.M); open(p, 'w', encoding='utf-8').write(s)
BAN = '<div style="position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#b00020;color:#fff;font:700 11px/16px system-ui;text-align:center;pointer-events:none">ESSAI · نسخة تجريبية · TEST</div>'
for f in ('index.html', 'support.html'):
    q = os.path.join(src, f); h = open(q, encoding='utf-8').read().replace('</body>', BAN + '</body>', 1).replace('<head>', '<head>\n<meta name="robots" content="noindex,nofollow">', 1); open(q, 'w', encoding='utf-8').write(h)
subprocess.run([sys.executable, os.path.join(src, 'scripts/build_site.py'), out, 'essai' + str(int(time.time()))], check=True)
# 1) adresses du site de production : remplacées par celles de l'essai ; 2) code d'accès ; 3) barrière : le navigateur refuse toute autre adresse réseau
HOST = C.get('origin') or 'https://final.speed-essai.pages.dev'
for d, _, L in os.walk(out):
    for f in L:
        if '/vendor' in d or not f.endswith(('.js', '.html', '.webmanifest')): continue
        q = os.path.join(d, f); t = open(q, encoding='utf-8').read(); t2 = re.sub(r'https://(?:www\.)?speedsweida\.com', HOST, t)
        if t2 != t: open(q, 'w', encoding='utf-8').write(t2)
MAPS = 'https://server.arcgisonline.com https://tile.openstreetmap.org https://router.project-osrm.org https://routing.openstreetmap.de https://nominatim.openstreetmap.org https://cdnjs.cloudflare.com'
FB = '' if DEMO else ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com ' + C['sec_url']
CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob: https://www.google.com https://maps.google.com; connect-src 'self' data: blob: " + MAPS + FB + "; form-action 'self'; base-uri 'self'; object-src 'none'"
w = open(os.path.join(R, 'essai/_worker.js'), encoding='utf-8').read().replace('__HASH__', open(os.path.join(R, 'essai/empreinte.txt')).read().strip()).replace("'__CSP__'", json.dumps(CSP)).replace('__HASHCI__', os.environ.get('ESSAI_CI_HASH', '')).replace('__UNTILCI__', str(int(time.time() * 1000) + 15 * 60000) if os.environ.get('ESSAI_CI_HASH') else '0')
open(os.path.join(out, '_worker.js'), 'w', encoding='utf-8').write(w)
# seules les pages passent par le contrôle du code : les fichiers (déjà publics sur GitHub) n'usent pas le quota gratuit partagé avec la production
json.dump({'version': 1, 'include': ['/', '/__essai', '/index*', '/support*', '/share*', '/legal*', '/diag*', '/go*', '/driver*', '/store*', '/fleet*', '/pro*'], 'exclude': []}, open(os.path.join(out, '_routes.json'), 'w'))
for f in ('firestore.rules', 'rules.html', 'CNAME'):  # page des règles de production, nom de domaine
    if os.path.exists(os.path.join(out, f)): os.remove(os.path.join(out, f))
bad = []
for d, _, L in os.walk(out):
    if '/vendor' in d: continue
    for f in L:
        if f.endswith(('.js', '.html', '.json', '.webmanifest')):
            t = open(os.path.join(d, f), encoding='utf-8', errors='ignore').read(); bad += [f'{f} : {x}' for x in PROD[1:] if x in t] + ([f'{f} : projet de production'] if re.search(r'projectId["\']?\s*:\s*["\']osgo-soueida', t) else [])
# service Cloudflare d'essai : même code, autre projet, autre nom (jamais speed-security)
if len(sys.argv) > 3 and not DEMO:
    w = os.path.abspath(sys.argv[3]); shutil.rmtree(w, ignore_errors=True); os.makedirs(w)
    for d in ('workers', 'js'): shutil.copytree(os.path.join(src, d), os.path.join(w, d))
    for d, _, L in os.walk(os.path.join(w, 'workers')):
        for f in L:
            q = os.path.join(d, f); t = open(q, encoding='utf-8', errors='ignore').read(); t2 = t.replace('osgo-soueida', F['projectId']); open(q, 'w', encoding='utf-8').write(t2) if t2 != t else None
    q = os.path.join(w, 'workers/security/wrangler.toml'); t = open(q, encoding='utf-8').read(); t = t.replace('name = "speed-security"', 'name = "speed-essai-final"'); t, k = re.subn(r'(?m)^crons = .*$', 'crons = ["* * * * *"]', t); assert k == 1; t = t.replace('[vars]', '[vars]\nUN_MINUTEUR = "1"', 1); t = re.sub(r'SMTP_(HOST|USER) = "[^"]*"', r'SMTP_\1 = "essai.invalid"', t); t = re.sub(r'API_KEY = "[^"]*"', 'API_KEY = ' + json.dumps(F['apiKey']) + '\nPROJECT = ' + json.dumps(F['projectId']) + '\nEXTRA_ORIGIN = ' + json.dumps(C.get('origin', '')), t)
    if 'name = "speed-essai-final"' not in t or 'speed-security"' in t.split('[vars]')[0].split('compatibility_date')[0]: sys.exit('REFUSÉ : service d’essai mal nommé.')
    open(q, 'w', encoding='utf-8').write(t)
shutil.rmtree(tmp, ignore_errors=True)
if bad: shutil.rmtree(out, ignore_errors=True); sys.exit('REFUSÉ, adresse de production trouvée : ' + ', '.join(sorted(set(bad))[:8]))
print('Version d’essai prête :', out, '· projet', F.get('projectId') or 'aucun (démonstration)')
