# Robot Speed (GitHub Actions, gratuit) : relie les erreurs réelles des téléphones, GitHub et le Centre technique.
#  1. lit les erreurs des dernières 26 h (collection errlog) avec le compte d'équipe « Robot » (droit « tech » + « audit »)
#  2. nouveau bug → fiche bugs/{sig} (gravité, appareils, versions) + ticket GitHub « bug-auto » pour l'analyse par Claude
#     (jamais de ticket en double : un ticket existant qui porte la même signature est réutilisé)
#  3. suit les corrections : pull requests « robot/<sig> » ET toute pull request qui dit « Fixes #<ticket> »
#  4. publie une correction SEULEMENT après « Approuver et publier » du propriétaire dans le Centre technique,
#     donnée APRÈS le dernier changement de code de CETTE pull request, et seulement si tous les tests sont verts
#  5. vérifie sur la dernière version de main : un bug n'est « corrigé » que si ses tests de non-régression existent dans main
#     et ont réussi dans le dernier passage complet des tests de main (« Tester les règles Firebase »).
#     Une pull request fermée sans fusion ne vaut JAMAIS correction ; une correction déjà intégrée par une autre
#     pull request est détectée (doublon fermé, avec un commentaire) ; une erreur qui revient dans une version qui
#     contient la correction rouvre le bug.
#  6. synchronise les états GitHub (tickets) ↔ Speed Admin (Centre technique), dans les deux sens
#  Aucune clé secrète dans le code : SPEED_BOT_EMAIL / SPEED_BOT_PASSWORD dans les secrets GitHub.
import calendar, json, os, re, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY = re.search(r'apiKey:\s*"([^"]+)"', open(f'{ROOT}/js/config.js').read()).group(1)
PROJECT = re.search(r'projectId:\s*"([^"]+)"', open(f'{ROOT}/js/config.js').read()).group(1)
EMAIL, PW, GH, REPO = os.environ.get('SPEED_BOT_EMAIL'), os.environ.get('SPEED_BOT_PASSWORD'), os.environ.get('GH_TOKEN'), os.environ.get('GITHUB_REPOSITORY')
FS = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
SENSITIVE = re.compile(r'firestore\.rules|js/security\.js|workers/|js/wallet\.js|js/statements\.js|functions/|cashset|ledger|refund|wallet|treso|\.github/|scripts/', re.I)
# argent : toute ligne modifiée qui parle de solde, prix, commission, paiement… → correction sensible (jamais publiée sans le propriétaire)
FIN = re.compile(r'\b(bal|wallets?|ledger|cashset|refunds?|commissions?|comm|fees?|prices?|prix|tarifs?|total|sub|amt|amtc|amount|pay|paid|payout|withdraw|wd|tx|vouchers?|coupons?|cpn|tips?|bonus|cash|treso\w*|apports?|d[ée]penses?|usd|eur|syp|rate)\b', re.I)
FIXES = re.compile(r'\b(?:fix(?:e[sd])?|close[sd]?|resolve[sd]?)\s*:?\s*#(\d+)', re.I)
TESTF = re.compile(r'^tests/e2e/(t\w+)\.py$')
OK_LINE = re.compile(r'✓ (t\w+) \(\d+s\)')
DONE = ('fixed', 'merged', 'ignored')
SIGN = '\n\n---\n_Robot Speed (automatique)_'

def may_merge(green, sensitive, approve):
    # règle du propriétaire : aucune correction publiée sans son autorisation (sensible ou non)
    return bool(green) and approve is True
def approval_ok(b, prn, head_sha):
    # l'autorisation vaut pour CETTE pull request et pour CE code exactement (commit affiché quand le propriétaire a cliqué) :
    # une autorisation ancienne (autre pull request, ou code modifié depuis) ne publie jamais rien.
    # appPr / appSha ne peuvent être écrits que par le propriétaire (règles Firebase) ; la fusion exige en plus ce même commit.
    if b.get('approve') is not True or not head_sha: return False
    try: same_pr = int(b.get('appPr')) == int(prn)
    except (TypeError, ValueError): return False
    return same_pr and b.get('appSha') == head_sha
def finTouch(f): return any(FIN.search(l) for l in (f.get('patch') or '').splitlines() if l[:1] in '+-' and l[:3] not in ('+++', '---'))
def iso_ms(s):
    try: return calendar.timegm(time.strptime(s[:19], '%Y-%m-%dT%H:%M:%S')) * 1000
    except Exception: return 0

# Firebase App Check appliqué : les robots GitHub prouvent leur identité avec un jeton de débogage enregistré dans la console (secret SPEED_AC_DEBUG). Absent : comme avant.
_AC = {'t': None}
def ac_header():
    if _AC['t'] is None:
        _AC['t'] = ''; D = os.environ.get('SPEED_AC_DEBUG', ''); A = re.search(r'appId:\s*"([^"]+)"', open(f'{ROOT}/js/config.js').read())
        if D and A:
            try:
                rq = urllib.request.Request(f'https://firebaseappcheck.googleapis.com/v1/projects/{PROJECT}/apps/{A.group(1)}:exchangeDebugToken?key={KEY}', data=json.dumps({'debugToken': D}).encode(), headers={'Content-Type': 'application/json'}, method='POST')
                _AC['t'] = json.loads(urllib.request.urlopen(rq, timeout=30).read()).get('token', '')
            except Exception as e: print('::warning::App Check du robot impossible', str(e)[:120])
    return {'X-Firebase-AppCheck': _AC['t']} if _AC['t'] else {}

def http(method, url, body=None, token=None, gh=False):
    h = {'Content-Type': 'application/json', **(ac_header() if 'firestore.googleapis.com' in url else {})}
    if token: h['Authorization'] = 'Bearer ' + token
    if gh: h.update({'Authorization': 'Bearer ' + GH, 'Accept': 'application/vnd.github+json'})
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, url.split('?')[0], e.read().decode()[:300]); return None
    except Exception as e:
        print('HTTP ?', url.split('?')[0], str(e)[:200]); return None

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
def gh_log(job_id):
    # journal d'un travail GitHub Actions (texte) : GitHub renvoie vers un lien de téléchargement signé, lu SANS le jeton
    url = f'https://api.github.com/repos/{REPO}/actions/jobs/{job_id}/logs'
    try:
        req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + GH, 'Accept': 'application/vnd.github+json'})
        try:
            with urllib.request.build_opener(_NoRedirect).open(req, timeout=30) as r: return r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code not in (301, 302, 303, 307, 308): return ''
            with urllib.request.urlopen(e.headers['Location'], timeout=60) as r: return r.read().decode('utf-8', 'replace')
    except Exception as e:
        print('journal illisible', job_id, str(e)[:120]); return ''

def val(v):  # Firestore REST → Python
    if 'stringValue' in v: return v['stringValue']
    if 'integerValue' in v: return int(v['integerValue'])
    if 'doubleValue' in v: return v['doubleValue']
    if 'booleanValue' in v: return v['booleanValue']
    if 'arrayValue' in v: return [val(x) for x in v['arrayValue'].get('values', [])]
    if 'mapValue' in v: return {k: val(x) for k, x in v['mapValue'].get('fields', {}).items()}
    return None
def enc(x):  # Python → Firestore REST
    if isinstance(x, bool): return {'booleanValue': x}
    if isinstance(x, int): return {'integerValue': str(x)}
    if isinstance(x, float): return {'doubleValue': x}
    if isinstance(x, list): return {'arrayValue': {'values': [enc(i) for i in x]}}
    if isinstance(x, dict): return {'mapValue': {'fields': {k: enc(v) for k, v in x.items()}}}
    if x is None: return {'nullValue': None}
    return {'stringValue': str(x)}

def gh(path, method='GET', body=None): return http(method, f'https://api.github.com/repos/{REPO}/{path}', body, gh=True)
def comment(n, text): gh(f'issues/{n}/comments', 'POST', {'body': text + SIGN})

def main_tests():
    # dernier passage COMPLET des tests sur main (poussée ou relance) : commit vérifié + scénarios réussis.
    # Si ce passage a échoué ou n'est pas lisible, rien n'est considéré comme vérifié (aucun ticket fermé).
    runs = (gh('actions/workflows/rules.yml/runs?branch=main&status=completed&per_page=10') or {}).get('workflow_runs', [])
    run = next((r for r in runs if r.get('event') in ('push', 'workflow_dispatch')), None)
    if not run or run.get('conclusion') != 'success': return {'ok': False, 'sha': (run or {}).get('head_sha', ''), 'passed': set()}
    passed = set()
    for j in (gh(f"actions/runs/{run['id']}/jobs?per_page=50") or {}).get('jobs', []):
        if j.get('conclusion') == 'success' and str(j.get('name', '')).startswith('e2e'): passed |= set(OK_LINE.findall(gh_log(j['id'])))
    return {'ok': bool(passed), 'sha': run['head_sha'], 'passed': passed}

def main():
    if not (EMAIL and PW):
        print('::warning::Robot non configuré : ajoutez les secrets SPEED_BOT_EMAIL et SPEED_BOT_PASSWORD (compte d’équipe « Robot », droits tech + audit).'); return
    auth = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
    if not auth: sys.exit('connexion du robot impossible')
    tok, now = auth['idToken'], int(time.time() * 1000)
    def save(sig, upd, drop=()):  # écrit seulement les champs donnés (et efface ceux de « drop ») ; jamais « approve »
        upd = {k: v for k, v in upd.items() if k != 'approve'}
        keys = list(upd) + [k for k in drop if k not in upd]
        if keys: http('PATCH', FS + f'/bugs/{sig}?' + '&'.join('updateMask.fieldPaths=' + k for k in keys), {'fields': {k: enc(v) for k, v in upd.items()}}, tok)
    q = {'structuredQuery': {'from': [{'collectionId': 'errlog'}], 'where': {'fieldFilter': {'field': {'fieldPath': 'at'}, 'op': 'GREATER_THAN_OR_EQUAL', 'value': {'integerValue': str(now - 26 * 3600 * 1000)}}}, 'limit': 3000}}
    rows = [{k: val(v) for k, v in r['document']['fields'].items()} for r in (http('POST', FS + ':runQuery', q, tok) or []) if 'document' in r]
    bugs = {d['name'].split('/')[-1]: {k: val(v) for k, v in d.get('fields', {}).items()} for d in (http('GET', FS + '/bugs?pageSize=500', None, tok) or {}).get('documents', [])}
    G = {}
    for e in rows:
        g = G.setdefault(e['sig'], {'m': e.get('m', ''), 'src': e.get('src', ''), 'apps': set(), 'devs': set(), 'vs': set(), 'n': 0, 'first': e['at'], 'last': e['at']})
        g['n'] += 1; g['apps'].add(e.get('app', '')); g['devs'].add(f"{e.get('dev', '?')} · {e.get('os', '')}"); g['vs'].add(e.get('v', '')); g['first'] = min(g['first'], e['at']); g['last'] = max(g['last'], e['at'])
    # tickets « bug-auto » déjà ouverts ou fermés, par signature : jamais de second ticket pour la même erreur
    known = {}
    if GH and REPO:
        for i in (gh('issues?labels=bug-auto&state=all&per_page=100') or []):
            m = re.search(r'signature `([a-z0-9]+)`', i.get('body') or '')
            if m and 'pull_request' not in i: known.setdefault(m.group(1), i)
    made = 0
    for sig, g in G.items():
        b = bugs.get(sig, {})
        sev = 'h' if g['n'] >= 10 or re.search(r'write-refused|permission|Cannot read|is not a function|undefined|TypeError', g['m']) else 'm' if g['n'] >= 3 else 'l'
        doc = {'m': g['m'], 'src': g['src'], 'apps': sorted(g['apps']), 'devs': sorted(g['devs'])[:12], 'vs': sorted(g['vs'])[-4:], 'n': max(int(b.get('n') or 0), g['n']), 'first': min(int(b.get('first') or g['first']), g['first']), 'last': g['last'], 'sev': b.get('sev') or sev}
        if not b:
            doc['status'] = 'new'
            if sig in known:  # ticket déjà créé (fiche perdue ou recréée) : on le réutilise
                doc['issue'] = known[sig]['html_url']; doc['issueN'] = known[sig]['number']
            elif GH and REPO:
                body = (f"Erreur réelle remontée par les téléphones (signature `{sig}`).\n\n- Message : `{g['m']}`\n- Où : `{g['src']}`\n- Applis : {', '.join(sorted(g['apps']))}\n"
                        f"- Appareils : {'; '.join(sorted(g['devs'])[:8])}\n- Versions : {', '.join(sorted(g['vs']))}\n- Nombre (26 h) : {g['n']}\n- Gravité estimée : {sev}\n\n"
                        f"Le robot Claude doit : reproduire, trouver la cause, corriger sur la branche `robot/{sig}`, ajouter un test, lancer les tests, ouvrir une pull request « Fixes #… ».")
                iss = gh('issues', 'POST', {'title': f"[auto] {', '.join(sorted(g['apps']))} : {g['m'][:70]}", 'body': body, 'labels': ['bug-auto', 'sev-' + sev]})
                if iss: doc['issue'] = iss['html_url']; doc['issueN'] = iss['number']
                made += 1
        save(sig, doc)
        bugs[sig] = {**b, **doc}
    merged = fixed = reopened = 0
    if GH and REPO:
        byIssue = {int(b['issueN']): s for s, b in bugs.items() if b.get('issueN')}
        # toutes les pull requests liées à un bug : branche robot/<sig> ou « Fixes #<ticket> » dans le texte
        link = {}
        for pr in (gh('pulls?state=all&per_page=100') or []):
            sigs = set()
            # seulement les pull requests du dépôt lui-même : jamais celles d'un fork (dépôt public, n'importe qui peut en ouvrir)
            if ((pr.get('head') or {}).get('repo') or {}).get('full_name') != REPO: continue
            m = re.match(r'robot/([a-z0-9]+)', pr['head']['ref'])
            if m and m.group(1) in bugs: sigs.add(m.group(1))
            sigs |= {byIssue[int(n)] for n in FIXES.findall(pr.get('body') or '') if int(n) in byIssue}
            for s in sigs: link.setdefault(s, []).append(pr)
        files_c, CI, exists_c, cmp_c = {}, None, {}, {}
        def files(pr):
            if pr['number'] not in files_c: files_c[pr['number']] = gh(f"pulls/{pr['number']}/files?per_page=100") or []
            return files_c[pr['number']]
        def tests_of(prs): return sorted({TESTF.match(f['filename']).group(1) for p in prs for f in files(p) if TESTF.match(f['filename']) and f.get('status') == 'added'})
        def in_main(name, sha):
            if (name, sha) not in exists_c: exists_c[(name, sha)] = gh(f'contents/tests/e2e/{name}.py?ref={sha}') is not None
            return exists_c[(name, sha)]
        def verified(tests):
            # vérifié = chaque test de non-régression du bug est dans main ET a réussi dans le dernier passage complet des tests de main
            nonlocal CI
            if not tests: return None
            if CI is None: CI = main_tests()
            if not CI['ok']: return None
            return CI if all(t in CI['passed'] and in_main(t, CI['sha']) for t in tests) else None
        def origin(test, sha):  # quelle pull request a apporté ce test dans main (pour l'expliquer dans le Centre technique)
            cs = gh(f'commits?path=tests/e2e/{test}.py&sha={sha}&per_page=100') or []
            if not cs: return None, None
            first = cs[-1]['sha']; prs = gh(f'commits/{first}/pulls') or []
            return first, (prs[0]['number'] if prs else None)
        def contains(fix, v):  # la version v des téléphones contient-elle le commit de la correction ?
            if not fix or not re.fullmatch(r'[0-9a-f]{7,40}', v or ''): return False
            if (fix, v) not in cmp_c: cmp_c[(fix, v)] = ((gh(f'compare/{fix}...{v}') or {}).get('status') in ('ahead', 'identical'))
            return cmp_c[(fix, v)]

        for sig, b in bugs.items():
            if sig[0] == '_': continue
            prs = sorted(link.get(sig, []), key=lambda p: p['number'])
            opn = [p for p in prs if p['state'] == 'open']
            # une correction fusionnée AVANT le retour de l'erreur ne compte plus (sinon le bug rebasculerait en « publié »)
            mrg = [p for p in prs if p.get('merged_at') and iso_ms(p['merged_at']) > int(b.get('recurAt') or 0)]
            gone = [p for p in prs if p['state'] == 'closed' and not p.get('merged_at')]
            st0, st, upd, drop = b.get('status', 'new'), b.get('status', 'new'), {}, []
            issue = gh(f"issues/{b['issueN']}") if b.get('issueN') else None
            tests = tests_of(prs) if prs else []
            if tests and tests != b.get('tests'): upd['tests'] = tests
            # 1) le propriétaire a ignoré le bug dans Speed Admin → ticket fermé « non prévu »
            if st == 'ignored':
                if issue and issue['state'] == 'open':
                    comment(b['issueN'], 'Ignoré par le propriétaire dans Speed Admin › Centre technique.'); gh(f"issues/{b['issueN']}", 'PATCH', {'state': 'closed', 'state_reason': 'not_planned'})
                if upd: save(sig, upd)
                continue
            # ticket fermé « non prévu » sur GitHub, après la dernière décision prise dans Speed Admin → ignoré
            if issue and issue['state'] == 'closed' and issue.get('state_reason') == 'not_planned' and iso_ms(issue.get('closed_at') or '') > int(b.get('upd') or 0) and not opn:
                save(sig, {**upd, 'status': 'ignored', 'upd': now, 'cause': 'Ticket fermé « non prévu » sur GitHub.'}); continue
            # 2) une erreur revenue dans une version des téléphones qui CONTIENT la correction → le bug n'est pas corrigé
            g = G.get(sig)
            if st in ('fixed', 'merged') and g and b.get('fixsha'):
                bad = sorted(v for v in g['vs'] if contains(b['fixsha'], v))
                if bad and not opn:
                    st = 'new'; reopened += 1
                    upd.update({'status': 'new', 'recur': bad[-1], 'recurAt': now, 'upd': now, 'cause': f"L'erreur est revenue dans la version {bad[-1]}, qui contient pourtant la correction : à analyser de nouveau."})
                    if issue and issue['state'] == 'closed':
                        gh(f"issues/{b['issueN']}", 'PATCH', {'state': 'open'})
                        comment(b['issueN'], f"Rouvert : l'erreur est revenue sur un téléphone avec la version `{bad[-1]}`, qui contient la correction `{b['fixsha'][:8]}`. Le bug n'est donc pas corrigé.")
                    save(sig, upd); continue
            # une erreur revenue malgré la correction bloque toute fermeture automatique tant qu'aucune nouvelle correction n'est publiée
            recur = int(b.get('recurAt') or 0) > 0
            # 3) correction fusionnée (pull request robot ou « Fixes #… ») → publiée
            if mrg and not opn:
                p = mrg[-1]
                if st != 'merged' or b.get('prn') != p['number']:
                    upd.update({'status': 'merged', 'pr': p['html_url'], 'prn': p['number'], 'fix': p['title'][:200], 'fixsha': p.get('merge_commit_sha') or '', 'upd': now})
                    drop += ['recur', 'recurAt']
                if upd: save(sig, upd, drop)
                continue
            # 4) vérification sur la dernière version de main : les tests de non-régression du bug y existent et y réussissent
            ci = None if recur else verified(tests)
            if ci and (st not in DONE or opn):
                t0 = tests[0]; first, by = origin(t0, ci['sha'])
                why = f"Corrigé dans main{f' par #{by}' if by else ''} : test{'s' if len(tests) > 1 else ''} {', '.join(tests)} réussi{'s' if len(tests) > 1 else ''} sur main ({ci['sha'][:7]})."
                upd.update({'status': 'fixed', 'cause': why, 'fixsha': first or ci['sha'], 'upd': now}); fixed += 1
                for p in opn:  # correction en double : la même correction est déjà dans main
                    comment(p['number'], f"Fermée sans fusion : devenue inutile. {why} La branche n'est pas supprimée.")
                    gh(f"pulls/{p['number']}", 'PATCH', {'state': 'closed'})
                if issue and issue['state'] == 'open':
                    comment(b['issueN'], f"{why} Ticket fermé automatiquement après vérification par les tests.")
                    gh(f"issues/{b['issueN']}", 'PATCH', {'state': 'closed', 'state_reason': 'completed'})
                if by: upd.update({'pr': f'https://github.com/{REPO}/pull/{by}', 'prn': by, 'fix': f'Intégrée par #{by}'})
                elif opn or b.get('pr'): drop += ['pr', 'prn']
                drop += ['prsha']
                save(sig, upd, drop); continue
            # 5) correction proposée (pull request ouverte) : publiée seulement avec l'autorisation du propriétaire
            if opn:
                p = opn[0]
                sens = any(SENSITIVE.search(f['filename']) or finTouch(f) or not f.get('patch') for x in opn for f in files(x)) or any(l['name'] == 'sensible' for x in opn for l in x.get('labels', []))
                upd.update({'pr': p['html_url'], 'prn': p['number'], 'prsha': p['head']['sha'], 'fix': p['title'][:200], 'sensitive': sens})
                if st not in ('proposed',): upd['status'] = 'proposed'; st = 'proposed'
                if len(opn) > 1: upd['cause'] = 'Plusieurs corrections ouvertes pour ce bug : ' + ', '.join(f"#{x['number']}" for x in opn) + '. Seule la première est publiable.'
                if not p.get('draft'):
                    runs = (gh(f"commits/{p['head']['sha']}/check-runs?per_page=100") or {}).get('check_runs', [])
                    green = runs and all(r['status'] == 'completed' and r['conclusion'] in ('success', 'skipped', 'neutral') for r in runs)
                    okA = approval_ok(b, p['number'], p['head']['sha'])
                    # autorisation donnée pour une autre pull request ou avant un changement de code : à redonner (bouton réaffiché)
                    if b.get('approve') is True and not okA: upd['reapprove'] = True
                    elif b.get('reapprove'): upd['reapprove'] = False
                    if may_merge(green, sens, okA):
                        # GitHub refuse la fusion si la pull request a reçu du code depuis le commit approuvé
                        r = gh(f"pulls/{p['number']}/merge", 'PUT', {'merge_method': 'squash', 'sha': b['appSha']})
                        if r is not None:
                            upd.update({'status': 'merged', 'fixsha': r.get('sha') or '', 'upd': now}); drop += ['recur', 'recurAt']; merged += 1
                            gh('actions/workflows/rules.yml/dispatches', 'POST', {'ref': 'main'})  # tests + publication
                save(sig, upd, drop); continue
            # 6) aucune correction en cours : une pull request fermée SANS fusion ne corrige rien → le bug reste à traiter
            #    (y compris une fiche que l'ancien robot avait marquée « corrigé » seulement parce que son ticket était fermé)
            if gone and not ci and (st in ('proposed', 'fixed', 'analysing') or b.get('pr')):
                upd.update({'status': 'new', 'cause': f"Correction #{gone[-1]['number']} fermée sans fusion et non retrouvée dans main : le bug reste à corriger.", 'upd': now})
                drop += ['pr', 'prn', 'prsha', 'fix', 'sensitive']; st = 'new'
            elif not prs and st == 'proposed':
                upd.update({'status': 'new', 'cause': 'Aucune correction en cours : le bug reste à corriger.', 'upd': now}); drop += ['pr', 'prn', 'prsha', 'fix', 'sensitive']; st = 'new'
            # 7) ticket fermé sur GitHub sans preuve (ni fusion, ni test réussi sur main) → rouvert : un bug n'est jamais « corrigé » sans vérification
            if issue and issue['state'] == 'closed' and issue.get('state_reason') != 'not_planned' and st not in DONE:
                gh(f"issues/{b['issueN']}", 'PATCH', {'state': 'open'}); reopened += 1
                comment(b['issueN'], 'Rouvert automatiquement : ticket fermé sans correction vérifiée (aucune pull request fusionnée, aucun test de non-régression réussi sur main). '
                        'Pour le fermer, ajoutez un test qui échouait avant la correction, ou « Ignorer » dans Speed Admin.')
            # 8) rouvert dans Speed Admin après avoir été corrigé ou ignoré → ticket rouvert aussi
            elif issue and issue['state'] == 'closed' and st0 == 'new' and int(b.get('upd') or 0) > iso_ms(issue.get('closed_at') or ''):
                gh(f"issues/{b['issueN']}", 'PATCH', {'state': 'open'}); comment(b['issueN'], 'Rouvert par le propriétaire dans Speed Admin › Centre technique.')
            if upd: save(sig, upd, drop)
    msg = f"{len(rows)} erreurs (26 h), {len(G)} bugs, {made} nouveaux, {merged} corrections publiées, {fixed} vérifiés corrigés sur main, {reopened} rouverts."
    http('PATCH', FS + '/bugs/_robot', {'fields': {'at': enc(now), 'msg': enc(msg)}}, tok); print(msg)

if __name__ == '__main__': main()
