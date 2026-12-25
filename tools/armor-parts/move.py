import io,base64
from playwright.sync_api import sync_playwright
from PIL import Image
O='http://127.0.0.1:18799';W=Image.new('RGB',(8*280,3*280))
SHOT="""side=>{const {H,R,cam,scene}=HUNT;const c=cam.clone();c.fov=34;c.aspect=1;c.updateProjectionMatrix();const a=H.yaw+side,p=H.J.hips.getWorldPosition(c.position.clone());p.y+=(HUNT.STAGE?.wave(H.x,H.z)||0)-1;c.position.set(p.x+Math.sin(a)*4.2,p.y+1.35,p.z+Math.cos(a)*4.2);c.lookAt(p.x,p.y+1,p.z);c.updateMatrixWorld(true);R.render(scene,c);return [R.domElement.toDataURL('image/png'),H.spd]}"""
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_context(viewport=dict(width=460,height=460),service_workers='block').new_page();p.on('pageerror',lambda e:print('ERR',e))
  p.goto(O+'/weapon-gallery.html');p.wait_for_timeout(5000);p.screenshot(path='wg.png');print('gallery ok')
  p.goto(O+'/index.html');p.wait_for_timeout(3000);print('index ok')
  p.goto(O+'/hunt3d.html?sex=female',wait_until='domcontentloaded');p.wait_for_selector('#ld',state='hidden',timeout=60000);p.wait_for_timeout(900)
  for j,(k,side) in enumerate([(['w'],1.4),(['Shift','w'],1.4),(['Shift','w'],.2)]):
    for q in k:p.keyboard.down(q)
    p.wait_for_timeout(700);sp=[]
    for i in range(8):
      u,s=p.evaluate(SHOT,side);sp.append(round(s,1));W.paste(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB').resize((280,280)),(280*i,280*j));p.wait_for_timeout(30)
    for q in k:p.keyboard.up(q)
    print(k,sp);p.wait_for_timeout(500)
  b.close()
W.save('move.png')
