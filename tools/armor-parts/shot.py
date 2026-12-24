"""shot.py OUT.png SET[:sex[:motion]] ... : the wardrobe page, front / left / back per entry"""
import sys,io
from playwright.sync_api import sync_playwright
from PIL import Image
rows=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800));p.on('pageerror',lambda e:print('ERR',e));p.on('console',lambda m:print('CON',m.text) if m.type=='error' and 'favicon' not in m.text else None)
  for a in sys.argv[2:]:
    s,x,mo,*q=(a.split(':')+['male','idle'][len(a.split(':'))-1:])[:3]+a.split(':')[3:]
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}'+('&'+q[0] if q else ''))
    p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=60000);p.select_option('#lod','near');p.evaluate("document.querySelector('#pause')");ims=[]
    for i in(0,1,2):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(450);im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');w,h=im.size;ims.append(im.crop((w//2-240,40,w//2+240,h-70)))
    r=Image.new('RGB',(1440,ims[0].height));[r.paste(im,(480*i,0)) for i,im in enumerate(ims)];rows.append(r)
  b.close()
n=len(rows);cols=1 if n<3 else 2;W=Image.new('RGB',(1440*cols,rows[0].height*((n+cols-1)//cols)));[W.paste(r,(1440*(i%cols),rows[0].height*(i//cols))) for i,r in enumerate(rows)];W.save(sys.argv[1])
