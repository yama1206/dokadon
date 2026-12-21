// The hunter's own hair: tapered locks grown over the skull.
// Preserve STYLES indices for whole-hair presets. Independent pieces extend the matching appearance lists.
import * as T from 'three';
import {portraitHair} from './hair-portraits.js?v=0.122.3';
import {SCULPT,FRINGE_SCULPT,REAR_SCULPT} from './hair-sculpt.js?v=0.120.1';
import {HAIR_DEFAULTS} from './hair-adjust.js?v=0.119.11';
import {ADDED_STYLES} from './hair-presets.js?v=0.122.0';

// The skull in bind space, metres. The face ends at its front (chin 1.669, eyes 1.769).
const C=[0,1.826,-.024],R=[.099,.120,.114],LOW=.175;
const TOP=C[1]+R[1],DEG=Math.PI/180;
const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;
const ease=t=>t*t*(3-2*t);

// front  [from, to, tip height, width, options]: angles in degrees, 0 = the middle of the forehead, 90 = the left ear.
// back   {from, to, n, tip:[height at the ears, height at the back], width, …}: one row of locks from the crown.
// pull   hair combed to a knot. tails/braids: what hangs from it. sway: where the moving part begins and ends.
// lock options: lift (how far it stands off the head), flare (tip outwards +, inwards -), wave, jag (uneven tips).
const FRINGE=[[-8,-2,1.746,.038,{lift:.006,flare:.004}],[13,17,1.766,.034,{flare:.006}],[-26,-21,1.768,.034,{flare:.004}],[32,37,1.772,.034,{lift:.006}],[-43,-43,1.765,.034,{flare:.006}],[51,55,1.759,.032],[4,9,1.786,.026,{lift:.014}],[-34,-33,1.780,.026,{lift:.012}],[-56,-57,1.755,.028,{lift:.006}],[42,46,1.779,.026,{lift:.010}]];
const SIDES=(y,w=.026,o={})=>[[-70,-67,y,w,o],[70,67,y+.006,w,o],[-84,-80,y-.012,w*1.05,o],[84,80,y-.008,w*1.05,o]];
export const STYLES=[
 {id:'short',male:{sides:.036,back:[.046,.018]},front:[...FRINGE,...SIDES(1.706,.024,{flare:-.004})],
  back:[{from:92,to:268,n:13,tip:[1.700,1.672],width:.040,jag:.014,flare:.006},{from:100,to:260,n:10,tip:[1.745,1.735],width:.040,jag:.016,lift:.012,flare:.012}]},
 {id:'swept',male:{sides:.040,back:[.046,.022]},part:24,front:[[60,61,1.728,.034],[-60,-61,1.724,.034],[20,-12,1.756,0.042,{lift:.014}],[14,-33,1.754,0.044,{lift:.016}],[8,-54,1.750,0.042,{lift:.014}],[24,-1,1.768,0.036,{lift:.010}],[30,50,1.766,0.036,{lift:.012}],[34,64,1.759,0.034,{lift:.010}],[28,34,1.770,0.038,{lift:.008}],[26,17,1.774,0.036,{lift:.004}],[32,43,1.768,0.032,{lift:.004}],...SIDES(1.690,.025,{flare:.006})],
  back:[{from:90,to:270,n:13,tip:[1.690,1.650],width:.040,jag:.012,flare:.012},{from:98,to:262,n:10,tip:[1.740,1.715],width:.040,jag:.014,lift:.012,flare:.014}]},
 {id:'tied',front:[[60,61,1.728,.034],[-60,-61,1.724,.034],[-16,-4,1.728,.036,{lift:.012,flare:.006}],[-20,-20,1.758,.034,{lift:.008}],[-28,-35,1.762,.034,{lift:.006}],[-38,-50,1.752,.034,{lift:.008}],[-12,10,1.768,.034,{lift:.012}],[-8,24,1.772,.034,{lift:.010}],[0,38,1.768,.034,{lift:.008}],[12,52,1.756,.034,{lift:.008}],[-50,-60,1.736,.028],[34,61,1.740,.028],[-70,-68,1.690,.022],[70,68,1.696,.022]],
  pull:{knot:[0,1.880,-.128],from:60,to:300,n:27,low:1.700},
  tails:[{path:[[0,1.876,-.120],[0,1.896,-.158],[0,1.880,-.200],[0,1.790,-.226],[0,1.670,-.232],[0,1.560,-.224],[0,1.470,-.226]],n:9,width:.030,spread:.028}],
  sway:{range:[1.89,1.60],physics:{limit:.36,strength:1.1}}},
 {id:'long',part:0,front:[[60,61,1.728,.034],[-60,-61,1.724,.034],[3,17,1.782,.034,{lift:.016}],[-3,-17,1.780,.034,{lift:.016}],[5,30,1.764,.036,{lift:.014}],[-5,-30,1.762,.036,{lift:.014}],[8,43,1.744,.036,{lift:.012}],[-8,-43,1.742,.036,{lift:.012}],[14,55,1.716,.036,{lift:.010}],[-14,-55,1.712,.036,{lift:.010}],[1,7,1.800,.016,{lift:.020,flare:.006}],...SIDES(1.600,.026)],
  back:[{from:96,to:264,n:13,tip:[1.500,1.375],width:.043,jag:.022,hang:true},{from:100,to:260,n:10,tip:[1.560,1.450],width:.042,jag:.03,lift:.010,hang:true},{from:92,to:268,n:9,tip:[1.72,1.70],width:.044,lift:.004}],
  sway:{range:[1.68,1.43],physics:{limit:.30,strength:.6,followChest:true}}},
 {id:'cropped',ears:true,cap:[1.775,1.715],front:[[-40,-34,1.774,0.029,{lift:.016,flare:.012}],[-24,-15,1.764,0.033,{lift:.022,flare:.016}],[-6,4,1.754,0.033,{lift:.024,flare:.018}],[12,23,1.766,0.033,{lift:.022,flare:.014}],[30,42,1.776,0.029,{lift:.016,flare:.012}],[-56,-53,1.780,0.028,{lift:.010,flare:.006}],[56,56,1.776,0.028,{lift:.010,flare:.006}],[-72,-70,1.752,.022],[72,70,1.748,.022]],
  back:[{from:80,to:280,n:17,tip:[1.748,1.678],width:.032,jag:.012,flare:.002},{from:76,to:284,n:13,tip:[1.790,1.742],width:.036,jag:.018,lift:.014,flare:.024},{from:50,to:310,n:11,tip:[1.850,1.826],width:.036,jag:.016,lift:.026,flare:.040},{from:0,to:360,n:8,tip:[1.892,1.888],width:.034,jag:.010,lift:.040,flare:.060}]},
 {id:'bob',front:[[-6,-5,1.772,0.033],[7,7,1.773,0.033],[-19,-18,1.772,0.033],[20,19,1.773,0.033],[-32,-31,1.771,0.033],[33,32,1.772,0.033],[-46,-45,1.769,0.033],[47,46,1.769,0.033],[-58,-58,1.764,0.033],[59,59,1.764,0.033],...SIDES(1.668,.030,{lift:.010,flare:-.016})],
  back:[{from:90,to:270,n:15,tip:[1.660,1.655],width:.040,jag:.003,lift:.006,flare:-.030},{from:94,to:266,n:12,tip:[1.668,1.662],width:.042,jag:.004,lift:.016,flare:-.026}]},
 {id:'twin',front:[[0,0,1.768,.034,{flare:-.004}],[12,11,1.770,.032],[-12,-11,1.770,.032],[-22,-19,1.742,.030,{lift:.010}],[22,19,1.746,.030,{lift:.010}],[33,31,1.767,.034],[-33,-31,1.766,.034],[45,44,1.760,.034],[-45,-44,1.760,.034],[57,57,1.744,.032],[-57,-57,1.742,.032],[-70,-67,1.684,.022],[70,67,1.690,.022]],
  pull:{knot:[.092,1.890,-.060],twin:true,from:58,to:180,n:14,low:1.700},
  tails:[{path:[[.092,1.890,-.060],[.128,1.908,-.070],[.162,1.872,-.080],[.176,1.780,-.092],[.176,1.670,-.104],[.168,1.560,-.112],[.160,1.470,-.112]],mirror:true,n:7,width:.027,spread:.023}],
  sway:{range:[1.88,1.58],physics:{limit:.34,strength:1}}},
 {id:'braid',front:[[60,61,1.728,.034],[-60,-61,1.724,.034],[-48,-50,1.748,0.026,{lift:0.004}],[-38,-40,1.762,0.020,{lift:0.008}],[-30,-29,1.754,0.017,{lift:0.004}],[-20,-21,1.768,0.020,{lift:0.008}],[-12,-10,1.752,0.016,{lift:0.004}],[-3,-3,1.764,0.020,{lift:0.008}],[6,7,1.750,0.016,{lift:0.004}],[15,14,1.768,0.020,{lift:0.008}],[24,25,1.755,0.017,{lift:0.004}],[33,34,1.765,0.020,{lift:0.008}],[42,44,1.754,0.022,{lift:0.004}],[54,57,1.742,0.026,{lift:0.008}],[-58,-60,1.732,0.026,{lift:0.004}],[-72,-69,1.690,.022],[72,69,1.694,.022]],
  pull:{knot:[0,1.722,-.128],from:62,to:298,n:25,low:1.706},
  braids:[{path:[[0,1.735,-.122],[0,1.700,-.150],[0,1.620,-.166],[0,1.520,-.172],[0,1.420,-.172]],width:.019,turns:4.5}],
  sway:{range:[1.69,1.46],physics:{limit:.28,strength:.6,followChest:true}}},
 {id:'hime',femaleOnly:true,part:0,
  front:[...[-50,-38,-25,-12,0,12,25,38,50].map(a=>[a,a*.96,1.788,.033,{blunt:true,lift:.009}]),
   ...[-1,1].flatMap(q=>[[q*57,q*59,1.635,.037,{blunt:true,flare:.007}],[q*71,q*71,1.628,.038,{blunt:true,flare:.008}],[q*82,q*82,1.638,.031,{blunt:true}]])],
  back:[{from:89,to:271,n:20,tip:[1.424,1.332],width:.038,jag:.009,hang:true},{from:99,to:261,n:9,tip:[1.554,1.475],width:.037,jag:.012,lift:.013,hang:true}],
  sway:{range:[1.69,1.40],physics:{limit:.27,strength:.65,followChest:true}}},
 {id:'sidebraid',femaleOnly:true,part:-25,
  front:[[-38,-43,1.747,.033],[-24,-45,1.752,.036,{lift:.013}],[-12,12,1.763,.035,{lift:.013}],[-19,28,1.753,.034,{lift:.016}],
   [-7,40,1.739,.032,{lift:.012}],[22,53,1.722,.033],[-53,-57,1.709,.030],[45,65,1.713,.027],...SIDES(1.678,.025)],
  pull:{knot:[.098,1.701,-.096],from:63,to:294,n:22,low:1.710},
  braids:[{path:[[.094,1.709,-.099],[.13,1.659,-.067],[.156,1.586,.013],[.153,1.508,.064],[.143,1.406,.082]],width:.019,turns:4.2}],
  sway:{range:[1.69,1.46],front:true,physics:{limit:.18,strength:.62,followChest:true}}},
 {id:'highbun',femaleOnly:true,part:15,
  front:[[9,-18,1.754,.038,{lift:.016}],[17,-31,1.746,.037,{lift:.011}],[30,26,1.773,.034],[-40,-57,1.739,.029],[43,56,1.757,.030],
   [-53,-64,1.732,.030],[57,61,1.739,.029],...SIDES(1.704,.021,{flare:.005})],
  pull:{knot:[0,1.916,-.100],from:57,to:303,n:23,low:1.710},
  bun:[0,1.949,-.108,.050]},
 ...ADDED_STYLES
];
// Part indices are shared with APPEARANCE.hairFront / hairBack. 0 means the original preset.
const FRONT=[null,...STYLES.slice(0,11),
 {front:[...[-1,1].flatMap(q=>[[q*13,q*46,1.847,.039,{lift:.014}],[q*32,q*58,1.818,.036,{lift:.011}],[q*50,q*68,1.783,.033],[q*65,q*74,1.744,.029]])]},
 {part:-18,front:[[-29,-54,1.823,.044,{lift:.030}],[-19,-31,1.844,.049,{lift:.036,flare:.008}],[-8,14,1.854,.047,{lift:.038}],[8,35,1.834,.043,{lift:.034}],[23,52,1.815,.044,{lift:.028}],[42,65,1.778,.036],[-50,-69,1.765,.031],...SIDES(1.719,.023)]},
 {part:-34,front:[[-48,-60,1.750,.032],[-34,-23,1.777,.034,{lift:.013}],[-21,2,1.742,.040,{lift:.018}],[-12,19,1.710,.048,{lift:.019,flare:.015}],[0,33,1.697,.047,{lift:.016,flare:.013}],[14,47,1.718,.042,{lift:.013}],[30,63,1.749,.036],...SIDES(1.711,.024)]},
 {front:[...[-55,-43,-30,-17,-4,9,22,35,48,59].map(a=>[a,a*.96,1.803-Math.abs(a)*.00019,.032,{blunt:true,lift:.013}]),...SIDES(1.722,.023)]},
 {part:7,front:[...[-54,-41,-27,-13,1,15,29,43,56].map((a,i)=>[a,a+(i%2?7:-6),1.750+(i%3)*.010,.034,{wave:i%2?.105:-.11,lift:.019,flare:.012}]),...SIDES(1.663,.026,{wave:.12,flare:.013})]},
 {part:-24,front:STYLES[1].front.map(([a,b,y,w,o])=>[-a,-b,y,w,o])},
 ...ADDED_STYLES.filter(style=>!style.portrait)
];
const REAR=[null,...STYLES.slice(0,11),
 {back:[{from:90,to:270,n:17,tip:[1.559,1.512],width:.042,jag:.018,flare:.037,wave:.08,hang:true},
  {from:95,to:265,n:10,tip:[1.648,1.582],width:.042,jag:.022,lift:.014,flare:.020,hang:true}],
  sway:{range:[1.69,1.50],physics:{limit:.22,strength:.55,followChest:true}}},
 {pull:{...STYLES[2].pull,knot:[0,1.748,-.128]},
  tails:[{path:[[0,1.748,-.131],[0,1.712,-.176],[0,1.638,-.190],[.013,1.543,-.205],[.029,1.431,-.216]],n:8,width:.028,spread:.027}],
  sway:{range:[1.73,1.51],physics:{limit:.30,strength:.85,followChest:true}}},
 {pull:{...STYLES[6].pull,knot:[.084,1.759,-.096]},
  tails:[{path:[[.084,1.759,-.096],[.109,1.718,-.132],[.133,1.650,-.153],[.149,1.556,-.158],[.150,1.450,-.148]],mirror:true,n:7,width:.027,spread:.022}],
  sway:{range:[1.75,1.49],physics:{limit:.31,strength:.85,followChest:true}}},
 {back:[{from:90,to:270,n:18,tip:[1.448,1.308],width:.048,jag:.028,flare:.014,wave:.145,hang:true},
  {from:97,to:263,n:11,tip:[1.552,1.420],width:.047,jag:.027,lift:.018,flare:.026,wave:-.095,hang:true}],
  sway:{range:[1.69,1.35],physics:{limit:.27,strength:.60,followChest:true}}},
 {pull:{...STYLES[10].pull,knot:[0,1.763,-.131]},bun:[0,1.752,-.151,.041]},
 ...ADDED_STYLES.filter(style=>!style.portrait)
];
const pick=(list,id,sex)=>list[id]&&!(sex==='male'&&list[id].femaleOnly)&&(!list[id].sex||sex===list[id].sex)?list[id]:null;
const TIE=0x80615a;
const BOB_PRESET=5; // STYLES starts at 0; each part list has a leading "use preset".
const crownFit=(partId,preset,selected)=>partId&&selected ? partId>BOB_PRESET : preset>=BOB_PRESET;

function builder(far,rgb){
 const pos=[],uv=[],shade=[],index=[],ring=far?4:6;
 // One lock along the points, half width w and half thickness h at each, turned so that its flat side faces `out`.
 const tube=(points,width,thick,out,light)=>{
  const start=pos.length/3,n=points.length,d=new T.Vector3(),o=new T.Vector3(),side=new T.Vector3(),q=new T.Vector3();
  points.forEach((p,i)=>{
   const t=i/(n-1);
   d.subVectors(points[Math.min(n-1,i+1)],points[Math.max(0,i-1)]).normalize();
   o.copy(out(p,t));side.crossVectors(o,d).normalize();o.crossVectors(d,side).normalize();
   for(let k=0;k<ring;k++){
    const a=k/ring*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
    q.copy(p).addScaledVector(side,c*width(t)).addScaledVector(o,s*thick(t));
    pos.push(q.x,q.y,q.z);uv.push(.5+c*.46,t);
    const l=light(t,p)*(.83+.17*smooth(s,-.35,.86));
    if(Array.isArray(light.tint))shade.push(...light.tint.map(v=>v*l));else shade.push(rgb[0]*l,rgb[1]*l,rgb[2]*l);
   }
  });
  for(let i=0;i<n-1;i++)for(let k=0;k<ring;k++){
   const a=start+i*ring+k,b=start+i*ring+(k+1)%ring;index.push(a,b,a+ring,b,b+ring,a+ring);
  }
 };
 return {pos,uv,shade,index,tube};
}
// A point on the scalp. Below the widest height the hair may hang straight (hang 1) or follow the nape (hang 0).
const scalp=(angle,y,off=0,hang=1)=>{
 const v=(y-C[1])/(y>C[1]?R[1]:LOW),k=y>C[1]||hang<1?Math.sqrt(Math.max(0,1-v*v)):1,m=y>C[1]?k:lerp(k,1,hang);
 return new T.Vector3(Math.sin(angle)*(R[0]*m+off),y,C[2]+Math.cos(angle)*(R[2]*m+off));
};
const outward=p=>new T.Vector3((p.x-C[0])/R[0],p.y>C[1]?(p.y-C[1])/R[1]:0,(p.z-C[2])/R[2]).normalize();

export function hairGeometry(index,{sex='female',far=false,color=0xffffff,back=null,headgear=null,hairFront=0,hairBack=0,fringeFit=null,frontAdjust=null,backAdjust=null,hairHeight=HAIR_DEFAULTS.hairHeight,hairWidth=HAIR_DEFAULTS.hairWidth,hairVertical=HAIR_DEFAULTS.hairVertical}={}){
 const preset=pick(STYLES,index,sex)||STYLES[0],front=pick(FRONT,hairFront,sex)||preset,style=pick(REAR,hairBack,sex)||preset,rgb=new T.Color(color).toArray(),b=builder(far,rgb);
 const fringe=SCULPT[front.id]||FRINGE_SCULPT[hairFront]||SCULPT.short;
 const crown=SCULPT[style.id]||REAR_SCULPT[hairBack]||SCULPT.short;
 const [clearEyes,frontWidth,frontLift]=fringe.front,[rearTip,rearLift,rearWidth]=crown.rear;
 const lowFront=crownFit(hairFront,STYLES.indexOf(preset),pick(FRONT,hairFront,sex)),lowRear=crownFit(hairBack,STYLES.indexOf(preset),pick(REAR,hairBack,sex));
 // Men wear the shorter cuts shorter still: how much higher the side locks and the back end.
 const visor=headgear==='leather-brim';
 const trim=sex==='male'&&style.male||{sides:0,back:[0,0]};
 let seed=index*97+13;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const steps=far?6:13;
 const taper=(w,from=.62)=>t=>w*(t<.3?lerp(.42,1,ease(t/.3)):t<from?1:Math.max(.02,1-((t-from)/(1-from))**1.7));
 // Painted light: darker roots and a ring of light round the head, as on the sheets.
 const paint=(bright=1)=>{const shine=.28+rand()*.12;return t=>bright*(.92+.13*smooth(t,.07,.44)-.14*smooth(t,.68,1)+.12*Math.exp(-(((t-shine)/.23)**2)))};
 let part=(style.part||0)*DEG;
 const grow=(from,to,tip,width,o={})=>{
  const hang=tip<C[1]?C[1]-tip:0,arc=.150,total=arc+hang,points=[],bright=.96+rand()*.07;
  const end=hang?Math.PI/2:Math.acos(Math.min(1,(tip-C[1])/R[1]));
  const segments=o.tipFlow?(far?5:10):steps;
  for(let i=0;i<=segments;i++){
   const t=i/segments,l=t*total;
   const phi=hang?Math.min(1,l/arc)*end:t*end,y=hang&&l>arc?C[1]-(l-arc):C[1]+R[1]*Math.cos(Math.max(.10,phi));
   const a=lerp(from,to,ease(t))*DEG+(o.wave||0)*Math.sin(t*8.4)*smooth(t,0,.46)+(o.bend||0)*Math.sin(Math.PI*t)*smooth(t,0,.31);
   const off=.004+(o.lift||0)*Math.sin(Math.PI*Math.min(1,t*1.15)**.8)+(o.flare||0)*t**3;
   const p=scalp(a,y,off,o.drape??1);
   if(part){const k=(1-Math.min(1,phi/(Math.PI/2)))*.030;p.x+=Math.sin(part)*k*1.4}
   if(o.tipFlow){
    // Sweep the ends sideways in layers rather than letting every lock hang
    // parallel. Offset only the loose end, leaving the root anchored.
    const free=smooth(t,.45,1),swing=Math.sin(a*2.4+.34)*Math.sin(t*7.2+.7);
    p.x+=o.tipFlow*free*(.44*swing+.56*Math.sin(a));
    p.z+=o.tipFlow*free*Math.cos(a)*.64;
   }
   points.push(p);
  }
  const w=taper(width*.5*1.15,o.blunt?.84:.48);
  b.tube(points,w,t=>Math.max(.0005,w(t)*(o.blunt?.29:.32)),outward,paint(bright));
 };
 let rearStart,rearEnd,frontStart,frontEnd;
 if(preset.portrait){
  ({rearStart,rearEnd,frontStart,frontEnd}=portraitHair(b,preset.id,{far,headgear,rgb}));
 }else{
 // The cap under the locks. A leather brim already covers this area.
 if(!visor){
  const [capSide,capBack]=style.cap||[1.71+trim.back[0],1.70];
  const sides=capSide+rearTip*.36,nape=capBack+rearTip*.84;
  const cols=far?20:36,rows=far?6:11,start=b.pos.length/3;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const a=i/cols*Math.PI*2,f=Math.abs(T.MathUtils.euclideanModulo(a+Math.PI,Math.PI*2)-Math.PI)/DEG;
   const az=T.MathUtils.euclideanModulo(a+Math.PI,Math.PI*2)-Math.PI;
   const brow=front.hairline?1.828+.014*Math.exp(-(((az/DEG-10)/31)**2))+.002*Math.sin(3*az):1.847+.006*Math.cos(2*az+(front.part||0)*DEG)+.0025*Math.sin(7*az),low=f<62?brow:lerp(brow,lerp(sides,nape,smooth(f,95,170)),smooth(f,62,92)),v=j/rows;
   const y=v<.6?C[1]+R[1]*Math.cos(v/.6*Math.acos((Math.max(low,C[1])-C[1])/R[1])):lerp(Math.max(low,C[1]),low,(v-.6)/.4);
   const p=scalp(a,y,0,.45);b.pos.push(p.x,p.y,p.z);b.uv.push(i/cols*6,v);
   const base=.73+.14*smooth(v,.02,.58)-.06*smooth(v,.84,1);
   b.shade.push(base*rgb[0],base*rgb[1],base*rgb[2]);
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=start+j*(cols+1)+i,d=a+cols+1;b.index.push(a,d,a+1,a+1,d,d+1)}
 }
 rearStart=b.pos.length/3;
 for(const row of visor?[]:style.back||[])for(let i=0;i<row.n;i++){
  const a=lerp(row.from,row.to,(i+.5+.15*Math.sin(i*2.37))/row.n),k=1-Math.abs(a-180)/90;
  const edge=smooth(k,-.09,.48),ridge=Math.sin(a*.069+.4);
  const [bend,layer]=crown.flow||[.008,.008];
  const tip=lerp(row.tip[0]+trim.back[0],row.tip[1]+trim.back[1],smooth(k,0,.9))+rearTip*(.71+.29*edge)+(row.jag||.003)*(.57*Math.sin(i*1.29)+.43*Math.sin(i*2.67))+(row.hang?layer*(.42+.40*ridge-.27*edge):0);
  const flare=(row.flare||0)*(row.hang?1:.88)+(row.hang?bend*(.36+ridge*.64):0);
  grow(a,a+(rand()-.5)*11+ridge*(row.hang?4:2),tip,row.width*rearWidth*(1+.11*Math.sin(i*1.7)),{...row,lift:(row.lift||0)*rearLift,flare,bend:.035*ridge,blunt:(row.jag||0)<.006,drape:row.hang?.94:.52});
 }
 rearEnd=b.pos.length/3;
 // Tapered raised crown locks; skipped under caps and enclosed armour.
 if(!headgear)for(const [angle,spread,height,width,sweep] of style.spikes||[]){
  const a=angle*DEG,tip=(angle+sweep)*DEG;
  const lo=scalp(a,1.887,.006,0),mid=scalp(a,1.933,.015,0);
  const [radius,peak]=crown.spike||[.90,.83];
  const uneven=1+.12*Math.sin(angle*.083);
  const end=new T.Vector3(Math.sin(tip)*(.031+spread*radius),1.930+height*peak*uneven,C[2]+Math.cos(tip)*(.035+spread*radius));
  const points=Array.from({length:far?5:10},(_,i)=>{
   const t=i/(far?4:9);return lo.clone().multiplyScalar((1-t)**2).addScaledVector(mid,2*t*(1-t)).addScaledVector(end,t*t);
  });
  const w=taper(width,.43);
  b.tube(points,w,t=>Math.max(.0006,w(t)*.56),outward,paint(.99));
 }
 // Front locks use their own part and trimming, independent of the rear shape.
 // Keep random strand highlights independent when parts are overridden.
 part=(front.part||0)*DEG;
 if(hairFront||hairBack)seed=(hairFront||index+33)*97+13;
 const frontTrim=sex==='male'?(front.male?.sides||0):0;
 frontStart=b.pos.length/3;
 for(const [from,to,tip,width,o] of front.front){
  if(visor&&Math.abs(to)>72)continue;
  const side=Math.abs(to)>64;
  const overEye=(1-smooth(Math.abs(to),48,74))*smooth(tip,1.648,1.754)*(1-smooth(tip,1.795,1.839));
  const coverage=1-Math.max(0,(fringe.cover||0)*Math.sign(to))*.76;
  const lift=clearEyes*overEye*coverage*(.38+.62*smooth(-hairHeight,0,40))*(visor?.72:1);
  const sideTrim=!visor&&side&&(front.id==='short'||front.id==='swept'||front.id==='cropped')?.012:0;
  const low=tip+lift+(side?frontTrim:0)+sideTrim;
  const widthFactor=frontWidth*(1+.072*Math.sin(to*.137+from*.054));
  grow(from,visor?T.MathUtils.clamp(to,-67,67):to,visor?Math.max(low,1.741):low,width*widthFactor,{blunt:!!fringe.blunt,...o,lift:(o?.lift||0)*frontLift,bend:.030*Math.sin((to+16)*.072)});
 }
 // Swept, divided front locks: cover the temples, not the centre of the forehead.
 for(const {path,width,count} of front.swept||[]){
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  for(let line=0;line<count;line++){
   const lateral=line/(count-1)-.5,last=1-(line%3)*.068,points=[];
   for(let j=0;j<=steps;j++){
    const t=j/steps,p=curve.getPoint(t*last);
    p.x+=lateral*width*lerp(.17,.99,Math.sin(Math.PI*t*.80));
    p.z+=.002+(.5-Math.abs(lateral))*.007*Math.sin(Math.PI*t);
    p.y+=lateral*.007*t+.009*smooth(t,.25,.90);
    if(visor){
     p.x*=.89;p.y=Math.max(1.736,p.y);
    }
    points.push(p);
   }
   const w=taper(width*.22,.48);
   b.tube(points,w,t=>Math.max(.0005,w(t)*.29),outward,paint(.87+rand()*.21));
  }
 }
 if(!headgear)for(const {path,width} of front.flyaways||[]){
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  const points=curve.getPoints(far?6:12),w=taper(width,.52);
  b.tube(points,w,t=>Math.max(.0004,w(t)*.45),outward,paint(.99));
 }
 frontEnd=b.pos.length/3;
 if(hairFront||hairBack)seed=(hairBack||index+33)*97+13;
 // Combed back along the head to a knot.
 if(style.pull&&!visor){
  const {knot,from,to,n,low,twin,forehead=1.876,tight=false}=style.pull;
  const unit=p=>new T.Vector3((p.x-C[0])/R[0],(p.y-C[1])/(p.y>C[1]?R[1]:LOW),(p.z-C[2])/R[2]).normalize();
  const crown=new T.Vector3(0,1,-.15).normalize();
  for(const side of twin?[1,-1]:[1]){
   const end=unit(new T.Vector3(knot[0]*side,knot[1],knot[2]));
   const strand=(p,w,h=0,over=false)=>{
    const a=unit(p),points=[],angle=a.angleTo(end);
    for(let i=0;i<=steps;i++){
     const t=i/steps,q=angle<.01?end.clone():a.clone().multiplyScalar(Math.sin((1-t)*angle)).addScaledVector(end,Math.sin(t*angle)).divideScalar(Math.sin(angle));
     // From the forehead over the crown, never across the face.
     if(over)q.copy(a).multiplyScalar((1-t)**2).addScaledVector(crown,2.4*t*(1-t)).addScaledVector(end,t*t).normalize();
     q.multiplyScalar(1.036+h*rearLift*Math.sin(Math.PI*t));
     points.push(new T.Vector3(q.x*R[0]+C[0],q.y*(q.y>0?R[1]:LOW)+C[1],q.z*R[2]+C[2]));
    }
    b.tube(points,t=>w*lerp(1,.48,ease(t))*lerp(.64,1,smooth(t,0,.23)),t=>w*.24*lerp(.28,1,smooth(t,0,.25)),outward,paint(.97+rand()*.07));
   };
   for(let i=0;i<n;i++){
    const a=lerp(from,to,(i+.5)/n),f=Math.min(a,360-a),y=lerp(tight?1.829:1.812,low,smooth(f,60,112))+(i%2?.004:-.003);
    strand(scalp(a*DEG*side,y,0,0),tight?.014:.0175,tight?.005:i%2?.016:.006);
   }
   for(let i=0;i<(twin?5:9);i++){ // from the forehead over the top
    const a=twin?lerp(4,52,i/4):lerp(-56,56,i/8);strand(scalp(a*DEG*side,twin?1.905:forehead,0,0),twin?.014:.018,.012,!twin);
   }
  }
 }
 const tie=new T.Color(TIE).toArray();
 const curveOf=(path,side)=>new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x*side,y,z)));
 const band=(curve,t,r)=>{
  const at=curve.getPointAt(t),d=curve.getTangentAt(t),points=[];
  const u=new T.Vector3(1,0,0).cross(d);if(u.lengthSq()<.01)u.set(0,0,1);u.normalize();const v=d.clone().cross(u);
  const m=far?6:12;for(let i=0;i<=m;i++){const a=i/m*Math.PI*2;points.push(at.clone().addScaledVector(u,Math.cos(a)*r).addScaledVector(v,Math.sin(a)*r))}
  const light=()=>1;light.tint=tie;
  b.tube(points,()=>.0075,()=>.005,p=>p.clone().sub(at).normalize(),light);
 };
 if(style.bun&&!headgear){
  const [x,y,z,r,vert=1,depth=1]=style.bun,center=new T.Vector3(x,y,z),m=far?8:18;
  // Overlap over one cohesive knot, rather than leaving a cavity under the strands.
  const shell=new T.SphereGeometry(1,far?8:14,far?5:8);
  const pp=shell.attributes.position,uu=shell.attributes.uv,start=b.pos.length/3;
  for(let i=0;i<pp.count;i++){
   b.pos.push(x+pp.getX(i)*r*.88,y+pp.getY(i)*r*.72*vert,z+pp.getZ(i)*r*.74*depth);
   b.uv.push(uu.getX(i),uu.getY(i));b.shade.push(rgb[0]*.82,rgb[1]*.82,rgb[2]*.82);
  }
  for(const i of shell.index.array)b.index.push(start+i);
  shell.dispose();
  // Overlapping arcs make a coiled bun rather than a second tail.
  for(let i=0;i<(far?8:14);i++){
   const points=[],phi=i*(Math.PI*2/(far?8:14));
   for(let j=0;j<=m;j++){const t=j/m,a=.17+Math.PI*t*.91;
    points.push(new T.Vector3(x+Math.cos(phi+t*.80)*r*Math.sin(a),y-r*.76*vert*Math.cos(a),z+Math.sin(phi+t*.80)*r*.85*depth*Math.sin(a)))}
   b.tube(points,t=>.011*(.6+.45*Math.sin(Math.PI*t)),()=>.006,p=>p.clone().sub(center).normalize(),paint(.91+rand()*.13));
  }
 }
 for(const tail of visor?[]:style.tails||[])for(const side of tail.mirror?[1,-1]:[1]){
  const curve=curveOf(tail.path,side),m=far?8:20;
  const coreSamples=Array.from({length:m+1},(_,j)=>curve.getPointAt(j/m));
  const core=taper(tail.spread*.86+tail.width*.31,.57);
  b.tube(coreSamples,core,t=>core(t)*.81,p=>new T.Vector3(p.x-tail.path[0][0]*side,0,p.z+.035).normalize(),paint(.90));
  for(let i=0;i<tail.n;i++){
   const a=i/tail.n*Math.PI*2,r=i%2?1:.72,last=1-(i%3)*.07,points=[];
   for(let j=0;j<=m;j++){
    const t=j/m*last,p=curve.getPointAt(t),k=tail.spread*r*lerp(.40,1,smooth(t,0,.3))*lerp(1,.35,smooth(t,.55,1));
    p.x+=Math.cos(a)*k;p.z+=Math.sin(a)*k*.8;p.y+=Math.sin(a)*k*.6*(1-smooth(t,.1,.35));points.push(p);
   }
   const w=taper(tail.width*.52,.57),paintIt=paint(.98+rand()*.08);
   b.tube(points,w,t=>Math.max(.0006,w(t)*.5),(p,t)=>{const c=curve.getPointAt(Math.min(1,t*last));return p.clone().sub(c).normalize()},(t,p)=>paintIt(t,p)*(1+.09*Math.exp(-(((t-.28)/.14)**2))));
  }
  band(curve,.03,.0165);
 }
 for(const braid of visor?[]:style.braids||[]){
  const curve=curveOf(braid.path,1),m=far?22:64,k=braid.width,thin=t=>lerp(1,.62,t);
  for(let i=0;i<3;i++){
   const points=[];
   for(let j=0;j<=m;j++){
    const t=j/m*.90,a=(t*braid.turns+i/3)*Math.PI*2,p=curve.getPointAt(t);
    const d=curve.getTangentAt(t),u=new T.Vector3(d.y,-d.x,0).normalize(),v=new T.Vector3().crossVectors(d,u).normalize();
    p.addScaledVector(u,Math.sin(a)*k*.66*thin(t)).addScaledVector(v,Math.cos(a)*k*.51*thin(t));points.push(p);
   }
   b.tube(points,t=>k*.62*thin(t)*lerp(.6,1,smooth(t,0,.08)),t=>k*.46*thin(t),()=>new T.Vector3(0,0,-1),t=>1+.12*Math.sin(t*braid.turns*Math.PI*4));
  }
  for(let i=0;i<5;i++){
   const a=i/5*Math.PI*2,at=curve.getPointAt(.90),points=[];
   for(let j=0;j<=6;j++){const t=j/6;points.push(new T.Vector3(at.x+Math.cos(a)*.012*Math.sin(Math.PI*Math.min(1,t+.12)),at.y-t*.075,at.z+Math.sin(a)*.010*Math.sin(Math.PI*Math.min(1,t+.12))))}
   b.tube(points,t=>.009*(1-t**2.2)+.0006,t=>.005*(1-t**2.2)+.0006,p=>p.clone().sub(at).setY(0).normalize(),t=>lerp(.9,1.15,t));
  }
  band(curve,.90,.0125);
 }
 }
 const sx=(hairWidth-100)/100,sy=(hairVertical-100)/100;
 const g=new T.BufferGeometry(),n=b.pos.length/3,sway=new Float32Array(n);
 // Leave the scalp layer and crown roots fixed. Blend along each lock instead of
 // moving its root away from the head; the long ends get the full adjustment.
 function adjust(i,tweak,fringe,y){
  const k=1-smooth(y,fringe?1.830:1.790,fringe?1.935:1.939);
  const at=i*3,scale=((tweak.size??100)/100-1)*k;
  const pivotZ=fringe?.057:-.065;
  b.pos[at]+=b.pos[at]*scale+(tweak.x??0)*.001*k;
  b.pos[at+1]+=(b.pos[at+1]-(fringe?1.901:1.867))*scale+(tweak.y??0)*.001*k;
  b.pos[at+2]+=(b.pos[at+2]-pivotZ)*scale+(tweak.z??0)*.001*k;
 }
 for(let i=0;i<n;i++){
  const y=b.pos[i*3+1],z=b.pos[i*3+2],s=style.sway;
  if(visor){
   // Keep only the fringe. Tuck the skull cap and its roots under the visor
   // so long styles never emerge at the ears, the neck or the back.
   const t=smooth(y,1.79,1.91);
   b.pos[i*3]*=1-.16*t;
   b.pos[i*3+2]=-.024+(z+.024)*(1-.26*t);
   b.pos[i*3+1]=Math.min(y,1.92);
  }
  if(visor||headgear==='cloth-band'){
   // Face textures sit a little further forward under these bands.
   b.pos[i*3+2]+=.016*smooth(z,.030,.088)*(1-smooth(y,1.829,1.875));
  }
  if(visor){
   // Keep the fitted fringe in front of the forehead below the brim, not inside the face.
   b.pos[i*3+2]+=.024*smooth(z,.035,.082)*smooth(y,1.778,1.82)*(1-smooth(y,1.852,1.890));
  }
  if(headgear==='cloth-band'){
   const under=smooth(y,1.80,1.92);
   b.pos[i*3]*=1-.24*under;
   b.pos[i*3+1]=y-.025*under;
   if(z<.008)b.pos[i*3+2]=-.024+(z+.024)*(1-.43*under);
  }
  if(headgear==='cloth-cap'){
   // Tuck the crown under the hat and let the fringe and lengths emerge.
   const under=smooth(y,1.816,1.906);
   b.pos[i*3]*=1-.12*under;
   b.pos[i*3+1]=Math.min(y,1.950);
   // Keep the short black bob's parting above the fitted forehead.
   const part=preset.id==='raven'?smooth(z,.015,.052):0;
   b.pos[i*3+2]=-.024+(z+.024)*(1-.14*under*(1-part));
  }
  if(headgear==='thunder-circlet'){
   // Keep the fringe below the brass band and the roots behind the ear plates.
   const side=smooth(Math.abs(b.pos[i*3]),.053,.100)*smooth(y,1.738,1.806)*(1-smooth(y,1.876,1.934));
   b.pos[i*3]*=1-.20*side*(1-smooth(-z,.065,.117));
   if(z>.038)b.pos[i*3+2]-=.014*smooth(z,.038,.100)*smooth(y,1.858,1.902)*(1-smooth(y,1.940,1.972));
  }
  if(headgear==='turtle-cap'){
   // The low shell covers the crown but leaves the chosen lengths free at the nape.
   const tuck=smooth(y,1.842,1.938);
   b.pos[i*3]*=1-.09*tuck;
   b.pos[i*3+1]-=.025*tuck;
   if(z<-.074)b.pos[i*3+2]+=.011*tuck;
  }
  if(headgear==='sea-dragon-circlet'){
   const tuck=smooth(Math.abs(b.pos[i*3]),.057,.104)*smooth(y,1.758,1.815)*(1-smooth(y,1.882,1.945));
   b.pos[i*3]*=1-.19*tuck*(1-smooth(-z,.071,.116));
  }
  if(fringeFit&&i>=frontStart&&i<frontEnd&&z>0){
   // Match the forehead/eyes of the selected face fit rather than the helm's height.
   // Blend the adjustment at the roots so it doesn't move the crown or rear pieces.
   const [dx,dy,dz,scale]=fringeFit,follow=smooth(z,.004,.052)*(1-smooth(y,1.817,1.928));
   const eyeY=1.769;
   b.pos[i*3]+=(dx+b.pos[i*3]*(scale-1))*follow;
   b.pos[i*3+1]+=(dy+.1*(scale-1)+(y-eyeY)*(scale-1))*follow;
   b.pos[i*3+2]+=(Math.min(.024,dz)+(z-.003)*(scale-1))*follow;
  }
  const isFront=i>=frontStart&&i<frontEnd;
  const isRear=(i>=rearStart&&i<rearEnd)||i>=frontEnd;
  const tuck=i<rearStart?lerp(+lowRear,+lowFront,smooth((z-C[2])/(Math.hypot(b.pos[i*3],z-C[2])||1),.22,.66)):+(isFront?lowFront:lowRear);
  if(tuck&&!preset.portrait){
   // Start the bob and subsequent cuts closer to the head. Move the crown
   // more than the eye-level fringe or long ends; existing adjusters stay additive.
   const at=i*3,yy=b.pos[at+1];
   const drop=tuck*(.004+.008*smooth(y,1.767,1.893))*smooth(y,1.60,1.738)*(headgear?.65:1);
   b.pos[at+1]-=drop;
   // The upper shell widens lower down. Keep the roots outside the forehead,
   // blending out before the very top to avoid a ring around the crown.
   if(yy>C[1]&&!headgear){
    const radial=t=>Math.sqrt(Math.max(0,1-(Math.max(0,t-C[1])/R[1])**2));
    const follow=Math.max(0,radial(yy-drop)-radial(yy))/Math.max(.65,radial(yy));
    const spread=1+follow*(1-smooth(y,1.908,1.947));
    b.pos[at]*=spread;
    b.pos[at+2]=C[2]+(b.pos[at+2]-C[2])*spread;
   }
  }
  const tweak=isFront?frontAdjust:isRear&&!visor?backAdjust:null;
  if(tweak)adjust(i,tweak,isFront,y);
  // This cut is combed close to the skull, without the volume of a short bob.
  if(!headgear&&(isFront?front.compact:style.compact)){
   const crown=smooth(y,1.824,1.914);
   b.pos[i*3]*=1-.055*crown;
   b.pos[i*3+1]-=.009*crown;
  }
  if(sx||sy){
   const keep=(headgear?1-.78*smooth(y,1.81,1.925):1);
   b.pos[i*3]*=1+sx*keep;
   b.pos[i*3+1]+=(b.pos[i*3+1]-C[1])*sy*keep;
  }
  if(hairHeight){
   // Move the entire hairstyle, including the cap/hairline and any bun. When
   // raising hair under a hat, taper the lift at the crown to avoid poking through.
   const height=hairHeight*.001,top=smooth(y,1.81,1.925);
   const guard=headgear&&height>0 ? 1-.87*top : 1;
   b.pos[i*3+1]+=height*guard;
   // Lowered roots follow the widening forehead instead of sinking into it.
   if(height<0)b.pos[i*3+2]-=height*.53*smooth(y,1.74,1.87)*smooth(z,.026,.075);
  }
  // Long hair stays outside the armour on the back. For edited locks, use their
  // new position; retain the original fit exactly if no custom adjustment exists.
  const ay=tweak||hairHeight||sy||tuck?b.pos[i*3+1]:y,az=tweak||hairHeight||tuck?b.pos[i*3+2]:z;
  if(back&&az<-.04&&ay<1.70){const depth=back(b.pos[i*3],ay);if(depth<0){
    const edge=depth-.040,over=az-edge;
    if(over>0)b.pos[i*3+2]=az+(edge+.034*over/(over+.05)-az)*smooth(1.70-ay,0,.06);
   }}
  if(s&&(!(hairBack||hairFront)||i<frontStart||i>=frontEnd)&&(s.front?b.pos[i*3]>.075:z<(style.tails?.[0].mirror?.02:-.06))&&(Math.abs(b.pos[i*3])>.105||!style.tails?.[0].mirror))
   sway[i]=1-smooth(y,s.range[1],s.range[0]);
 }
 if(style.tails&&!style.tails[0].mirror)for(let i=0;i<n;i++)if(b.pos[i*3+2]>-.168)sway[i]=0;
 g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
 g.setAttribute('color',new T.Float32BufferAttribute(b.shade,3));
 g.setIndex(b.index);g.computeVertexNormals();
 g.userData.sway=sway;
 return g;
}
export const hairEars=(index,back=0,sex='female')=>!!(pick(REAR,back,sex)||pick(STYLES,index,sex)||STYLES[0]).ears;
export const hairPhysics=(index,back=0,sex='female')=>(pick(REAR,back,sex)||pick(STYLES,index,sex)||STYLES[0]).sway?.physics;

let strands=null;
const materials=new Map();
let violetShade;
export function hairMaterial(color,style){
 if(!strands){
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,128,64);
  let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<34;i++){
   c.strokeStyle=`rgba(0,0,0,${.023+rand()*.106})`;c.lineWidth=.45+rand()*1.45;const x=rand()*128,d=(rand()-.5)*8;
   c.beginPath();c.moveTo(x,0);c.quadraticCurveTo(x+d,32,x,64);c.stroke();
  }
  strands=new T.CanvasTexture(canvas);strands.colorSpace=T.SRGBColorSpace;strands.wrapS=strands.wrapT=T.RepeatWrapping;strands.anisotropy=4;
 }
 if(STYLES[style]?.id==='violetBun'){
  if(!violetShade){
   const map=new T.TextureLoader().load(new URL('../../../img/3d/wardrobe/faces/violet-bun-shading.png',import.meta.url).href);
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
   violetShade=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.84,side:T.DoubleSide});
  }
  return violetShade;
 }
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,map:strands,vertexColors:true,roughness:.68,metalness:0,side:T.DoubleSide}));
 return materials.get(color);
}
