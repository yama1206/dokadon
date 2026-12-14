// T-pose prototype: browser-side partition of one normalized view.
export function splitTposePixels(rgba,width,height,parts){
 if(rgba.length!==width*height*4||!parts.length)throw Error('Invalid source');
 const neck=parts.find(p=>p.id==='head')?.a,hip=parts.find(p=>p.id==='body')?.a;
 if(!neck||!hip)throw Error('Missing head/body anchors');
 const out=new Uint8Array(width*height);out.fill(255);
 const segments=parts.map(p=>{const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1];return {...p,dx,dy,len:dx*dx+dy*dy||1}});
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const k=y*width+x;if(!rgba[k*4+3])continue;
  let best=Infinity,index=0;
  for(let i=0;i<segments.length;i++){
   const p=segments[i],ax=x-p.a[0],ay=y-p.a[1],t=Math.max(0,Math.min(1,(ax*p.dx+ay*p.dy)/p.len));
   let d=(ax-t*p.dx)**2+(ay-t*p.dy)**2;
   if(p.id==='head')d=y<neck[1]-6?-1:d+1800;
   else if(p.id==='body')d=y>=neck[1]-8&&y<hip[1]+7?d*.75:d+2600;
   else if(p.id==='waist')d=y>=hip[1]-10&&y<hip[1]+100?d*.72:d+1800;
   else if(/^(upper|fore|hand)/.test(p.id))d=y>neck[1]-25&&y<neck[1]+64?d:d+8000;
   else d=y>=hip[1]+58?d:d+8000;
   if(d<best){best=d;index=i}
  }
  out[k]=index;
 }
 return out;
}
export function tposeMatrices(view,mode,time,strength=1){
 if(!['rest','idle','run'].includes(mode))throw Error('Unknown motion');
 strength=mode==='rest'?0:Math.max(0,Math.min(1,strength));
 const matrices={},side=Math.abs(Math.sin(view.index*Math.PI/8)),wave=Math.sin(time*Math.PI*2/.72),breath=Math.sin(time*Math.PI*2/2.4);
 for(const part of view.parts){
  const [x,y]=part.a,parent=matrices[part.parent];
  if(part.parent&&!parent)throw Error('Parents must precede children');
  let px=x,py=y+(mode==='run'?-3*Math.abs(wave):mode==='idle'?breath*.8:0)*strength;
  if(parent){px=parent.a*x+parent.c*y+parent.e;py=parent.b*x+parent.d*y+parent.f}
  let degrees=0;const flip=part.id.endsWith('A')?-1:1;
  if(part.id.startsWith('upper')){
   const d=Math.atan2(part.b[1]-y,part.b[0]-x),target=Math.PI/2+flip*.12;
   degrees=((target-d+Math.PI*3)%(Math.PI*2)-Math.PI)*180/Math.PI*(1-side*.6);
   if(mode==='run')degrees+=flip*wave*18*side;
  }
  if(mode==='run'&&part.id.startsWith('fore'))degrees=flip*(12+8*wave)*side;
  if(mode==='run'&&part.id.startsWith('thigh'))degrees=flip*wave*12*side;
  if(mode==='run'&&part.id.startsWith('shin'))degrees=-flip*Math.max(0,flip*wave)*20*side;
  const angle=(parent?.angle||0)+degrees*Math.PI/180*strength,c=Math.cos(angle),s=Math.sin(angle);
  matrices[part.id]={a:c,b:s,c:-s,d:c,e:px-c*x+s*y,f:py-s*x-c*y,angle};
 }
 return matrices;
}
