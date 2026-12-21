// The hunter's own face. Helmets leave an opening and this mesh shows through it,
// so the choice of face never depends on equipment.
import * as T from 'three';
import {cleanFaceAdjust,faceUV} from './face-adjust.js?v=0.120.0';
import {APPEARANCE,normalizeAppearance,resolveHairColor} from './appearance.js?v=0.122.0';
import {sculptFor} from './face-shapes.js?v=0.122.0';
import {PORTRAITS} from './portrait-faces.js?v=0.122.0';
import {PICTURE} from './face-pictures.js?v=0.115.0';

// Face units: chin at 0, eyes at 1. One unit is FACE.unit metres in the bind pose.
export const FACE={y:1.669,z:.003,unit:.1};
// A face made for one sex falls back to the first face of the other.
const fits=(sex,face)=>(face?.sex||sex)===sex;
export const faceFor=(sex,face)=>fits(sex,APPEARANCE.face[face])?face:APPEARANCE.face.findIndex(f=>fits(sex,f));
const layers=new Map();
export function loadFace(sex,face){
 face=faceFor(sex,face);
 const picture=PORTRAITS[face]||PICTURE[face];
 if(!picture?.file||picture.layer)return Promise.resolve();
 if(!layers.has(picture)){
  const url=new URL('../../../img/3d/wardrobe/faces/'+picture.file,import.meta.url);url.search=new URL(import.meta.url).search;
  const image=new Image();image.src=url.href;
  layers.set(picture,image.decode().then(()=>{picture.layer=image},e=>{layers.delete(picture);console.warn('顔の絵を読み込めません',picture.file,e)}));
 }
 return layers.get(picture);
}
const lerp=T.MathUtils.lerp;
// Monotone Hermite interpolation keeps the tangent continuous through measured rows.
const smoothProfile=points=>{
 const sec=points.slice(1).map(([x,y],i)=>(y-points[i][1])/(x-points[i][0]));
 const tangents=points.map((_,i)=>{
  if(!i)return sec[0];
  if(i===points.length-1)return sec[i-1];
  const a=sec[i-1],b=sec[i];return a*b>0?2*a*b/(a+b):0;
 });
 return x=>{
  let i=1;while(i<points.length-1&&x>points[i][0])i++;
  const [a,y0]=points[i-1],[b,y1]=points[i],w=b-a;
  const t=T.MathUtils.clamp((x-a)/w,0,1),t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*y0+(t3-2*t2+t)*w*tangents[i-1]+(-2*t3+3*t2)*y1+(t3-t2)*w*tangents[i];
 };
};
const bump=(x,y,cx,cy,sx,sy)=>Math.exp(-(((x-cx)/sx)**2)-(((y-cy)/sy)**2));
// Smooth cross sections in bind space. The lower rings roll from the chin
// into the underside of the jaw, the upper rings meet the temples and scalp.
const front=smoothProfile([[0,.535],[.04,.643],[.135,.710],[.23,.711],[.40,.769],[.62,.815],[.81,.833],[1,.817],[1.23,.838],[1.48,.787],[1.75,.62]]);
const side=smoothProfile([[0,.52],[.08,.36],[.21,.20],[.50,.005],[.87,-.125],[1.3,-.16],[1.75,-.21]]);
const rear=smoothProfile([[0,.49],[.09,.16],[.24,-.32],[.45,-.61],[.82,-.9],[1.16,-1.08],[1.5,-1.02],[1.75,-.83]]);
const breadth=smoothProfile([[0,.045],[.035,.195],[.12,.329],[.26,.478],[.48,.611],[.72,.714],[1,.777],[1.27,.8],[1.5,.77],[1.75,.65]]);
const step=T.MathUtils.smoothstep;
const bell=t=>Math.exp(-t*t);

// Work in portrait coordinates for all small forms. A slider thus moves both
// the surface and the paint, including the corners of a tilted eye or smile.
function relief(x,y,s,eyes,adjust,portrait){
 const ax=Math.abs(x);
 let z=0;
 if(y>.55){
  const [cx,cy,rx,ry]=eyes[x<0?0:1],dx=ax-Math.abs(cx);
  const h=Math.max(.062,ry*.87),w=.14+rx*.83;
  const dy=y-cy-dx*(portrait?.tilt??(.07+s.brow*1.1)),u=dx/w,v=dy/h;
  // Brow bone, hollow orbit and rounded eyeball, framed by the two lids.
  z+=s.brow*bump(dx,dy,0,.115+h*.66,.26,.093)
    -(.044+s.brow*.49)*bump(dx,dy,0,.032,.25,.15+h*.43);
  const arc=1-u*u;
  const taper=step(arc,-.26,.55);
  z+=.054*Math.exp(-1.45*u*u-.62*v*v)
    +taper*(.022*bell((dy-h*arc)/.035)-.012*bell((dy-h*arc-.049)/.032)
    +.012*bell((dy+h*.84*arc)/.043));
 }
 if(ax<.40){
  // The bridge is longer above the tip. The short underside joins the
  // philtrum between the two alae.
  const ny=y-s.nose,nx=ax/s.wing,d=s.depth+(adjust?.noseDepth||0)/100;
  const bridge=bell(nx/.80)*bell(ny/(ny>0?.38:.092));
  const tip=bell(nx/.77)*bell(ny/.100);
  const alae=bump(nx,ny,.81,-.036,.40,.057);
  const nostril=bump(nx,ny,.57,-.069,.24,.028);
  const wing=portrait&&s.wing<=.10?.48:1;
  z+=d*(.67*bridge+.33*tip+wing*(.245*alae-.089*nostril));
 }
 if(y<.76){
  const u=ax/s.span,dy=y-s.mouth-s.smile*Math.min(1,u*u);
  const lip=1-step(u,.48,1.12);
  const bow=.035+.016*bell((u-.32)/.24);
  z+=.039*bump(x,dy,0,.036,Math.max(.237,s.span+.048),.146);
  if(s.opening){
   const r=Math.hypot(u,dy/s.opening);
   z+=.024*bell((r-1)/.22)-.069*(1-step(r,.64,1.04));
  }else{
   z+=lip*(s.lip*(.87*bell((dy-bow)/.037)+bell((dy+.046)/.046))-.009*bell(dy/.024));
  }
  z-=.009*bump(u,dy,1,0,.24,.052);
  z+=(.028+s.chin)*bump(x,y,0,.14,.245,.105);
 }
 return z;
}

const NECK=[.975,.955],JAW=[.025,.955],SHADE=[.025,.80];
export function faceGeometry(sex,face,fit={},adjust,far=false){
 adjust=cleanFaceAdjust(adjust);
 face=faceFor(sex,face);
 const portrait=PORTRAITS[face],picture=portrait||PICTURE[face],female=sex==='female',s=sculptFor(face,sex);
 const eyes=picture?.iris??[[-.365,1,.10,.11],[.365,1,.10,.11]];
 const outline=picture?.outline?smoothProfile(picture.outline):breadth;
 const roundFace=portrait?.roundFace;
 const cols=far?36:80,rows=far?36:76,pos=[],uv=[],index=[];
 const unit=FACE.unit*(fit.scale||1),oy=FACE.y+(fit.y||0),oz=FACE.z+(fit.z||0);
 const put=(x,y,z,u,v)=>{pos.push((fit.x||0)+x*unit,oy+y*unit,oz+z*unit);uv.push(u,v)};
 const strip=(start,count,width)=>{
  for(let j=0;j<count;j++)for(let i=0;i<width-1;i++){
   const a=start+j*width+i,b=a+width;index.push(a,a+1,b,a+1,b+1,b);
  }
 };
 const rings=[];
 for(let j=0;j<=rows;j++){
  // Give the lips and eyes most of the samples, leaving fewer under the hair.
  const f=j/rows,y=f<.86?f*1.52:lerp(1.3072,1.75,(f-.86)/.14);
  const low=1-step(y,.13,.90),head=1-step(y,1.05,1.55);
  const chin=1-step(y,0,.48);
  const height=y+(roundFace?.057*(1-y)*head:0)+(y-1)*(adjust?.length||0)/100*head
   +((portrait?.025:female?.086:.034)+(adjust?.chin||0)/100)*chin;
  const width=1+head*((adjust?.width||0)/100+low*(adjust?.jaw||0)/100);
  const measured=(outline(y-.06)+outline(y)*2+outline(y+.06))*.25;
  const natural=lerp(breadth(y),measured,(portrait?.79:.44)*step(y,0,.19)*(1-step(y,.83,1.24)));
  const half=roundFace?measured*width:(natural*(female?1-.039*head:1)+s.jaw*low*step(y,0,.24))*width;
  const edge=side(y),back=rear(y);
  // The profile drawings place the lips just behind the bridge and the
  // chin farther back. Keep the forehead common under caps and bangs.
  const mid=roundFace&&y>1.23?.838-.54*(y-1.23)**2:front(y)+(portrait ? .016*bell((y-.37)/.18)-.012*bell((y-.16)/.13)-.074*step(y,1.51,1.75) : 0);
  rings.push({height,half,edge,back});
  for(let i=0;i<=cols;i++){
   const k=2*i/cols-1,a=k*(1.14+(.5*Math.PI-1.14)*k*k);
   const t=Math.sin(a),x=t*half/width;
   // Increase UV travel towards the temple. Flat projection there stretches
   // the last few pixels of a lash or beard all the way to the ears.
   const tx=lerp(x,Math.sign(x)*.82,step(Math.abs(k),.67,1));
   const [u,v]=faceUV(tx,y,eyes,adjust,s);
   const cheek=(s.cheek+(adjust?.cheek||0)/100)*bump(Math.abs(x),y,.435,.698,.207,.206);
   const depth=relief(2*u-1,2.2*v-.1,s,eyes,adjust,portrait);
   const round=(1-Math.cos(a))*(roundFace?.56+.44*t**4:.69+.31*t**4);
   const z=lerp(mid,edge,round)+(depth+cheek)*(1-step(Math.abs(t),.84,1));
   put(t*half,height,z,u,v);
  }
 }
 strip(0,rows,cols+1);
 // Continue the same rings under the hair. Duplicate only the UV seam
 // so the skin behind the ears does not stretch the portrait.
 const n=far?10:18,start=pos.length/3;
 for(const {height,half,edge,back} of rings){
  for(let i=0;i<=n;i++){
   const a=Math.PI*i/n;
   const depth=fit.skull?back:Math.max(back,edge-.43);
   put(Math.cos(a)*half,height,lerp(edge,depth,Math.sin(a)),...JAW);
  }
 }
 strip(start,rows,n+1);
 // Close the small underside of the chin and the crown independently
 // of the portrait UVs, including when a helmet replaces the hair.
 for(const j of [0,rows]){
  const {height,edge}=rings[j],count=cols+n,base=pos.length/3;
  const steps=j?(far?2:4):1,rise=j?(roundFace?.474:portrait?.361:.205):-.007;
  for(let ring=0;ring<steps;ring++){
   const angle=Math.PI*.5*ring/steps;
   const r=Math.cos(angle)*(roundFace&&j?1-.29*Math.sin(angle):1);
   for(let i=0;i<count;i++){
    const source=i<cols?j*(cols+1)+i:start+j*(n+1)+i-cols;
    const x=(pos[3*source]-(fit.x||0))/unit,z=(pos[3*source+2]-oz)/unit;
    put(x*r,height+rise*Math.sin(angle),lerp(edge,z,r),...JAW);
    const a=base+ring*count+i,b=base+ring*count+(i+1)%count;
    if(ring)index.push(a-count,b-count,a,b-count,b,a);
   }
  }
  const centre=pos.length/3;
  put(0,height+rise,edge,...JAW);
  for(let i=0;i<count;i++){
   const a=centre-count+i,b=centre-count+(i+1)%count;
   if(j)index.push(centre,a,b);else index.push(centre,b,a);
  }
 }
 // A plain neck, so no opening shows between the jaw and a collar.
 if(fit.neck!==false){
  const start=pos.length/3,sides=20;
  for(let j=0;j<=6;j++)for(let i=0;i<=sides;i++){
   const y=-.42+j*.17,a=i/sides*Math.PI*2,r=female?.35:.38;
   put(Math.sin(a)*r,y,-.30+.20*j/6+Math.cos(a)*r*.95,...NECK);
  }
  strip(start,6,sides+1);
 }
 if(portrait?.choker){
  const start=pos.length/3,sides=far?24:40;
  for(const [y,r] of [[-.052,.367],[-.040,.378],[.103,.374],[.115,.364]])for(let i=0;i<=sides;i++){
   const a=2*Math.PI*i/sides;
   put(Math.sin(a)*r,y-.042-.025*Math.cos(a),-.204+Math.cos(a)*r,.97,.04);
  }
  strip(start,3,sides+1);
 }
 if(fit.skull==='ears'){
  for(const s of [1,-1]){
   const start=pos.length/3;
   const rings=[[1,0,0],[1.04,.085,0],[.86,.135,0],[.66,.085,1],[.30,.055,1]],turn=20;
   for(const [r,out,deep] of rings)for(let i=0;i<=turn;i++){
    const a=i/turn*Math.PI*2,up=Math.cos(a),w=Math.sin(a),lobe=up<0?.80:1;
    const y=(portrait?.89:.98)+up*(portrait?.255:.29)*r,z=-.17-w*.165*r*lobe-(y-.98)*.28,rear=step(w,-.6,.8);
    const root=(roundFace?.749-.063*step(.95-y,0,.29):portrait?.689-.089*step(.93-y,0,.31)-(out===0?.057:0):female?.695:.719)*(1+(adjust?.width||0)/100);
    put(s*(root+out*(.45+.95*rear)),y,z,...(deep?SHADE.map((v,k)=>k?.90:v):JAW));
   }
   strip(start,rings.length-1,turn+1);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);g.computeVertexNormals();
 // Both sides of the UV seam share a tangent at the temples.
 const normal=g.attributes.normal,avg=new T.Vector3(),other=new T.Vector3();
 // On lightly inked faces the drawing supplies the small shadows. Blend
 // the normals at the nose and mouth with the cheek plane, retaining
 // the physical profile, moving contours and the silhouette in side view.
 if(portrait?.paintLight>.4)for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const vertex=j*(cols+1)+i,ax=2*uv[2*vertex]-1,y=2.2*uv[2*vertex+1]-.1;
  const blend=(1-step(Math.abs(ax),.32,.73))*step(y,.03,.29)*(1-step(y,1.05,1.46));
  if(!blend)continue;
  avg.fromBufferAttribute(normal,vertex).lerp(other.set(ax*.52,(y-.8)*.36,1).normalize(),blend*(portrait.paintLight-.3)*2.75).normalize();
  normal.setXYZ(vertex,avg.x,avg.y,avg.z);
 }
 for(let j=0;j<=rows;j++)for(const end of [0,1]){
  const a=j*(cols+1)+end*cols,b=start+j*(n+1)+(1-end)*n;
  avg.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize();
  normal.setXYZ(a,avg.x,avg.y,avg.z);normal.setXYZ(b,avg.x,avg.y,avg.z);
 }
 return g;
}

const css=(c,f=1,a=1)=>{
 const [r,g,b]=[c>>16&255,c>>8&255,c&255].map(v=>Math.round(Math.min(255,f>1?v+(255-v)*(f-1):v*f)));
 return `rgba(${r},${g},${b},${a})`;
};
// How each kind of face is drawn. Height and width are in face units.
const LOOK=[
 {h:.165,w:.235,lid:.30,brow:.175,browTilt:.055,browW:1.15,mouth:.0,lash:1},   // 凛々しい
 {h:.200,w:.230,lid:.10,brow:.215,browTilt:-.035,browW:.75,mouth:.022,lash:1.05}, // 優しい
 {h:.135,w:.245,lid:.42,brow:.150,browTilt:.035,browW:.85,mouth:-.004,lash:1.15}, // クール
 {h:.140,w:.225,lid:.34,brow:.135,browTilt:.070,browW:1.65,mouth:-.010,lash:.9},  // 精悍
 {h:.215,w:.225,lid:.14,brow:.220,browTilt:.0,browW:.65,mouth:.010,lash:1.2}      // 中性的
];
const SIZE=1024;
export function drawFace(ctx,sex,value){
 const a=normalizeAppearance(value);
 a.face=faceFor(sex,a.face);
 const picture=PORTRAITS[a.face]||PICTURE[a.face],look=LOOK[a.face]||LOOK[0],p=APPEARANCE.face[a.face],female=sex==='female';
 // The sheets share one skin tone; the other tones keep their distance from it.
 const portrait=PORTRAITS[a.face];
 const skin=portrait&&a.skin===0?portrait.skin:APPEARANCE.skin[a.skin].faceColor,iris=APPEARANCE.eyes[a.eyes].color,hair=resolveHairColor(a);
 ctx.save();ctx.setTransform(SIZE/2,0,0,-SIZE/2.2,SIZE/2,SIZE*2.1/2.2);
 const soft=(x,y,r,c,s=1)=>{
  ctx.save();ctx.translate(x,y);ctx.scale(1,s);
  const g=ctx.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,c);g.addColorStop(1,c.replace(/[\d.]+\)$/,'0)'));
  ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
 };
 ctx.fillStyle=css(skin);ctx.fillRect(-1,-.2,2,2.4);
 let g=ctx.createLinearGradient(0,2.0,0,1.05);g.addColorStop(0,css(skin,.72));g.addColorStop(1,css(skin,.72,0));
 ctx.fillStyle=g;ctx.fillRect(-1,1.05,2,1.1);
 g=ctx.createLinearGradient(0,.10,0,-.1);g.addColorStop(0,css(skin,.80,0));g.addColorStop(1,css(skin,.80));
 ctx.fillStyle=g;ctx.fillRect(-1,-.2,2,.32);
 for(const s of [-1,1]){
  g=ctx.createLinearGradient(s*.48,0,s*.82,0);g.addColorStop(0,css(skin,.84,0));g.addColorStop(1,css(skin,.78,.9));
  ctx.fillStyle=g;ctx.fillRect(s>0?.48:-1,-.2,.52,2.4);
  soft(s*.42,.66,.20,`rgba(232,120,98,${female?.22:.12})`,.6);
 }
 ctx.fillStyle=css(skin);ctx.fillRect(.86,1.85,.14,.25);ctx.fillStyle=css(skin,.82);ctx.fillRect(-1,1.85,.14,.25);
 g=ctx.createLinearGradient(0,1.95,0,1.72);g.addColorStop(0,css(skin,.82));g.addColorStop(1,css(skin,.30));
 ctx.fillStyle=g;ctx.fillRect(-1,1.55,.12,.40);
 if(picture?.layer){ctx.restore();drawPicture(ctx,picture,a.eyes,iris,skin,a.face);return}
 const ink='rgb(38,24,26)';
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const s of [-1,1]){
  ctx.save();ctx.translate(s*.365,1);ctx.scale(s,1);ctx.rotate(p.tilt*7+.03);
  const h=look.h*(female?1.12:.94),w=look.w*(female?1.02:1),lid=look.lid;
  const top=h*(1-lid*.55);
  // Outline from the inner corner, over the upper lid, back under the eye.
  const path=()=>{ctx.beginPath();ctx.moveTo(-w*.96,-h*.18);
   ctx.bezierCurveTo(-w*.72,top*.92,w*.02,top*1.22,w*.70,top*.62);
   ctx.lineTo(w*.98,h*.18);
   ctx.bezierCurveTo(w*.80,-h*.62,w*.18,-h*.92,-w*.36,-h*.74);
   ctx.quadraticCurveTo(-w*.74,-h*.56,-w*.96,-h*.18);ctx.closePath()};
  soft(0,.03,w*1.5,css(skin,.70,.55),.75);
  path();ctx.fillStyle='rgb(247,241,238)';ctx.fill();
  ctx.save();path();ctx.clip();
  const ir=h*.94,ix=-w*.02,iy=top*.06;
  ctx.save();ctx.translate(ix,iy);ctx.scale(.80,1);
  g=ctx.createLinearGradient(0,ir,0,-ir);g.addColorStop(0,css(iris,.28));g.addColorStop(.45,css(iris,.78));g.addColorStop(1,css(iris,1.45));
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,ir,0,7);ctx.fill();
  ctx.lineWidth=.017;ctx.strokeStyle=css(iris,.26);ctx.stroke();
  ctx.fillStyle=css(iris,.17);ctx.beginPath();ctx.ellipse(0,ir*.08,ir*.40,ir*.46,0,0,7);ctx.fill();
  ctx.fillStyle=css(iris,1.65,.6);ctx.beginPath();ctx.ellipse(0,-ir*.60,ir*.50,ir*.22,0,0,7);ctx.fill();
  ctx.restore();
  // The lid's shadow, then the highlight (same side on both eyes).
  g=ctx.createLinearGradient(0,top*1.1,0,top*.15);g.addColorStop(0,'rgba(40,24,34,.72)');g.addColorStop(1,'rgba(40,24,34,0)');
  ctx.fillStyle=g;ctx.fillRect(-w,-h,2*w,3*h);
  ctx.fillStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.ellipse(ix-s*ir*.30,iy+ir*.30,ir*.17,ir*.22,0,0,7);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.arc(ix+s*ir*.30,iy-ir*.34,ir*.10,0,7);ctx.fill();
  ctx.restore();
  // Upper lash: thin at the inner corner, heavy outside.
  const k=look.lash*(female?1.25:.95);
  ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(-w*1.0,-h*.16);
  ctx.bezierCurveTo(-w*.72,top*.96+.020*k,w*.02,top*1.24+.046*k,w*.76,top*.70+.046*k);
  ctx.lineTo(w*(female?1.26:1.10),h*(female?.34:.22));ctx.lineTo(w*.98,h*.10);
  ctx.bezierCurveTo(w*.62,top*.66,w*.02,top*1.14,-w*.62,top*.50);ctx.closePath();ctx.fill();
  ctx.lineWidth=.011;ctx.strokeStyle=css(skin,.42,.75);
  ctx.beginPath();ctx.moveTo(w*.92,-h*.06);ctx.bezierCurveTo(w*.72,-h*.68,w*.2,-h*.97,-w*.30,-h*.80);ctx.stroke();
  ctx.lineWidth=.010;ctx.strokeStyle=css(skin,.58,.8);
  ctx.beginPath();ctx.moveTo(-w*.62,top*1.02+.035);ctx.quadraticCurveTo(w*.05,top*1.42+.065,w*.74,top*.92+.065);ctx.stroke();
  ctx.restore();
  // Brow
  ctx.save();ctx.translate(s*.365,1+look.brow+h*.72);ctx.scale(s,1);ctx.rotate(look.browTilt*2.4+.02);
  const b=.024*look.browW*(female?.72:1.1);ctx.fillStyle=css(hair,.72);
  ctx.beginPath();ctx.moveTo(-.215,-b*.75);ctx.quadraticCurveTo(-.23,b*.6,-.19,b);
  ctx.quadraticCurveTo(.04,b+.050,.255,-.012);ctx.quadraticCurveTo(.04,-b*.9+.034,-.215,-b*.75);ctx.fill();ctx.restore();
 }
 // Nose and mouth stay light, as in the armor sheets.
 soft(.045,.50,.085,css(skin,.62,.55),.7);
 ctx.lineWidth=.011;ctx.strokeStyle=css(skin,.50,.85);ctx.beginPath();ctx.moveTo(-.022,.468);ctx.quadraticCurveTo(.008,.448,.036,.470);ctx.stroke();
 soft(-.012,.58,.04,css(skin,1.5,.6),1.7);
 const m=look.mouth,mw=female?.125:.15;
 ctx.lineWidth=.014;ctx.strokeStyle=female?'rgba(140,52,50,.95)':'rgba(112,52,44,.92)';
 ctx.beginPath();ctx.moveTo(-mw,.262+m);ctx.quadraticCurveTo(-mw*.4,.248-m*.5,0,.256-m*.5);ctx.quadraticCurveTo(mw*.4,.248-m*.5,mw,.262+m);ctx.stroke();
 soft(0,.215,.10,female?'rgba(214,92,84,.42)':css(skin,.70,.38),.42);
 ctx.restore();
}
function tint(c,iris,skin,base){
 const d=c.getImageData(0,0,SIZE,SIZE),p=d.data,k=[16,8,0].map(s=>(skin>>s&255)/(base>>s&255));
 const eyes=iris.map(([x,y,rx,ry])=>[(x/2+.5)*SIZE,(2.1-y)/2.2*SIZE,rx/2*SIZE*2.2,ry/2.2*SIZE*1.4]);
 for(let i=0;i<p.length;i+=4){
  if(!p[i+3])continue;
  const x=i/4%SIZE,y=Math.floor(i/4/SIZE);let keep=0;
  // Within the eye, skin is the part that is clearly warmer than the white.
  for(const [X,Y,w,h] of eyes){const r=((x-X)/w)**2+((y-Y)/h)**2;if(r<1)keep=T.MathUtils.smoothstep(1-r,0,.2)*(1-T.MathUtils.smoothstep(p[i]-p[i+2],18,38))}
  for(let j=0;j<3;j++)p[i+j]*=k[j]+(1-k[j])*keep;
 }
 c.putImageData(d,0,0);
}
function drawPicture(ctx,{layer,iris,light:bright,gray,outline,tile,roundFace,skin:base=0xf6cba8},eyes,color,skin,face){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
 const c=canvas.getContext('2d',{willReadFrequently:true});
 // Register the original frontal drawing using its eye line and chin.
 // The rest of the sheet, including hair, neckwear and background, is outside the UV mask.
 if(tile){
  const [cx,eye,ux,uy]=tile,sx=SIZE/(2*ux),sy=SIZE/(2.2*uy);
  c.imageSmoothingQuality='high';
  c.drawImage(layer,SIZE*.5-cx*sx,SIZE*.5-eye*sy,layer.width*sx,layer.height*sy);
 }else c.drawImage(layer,0,0,SIZE,SIZE);
 // Apply the selected tone to every portrait, retaining highlights and eye whites.
 if(skin!==base)tint(c,iris,skin,base);
 // The first choice keeps the picture's own eyes. The others recolour the iris and leave the white alone.
 if(eyes)for(const [x,y,rx,ry] of iris){
  const X=(x/2+.5)*SIZE,Y=(2.1-y)/2.2*SIZE,w=rx/2*SIZE*1.04,h=ry/2.2*SIZE*1.04;
  const left=Math.floor(X-w),top=Math.floor(Y-h),d=c.getImageData(left,top,Math.ceil(2*w)+1,Math.ceil(2*h)+1),p=d.data;
  for(let i=0;i<p.length;i+=4){
   const dx=(left+i/4%d.width-X)/w,dy=(top+Math.floor(i/4/d.width)-Y)/h;
   const light=p[i]*.3+p[i+1]*.59+p[i+2]*.11,low=Math.min(p[i],p[i+1],p[i+2]);
   const k=(1-T.MathUtils.smoothstep(low,gray?225:180,gray?240:210))*T.MathUtils.smoothstep(1.06-dx*dx-dy*dy,0,.08);
   for(const [j,shift] of [16,8,0].entries())p[i+j]+=((color>>shift&255)*light/(bright*1.15)-p[i+j])*k;
  }
  c.putImageData(d,left,top);
 }
 if(outline){
  // Let the portrait's side shading fade into the skin instead of drawing a hard seam at the temple.
  const width=smoothProfile(outline),d=c.getImageData(0,0,SIZE,SIZE),p=d.data;
  for(let y=0;y<SIZE;y++){
   const fy=2.1-y/SIZE*2.2;
   // Let the dark beard wrap under the jaw. Several shaded portraits
   // include a painted right edge that would otherwise cut across the temple.
   const beard=face===10?.17*(1-step(fy,.34,.63)):0;
   const h=Math.min(roundFace?.836:.748,Math.max(.10,width(fy)+beard));
   const shadow=face>=44&&face<=48;
   const rim=lerp(.43,.571,step(fy,.44,.95));
   const feather=Math.min(.15,h*.30);
   const opacity=tile?step(fy,.14,.30)*(1-step(fy,1.29,1.49)):1;
   const noseLight=tile&&face!==58&&face!==59?.36*bell((fy-.565)/.122):0;
   const margin=tile?.124*(1-step(fy,.58,.92))+.072*step(fy,1.22,1.54):0;
   for(let x=0;x<SIZE;x++){
    const v=Math.abs(2*x/SIZE-1);
    if(tile){
     const shade=v<.34&&fy<.84?1-noseLight*bell(v/.155):1;
     p[(y*SIZE+x)*4+3]*=shade*opacity*(1-step(v,h-.215-margin,h-.06-margin));
    }
    if(shadow&&x>SIZE/2&&v>rim-.07)p[(y*SIZE+x)*4+3]*=1-step(v,rim-.07,rim+.016);
    if(v>h-feather)p[(y*SIZE+x)*4+3]*=1-step(v,h-feather,h);
   }
  }
  c.putImageData(d,0,0);
 }
 ctx.drawImage(canvas,0,0);
 // Use the same skin swatch on both sides of the seam and behind the ears.
 for(const side of [-1,1]){
  const g=ctx.createLinearGradient(SIZE*(.5+side*.34),0,SIZE*(.5+side*.4),0);
  g.addColorStop(0,css(skin,.82,0));g.addColorStop(1,css(skin,.82));
  ctx.fillStyle=g;ctx.fillRect(side===1?SIZE*.84:0,SIZE*.15,SIZE*.16,SIZE*.85);
 }
}
const textures=new Map();
export function faceMaterial(sex,value){
 const a=normalizeAppearance(value);
 a.face=faceFor(sex,a.face);
 const picture=PORTRAITS[a.face]||PICTURE[a.face];
 const key=[sex,a.face,picture?!!picture.layer:'',a.eyes,a.skin,resolveHairColor(a)].join();
 let mat=textures.get(key);
 if(!mat){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
  drawFace(canvas.getContext('2d'),sex,a);
  if(picture?.choker){
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#242127';ctx.fillRect(SIZE*.94,SIZE*.93,SIZE*.06,SIZE*.07);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  mat=new T.MeshStandardMaterial({map,roughness:.9,metalness:0,side:T.DoubleSide});
  mat.emissive.setHex(0xffffff);mat.emissiveMap=map;mat.emissiveIntensity=picture?.paintLight??(PORTRAITS[a.face] ? .23 : .13);
  if(picture?.paintLight)mat.color.setScalar((1-picture.paintLight)/.77);
  textures.set(key,mat);
  // Dropping a texture only frees graphics memory; one still in use uploads again.
  if(textures.size>12){const [old,m]=textures.entries().next().value;m.map.dispose();textures.delete(old)}
 }
 return mat;
}
