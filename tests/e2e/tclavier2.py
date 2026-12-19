# Clavier du téléphone DANS les parcours complets : signature des contrats, règlement des chauffeurs, codes de sécurité, factures, recharge du portefeuille.
# Les essais existants (tcontracts, tdrvset, tsec, tinv, ttopup) sont rejoués tels quels ; avant chaque champ qu'ils remplissent, le champ est contrôlé
# au format téléphone avec les deux claviers simulés (voir tclavier.py) : visible, jamais recréé, curseur gardé, toutes les lettres arrivent.
# Usage : python tclavier2.py [tcontracts tdrvset …]. Simulation dans un navigateur : ce ne sont pas de vrais téléphones.
import os, sys, re
_d = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(_d, 'tclavier.py'), encoding='utf8').read()
g0 = re.search(r"NAME=(.+)\n", _s); NAME = eval(g0.group(1)); W, H, KB = 390, 844, 336
from playwright.sync_api import Page
fill0 = Page.fill; bad = {}; seen = {}; cur = ['']; busy = [0]
PREP = '''([e,ios])=>{const vv=visualViewport;if(!('__kb' in window)){const h=Object.getOwnPropertyDescriptor(VisualViewport.prototype,'height').get;window.__kb=0;Object.defineProperty(vv,'height',{configurable:true,get(){return h.call(vv)-window.__kb}});const sc=window.scrollTo;window.scrollTo=function(...a){window.__st=(window.__st||0)+1;return sc.apply(window,a)}}
 if(document.activeElement)document.activeElement.blur();if(!e.isConnected)return null;e.scrollIntoView({block:'center',behavior:'instant'});e.focus({preventScroll:true});window.__f=e;window.__lost=0;window.__st=0;e.addEventListener('blur',()=>window.__lost++);
 return {n:('''+NAME+''')(e),num:/number|tel/.test(e.type)||/numeric|decimal|tel/.test(e.inputMode),lat:/email|password|url/.test(e.type)||/email/.test(e.inputMode)||/off|characters/.test(e.autocapitalize)||e.dir==='ltr',type:e.type,max:e.maxLength,foc:document.activeElement===e,y:scrollY}}'''
SEEN = '''()=>{const e=window.__f,a=document.activeElement;if(!e.isConnected)return {rec:1};const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+Math.min(r.height/2,24));return {rec:0,foc:a===e,lost:window.__lost,st:window.__st,v:e.value,y:scrollY,vis:r.top>=-2&&r.top+Math.min(r.height,40)<=innerHeight+2,cov:t&&t!==e&&!e.contains(t)&&!t.contains(e)?(t.id||t.className||t.tagName):'',msg:!!e.closest('.lchat,.chatm')||e.id==='dkin'}}'''
# actualisation venue d'un autre téléphone, sans rien écrire dans la base de l'essai
POKE = '''()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K)||'{}');if(d.config)d.config.zz={id:'zz',n:Date.now()};for(const c of ['orders','pros','restos','dset','contracts','onb','invoices','topups','wallets'])for(const o of Object.values(d[c]||{}))if(o&&typeof o==='object')o.zz=Date.now();d.__ops=d.__ops||[];dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}'''
BACK = '''()=>{dispatchEvent(new StorageEvent('storage',{key:'osgo-demo-db',newValue:localStorage.getItem('osgo-demo-db')||'{}'}))}'''
def ko(k): bad.setdefault(k, set()).add(cur[0])
norm = lambda s: ''.join(c for c in str(s).lower() if c.isalnum())
def fill(self, selector, value, **kw):
    if busy[0]: return fill0(self, selector, value, **kw)
    h = self.wait_for_selector(selector, state='attached', timeout=8000); info = None
    if not (h and h.is_visible() and h.is_enabled()) or h.evaluate("e=>/date|time|month|range|color/.test(e.type)||e.readOnly"): return fill0(self, selector, value, **kw)
    vp = self.viewport_size; busy[0] = 1
    try:
        chk = self.evaluate("()=>[...document.querySelectorAll('input[type=checkbox],input[type=radio]')].map(i=>[i.id,JSON.stringify({...i.dataset}),i.value,i.checked])"); old = h.input_value(); self.set_viewport_size({'width': W, 'height': H}); self.wait_for_timeout(260)
        for ios in (True, False):
            self.evaluate('()=>{if(document.activeElement)document.activeElement.blur()}'); self.wait_for_timeout(400)  # une personne ne quitte et ne reprend pas un champ au même instant
            h = self.query_selector(selector)
            if not h or not h.is_visible(): continue
            f = h.evaluate('(e,i)=>(' + PREP + ')([e,i])', ios); w = f['n'] + (' iPhone' if ios else ' Android')
            if not f['foc']: ko('ne prend pas le curseur ' + w); continue
            if ios: self.evaluate(f"()=>{{window.__kb={KB};visualViewport.dispatchEvent(new Event('resize'))}}")
            else: self.set_viewport_size({'width': W, 'height': H - KB}); self.evaluate("()=>window.__f.scrollIntoView({block:'center',behavior:'instant'})")
            self.wait_for_timeout(230); r = self.evaluate(SEEN)
            if r['rec']: ko('recréé à l’ouverture du clavier ' + w)
            elif not r['foc']: ko('curseur perdu à l’ouverture du clavier ' + w)
            elif ios and not r['msg'] and (r['st'] or r['y'] != f['y']): ko('page ramenée en haut ' + w)
            elif not r['vis']: ko('caché ' + w)
            elif r['cov'] and not ios: ko('recouvert ' + w + ' par ' + r['cov'])
            txt = '1234' if f['num'] else 'abcd' if f['lat'] else 'مرحب'
            if 0 < f['max'] < 4: txt = txt[:f['max']]
            self.evaluate("()=>{try{window.__f.select()}catch(e){}}")
            for k, ch in enumerate(txt):
                self.keyboard.type(ch) if ord(ch) < 128 else self.keyboard.insert_text(ch)
                if k in (0, 2): self.evaluate(POKE); self.wait_for_timeout(160)
            r = self.evaluate(SEEN)
            if r['rec']: ko('recréé pendant la saisie ' + w)
            elif not r['foc'] or r['lost']: ko('curseur perdu pendant la saisie ' + w)
            elif norm(r['v']) != norm(txt): ko(f"lettres perdues {w} : « {r['v']} »")
            seen.setdefault(f['n'], set()).add('i' if ios else 'a')
            if ios: self.evaluate("()=>{window.__kb=0;visualViewport.dispatchEvent(new Event('resize'))}")
        self.evaluate(BACK); self.set_viewport_size(vp); self.wait_for_timeout(260)
        if self.query_selector(selector): fill0(self, selector, old)
        # cases cochées mais pas enregistrées : remises comme avant le contrôle (il change la largeur de l'écran, ce qu'un téléphone ne fait pas)
        self.evaluate("L=>{for(const i of document.querySelectorAll('input[type=checkbox],input[type=radio]')){const m=L.find(x=>x[0]===i.id&&x[1]===JSON.stringify({...i.dataset})&&x[2]===i.value);if(m&&m[3]!==i.checked)i.click()}}", chk)
    finally: busy[0] = 0
    return fill0(self, selector, value, **kw)
if __name__ == '__main__':
    L = [a for a in sys.argv[1:] if a != 'fr'] or ['tcontracts', 'tdrvset', 'tsec']; Page.fill = fill; fails = []; av = sys.argv[:]
    for n in L:
        cur[0] = n; sys.argv = [n, 'fr']; a = len(seen)
        try: exec(compile(open(os.path.join(_d, n + '.py'), encoding='utf8').read(), n, 'exec'), {'__name__': 'x', '__file__': os.path.join(_d, n + '.py')}); print('parcours', n, 'OK ·', len(seen) - a, 'champs')
        except BaseException as e: fails.append(n); import traceback; print('parcours', n, 'ÉCHEC', type(e).__name__, str(e)[:400]); print(traceback.format_exc()[-900:])
    for k, v in sorted(bad.items()): print('✗', k, '←', ', '.join(v))
    print('champs contrôlés', len(seen), ':', ' '.join(sorted(seen)))
    if bad or fails: print('errs [', len(bad) + len(fails), ']'); sys.exit(1)
    print('OK tclavier2')
