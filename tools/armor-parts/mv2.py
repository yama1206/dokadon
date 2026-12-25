import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')"
R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=800),device_scale_factor=2);p.on('pageerror',lambda e:print('ERR',e))
  for a in sys.argv[1:]:
    s,x,m,v=a.split(':')
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={m}');p.wait_for_function(OK,timeout=25000);p.select_option('#lod','near')
    for q in v:
      p.locator('#angles button').nth(int(q)).click();p.wait_for_timeout(450);i=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=i.height;i=i.crop((i.width//2-h//4,h//6,i.width//2+h//4,h*2//3)).resize((600,600));ImageDraw.Draw(i).text((5,5),a+q);R.append(i)
  b.close()
n=4;o=Image.new('RGB',(600*n,600*((len(R)+n-1)//n)));[o.paste(i,(600*(k%n),600*(k//n))) for k,i in enumerate(R)];o.save('mv.png')
