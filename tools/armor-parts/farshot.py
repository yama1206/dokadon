import io
from playwright.sync_api import sync_playwright
from PIL import Image
OK="window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')";R=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=900));p.on('pageerror',lambda e:print('ERR',e))
  for s in('felgnas','crimson_serpent','volcano_dragon'):
    for x in('male','female'):
      p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle');p.wait_for_function(OK,timeout=25000);p.select_option('#lod','far');p.wait_for_function(OK,timeout=25000);p.wait_for_timeout(700)
      for a in(0,2):
        p.locator('#angles button').nth(a).click();p.wait_for_timeout(400);i=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');h=i.height;R.append(i.crop((i.width//2-h//4,int(h*.08),i.width//2+h//4,int(h*.95))).resize((400,696)))
  b.close()
o=Image.new('RGB',(2400,1392));[o.paste(i,(400*(k%6),696*(k//6))) for k,i in enumerate(R)];o.save('far.png')
g=[Image.open(f'g/game-{s}-{x}.png').convert('RGB').resize((700,460)) for s in('felgnas','crimson_serpent','volcano_dragon') for x in('male','female')]
o=Image.new('RGB',(2100,920));[o.paste(i,(700*(k%3),460*(k//3))) for k,i in enumerate(g)];o.save('game.png')
