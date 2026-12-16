// Low-poly solids for the weapon models in hunt3d.html.
// Clipped corners and tapered end rings, flat normals, no additional draws.
export function facetGeometry(T,size,{taper=.82,bevel=.17,roundness=.34,axis='y',tip=false}={}){
 const [w,h,d]=axis==='z'?[size[0],size[2],size[1]]:size;
 const ring=[[-1+roundness,-1],[1-roundness,-1],[1,-1+roundness],[1,1-roundness],[1-roundness,1],[-1+roundness,1],[-1,1-roundness],[-1,-1+roundness]];
 const b=Math.max(.015,Math.min(.39,bevel)),rows=[[-.5,taper],[-.5+b,1],[.5-b,tip?.58:1],[.5,tip?.06:taper]];
 const v=rows.map(([y,scale])=>ring.map(([x,z])=>[x*w*.5*scale,y*h,z*d*.5*scale]));
 const out=[],tri=(a,b,c)=>{for(const p of [a,b,c])out.push(...(axis==='z'?[p[0],-p[2],p[1]]:p));};
 for(let k=0;k<3;k++)for(let i=0;i<8;i++){const j=(i+1)%8;tri(v[k][i],v[k+1][i],v[k][j]);tri(v[k][j],v[k+1][i],v[k+1][j]);}
 for(let i=0;i<8;i++){const j=(i+1)%8;tri([0,-h*.5,0],v[0][i],v[0][j]);tri([0,h*.5,0],v[3][j],v[3][i]);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
}
export function hornGeometry(T,path,N=8){
 const v=[],out=[];
 for(let k=0;k<path.length;k++){
  const [x,y,z,r]=path[k],p=new T.Vector3(x,y,z);
  const tangent=new T.Vector3(...path[Math.min(k+1,path.length-1)].slice(0,3)).sub(new T.Vector3(...path[Math.max(0,k-1)].slice(0,3))).normalize();
  const a=new T.Vector3(0,0,1).addScaledVector(tangent,-tangent.z).normalize();
  if(a.lengthSq()<.01)a.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
  const b=new T.Vector3().crossVectors(tangent,a).normalize();
  v.push(Array.from({length:N},(_,i)=>p.clone().addScaledVector(a,Math.cos(i*2*Math.PI/N)*r).addScaledVector(b,Math.sin(i*2*Math.PI/N)*r).toArray()));
 }
 const tri=(...p)=>p.forEach(q=>out.push(...q));
 for(let k=0;k<v.length-1;k++)for(let i=0;i<N;i++){const j=(i+1)%N;tri(v[k][i],v[k][j],v[k+1][i]);tri(v[k][j],v[k+1][j],v[k+1][i]);}
 for(let i=0;i<N;i++){const j=(i+1)%N;tri(path[0].slice(0,3),v[0][j],v[0][i]);tri(path.at(-1).slice(0,3),v.at(-1)[i],v.at(-1)[j]);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
}
