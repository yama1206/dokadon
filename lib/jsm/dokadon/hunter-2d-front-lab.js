// Hand-calibrated front artwork prototype. Coordinates are in the 256×512
// first cell of the shipped rabbit atlas, NOT generic 3D model coordinates.
import {partTransform,segmentPose} from './hunter-2d-rig.js?v=1';
const P=(id,parent,from,to,a,b,polygon)=>({id,parent,from,to,a,b,polygon});
export const FRONT_PARTS=[
 P('body',null,'hips','chest',[128,229],[128,154],[[85,130],[171,130],[189,155],[168,191],[161,222],[145,242],[110,242],[94,222],[88,190],[69,155]]),
 P('head','body','neck','headTip',[128,143],[128,94],[[0,0],[256,0],[256,145],[198,145],[190,133],[170,127],[158,130],[152,145],[104,145],[98,130],[85,127],[66,133],[58,145],[0,145]]),
 P('waist','body','hips','waistTip',[128,229],[128,306],[[128,221],[162,212],[184,230],[200,251],[217,303],[219,351],[199,379],[190,391],[177,368],[164,334],[162,306],[149,312],[128,316],[108,310],[94,306],[90,333],[80,361],[67,391],[57,378],[37,351],[40,302],[55,253],[73,229],[95,212]]),
 P('uArmR','body','uArmR','fArmR',[76,161],[58,213],[[65,132],[92,128],[108,144],[96,178],[88,190],[76,207],[68,226],[36,226],[35,205],[51,186],[58,165]]),
 P('fArmR','uArmR','fArmR','handR',[58,213],[34,255],[[35,198],[71,205],[80,225],[65,245],[49,265],[23,269],[18,253],[25,227]]),
 P('handR','fArmR','handR','handTipR',[34,255],[30,296],[[20,239],[49,240],[58,254],[46,276],[44,302],[17,307],[4,278],[8,258]]),
 P('uArmL','body','uArmL','fArmL',[180,161],[198,213],[[191,132],[164,128],[148,144],[160,178],[168,190],[180,207],[188,226],[220,226],[221,205],[205,186],[198,165]]),
 P('fArmL','uArmL','fArmL','handL',[198,213],[222,255],[[221,198],[185,205],[176,225],[191,245],[207,265],[233,269],[238,253],[231,227]]),
 P('handL','fArmL','handL','handTipL',[222,255],[226,296],[[236,239],[207,240],[198,254],[210,276],[212,302],[239,307],[252,278],[248,258]]),
 P('thighR','body','thighR','shinR',[109,296],[108,350],[[88,286],[128,286],[128,350],[119,369],[91,367],[83,350]]),
 P('shinR','thighR','shinR','footR',[108,350],[108,435],[[92,329],[127,329],[130,375],[121,429],[117,447],[93,447],[84,396],[82,376]]),
 P('footR','shinR','footR','toeR',[108,435],[107,482],[[91,420],[125,420],[130,488],[124,498],[88,498],[86,478]]),
 P('thighL','body','thighL','shinL',[147,296],[148,350],[[128,286],[168,286],[173,350],[165,367],[137,369],[128,350]]),
 P('shinL','thighL','shinL','footL',[148,350],[148,435],[[164,329],[129,329],[126,375],[135,429],[139,447],[163,447],[172,396],[174,376]]),
 P('footL','shinL','footL','toeL',[148,435],[149,482],[[165,420],[131,420],[126,488],[132,498],[168,498],[170,478]])
];
// Parent-first definitions above; layers below deliberately keep petals in front.
export const FRONT_ORDER=['thighR','thighL','shinR','shinL','footR','footL','body','uArmR','uArmL','waist','fArmR','fArmL','handR','handL','head'];
const xy=([x,y])=>({x,y,depth:0});
const map=(m,p)=>({x:m.a*p.x+m.c*p.y+m.e,y:m.b*p.x+m.d*p.y+m.f,depth:0});
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function buildFrontTransforms(reference,current,strength=1,parts=FRONT_PARTS){
 const out={};strength=clamp(strength,0,1);
 for(const part of parts){
   const a=xy(part.a),b=xy(part.b);
   const r=segmentPose(reference[part.from],reference[part.to]),q=segmentPose(current[part.from],current[part.to]);
   if(!r||!q)continue;
   const parent=out[part.parent];
   if(part.parent&&!parent)continue;
   // Art anchors stay exact in the reference pose; parent transforms keep
   // neighboring anchors together instead of forcing generic rig proportions.
   const start=parent?map(parent,a):{x:a.x+(q.x-r.x)*strength,y:a.y+(q.y-r.y)*strength,depth:0};
   const delta=Math.atan2(Math.sin(q.angle-r.angle),Math.cos(q.angle-r.angle))*strength;
   const angle=Math.atan2(b.y-a.y,b.x-a.x)+delta;
   const length=Math.hypot(b.x-a.x,b.y-a.y)*(1+(clamp(q.length/r.length,.55,1.25)-1)*strength);
   const end={x:start.x+Math.cos(angle)*length,y:start.y+Math.sin(angle)*length,depth:0};
   const matrix=partTransform(a,b,start,end);
   if(matrix)out[part.id]=matrix;
 }
 return out;
}
export function makeFrontLayers(atlas,parts=FRONT_PARTS){
 return Object.fromEntries(parts.map(part=>{
   const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;
   const ctx=canvas.getContext('2d');ctx.beginPath();
   part.polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();
   ctx.drawImage(atlas,0,0,256,512,0,0,256,512);
   return [part.id,canvas];
 }));
}
export function paintFront(ctx,layers,matrices,{anchors=false,parts=FRONT_PARTS,only='all'}={}){
 ctx.clearRect(0,0,256,512);
 for(const id of FRONT_ORDER){
   if(only!=='all'&&only!==id)continue;
   const m=matrices[id],layer=layers[id];if(!m||!layer)continue;
   ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.drawImage(layer,0,0);ctx.restore();
 }
 if(anchors){
   ctx.lineWidth=1.3;
   for(const part of parts){
     if(only!=='all'&&only!==part.id)continue;
     const m=matrices[part.id];if(!m)continue;
     const a=map(m,xy(part.a)),b=map(m,xy(part.b));
     ctx.strokeStyle=part.id.endsWith('L')?'#49f0ff':part.id.endsWith('R')?'#ffa24d':'#ffffb0';
     ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
     ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(a.x,a.y,2.6,0,Math.PI*2);ctx.fill();
   }
 }
}
