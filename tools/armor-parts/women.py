import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=700,height=900),device_scale_factor=1.5);p.on('pageerror',lambda e:print('ERR',e))
  import json;C=json.load(open('../../img/3d/wardrobe/catalog.json',encoding='utf8'));S=[q['id'] for q in C['sets']] if isinstance(C.get('sets'),list) else list(C['sets'])
  S=sys.argv[2].split(',') if len(sys.argv)>2 else S;print(len(S),S)
  for s in S:
    s0=s.replace('-female','').replace('-male','')
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s0}&sex=female&motion=idle')
    try:p.wait_for_function(OK,timeout=9000)
    except Exception:print('no',s);continue
    p.select_option('#lod','near')
    for i in(1,2):
      p.locator('#angles button').nth(i).click();p.wait_for_timeout(250);g=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=g.height;g=g.crop((g.width//2-int(h*.15),int(h*.2),g.width//2+int(h*.15),int(h*.8))).resize((300,600));ImageDraw.Draw(g).text((3,3),s0,fill='white');R.append(g)
  b.close()
o=Image.new('RGB',(300*12,600*((len(R)+11)//12)));[o.paste(m,(300*(k%12),600*(k//12))) for k,m in enumerate(R)];o.save(sys.argv[1])
