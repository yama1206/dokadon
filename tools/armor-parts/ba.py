"""ba.py : before/after sheets"""
import sys,io
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw,ImageFont
OLD='C:/Users/maild/AppData/Local/Temp/old/';F=ImageFont.truetype('C:/Windows/Fonts/meiryob.ttc',22)
FREEZE="t=>{window.__t=t}"
def shots(pw,old,jobs):
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=860));p.on('pageerror',lambda e:print('ERR',e));o={}
  if old:
    for n in('wardrobe','hunter-rig','hunter-motions','wardrobe-motion'):p.route('**/kajutou/'+n+'.js*',lambda r,*,n=n:r.fulfill(body=open(OLD+'lib/jsm/kajutou/'+n+'.js',encoding='utf8').read(),content_type='text/javascript'))
  for s,x,mo,v in jobs:
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near');p.locator('#angles button').nth(v).click();p.wait_for_timeout(600)
    im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');w,h=im.size;o[s,x,mo,v]=im.crop((w//2-170,110,w//2+170,min(h,700)))
  b.close();return o
def sheet(name,cols,A,B):
  h=max(i.height for i in A.values());W=Image.new('RGB',(340*len(cols),(h+34)*2),'#1c2229');d=ImageDraw.Draw(W)
  for j,(X,t) in enumerate([(A,'前'),(B,'後')]):
    y=j*(h+34)
    for i,(k,l) in enumerate(cols):W.paste(X[k],(340*i,y+34));d.text((340*i+8,y+2),f'{t}　{l}',fill='#ffd27a' if j else '#cfd8e3',font=F)
  W.save(name)
c1=[(('none','female','idle',0),'女性 正面'),(('none','female','idle',1),'女性 横'),(('none','male','idle',0),'男性 正面'),(('none','male','idle',1),'男性 横'),(('none','female','walk',0),'女性 歩き'),(('none','female','run',0),'女性 走り'),(('none','male','run',0),'男性 走り')]
c2=[(('leather','female','idle',0),'革 女性'),(('thunder_eel','female','idle',0),'雷鰻 女性'),(('eternal_beast','female','idle',0),'巨象 女性'),(('volcano_dragon','male','idle',0),'火山竜 男性'),(('yomi_samurai','male','idle',0),'武者 男性'),(('volcano_dragon','female','run',0),'火山竜 走り'),(('thunder_eel','female','run',0),'雷鰻 走り')]
with sync_playwright() as pw:
  J=[k for k,_ in c1+c2];A=shots(pw,True,J);B=shots(pw,False,J)
sheet('sotai_hikaku.png',c1,A,B);sheet('bougu_hikaku.png',c2,A,B)
