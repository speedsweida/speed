# Taxi / Repas (Speed Driver) : offre d'un service désactivé rendue, offre autorisée affichée, bouton de préférences, service verrouillé par Speed ; aucune erreur.
from playwright.sync_api import sync_playwright
import json, time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
now=int(time.time()*1000)
def seed(pref, fleet=None):
    pros={'drvX':{'name':'Kamal K','status':'approved','skills':['taxi','food'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'lat':32.7089,'lon':36.5694,'seen':now,**({'pref':pref} if pref is not None else {}),**({'fleet':fleet} if fleet else {})}}
    d={'private':{'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},'pros':pros,
       'orders':{'f1':{'service':'food','cid':'c1','cname':'Lina','rid':'resX','rname':'Chez Sami','rstatus':'ready','prep':10,'from':'soueida-centre','to':'salkhad','total':9,'sub':4,'fee':5,'status':0,'createdAt':now,'no':'031','disp':{'pid':'drvX','until':now+170000}}}}
    if fleet: d['fleetperm']={fleet:{'svc':['taxi']}}
    return d
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def page(d, lang='fr'):
        ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation'])
        D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e)+' @ '+str(getattr(e,'stack',''))[:300])); route(D)
        D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');localStorage.setItem('osgo-demo-db',%s);localStorage.setItem('osgo-lang','%s');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['taxi','food'],at:'soueida-centre',rad:40,veh:0,online:true}));}""" % (json.dumps(json.dumps(d)), lang))
        D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(8000); return D
    db=lambda D: json.loads(D.evaluate("localStorage.getItem('osgo-demo-db')"))
    # 1) chauffeur « taxi uniquement » : l'offre repas déjà envoyée est rendue, jamais affichée
    D=page(seed(['taxi']))
    o=db(D)['orders']['f1']; assert not D.query_selector('#psheet .ofacc'), 'offre repas affichée'
    assert (o.get('disp') is None) and 'drvX' in (o.get('tried') or []), o
    assert D.is_visible('#ppref') and '🚕' in D.inner_text('#ppref') and '🍔' not in D.inner_text('#ppref'), D.inner_text('#ppref')
    pr=db(D)['pros']['drvX']; assert pr.get('wsvc')==['taxi'], pr
    # 2) préférences : activer le repas → enregistré dans le compte
    D.click('#ppref'); D.wait_for_timeout(400); assert D.is_visible('#wsheet')
    assert D.get_attribute('[data-wss="taxi"]','aria-checked')=='true' and D.get_attribute('[data-wss="food"]','aria-checked')=='false'
    D.click('[data-wss="food"]'); D.wait_for_timeout(800)
    pr=db(D)['pros']['drvX']; assert pr.get('pref')==['taxi','food'] and pr.get('wsvc')==['taxi','food'], pr
    D.click('[data-wss="taxi"]'); D.click('[data-wss="food"]'); D.wait_for_timeout(800)
    pr=db(D)['pros']['drvX']; assert pr.get('pref')==[] and pr.get('wsvc')==[], pr
    assert 'nouvelles missions' in D.inner_text('#wsheet'), D.inner_text('#wsheet')
    D.screenshot(path='/tmp/tws1.png'); D.context.close()
    # 3) ancien compte (sans préférence) : l'offre repas est affichée comme avant
    D=page(seed(None)); D.wait_for_timeout(500)
    assert db(D)['orders']['f1'].get('disp'), 'ancien compte : offre gardée'
    D.context.close()
    # 4) flotte limitée au taxi par Speed : le repas est verrouillé avec l'explication
    D=page(seed(None,'F1'),'ar'); D.click('#ppref'); D.wait_for_timeout(400)
    assert D.get_attribute('[data-wss="food"]','disabled') is not None and 'Speed' in D.inner_text('[data-wss="food"]'), D.inner_text('#wsheet')
    o=db(D)['orders']['f1']; assert o.get('disp') is None, o
    D.screenshot(path='/tmp/tws2.png'); D.context.close()
    print('erreurs', errs); assert not errs, errs; b.close()
