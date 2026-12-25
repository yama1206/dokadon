import sys,json,numpy as np
from playwright.sync_api import sync_playwright
s,x,mo=sys.argv[1].split(':')
JS="""()=>{const p=wardrobeTest.people[0],c=p.clothes||p,sk=c.skeleton,root=p.o||p.rig.o;sk.update();root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert().elements,m=sk.boneMatrices,O=[];
c.stage.traverse(o=>{if(!o.isSkinnedMesh)return;const g=o.geometry,q=g.attributes.position,I=g.attributes.skinIndex,W=g.attributes.skinWeight,P=[],R=[],K=[];
for(let i=0;i<q.count;i++){let X=0,Y=0,Z=0,x=q.getX(i),y=q.getY(i),z=q.getZ(i);const id=[];for(let k=0;k<4;k++){const u=W.getComponent(i,k),e=I.getComponent(i,k)*16;if(!u)continue;id.push([sk.bones[e/16].name,+u.toFixed(2)]);X+=u*(m[e]*x+m[e+4]*y+m[e+8]*z+m[e+12]);Y+=u*(m[e+1]*x+m[e+5]*y+m[e+9]*z+m[e+13]);Z+=u*(m[e+2]*x+m[e+6]*y+m[e+10]*z+m[e+14])}
P.push([inv[0]*X+inv[4]*Y+inv[8]*Z+inv[12],inv[1]*X+inv[5]*Y+inv[9]*Z+inv[13],inv[2]*X+inv[6]*Y+inv[10]*Z+inv[14]]);R.push([x,y,z]);K.push(id)}O.push({n:o.name,P,R,K,F:Array.from(g.index.array),mat:[].concat(o.material).map(a=>[a.type,a.side,a.transparent])})});return O}"""
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800))
  p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')",timeout=25000);p.select_option('#lod','near');p.wait_for_timeout(700)
  for o in p.evaluate(JS):
    P,R=np.array(o['P']),np.array(o['R']);F=np.array(o['F']).reshape(-1,3);print(o['n'],o['mat'],len(F),R.min(0),R.max(0))
    c=P[F].mean(1);r=R[F].mean(1);t=(abs(r[:,0])<.3)&(r[:,1]>1.05)&(r[:,1]<1.8)
    for px in(-.1,.1):
     for py in(1.15,1.2,1.25,1.3,1.35):
      k=np.where((np.hypot(c[:,0]-px,c[:,1]-py)<.03))[0];k=k[np.argsort(c[k,2])][:4];print(px,py,[(c[i].round(2).tolist(),r[i].round(2).tolist(),o['K'][F[i,0]]) for i in k[:3]])
  b.close()
