import io,sys,json
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
def var(hx,ch,hd,tz,ux,uz,fx,hdz):return {'hips':[hx,0,0],'chest':[ch,0,0],'head':[hd,0,0],**{k+s:v for s,g in(('L',1),('R',-1)) for k,v in(('thigh',[-hx,0,tz*g]),('uArm',[ux,.11*g,uz*g]),('fArm',[fx,.4*g,0]),('hand',[.06,.73*g,hdz*g]))}}
VS={'now':None,'A':var(-.07,.05,.0,-.02,-.02,.15,-.17,-.24),'B':var(-.12,.07,.02,-.03,.02,.13,-.16,-.2)}
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=1100),device_scale_factor=2);p.on('pageerror',lambda e:print('ERR',e))
  for s in sys.argv[2:]:
    for n,v in VS.items():
      p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex=female&motion=idle');p.wait_for_function(OK,timeout=25000);p.select_option('#lod','near')
      if v:p.evaluate("v=>Object.assign(window.wardrobeTest.people[0].clothes.idlePose,v)",v)
      p.wait_for_timeout(900)
      for i in(0,1):
        p.locator('#angles button').nth(i).click();p.wait_for_timeout(350);g=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=g.height;g=g.crop((g.width//2-int(h*.16),int(h*.2),g.width//2+int(h*.16),int(h*.8))).resize((560,1050));ImageDraw.Draw(g).text((5,5),s+' '+n,fill='white');R.append(g)
  b.close()
o=Image.new('RGB',(560*6,1050*((len(R)+5)//6)));[o.paste(m,(560*(k%6),1050*(k//6))) for k,m in enumerate(R)];o.save(sys.argv[1])
