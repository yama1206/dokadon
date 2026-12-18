// The hunter's own face. Helmets leave an opening and this mesh shows through it,
// so the choice of face never depends on equipment.
import * as T from 'three';
import {cleanFaceAdjust,faceUV} from './face-adjust.js?v=face-edit-1';
import {APPEARANCE,normalizeAppearance,resolveHairColor} from './appearance.js?v=face-edit-1';
import {PICTURE} from './face-pictures.js?v=0.115.0';

// Face units: chin at 0, eyes at 1. One unit is FACE.unit metres in the bind pose.
export const FACE={y:1.669,z:.003,unit:.1};
// A face made for one sex falls back to the first face of the other.
const fits=(sex,face)=>(face?.sex||sex)===sex;
export const faceFor=(sex,face)=>fits(sex,APPEARANCE.face[face])?face:APPEARANCE.face.findIndex(f=>fits(sex,f));
const layers=new Map();
export function loadFace(sex,face){
 const picture=PICTURE[faceFor(sex,face)];
 if(!picture||picture.layer)return Promise.resolve();
 if(!layers.has(picture)){
  const url=new URL('../../../img/3d/wardrobe/faces/'+picture.file,import.meta.url);url.search=new URL(import.meta.url).search;
  const image=new Image();image.src=url.href;
  layers.set(picture,image.decode().then(()=>{picture.layer=image},e=>{layers.delete(picture);console.warn('顔の絵を読み込めません',picture.file,e)}));
 }
 return layers.get(picture);
}
const lerp=T.MathUtils.lerp;
const curve=(x,points)=>{
 let i=1;while(i<points.length-1&&x>points[i][0])i++;
 const [a,b]=points[i-1],[c,d]=points[i];
 return T.MathUtils.lerp(b,d,T.MathUtils.smoothstep(x,a,c));
};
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
const halfWidth=y=>y<1.15?Math.max(.10,.79*Math.sqrt(Math.max(0,1-(1-y/1.15)**2))):.79-.14*T.MathUtils.smoothstep(y,1.25,1.75);
// The profile: the chin is round and stays behind the mouth.
const FRONT=[[0,.54],[.03,.60],[.08,.655],[.15,.695],[.25,.73],[.40,.78],[.6,.835],[.8,.85],[1,.845],[1.35,.83],[1.75,.62]];
// Moderately rounded stylised face: don't model every painted lip/nose shadow in relief.
const SMOOTH_FRONT=smoothProfile([[0,.558],[.25,.736],[.57,.835],[.87,.851],[1.25,.837],[1.75,.62]]);
export function faceSurface(x,y,shape={width:1,jaw:1}){
 const jaw=1+(shape.jaw-1)*(1-T.MathUtils.smoothstep(y,.2,1.1));
 // A common differentiable depth profile for every portrait. Retain the measured
 // outline and transition it into the skull instead of copying sharp painted shadows.
 const cap=T.MathUtils.smoothstep(y,.82,1.26);
 const outline=shape.profile?Math.max(.10,shape.profile(y)):halfWidth(y);
 const half=lerp(outline,halfWidth(y),cap)*shape.width*jaw;
 const t=T.MathUtils.clamp(Math.abs(x)/half,0,1),a=shape.adjust;
 const noseY=.54+(a?.noseHeight||0)/100,noseW=.14*(1+(a?.noseWidth||0)/100);
 const noseDepth=.045+(a?.noseDepth||0)/100;
 const cheek=(a?.cheek||0)/100;
 const z=SMOOTH_FRONT(y)-(.40+.29*t*t)*t*t
  +noseDepth*bump(x,y,0,noseY,noseW,.15)
  +cheek*(bump(x,y,.42,.62,.23,.29)+bump(x,y,-.42,.62,.23,.29))
  -.012*(bump(x,y,.36,1,.23,.20)+bump(x,y,-.36,1,.23,.20));
 return {half,z};
}
// Corners of the texture that the face does not use hold plain skin.
const NECK=[.975,.955],JAW=[.025,.955],SHADE=[.025,.80];
// The portrait packs from v0.107 onward share this smooth profile; older faces keep their mesh.
const ROUND_JAW=new Set([44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59]);
// These two portrait meshes have a broader painted jaw and stronger shadows.
const OVAL_JAW=new Set([58,59]);
const SUBTLE_OVAL=new Set([49,50,51,52,53,56,57]);
export function faceGeometry(sex,face,fit={},adjust){
 adjust=cleanFaceAdjust(adjust);
 face=faceFor(sex,face);
 const p=APPEARANCE.face[face],female=sex==='female';
 // Female gallery choices 1–21, whose original portrait profile tapers sharply at the chin.
 const softenSideChin=female&&((face>=18&&face<=33)||(face>=39&&face<=43));
 const picture=PICTURE[face],round=ROUND_JAW.has(face),oval=OVAL_JAW.has(face)?1:SUBTLE_OVAL.has(face)?.42:0;
 const shape={width:p.width*(female?.97:1),jaw:1+(p.jaw-1)*.6-(female?.06:0),outline:picture?.outline,profile:picture?.outline?smoothProfile(picture.outline):null,adjust};
 const cols=36,rows=42,pos=[],uv=[],index=[];
 const unit=FACE.unit*(fit.scale||1),oy=FACE.y+(fit.y||0),oz=FACE.z+(fit.z||0);
 const put=(x,y,z,u,v)=>{pos.push((fit.x||0)+x*unit,oy+y*unit,oz+z*unit);uv.push(u,v)};
 // Keep the eyes and UVs in place; widen the cheeks and round up the pointed chin.
 const addPortrait=round?(x,y,z,u,v)=>{
  const edge=Math.min(1,Math.abs(x)/faceSurface(0,y,shape).half);
  const jaw=1-T.MathUtils.smoothstep(y,.20,.96);
  const cheek=.053*Math.exp(-(((y-.55)/.31)**2))*(1-T.MathUtils.smoothstep(y,.8,1.02));
  const dx=Math.sign(x)*edge*edge*(.098*jaw+cheek);
  const dy=(.081+.033*edge*edge)*(1-T.MathUtils.smoothstep(y,.02,.82));
  if(oval){
   // Bring in the outer cheek (not the eye centres), then round the outline
   // through a little width at the very bottom instead of making a longer V.
   const outer=edge*edge,cheekBlend=T.MathUtils.smoothstep(y,.23,.53)*(1-T.MathUtils.smoothstep(y,.91,1.24));
   const lower=1-T.MathUtils.smoothstep(y,.04,.38);
   const width=1-.155*cheekBlend*(.23+.77*outer);
   const softened=x+Math.sign(x)*outer*(.116*jaw*(1+.12*lower));
   const lift=(.087-.018*outer)*lower;
   put(lerp(x+dx,softened*width,oval),y+dy+lift*oval,z-.090*lower*(1-.4*outer)*oval,u,v);
  }else put(x+dx,y+dy,z,u,v);
 }:softenSideChin?(x,y,z,u,v)=>{
  // Lift the low tip into a short, rounded chin and ease it back in profile.
  // Leave the cheek width and all vertices from the upper lip upward intact.
  const blend=1-T.MathUtils.smoothstep(y,.025,.30);
  const front=T.MathUtils.smoothstep(z,-.12,.58);
  put(x,y+(.094+.018*front)*blend,z-(.016+.063*front)*blend,u,v);
 }:put;
 // Keep the crown and neck anchored while sculpting the face and jaw.
 const add=(x,y,z,u,v)=>{
  const low=1-T.MathUtils.smoothstep(y,.12,.92),head=1-T.MathUtils.smoothstep(y,1.05,1.55);
  const tip=1-T.MathUtils.smoothstep(y,.015,.34);
  const width=1+head*((adjust?.width||0)/100+low*(adjust?.jaw||0)/100);
  const height=1+(adjust?.length||0)/100;
  const chinLift=.032*tip+(adjust?.chin||0)/100*tip;
  addPortrait(x*width,y+(y-1)*(height-1)*head+chinLift,z,u,v);
 };
 const strip=(start,count,width)=>{
  for(let j=0;j<count;j++)for(let i=0;i<width-1;i++){
   const a=start+j*width+i,b=a+width;index.push(a,a+1,b,a+1,b+1,b);
  }
 };
 for(let j=0;j<=rows;j++)for(let i=-2;i<=cols+2;i++){
  // The outermost columns carry the cheeks back under the hair.
  const back=i<-1||i>cols+1,k=Math.max(0,Math.min(cols,i));
  const y=(j/rows)**1.12*1.75,a=(k/cols*2-1)*Math.PI/2;
  const {half}=faceSurface(0,y,shape),x=Math.sin(a)*half;
  let z=faceSurface(x,y,shape).z,px=x;
  if(i<0||i>cols){
   // Distinct side columns prevent zero-area triangles and normal seams.
   const depth=back?.42:.17;px*=back?.94:1.015;
   z-=depth*(.20+.80*T.MathUtils.smoothstep(y,.1,.5));
   add(px,y,z,...JAW);
  }else add(px,y,z,...faceUV(x,y,picture?.iris,adjust));
 }
 strip(0,rows,cols+5);
 // The underside of the jaw, from the chin back to the cheeks.
 const chin=pos.length/3;
 for(let j=0;j<=10;j++)for(let i=0;i<=10;i++){
  const y=j/10*.8,x=1-i/5,{half}=faceSurface(0,y,shape);
  add(x*half*.94,y+.04*j/10*(1-x*x),faceSurface(half,y,shape).z-.42*T.MathUtils.smoothstep(y,.1,.5),...JAW);
 }
 strip(chin,10,11);
 // Inside a helmet the face goes on behind the rim, so the opening never shows the inside.
 if(fit.neck===false){
  const start=pos.length/3,line=[];
  for(let i=-12;i<=12;i++){const y=(Math.abs(i)/12)**1.5*1.3,{half}=faceSurface(0,y,shape);line.push([Math.sign(i)*half,y,faceSurface(half,y,shape).z])}
  for(const ring of [0,1,2])line.forEach(([x,y,z],i)=>{
   // Skin along the cheeks towards the ears, a dark lining under the chin.
   const cheek=T.MathUtils.smoothstep(y,.22,.45),mix=(a,b)=>T.MathUtils.lerp(a[ring],b[ring],cheek);
   const out=mix([-.03,.04,.07],[-.03,.02,.05]),back=mix([.02,.07,.17],[.02,.14,.60]);
   const a=line[Math.max(0,i-1)],b=line[Math.min(24,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
   add(x+dy/l*out,y-dx/l*out,z-back,JAW[0],T.MathUtils.lerp(SHADE[1],JAW[1],cheek));
  });
  strip(start,2,25);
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
 // Behind the face there is only a helmet or hair. Under the hunter's own hair: the back of the head and the ears.
 if(fit.skull){
  let start=pos.length/3;const n=22,m=9;
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const a=(58+i/n*244)*Math.PI/180,t=j/m,y=lerp(.10,1.95,t);
   add(Math.sin(a)*curve(y,[[.10,.34],[.35,.40],[.62,.60],[.88,.74],[1.2,.80],[1.95,.50]]),y,lerp(-.25,-.30,t)+Math.cos(a)*curve(y,[[.10,.36],[.38,.46],[.72,.68],[1.1,.84],[1.95,.50]]),...JAW);
  }
  strip(start,m,n+1);
  for(const s of fit.skull==='ears'?[1,-1]:[]){
   start=pos.length/3;
   // Rings from the rim of the ear inwards: out, in, hollow.
   const rings=[[1,0,0],[1.04,.085,0],[.86,.135,0],[.66,.085,1],[.30,.055,1]],turn=20;
   for(const [r,out,deep] of rings)for(let i=0;i<=turn;i++){
    const a=i/turn*Math.PI*2,up=Math.cos(a),w=Math.sin(a),lobe=up<0?.80:1;
    const y=.98+up*.29*r,z=-.17-w*.165*r*lobe-(y-.98)*.28,rear=T.MathUtils.smoothstep(w,-.6,.8);
    const root=.765-.113*oval*(1-T.MathUtils.smoothstep(y,1.0,1.27));
    put(s*(root+out*(.45+.95*rear)),y,z,...(deep?SHADE.map((v,k)=>k?.90:v):JAW));
   }
   strip(start,rings.length-1,turn+1);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);g.computeVertexNormals();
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
 const picture=PICTURE[a.face],look=LOOK[a.face]||LOOK[0],p=APPEARANCE.face[a.face],female=sex==='female';
 // The sheets share one skin tone; the other tones keep their distance from it.
 const skin=APPEARANCE.skin[a.skin].faceColor,iris=APPEARANCE.eyes[a.eyes].color,hair=resolveHairColor(a);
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
 if(picture?.layer){ctx.restore();drawPicture(ctx,picture,a.eyes,iris,skin,ROUND_JAW.has(a.face));return}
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
function tint(c,iris,skin){
 const d=c.getImageData(0,0,SIZE,SIZE),p=d.data,k=[16,8,0].map(s=>(skin>>s&255)/(0xf6cba8>>s&255));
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
function drawPicture(ctx,{layer,iris,light:bright,gray,outline},eyes,color,skin,soft){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
 const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(layer,0,0,SIZE,SIZE);
 // Apply the selected tone to every portrait, retaining highlights and eye whites.
 if(skin!==0xf6cba8)tint(c,iris,skin);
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
 if(soft&&outline){
  // Let the portrait's side shading fade into the skin instead of drawing a hard seam at the temple.
  const width=smoothProfile(outline),d=c.getImageData(0,0,SIZE,SIZE),p=d.data;
  for(let y=0;y<SIZE;y++){
   const fy=2.1-y/SIZE*2.2,h=width(fy),fade=T.MathUtils.smoothstep(fy,.29,.75);
   if(!fade)continue;
   for(let x=0;x<SIZE;x++){
    const v=Math.abs(2*x/SIZE-1);
    // Finish the portrait before the outer mesh folds back toward the ear.
    // The beard stays intact because the fade tapers out on the lower jaw.
    if(v>h-.195)p[(y*SIZE+x)*4+3]*=1-fade*T.MathUtils.smoothstep(v,h-.195,h-.035);
   }
  }
  c.putImageData(d,0,0);
 }
 ctx.drawImage(canvas,0,0);
}
const textures=new Map();
export function faceMaterial(sex,value){
 const a=normalizeAppearance(value);
 a.face=faceFor(sex,a.face);
 const key=[sex,a.face,PICTURE[a.face]?!!PICTURE[a.face].layer:'',a.eyes,a.skin,resolveHairColor(a)].join();
 let mat=textures.get(key);
 if(!mat){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
  drawFace(canvas.getContext('2d'),sex,a);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  mat=new T.MeshStandardMaterial({map,roughness:.9,metalness:0,side:T.DoubleSide});
  mat.emissive.setHex(0xffffff);mat.emissiveMap=map;mat.emissiveIntensity=.13;
  textures.set(key,mat);
  // Dropping a texture only frees graphics memory; one still in use uploads again.
  if(textures.size>12){const [old,m]=textures.entries().next().value;m.map.dispose();textures.delete(old)}
 }
 return mat;
}
