"""who.py SET:sex:motion ANGLE : photographs once per drawn mesh with only that mesh hidden, to see which one a patch belongs to"""
import sys,io
from playwright.sync_api import sync_playwright
from PIL import Image
s,x,mo=sys.argv[1].split(':')
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800))
  p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near')
  p.locator('#angles button').nth(int(sys.argv[2])).click();p.wait_for_timeout(500)
  N=p.evaluate("()=>{const q=wardrobeTest.people[0];window.R=q.o||q.rig?.o||q.clothes.stage;window.M=[];R.traverse(o=>{if(o.isMesh)M.push(o)});return M.map(o=>[o.name,o.visible,o.parent.name,o.geometry.index?.count,o.geometry.groups.length,Object.keys(o.geometry.attributes).join()])}")
  ims=[]
  for i,n in enumerate(N):
    print(i,n)
    if not n[1]:continue
    p.evaluate("i=>{M.forEach((o,k)=>o.material&&(o.material=o.material));M[i].layers.set(7)}",i);p.wait_for_timeout(250);ims.append(Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB'));p.evaluate("i=>M[i].layers.set(0)",i)
  W=Image.new('RGB',(400*len(ims),500))
  for i,m in enumerate(ims):w,h=m.size;W.paste(m.crop((w//2-200,40,w//2+200,540)),(400*i,0))
  W.save('who.png');b.close()
