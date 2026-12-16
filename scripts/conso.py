import os, sys, json, urllib.request, time, collections
T, A = os.environ.get('CLOUDFLARE_API_TOKEN', ''), os.environ.get('CLOUDFLARE_ACCOUNT_ID', '')
def rq(u, d=None, h={}):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, data=json.dumps(d).encode() if d else None, headers={'User-Agent': 'SpeedMonitor/1', 'Content-Type': 'application/json', **h}), timeout=30); return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:300]
    except Exception as e: return 0, str(e)[:200]
def tail():
    s, dec, d = open('/tmp/tail.json').read(), json.JSONDecoder(), []; i = 0
    while True:
        while i < len(s) and s[i] != '{': i += 1
        if i >= len(s): break
        try: o, i = dec.raw_decode(s, i); d.append(o)
        except ValueError: break
    print('événements', len(d)); R = collections.Counter()
    for e in d:
        cron = 'cron' in (e.get('event') or {}); path = '' if cron else (((e.get('event') or {}).get('request') or {}).get('url', '').split('?')[0].split('.com')[-1][:40])
        L = [(str((l.get('message') or [''])[0])[:24]) for l in e.get('logs', [])]
        # journal du serveur : seulement le nom de l'étape et les compteurs, jamais d'identifiant
        X = [x.get('name', '') + ' ' + x.get('message', '')[:120] for x in e.get('exceptions', [])]
        if cron or X or e.get('outcome') != 'ok': print('cron' if cron else 'requête ' + path, '| résultat', e.get('outcome'), '| CPU ms', e.get('cpuTime'), '| durée ms', e.get('wallTime'), '| journal', L, '| exceptions', X)
        else: R[path] += 1
    print('requêtes normales', dict(R))
if sys.argv[1:] == ['tail']: tail(); sys.exit()
for u in ['https://api.speedsweida.com/health', 'https://speedsweida.com/v.json', 'https://speedsweida.pages.dev/v.json', 'https://driver.speedsweida.com/v.json', 'https://support.speedsweida.com/']: c, b = rq(u + ('?d=' + str(int(time.time())))); print(u, c, b[:260].replace('\n', ' ') if 'support' not in u else len(b))
c, b = rq('https://firestore.googleapis.com/v1/projects/' + os.environ.get('PROJ', 'osgo-soueida') + '/databases/(default)/documents/config/dispatch'); print('config/dispatch', c, json.dumps({k: list(v.values())[0] for k, v in json.loads(b).get('fields', {}).items() if k not in ('by', 'uid')}, ensure_ascii=False)[:900] if c == 200 else b[:200])
def gql(q): return rq('https://api.cloudflare.com/client/v4/graphql', {'query': q}, {'Authorization': 'Bearer ' + T})
iso = lambda h: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() - h * 3600))
for lbl, h in (('1 h', 1), ('24 h', 24), ('7 j', 167)):
    c, b = gql('{viewer{accounts(filter:{accountTag:"%s"}){workersInvocationsAdaptive(limit:100,filter:{datetime_geq:"%s"}){sum{requests errors subrequests}quantiles{cpuTimeP50 cpuTimeP99}dimensions{scriptName status}}}}}' % (A, iso(h)))
    try:
        j = json.loads(b)
        if j.get('errors'): print('analyse Cloudflare', lbl, ':', j['errors'][0].get('message', '')[:160]); continue
        for x in j['data']['viewer']['accounts'][0]['workersInvocationsAdaptive']: print(lbl, x['dimensions'], x['sum'], x['quantiles'])
    except Exception as e: print('analyse illisible', c, str(e)[:80])
c, b = rq('https://api.cloudflare.com/client/v4/accounts/%s/workers/scripts/speed-security/schedules' % A, None, {'Authorization': 'Bearer ' + T}); print('tâches', c, [s.get('cron') for s in (json.loads(b).get('result') or {}).get('schedules', [])] if c == 200 else '')
