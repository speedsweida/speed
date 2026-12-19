# Surveillance de Speed 24 h/24 (GitHub Actions, toutes les 10 minutes, gratuit).
#  1. le site répond (speedsweida.com, speedsweida.pages.dev, pro.speedsweida.com) et la version publiée est cohérente ;
#  2. chaque application démarre sans erreur JavaScript (Go, Driver, Store, Fleet, Pro) — sans toucher à la vraie base :
#     le SDK Firebase est bloqué pendant ce contrôle, aucune commande ni aucun compte n'est créé ;
#  3. les règles Firebase publiées sont les dernières (1 lecture) ;
#  4. pic d'erreurs réelles sur les téléphones après une mise à jour (compte « Robot », lecture seule).
# Problème critique → ticket GitHub « critique » + notification (application ntfy si NTFY_TOPIC est configuré) + statut dans
# Speed Admin › Centre technique. Mise à jour récente qui casse une appli ou provoque un pic d'erreurs → retour automatique
# à la version précédente (workflow « Revenir à une version précédente »). Aucune donnée n'est modifiée, sauf la fiche de statut.
import calendar, json, os, re, sys, time, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, enc, KEY, FS, EMAIL, PW, GH, REPO, ROOT

HOSTS = os.environ.get('MON_HOSTS', 'https://speedsweida.com,https://speedsweida.pages.dev,https://pro.speedsweida.com').split(',')
APPS = [('Speed Go', '/?app=go', '#v-client, #v-home'), ('Speed Driver', '/?app=driver', '#v-pro, #v-preg'),
        ('Speed Store', '/?app=store', '#v-resto, #v-rreg'), ('Speed Fleet', '/?app=fleet', '#v-fleet'), ('Speed Pro', '/?app=pro', '#v-spro, #v-preg')]
RULESV = re.findall(r"'([^']+)'", re.search(r'rulesv/\{v\}\s*\{\s*allow get: if v (?:==|in) ([^;]+);', open(f'{ROOT}/firestore.rules').read()).group(1))[-1]  # marqueur le plus récent (le dernier de la liste)
NTFY = os.environ.get('NTFY_TOPIC', '').strip()
ROLLBACK_H = 6          # une mise à jour peut être annulée automatiquement pendant 6 h après sa publication
SPIKE_DEVICES = 5       # pic : au moins 5 téléphones différents qui plantent sur la nouvelle version en 30 min
now = int(time.time() * 1000)
SIM = os.environ.get('MON_SIMULATE', '')   # essai : 'boot' ou 'spike' simulé
DRY = os.environ.get('MON_DRYRUN') == '1'  # essai : aucune action (ni retour arrière, ni ticket, ni notification, ni statut)

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'SpeedMonitor/1', 'Cache-Control': 'no-cache'}), timeout=25) as r:
                return r.status, r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e: last = (e.code, '')
        except Exception as e: last = (0, str(e)[:120])
        if i < tries - 1: time.sleep(20)
    return last

# lancement automatique (minuteur ou planification GitHub) : pas de double contrôle si un autre a eu lieu il y a moins de 20 min
if os.environ.get('MON_AUTO') == 'true' and GH:
    rr = (http('GET', f'https://api.github.com/repos/{REPO}/actions/workflows/monitor.yml/runs?per_page=10', gh=True) or {}).get('workflow_runs', [])
    me_id = os.environ.get('GITHUB_RUN_ID', '')
    recent = [r for r in rr if str(r['id']) != me_id and 'nuit' not in str(r.get('display_title', '')) and r.get('conclusion') in (None, 'success') and calendar.timegm(time.strptime(r['created_at'], '%Y-%m-%dT%H:%M:%SZ')) * 1000 > now - 20 * 60000]
    if recent: print('Contrôle déjà fait il y a moins de 20 minutes : rien à faire.'); sys.exit(0)

crit, warn, info = [], [], []
# 1. disponibilité + version
live = {}
for h in HOSTS:
    c, body = get(h + '/?app=go&mon=' + str(now))
    if c != 200 or 'app.js' not in body:
        # pro.speedsweida.com : adresse secondaire (Speed Pro reste joignable sur speedsweida.com/?app=pro) → avertissement
        (warn if h.startswith('https://pro.') else crit).append(f'{h} ne répond pas correctement (HTTP {c})'); continue
    c2, vj = get(h + '/v.json?d=' + str(now))
    try: live[h] = json.loads(vj).get('v', '')
    except Exception: warn.append(f'{h}/v.json illisible (HTTP {c2})')
    m = re.search(r'app\.js\?v=([\w-]+)', body)
    if m:
        c3, _ = get(f'{h}/js/app.js?v={m.group(1)}')
        if c3 != 200: crit.append(f'{h} : fichier principal de l’application introuvable (HTTP {c3})')
V = live.get('https://speedsweida.com') or live.get('https://speedsweida.pages.dev') or ''
info.append('version en ligne ' + (V or '?'))
# 1 bis. sous-domaines servis par Cloudflare (même site) : en ligne, certificat valide (vérifié par la connexion HTTPS) et même version.
#        Un seul essai léger par adresse ; un problème ici est un AVERTISSEMENT (jamais de retour arrière automatique pour ça).
SUBS = [x for x in os.environ.get('MON_SUBS', 'https://www.speedsweida.com,https://driver.speedsweida.com,https://store.speedsweida.com,https://fleet.speedsweida.com,https://support.speedsweida.com,https://secours.speedsweida.com').split(',') if x]
for h in SUBS:
    c, vj = get(h + '/v.json?d=' + str(now), tries=2)
    try: sv = json.loads(vj).get('v', '') if c == 200 else ''
    except Exception: sv = ''
    if c != 200: warn.append(f'{h} ne répond pas correctement (HTTP {c}{", " + vj[:80] if not c else ""})')
    elif V and sv != V: warn.append(f'{h} sert la version {sv or "?"} au lieu de {V}')

# 2. démarrage de chaque application (SDK Firebase bloqué : jamais de lecture/écriture sur la vraie base)
boot_fail = []
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, path, sel in APPS:
            for attempt in range(2):
                ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
                for pat in ['**/vendor/firebase/**', '**/www.gstatic.com/**', '**/*googleapis.com/**', '**/firebaseio.com/**', '**/tile.openstreetmap.org/**', '**/server.arcgisonline.com/**', '**/router.project-osrm.org/**']:
                    pg.route(pat, lambda r: r.abort())
                why = ''
                try:
                    pg.goto(HOSTS[0] + path + '&mon=' + str(now), wait_until='load', timeout=45000)
                    pg.wait_for_selector(sel, state='attached', timeout=25000); pg.wait_for_timeout(2500)
                except Exception as e: why = str(e).splitlines()[0][:140]
                if errs: why = (why + ' JS : ' + errs[0]).strip()
                ctx.close()
                if not why: break
            if why: boot_fail.append(f'{name} : {why}')
        b.close()
except ImportError:
    warn.append('contrôle de démarrage indisponible (Playwright absent)')
if SIM == 'boot': boot_fail.append('Speed Go : panne SIMULÉE (essai)')
if boot_fail: crit.append('Application qui ne démarre pas — ' + ' ; '.join(boot_fail))

# 3. règles Firebase publiées
c, _ = get(f'{FS}/rulesv/{RULESV}?key={KEY}', tries=2)
if c == 403: warn.append(f'règles Firebase pas à jour : republiez-les (version {RULESV}) avec rules.html')
elif c not in (200, 404): warn.append(f'Firebase injoignable depuis la surveillance (HTTP {c})')

# 3 bis. charge : temps de réponse du site, du serveur et de Firebase ; quota épuisé (scripts/charge_alertes.py)
import charge_alertes as CH
for nom, u in (('Le site', HOSTS[0] + '/v.json?d=' + str(now)), ('Le serveur Speed', 'https://api.speedsweida.com/health'), ('Firebase', f'{FS}/announce/now?key={KEY}')):
    cc, ss = CH.probe(u); a1, a2 = CH.judge(nom, cc, ss); info.append(f'{nom} {ss:.1f} s')
    if a1: crit.append(a1)
    if a2: warn.append(a2)

# 3 ter. service Speed (e-mails, compte de service), sauvegardes trop anciennes ou en échec, dépenses Firebase (scripts/charge_alertes.py)
c, hb = get('https://api.speedsweida.com/health', tries=2)
try: H = json.loads(hb) if c == 200 else {}
except Exception: H = {}
for x in CH.service(H): warn.append(x)
if GH:
    R = (http('GET', f'https://api.github.com/repos/{REPO}/actions/workflows/backup.yml/runs?status=completed&per_page=20', gh=True) or {}).get('workflow_runs', [])
    b1 = CH.backup([(r.get('conclusion'), calendar.timegm(time.strptime(r['updated_at'], '%Y-%m-%dT%H:%M:%SZ'))) for r in R if r.get('head_branch') == 'main'], time.time())
    if b1: warn.append(b1)

# 4. pic d'erreurs réelles sur la version en ligne
tok, spike = None, ''
if EMAIL and PW:
    a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
    tok = a and a.get('idToken')
if tok and V:
    q = {'structuredQuery': {'from': [{'collectionId': 'errlog'}], 'where': {'fieldFilter': {'field': {'fieldPath': 'at'}, 'op': 'GREATER_THAN_OR_EQUAL', 'value': {'integerValue': str(now - 1800000)}}}, 'limit': 500}}
    rows = [{k: val(v) for k, v in r['document']['fields'].items()} for r in (http('POST', FS + ':runQuery', q, tok) or []) if 'document' in r]
    bad = [r for r in rows if r.get('v') == V and not str(r.get('m', '')).startswith('write-refused')]
    devs = {r.get('dev') or r.get('sig') for r in bad}
    b1, b2 = CH.errors(rows)
    if b1: crit.append(b1)
    if b2: warn.append(b2)
    info.append(f'{len(rows)} erreurs en 30 min, {len(devs)} téléphones touchés sur la version en ligne')
    if len(devs) >= SPIKE_DEVICES: spike = f'pic d’erreurs : {len(devs)} téléphones plantent sur la version {V} en 30 min'; crit.append(spike)
if tok:
    d = http('GET', FS + '/connectusage/conso', None, tok); x = {k: val(v) for k, v in (d or {}).get('fields', {}).items()}
    a1, a2 = CH.conso(x, now)
    if a1: crit.append(a1)
    if a2: warn.append(a2)
elif not (EMAIL and PW): warn.append('compte Robot non configuré : pas de suivi des erreurs des téléphones')

if SIM == 'spike': spike = 'pic d’erreurs SIMULÉ (essai)'; crit.append(spike)

# 5. retour automatique à la version précédente si la DERNIÈRE mise à jour est en cause
rolled = ''
def gh(method, path, body=None): return http(method, f'https://api.github.com/repos/{REPO}/{path}', body, gh=True)
if (boot_fail or spike) and GH and V:
    runs = [r for r in ((gh('GET', 'actions/workflows/cloudflare.yml/runs?status=success&per_page=30') or {}).get('workflow_runs', []))]
    shas = []
    for r in runs:
        s8 = r['head_sha'][:8]
        if s8 not in [x[0] for x in shas]: shas.append((s8, r['updated_at']))
    rb = (gh('GET', 'actions/workflows/rollback.yml/runs?per_page=5') or {}).get('workflow_runs', [])
    if len(shas) >= 2 and shas[0][0] == V:
        dep_at = calendar.timegm(time.strptime(shas[0][1], '%Y-%m-%dT%H:%M:%SZ')) * 1000
        recent_rb = any(r['created_at'] > shas[0][1] and not str(r.get('display_title', '')).startswith('Essai') for r in rb)  # un essai ne compte pas
        if now - dep_at < ROLLBACK_H * 3600e3 and not recent_rb:
            prev = shas[1][0]
            if DRY: rolled = f'[ESSAI, rien n’est lancé] retour de la version {V} à la version {prev} serait déclenché'
            elif gh('POST', 'actions/workflows/rollback.yml/dispatches', {'ref': 'main', 'inputs': {'version': prev}}) is not None:
                rolled = f'retour automatique de la version {V} à la version {prev}'
        elif recent_rb: info.append('un retour en arrière a déjà été lancé pour cette mise à jour')
    elif shas and shas[0][0] != V: info.append('la version en ligne n’est pas la dernière publiée (retour en arrière déjà actif ?)')

# 6. alertes : ticket « critique », notification, statut dans Speed Admin
ok = not crit
summary = ('✅ Tout fonctionne' if ok else '🚨 ' + ' | '.join(crit)) + (' — ' + rolled if rolled else '') + ('. Avertissements : ' + ' ; '.join(warn) if warn else '') + '. ' + ', '.join(info)
print(summary)
if DRY: sys.exit(0)

def notify(title, msg, prio='high'):
    if not NTFY: return
    try: urllib.request.urlopen(urllib.request.Request(f'https://ntfy.sh/{NTFY}', data=msg.encode(), headers={'Title': 'Speed', 'Priority': prio, 'Tags': 'rotating_light' if prio == 'high' else 'white_check_mark'}), timeout=15)
    except Exception as e: print('ntfy', e)

if GH:
    open_iss = gh('GET', 'issues?labels=critique&state=open&per_page=5') or []
    if not ok:
        body = '\n'.join(['**Problème critique détecté par la surveillance automatique**', ''] + [f'- {x}' for x in crit] + ([f'- **{rolled}**'] if rolled else []) + ([''] + [f'- ⚠️ {w}' for w in warn] if warn else []) + ['', f'Détails : {", ".join(info)}', f'Contrôle du {time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())}', '', 'Ce ticket se fermera tout seul quand tout refonctionnera.'])
        if not open_iss:
            gh('POST', 'issues', {'title': '🚨 Speed : problème critique — ' + crit[0][:80], 'body': body, 'labels': ['critique']})
            down = any('ne répond pas correctement' in x and 'speedsweida.com' in x and 'pages.dev' not in x for x in crit)
            notify('Speed', '🚨 ' + ' | '.join(crit)[:300] + (' — ' + rolled if rolled else '') + (' — Si Cloudflare Pages est en panne : GitHub › Actions › Secours › Run workflow › mode activer' if down else ''))
        else:
            n = open_iss[0]['number']; cs = gh('GET', f'issues/{n}/comments?per_page=100') or []
            last = cs[-1]['created_at'] if cs else open_iss[0]['created_at']
            if rolled or time.strftime('%Y-%m-%dT%H', time.gmtime()) > last[:13]:   # au plus un commentaire par heure (sauf retour en arrière)
                gh('POST', f'issues/{n}/comments', {'body': body})
                if rolled: notify('Speed', '↩️ ' + rolled)
    elif open_iss:
        for i in open_iss:
            gh('POST', f"issues/{i['number']}/comments", {'body': '✅ Tout refonctionne. ' + ', '.join(info)})
            gh('PATCH', f"issues/{i['number']}", {'state': 'closed'})
        notify('Speed', '✅ Speed refonctionne normalement.', 'default')

if tok:  # seule écriture : la fiche de statut affichée dans le Centre technique
    http('PATCH', FS + '/bugs/_monitor', {'fields': {'at': enc(now), 'ok': enc(ok), 'msg': enc(summary[:900]), 'v': enc(V), 'rb': enc(rolled)}}, tok)
sys.exit(0)
