"""near.py OUT.png SET:sex KEY [y0 y1] : one stretch of the body very large: drawing front | 3D front | 3D 3/4 above drawing back | 3D back | 3D side"""
import io,sys
from playwright.sync_api import sync_playwright
from PIL import Image
out,a,key=sys.argv[1:4];y0,y1=(float(v) for v in (sys.argv[4:6] or (0,.45)))
s,x=a.split(':')
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1000,height=1100),device_scale_factor=2)
  p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=70000);p.select_option('#lod','near');r=[]
  for i in range(4):
    p.locator('#angles button').nth(i).click();p.wait_for_timeout(500);r.append(Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB'))
  b.close()
r=[m.crop((m.width//2-int(m.height*.15),int(m.height*(.2+.66*y0)),m.width//2+int(m.height*.15),int(m.height*(.2+.66*y1)))) for m in r]
v=Image.open(f'../art10/view3/{key}.png').convert('RGB');d=[v.crop((624*i,int(1248*y0),624*i+624,int(1248*y1))) for i in(0,2)]
W=800;f=lambda m:m.resize((W,int(m.height*W/m.width)),Image.LANCZOS);n=[f(m) for m in d+r];n=[n[0],n[2],n[3],n[1],n[4],n[5]];h=max(m.height for m in n);o=Image.new('RGB',(W*3,h*2));[o.paste(m,(W*(i%3),h*(i//3))) for i,m in enumerate(n)];o.save(out)
