// DOKADON stylized hunter: rigid coloured cuboids batched into one mesh per equipment slot.
const box=(bone,size,at,color,rotation)=>({bone,size,at,color,rotation});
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
 box('head',[.345,.325,.32],[0,.115,0],skin),
 box('head',[.36,.105,.337],[0,.25,-.012],hair),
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
   box('fArm'+side,[.15,.065,.16],[0,-.247,0],edge),
   box('hand'+side,[.129,.145,.13],[0,-.063,0],0x3d3430),
   box('thigh'+side,[.204,.39,.21],[0,-.19,0],dark),
   box('shin'+side,[.172,.41,.19],[0,-.20,0],cloth),
   box('shin'+side,[.18,.085,.195],[0,-.32,0],edge),
   box('foot'+side,[.185,.145,.275],[0,-.043,.04],0x392f2b),
   box('foot'+side,[.19,.042,.28],[0,-.098,.04],0x24252a));
 }
 return b;
}
export function armorBlocks(slot,color,seed=0){
 const b=[],add=(...args)=>b.push(box(...args)),metal=0x33383e,trim=0xc6a36b,shade=0x29272c;
 const motif=seed%3,crest=seed%4;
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
 }else if(slot==='body'){
  add('chest',[.47,.31,.345],[0,.082,0],color);
  add('spine',[.37,.22,.30],[0,.085,0],shade);
  for(let i=0;i<3;i++)add('chest',[.44-i*.025,.044,.025],[0,-.015+i*.085,.181],i===2?trim:metal);
  add('chest',[.09,.10,.035],[0,.14,.19],trim);
  for(const sign of [-1,1])add('chest',[.16,.11+motif*.025,.30],[sign*.22,.23,0],color,[0,0,sign*.15]);
 }else if(slot==='arm'){
  for(const side of ['L','R']){
   add('uArm'+side,[.19,.135,.20],[0,-.075,0],color);
   add('fArm'+side,[.18,.235,.185],[0,-.153,0],color);
   add('fArm'+side,[.193,.048,.197],[0,-.25,0],trim);
   add('fArm'+side,[.185,.055,.196],[0,-.065,0],metal);
   if(motif)add('fArm'+side,[.09,.095,.027],[0,-.15,.104],trim);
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
  const g=new T.BoxGeometry(...part.size),a=g.attributes,idx=g.index;
  q.setFromEuler(e.set(...(part.rotation||[0,0,0])));
  m.compose(p.fromArray(part.at),q,n.set(1,1,1)).premultiply(transforms[bone]);
  normalMatrix.getNormalMatrix(m);c.setHex(part.color);
  for(let i=0;i<idx.count;i++){
   const k=idx.getX(i);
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
