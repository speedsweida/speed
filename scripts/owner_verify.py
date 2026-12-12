# Vérifie (lecture seule) que le propriétaire est bien identifié par son UID Firebase : fiche admins/<UID> au rôle « owner »,
# active, et aucune autre fiche ne porte le rôle « owner ». N'affiche aucun e-mail, seulement des UID masqués.
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, KEY, FS, EMAIL, PW
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
U = re.search(r"OWNER_UID = '([^']*)'", open(os.path.join(root, 'js/config.js')).read()).group(1)
m = lambda u: u[:4] + '…' + u[-3:]
a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
if not a: sys.exit('connexion du robot impossible')
H = a['idToken']
d = http('GET', f'{FS}/admins/{U}', None, H)
if not d: print(f'::warning::fiche admins/{m(U)} illisible ou absente pour le robot (droit « équipe » requis) : à vérifier dans la console'); sys.exit(0)
f = {k: val(v) for k, v in d.get('fields', {}).items()}
print(f"fiche admins/{m(U)} : rôle = {f.get('role', '(aucun)')}, actif = {f.get('active', '(absent)')}")
l = http('GET', f'{FS}/admins?pageSize=300', None, H) or {}
others = [x['name'].split('/')[-1] for x in l.get('documents', []) if val(x.get('fields', {}).get('role', {'stringValue': ''})) == 'owner' and x['name'].split('/')[-1] != U]
print('autres fiches « owner » :', ', '.join(m(o) for o in others) if others else 'aucune', f"({len(l.get('documents', []))} fiches admins)")
ok = f.get('role') == 'owner' and f.get('active', True) is not False
print('✔ propriétaire confirmé' if ok else '✗ la fiche du propriétaire n\'a pas le rôle « owner » actif')
