"""side.py OUT.png SET=KEY,KEY ... : drawing (front, back) beside the model (front, back) at the same height, and the silhouette widths. SET=MALEKEY,FEMALEKEY"""
import io,sys,numpy as np
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
H=1000;T=(.05,.1,.14,.18,.22,.26,.3,.35,.4,.45,.5,.6,.7,.8,.9);rows=[]
def crop(im,m,W=560):
  y=np.where(m.sum(1)>8)[0];top,bot=y[0],y[-1];n=int((bot-top)*.1);x=np.where(m[top:top+n].any(0))[0];c=(x[0]+x[-1])/2;s=H/(bot-top);p=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS);o=p.crop((int(c*s-W/2),int(top*s-20),int(c*s+W/2),int(top*s+H+20)))
  w=[]
  for t in T:
    q=np.where(m[int(top+(bot-top)*t)])[0];w.append(round((q[-1]-q[0])/(bot-top),3) if len(q) else 0)
  return o,w
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=1000));print('高さ',T)
  for a in sys.argv[2:]:
    s,k=a.split('=')
    for sex,key in zip(('male','female'),k.split(',')):
      if not key:continue
      d=Image.open(f'../art10/look2/{key}.png').convert('RGB');W=d.width//2;row=[];w2=[]
      for i in(0,1):
        q=d.crop((W*i,0,W*i+W,d.height));m=np.abs(np.asarray(q).astype(int)-np.asarray(q)[8,8].astype(int)).sum(2)>60;o,w=crop(q,m);row.append(o);w2.append(w)
      p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={sex}&motion=idle');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near')
      for i in(0,2):
        p.locator('#angles button').nth(i).click();p.wait_for_timeout(500);g=lambda:Image.open(io.BytesIO(p.locator('#view').screenshot())).convert('RGB');A=g();p.evaluate("wardrobeTest.people.forEach(q=>{(q.clothes||q).stage.visible=false})");p.wait_for_timeout(250);B=g();p.evaluate("wardrobeTest.people.forEach(q=>{(q.clothes||q).stage.visible=true})")
        m=np.abs(np.asarray(A).astype(int)-np.asarray(B)).sum(2)>16;m[:60]=False;c=A.width//2;m[:,:c-300]=False;m[:,c+300:]=False
        from scipy import ndimage as nd
        m=nd.binary_opening(m,iterations=1);l,n=nd.label(nd.binary_dilation(m,iterations=5));z=np.bincount(l.ravel());z[0]=0;m&=l==z.argmax();o,w=crop(A,m);row.insert(1 if i==0 else 3,o);w2.append(w)
      print(key,'\n 絵',w2[0],'\n 3D',w2[2],'\n 比',[round(y/x,2) if x else 0 for x,y in zip(w2[0],w2[2])]);R=Image.new('RGB',(560*4,H+40));[R.paste(o,(560*j,0)) for j,o in enumerate(row)];rows.append(R)
  b.close()
o=Image.new('RGB',(560*4*2,(H+40)*((len(rows)+1)//2)));[o.paste(r,(2240*(i%2),(H+40)*(i//2))) for i,r in enumerate(rows)];o.save(sys.argv[1])
