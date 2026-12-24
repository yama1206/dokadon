"""stretch.py SET:sex[:motion] ... : triangles pulled long by the pose (bind pose size -> posed size)"""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page(viewport=dict(width=1050,height=800))
  for a in sys.argv[1:]:
    s,x,mo=(a.split(':')+['idle'])[:3]
    p.goto(f'http://127.0.0.1:18799/wardrobe.html?set={s}&sex={x}&motion={mo}');p.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')");p.select_option('#lod','near');p.wait_for_timeout(500)
    for r in p.evaluate("""()=>{const o=[];const r=wardrobeTest.people[0].o;r.updateWorldMatrix(true,true);r.traverse(x=>{if(!x.isSkinnedMesh||!x.visible)return;const P=x.geometry.attributes.position,I=x.geometry.index,V=x.position.constructor,v=[],w=[];for(let i=0;i<P.count;i++){const q=new V();x.getVertexPosition(i,q);v.push(q);w.push(new V().fromBufferAttribute(P,i))}
     const c=[];const n=I?I.count:P.count;for(let i=0;i<n;i+=3){const t=[0,1,2].map(k=>I?I.getX(i+k):i+k);const m=u=>Math.max(u[t[0]].distanceTo(u[t[1]]),u[t[1]].distanceTo(u[t[2]]),u[t[0]].distanceTo(u[t[2]]));const d=m(v),e=m(w);if(d>.05&&d>2.2*e)c.push([+d.toFixed(3),+e.toFixed(3),...t.map(k=>w[k].toArray().map(n=>n.toFixed(3)).join('/')),'->',...t.map(k=>v[k].toArray().map(n=>n.toFixed(2)).join('/'))])}
     o.push([x.name,x.parent?.name,P.count,c.length,...c.sort((a,b)=>b[0]-a[0]).slice(0,4)])});return o}"""):print(a,*r[:4],*r[4:],sep='\n   ' if len(r)>4 else ' ')
  b.close()
