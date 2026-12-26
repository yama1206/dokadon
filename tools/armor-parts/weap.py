"""weap.py OUT.png SEX SET old|new TYPE... : drawn stance, walking and three attack moments in the hunt"""
import sys,io,base64
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
O='http://127.0.0.1:18799';out,sex,st,ver=sys.argv[1:5];T=sys.argv[5:];OLD='C:/Users/maild/AppData/Local/Temp/old/'
SHOT="""async([act,ms,side,spd])=>{const {H,R,cam,scene,setAct,HC}=HUNT;H.drawn=true;HUNT.holdSword(HUNT.H,true);if(act==='guard')H.guard=true;else if(act){H.guard=false;const k=Object.keys(HC).filter(k=>k.startsWith('atk'));setAct(H,HC[act]?act:k[0],.05)}
 await new Promise(r=>setTimeout(r,ms));const c=cam.clone();c.fov=34;c.aspect=1;c.updateProjectionMatrix();const a=H.yaw+side;c.position.set(H.x+Math.sin(a)*4.2,(H.y||0)+1.35,H.z+Math.cos(a)*4.2);
 const p=H.J.hips.getWorldPosition(c.position.clone());p.y+=(HUNT.STAGE?.wave(H.x,H.z)||0)-1;c.position.set(p.x+Math.sin(a)*4.2,p.y+1.35,p.z+Math.cos(a)*4.2);c.lookAt(p.x,p.y+1.0,p.z);c.updateMatrixWorld(true);
 R.render(scene,c);return [R.domElement.toDataURL('image/png'),H.act]}"""
C=[('',500,.5,0),('',300,-1.4,0),('guard',500,.5,0),('atk1',250,.5,0),('atk1',480,.9,0),('atk1',650,.5,0),('atk1',480,-1.2,0)]
W=Image.new('RGB',(300*len(C),300*len(T)));d=ImageDraw.Draw(W)
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);c=b.new_context(viewport=dict(width=460,height=460),service_workers='block');p=c.new_page();p.on('pageerror',lambda e:print('ERR',e))
  if ver=='old':
    for n in('wardrobe','hunter-rig','hunter-motions','wardrobe-motion'):p.route('**/kajutou/'+n+'.js*',lambda r,*,n=n:r.fulfill(body=open(OLD+'lib/jsm/kajutou/'+n+'.js',encoding='utf8').read(),content_type='text/javascript'))
    p.route('**/hunt3d.html*',lambda r:r.fulfill(body=open(OLD+'hunt3d.html',encoding='utf8').read(),content_type='text/html'))
  for j,t in enumerate(T):
    p.goto(O+'/wardrobe.html')
    n=p.evaluate("""async([id,t])=>{const p=await import('./progression.js?v=0.149.0');const items=p.allEquipment.filter(i=>i.modelSet===id&&i.slot!=='weapon'),w=p.allEquipment.find(i=>i.slot==='weapon'&&i.type===t);localStorage.setItem(p.saveKey,JSON.stringify({crafted:Object.fromEntries([...items,w].map(i=>[i.id,true])),weapon:w.id,armor:Object.fromEntries(items.map(i=>[i.slot,i.id]))}));return w.name}""",[st,t])
    p.goto(O+'/hunt3d.html?sex='+sex,wait_until='domcontentloaded');p.wait_for_selector('#ld',state='hidden',timeout=60000);p.wait_for_timeout(900)
    print(t,n,p.evaluate("Object.keys(HUNT.HC).join()")[:300])
    for i,a in enumerate(C):
      p.evaluate("HUNT.H.guard=false;HUNT.setAct(HUNT.H,'loco',.05)");p.wait_for_timeout(250)
      u,act=p.evaluate(SHOT,list(a));im=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB').resize((300,300));W.paste(im,(300*i,300*j));d.text((300*i+5,300*j+4),f'{t} {a[0]} {act}',fill='yellow')
  b.close()
W.save(out)
