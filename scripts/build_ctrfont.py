"""Prépare js/ctrfont.js : police Cairo (licence OFL) réduite aux signes utiles + tables de mise en forme arabe, pour écrire les PDF des contrats
sans service extérieur, à l'identique sur le serveur et dans les applis. À relancer seulement si la police change.
Usage : python scripts/build_ctrfont.py Cairo_400Regular.ttf   (paquet npm @expo-google-fonts/cairo ; pip install fonttools uharfbuzz pillow)"""
import sys, io, json, zlib, base64, unicodedata
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
src = sys.argv[1]; F = TTFont(src); cm = F.getBestCmap(); order = F.getGlyphOrder()
forms, lig = {}, {}; IX = {'<isolated>': 0, '<final>': 1, '<initial>': 2, '<medial>': 3}
for cp in [*range(0xFB50, 0xFC00), *range(0xFE80, 0xFEFD)]:
    d = unicodedata.decomposition(chr(cp)).split()
    if not d or d[0] not in IX or cp not in cm: continue
    b = [int(x, 16) for x in d[1:]]
    if len(b) == 1 and 0x621 <= b[0] <= 0x6D3: forms.setdefault(b[0], [0, 0, 0, 0])[IX[d[0]]] = cp
    elif len(b) == 2 and b[0] == 0x644 and b[1] in (0x622, 0x623, 0x625, 0x627): lig.setdefault(b[1], [0, 0])[IX[d[0]]] = cp
for k, v in forms.items():          # forme isolée : la lettre elle-même
    if not v[0] or k in cm: v[0] = k if k in cm else v[0]
forms.setdefault(0x621, [0x621, 0, 0, 0])
MARKS = [*range(0x64B, 0x653), 0x670]; DUO = {'ٌّ': 0xFC5E, 'ٍّ': 0xFC5F, 'َّ': 0xFC60, 'ُّ': 0xFC61, 'ِّ': 0xFC62}
font = hb.Font(hb.Face(open(src, 'rb').read()))
def shape(t):
    b = hb.Buffer(); b.add_str(t); b.direction = 'rtl'; b.script = 'Arab'; b.language = 'ar'; hb.shape(font, b, {'kern': False}); return [(order[i.codepoint], p.x_advance, p.x_offset, p.y_offset) for i, p in zip(b.glyph_infos, b.glyph_positions)]
Z = '‍'; CTX = [('', ''), (Z, ''), ('', Z), (Z, Z)]
def off(t, pre, post, g):           # position du signe par rapport à l'origine de la lettre
    r = [x for x in shape(pre + t + post) if x[0] == g]; return (r[0][2], r[0][3]) if r else None
up, dn = {}, {}
for b, fs in forms.items():
    for i, cp in enumerate(fs):
        if not cp: continue
        a, k = off(chr(b) + 'َ', *CTX[i], cm[0x64e]), off(chr(b) + 'ِ', *CTX[i], cm[0x650])
        if a: up[cp] = a
        if k: dn[cp] = k
delta = {}; ref = 0x645
for m in MARKS:
    if m not in cm: continue
    o = off(chr(ref) + chr(m), '', '', cm[m]); low = m in (0x64D, 0x650); base = (dn if low else up)[ref]
    if o: delta[m] = [1 if low else 0, o[0] - base[0], o[1] - base[1]]
duo = {}
for t, cp in DUO.items():
    g = next((x for x in shape(chr(ref) + t) if x[1] == 0), None)
    if g and cp in cm: duo[cp] = g; delta[cp] = [0, g[2] - up[ref][0], g[3] - up[ref][1]]
keep = {*range(0x20, 0x7F), *range(0xA0, 0x100), 0x60C, 0x61B, 0x61F, 0x640, *range(0x660, 0x66A), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, *MARKS, *delta, *forms, *[c for v in forms.values() for c in v if c], *[c for v in lig.values() for c in v]} & set(cm)
opt = subset.Options(); opt.hinting = False; opt.layout_features = []; opt.notdef_outline = True; opt.name_IDs = [0, 1, 2, 6, 13]; opt.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'kern', 'STAT', 'DSIG', 'OS/2', 'post']
S = subset.Subsetter(opt); S.populate(unicodes=keep); S.subset(F); scm = F.getBestCmap(); gid = {cp: F.getGlyphID(n) for cp, n in scm.items()}; aw = F['hmtx'].metrics
G = {cp: [gid[cp], 0 if cp in delta else aw[scm[cp]][0]] for cp in sorted(scm)}
F['cmap'].tables = [t for t in F['cmap'].tables if t.isUnicode()][:1]; out = io.BytesIO(); F.save(out); raw = out.getvalue()
ic = Image.open('icons/speed-logo-512.png').convert('RGBA').resize((128, 128), Image.LANCZOS); bg = Image.new('RGB', ic.size, '#fff'); bg.paste(ic, mask=ic.split()[3]); jb = io.BytesIO(); bg.save(jb, 'JPEG', quality=88)
h = F['head']; D = {'g': G, 'forms': forms, 'lig': lig, 'up': up, 'dn': dn, 'delta': delta, 'duo': {ord(t[1]): cp for t, cp in DUO.items() if cp in duo}, 'asc': F['hhea'].ascent, 'desc': F['hhea'].descent, 'bbox': [h.xMin, h.yMin, h.xMax, h.yMax], 'len': len(raw)}
open('js/ctrfont.js', 'w').write('// Fichier généré par scripts/build_ctrfont.py — police Cairo réduite (© The Cairo Project Authors, licence SIL OFL 1.1) et tables arabes\nexport const FD = ' + json.dumps(D, separators=(',', ':')) + ";\nexport const FZ = '" + base64.b64encode(zlib.compress(raw, 9)).decode() + "';\nexport const LOGO = '" + base64.b64encode(jb.getvalue()).decode() + "';\n")
print('police', len(raw), 'fichier', len(open('js/ctrfont.js').read()), 'signes', len(G), 'marques', delta, duo)
