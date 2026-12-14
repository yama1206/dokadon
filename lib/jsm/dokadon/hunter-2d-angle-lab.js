// Direction-specific cutout prototype. Existing 8-direction atlas is unchanged.
// No hidden surfaces are invented; side views animate the visible limbs only.
import {FRONT_PARTS,FRONT_ORDER} from './hunter-2d-front-lab.js?v=2';
import {artworkTransforms} from './hunter-2d-authored.js?v=1';
const P=(id,parent,a,b,polygon)=>({id,parent,a,b,polygon});
const box=(x,y,X,Y)=>[[x,y],[X,y],[X,Y],[x,Y]];
const side=[
 P('body',null,[119,226],[118,156],[[83,132],[155,128],[160,177],[139,207],[143,232],[81,232],[71,184],[67,157]]),
 P('head','body',[115,137],[113,91],box(0,0,256,140)),
 P('waist','body',[119,226],[148,310],[[77,210],[142,209],[172,225],[202,270],[203,390],[178,390],[146,353],[132,327],[91,313],[74,286],[61,237]]),
 P('uArmL','body',[129,157],[115,215],[[97,132],[164,131],[170,166],[145,191],[143,225],[91,235],[82,211],[93,186]]),
 P('fArmL','uArmL',[115,215],[108,251],[[88,203],[144,202],[150,231],[128,260],[90,270],[82,249]]),
 P('handL','fArmL',[108,251],[104,292],[[86,239],[129,239],[140,257],[121,279],[116,301],[86,302],[79,282]]),
 P('thighL','body',[119,288],[114,349],[[82,282],[141,282],[155,335],[140,366],[101,370],[78,344]]),
 P('shinL','thighL',[114,349],[124,433],[[99,339],[144,341],[153,374],[140,433],[145,445],[107,448],[100,423],[94,390]]),
 P('footL','shinL',[124,433],[101,475],[[105,418],[145,418],[149,450],[145,485],[79,488],[75,466],[93,449]])
];
const diagonal=[
 P('body',null,[123,227],[120,151],[[82,132],[167,130],[186,151],[157,202],[148,237],[93,237],[81,191],[65,153]]),
 P('head','body',[120,138],[118,95],box(0,0,256,140)),
 P('waist','body',[123,227],[126,303],[[77,214],[151,207],[180,230],[199,272],[221,358],[203,390],[184,363],[156,329],[127,312],[91,321],[71,369],[45,370],[38,345],[55,268]]),
 P('uArmR','body',[76,161],[59,211],[[70,134],[101,133],[105,157],[84,183],[79,222],[41,232],[34,210],[47,187]]),
 P('fArmR','uArmR',[59,211],[33,252],[[35,196],[78,200],[85,224],[65,244],[47,266],[18,268],[17,250],[27,222]]),
 P('handR','fArmR',[33,252],[28,285],[[18,237],[48,239],[51,258],[43,290],[19,300],[12,275]]),
 P('uArmL','body',[170,158],[193,213],[[145,132],[183,128],[198,151],[209,198],[220,226],[179,231],[163,200],[151,179]]),
 P('fArmL','uArmL',[193,213],[214,254],[[176,199],[218,193],[227,221],[230,248],[243,265],[207,271],[192,252]]),
 P('handL','fArmL',[214,254],[223,291],[[201,239],[236,240],[246,260],[240,299],[212,308],[204,279]]),
 P('thighR','body',[108,297],[111,350],box(85,284,131,368)),
 P('shinR','thighR',[111,350],[109,428],[[90,334],[132,332],[134,380],[121,434],[122,446],[88,446],[87,400]]),
 P('footR','shinR',[109,428],[98,474],box(85,417,134,490)),
 P('thighL','body',[145,297],[146,350],box(126,284,174,367)),
 P('shinL','thighL',[146,350],[147,432],[[129,334],[171,334],[177,378],[166,434],[166,448],[128,448]]),
 P('footL','shinL',[147,432],[145,482],box(125,418,170,498))
];
const rearDiag=[
 P('body',null,[139,224],[132,154],[[78,125],[181,125],[190,154],[171,199],[157,237],[106,241],[92,202],[71,154]]),
 P('head','body',[131,135],[130,91],box(0,0,256,137)),
 P('waist','body',[139,224],[147,315],[[85,212],[166,206],[188,237],[205,270],[214,371],[183,387],[155,376],[129,352],[107,363],[84,386],[65,365],[65,279]]),
 P('uArmL','body',[91,160],[80,213],[[76,133],[110,129],[120,154],[108,190],[104,219],[55,228],[55,206],[69,186]]),
 P('fArmL','uArmL',[80,213],[58,251],[[58,197],[106,199],[113,220],[94,240],[74,268],[41,267],[35,249]]),
 P('handL','fArmL',[58,251],[50,295],box(36,239,77,308)),
 P('uArmR','body',[170,158],[184,212],[[149,132],[186,131],[196,159],[201,200],[211,221],[171,232],[158,201]]),
 P('fArmR','uArmR',[184,212],[203,251],[[165,196],[208,195],[218,220],[219,253],[192,271],[180,251]]),
 P('handR','fArmR',[203,251],[202,285],box(185,240,221,299)),
 P('thighL','body',[118,296],[119,350],box(90,284,143,370)),
 P('shinL','thighL',[119,350],[121,428],box(94,337,146,449)),
 P('footL','shinL',[121,428],[113,480],box(80,419,142,492)),
 P('thighR','body',[156,296],[154,350],box(139,284,183,370)),
 P('shinR','thighR',[154,350],[156,429],box(137,337,178,446)),
 P('footR','shinR',[156,429],[153,475],box(137,416,179,490))
];
const swap=id=>id?.replace(/[LR]$/,s=>s==='L'?'R':'L')??null;
const mirror=parts=>parts.map(p=>({...p,id:swap(p.id),parent:swap(p.parent),a:[256-p.a[0],p.a[1]],b:[256-p.b[0],p.b[1]],polygon:p.polygon.map(([x,y])=>[256-x,y])}));
const back=FRONT_PARTS.map(p=>({...p,id:swap(p.id),parent:swap(p.parent)}));
export const VIEW_NAMES=['正面','右斜め前','右側面','右斜め後ろ','背面','左斜め後ろ','左側面','左斜め前'];
export const VIEW_PARTS=[FRONT_PARTS,diagonal,side,rearDiag,back,mirror(rearDiag),mirror(side),mirror(diagonal)];
export function viewOrder(view){
 const parts=VIEW_PARTS[view],has=id=>parts.some(p=>p.id===id);
 if(view===0)return FRONT_ORDER;
 if(view===4)return FRONT_ORDER.map(swap);
 const near=[1,2,3].includes(view)?'L':'R',far=swap(near);
 return [...['thigh','shin','foot','uArm','fArm','hand'].map(n=>n+far),'body','waist',...['thigh','shin','foot','uArm','fArm','hand'].map(n=>n+near),'head'].filter(has).sort((a,b)=>{
  const priority=id=>id.startsWith('thigh')||id.startsWith('shin')||id.startsWith('foot')?0:id==='body'?1:id.endsWith(far)?2:id==='waist'?3:id==='head'?5:4;
  return priority(a)-priority(b);
 });
}
export function viewPose(view,pose,clipName,time){
 const a={...pose.angles},dir=view* Math.PI/4,sideWeight=Math.abs(Math.sin(dir));
 // More pronounced fore/aft limb swing in profile. Front/rear stay restrained.
 if(clipName==='run'){
  const phase=time/.68*Math.PI*2,sign=view>4?-1:1;
  for(const [s,offset] of [['L',0],['R',Math.PI]]){
   const f=Math.sin(phase+offset),k=Math.max(0,Math.sin(phase+offset+.85));
   const target={['uArm'+s]:sign*25*f,['fArm'+s]:sign*(35+12*f),['hand'+s]:sign*-6*f,['thigh'+s]:sign*-27*f,['shin'+s]:sign*38*k,['foot'+s]:sign*-13*k};
   for(const [id,v] of Object.entries(target))a[id]=(a[id]||0)*(1-sideWeight)+v*sideWeight;
  }
  a.body=(a.body||0)*(1-sideWeight)+sign*-6*sideWeight;
  a.head=(a.head||0)*(1-sideWeight)+sign*4*sideWeight;
 }
 if(view===4)for(const id of Object.keys(a))a[id]=-a[id];
 return {...pose,angles:a};
}
export function makeViewLayers(atlas,view){
 const parts=VIEW_PARTS[view],order=viewOrder(view);
 const cell=document.createElement('canvas');cell.width=256;cell.height=512;
 const g=cell.getContext('2d',{willReadFrequently:true});
 g.drawImage(atlas,(view%4)*256,Math.floor(view/4)*512,256,512,0,0,256,512);
 const source=g.getImageData(0,0,256,512),layers={},masks={};
 // Each source pixel is assigned to one layer; any untraced pixel uses its
 // nearest art segment. This guarantees complete rest-pose coverage.
 for(const p of parts){
  const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.beginPath();p.polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
  masks[p.id]=ctx.getImageData(0,0,256,512).data;
  layers[p.id]={canvas:c,ctx,data:ctx.createImageData(256,512)};
 }
 function dist(p,x,y){const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1],t=Math.max(0,Math.min(1,((x-p.a[0])*dx+(y-p.a[1])*dy)/(dx*dx+dy*dy||1)));return (x-p.a[0]-dx*t)**2+(y-p.a[1]-dy*t)**2}
 for(let y=0;y<512;y++)for(let x=0;x<256;x++){
  const k=(y*256+x)*4;if(!source.data[k+3])continue;
  let id;for(let i=order.length-1;i>=0;i--)if(masks[order[i]][k+3]>127){id=order[i];break}
  if(!id){let best=Infinity;for(const p of parts){const d=dist(p,x,y);if(d<best){best=d;id=p.id}}}
  layers[id].data.data.set(source.data.subarray(k,k+4),k);
 }
 return Object.fromEntries(parts.map(p=>{const l=layers[p.id];l.ctx.putImageData(l.data,0,0);return [p.id,l.canvas]}));
}
export function paintAngle(ctx,layers,view,pose,{strength=1,anchors=false,clipName='idle',time=0}={}){
 const parts=VIEW_PARTS[view],mats=artworkTransforms(parts,viewPose(view,pose,clipName,time),strength);
 ctx.clearRect(0,0,256,512);
 for(const id of viewOrder(view)){const m=mats[id];if(!m||!layers[id])continue;ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.drawImage(layers[id],0,0);ctx.restore()}
 if(anchors){ctx.lineWidth=1.3;ctx.strokeStyle='#62f5e7';for(const p of parts){const m=mats[p.id];const pt=([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];ctx.beginPath();ctx.moveTo(...pt(p.a));ctx.lineTo(...pt(p.b));ctx.stroke()}}
 return mats;
}
