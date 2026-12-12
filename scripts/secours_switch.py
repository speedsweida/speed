# Bascule de speedsweida.com (et sous-domaines des applis) vers le Worker de secours, ou retour normal.
# Usage : python3 scripts/secours_switch.py activer|desactiver|etat
# Nécessite, sur le jeton Cloudflare, la permission « Zone › Workers Routes › Edit ». Sans elle : instructions manuelles.
import json, os, sys, urllib.request, urllib.error
T, MODE = os.environ.get('CLOUDFLARE_API_TOKEN', ''), (sys.argv[1] if len(sys.argv) > 1 else 'etat')
HOSTS = ['speedsweida.com', 'www.speedsweida.com', 'driver.speedsweida.com', 'store.speedsweida.com', 'fleet.speedsweida.com', 'pro.speedsweida.com', 'support.speedsweida.com']
WANT = [h + '/*' for h in HOSTS]
MANUAL = ('Bascule manuelle : https://dash.cloudflare.com/?to=/:account/workers/services/view/speed-secours/production/settings › Domains & Routes › '
          '+ Add › Route › zone speedsweida.com › une route par adresse : ' + ', '.join(WANT) + ' (pour revenir : supprimer ces routes).')

def api(m, p, b=None):
    rq = urllib.request.Request('https://api.cloudflare.com/client/v4' + p, method=m, data=json.dumps(b).encode() if b else None,
                                headers={'Authorization': 'Bearer ' + T, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(rq, timeout=30) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read())
        except Exception: return e.code, {}

if not T: sys.exit('jeton Cloudflare absent')
_, z = api('GET', '/zones?name=speedsweida.com'); Z = z['result'][0]['id']
c, r = api('GET', f'/zones/{Z}/workers/routes')
if c != 200:
    print(f'::warning::Le jeton Cloudflare ne peut pas gérer les routes Workers (HTTP {c}). ' + MANUAL)
    sys.exit(0 if MODE == 'etat' else 1)
mine = {x['pattern']: x['id'] for x in r['result'] if x.get('script') == 'speed-secours'}
print('routes de secours actives :', sorted(mine) or 'aucune (fonctionnement normal)')
if MODE == 'activer':
    for p in WANT:
        if p in mine: continue
        c, r = api('POST', f'/zones/{Z}/workers/routes', {'pattern': p, 'script': 'speed-secours'})
        print(p, '→ secours', '✔' if c == 200 else r.get('errors'))
elif MODE == 'desactiver':
    for p, i in mine.items():
        c, r = api('DELETE', f'/zones/{Z}/workers/routes/{i}')
        print(p, '→ retour normal', '✔' if c == 200 else r.get('errors'))
