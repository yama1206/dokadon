import {BufferGeometry,Float32BufferAttribute} from 'three';

// Common cut planes in the fitted T pose (metres from the centre of the chest).
export const SHOULDER=.275, ELBOW=.432, ORIGIN_X=.004;

// Repartition the five connected pieces before applying slot visibility or weights.
// Plates, capes in separate meshes and standalone workshop imports keep their owners.
export function splitSleeves(scene){
 const parts=['armR','upperArmR','body','upperArmL','armL'].map(n=>scene.getObjectByName(n));
 if(parts.some(p=>!p?.isMesh||p.material!==parts[0].material))return;
 const planes=[-ELBOW,-SHOULDER,SHOULDER,ELBOW].map(x=>x+ORIGIN_X);
 const sections=parts.map(()=>({ids:new Map(),indices:[],pos:[],normal:[],uv:[]}));
 for(const part of parts){
  const g=part.geometry,{position:p,normal:n,uv}=g.attributes;
  if(!p||!n||!uv||Object.keys(g.attributes).length!==3)return;
  const indices=g.index?.array||Uint32Array.from({length:p.count},(_,i)=>i);
  // Original indices stay shared. Only edges straddling a plane need new vertices.
  const extra=[],cuts=new Map();
  const x=i=>i<p.count?p.getX(i):extra[i-p.count][0];
  const vertex=i=>i<p.count?[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)]:extra[i-p.count];
  function intersect(a,b,k){
   const d=planes[k];
   if(x(a)===d)return a;
   if(x(b)===d)return b;
   const key=k+'/'+Math.min(a,b)+'/'+Math.max(a,b);
   if(cuts.has(key))return cuts.get(key);
   const u=vertex(a),v=vertex(b),t=(d-u[0])/(v[0]-u[0]);
   const w=u.map((val,j)=>val+t*(v[j]-val));
   w[0]=d;
   const i=p.count+extra.length;
   extra.push(w);cuts.set(key,i);
   return i;
  }
  function emit(s,i){
   let local=s.ids.get(i);
   if(local===undefined){
    const v=vertex(i);
    local=s.pos.length/3;s.ids.set(i,local);
    s.pos.push(v[0],v[1],v[2]);s.normal.push(v[3],v[4],v[5]);s.uv.push(v[6],v[7]);
   }
   s.indices.push(local);
  }
  function triangle(a,b,c,k=0){
   const lo=Math.min(x(a),x(b),x(c)),hi=Math.max(x(a),x(b),x(c));
   while(k<planes.length&&lo>=planes[k])k++;
   if(k===planes.length||hi<=planes[k]){
    const s=sections[k];emit(s,a);emit(s,b);emit(s,c);return;
   }
   const left=[],right=[];
   for(const [i,j] of [[a,b],[b,c],[c,a]]){
    const u=x(i)-planes[k],v=x(j)-planes[k];
    if(u<=0)left.push(i);
    if(u>=0)right.push(i);
    if(u*v<0){
     const mid=intersect(i,j,k);
     left.push(mid);right.push(mid);
    }
   }
   for(const polygon of [left,right]){
    for(let i=2;i<polygon.length;i++)triangle(polygon[0],polygon[i-1],polygon[i],k);
   }
  }
  for(let i=0;i<indices.length;i+=3)triangle(indices[i],indices[i+1],indices[i+2]);
  for(const s of sections)s.ids.clear();
 }
 if(sections.some(s=>!s.indices.length))return;
 sections.forEach(({pos,normal,uv,indices},i)=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.userData.fixedSleeve=true;
  parts[i].geometry.dispose();parts[i].geometry=g;
 });
}
