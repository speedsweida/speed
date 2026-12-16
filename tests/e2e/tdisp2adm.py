# Speed Admin › Smart Dispatch V2 (mode démonstration, données fictives) : choix du moteur, réglages bornés, statistiques jour / semaine / mois, mode réel activé seulement après confirmation.
from playwright.sync_api import sync_playwright
import json, time, os, datetime
SHOT=os.environ.get('SHOT_DIR','/tmp'); now=int(time.time()*1000); day=lambda k: (datetime.datetime.utcfromtimestamp(now/1000+3*3600)-datetime.timedelta(days=k)).strftime('%Y-%m-%d')
S=lambda n,g,**k: dict(n=n,g=g,s=n-g,trips=n-g+g//3,tripsSaved=g-g//3,sep=n*14500,pay=int(n*14500*.8),km=g*2.1,late=n*8.1,r_delay=3,r_alone=2,r_cost=1,**k)
seed={'private':{'d1':{'role':'pro','pro':{'fn':'Kamal','ln':'K'}}},'pros':{'d1':{'name':'Kamal K','status':'approved','wk':{day(0):300}}},
 'config':{'dispatch':{'mode':'sim','engine':'v1'},'tarifs':{'cur':'SYP','rate':134.5,'comm':15,'fb':.5,'fk':.15}},
 'orders':{'o1':{'service':'food','status':3,'pid':'d1','fee':1,'sub':5,'total':6,'from':'soueida-centre','to':'shahba','no':'201','createdAt':now-60*60e3,'doneAt':now-10*60e3},'o2':{'service':'food','status':0,'rid':'R1','rstatus':'accepted','from':'soueida-centre','to':'shahba','no':'202','createdAt':now},'o3':{'service':'food','status':0,'rid':'R2','rstatus':'accepted','from':'soueida-centre','to':'shahba','no':'203','createdAt':now}},
 'dstat':{day(0):{'day':day(0),'v2':S(40,34)},day(3):{'day':day(3),'v2':S(100,88)},day(20):{'day':day(20),'v2':S(200,180)},day(45):{'day':day(45),'v2':S(999,1)},'_v2':{'day':day(0),'n':1}},
 'dsim':{'o2':{'oid':'o2','no':'202','at':now,'e':2,'action':'offer','best':None,'v2':{'pid':'d1','kind':'group','n':2,'reason':'','oids':['o2','o3'],'with':[],'save':9800}},'o3':{'oid':'o3','no':'203','at':now,'e':2,'action':'wait','best':None,'v2':{'pid':'d1','kind':'single','n':1,'reason':'delay','oids':['o3'],'with':[],'save':0}}}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for lang,W in [('ar',1280),('ar',390),('fr',1280),('en',390)]:
        ctx=b.new_context(viewport={'width':W,'height':900},service_workers='block'); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); A.route('**/vendor/firebase/**', lambda r: r.abort()); A.route('**/server.arcgisonline.com/**', lambda r: r.abort())
        A.goto('http://localhost:8766/legal.html'); A.evaluate("([d,l])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l)}", [json.dumps(seed),lang]); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
        A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
        A.evaluate("document.querySelector('[data-asec=\"dispatch\"]').click()"); A.wait_for_timeout(600)
        assert not A.query_selector('#dp2st'), 'V1 par défaut'; A.select_option('#as-dispatch [data-dpf="engine"]','v2'); A.wait_for_timeout(400)
        tx=A.inner_text('#as-dispatch'); assert A.query_selector('#dp2st') and '85 %' in tx and '34' in tx and '202 + 203' in tx, tx
        assert not A.evaluate("document.querySelector('#as-dispatch option[value=live]').disabled"), 'mode réel proposé'
        A.click('[data-dp2p="7"]'); A.wait_for_timeout(300); assert '87 %' in A.inner_text('#dp2st'), A.inner_text('#dp2st')   # (34+88)/140
        A.click('[data-dp2p="30"]'); A.wait_for_timeout(300); t=A.inner_text('#dp2st'); assert '89 %' in t and '302' in t, t            # (34+88+180)/340, sans le jour 45
        A.fill('[data-dp2="maxOrders"]','9'); A.dispatch_event('[data-dp2="maxOrders"]','change'); A.fill('[data-dp2="maxDelayMin"]','10'); A.dispatch_event('[data-dp2="maxDelayMin"]','change'); A.fill('[data-dp2="peak"]','12-15, 20-23'); A.dispatch_event('[data-dp2="peak"]','change')
        assert A.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), 'débordement'
        A.screenshot(path=f'{SHOT}/admin-v2-{lang}-{W}.png', full_page=True); A.click('#as-dispatch [data-dpa="save"]'); A.wait_for_timeout(500)
        c=json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')"))['config']; d=c['dispatch']; assert d['engine']=='v2' and d['mode']=='sim' and d['v2']['maxOrders']==5 and d['v2']['maxDelayMin']==10 and d['v2']['target']==90 and d['v2']['peak']==[{'a':12,'b':15},{'a':20,'b':23}], d
        assert c['tarifs']==seed['config']['tarifs'], 'tarifs jamais modifiés'; assert d.get('liveOn') is False and d['grouping'] is False, d
        # mode réel : refusé sans confirmation ; confirmé : mode et liveOn ensemble, regroupement toujours séparé ; retour à la simulation en un choix
        db=lambda: json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')"))['config']['dispatch']
        def save(m, ok):
            h=lambda x: x.accept() if ok else x.dismiss()
            A.on('dialog',h); A.select_option('#as-dispatch [data-dpf="mode"]',m); A.click('#as-dispatch [data-dpa="save"]'); A.wait_for_timeout(500); A.remove_listener('dialog',h)
        save('live',False); assert db()['mode']=='sim', db()
        save('live',True); d=db(); assert d['mode']=='live' and d['liveOn'] is True and d['grouping'] is False and d['v2']['maxOrders']==5, d
        A.check('#as-dispatch [data-dpf="grouping"]'); save('live',True); d=db(); assert d['grouping'] is True and d['liveOn'] is True and d['v2']['peak']==[{'a':12,'b':15},{'a':20,'b':23}], d
        A.uncheck('#as-dispatch [data-dpf="grouping"]'); save('live',True); d=db(); assert d['grouping'] is False and d['liveOn'] is True, d
        save('sim',True); d=db(); assert d['mode']=='sim' and d['liveOn'] is False, d
        assert json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')"))['config']['tarifs']==seed['config']['tarifs']; ctx.close()
    print('errs',errs); assert not errs; b.close(); print('OK tdisp2adm')
