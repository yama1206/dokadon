"""zoom.py OUT.png SET:sex[:query] ... : upper body and lower body large, front / 3-4 / side / back"""
import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image
rows=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1500,height=1500))
  for a in sys.argv[2:]:
    s,x,*q=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle'+('&'+q[0] if q else ''));p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near');r=[]
    for i in range(4):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(500);im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');c=im.width//2;h=im.height;r.append(im.crop((c-330,int(h*.12),c+330,int(h*.95))))
    R=Image.new('RGB',(660*4,r[0].height));[R.paste(m,(660*i,0)) for i,m in enumerate(r)];rows.append(R)
  b.close()
o=Image.new('RGB',(rows[0].width,sum(r.height for r in rows)));y=0
for r in rows:o.paste(r,(0,y));y+=r.height
o.save(sys.argv[1]);print(o.size)
