// Faceted DOKADON hunter: rigid tapered forms batched by equipment slot.
const box=(bone,size,at,color,rotation,shape)=>({bone,size,at,color,rotation,shape});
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
// Purpose-built silhouettes instead of identical bevelled boxes. Ring dimensions
// are local to each joint; existing bind matrices and equipment slots stay valid.
const sculpt=(bone,at,color,rings)=>({bone,at,color,rings,size:[1,1,1]});
const patch=(bone,color,points)=>({bone,at:[0,0,0],color,points,size:[1,1,1]});
const sweep=(bone,color,path)=>({bone,at:[0,0,0],color,path,size:[1,1,1]});
export function profileGeometry(T,rings){
 const section=[[-.52,-1],[.52,-1],[1,-.46],[1,.46],[.52,1],[-.52,1],[-1,.46],[-1,-.46]];
 const v=rings.map(([y,x,z,offset=0])=>section.map(([a,b])=>[a*x,y,b*z+offset]));
 const out=[],tri=(...p)=>p.forEach(q=>out.push(...q));
 for(let k=0;k<v.length-1;k++)for(let i=0;i<8;i++){const j=(i+1)%8;tri(v[k][i],v[k+1][i],v[k][j]);tri(v[k][j],v[k+1][i],v[k+1][j]);}
 const last=v.length-1;
 for(let i=0;i<8;i++){const j=(i+1)%8;tri([0,rings[0][0],rings[0][3]||0],v[0][i],v[0][j]);tri([0,rings[last][0],rings[last][3]||0],v[last][j],v[last][i]);}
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
function polygonGeometry(T,points){
 const out=[];for(let i=1;i<points.length-1;i++)out.push(...points[0],...points[i],...points[i+1]);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
}
// Curved, tapered plate with an elliptical faceted cross-section.
// rows are [center x,y,z, half width, half thickness], from root to tip.
function ribbonGeometry(T,rows,N=6){
 const v=[],out=[],tri=(...p)=>p.forEach(q=>out.push(...q));
 for(let k=0;k<rows.length;k++){
  const [x,y,z,w,d]=rows[k],prev=rows[Math.max(0,k-1)],next=rows[Math.min(rows.length-1,k+1)];
  const t=new T.Vector3(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]).normalize();
  const u=new T.Vector3(t.y,-t.x,0).normalize();if(u.lengthSq()<.01)u.set(1,0,0);
  const n=new T.Vector3().crossVectors(t,u).normalize(),p=new T.Vector3(x,y,z);
  v.push(Array.from({length:N},(_,i)=>p.clone().addScaledVector(u,Math.cos(i*2*Math.PI/N)*w).addScaledVector(n,Math.sin(i*2*Math.PI/N)*d).toArray()));
 }
 for(let k=0;k<v.length-1;k++)for(let i=0;i<N;i++){const j=(i+1)%N;tri(v[k][i],v[k][j],v[k+1][i]);tri(v[k][j],v[k+1][j],v[k+1][i]);}
 for(let i=0;i<N;i++){const j=(i+1)%N;tri(rows[0].slice(0,3),v[0][j],v[0][i]);tri(rows.at(-1).slice(0,3),v.at(-1)[i],v.at(-1)[j]);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
}
function partGeometry(T,p){
 if(p.ribbon)return ribbonGeometry(T,p.ribbon,p.sides||6);
 if(p.rings)return profileGeometry(T,p.rings);
 if(p.path)return hornGeometry(T,p.path,p.sides||8);
 if(p.points)return polygonGeometry(T,p.points);
 const [w,h,d]=p.size;
 if(p.shape==='joint')return new T.IcosahedronGeometry(1,0).scale(w/2,h/2,d/2);
 if(p.shape==='spike')return facetGeometry(T,p.size,{taper:.82,bevel:.10,roundness:.45,tip:true});
 if(p.shape==='flat'||Math.min(w,h,d)<.04)return new T.BoxGeometry(w,h,d);
 return facetGeometry(T,p.size,{taper:p.shape==='head'?.88:.78,bevel:p.shape==='head'?.16:.17,roundness:p.shape==='head'?.30:.34});
}
// Cosmetic selections are intentionally independent of equipment/progression saves.
export const APPEARANCE={
 face:[{name:'凛々しい',width:1,eye:.023,tilt:.008,jaw:1,sex:'retired'},{name:'優しい',width:.98,eye:.029,tilt:-.003,jaw:.91,sex:'retired'},{name:'クール',width:.94,eye:.019,tilt:.012,jaw:.86,sex:'retired'},{name:'精悍',width:1.07,eye:.021,tilt:.007,jaw:1.15,sex:'retired'},{name:'中性的',width:.94,eye:.032,tilt:0,jaw:.80,sex:'retired'},
  // The five above are no longer offered. From here on the faces come from pictures (face-pictures.js). New ones go at the end: saves and online play store the position.
  {name:'涼しげ',width:1,eye:.021,tilt:.008,jaw:1,sex:'male'},{name:'歴戦',width:1,eye:.018,tilt:.005,jaw:1,sex:'male'},{name:'熱血',width:1,eye:.019,tilt:.008,jaw:1,sex:'male'},
  {name:'鋭い眼',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'素朴',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'豪傑',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'妖しげ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'長老',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'赤い戦化粧',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'物静か',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'やんちゃ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'穏やか',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'白い紋様',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'朗らか',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'気品',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'可憐',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'素直',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'妖艶',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'おっとり',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'冷静',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'白い戦化粧',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'元気',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'憂い',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'赤い戦化粧',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'優しげ',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'目の傷',width:1,eye:.025,tilt:0,jaw:1,sex:'female'}],
 hair:[{name:'束感ショート'},{name:'流し前髪'},{name:'後ろ結び'},{name:'ロング'},{name:'短髪'},{name:'ボブ'}],
 hairColor:[{name:'黒',color:0x29252c},{name:'茶',color:0x65432f},{name:'銀',color:0xbfc8d4},{name:'金',color:0xd2ac64},{name:'赤',color:0x8c3d43},{name:'青',color:0x344b75},{name:'白',color:0xe5e0dc}],
 eyes:[{name:'茶',color:0x715039},{name:'青',color:0x4384b0},{name:'緑',color:0x548b68},{name:'金',color:0xb58b39},{name:'紫',color:0x8663a5},{name:'赤',color:0xa54b4c}],
 skin:[{name:'標準',color:0xe1b18a},{name:'明るい',color:0xf1cbb1},{name:'小麦',color:0xb97d55},{name:'褐色',color:0x88593f}]
};
export const APPEARANCE_KEY='dokadon3d_appearance_v1';
export function normalizeAppearance(value){
 const result={};for(const k of Object.keys(APPEARANCE)){const n=value?.[k];result[k]=Number.isInteger(n)&&n>=0&&n<APPEARANCE[k].length?n:0}return result;
}
export function readAppearance(){try{return normalizeAppearance(JSON.parse(localStorage.getItem(APPEARANCE_KEY)))}catch{return normalizeAppearance()}}
export function saveAppearance(value){const a=normalizeAppearance(value);localStorage.setItem(APPEARANCE_KEY,JSON.stringify(a));return a}
const shadeColor=(c,f)=>[16,8,0].reduce((n,shift)=>n|(Math.min(255,Math.round(((c>>shift)&255)*f))<<shift),0);
// Masked hunters: no exposed face geometry, even without equipped head armor.
function headBlocks(a){
 const hood=APPEARANCE.hairColor[a.hairColor].color,accent=APPEARANCE.eyes[a.eyes].color;
 const b=[
 sculpt('head',[0,0,0],0x252932,[[-.036,.079,.096,.019],[.025,.124,.124,.013],[.109,.168,.151,.001],[.211,.176,.155,-.008],[.291,.148,.137,-.019],[.345,.087,.085,-.028],[.367,.025,.035,-.03]]),
 sculpt('head',[0,0,-.026],hood,[[.098,.155,.119],[.204,.183,.148],[.287,.164,.146],[.345,.098,.097],[.369,.026,.033]]),
 sculpt('head',[0,0,0],0x424751,[[-.029,.080,.093,.045],[.035,.132,.117,.038],[.115,.163,.131,.036],[.182,.159,.133,.023],[.213,.117,.117,.018]]),
 // Opaque dark visor with narrow coloured inlays, not exposed human eyes.
 patch('head',0x171c25,[[-.123,.129,.170],[0,.114,.182],[.123,.129,.170],[.108,.161,.171],[0,.149,.184],[-.108,.161,.171]]),
 patch('head',accent,[[-.108,.136,.176],[-.018,.121,.185],[-.018,.130,.187],[-.105,.146,.177]]),
 patch('head',accent,[[.018,.121,.185],[.108,.136,.176],[.105,.146,.177],[.018,.130,.187]]),
 patch('head',0x646974,[[-.035,.028,.162],[.035,.028,.162],[.065,.093,.174],[0,.107,.182],[-.065,.093,.174]])
 ];
 return b;
}
function boneArmorSlot(bone){
 if(bone==='head')return 'head';
 if(bone==='hips')return 'waist';
 if(/^(uArm|fArm|hand)/.test(bone))return 'arm';
 if(/^(thigh|shin|foot)/.test(bone))return 'leg';
 return 'body';
}
export function baseBlocks(appearance,outfit={}){
 const a=normalizeAppearance(appearance);
 const ink=0x202a31,cloth=0x303e47,blue=0x41515a,leather=0x49382e,skin=0x30343d;
 const b=[
 sculpt('hips',[0,0,0],ink,[[-.115,.125,.101],[-.07,.177,.134],[.065,.17,.139],[.10,.143,.12]]),
 sculpt('hips',[0,.066,0],leather,[[-.04,.177,.142],[.034,.177,.143]]),
 box('hips',[.082,.065,.028],[0,.064,.149],0xb18d55,undefined,'flat'),
 sculpt('spine',[0,0,0],cloth,[[-.035,.145,.116],[.09,.145,.123],[.245,.189,.148]]),
 sculpt('chest',[0,0,0],cloth,[[-.035,.154,.125],[.09,.193,.152],[.205,.205,.142],[.282,.125,.105],[.32,.083,.076]]),
 patch('chest',blue,[[-.177,.175,.153],[.017,-.005,.155],[.045,.021,.157],[-.09,.258,.129]]),
 patch('chest',0xb09371,[[-.146,.238,.142],[.087,.003,.16],[.104,.021,.16],[-.128,.26,.13]]),
 sculpt('neck',[0,0,0],skin,[[-.065,.074,.072],[.069,.068,.066]]),
 ...headBlocks(a)
 ];
 for(const side of ['L','R']){
  b.push(sculpt('uArm'+side,[0,0,0],cloth,[[-.278,.057,.060],[-.19,.071,.073],[-.065,.090,.085],[.018,.069,.071]]),
   box('fArm'+side,[.123,.123,.123],[0,0,0],ink,undefined,'joint'),
   sculpt('fArm'+side,[0,0,0],ink,[[-.29,.048,.055],[-.205,.058,.062],[-.086,.073,.079],[-.02,.06,.066]]),
   sculpt('fArm'+side,[0,0,0],blue,[[-.266,.062,.066],[-.224,.064,.068]]),
   sculpt('hand'+side,[0,0,0],leather,[[-.139,.041,.046],[-.104,.063,.059],[-.042,.062,.06],[.014,.05,.053]]),
   sculpt('thigh'+side,[0,0,0],ink,[[-.388,.077,.080],[-.24,.096,.102],[-.07,.113,.108],[.027,.10,.096]]),
   box('shin'+side,[.154,.154,.154],[0,0,0],ink,undefined,'joint'),
   sculpt('shin'+side,[0,0,0],cloth,[[-.42,.071,.074],[-.25,.075,.084],[-.10,.096,.098],[-.02,.075,.079]]),
   sculpt('shin'+side,[0,0,0],leather,[[-.405,.080,.085],[-.298,.086,.09],[-.27,.079,.084]]),
   sculpt('foot'+side,[0,0,0],leather,[[-.112,.087,.142,.043],[-.069,.096,.147,.046],[.002,.081,.098,.015],[.032,.069,.073,0]]),
   sculpt('foot'+side,[0,0,0],ink,[[-.119,.086,.14,.044],[-.098,.095,.148,.044]]));
 }
 // Keep the rabbit suit opaque at moving joints, including mixed equipment.
 if(outfit.body==='forest_rabbit'){
  b.push(sculpt('spine',[0,0,0],cloth,[[-.075,.137,.119],[.055,.142,.128],[.205,.170,.146],[.278,.158,.133]]),
   sculpt('neck',[0,0,0],cloth,[[-.105,.083,.084],[-.035,.081,.081],[.075,.072,.072]]));
 }
 if(outfit.arm==='forest_rabbit')for(const side of ['L','R']){
  b.push(sculpt('uArm'+side,[0,0,0],cloth,[[-.083,.083,.086],[.005,.104,.105],[.074,.077,.078]]),
   sculpt('fArm'+side,[0,0,0],ink,[[-.085,.070,.074],[0,.087,.090],[.062,.066,.070]]),
   sculpt('hand'+side,[0,0,0],leather,[[-.045,.055,.057],[.018,.061,.064],[.053,.053,.055]]));
 }
 return b.map(p=>{
  const slot=boneArmorSlot(p.bone);
  return outfit[slot]==='forest_rabbit'?{...p,fit:'moonblossom',...(slot==='head'?{}:{color:0x392b36})}:p;
 });
}
const BULL={hide:0x584032,dark:0x282c30,iron:0x575b5d,edge:0xb0a18a,bone:0xd9c39d,red:0x923b32,gold:0xb88a4c};
function bullArmor(slot){
 const c=BULL,b=[],add=(...p)=>b.push(box(...p)),P=(...p)=>b.push(sculpt(...p)),H=(...p)=>b.push(sweep(...p)),D=(...p)=>b.push(patch(...p));
 const rivet=(bone,x,y,z)=>add(bone,[.034,.034,.025],[x,y,z],c.gold,undefined,'joint');
 if(slot==='head'){
  P('head',[0,0,0],c.iron,[[.17,.204,.182,-.018],[.258,.216,.19,-.02],[.335,.179,.165,-.025],[.388,.112,.103,-.022],[.407,.038,.052,-.016]]);
  P('head',[0,0,0],c.dark,[[.202,.212,.194,-.018],[.248,.215,.192,-.017]]);
  for(const side of [-1,1]){
   // Long curved horns, rooted into iron sockets, not floating spikes.
   add('head',[.145,.14,.15],[side*.18,.28,-.018],c.dark,undefined,'joint');
   H('head',c.bone,[[side*.164,.284,-.015,.069],[side*.24,.32,-.012,.06],[side*.315,.365,.005,.043],[side*.35,.445,.028,.022],[side*.336,.498,.048,.003]]);
   H('head',c.edge,[[side*.164,.284,-.015,.071],[side*.213,.307,-.014,.066],[side*.239,.319,-.012,.061]]);
   for(let i=0;i<3;i++)add('head',[.075,.075,.30-i*.025],[side*(.179+i*.008),.135-i*.06,-.045],i%2?c.iron:c.hide,[0,0,side*.13]);
   rivet('head',side*.13,.225,.184);
  }
  D('head',c.edge,[[-.155,.22,.186],[.155,.22,.186],[.112,.252,.186],[0,.276,.194],[-.112,.252,.186]]);
  D('head',c.gold,[[-.037,.25,.20],[0,.223,.201],[.037,.25,.20],[0,.31,.183]]);
  // Lower half-mask: open eyes under a fierce angular brow.
  P('head',[0,0,0],c.dark,[[-.018,.075,.095,.048],[.027,.124,.124,.043],[.081,.155,.125,.052],[.104,.149,.108,.051]]);
  D('head',c.iron,[[-.11,.063,.181],[0,.015,.191],[.11,.063,.181],[.07,.093,.183],[-.07,.093,.183]]);
  D('head',c.red,[[-.016,.045,.194],[.016,.045,.194],[.011,.08,.194],[-.011,.08,.194]]);
 }else if(slot==='body'){
  P('chest',[0,0,0],c.hide,[[-.055,.173,.145],[.095,.218,.172],[.21,.224,.163],[.27,.152,.13]]);
  P('chest',[0,.06,.03],c.iron,[[-.06,.177,.152],[.03,.211,.165],[.13,.199,.15],[.20,.112,.107]]);
  P('spine',[0,0,0],c.dark,[[-.055,.168,.143],[.12,.172,.143],[.237,.192,.145]]);
  for(let i=0;i<3;i++){
   const y=.035+i*.061;
   D('chest',i===2?c.edge:c.dark,[[-.17,y,.195],[0,y-.03,.208],[.17,y,.195],[.165,y+.027,.198],[0,y+.004,.211],[-.165,y+.027,.198]]);
  }
  for(const side of [-1,1]){
   // Layered shoulder shells with leather edging and a small ivory spur.
   for(let i=0;i<3;i++)add('chest',[.175-i*.013,.12,.295-i*.035],[side*(.233+i*.014),.233-i*.062,-.012],i===0?c.iron:c.hide,[0,0,-side*.32]);
   H('chest',c.bone,[[side*.222,.246,-.018,.049],[side*.29,.294,-.016,.032],[side*.328,.35,-.009,.004]]);
   rivet('chest',side*.139,.182,.199);
  }
  D('chest',c.red,[[-.031,.152,.208],[0,.113,.214],[.031,.152,.208],[0,.20,.203]]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   const u='uArm'+side,f='fArm'+side;
   P(u,[0,0,0],c.hide,[[-.21,.078,.083],[-.10,.096,.098],[-.025,.091,.091]]);
   P(f,[0,0,0],c.iron,[[-.278,.068,.075],[-.213,.085,.094],[-.09,.103,.106],[-.035,.082,.087]]);
   P(f,[0,0,0],c.dark,[[-.276,.078,.084],[-.237,.086,.095]]);
   P(f,[0,0,0],c.edge,[[-.27,.081,.087],[-.253,.086,.091]]);
   D(f,c.bone,[[-.049,-.18,.102],[0,-.224,.104],[.049,-.18,.102],[.034,-.096,.112],[-.034,-.096,.112]]);
   rivet(f,0,-.112,.123);
  }
 }else if(slot==='waist'){
  P('hips',[0,.057,0],c.dark,[[-.065,.199,.162],[.035,.203,.161]]);
  add('hips',[.11,.092,.045],[0,.063,.171],c.gold);
  add('hips',[.041,.042,.047],[0,.063,.19],c.red,undefined,'joint');
  for(const side of [-1,1]){
   for(let i=0;i<3;i++){
    add('hips',[.151-i*.012,.105,.065],[side*.116,-.066-i*.068,.166+i*.015],i%2?c.iron:c.hide,[.13,0,side*.11]);
    rivet('hips',side*.118,-.05-i*.068,.211+i*.015);
   }
   for(let i=0;i<2;i++)add('hips',[.083,.14,.25],[side*(.199+i*.013),-.063-i*.102,-.016],c.hide,[0,0,side*.18]);
  }
  D('hips',c.red,[[-.07,-.016,.162],[-.048,-.22,.204],[0,-.257,.211],[.048,-.22,.204],[.07,-.016,.162]]);
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   const thigh='thigh'+side,shin='shin'+side,foot='foot'+side;
   P(thigh,[0,0,0],c.hide,[[-.29,.091,.103],[-.08,.122,.115],[.014,.11,.105]]);
   P(shin,[0,0,0],c.iron,[[-.398,.087,.093],[-.235,.105,.112],[-.095,.115,.123],[-.03,.09,.098]]);
   add(shin,[.19,.13,.115],[0,-.027,.093],c.dark,undefined,'joint');
   D(shin,c.bone,[[-.055,-.18,.119],[0,-.29,.116],[.055,-.18,.119],[.048,-.105,.129],[-.048,-.105,.129]]);
   P(shin,[0,0,0],c.edge,[[-.376,.093,.10],[-.35,.099,.108]]);
   P(foot,[0,0,0],c.hide,[[-.109,.103,.16,.045],[-.046,.112,.162,.045],[.014,.092,.108,.016]]);
   P(foot,[0,0,0],c.iron,[[-.094,.103,.112,.105],[-.042,.103,.113,.104],[.006,.072,.065,.094]]);
  }
 }
 return b;
}
// Bespoke fantasy armor: boar is a fur-and-tusk berserker, rhino a heavy
// plated guardian. All pieces use the shared game skeleton and vertex colors.
function boarArmor(slot){
 const fur=0x49312d,leather=0x76473a,iron=0x4a4140,trim=0xb67748,bone=0xe0c4a0,red=0x9a3537,dark=0x2d2528;
 const b=[],P=(...p)=>b.push(sculpt(...p)),H=(...p)=>b.push(sweep(...p)),A=(...p)=>b.push(box(...p));
 const D=(joint,color,points)=>{const a=points.reduce((n,p,i)=>n+p[0]*points[(i+1)%points.length][1]-p[1]*points[(i+1)%points.length][0],0);b.push(patch(joint,color,a<0?[...points].reverse():points))};
 const stud=(j,x,y,z)=>A(j,[.034,.034,.028],[x,y,z],trim,undefined,'joint');
 if(slot==='head'){
  P('head',[0,0,0],fur,[[.10,.174,.168,-.035],[.20,.216,.191,-.032],[.32,.20,.18,-.038],[.402,.114,.10,-.033],[.432,.035,.049,-.028]]);
  P('head',[0,0,0],iron,[[.196,.193,.191,.006],[.249,.211,.204,-.001],[.30,.167,.162,-.009]]);
  P('head',[0,0,0],dark,[[-.016,.090,.096,.055],[.035,.14,.137,.057],[.094,.165,.126,.06],[.116,.131,.109,.046]]);
  // A protruding boar snout, two swept upward tusks and an open eye slit.
  P('head',[0,.038,.154],leather,[[-.036,.083,.064],[.016,.105,.081,.012],[.052,.068,.063]]);
  for(const sign of [-1,1]){
   H('head',bone,[[sign*.126,.018,.174,.049],[sign*.192,.037,.194,.047],[sign*.244,.102,.207,.033],[sign*.259,.185,.182,.017],[sign*.239,.23,.166,.003]]);
   A('head',[.101,.16,.102],[sign*.171,.337,-.035],leather,[0,0,-sign*.35],'spike');
   A('head',[.034,.067,.05],[sign*.19,.348,.009],trim,[0,0,-sign*.35]);
   D('head',trim,[[sign*.035,.235,.212],[sign*.168,.205,.183],[sign*.148,.231,.19],[sign*.06,.269,.20]]);
   A('head',[.038,.025,.018],[sign*.044,.057,.247],dark,undefined,'flat');
   stud('head',sign*.14,.237,.192);
  }
  for(let i=0;i<4;i++)H('head',i%2?leather:fur,[[0,.305+i*.023,-.09-i*.016,.056],[0,.397+i*.009,-.10-i*.02,.034],[0,.441-i*.003,-.14-i*.022,.004]]);
 }else if(slot==='body'){
  P('chest',[0,0,0],fur,[[-.055,.177,.145],[.09,.226,.174],[.21,.239,.16],[.292,.128,.115]]);
  P('spine',[0,0,0],leather,[[-.045,.16,.14],[.12,.175,.146],[.23,.19,.15]]);
  // Fur mantle with uneven tufts and asymmetric scavenged iron plates.
  for(const sign of [-1,1]){
   P('chest',[sign*.222,.20,-.015],fur,[[-.07,.078,.112],[.01,.115,.151],[.087,.098,.12],[.122,.039,.072]]);
   for(let i=0;i<4;i++)H('chest',i%2?leather:fur,[[sign*(.18+i*.033),.245-i*.017,-.09+i*.051,.049],[sign*(.22+i*.032),.19-i*.022,-.08+i*.05,.035],[sign*(.25+i*.029),.12-i*.019,-.065+i*.05,.004]]);
   P('chest',[sign*.092,.099,.093],iron,[[-.074,.078,.073],[.016,.104,.089],[.098,.09,.078],[.125,.048,.057]]);
   D('chest',trim,[[sign*.026,.05,.187],[sign*.168,.075,.176],[sign*.175,.102,.178],[sign*.045,.078,.194]]);
   stud('chest',sign*.14,.16,.181);
  }
  D('chest',red,[[-.171,.206,.177],[-.132,.228,.17],[.14,-.01,.184],[.098,-.026,.18]]);
  H('chest',bone,[[0,.239,.16,.029],[.02,.188,.203,.026],[.015,.142,.208,.005]]);
  for(let i=0;i<2;i++)P('spine',[0,.036+i*.082,0],iron,[[-.037,.171,.148],[.029,.178,.154]]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   const u='uArm'+side,f='fArm'+side;
   P(u,[0,0,0],fur,[[-.24,.072,.079],[-.12,.105,.107],[-.025,.094,.095]]);
   P(f,[0,0,0],leather,[[-.28,.071,.079],[-.17,.091,.096],[-.035,.085,.091]]);
   P(f,[0,-.14,.056],iron,[[-.107,.075,.049],[.034,.102,.066],[.095,.069,.045]]);
   H(f,bone,[[0,-.09,.11,.038],[0,-.15,.15,.027],[0,-.24,.133,.005]]);
   for(const y of [-.255,-.066]){P(f,[0,y,0],trim,[[-.018,.09,.098],[.018,.093,.101]]);stud(f,0,y,.105)}
  }
 }else if(slot==='waist'){
  P('hips',[0,.06,0],dark,[[-.06,.19,.153],[.045,.204,.166]]);
  A('hips',[.104,.094,.045],[0,.065,.177],trim);
  A('hips',[.048,.046,.038],[0,.065,.203],red,undefined,'joint');
  for(const sign of [-1,1]){
   P('hips',[sign*.135,-.072,.087],fur,[[-.16,.045,.058],[-.08,.092,.087],[.032,.089,.09],[.07,.069,.065]]);
   for(let i=0;i<2;i++)A('hips',[.13,.106,.048],[sign*.13,-.045-i*.09,.168+i*.017],iron,[.15,0,sign*.18]);
   H('hips',bone,[[sign*.194,-.016,.10,.037],[sign*.218,-.112,.133,.026],[sign*.203,-.20,.162,.004]]);
  }
  D('hips',red,[[-.062,-.015,.177],[.062,-.015,.177],[.045,-.20,.214],[0,-.259,.225],[-.045,-.20,.214]]);
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   const t='thigh'+side,j='shin'+side,f='foot'+side;
   P(t,[0,0,0],fur,[[-.305,.09,.094],[-.17,.111,.111],[-.025,.123,.119]]);
   P(j,[0,0,0],leather,[[-.406,.087,.092],[-.26,.096,.104],[-.08,.112,.119],[-.026,.09,.091]]);
   P(j,[0,-.15,.062],iron,[[-.16,.065,.053],[-.07,.087,.073],[.07,.101,.076],[.14,.061,.046]]);
   H(j,bone,[[0,-.023,.134,.044],[0,-.085,.181,.027],[0,-.15,.172,.004]]);
   P(j,[0,-.35,0],trim,[[-.024,.093,.101],[.022,.098,.106]]);
   P(f,[0,0,0],dark,[[-.112,.105,.157,.044],[-.047,.111,.16,.044],[.025,.083,.104,.012]]);
   P(f,[0,0,0],iron,[[-.101,.103,.102,.113],[-.035,.107,.102,.109],[.01,.065,.071,.083]]);
  }
 }
 return b;
}
function rhinoArmor(slot){
 const shell=0x566575,steel=0x8796a3,edge=0xc5d4d7,shadow=0x303946,leather=0x414048,ivory=0xb8b1a2,teal=0x3f9298;
 const b=[],P=(...p)=>b.push(sculpt(...p)),H=(...p)=>b.push(sweep(...p)),A=(...p)=>b.push(box(...p));
 const D=(joint,color,points)=>{const a=points.reduce((n,p,i)=>n+p[0]*points[(i+1)%points.length][1]-p[1]*points[(i+1)%points.length][0],0);b.push(patch(joint,color,a<0?[...points].reverse():points))};
 const bolt=(j,x,y,z)=>A(j,[.035,.035,.030],[x,y,z],edge,undefined,'joint');
 if(slot==='head'){
  P('head',[0,0,0],shadow,[[.04,.149,.148,-.012],[.152,.197,.183,-.014],[.261,.222,.196,-.021],[.36,.178,.159,-.032],[.425,.083,.086,-.035]]);
  P('head',[0,0,0],shell,[[.202,.214,.197,-.012],[.277,.226,.201,-.021],[.352,.187,.167,-.029],[.411,.091,.097,-.03]]);
  P('head',[0,0,0],steel,[[.19,.113,.101,.112],[.245,.138,.108,.11],[.292,.095,.092,.108]]);
  // A single, forward sweeping rhinoceros horn: no bull-style side horns.
  H('head',ivory,[[0,.243,.191,.085],[0,.286,.269,.066],[0,.357,.309,.048],[0,.445,.314,.026],[0,.511,.287,.004]]);
  H('head',shadow,[[0,.243,.191,.087],[0,.266,.233,.078],[0,.286,.266,.068]]);
  for(const sign of [-1,1]){
   P('head',[sign*.156,.087,.025],steel,[[-.092,.044,.101],[-.025,.06,.145],[.099,.058,.141],[.134,.047,.104]]);
   D('head',edge,[[sign*.027,.221,.223],[sign*.164,.202,.179],[sign*.171,.231,.176],[sign*.052,.25,.222]]);
   bolt('head',sign*.152,.203,.188);
  }
  P('head',[0,0,0],shadow,[[-.016,.085,.098,.052],[.035,.137,.124,.055],[.089,.163,.129,.049],[.112,.133,.114,.045]]);
  D('head',steel,[[-.135,.091,.184],[-.098,.022,.184],[0,-.01,.167],[.098,.022,.184],[.135,.091,.184],[0,.066,.201]]);
  for(let i=-1;i<=1;i++)A('head',[.014,.044,.012],[i*.035,.051,.204],shadow,undefined,'flat');
 }else if(slot==='body'){
  P('chest',[0,0,0],shadow,[[-.06,.179,.151],[.10,.226,.18],[.21,.239,.17],[.283,.142,.12]]);
  P('chest',[0,.025,.027],shell,[[-.06,.181,.161],[.049,.22,.176],[.145,.217,.163],[.226,.119,.104]]);
  P('spine',[0,0,0],leather,[[-.055,.17,.142],[.13,.18,.149],[.24,.191,.15]]);
  // Broad plated carapace, split breastplate and heavy pauldrons.
  for(const sign of [-1,1]){
   P('chest',[sign*.105,.106,.072],steel,[[-.064,.072,.092],[.02,.11,.116],[.098,.099,.092],[.143,.059,.071]]);
   D('chest',edge,[[sign*.029,.164,.205],[sign*.172,.17,.184],[sign*.184,.193,.179],[sign*.042,.192,.20]]);
   for(let i=0;i<3;i++)P('chest',[sign*(.235+i*.019),.231-i*.075,-.011],i===0?steel:shell,[[-.06,.073,.145-i*.017],[-.006,.107,.169-i*.018],[.067,.083,.139-i*.018]]);
   bolt('chest',sign*.22,.24,.15);
  }
  for(let i=0;i<3;i++)P('spine',[0,.035+i*.065,.006],i===2?steel:shell,[[-.035,.177,.152],[.026,.187,.16]]);
  D('chest',teal,[[-.035,.128,.208],[0,.086,.22],[.035,.128,.208],[0,.186,.206]]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   const u='uArm'+side,f='fArm'+side;
   P(u,[0,0,0],shell,[[-.244,.085,.088],[-.13,.105,.109],[-.018,.098,.103]]);
   P(f,[0,0,0],shadow,[[-.281,.075,.079],[-.15,.099,.101],[-.022,.088,.096]]);
   P(f,[0,0,0],steel,[[-.268,.08,.091],[-.175,.111,.12],[-.065,.117,.128],[-.031,.079,.088]]);
   P(f,[0,-.262,0],edge,[[-.018,.089,.097],[.018,.097,.105]]);
   D(f,shell,[[-.074,-.082,.12],[0,-.228,.126],[.074,-.082,.12],[0,-.04,.126]]);
   H(f,ivory,[[0,-.07,.115,.039],[0,-.11,.164,.027],[0,-.19,.181,.006]]);
   bolt(f,0,-.237,.111);
  }
 }else if(slot==='waist'){
  P('hips',[0,.052,0],shell,[[-.066,.198,.159],[.045,.209,.17]]);
  A('hips',[.117,.093,.05],[0,.06,.179],steel);
  A('hips',[.044,.044,.044],[0,.06,.21],teal,undefined,'joint');
  for(const sign of [-1,1]){
   for(let i=0;i<3;i++)P('hips',[sign*(.112+i*.014),-.056-i*.075,.142+i*.01],i%2?steel:shell,[[-.058,.062,.047],[.015,.084,.063],[.045,.065,.047]]);
   P('hips',[sign*.193,-.079,-.006],steel,[[-.145,.058,.117],[-.065,.085,.144],[.048,.071,.133]]);
   bolt('hips',sign*.119,-.045,.212);
  }
  P('hips',[0,-.092,.155],shadow,[[-.145,.052,.036],[-.035,.072,.051],[.075,.057,.044]]);
  D('hips',edge,[[-.057,-.03,.211],[.057,-.03,.211],[.04,-.17,.217],[0,-.219,.213],[-.04,-.17,.217]]);
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   const t='thigh'+side,j='shin'+side,f='foot'+side;
   P(t,[0,0,0],shell,[[-.326,.089,.092],[-.19,.115,.116],[-.03,.128,.12]]);
   P(j,[0,0,0],shadow,[[-.408,.09,.098],[-.23,.112,.118],[-.055,.125,.128]]);
   P(j,[0,0,0],steel,[[-.382,.095,.10],[-.26,.119,.128],[-.09,.129,.142],[-.026,.095,.105]]);
   P(j,[0,-.016,.099],shell,[[-.083,.073,.055],[.012,.114,.077],[.06,.077,.057]]);
   D(j,edge,[[-.071,-.124,.143],[0,-.315,.127],[.071,-.124,.143],[0,-.077,.15]]);
   bolt(j,0,-.091,.157);
   P(f,[0,0,0],shadow,[[-.112,.11,.165,.045],[-.051,.116,.171,.045],[.016,.091,.112,.018]]);
   P(f,[0,0,0],steel,[[-.099,.112,.113,.113],[-.042,.113,.116,.108],[.019,.081,.074,.085]]);
  }
 }
 return b;
}
// Closed visors sit in front of the common hood; the underlying face is
// already absent, so even gaps between plates never reveal a human face.
function closedVisor(set,color){
 const palettes={bull:[0x575b5d,0xb0a18a,0x923b32],boar:[0x4a4140,0xb67748,0x9a3537],rhino:[0x8796a3,0xc5d4d7,0x3f9298],wolf:[0x64737d,0xc5d0d3,0x8ba8ce],stag_beetle:[0x4a3430,0xa96c42,0xd8a56b],forest_rabbit:[0x9b8d7c,0xe3d6bf,0xad8b63],swamp_frog:[0x577a4c,0xd0b25b,0x95cb6a],hydra:[0x3b786b,0x90bda1,0x91d1ac],venom_king:[0x554168,0xa78bcb,0xc6a6eb],turtle:[0x587052,0xc3a56a,0xbfc77d],thunder_eel:[0x3b678a,0xf2cb61,0xffda78],sea_dragon:[0x366987,0x95d1db,0x9fe3f0],centipede:[0x6d526c,0xd6a4d8,0xe1a3d8],crystal_king:[0x475a78,0x94d8e6,0x9ee9ff],mole:[0x6b5546,0xc2b298,0xe4c59a],felgnas:[0x38343a,0xc16f4b,0xf08a4d],crimson_serpent:[0x903a39,0xe2a267,0xffa56b],volcano_dragon:[0x9a4830,0xe5a04d,0xffbc68],frost_wyvern:[0x759eb6,0xccecf3,0xccf9ff]};
 const [plate,edge,accent]=palettes[set]||[color,0xc0b6a4,0xc9ae80];
 const b=[],P=(...a)=>b.push(sculpt('head',...a)),D=(c,points)=>{const area=points.reduce((n,p,i)=>n+p[0]*points[(i+1)%points.length][1]-p[1]*points[(i+1)%points.length][0],0);b.push(patch('head',c,area<0?[...points].reverse():points))};
 // The existing tusks and horns remain in place. Fit the front plate around
 // their roots rather than replacing the unique helmet silhouettes.
 const z=set==='boar'?.230:set==='rhino'?.218:.202;
 const narrow=set==='wolf'||set==='forest_rabbit',w=narrow?.144:.168;
 P([0,0,0],plate,[[-.028,.083,.090,z-.10],[.028,.127,.118,z-.10],[.109,w,.129,z-.109],[.185,w,.119,z-.095],[.226,.113,.084,z-.085]]);
 D(0x171b23,[[-w*.78,.125,z+.016],[0,.109,z+.032],[w*.78,.125,z+.016],[w*.68,.162,z+.023],[0,.150,z+.035],[-w*.68,.162,z+.023]]);
 for(const sign of [-1,1]){
  D(accent,[[sign*.018,.121,z+.036],[sign*w*.69,.137,z+.026],[sign*w*.66,.146,z+.027],[sign*.018,.131,z+.037]]);
  D(edge,[[sign*.019,.178,z+.032],[sign*w*.78,.174,z+.017],[sign*w*.72,.191,z+.011],[sign*.027,.194,z+.023]]);
 }
 if(set==='rhino')for(let i=-1;i<=1;i++)b.push(box('head',[.013,.040,.013],[i*.034,.068,z+.034],0x303946,undefined,'flat'));
 else if(set!=='boar')D(edge,[[-.044,.036,z+.019],[0,.018,z+.026],[.044,.036,z+.019],[.033,.087,z+.033],[0,.099,z+.038],[-.033,.087,z+.033]]);
 return b;
}
// Distinct adult fantasy light-armor designs; no body/rig or gameplay changes.
// A ribbon is a closed, shallow sculpted form, visible from front and back.
function lightArmorTools(){
 const b=[],P=(...v)=>b.push(sculpt(...v)),H=(...v)=>b.push(sweep(...v)),A=(...v)=>b.push(box(...v));
 const D=(joint,color,points)=>{const area=points.reduce((n,p,i)=>n+p[0]*points[(i+1)%points.length][1]-p[1]*points[(i+1)%points.length][0],0);b.push(patch(joint,color,area<0?[...points].reverse():points))};
 const bow=(joint,x,y,z,color,gem,size=1)=>{
  for(const sign of [-1,1]){
   A(joint,[.115*size,.077*size,.052*size],[x+sign*.056*size,y,z],color,[0,0,sign*.34]);
   A(joint,[.042*size,.11*size,.025*size],[x+sign*.044*size,y-.066*size,z-.006],color,[0,0,-sign*.33]);
  }
  A(joint,[.046*size,.048*size,.055*size],[x,y,z+.009],gem,undefined,'joint');
 };
 return {b,P,H,A,D,bow};
}
// Moonblossom rabbit armor, based on the supplied front/side/back reference:
// ruby cords, ivory fur, long folded ears, pointed mask, gold-edged petal plates.
function rabbitArmor(slot){
 const ivory=0xf5ded5,fur=0xe7cbd0,shade=0xc6a3aa,pink=0xd69bad,rose=0xb95670,red=0x86283d,ruby=0xa82c42,gold=0xc9a064,glint=0xe5c08c,ink=0x302530,plum=0x55313e;
 const {b,P,A,D}=lightArmorTools();
 const H=(bone,color,path)=>b.push({...sweep(bone,color,path),sides:5});
 const R=(bone,color,rows,at=[0,0,0],rotation,sides=6)=>b.push({bone,color,ribbon:rows,at,rotation,sides,size:[1,1,1]});
 const front=(bone,color,pts)=>D(bone,color,pts);
 // Tapered 3D petals. A slightly larger gold backing remains visible at edges.
 function petal(bone,angle,at,w,len,reach,color,edge=true){
  const rows=[[0,0,0,w*.47,.013],[0,-len*.24,reach*.38,w,.025],[0,-len*.67,reach*.80,w*.73,.019],[0,-len,reach,.004,.004]];
  if(edge)R(bone,gold,rows,at,[0,angle,0],6);
  R(bone,color,rows.map(([x,y,z,r,d])=>[x,y*.955,z+.012,r*.88,d]),at,[0,angle,0],6);
  // Delicate raised central vein instead of a single flat polygon.
  if(len>.20)R(bone,color===ivory?glint:shade,[[0,-len*.13,reach*.22+.025,.003,.003],[0,-len*.40,reach*.56+.026,.004,.003],[0,-len*.79,reach*.89+.019,.002,.002]],at,[0,angle,0],4);
 }
 function tuft(bone,angle,at,w,len,reach,color=ivory){
  R(bone,color,[[0,0,0,w*.58,.017],[0,-len*.20,reach*.34,w,.033],[0,-len*.48,reach*.66,w*.82,.026],[0,-len*.77,reach*.90,w*.43,.013],[0,-len,reach,.002,.003]],at,[0,angle,0],6);
 }
 function flower(bone,x,y,z,r=.026,back=false){
  for(let i=0;i<5;i++){
   const q=i*Math.PI*2/5;
   A(bone,[r*.95,r*1.38,r*.55],[x+Math.sin(q)*r*.69,y+Math.cos(q)*r*.69,z],ivory,[0,0,-q],'joint');
  }
  A(bone,[r*.83,r*.83,r*.65],[x,y,z+(back?-1:1)*r*.28],glint,undefined,'joint');
 }
 function knot(bone,x,y,z,size=1,back=false){
  const k=size,dir=back?-1:1;
  for(const sign of [-1,1]){
   H(bone,ruby,[[x+sign*.008*k,y,z,.013*k],[x+sign*.052*k,y+.027*k,z,.016*k],[x+sign*.087*k,y+.018*k,z,.015*k],[x+sign*.073*k,y-.015*k,z,.015*k],[x+sign*.012*k,y-.006*k,z+dir*.007*k,.013*k]]);
   H(bone,red,[[x+sign*.026*k,y-.008*k,z,.012*k],[x+sign*.038*k,y-.053*k,z+dir*.004*k,.012*k],[x+sign*.045*k,y-.069*k,z+dir*.006*k,.010*k]]);
   R(bone,ruby,[[0,0,0,.011*k,.011*k],[0,-.025*k,.004*dir*k,.018*k,.015*k],[0,-.056*k,.008*dir*k,.021*k,.013*k],[0,-.063*k,.008*dir*k,.016*k,.009*k]],[x+sign*.045*k,y-.066*k,z]);
   A(bone,[.029*k,.019*k,.029*k],[x+sign*.045*k,y-.069*k,z],gold,undefined,'joint');
  }
  flower(bone,x,y,z+dir*.016*k,.021*k,back);
 }
 if(slot==='head'){
  P('head',[0,0,0],plum,[[-.037,.091,.11,.027],[.045,.151,.15,.013],[.15,.192,.18,-.005],[.257,.195,.184,-.015],[.34,.151,.142,-.028],[.382,.075,.081,-.03]]);
  P('head',[0,0,0],ivory,[[.193,.197,.185,-.006],[.261,.203,.190,-.012],[.32,.174,.162,-.021],[.365,.115,.106,-.029],[.398,.049,.056,-.032]]);
  P('head',[0,0,0],red,[[.208,.189,.179,-.015],[.23,.194,.183,-.014],[.25,.191,.180,-.015]]);
  // Sculpted animal mask, ivory cheeks converging to a narrow pointed muzzle.
  P('head',[0,0,0],ivory,[[.006,.026,.038,.155],[.035,.073,.077,.124],[.079,.123,.105,.091],[.122,.166,.125,.066],[.184,.183,.147,.034],[.251,.155,.13,.024],[.303,.076,.082,.022]]);
  R('head',gold,[[0,.305,.164,.048,.011],[0,.25,.191,.055,.013],[0,.20,.209,.034,.012],[0,.174,.224,.004,.004]]);
  R('head',red,[[0,.292,.176,.034,.01],[0,.251,.201,.042,.01],[0,.205,.221,.026,.01],[0,.184,.23,.004,.004]]);
  flower('head',0,.248,.22,.017);
  for(const sign of [-1,1]){
   // Long ears arch up and droop outward; red tips and inner pink lining.
   const ear=[[sign*.104,.30,-.02,.047,.025],[sign*.123,.382,-.012,.052,.026],[sign*.145,.469,.002,.062,.028],[sign*.178,.529,.018,.067,.027],[sign*.212,.536,.037,.067,.026],[sign*.247,.508,.055,.065,.025],[sign*.286,.456,.074,.058,.023],[sign*.327,.383,.091,.044,.019],[sign*.365,.299,.106,.022,.012],[sign*.376,.263,.111,.004,.004]];
   R('head',ivory,ear,[0,0,0],undefined,8);
   R('head',pink,ear.slice(1,-1).map(([x,y,z,w,d])=>[x,y-.006,z+.028,w*.70,d*.42]),[0,0,0],undefined,6);
   R('head',red,ear.slice(5).map(([x,y,z,w,d])=>[x,y-.008,z+.027,w*.81,d*.55]),[0,0,0],undefined,6);
   flower('head',sign*.289,.442,.119,.018);
   front('head',ink,[[sign*.029,.133,.237],[sign*.13,.171,.181],[sign*.125,.193,.184],[sign*.046,.158,.241]]);
   front('head',ruby,[[sign*.047,.143,.246],[sign*.117,.175,.195],[sign*.11,.181,.199],[sign*.052,.152,.249]]);
   front('head',gold,[[sign*.025,.117,.218],[sign*.105,.134,.193],[sign*.141,.155,.177],[sign*.104,.125,.196]]);
   knot('head',sign*.176,.198,.127,.79);
  }
  // Full collar of layered fur and a visible rear ornament.
  for(let i=0;i<13;i++){const q=i*Math.PI*2/13;tuft('head',q,[Math.sin(q)*.154,.105,Math.cos(q)*.148-.015],.048,.117,.066,i%3?ivory:fur)}
  for(let i=0;i<11;i++){const q=(i+.5)*Math.PI*2/11;tuft('head',q,[Math.sin(q)*.148,.056,Math.cos(q)*.143-.018],.048,.101,.053,i%3?fur:shade)}
  for(let i=0;i<7;i++){const q=Math.PI+(i-3)*.24;tuft('head',q,[Math.sin(q)*.145,.137,Math.cos(q)*.14-.02],.036,.079,.038,i%2?ivory:fur)}
  knot('head',0,.018,.151,.67);knot('head',0,.19,-.176,.8,true);
 }else if(slot==='body'){
  P('spine',[0,0,0],plum,[[-.078,.163,.143],[.045,.150,.138],[.145,.171,.148],[.255,.193,.157],[.280,.173,.145]]);
  P('chest',[0,0,0],plum,[[-.090,.163,.146],[.015,.177,.156],[.11,.209,.172],[.21,.221,.16],[.267,.180,.143],[.31,.122,.108],[.365,.088,.085]]);
  // A closed rear yoke and close collar cover the neck/chest junction.
  P('chest',[0,0,-.025],fur,[[.211,.160,.119],[.257,.176,.132],[.299,.142,.125],[.346,.094,.084],[.372,.076,.076]]);
  P('neck',[0,0,0],plum,[[-.080,.079,.080],[-.016,.084,.084],[.057,.075,.074]]);
  // Overlapping fitted back panels: no exposed seam between chest and spine.
  P('chest',[0,0,-.040],plum,[[-.090,.130,.112],[.015,.150,.126],[.115,.177,.132],[.220,.169,.122]]);
  P('spine',[0,0,-.026],plum,[[-.078,.128,.118],[.060,.128,.119],[.175,.153,.133],[.270,.156,.124]]);
  for(const sign of [-1,1]){
   P('chest',[sign*.088,.13,.071],gold,[[-.09,.081,.088],[-.025,.111,.119],[.061,.093,.106],[.105,.058,.069]]);
   P('chest',[sign*.088,.133,.087],ivory,[[-.087,.077,.084],[-.021,.106,.115],[.058,.089,.101],[.102,.055,.066]]);
   R('chest',gold,[[sign*.133,.105,.188,.015,.008],[sign*.091,.036,.185,.012,.008],[sign*.032,-.013,.15,.008,.004]]);
   // Seat the shoulder plates on a solid socket rather than floating outside.
   P('chest',[sign*.186,.217,-.008],plum,[[-.100,.066,.094],[-.025,.097,.110],[.046,.090,.100],[.095,.053,.065]]);
   petal('chest',sign*Math.PI/2,[sign*.187,.244,-.012],.105,.158,.059,red);
   petal('chest',sign*1.1,[sign*.180,.218,.050],.078,.149,.055,pink);
   P('chest',[sign*.177,.235,-.005],shade,[[-.079,.071,.108],[.013,.099,.127],[.069,.083,.104],[.095,.042,.065]]);
   for(let i=0;i<8;i++){
    const q=sign*(.30+i*.32);
    tuft('chest',q,[sign*(.125+Math.sin(i*.45)*.069),.302-Math.abs(i-3)*.009,.109-i*.034],.052,.116+(i%3)*.012,.070,i%3?ivory:fur);
   }
   for(let i=0;i<6;i++)tuft('chest',sign*(.40+i*.44),[sign*(.163+Math.sin(i*.6)*.035),.244-i*.004,.092-i*.036],.049,.125,.058,i%2?fur:shade);
  }
  // Short overlapping tufts; open the rear shoulder edges without moving joints.
  for(let row=0;row<2;row++)for(let i=0;i<9;i++){
   const q=Math.PI+(i-4+(row?.30:0))*.225;
   tuft('chest',q,[Math.sin(q)*(.171+row*.024),.300-row*.046,Math.cos(q)*(.125+row*.015)],.045+row*.003,.092+row*.016,.049+row*.010,(i+row)%3?ivory:fur);
  }
  R('chest',gold,[[0,.158,-.166,.018,.008],[0,.091,-.180,.025,.009],[0,.012,-.155,.013,.006],[0,-.033,-.151,.004,.003]]);
  R('chest',ruby,[[0,.146,-.176,.010,.005],[0,.087,-.192,.013,.006],[0,.016,-.166,.006,.004]]);
  R('spine',gold,[[0,.195,-.165,.013,.007],[0,.102,-.151,.010,.006],[0,.018,-.154,.004,.003]]);
  R('chest',gold,[[0,.118,.204,.022,.009],[0,.043,.19,.038,.011],[0,-.026,.165,.016,.007],[0,-.057,.15,.004,.003]]);
  R('chest',gold,[[0,.115,.217,.050,.013],[0,.045,.207,.073,.014],[0,-.045,.176,.062,.012],[0,-.092,.157,.022,.005]]);
  R('chest',ivory,[[0,.115,.229,.043,.010],[0,.045,.22,.064,.012],[0,-.045,.189,.053,.010],[0,-.086,.17,.015,.004]]);
  R('spine',gold,[[0,.19,.156,.067,.012],[0,.111,.152,.082,.011],[0,.02,.153,.054,.01],[0,-.019,.15,.008,.004]]);
  R('spine',ivory,[[0,.185,.17,.061,.01],[0,.11,.166,.076,.01],[0,.025,.167,.049,.008],[0,-.012,.161,.004,.004]]);
  knot('chest',0,.25,.157,1.05);knot('chest',0,.215,-.184,.66,true);
  P('spine',[0,.045,0],red,[[-.035,.166,.143],[.026,.167,.146]]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   const u='uArm'+side,f='fArm'+side;
   P(u,[0,0,0],plum,[[-.292,.063,.068],[-.215,.075,.081],[-.09,.093,.096],[-.005,.091,.095],[.060,.075,.079]]);
   for(let i=0;i<5;i++){const q=i*Math.PI*2/5;tuft(u,q,[Math.sin(q)*.075,-.038,Math.cos(q)*.075],.045,.118,.033,ivory)}
   P(f,[0,0,0],ink,[[-.310,.061,.065],[-.16,.080,.086],[-.035,.081,.086],[.032,.080,.082],[.061,.064,.069]]);
   petal(f,0,[0,-.035,.09],.086,.25,.045,ivory);
   petal(f,Math.PI,[0,-.065,-.078],.068,.21,.025,red);
   P(f,[0,-.226,0],gold,[[-.019,.087,.097],[.019,.093,.101]]);
   for(let i=0;i<6;i++){const q=i*Math.PI/3;tuft(f,q,[Math.sin(q)*.083,-.145,Math.cos(q)*.087],.044,.105,.026,i%2?fur:ivory)}
   P('hand'+side,[0,0,0],plum,[[-.14,.043,.048],[-.101,.065,.06],[-.036,.066,.064],[.012,.055,.058],[.052,.052,.055]]);
   knot(f,0,-.218,.12,.55);
   flower(f,0,-.111,.13,.017);
  }
 }else if(slot==='waist'){
  P('hips',[0,0,0],ink,[[-.19,.196,.169],[-.07,.190,.161],[.023,.164,.142],[.087,.150,.135],[.120,.147,.131]]);
  P('hips',[0,.061,0],red,[[-.055,.192,.16],[.025,.195,.164]]);
  // Individually modeled curved skirt plates rather than a solid cylinder.
  // Rear and side petals are longer, front remains short for the leg motion.
  for(let i=0;i<12;i++){
   const q=i*Math.PI/6,frontness=Math.cos(q),rear=Math.max(0,-frontness),len=.255+(1-frontness)*.145+rear*.055;
   const at=[Math.sin(q)*.154,.017,Math.cos(q)*.139];
   petal('hips',q,at,.085,len,.188+(1-frontness)*.018+rear*.035,i%2?pink:red);
   const r=q+.12;
   petal('hips',r,[Math.sin(r)*.188,.042,Math.cos(r)*.167],.077,len*.75,.144+rear*.032,i%2?ivory:rose);
   tuft('hips',q,[Math.sin(q)*.181,.079,Math.cos(q)*.157],.047,.100,.078,i%2?fur:ivory);
   tuft('hips',q+.14,[Math.sin(q+.14)*.19,.054,Math.cos(q+.14)*.167],.042,.103,.081,i%2?ivory:shade);
   if(rear>.15)tuft('hips',q-.10,[Math.sin(q-.10)*.195,.030,Math.cos(q-.10)*.179],.044,.105,.084,ivory);
  }
  petal('hips',0,[0,.022,.188],.076,.235,.103,red);
  // Longer rear petals frame the raised gold-edged rabbit banner.
  for(const sign of [-1,1]){
   const q=Math.PI+sign*.34;
   petal('hips',q,[Math.sin(q)*.20,.021,Math.cos(q)*.205],.079,.445,.185,pink);
  }
  const banner=[[0,0,0,.047,.014],[0,-.13,.105,.088,.017],[0,-.34,.195,.083,.016],[0,-.46,.245,.060,.013],[0,-.52,.266,.003,.004]];
  const lining=banner.map(([x,y,z,w,d])=>[x,y*.96,z+.014,w*.87,d]);
  P('hips',[0,.060,-.153],red,[[-.050,.072,.055],[.005,.091,.073],[.042,.067,.058]]);
  R('hips',gold,banner,[0,.039,-.21],[0,Math.PI,0],6);
  R('hips',ruby,lining,[0,.039,-.21],[0,Math.PI,0],6);
  // Rear-facing inlays follow the cloth's curvature and face -Z.
  const markZ=y=>{
   const local=y-.039;
   const i=Math.max(0,Math.min(lining.length-2,lining.findIndex(row=>row[1]<=local)-1));
   const a=lining[i],c=lining[i+1],t=Math.max(0,Math.min(1,(local-a[1])/(c[1]-a[1])));
   return -.21-(a[2]+(c[2]-a[2])*t)-.022;
  };
  const mark=(color,pts)=>{
   const area=pts.reduce((n,p,i)=>n+p[0]*pts[(i+1)%pts.length][1]-p[1]*pts[(i+1)%pts.length][0],0);
   b.push(patch('hips',color,(area>0?[...pts].reverse():pts).map(([x,y])=>[x,y,markZ(y)])));
  };
  mark(ivory,[[-.035,-.264],[-.021,-.246],[.007,-.246],[.025,-.266],[.026,-.283],[.015,-.303],[-.025,-.306],[-.042,-.291]]);
  mark(ivory,[[.006,-.255],[.002,-.231],[.009,-.205],[.018,-.206],[.021,-.236],[.018,-.255]]);
  mark(ivory,[[.016,-.256],[.024,-.230],[.041,-.212],[.047,-.218],[.039,-.243],[.030,-.261]]);
  mark(ivory,[[.020,-.269],[.040,-.270],[.049,-.280],[.037,-.287],[.022,-.286]]);
  mark(ivory,[[-.038,-.270],[-.052,-.265],[-.058,-.277],[-.051,-.287],[-.039,-.286]]);
  mark(glint,[[-.039,-.379],[0,-.421],[.039,-.379],[.032,-.405],[0,-.447],[-.032,-.405]]);
  mark(ivory,[[-.012,-.391],[0,-.379],[.012,-.391],[0,-.404]]);
  flower('hips',0,-.139,.292,.022);
  flower('hips',-.15,-.16,.246,.018);flower('hips',.15,-.16,.246,.018);
  knot('hips',0,.061,.195,1.12);knot('hips',0,.085,-.222,1.52,true);
  flower('hips',0,.085,-.257,.036,true);
  H('hips',gold,[[0,.057,-.261,.009],[0,-.018,-.291,.007],[0,-.071,-.322,.006]]);
  A('hips',[.036,.058,.026],[0,-.091,-.337],glint,undefined,'joint');
  for(const sign of [-1,1]){
   knot('hips',sign*.145,.045,-.202,.65,true);
   H('hips',red,[[sign*.17,.018,-.22,.009],[sign*.219,-.075,-.26,.008],[sign*.245,-.16,-.30,.007]]);
   A('hips',[.025,.044,.024],[sign*.245,-.18,-.30],gold,undefined,'joint');
   const x=sign*.22;
   H('hips',gold,[[x,-.29,-.307,.005],[x,-.36,-.341,.005]]);
   A('hips',[.027,.046,.026],[x,-.38,-.341],glint,undefined,'joint');
  }
  for(const sign of [-1,1]){knot('hips',sign*.173,.025,.09,.65);H('hips',gold,[[sign*.205,-.07,.155,.006],[sign*.238,-.18,.183,.006],[sign*.247,-.24,.194,.006]]);A('hips',[.038,.059,.032],[sign*.247,-.266,.194],glint,undefined,'joint')}
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   const t='thigh'+side,j='shin'+side,f='foot'+side;
   P(t,[0,0,0],ink,[[-.383,.082,.087],[-.22,.106,.111],[-.09,.118,.117]]);
   petal(t,0,[0,-.20,.104],.08,.154,.026,red);
   P(j,[0,0,0],plum,[[-.411,.081,.088],[-.24,.095,.107],[-.08,.111,.122],[-.017,.091,.098]]);
   petal(j,0,[0,-.041,.115],.068,.335,.025,ivory);
   petal(j,Math.PI,[0,-.058,-.104],.077,.306,.014,red);
   for(let i=0;i<9;i++){const q=i*Math.PI*2/9;tuft(j,q,[Math.sin(q)*.096,-.09,Math.cos(q)*.103],.037,.091,.032,i%2?fur:ivory)}
   knot(j,0,-.296,.143,.6);
   P(f,[0,0,0],ink,[[-.119,.1,.153,.043],[-.062,.105,.158,.043],[.015,.085,.105,.018]]);
   P(f,[0,0,0],red,[[-.102,.101,.111,.105],[-.052,.104,.113,.106],[.015,.072,.071,.088]]);
   P(f,[0,.003,.005],ivory,[[-.095,.097,.110,.105],[-.036,.102,.113,.106],[.016,.068,.066,.088]]);
   P(f,[0,0,0],ink,[[-.119,.102,.155,.044],[-.102,.105,.159,.044]]);
   flower(f,0,-.036,.21,.016);
  }
 }
 return b.map(p=>({...p,finish:'moonblossom',fit:'moonblossom'}));
}
function wolfArmor(slot){
 const midnight=0x292c40,leather=0x44394d,steel=0x69788d,silver=0xb7c6d5,amethyst=0xa07bc6,fur=0x50596c,black=0x1d202b;
 const {b,P,H,A,D}=lightArmorTools();
 if(slot==='head'){
  // Sleek full-face wolf mask, sharply pointed ears, no exposed human face.
  P('head',[0,0,0],midnight,[[-.027,.084,.105,.05],[.05,.131,.145,.035],[.155,.185,.178,.009],[.255,.19,.176,-.01],[.335,.151,.143,-.025],[.378,.075,.08,-.034]]);
  P('head',[0,0,0],steel,[[.121,.16,.153,.028],[.21,.19,.181,.009],[.288,.161,.155,-.012],[.34,.10,.106,-.024]]);
  for(const sign of [-1,1]){
   H('head',steel,[[sign*.13,.28,-.018,.073],[sign*.181,.376,-.016,.058],[sign*.205,.49,-.035,.032],[sign*.199,.542,-.043,.004]]);
   H('head',amethyst,[[sign*.16,.346,.03,.025],[sign*.184,.41,.019,.023],[sign*.197,.48,-.01,.004]]);
   D('head',silver,[[sign*.028,.184,.201],[sign*.156,.194,.172],[sign*.126,.222,.186],[sign*.045,.213,.201]]);
   D('head',black,[[sign*.014,.134,.211],[sign*.143,.155,.189],[sign*.128,.18,.193],[sign*.025,.161,.216]]);
   D('head',amethyst,[[sign*.028,.146,.217],[sign*.12,.16,.198],[sign*.109,.169,.2],[sign*.032,.156,.219]]);
   H('head',fur,[[sign*.145,.107,-.025,.052],[sign*.19,.048,-.047,.034],[sign*.171,-.014,-.075,.005]]);
  }
  P('head',[0,.048,.155],leather,[[-.063,.071,.05],[.004,.099,.082],[.075,.075,.058]]);
  A('head',[.065,.045,.034],[0,.088,.243],black,undefined,'joint');
 }else if(slot==='body'){
  // Fitted corset-like leather cuirass with a narrow waist, sculpted breastplate
  // and asymmetrical shoulder fur. The base remains opaque fabric.
  P('spine',[0,0,0],black,[[-.048,.151,.13],[.064,.151,.129],[.135,.156,.135],[.237,.192,.154]]);
  P('chest',[0,0,0],leather,[[-.054,.157,.131],[.045,.179,.158],[.12,.21,.184],[.207,.216,.163],[.258,.152,.119]]);
  for(const sign of [-1,1]){
   P('chest',[sign*.104,.142,.076],steel,[[-.061,.074,.073],[.015,.106,.126],[.07,.091,.097],[.104,.047,.052]]);
   D('chest',silver,[[sign*.018,.12,.209],[sign*.163,.152,.191],[sign*.17,.169,.19],[sign*.026,.143,.216]]);
   for(let i=0;i<3;i++)D('spine',silver,[[sign*.024,.04+i*.045,.148],[sign*.127,.054+i*.045,.136],[sign*.125,.066+i*.045,.139],[sign*.025,.052+i*.045,.152]]);
  }
  D('chest',amethyst,[[-.035,.128,.218],[0,.09,.223],[.035,.128,.218],[0,.168,.221]]);
  P('chest',[-.221,.21,-.015],fur,[[-.09,.073,.117],[.008,.105,.144],[.09,.083,.106],[.12,.038,.06]]);
  for(let i=0;i<3;i++)H('chest',fur,[[-.21-i*.022,.245-i*.013,-.085+i*.077,.05],[-.26-i*.017,.172-i*.022,-.068+i*.075,.03],[-.277-i*.017,.107-i*.015,-.05+i*.07,.004]]);
  P('chest',[.219,.217,0],steel,[[-.05,.056,.10],[.014,.081,.119],[.065,.059,.091]]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   const u='uArm'+side,f='fArm'+side;
   P(u,[0,0,0],leather,[[-.15,.075,.078],[-.067,.09,.095],[-.026,.086,.092]]);
   P(f,[0,0,0],midnight,[[-.288,.063,.07],[-.166,.082,.093],[-.026,.084,.091]]);
   P(f,[0,-.13,.041],steel,[[-.13,.06,.055],[-.048,.083,.071],[.079,.08,.073],[.12,.05,.046]]);
   H(f,silver,[[0,-.095,.119,.035],[0,-.145,.15,.024],[0,-.238,.121,.004]]);
   P(f,[0,-.253,0],silver,[[-.017,.077,.086],[.017,.083,.092]]);
  }
 }else if(slot==='waist'){
  P('hips',[0,.06,0],leather,[[-.062,.185,.155],[.033,.19,.161]]);
  A('hips',[.105,.082,.04],[0,.06,.178],silver);
  A('hips',[.044,.046,.04],[0,.06,.205],amethyst,undefined,'joint');
  for(const sign of [-1,1]){
   P('hips',[sign*.16,-.068,.037],midnight,[[-.098,.063,.12],[-.018,.082,.135],[.074,.064,.107]]);
   P('hips',[sign*.128,-.069,.119],steel,[[-.093,.056,.041],[.015,.079,.059],[.067,.061,.046]]);
   D('hips',silver,[[sign*.062,-.104,.18],[sign*.174,-.087,.166],[sign*.162,-.065,.171],[sign*.071,-.085,.183]]);
  }
  // Asymmetric split overskirt, leaving the other thigh silhouette visible.
  P('hips',[-.151,-.112,-.102],leather,[[-.235,.056,.065],[-.146,.098,.088],[-.04,.11,.102],[.118,.067,.059]]);
  P('hips',[-.199,-.102,-.035],fur,[[-.123,.053,.102],[-.032,.082,.135],[.075,.065,.102]]);
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   const t='thigh'+side,j='shin'+side,f='foot'+side;
   // Tall fitted thigh-high armored boots, with an opaque undersuit above.
   P(t,[0,0,0],midnight,[[-.381,.082,.086],[-.22,.106,.109],[-.10,.118,.115],[-.048,.112,.11]]);
   P(t,[0,-.071,0],silver,[[-.023,.119,.118],[.023,.115,.115]]);
   D(t,amethyst,[[-.031,-.12,.119],[0,-.176,.119],[.031,-.12,.119],[0,-.088,.125]]);
   P(j,[0,0,0],leather,[[-.411,.079,.084],[-.24,.09,.099],[-.078,.11,.119],[-.019,.089,.094]]);
   P(j,[0,-.17,.04],steel,[[-.184,.062,.054],[-.063,.079,.074],[.105,.093,.082],[.153,.061,.052]]);
   D(j,silver,[[-.045,-.105,.129],[0,-.315,.102],[.045,-.105,.129],[0,-.07,.139]]);
   P(f,[0,0,0],black,[[-.116,.099,.15,.042],[-.066,.101,.158,.046],[.009,.081,.104,.016]]);
   P(f,[0,0,0],steel,[[-.098,.097,.106,.103],[-.037,.101,.11,.107],[.016,.066,.069,.088]]);
  }
 }
 return b;
}
export function armorBlocks(slot,color,seed=0,set=''){
 if(set==='forest_rabbit')return rabbitArmor(slot);
 if(set==='wolf')return wolfArmor(slot);
 const parts=armorPieces(slot,color,seed,set);
 return slot==='head'?[...parts,...closedVisor(set,color)]:parts;
}
function armorPieces(slot,color,seed=0,set=''){
 if(set==='bull')return bullArmor(slot);
 if(set==='boar')return boarArmor(slot);
 if(set==='rhino')return rhinoArmor(slot);
 const themes={
 bull:[0x83573b,0xdec4a1,'horn'],wolf:[0x64737d,0xc5d0d3,'ear'],boar:[0x805445,0xe3d2b4,'tusk'],
 stag_beetle:[0x4a3430,0xa96c42,'pincer'],swamp_frog:[0x577a4c,0xd0b25b,'eye'],forest_rabbit:[0x9b8d7c,0xe3d6bf,'longEar'],
 rhino:[0x666c72,0xcac4b4,'rhino'],hydra:[0x3b786b,0x90bda1,'fin'],venom_king:[0x554168,0xa78bcb,'stinger'],
 turtle:[0x587052,0xc3a56a,'shell'],thunder_eel:[0x3b678a,0xf2cb61,'fin'],sea_dragon:[0x366987,0x95d1db,'fin'],
 centipede:[0x6d526c,0xd6a4d8,'pincer'],crystal_king:[0x475a78,0x94d8e6,'crystal'],mole:[0x6b5546,0xc2b298,'claw'],
 felgnas:[0x38343a,0xc16f4b,'plate'],crimson_serpent:[0x903a39,0xe2a267,'fin'],volcano_dragon:[0x9a4830,0xe5a04d,'plate'],
 frost_wyvern:[0x759eb6,0xccecf3,'crystal']
 };
 const theme=themes[set],style=theme?.[2]||'plain';
 if(theme)color=theme[0];
 const b=[],add=(...args)=>b.push(box(...args)),metal=0x33383e,trim=theme?.[1]??0xc6a36b,shade=0x29272c;
 const motif=seed%3,crest=theme?0:seed%4;
 if(slot==='head'){
  add('head',[.395,.15,.36],[0,.26,0],color);
  add('head',[.41,.19,.09],[0,.12,-.16],metal);
  for(const sign of [-1,1]){
   add('head',[.085,.23,.34],[sign*.175,.095,0],color);
   add('head',[.09,.045,.345],[sign*.175,.045,0],trim);
   if(crest!==0)add('head',[.065,.12+crest*.025,.08],[sign*.145,.36,-.035],trim,[0,0,-sign*.25]);
  }
  add('head',[.34,.045,.06],[0,.205,.182],trim);
  add('head',[.065,.075,.05],[0,.265,.187],metal);
  if(style==='rhino')add('head',[.12,.21,.13],[0,.25,.17],trim,[1.0,0,0],'spike');
  if(['horn','ear','longEar','pincer','fin','crystal','stinger','tusk','claw','eye','shell','plate'].includes(style))for(const sign of [-1,1]){
   const tall=style==='longEar'?.30:style==='horn'||style==='crystal'?.22:style==='tusk'?.13:.14;
   const at=style==='tusk'?[sign*.145,.015,.18]:[sign*.145,.32,-.025];
   const angle=style==='horn'?.58:style==='pincer'?.30:style==='longEar'?.15:.32;
   add('head',[style==='eye'||style==='shell'?.11:.083,tall,.10],at,trim,[style==='fin'?-.32:0,0,-sign*angle],style==='eye'||style==='shell'?'joint':'spike');
  }
 }else if(slot==='body'){
  add('chest',[.47,.31,.345],[0,.082,0],color);
  add('spine',[.37,.22,.30],[0,.085,0],shade);
  for(let i=0;i<3;i++)add('chest',[.44-i*.025,.044,.025],[0,-.015+i*.085,.181],i===2?trim:metal);
  add('chest',[.09,.10,.035],[0,.14,.19],trim);
  for(const sign of [-1,1]){
   add('chest',[.16,.11+motif*.025,.30],[sign*.22,.23,0],color,[0,0,sign*.15]);
   if(theme)add('chest',[.105,.13,.12],[sign*.22,.29,-.01],trim,[0,0,-sign*.45],['crystal','horn','pincer','stinger','fin'].includes(style)?'spike':'joint');
  }
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   add('uArm'+side,[.19,.135,.20],[0,-.075,0],color);
   add('fArm'+side,[.18,.235,.185],[0,-.153,0],color);
   add('fArm'+side,[.193,.048,.197],[0,-.25,0],trim);
   add('fArm'+side,[.185,.055,.196],[0,-.065,0],metal);
   if(motif||theme)add('fArm'+side,[.09,.095,.027],[0,-.15,.104],trim);
   if(['claw','crystal','pincer','stinger','fin'].includes(style))add('fArm'+side,[.075,.145,.07],[0,-.10,.105],trim,[.25,0,0],'spike');
  }
 }else if(slot==='waist'){
  add('hips',[.4,.11,.325],[0,.06,0],color);
  add('hips',[.075,.075,.03],[0,.06,.173],trim);
  for(const sign of [-1,1]){
   add('hips',[.155,.19,.065],[sign*.116,-.07,.141],color,[.12,0,sign*.1]);
   add('hips',[.15,.055,.068],[sign*.116,-.15,.15],metal);
   add('hips',[.075,.18,.25],[sign*.196,-.05,0],color,[0,0,sign*.12]);
  }
 }else if(slot==='leg'){
  for(const side of ['L','R']){
   add('thigh'+side,[.225,.16,.23],[0,-.15,0],shade);
   add('shin'+side,[.205,.31,.22],[0,-.19,0],color);
   add('shin'+side,[.22,.10,.075],[0,-.035,.104],metal);
   add('shin'+side,[.213,.055,.225],[0,-.28,0],trim);
   add('foot'+side,[.211,.15,.30],[0,-.043,.045],color);
   add('foot'+side,[.215,.04,.306],[0,-.104,.045],metal);
  }
 }
 return b;
}
// All vertices have one joint influence: sharp rigid parts, no rubber elbows.
// Use bind matrices, never the current animated world matrices, for equip swaps.
// Angle-weighted smoothing inside each closed piece, never across separate
// overlapping shells. Preserve the original geometry and skin indices.
function smoothPieceNormals(T,g,threshold=.55){
 const pos=g.attributes.position,nor=g.attributes.normal,groups=new Map(),p=new T.Vector3(),n=new T.Vector3();
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i);const key=[p.x,p.y,p.z].map(v=>Math.round(v*100000)).join(',');
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);
 }
 const out=new Float32Array(nor.array.length),sum=new T.Vector3(),v=new T.Vector3();
 for(const group of groups.values())for(const i of group){
  n.fromBufferAttribute(nor,i);sum.set(0,0,0);
  for(const j of group){v.fromBufferAttribute(nor,j);if(v.dot(n)>=threshold)sum.add(v)}
  if(sum.lengthSq()<1e-10)sum.copy(n);sum.normalize();out.set(sum.toArray(),i*3);
 }
 g.setAttribute('normal',new T.BufferAttribute(out,3));
}
export function buildBlockMesh(T,root,skel,names,blocks,gradientMap){
 const positions=[],normals=[],colors=[],indices=[],weights=[];
 const transforms=skel.boneInverses.map(m=>m.clone().invert());
 // Shared head proportions: shrink the hood and every helmet together in
 // head-local space, without scaling the bone or changing animation tracks.
 const headFit=new T.Matrix4().makeScale(.82,.86,.82);headFit.setPosition(0,-.018,0);
 const p=new T.Vector3(),n=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),m=new T.Matrix4(),normalMatrix=new T.Matrix3(),c=new T.Color(),costumeFit=new T.Matrix4();
 for(const part of blocks){
  const bone=names.indexOf(part.bone);
  if(bone<0)throw Error('Unknown block bone: '+part.bone);
  const g=partGeometry(T,part);
  if(part.finish==='moonblossom'&&(part.rings||part.ribbon||part.path))smoothPieceNormals(T,g,part.ribbon?.35:.45);
  const a=g.attributes,idx=g.index;
  q.setFromEuler(e.set(...(part.rotation||[0,0,0])));
  m.compose(p.fromArray(part.at),q,n.set(1,1,1));
  if(part.bone==='head'){
   m.premultiply(headFit);
   if(part.fit==='moonblossom')m.premultiply(costumeFit.makeScale(.95,.98,.95));
  }
  else if(part.fit==='moonblossom'){
   // Local cross-section only: preserve joints, feet height, hand/grip axis.
   const boneName=part.bone,x=boneName==='chest'?.80:boneName==='spine'?.74:boneName==='hips'?.85:/^hand/.test(boneName)?.81:/^foot/.test(boneName)?.78:/^thigh/.test(boneName)?.79:/^shin/.test(boneName)?.75:/Arm/.test(boneName)?.76:1;
   const z=boneName==='chest'?.89:boneName==='spine'?.89:boneName==='hips'?.94:/^foot/.test(boneName)?.96:/^(thigh|shin|uArm|fArm|hand)/.test(boneName)?.80:1;
   m.premultiply(costumeFit.makeScale(x,1,z));
  }
  if(skel.dokadonSlender&&part.bone!=='head'){
   const nm=part.bone;
   // Match the new bone lengths in the bind geometry; keep the weapon grip,
   // ankle height and root motion unchanged. Every armor slot shares the fit.
   const y=nm==='spine'?.75:nm==='chest'?.875:nm==='neck'?.93:nm==='hips'?(part.finish==='moonblossom'?1.12:.94):/^thigh/.test(nm)?(.445/.388):/^shin/.test(nm)?(.476/.413):/^uArm/.test(nm)?(.272/.277):/^fArm/.test(nm)?(.289/.295):1;
   const x=nm==='chest'?.90:nm==='spine'?.91:nm==='hips'?.95:/^(uArm|fArm|hand|thigh|shin|foot)/.test(nm)?.94:1;
   const z=/^(uArm|fArm|hand|thigh|shin)/.test(nm)?.96:1;
   m.premultiply(costumeFit.makeScale(x,y,z));
  }
  m.premultiply(transforms[bone]);
  normalMatrix.getNormalMatrix(m);c.setHex(part.color);
  for(let i=0;i<(idx?idx.count:a.position.count);i++){
   const k=idx?idx.getX(i):i;
   p.fromBufferAttribute(a.position,k).applyMatrix4(m);n.fromBufferAttribute(a.normal,k).applyMatrix3(normalMatrix).normalize();
   positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
   const localY=a.position.getY(k),localN=a.normal.getY(k);
   const tint=part.points?1:Math.max(.83,Math.min(1.06,.97+.09*localN+.025*Math.sin(localY*19)));
   colors.push(c.r*tint,c.g*tint,c.b*Math.min(1.07,tint+(localN<-.2?.025:0)));
   indices.push(bone,0,0,0);weights.push(1,0,0,0);
  }
  g.dispose();
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 const refined=blocks.some(p=>p.finish==='moonblossom');
 const mat=refined?new T.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:.12}):new T.MeshToonMaterial({vertexColors:true,gradientMap});
 const mesh=new T.SkinnedMesh(g,mat);mesh.castShadow=true;mesh.receiveShadow=false;mesh.frustumCulled=false;
 root.add(mesh);mesh.bind(skel,new T.Matrix4());
 return {meshes:[mesh],dispose(){mesh.removeFromParent();g.dispose();mat.dispose()}};
}
