#!/usr/bin/env python3
# Règles Speed + bloc Speed Teams, dans un NOUVEAU fichier. Le fichier firestore.rules du dépôt n'est jamais modifié, rien n'est publié.
# Usage : python3 teams/scripts/rules.py <règles Speed> <sortie>
import os, re, sys
T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(sys.argv[1], encoding='utf-8').read(); add = open(T + '/rules/teams.rules', encoding='utf-8').read()
if 'match /tmUsers/' in src: sys.exit('Ces règles contiennent déjà Speed Teams.')
m = re.search(r'\n  \}\n\}\s*$', src)
if not m: sys.exit('Fin des règles Speed non reconnue : réunion annulée.')
for f in ('authed()', 'me()', 'ownerUid()', 'isOwner()', 'changes(keys)'):
    if 'function ' + f not in src: sys.exit('Fonction absente des règles Speed : ' + f)
dup = set(re.findall(r'^    function (\w+)', add, re.M)) & set(re.findall(r'function (\w+)', src))
if dup: sys.exit('Noms de fonctions déjà utilisés : ' + ', '.join(dup))
out = src[:m.start()] + '\n' + add.rstrip() + src[m.start():]
assert out.replace('\n' + add.rstrip(), '', 1) == src
open(sys.argv[2], 'w', encoding='utf-8').write(out); print('règles réunies :', len(out.encode()), 'octets (limite Firebase 262144)')
