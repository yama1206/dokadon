export function checkFrontLab({FRONT_PARTS,FRONT_ORDER,buildFrontTransforms}){
 let count=0;const check=(ok,label)=>{if(!ok)throw Error(label);count++};
 const close=(a,b)=>Math.abs(a-b)<1e-7;
 check(FRONT_PARTS.length===15,'15 art layers');
 check(new Set(FRONT_ORDER).size===15&&FRONT_PARTS.every(p=>FRONT_ORDER.includes(p.id)),'layer coverage');
 const seen=new Set();
 for(const p of FRONT_PARTS){
  check(!p.parent||seen.has(p.parent),'parent before child '+p.id);seen.add(p.id);
  check(p.polygon.length>=3&&p.polygon.every(([x,y])=>x>=0&&x<=256&&y>=0&&y<=512),'mask bounds '+p.id);
 }
 const ref={};for(const p of FRONT_PARTS){ref[p.from]??={x:p.a[0],y:p.a[1],depth:0};ref[p.to]??={x:p.b[0],y:p.b[1],depth:0}}
 const current=JSON.parse(JSON.stringify(ref));
 const rest=buildFrontTransforms(ref,ref);
 for(const p of FRONT_PARTS){const m=rest[p.id];check(m&&close(m.a,1)&&close(m.d,1)&&close(m.b,0)&&close(m.c,0)&&close(m.e,0)&&close(m.f,0),'calibrated rest '+p.id)}
 current.fArmL.x+=25;current.handL.y-=20;
 const moved=buildFrontTransforms(ref,current);
 const point=(m,[x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
 const p=FRONT_PARTS.find(p=>p.id==='fArmL'),a=point(moved.uArmL,p.a),b=point(moved.fArmL,p.a);
 check(close(a[0],b[0])&&close(a[1],b[1]),'connected elbow');
 check(Math.abs(moved.uArmL.b)>0.01,'upper arm actually rotates');
 const zero=buildFrontTransforms(ref,current,0);
 check(Object.values(zero).every(m=>close(m.a,1)&&close(m.d,1)&&close(m.e,0)&&close(m.f,0)),'zero-strength preserves art');
 return count;
}