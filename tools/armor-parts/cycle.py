"""cycle.py OUT.png SET:sex:motion ... : back and side at eight moments of the movement"""
import sys,io
from playwright.sync_api import sync_playwright
from PIL import Image
rows=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800));p.on('pageerror',lambda e:print('ERR',e))
  for a in sys.argv[2:]:
    s,x,mo=a.split(':')[:3];p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near')
    for v in(2,1):
      p.locator('#angles button').nth(v).click();p.wait_for_timeout(400);r=Image.new('RGB',(8*320,500))
      for i in range(8):
        im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');w,h=im.size;r.paste(im.crop((w//2-160,130,w//2+160,630)),(320*i,0));p.wait_for_timeout(37)
      rows.append(r)
  b.close()
W=Image.new('RGB',(2560,500*len(rows)));[W.paste(r,(0,500*i)) for i,r in enumerate(rows)];W.save(sys.argv[1])
