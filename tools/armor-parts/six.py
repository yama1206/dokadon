"""six.py OUT.png [SET:sex ...] : one browser (several at once hang), four angles each, one row per outfit"""
import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image
R=[];OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')"
A=sys.argv[2:] or [s+':'+x for s in('felgnas','crimson_serpent','volcano_dragon') for x in('male','female')]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=1100),device_scale_factor=2);p.on('pageerror',lambda e:print('ERR',e))
  for a in A:
    s,x=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle');p.wait_for_function(OK,timeout=20000);p.select_option('#lod','near');p.wait_for_timeout(300)
    for i in range(4):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(350);m=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=m.height;R.append(m.crop((m.width//2-int(h*.16),int(h*.2),m.width//2+int(h*.16),int(h*.8))).resize((560,1050)))
  b.close()
n=len(A);c=4 if n<3 else 8;o=Image.new('RGB',(560*c,1050*((4*n+c-1)//c)))
for k,m in enumerate(R):o.paste(m,(560*(k%c),1050*(k//c)))
o.save(sys.argv[1])
