"""chest.py OUT.png SET:sex[:query] ... : shoulders and armpits from around, to look for holes"""
import sys,io,math
from playwright.sync_api import sync_playwright
from PIL import Image
rows=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800))
  # crop a much narrower view of the page's own scene through its renderer
  for a in sys.argv[2:]:
    s,x,*q=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion=idle'+('&'+q[0] if q else ''))
    p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near');p.wait_for_timeout(500);ims=[]
    for yaw,pitch in((0,0),(45,0),(90,0),(135,0),(180,0),(270,0),(60,-.35)):
      d=p.evaluate("""([yaw,pitch])=>{const w=wardrobeTest,r=w.renderer,o=w.people[0].o||w.people[0].rig?.o;let sc=o;while(sc.parent)sc=sc.parent;const old=r.render;let cam;const J=(w.people[0].J||w.people[0].rig.J).chest;const v=o.position.clone();J.getWorldPosition(v);v.y+=.02;
        let shot;r.render=function(s,c){if(s===sc){cam=c.clone();cam.fov=16;cam.aspect=1;cam.updateProjectionMatrix();const a=yaw*Math.PI/180;cam.position.set(v.x+3*Math.sin(a)*Math.cos(pitch),v.y+3*Math.sin(pitch),v.z+3*Math.cos(a)*Math.cos(pitch));cam.lookAt(v);cam.updateMatrixWorld();old.call(r,s,cam);shot=r.domElement.toDataURL()}else old.call(r,s,c)};
        w.draw();r.render=old;return shot}""",[yaw,pitch])
      import base64;im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((420,420));ims.append(im)
    r=Image.new('RGB',(420*len(ims),420));[r.paste(im,(420*i,0)) for i,im in enumerate(ims)];rows.append(r)
  b.close()
W=Image.new('RGB',(rows[0].width,420*len(rows)));[W.paste(r,(0,420*i)) for i,r in enumerate(rows)];W.save(sys.argv[1])
