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
function partGeometry(T,p){
 const [w,h,d]=p.size;
 if(p.shape==='joint')return new T.IcosahedronGeometry(1,0).scale(w/2,h/2,d/2);
 if(p.shape==='spike')return facetGeometry(T,p.size,{taper:.82,bevel:.10,roundness:.45,tip:true});
 if(p.shape==='flat'||Math.min(w,h,d)<.04)return new T.BoxGeometry(w,h,d);
 return facetGeometry(T,p.size,{taper:p.shape==='head'?.88:.78,bevel:p.shape==='head'?.16:.17,roundness:p.shape==='head'?.30:.34});
}
export function baseBlocks(){
 const dark=0x242c36,cloth=0x36434b,edge=0x4b5b61,skin=0xe4b28a,hair=0x30251f;
 const b=[
 box('hips',[.34,.22,.27],[0,.005,0],dark),
 box('hips',[.355,.065,.29],[0,.08,0],0x574035),
 box('hips',[.08,.065,.018],[0,.08,.154],0xc49a51),
 box('spine',[.32,.23,.26],[0,.09,0],cloth),
 box('chest',[.41,.30,.29],[0,.09,0],cloth),
 box('chest',[.36,.05,.02],[0,.22,.155],edge),
 box('chest',[.055,.30,.018],[-.075,.09,.157],0x92704b,[0,0,-.4]),
 box('chest',[.21,.13,.21],[0,.287,0],edge),
 box('neck',[.13,.10,.13],[0,-.025,0],skin),
 box('head',[.345,.325,.32],[0,.115,0],skin,undefined,'head'),
 box('head',[.36,.105,.337],[0,.25,-.012],hair,undefined,'head'),
 box('head',[.36,.22,.075],[0,.10,-.129],hair),
 box('head',[.072,.10,.035],[-.12,.185,.158],hair),
 box('head',[.056,.065,.035],[.115,.208,.158],hair),
 box('head',[.053,.038,.008],[-.079,.115,.164],0x332e30),
 box('head',[.053,.038,.008],[.079,.115,.164],0x332e30),
 box('head',[.020,.015,.009],[-.087,.121,.170],0xf6eee1),
 box('head',[.020,.015,.009],[.071,.121,.170],0xf6eee1),
 box('head',[.058,.012,.009],[0,.043,.164],0x986b56)
 ];
 for(const [side,sign] of [['L',1],['R',-1]]){
  b.push(box('uArm'+side,[.155,.278,.17],[0,-.132,0],cloth),
   box('uArm'+side,[.172,.065,.18],[0,-.027,0],edge),
   box('fArm'+side,[.138,.292,.145],[0,-.147,0],dark),
   box('fArm'+side,[.132,.132,.132],[0,0,0],dark,undefined,'joint'),
   box('fArm'+side,[.15,.065,.16],[0,-.247,0],edge),
   box('hand'+side,[.129,.145,.13],[0,-.063,0],0x3d3430),
   box('thigh'+side,[.204,.39,.21],[0,-.19,0],dark),
   box('shin'+side,[.172,.41,.19],[0,-.20,0],cloth),
   box('shin'+side,[.16,.16,.16],[0,0,0],dark,undefined,'joint'),
   box('shin'+side,[.18,.085,.195],[0,-.32,0],edge),
   box('foot'+side,[.185,.145,.275],[0,-.043,.04],0x392f2b),
   box('foot'+side,[.19,.042,.28],[0,-.098,.04],0x24252a));
 }
 return b;
}
export function armorBlocks(slot,color,seed=0,set=''){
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
export function buildBlockMesh(T,root,skel,names,blocks,gradientMap){
 const positions=[],normals=[],colors=[],indices=[],weights=[];
 const transforms=skel.boneInverses.map(m=>m.clone().invert());
 const p=new T.Vector3(),n=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),m=new T.Matrix4(),normalMatrix=new T.Matrix3(),c=new T.Color();
 for(const part of blocks){
  const bone=names.indexOf(part.bone);
  if(bone<0)throw Error('Unknown block bone: '+part.bone);
  const g=partGeometry(T,part),a=g.attributes,idx=g.index;
  q.setFromEuler(e.set(...(part.rotation||[0,0,0])));
  m.compose(p.fromArray(part.at),q,n.set(1,1,1)).premultiply(transforms[bone]);
  normalMatrix.getNormalMatrix(m);c.setHex(part.color);
  for(let i=0;i<(idx?idx.count:a.position.count);i++){
   const k=idx?idx.getX(i):i;
   p.fromBufferAttribute(a.position,k).applyMatrix4(m);n.fromBufferAttribute(a.normal,k).applyMatrix3(normalMatrix).normalize();
   positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);colors.push(c.r,c.g,c.b);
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
 const mat=new T.MeshToonMaterial({vertexColors:true,gradientMap});
 const mesh=new T.SkinnedMesh(g,mat);mesh.castShadow=true;mesh.receiveShadow=false;mesh.frustumCulled=false;
 root.add(mesh);mesh.bind(skel,new T.Matrix4());
 return {meshes:[mesh],dispose(){mesh.removeFromParent();g.dispose();mat.dispose()}};
}
