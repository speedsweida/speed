# Messageries des 7 applis, en arabe, pendant que l'autre personne écrit et envoie : texte mélangé (arabe + chiffres + latin), suppression,
# sélection, remplacement, copier-coller, correction d'un mot en cours de composition (clavier prédictif), bouton « envoyer », photo jointe.
import os
H=os.path.dirname(os.path.abspath(__file__)); src=open(os.path.join(H,'tsaisie.py') if os.path.exists(os.path.join(H,'tsaisie.py')) else '/tmp/tsaisie.py',encoding='utf8').read()
import base64
PNG='/tmp/msgphoto.png'; open(PNG,'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGP8z8Dwn4GBgYmBgYFhcFIAAB4QAQ/9gJ0vAAAAAElFTkSuQmCC'))
NEW='''
MIX='طلب 401 من Burger King، المبلغ 12500 ل.س'
def typ(pg,sel,txt,label,poke):
    global n; n+=1; R={}
    val=lambda: pg.evaluate("s=>{const i=document.querySelector(s);return [i.value,i.selectionStart,i.selectionEnd,i===window.__el,document.activeElement===i]}",sel)
    def chk(k,ok,x=''): R[k]=ok; ok or print('   ✗',label,'·',k,x)
    pg.evaluate("s=>{const i=document.querySelector(s);i.focus();window.__el=i}",sel)
    for k,ch in enumerate(MIX):
        pg.keyboard.type(ch) if ord(ch)<128 else pg.keyboard.insert_text(ch)
        if k in (4,9,17,28): poke(k); pg.wait_for_timeout(650)
    v=val(); chk('texte mélangé',v[0]==MIX and v[1]==len(MIX) and v[3] and v[4],v)
    for k in range(4):
        pg.keyboard.press('Backspace')
        if k==1: poke(50); pg.wait_for_timeout(650)
    v=val(); chk('suppression',v[0]==MIX[:-4] and v[1]==len(MIX)-4,v)
    i=MIX.index('Burger'); pg.evaluate("([s,a,b])=>document.querySelector(s).setSelectionRange(a,b)",[sel,i,i+11]); poke(51); pg.wait_for_timeout(650)
    v=val(); chk('sélection gardée',v[1:3]==[i,i+11],v); pg.keyboard.insert_text('مطعم الشام'); v=val(); want=MIX[:-4].replace('Burger King','مطعم الشام'); chk('remplacement',v[0]==want,v)
    pg.keyboard.press('Control+a'); pg.keyboard.press('Control+c'); poke(52); pg.wait_for_timeout(650); pg.keyboard.press('End'); pg.evaluate("s=>{const i=document.querySelector(s);i.setSelectionRange(i.value.length,i.value.length)}",sel); pg.keyboard.type(' ')
    poke(53); pg.wait_for_timeout(650); pg.keyboard.press('Control+v'); pg.wait_for_timeout(120); v=val(); chk('copier-coller',v[0]==want+' '+want,v)
    pg.keyboard.press('Control+a'); pg.keyboard.press('Delete'); v=val(); chk('tout effacer',v[0]=='',v)
    # clavier prédictif : le mot est « en composition » quand un message arrive ; il est ensuite corrigé, jamais doublé ni perdu
    c=pg.context.new_cdp_session(pg); pg.keyboard.insert_text('وين ')
    for w in ('ط','طل','طلب'): c.send('Input.imeSetComposition',{'text':w,'selectionStart':len(w),'selectionEnd':len(w)}); pg.wait_for_timeout(60)
    poke(54); pg.wait_for_timeout(650); c.send('Input.imeSetComposition',{'text':'طلبي','selectionStart':4,'selectionEnd':4}); c.send('Input.insertText',{'text':'طلبي'}); pg.keyboard.type('?'); v=val(); chk('correction du mot',v[0]=='وين طلبي?' and v[3] and v[4],v)
    # photo jointe pendant l'écriture, puis bouton « envoyer »
    d0=pg.evaluate("localStorage.getItem('osgo-demo-db')").count('"att"')
    f=pg.query_selector('#lchat [data-lcf="img"], .chatf [data-chf="img"], [data-dk="file"]'); f.set_input_files(PNG); pg.wait_for_timeout(1100); v=val(); chk('photo envoyée, texte gardé',pg.evaluate("localStorage.getItem('osgo-demo-db')").count('"att"')==d0+1 and v[0]=='وين طلبي?',v)
    pg.evaluate("s=>document.querySelector(s).focus()",sel); b=pg.query_selector('#lchat .lcsend, .chatf .pri, [data-dk="send"]'); b.click(); pg.wait_for_timeout(900); v=val(); db=json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
    N=sum(1 for q,c2 in db.items() if q.startswith(('sup/','chats/')) for m in c2.values() if isinstance(m,dict) and m.get('txt')=='وين طلبي?'); chk('bouton envoyer : une seule fois, champ vide, clavier ouvert',N==1 and v[0]=='' and v[4],[N,v])
    pg.keyboard.insert_text('شكراً'); v=val(); chk('message suivant tout de suite',v[0]=='شكراً',v)
    ok=all(R.values()); print('✓' if ok else '✗',label,len(R),'contrôles'); ok or bad.append(label)
'''
a=src.index('def typ('); z=src.index('with sync_playwright()'); src=src[:a]+NEW.strip()+'\n'+src[z:]
src=src.replace("for lang in ['ar','fr','en']:","for lang in ['ar']:").replace("permissions=['geolocation']","permissions=['geolocation','clipboard-read','clipboard-write']").replace('OK tsaisie','OK tmessage').replace("__file__","'/tmp/tsaisie.py'")
exec(src)
