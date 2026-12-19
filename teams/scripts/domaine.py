# Relie teams.speedsweida.com au projet Cloudflare Pages « speed-teams ». N'ajoute que cette adresse ; ne modifie ni n'efface aucun autre enregistrement.
import json, os, time, urllib.request, urllib.error
T, A, D, V = os.environ['CLOUDFLARE_API_TOKEN'], os.environ['CLOUDFLARE_ACCOUNT_ID'], 'teams.speedsweida.com', 'https://api.cloudflare.com/client/v4'
def api(m, u, b=None):
    r = urllib.request.Request(V + u, method=m, data=json.dumps(b).encode() if b else None, headers={'Authorization': 'Bearer ' + T, 'Content-Type': 'application/json'})
    try: return json.load(urllib.request.urlopen(r, timeout=30))
    except urllib.error.HTTPError as e:
        try: return json.load(e)
        except Exception: return {'success': False, 'errors': [{'message': f'HTTP {e.code}'}]}
err = lambda r: 'ok' if r.get('success') else '; '.join(e.get('message', '') for e in r.get('errors', []))
P = f'/accounts/{A}/pages/projects/speed-teams'; sub = api('GET', P)['result']['subdomain']; open('/tmp/sub', 'w').write(sub); print('projet :', sub)
print('domaine :', err(api('POST', P + '/domains', {'name': D})))
z = (api('GET', '/zones?name=speedsweida.com').get('result') or [])
if z:
    r = api('GET', f'/zones/{z[0]["id"]}/dns_records?name={D}'); L = r.get('result') or []
    if not r.get('success'): print('DNS : lecture refusée', err(r))
    elif L: print('DNS : existe déjà', [(x['type'], x['content']) for x in L])
    else: print('DNS :', err(api('POST', f'/zones/{z[0]["id"]}/dns_records', {'type': 'CNAME', 'name': D, 'content': sub, 'proxied': True})))
else: print('DNS : le jeton ne voit pas la zone')
s = ''
for i in range(20):
    r = api('GET', f'{P}/domains/{D}').get('result') or {}; s = r.get('status'); print('état :', s, (r.get('verification_data') or {}).get('error_message', ''), (r.get('validation_data') or {}).get('error_message', ''), flush=True)
    if s == 'active': break
    api('PATCH', f'{P}/domains/{D}'); time.sleep(15)
