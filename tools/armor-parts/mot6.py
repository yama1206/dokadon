import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')"
R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=800));p.on('pageerror',lambda e:print('ERR',e))
  p.goto('http://127.0.0.1:18799/wardrobe.html?set=centipede&sex=male&motion=idle');p.wait_for_function(OK,timeout=25000);M=p.eval_on_selector_all('#motion option','a=>a.map(o=>o.value)');print(M);print(p.eval_on_selector_all('select','a=>a.map(o=>o.id+":"+(o.getAttribute("aria-label")||"")+":"+o.options.length)'))
  for s,x in[(s,x) for s in('felgnas','crimson_serpent','volcano_dragon') for x in('male','female')]:
    for m in [q for q in M if any(k in q.lower() for k in('run','walk','great','combo','bow','roll','dodge','hammer'))][:4]:
      p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={m}');p.wait_for_function(OK,timeout=25000);p.select_option('#lod','near')
      for a in(0,2):
        p.locator('#angles button').nth(a).click();p.wait_for_timeout(450);i=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=i.height;i=i.crop((i.width//2-h//2,0,i.width//2+h//2,h)).resize((400,400));ImageDraw.Draw(i).text((5,5),f'{s} {m}');R.append(i)
  b.close()
n=6;o=Image.new('RGB',(400*n,400*((len(R)+n-1)//n)));[o.paste(i,(400*(k%n),400*(k//n))) for k,i in enumerate(R)];o.save('mv.png')
