"""grid.py OUT.png SEX MOTION VIEW [SET...] : every set, one picture each"""
import sys,io,json
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
out,x,mo,v=sys.argv[1:5];S=sys.argv[5:] or [k for k,c in json.load(open('../../img/3d/wardrobe/catalog.json',encoding='utf8'))['sets'].items() if x in c]
N=9;o=Image.new('RGB',(280*N,480*((len(S)+N-1)//N)));d=ImageDraw.Draw(o)
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800));p.on('pageerror',lambda e:print('ERR',e))
  for i,s in enumerate(S):
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.locator('#angles button').nth(int(v)).click();p.wait_for_timeout(500)
    im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');w,h=im.size;P=(280*(i%N),480*(i//N));o.paste(im.crop((w//2-140,130,w//2+140,610)),P);d.text((P[0]+6,P[1]+4),s,fill='white')
  b.close()
o.save(out)
