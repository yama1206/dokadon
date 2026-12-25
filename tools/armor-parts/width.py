"""width.py : silhouette widths of the women's sets, drawing against model, as a share of the height"""
import io,sys,numpy as np
from playwright.sync_api import sync_playwright
from PIL import Image
T=(.12,.14,.16,.18,.2,.22,.24,.27,.3,.33,.36,.4,.45,.5,.6)
def spans(d,cx,top,bot):
  r=[]
  for t in T:
    q=d[int(top+(bot-top)*t)];x=int(cx);l=x
    e=np.where(q)[0];r.append((round((cx-e.min())/(bot-top),3),round((e.max()-cx)/(bot-top),3)) if len(e) else (0,0))
  return [round(float(a+b),3) for a,b in r]
R=[('giant_scorpion','../art9/view3/scorpion_fb.png',(55,1204,320)),('eternal_beast','../art9/view3/mammoth_fa.png',(66,1197,327)),('sidewinder','../art9/view3/sidewinder_fa.png',None)]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=1000));print('t     ',T)
  for s,a,f in R:
    im=np.asarray(Image.open(a).convert('RGB')).astype(int);im=im[:,:im.shape[1]//3 if im.shape[1]>im.shape[0] else im.shape[1]];d=abs(im-im[5,5]).sum(2)>70;d[:,:4]=0
    q=np.where(d.sum(1)>8)[0];top,bot=int(q.min()),int(q.max());cx=np.where(d[int(top+(bot-top)*.06)])[0].mean();print(s,'絵',(top,bot,cx),spans(d,cx,top,bot))
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex=female&motion=idle');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.wait_for_timeout(500)
    g=lambda:np.asarray(Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB')).astype(int)
    A=g();p.evaluate("window.wardrobeTest.people.forEach(q=>{const w=q.clothes||q;w.stage.visible=false})");p.wait_for_timeout(300);B=g();d=abs(A-B).sum(2)>14;d=d[:, d.shape[1]//2-240:d.shape[1]//2+240];d[:100]=0;d[-70:]=0;Image.fromarray(A.astype(np.uint8)).save('w_a.png')
    q=np.where(d.sum(1)>12)[0];top,bot=int(q.min()),int(q.max());cx=240;print(s,'3D',(top,bot,cx),spans(d,cx,top,bot));Image.fromarray((d*255).astype(np.uint8)).save(f'w_{s}.png')
  b.close()
