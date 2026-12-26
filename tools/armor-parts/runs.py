"""runs.py OUT SET:sex ... : running, from behind and from the side, at six moments"""
import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=700,height=800))
  for a in sys.argv[2:]:
    s,x=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=run');p.wait_for_function(OK,timeout=25000);p.wait_for_timeout(700)
    for i in(2,1):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(300)
      for k in range(5):
        g=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=g.height;g=g.crop((g.width//2-int(h*.22),int(h*.25),g.width//2+int(h*.22),int(h*.88))).resize((240,344));ImageDraw.Draw(g).text((3,3),a,fill='white');R.append(g);p.wait_for_timeout(70)
  b.close()
o=Image.new('RGB',(2400,344*(len(R)//10)));[o.paste(m,(240*(k%10),344*(k//10))) for k,m in enumerate(R)];o.save(sys.argv[1])
