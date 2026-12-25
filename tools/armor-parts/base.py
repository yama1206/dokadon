import io
from playwright.sync_api import sync_playwright
from PIL import Image
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_context(viewport=dict(width=600,height=1500),device_scale_factor=2).new_page()
  for x in('male','female'):
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set=none&sex={x}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')");p.select_option('#lod','near');o=Image.new('RGB',(1040,1040))
    for i,v in enumerate((0,2)):
      p.locator('#angles button').nth(v).click();p.wait_for_timeout(700);im=Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');o.paste(im.crop((340,290,860,1330)),(520*i,0))
    o.save(f'base_{x}.png')
  b.close()
