"""pose.py OUT.png SET:sex[:motion] ... : whole figure front, left, back, and the joints seen from the side"""
import io,sys,json
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=1100),device_scale_factor=2);p.on('pageerror',lambda e:print('ERR',e))
  for a in sys.argv[2:]:
    s,x,*m=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={(m or ["idle"])[0]}');p.wait_for_function(OK,timeout=25000);p.select_option('#lod','near');p.wait_for_timeout(500)
    J=p.evaluate("()=>{const q=window.wardrobeTest.people[0],o={};q.o.updateMatrixWorld(true);for(const k in q.J){const v=q.J[k].getWorldPosition(new q.J[k].position.constructor());o[k]=[v.x,v.y,v.z].map(n=>+n.toFixed(3))}return o}");print(a,{k:v for k,v in J.items() if not k.endswith('R')})
    for i in(0,1,2):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(350);g=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=g.height;g=g.crop((g.width//2-int(h*.17),int(h*.2),g.width//2+int(h*.17),int(h*.8))).resize((600,1059));ImageDraw.Draw(g).text((5,5),a,fill='white');R.append(g)
  b.close()
o=Image.new('RGB',(600*6,1059*((len(R)+5)//6)));[o.paste(m,(600*(k%6),1059*(k//6))) for k,m in enumerate(R)];o.save(sys.argv[1])
