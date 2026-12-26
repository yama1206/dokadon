import io
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')"
R=[]
C=[('male',['felgnas','crimson_serpent','volcano_dragon','felgnas','crimson_serpent']),('male',['volcano_dragon','felgnas','crimson_serpent','volcano_dragon','mole']),('male',['none','volcano_dragon','rabbit','crimson_serpent','felgnas']),('female',['felgnas','crimson_serpent','volcano_dragon','felgnas','crimson_serpent']),('female',['volcano_dragon','felgnas','crimson_serpent','volcano_dragon','mole']),('female',['none','volcano_dragon','rabbit','crimson_serpent','felgnas'])]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=900),device_scale_factor=2);p.on('pageerror',lambda e:print('ERR',e))
  for x,o in C:
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set=mole&sex={x}&motion=idle');p.wait_for_function(OK,timeout=25000);q=[s for s in p.query_selector_all('select') if not s.get_attribute('id') and len(s.query_selector_all('option'))==28];assert len(q)==5
    for i,v in enumerate(o):
      q=[s for s in p.query_selector_all('select') if not s.get_attribute('id') and len(s.query_selector_all('option'))==28];V=[e.get_attribute('value') for e in q[i].query_selector_all('option')];q[i].select_option(v if v in V else V[1]);p.wait_for_timeout(500)
    p.wait_for_function(OK,timeout=25000);p.select_option('#lod','near')
    for a in(0,2):
      p.locator('#angles button').nth(a).click();p.wait_for_timeout(500);i=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=i.height;i=i.crop((i.width//2-h//4,int(h*.1),i.width//2+h//4,int(h*.95))).resize((500,850));ImageDraw.Draw(i).text((5,5),' '.join(o));R.append(i)
  b.close()
o=Image.new('RGB',(3000,1700));[o.paste(i,(500*(k%6),850*(k//6))) for k,i in enumerate(R)];o.save('mx.png')
