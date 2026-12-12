# Contrôle complet après la migration vers Cloudflare (lecture seule : aucun compte, aucune donnée, aucun secret).
# Domaines, certificats, HTTP→HTTPS, TLS minimum, DNSSEC, e-mail OVH (MX/SPF/DKIM/DMARC), en-têtes, services Speed, APK, applis.
import urllib.parse, json, os, re, ssl, socket, subprocess, sys, time, urllib.request, urllib.error
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOM = 'speedsweida.com'; HOSTS = [DOM] + [f'{s}.{DOM}' for s in ('www', 'pro', 'support', 'driver', 'store', 'fleet')]
res = []
def mark(ok, msg, warn=False):
    res.append((ok, warn, msg)); print(('  ✔ ' if ok else ('  ⚠ ' if warn else '  ✘ ')) + msg, flush=True)
def sh(*a): return subprocess.run(list(a), capture_output=True, text=True, timeout=60).stdout.strip()
def dig(n, t, *o): return [l for l in sh('dig', '+short', *o, '@1.1.1.1', n, t).splitlines() if l]
def get(url, method='GET', headers=None, follow=True, body=None):
    class NR(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    op = urllib.request.build_opener() if follow else urllib.request.build_opener(NR)
    rq = urllib.request.Request(url, method=method, data=body, headers={'User-Agent': 'speed-migration-check', **(headers or {})})
    try: r = op.open(rq, timeout=30); return r.status, {k.lower(): v for k, v in r.headers.items()}, (r.read() if method != 'HEAD' else b''), r.geturl()
    except urllib.error.HTTPError as e: return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read() if method != 'HEAD' else b'', url
cfg = open(f'{ROOT}/js/config.js').read()
KEY = re.search(r'apiKey:\s*"([^"]+)"', cfg).group(1); SEC = re.search(r"SEC_URL = '([^']+)'", cfg).group(1); TOP = re.search(r"TOPUP_URL = '([^']+)'", cfg).group(1)
LAST = os.environ.get('LAST', '')
print('1. Serveurs de noms et DNSSEC')
ns = dig(DOM, 'NS'); mark(ns and all('cloudflare.com' in x for x in ns), f'serveurs de noms : {", ".join(ns)}')
ds = dig(DOM, 'DS'); mark(bool(ds), f'enregistrement DS publié chez le registre (.com) : {ds[0] if ds else "AUCUN — DNSSEC pas encore actif"}', warn=not ds)
dk = dig(DOM, 'DNSKEY'); mark(bool(dk), f'clés DNSKEY publiées par Cloudflare : {len(dk)}')
ad = sh('dig', '+dnssec', '+adflag', '@1.1.1.1', DOM, 'SOA'); adf = bool(re.search(r'flags:[^;]*\bad\b', ad))
mark(adf, 'réponses validées DNSSEC par un résolveur (drapeau AD) ' + ('oui' if adf else 'non — validation en attente (DS absent ou propagation)'), warn=not adf)
rr = sh('dig', '+dnssec', '@1.1.1.1', DOM, 'A'); mark('RRSIG' in rr, 'réponses signées (RRSIG présents)')
mark('status: NOERROR' in rr, 'résolveur validant : pas d’erreur SERVFAIL (une clé DS fausse couperait le site)')
try:
    import dns.resolver, dns.dnssec, dns.name
    r0 = dns.resolver.Resolver(); r0.nameservers = ['1.1.1.1']
    keys = r0.resolve(DOM, 'DNSKEY'); dsl = r0.resolve(DOM, 'DS')
    ok_ds = any(dns.dnssec.make_ds(dns.name.from_text(DOM), k, 'SHA256').to_text().lower() == d.to_text().lower() for k in keys for d in dsl)
    mark(ok_ds, 'la clé DS chez le registre correspond à la clé de Cloudflare' + ('' if ok_ds else f' — DS {[d.to_text() for d in dsl]}, clés {[dns.dnssec.key_id(k) for k in keys]}'))
except Exception as e: mark(False, f'comparaison DS / DNSKEY impossible : {e}', warn=True)
ad8 = sh('dig', '+dnssec', '+adflag', '@8.8.8.8', DOM, 'SOA'); mark(bool(re.search(r'flags:[^;]*\bad\b', ad8)) == adf, 'même résultat chez Google (8.8.8.8)', warn=True)
print('\n2. Domaines web, certificats, HTTPS')
st, _, vb, _ = get(f'https://{DOM}/v.json?d={time.time()}'); V = json.loads(vb).get('v') if st == 200 else '?'
for h in HOSTS:
    a = dig(h, 'A'); cf = sh('curl', '-sI', '--max-time', '20', f'https://{h}/')
    srv = (re.search(r'(?im)^server:\s*(.+)$', cf) or [None, '?'])[1].strip()
    mark(srv.lower() == 'cloudflare', f'{h} : servi par {srv} ({", ".join(a[-2:])})')
    try:
        c = ssl.create_default_context(); s = c.wrap_socket(socket.create_connection((h, 443), 15), server_hostname=h); cert = s.getpeercert(); ver = s.version(); s.close()
        exp = ssl.cert_time_to_seconds(cert['notAfter']); iss = dict(x[0] for x in cert['issuer']).get('organizationName', '?')
        mark(exp - time.time() > 14 * 864e2, f'{h} : certificat valide ({iss}), expire dans {int((exp - time.time()) / 86400)} j, {ver}')
    except Exception as e: mark(False, f'{h} : certificat — {str(e)[:120]}')
    s1, hd, _, _ = get(f'http://{h}/', follow=False); mark(s1 in (301, 302, 307, 308) and hd.get('location', '').startswith('https://'), f'{h} : http:// → {s1} {hd.get("location", "")}')
    for p in ('-tls1', '-tls1_1'):
        o = subprocess.run(['openssl', 's_client', p, '-servername', h, '-connect', f'{h}:443'], input='', capture_output=True, text=True, timeout=30)
        refused = 'Cipher is (NONE)' in o.stdout or 'no protocols available' in o.stderr or 'alert' in o.stderr.lower() or o.returncode != 0
        mark(refused, f'{h} : {p.replace("-tls", "TLS ").replace("1_1", "1.1").replace("TLS 1", "TLS 1.0") if p == "-tls1" else "TLS 1.1"} refusé' if refused else f'{h} : {p} ACCEPTÉ')
    o = subprocess.run(['openssl', 's_client', '-tls1_2', '-servername', h, '-connect', f'{h}:443'], input='', capture_output=True, text=True, timeout=30)
    mark('Cipher is (NONE)' not in o.stdout and o.returncode == 0, f'{h} : TLS 1.2 accepté')
    s2, hd2, b2, u2 = get(f'https://{h}/v.json?d={time.time()}')
    vv = json.loads(b2).get('v') if s2 == 200 and b2[:1] == b'{' else None
    if h.startswith('www.'): mark(True, f'{h} : {s2} → {u2}')
    else: mark(vv == V, f'{h} : version servie {vv} (attendue {V})')
    sec = get(f'https://{h}/')[1]
    miss = [k for k in ('strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options') if k not in sec]
    mark(not miss, f'{h} : en-têtes de sécurité ' + ('complets' if not miss else 'MANQUANTS : ' + ', '.join(miss)))
print('\n3. Applis Android (APK) servies par speedsweida.com')
rel = json.loads(sh('gh', 'api', f'repos/{os.environ.get("GITHUB_REPOSITORY", "speedsweida/speed")}/releases/latest') or '{}')
for a in rel.get('assets', []):
    s3, h3, _, _ = get(f'https://{DOM}/apk/{a["name"]}', 'HEAD')
    n = int(h3.get('content-length', '0') or 0)
    if not n: s3, h3, _, _ = get(f'https://{DOM}/apk/{a["name"]}', headers={'Range': 'bytes=0-0'}); n = int((h3.get('content-range', '/0').split('/')[-1]) or 0)
    mark(s3 in (200, 206) and n == a['size'], f'{a["name"]} : {s3}, {n} octets (publié : {a["size"]})')
s4, _, b4, _ = get(f'https://{DOM}/apk/version.json?d={time.time()}'); mark(s4 == 200, f'apk/version.json : {b4.decode()[:80]}')
print('\n4. Firebase et services Speed (Cloudflare Workers)')
s5, _, b5, _ = get(f'https://identitytoolkit.googleapis.com/v1/projects?key={KEY}', headers={'Referer': f'https://{DOM}/'})
auth = json.loads(b5).get('authorizedDomains', []) if s5 == 200 else []
for h in HOSTS: mark(h in auth, f'Firebase Auth autorise {h}')
for name, base in (('speed-security', SEC), ('speed-topup', TOP)):
    for h in HOSTS:
        s6, h6, _, _ = get(base + '/v/send', 'OPTIONS', {'Origin': f'https://{h}', 'Access-Control-Request-Method': 'POST'})
        mark(h6.get('access-control-allow-origin') == f'https://{h}', f'{name} accepte les appels venant de {h} ({h6.get("access-control-allow-origin", "refusé")})')
s7, _, b7, _ = get(SEC + '/health'); hj = json.loads(b7) if s7 == 200 else {}
mark(hj.get('smtp') is True, f'speed-security : envoi d’e-mails configuré (codes de confirmation) : {hj.get("smtp")}')
mark(hj.get('sa') is True, f'speed-security : accès serveur à Firebase configuré : {hj.get("sa")}')
mark(bool(hj.get('turn')), f'speed-security : relais d’appel Speed Connect (TURN) : {hj.get("turn")}')
s8, _, b8, _ = get(TOP + '/health'); print(f'  speed-topup /health : {s8} {b8.decode()[:160]}')
print('\n5. E-mail (OVH)')
mx = dig(DOM, 'MX'); mark(len(mx) == 3 and all('mail.ovh.net' in m for m in mx), f'MX : {" | ".join(sorted(mx))}')
txt = dig(DOM, 'TXT'); spf = [t for t in txt if 'v=spf1' in t]; mark(len(spf) == 1 and 'include:mx.ovh.com' in spf[0], f'SPF : {spf}')
dm = dig('_dmarc.' + DOM, 'TXT'); mark(bool(dm) and 'v=DMARC1' in dm[0], f'DMARC : {dm[0] if dm else "ABSENT"}')
for sel in ('ovhmo-selector-1', 'ovhmo-selector-2'):
    k = dig(f'{sel}._domainkey.{DOM}', 'TXT'); mark(any('v=DKIM1' in x for x in k), f'DKIM {sel} : {"présent" if k else "ABSENT"}')
for n, want in (('mail', 'ovh'), ('autodiscover', 'ovh'), ('autoconfig', 'ovh')):
    c = dig(f'{n}.{DOM}', 'CNAME'); a = dig(f'{n}.{DOM}', 'A')
    mark(c and want in c[0] and not any(x.startswith(('104.', '172.6', '188.114')) for x in a), f'{n}.{DOM} → {c[0] if c else a} (non proxifié par Cloudflare)')
for srv in ('_autodiscover._tcp', '_imaps._tcp', '_submission._tcp'):
    mark(bool(dig(f'{srv}.{DOM}', 'SRV')), f'SRV {srv} : {dig(f"{srv}.{DOM}", "SRV")}')
o = subprocess.run(['openssl', 's_client', '-connect', 'ssl0.ovh.net:465', '-servername', 'ssl0.ovh.net'], input='QUIT\n', capture_output=True, text=True, timeout=30)
mark('220' in o.stdout, 'serveur d’envoi OVH (ssl0.ovh.net:465) répond')
print('\n6. Secours GitHub Pages')
gp = json.loads(sh('gh', 'api', f'repos/{os.environ.get("GITHUB_REPOSITORY", "speedsweida/speed")}/actions/workflows/pages.yml/runs?per_page=1') or '{}').get('workflow_runs', [{}])[0]
mark(gp.get('conclusion') in ('success', 'skipped'), f'GitHub Pages continue d’être publié (dernière : {gp.get("head_sha", "")[:8]} {gp.get("conclusion")})')
# secours durable : la copie GitHub Pages servie par le Worker « speed-secours » sur secours.speedsweida.com (aucun certificat GitHub requis)
s9, h9, b9, u9 = get(f'https://secours.{DOM}/v.json?d={time.time()}')
try: v9 = json.loads(b9).get('v') if s9 == 200 else None
except Exception: v9 = None
direct = urllib.parse.urlparse(u9).hostname == f'secours.{DOM}' and h9.get('x-speed-secours') == '1'
mark(s9 == 200 and direct and v9 == V, f'secours.{DOM} sert la copie GitHub Pages, version {v9} (en ligne {V})' + ('' if direct else ' — GitHub Pages garde encore le domaine speedsweida.com : à retirer (Settings › Pages)'), warn=not direct)
s10, h10, _, _ = get(f'https://secours.{DOM}/?app=go')
mark(s10 == 200 and 'max-age' in h10.get('strict-transport-security', ''), f'secours.{DOM} : page Speed Go {s10}, en-têtes de sécurité ' + ('présents' if h10.get('strict-transport-security') else 'absents'), warn=s10 != 200)
bad = [r for r in res if not r[0] and not r[1]]; warn = [r for r in res if not r[0] and r[1]]
print(f'\nRÉSULTAT : {sum(1 for r in res if r[0])} conformes, {len(warn)} en attente, {len(bad)} à corriger')
json.dump([{'ok': r[0], 'warn': r[1], 'msg': r[2]} for r in res], open('migration_check.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if bad else 0)
