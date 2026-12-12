# Règle du propriétaire : aucune correction publiée sans son autorisation (sensible ou non), et jamais si un test échoue.
# Un bug n'est « corrigé » qu'après vérification par les tests sur la dernière version de main ; jamais parce qu'une
# pull request a été fermée. Simule le robot sur des pull requests et des tickets factices (aucun appel réseau).
import os, sys, json, re, importlib.util
os.environ.update({'GH_TOKEN': 'x', 'GITHUB_REPOSITORY': 'o/r', 'SPEED_BOT_EMAIL': 'e', 'SPEED_BOT_PASSWORD': 'p'})
spec = importlib.util.spec_from_file_location('r', os.path.join(os.path.dirname(__file__), '..', 'scripts', 'robot_sync.py')); R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
fail = n = 0
def t(name, got, want):
    global fail, n; n += 1; ok = got == want; fail += not ok; print(('✓' if ok else '✗'), name, '' if ok else f'→ obtenu {got!r}, attendu {want!r}')

t('verte, non sensible, non approuvée → pas publiée', R.may_merge(True, False, None), False)
t('verte, sensible, non approuvée → pas publiée', R.may_merge(True, True, False), False)
t('tests en échec, approuvée → pas publiée', R.may_merge(False, False, True), False)
t('verte et approuvée par le propriétaire → publiée', R.may_merge(True, False, True), True)
t('verte, sensible et approuvée → publiée', R.may_merge(True, True, True), True)
T0 = R.iso_ms('2026-12-12T10:00:00Z')
t('autorisation pour cette PR et ce code exact → valable', R.approval_ok({'approve': True, 'appPr': 10, 'appSha': 's10'}, 10, 's10'), True)
t('code modifié depuis l’autorisation (autre commit) → non valable', R.approval_ok({'approve': True, 'appPr': 10, 'appSha': 's10'}, 10, 's10b'), False)
t('autorisation donnée pour une autre pull request → non valable', R.approval_ok({'approve': True, 'appPr': 9, 'appSha': 's10'}, 10, 's10'), False)
t('ancienne autorisation sans PR ni commit → non valable', R.approval_ok({'approve': True, 'appAt': T0 + 1000}, 10, 's10'), False)
t('pas d’autorisation → non valable', R.approval_ok({'appPr': 10, 'appSha': 's10'}, 10, 's10'), False)

ISO = lambda ms: __import__('time').strftime('%Y-%m-%dT%H:%M:%SZ', __import__('time').gmtime(ms / 1000))
class World:
    """GitHub + Firestore factices ; enregistre toutes les écritures."""
    def __init__(s):
        s.bugs, s.issues, s.prs, s.files, s.errs = {}, {}, [], {}, []
        s.ci = {'id': 1, 'event': 'push', 'conclusion': 'success', 'head_sha': 'm' * 40}
        s.passed = {'tcycle', 'te2e'}; s.main_files = {'tcycle', 'te2e'}; s.test_origin = {}
        s.contains = set(); s.head_date = ISO(T0); s.calls = []
    def http(s, method, url, body=None, token=None, gh=False):
        s.calls.append((method, url, body)); u = url.split('?')[0]
        if 'signInWithPassword' in url: return {'idToken': 'tok'}
        if url.endswith(':runQuery'): return [{'document': {'fields': {k: R.enc(v) for k, v in e.items()}}} for e in s.errs]
        if '/bugs?pageSize' in url: return {'documents': [{'name': f'p/bugs/{k}', 'fields': {kk: R.enc(vv) for kk, vv in v.items()}} for k, v in s.bugs.items()]}
        if '/documents/bugs/' in u and method == 'PATCH':
            sig = u.split('/bugs/')[1]; keys = re.findall(r'updateMask\.fieldPaths=(\w+)', url); d = s.bugs.setdefault(sig, {})
            for k in keys:
                if k in body['fields']: d[k] = R.val(body['fields'][k])
                else: d.pop(k, None)
            return {}
        if not gh: return {}
        p = u.split('/repos/o/r/')[1]
        if p == 'issues' and method == 'GET': return list(s.issues.values())
        if p == 'issues' and method == 'POST': i = {'number': 100 + len(s.issues), 'state': 'open', 'html_url': 'i', 'body': body['body']}; s.issues[i['number']] = i; return i
        m = re.fullmatch(r'issues/(\d+)', p)
        if m:
            i = s.issues.get(int(m.group(1)))
            if method == 'PATCH' and i: i.update(body); i['closed_at'] = ISO(T0 + 9e6) if body.get('state') == 'closed' else None
            return i
        if re.fullmatch(r'issues/\d+/comments', p): return {}
        if p == 'pulls': return s.prs
        m = re.fullmatch(r'pulls/(\d+)/files', p)
        if m: return s.files.get(int(m.group(1)), [])
        m = re.fullmatch(r'pulls/(\d+)', p)
        if m and method == 'PATCH': [x.update(body) for x in s.prs if x['number'] == int(m.group(1))]; return {}
        if re.fullmatch(r'pulls/\d+/merge', p): return {'sha': 'f' * 40}
        if p.endswith('/check-runs'): return {'check_runs': [{'status': 'completed', 'conclusion': 'success'}]}
        if re.fullmatch(r'commits/[0-9a-z]+', p): return {'commit': {'committer': {'date': s.head_date}}}
        if p == 'actions/workflows/rules.yml/runs': return {'workflow_runs': [s.ci] if s.ci else []}
        if p == 'actions/runs/1/jobs': return {'jobs': [{'id': 7, 'name': 'e2e (a)', 'conclusion': 'success'}]}
        m = re.fullmatch(r'contents/tests/e2e/(\w+)\.py', p)
        if m: return {} if m.group(1) in s.main_files else None
        if p == 'commits':
            tn = re.search(r'tests/e2e/(\w+)\.py', url).group(1); return [{'sha': 'c' * 40}] if tn in s.test_origin else []
        if re.fullmatch(r'commits/c+/pulls', p): return [{'number': 33}]
        m = re.fullmatch(r'compare/(\w+)\.\.\.(\w+)', p)
        if m: return {'status': 'ahead' if m.group(2) in s.contains else 'behind'}
        return {}
    def run(s):
        s.calls.clear(); R.http = s.http; R.gh_log = lambda j: '\n'.join(f'2026 ✓ {x} (3s)' for x in s.passed); R.main()
    def did(s, method, frag): return [c for c in s.calls if c[0] == method and frag in c[1]]
def pr(nb, ref, state='open', merged=False, body='', title='Correction'):
    return {'number': nb, 'state': state, 'draft': False, 'head': {'ref': ref, 'sha': 's%d' % nb, 'repo': {'full_name': 'o/r'}}, 'labels': [], 'title': title, 'html_url': f'pr{nb}', 'body': body,
            'merged_at': ISO(T0 + 5e6) if merged else None, 'merge_commit_sha': 'e' * 40 if merged else None}
def issue(nb, sig, state='open', reason=None): return {'number': nb, 'state': state, 'state_reason': reason, 'html_url': f'i{nb}', 'body': f'signature `{sig}`', 'closed_at': ISO(T0) if state == 'closed' else None}
TF = lambda name: {'filename': f'tests/e2e/{name}.py', 'status': 'added', 'patch': '+x'}
JS = {'filename': 'js/app.js', 'status': 'modified', 'patch': '+ const a = 1'}

# 1. deux corrections vertes, aucune approuvée → aucune fusion ; seule la correction approuvée (après le dernier code) est publiée
W = World(); W.bugs = {'aaa': {'m': 'x', 'status': 'new', 'issueN': 1}, 'bbb': {'m': 'y', 'status': 'new', 'issueN': 2}}
W.issues = {1: issue(1, 'aaa'), 2: issue(2, 'bbb')}; W.prs = [pr(10, 'robot/aaa'), pr(11, 'robot/bbb')]; W.files = {10: [JS, TF('ta')], 11: [JS, TF('tb')]}
W.run(); t('robot complet : aucune fusion sans approbation', len(W.did('PUT', '/merge')), 0)
t('correction ouverte → « Correction prête »', W.bugs['aaa']['status'], 'proposed')
t('le commit de la correction est noté pour l’autorisation', W.bugs['aaa'].get('prsha'), 's10')
W.bugs['aaa'].update({'approve': True, 'appAt': T0 + 1000, 'appPr': 10, 'appSha': 's10'}); W.run()
t('robot complet : seule la correction approuvée est publiée', [c[1].split('/pulls/')[1] for c in W.did('PUT', '/merge')], ['10/merge'])
t('la fusion exige le commit approuvé (GitHub refuse si le code a changé)', W.did('PUT', '/merge')[0][2].get('sha'), 's10')
t('correction publiée → « Publié »', W.bugs['aaa']['status'], 'merged')
# 2. autorisation ancienne : le code a changé après « Approuver et publier » → rien n'est publié, le bouton revient
W = World(); W.bugs = {'aaa': {'m': 'x', 'status': 'proposed', 'issueN': 1, 'approve': True, 'appAt': T0 - 1000, 'appPr': 10, 'appSha': 'ancien'}}; W.issues = {1: issue(1, 'aaa')}
W.prs = [pr(10, 'robot/aaa')]; W.files = {10: [JS, TF('ta')]}; W.run()
t('code modifié après l’autorisation → pas publiée', len(W.did('PUT', '/merge')), 0)
t('code modifié après l’autorisation → autorisation à redonner', W.bugs['aaa'].get('reapprove'), True)
t('le robot n’écrit jamais « approve »', any('fieldPaths=approve' in c[1] for c in W.calls), False)
# 3. autorisation donnée pour une ancienne pull request (fermée) : une nouvelle correction n'est pas publiée avec elle
W = World(); W.bugs = {'aaa': {'m': 'x', 'status': 'proposed', 'issueN': 1, 'approve': True, 'appAt': T0 + 1000, 'appPr': 9, 'appSha': 's10'}}; W.issues = {1: issue(1, 'aaa')}
W.prs = [pr(10, 'robot/aaa'), pr(9, 'robot/aaa', state='closed')]; W.files = {10: [JS, TF('ta')], 9: [JS, TF('ta')]}; W.run()
t('autorisation d’une autre pull request → pas publiée', len(W.did('PUT', '/merge')), 0)
# 4. pull request fermée SANS fusion, correction absente de main → jamais « corrigé » ; ticket rouvert, bouton retiré
W = World(); W.bugs = {'ccc': {'m': 'z', 'status': 'proposed', 'issueN': 3, 'pr': 'pr12', 'prn': 12, 'fix': 'F'}}; W.issues = {3: issue(3, 'ccc', 'closed', 'completed')}
W.prs = [pr(12, 'robot/ccc', state='closed')]; W.files = {12: [JS, TF('tc')]}; W.run()
t('PR fermée sans fusion → pas corrigé', W.bugs['ccc']['status'], 'new')
t('PR fermée sans fusion → plus de bouton « Approuver » (lien retiré)', 'pr' in W.bugs['ccc'] or 'prn' in W.bugs['ccc'], False)
t('ticket fermé sans preuve → rouvert', W.issues[3]['state'], 'open')
# 4b. même cas, mais l'ancien robot l'avait marqué « corrigé » parce que son ticket était fermé
W = World(); W.bugs = {'ccc': {'m': 'z', 'status': 'fixed', 'issueN': 3}}; W.issues = {3: issue(3, 'ccc', 'closed', 'completed')}
W.prs = [pr(12, 'robot/ccc', state='closed')]; W.files = {12: [JS, TF('tc')]}; W.run()
t('ancien « corrigé » sans preuve, PR fermée → à corriger', W.bugs['ccc']['status'], 'new')
# 5. correction intégrée par une AUTRE pull request : le test de non-régression est dans main et a réussi → corrigé, ticket fermé
W = World(); W.bugs = {'ddd': {'m': 'w', 'status': 'proposed', 'issueN': 4, 'pr': 'pr13', 'prn': 13}}; W.issues = {4: issue(4, 'ddd')}
W.prs = [pr(13, 'robot/ddd', state='closed')]; W.files = {13: [JS, TF('td')]}; W.main_files |= {'td'}; W.passed |= {'td'}; W.test_origin = {'td': 1}; W.run()
t('intégrée par une autre PR et test vert sur main → corrigé', W.bugs['ddd']['status'], 'fixed')
t('… la cause cite la PR qui a corrigé', '#33' in W.bugs['ddd'].get('cause', ''), True)
t('… ticket fermé automatiquement', (W.issues[4]['state'], W.issues[4].get('state_reason')), ('closed', 'completed'))
W.run(); t('… second passage : rien ne bouge (pas de commentaire en double)', len(W.did('POST', '/comments')), 0)
# 6. même cas mais le test est dans main SANS avoir réussi (ou main est rouge) → pas corrigé
W = World(); W.bugs = {'ddd': {'m': 'w', 'status': 'proposed', 'issueN': 4}}; W.issues = {4: issue(4, 'ddd')}
W.prs = [pr(13, 'robot/ddd', state='closed')]; W.files = {13: [JS, TF('td')]}; W.main_files |= {'td'}; W.run()
t('test présent mais non réussi sur main → pas corrigé', W.bugs['ddd']['status'], 'new')
W.passed |= {'td'}; W.ci['conclusion'] = 'failure'; W.run()
t('tests de main en échec → rien n’est fermé', (W.bugs['ddd']['status'], W.issues[4]['state']), ('new', 'open'))
# 7. pull request ouverte en double : la correction est déjà dans main (vérifiée) → PR fermée sans fusion, bug corrigé
W = World(); W.bugs = {'eee': {'m': 'v', 'status': 'proposed', 'issueN': 5}}; W.issues = {5: issue(5, 'eee')}
W.prs = [pr(14, 'robot/eee')]; W.files = {14: [JS, TF('te')]}; W.main_files |= {'te'}; W.passed |= {'te'}; W.run()
t('PR en double → fermée', W.prs[0]['state'], 'closed'); t('PR en double → jamais fusionnée', len(W.did('PUT', '/merge')), 0)
t('PR en double → bug corrigé', W.bugs['eee']['status'], 'fixed')
# 8. un ticket « Fixes #N » sur une branche qui n'est pas robot/<sig> est bien relié au bug
W = World(); W.bugs = {'fff': {'m': 'u', 'status': 'new', 'issueN': 6}}; W.issues = {6: issue(6, 'fff')}
W.prs = [pr(15, 'robot/autre', body='Corrige aussi.\n\nFixes #6')]; W.files = {15: [JS, TF('tf')]}; W.run()
t('« Fixes #6 » relie la PR au bug', (W.bugs['fff']['status'], W.bugs['fff'].get('prn')), ('proposed', 15))
# 9. erreur revenue dans une version qui CONTIENT la correction → rouvert (et ne rebascule pas en « publié » au passage suivant)
W = World(); W.bugs = {'ggg': {'m': 'Cannot read', 'status': 'merged', 'issueN': 7, 'fixsha': 'e' * 40}}; W.issues = {7: issue(7, 'ggg', 'closed', 'completed')}
W.prs = [pr(16, 'robot/ggg', state='closed', merged=True)]; W.files = {16: [JS, TF('tg')]}; W.main_files |= {'tg'}; W.passed |= {'tg'}
W.errs = [{'sig': 'ggg', 'm': 'Cannot read', 'src': 'app.js', 'app': 'store', 'v': 'abcd1234', 'at': T0 + 9e7}]; W.contains = {'abcd1234'}; W.run()
t('erreur revenue avec la correction → bug rouvert', W.bugs['ggg']['status'], 'new'); t('… ticket rouvert', W.issues[7]['state'], 'open')
W.errs = []; W.run(); t('… et reste à corriger au passage suivant', W.bugs['ggg']['status'], 'new')
W = World(); W.bugs = {'ggg': {'m': 'Cannot read', 'status': 'merged', 'issueN': 7, 'fixsha': 'e' * 40}}; W.issues = {7: issue(7, 'ggg', 'closed', 'completed')}
W.errs = [{'sig': 'ggg', 'm': 'Cannot read', 'src': 'app.js', 'app': 'store', 'v': 'old00000', 'at': T0 + 9e7}]; W.run()
t('erreur d’une ANCIENNE version (sans la correction) → reste corrigé', W.bugs['ggg']['status'], 'merged')
# 10. jamais de ticket en double : une fiche perdue retrouve le ticket qui porte déjà la même signature
W = World(); W.issues = {8: issue(8, 'hhh')}; W.errs = [{'sig': 'hhh', 'm': 'TypeError', 'src': 'a.js', 'app': 'go', 'v': 'x', 'at': T0}]; W.run()
t('ticket existant réutilisé (aucun nouveau ticket)', (len(W.did('POST', '/repos/o/r/issues')) - len(W.did('POST', '/comments')), W.bugs['hhh'].get('issueN')), (0, 8))
W = World(); W.errs = [{'sig': 'iii', 'm': 'TypeError', 'src': 'a.js', 'app': 'go', 'v': 'x', 'at': T0}]; W.run(); W.run()
t('nouvelle erreur → un seul ticket, même après deux passages', len([c for c in W.calls if c[0] == 'POST' and c[1].endswith('/issues')]) + len([i for i in W.issues]), 1)
# 11. synchronisation Speed Admin ↔ GitHub
W = World(); W.bugs = {'jjj': {'m': 'q', 'status': 'ignored', 'issueN': 9}}; W.issues = {9: issue(9, 'jjj')}; W.run()
t('« Ignorer » dans Speed Admin → ticket fermé « non prévu »', (W.issues[9]['state'], W.issues[9].get('state_reason')), ('closed', 'not_planned'))
W = World(); W.bugs = {'kkk': {'m': 'q', 'status': 'new', 'issueN': 10, 'upd': T0 - 1000}}; W.issues = {10: issue(10, 'kkk', 'closed', 'not_planned')}; W.run()
t('ticket fermé « non prévu » sur GitHub → ignoré dans Speed Admin', W.bugs['kkk']['status'], 'ignored')
W = World(); W.bugs = {'lll': {'m': 'q', 'status': 'new', 'issueN': 11, 'upd': T0 + 1000}}; W.issues = {11: issue(11, 'lll', 'closed', 'not_planned')}; W.run()
t('« Rouvrir » dans Speed Admin (après la fermeture) → ticket rouvert', (W.bugs['lll']['status'], W.issues[11]['state']), ('new', 'open'))
W = World(); W.bugs = {'mmm': {'m': 'q', 'status': 'merged', 'issueN': 12, 'prn': 17}}; W.issues = {12: issue(12, 'mmm', 'closed', 'completed')}
W.prs = [pr(17, 'robot/mmm', state='closed', merged=True)]; W.run()
t('correction publiée, ticket fermé → inchangé', (W.bugs['mmm']['status'], W.issues[12]['state']), ('merged', 'closed'))
# 12. jamais de publication automatique d'une correction sensible sans autorisation
W = World(); W.bugs = {'nnn': {'m': 'q', 'status': 'new', 'issueN': 13}}; W.issues = {13: issue(13, 'nnn')}
W.prs = [pr(18, 'robot/nnn')]; W.files = {18: [{'filename': 'js/wallet.js', 'status': 'modified', 'patch': '+ bal = 1'}, TF('tn')]}; W.run()
t('correction sensible → marquée sensible, non publiée', (W.bugs['nnn'].get('sensitive'), len(W.did('PUT', '/merge'))), (True, 0))

# 13. dépôt public : une pull request venue d'un fork (même avec une branche robot/<sig> ou « Fixes #N ») n'est jamais reliée ni publiée
W = World(); W.bugs = {'ooo': {'m': 'q', 'status': 'new', 'issueN': 14, 'approve': True, 'appPr': 19, 'appSha': 's19'}}; W.issues = {14: issue(14, 'ooo')}
F = pr(19, 'robot/ooo', body='Fixes #14'); F['head']['repo'] = {'full_name': 'pirate/r'}; W.prs = [F]; W.files = {19: [JS, TF('to')]}; W.run()
t('PR d’un fork → ignorée, jamais publiée', (W.bugs['ooo']['status'], W.bugs['ooo'].get('prn'), len(W.did('PUT', '/merge'))), ('new', None, 0))
W = World(); W.bugs = {'ppp': {'m': 'q', 'status': 'new', 'issueN': 15}}; W.issues = {15: issue(15, 'ppp')}
F = pr(20, 'robot/ppp'); F['head']['repo'] = None; W.prs = [F]; W.run()
t('PR dont le fork a été supprimé → ignorée', W.bugs['ppp'].get('prn'), None)

print(f'\n{n - fail} OK, {fail} FAIL'); sys.exit(1 if fail else 0)
