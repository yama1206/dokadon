import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=1100),device_scale_factor=3)
  for a in sys.argv[2:]:
    s,x,v,y0,y1=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle');p.wait_for_function(OK,timeout=20000);p.select_option('#lod','near');p.wait_for_timeout(300)
    for i in v:
      p.locator('#angles button').nth(int(i)).click();p.wait_for_timeout(350);m=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=m.height;y0_,y1_=float(y0),float(y1);w=int(h*(y1_-y0_)/2);R.append(m.crop((m.width//2-w,int(h*y0_),m.width//2+w,int(h*y1_))).resize((800,800)))
  b.close()
c=min(3,len(R));o=Image.new('RGB',(800*c,800*((len(R)+c-1)//c)));[o.paste(m,(800*(k%c),800*(k//c))) for k,m in enumerate(R)];o.save(sys.argv[1])
