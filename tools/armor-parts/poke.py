"""poke.py SET:sex:motion ... : how far the legs stick out through the back of the skirt over the movement (cm)"""
import sys
from playwright.sync_api import sync_playwright
JS="""async n=>{const p=wardrobeTest.people[0],c=p.clothes||p,sk=c.skeleton,N=sk.bones.map(b=>b.name),v=[];const root=p.o||p.rig.o;
 const cloth=N.map(k=>/skirt|ribbon|trailTip/.test(k)),leg=N.map(k=>/thigh|shin|foot/.test(k));const out=[];
 let P=[];c.stage.traverse(o=>{if(!o.isSkinnedMesh||!/waist|leg/.test(o.name))return;const g=o.geometry,q=g.attributes.position,I=g.attributes.skinIndex,W=g.attributes.skinWeight;
  for(let i=0;i<q.count;i++){let a=0,b=0;const id=[],w=[];for(let k=0;k<4;k++){const u=W.getComponent(i,k),j=I.getComponent(i,k);if(u>0){id.push(j);w.push(u);if(cloth[j])a+=u;if(leg[j])b+=u}}
   if(a>.3){if(q.getZ(i)<-.12)P.push([0,q.getX(i),q.getY(i),q.getZ(i),id,w])}else if(b>.6&&q.getY(i)<.75)P.push([1,q.getX(i),q.getY(i),q.getZ(i),id,w])}});
 for(let f=0;f<n;f++){await new Promise(r=>requestAnimationFrame(r));await new Promise(r=>requestAnimationFrame(r));sk.update();root.updateMatrixWorld(true);
  const inv=root.matrixWorld.clone().invert().elements,m=sk.boneMatrices,A=new Map(),B=new Map();
  for(const [t,x,y,z,id,w] of P){let X=0,Y=0,Z=0;for(let k=0;k<id.length;k++){const o=id[k]*16,u=w[k];X+=u*(m[o]*x+m[o+4]*y+m[o+8]*z+m[o+12]);Y+=u*(m[o+1]*x+m[o+5]*y+m[o+9]*z+m[o+13]);Z+=u*(m[o+2]*x+m[o+6]*y+m[o+10]*z+m[o+14])}
   const a=inv[0]*X+inv[4]*Y+inv[8]*Z+inv[12],b=inv[1]*X+inv[5]*Y+inv[9]*Z+inv[13],c=inv[2]*X+inv[6]*Y+inv[10]*Z+inv[14];
   const key=Math.round(a/.03)*1000+Math.round(b/.03),M=t?B:A;if(!(M.get(key)?.[0]<c))M.set(key,[c,a,b])}
  let d=0,at=null,n=0;for(const [k,l] of B){let s=null;for(const e of [0,1,-1,1000,-1000,1001,999,-1001,-999]){const q=A.get(k+e);if(q&&(!s||q[0]<s[0]))s=q}if(s&&A.get(k)&&s[0]-l[0]>.004){n++;if(s[0]-l[0]>d){d=s[0]-l[0];at=l}}}
  out.push([+(d*100).toFixed(1),n,at&&at.map(q=>+q.toFixed(2)),+sk.bones[N.indexOf('ribbon')].rotation.x.toFixed(2)])}
 return out}"""
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=700,height=600));p.on('pageerror',lambda e:print('ERR',e))
  for a in sys.argv[1:]:
    s,x,mo=a.split(':');p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near');p.wait_for_timeout(700)
    r=p.evaluate(JS,45);w=sorted(r,reverse=True,key=lambda q:q[0]);print(a,'worst',w[:4],'bad frames',sum(q[0]>1 for q in r),'/',len(r),flush=True)
  b.close()
