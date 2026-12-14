// DOKADON: opt-in rabbit 2.5D experiment; simulation and equipment remain untouched.
export const RABBIT_ATLAS_URL = new URL('../../../img/2d/hunter/forest_rabbit.png', import.meta.url);
export const DIRECTION_NAMES = ['正面','右斜め前','右側面','右斜め後ろ','背面','左斜め後ろ','左側面','左斜め前'];
const DB_NAME='dokadon-hunter2d-v1', STORE='atlas', KEY='forest_rabbit';
const CELL_W=256,CELL_H=512,TAU=Math.PI*2;
export const ATLAS_LAYOUTS=Object.freeze({
  8:Object.freeze({count:8,cols:4,rows:2,width:1024,height:1024,file:'forest_rabbit.png'}),
  16:Object.freeze({count:16,cols:4,rows:4,width:1024,height:2048,file:'forest_rabbit_16.png'}),
  32:Object.freeze({count:32,cols:8,rows:4,width:2048,height:2048,file:'forest_rabbit_32.png'})
});
export function atlasLayout(img){
  if(!img)return null;
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
  return Object.values(ATLAS_LAYOUTS).find(l=>l.width===w&&l.height===h)||null;
}
export function directionNames(count=8){
  if(!ATLAS_LAYOUTS[count])throw Error('Unsupported direction count');
  return Array.from({length:count},(_,i)=>{
    const j=i*8/count;
    return Number.isInteger(j)?DIRECTION_NAMES[j]:`${i*360/count}°（${DIRECTION_NAMES[Math.floor(j)]}〜${DIRECTION_NAMES[Math.ceil(j)%8]}）`;
  });
}
export function atlasFrame(layout,index){
  if(!layout||!Number.isInteger(index)||index<0||index>=layout.count)throw Error('Invalid atlas frame');
  const col=index%layout.cols,row=Math.floor(index/layout.cols);
  return {x:col*CELL_W,y:row*CELL_H,u:col/layout.cols,v:1-(row+1)/layout.rows};
}
export function directionBlend(angle,count=8){
  if(!ATLAS_LAYOUTS[count])throw Error('Unsupported direction count');
  const phase=((angle/TAU%1)+1)%1*count,a=Math.floor(phase)%count;
  return {a,b:(a+1)%count,mix:phase-Math.floor(phase)};
}
export function atlasCandidates(requested='auto'){
  const count=Number(requested);
  return [32,16,8].filter(n=>!ATLAS_LAYOUTS[count]||n<=count);
}
const atlasKey=count=>count===8?KEY:KEY+'_'+count;
export function directionIndex(angle,previous=-1,count=8){
  if(!ATLAS_LAYOUTS[count])throw Error('Unsupported direction count');
  const step=TAU/count,hysteresis=Math.min(.045,step*.1);
  if(previous>=0&&previous<count&&Math.abs(Math.atan2(Math.sin(angle-previous*step),Math.cos(angle-previous*step)))<step/2+hysteresis)return previous;
  return ((Math.round(angle/step)%count)+count)%count;
}
export function directionFromCamera(camera,root,yaw,previous=-1,count=8){
  const dx=camera.x-root.x,dz=camera.z-root.z;
  if(Math.hypot(dx,dz)<.001)return previous<0?0:previous;
  return directionIndex(Math.atan2(dx,dz)-yaw,previous,count);
}
function openDB(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>{request.result.createObjectStore(STORE)};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('素材データベースを開けません'));
  });
}
async function dbOperation(mode,operation){
  const db=await openDB();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode),req=operation(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=()=>reject(tx.error||req.error);
    tx.onabort=()=>reject(tx.error||new Error('素材の保存が中断されました'));
  })}finally{db.close()}
}
export async function decodeRabbitAtlas(blob){
  const url=URL.createObjectURL(blob);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('画像を読み込めません'));img.src=url});
    if(!atlasLayout(img))throw new Error('8方向 1024×1024、16方向 1024×2048、32方向 2048×2048 の専用PNGを選んでください');
    return img;
  }finally{URL.revokeObjectURL(url)}
}
export async function saveRabbitAtlas(blob){
  if(!blob||blob.size>12*1024*1024)throw new Error('12MB以下の画像を選んでください');
  const img=await decodeRabbitAtlas(blob);
  await dbOperation('readwrite',store=>store.put(blob,atlasKey(atlasLayout(img).count)));
  return img;
}
export async function deleteRabbitAtlas(count=8){
  if(!ATLAS_LAYOUTS[count])throw Error('Unsupported direction count');
  await dbOperation('readwrite',store=>store.delete(atlasKey(count)));
}
export async function loadRabbitAtlas(requested='auto'){
  for(const count of atlasCandidates(requested)){
    let blob;
    try{blob=await dbOperation('readonly',store=>store.get(atlasKey(count)))}catch(error){console.warn('ローカル素材を取得できません',error)}
    if(blob){try{const img=await decodeRabbitAtlas(blob);if(atlasLayout(img).count===count)return img}catch(error){console.warn(error)}}
    try{
      const url=new URL(ATLAS_LAYOUTS[count].file,RABBIT_ATLAS_URL);
      const res=await fetch(url);if(res.ok){const img=await decodeRabbitAtlas(await res.blob());if(atlasLayout(img).count===count)return img}
    }catch(error){console.warn(error)}
  }
  return null;
}
export function drawRabbitDirection(canvas,img,index){
  const ctx=canvas.getContext('2d');canvas.width=CELL_W;canvas.height=CELL_H;
  ctx.clearRect(0,0,CELL_W,CELL_H);
  const layout=atlasLayout(img);if(!layout)return;
  const frame=atlasFrame(layout,index);ctx.drawImage(img,frame.x,frame.y,CELL_W,CELL_H,0,0,CELL_W,CELL_H);
}
export function createRabbitDisplay(T,hunter,img,{preview=false,recipe,slots,blend=false}={}){
  const layout=atlasLayout(img);
  if(!layout||!hunter.skinned||!hunter.base)return null;
  const texture=new T.Texture(img);
  texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=false;texture.repeat.set(1/layout.cols,1/layout.rows);texture.needsUpdate=true;
  const material=new T.SpriteMaterial({map:texture,transparent:true,alphaTest:.12,depthTest:true,depthWrite:true,toneMapped:false});
  // Experimental alpha-aware adjacent frame mix. Default remains crisp discrete art.
  // Both samples come from the same atlas, so no extra texture or draw call is needed.
  const mixUniform={value:0},offsetUniform={value:blend?new T.Vector2():null};
  if(blend){
    material.onBeforeCompile=shader=>{
      shader.uniforms.rabbitMix=mixUniform;shader.uniforms.rabbitOffset=offsetUniform;
      shader.fragmentShader='uniform float rabbitMix;\\nuniform vec2 rabbitOffset;\\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec4 c0=texture2D(map,vMapUv);
          vec4 c1=texture2D(map,vMapUv+rabbitOffset);
          float alpha=mix(c0.a,c1.a,rabbitMix);
          vec3 rgb=mix(c0.rgb*c0.a,c1.rgb*c1.a,rabbitMix)/max(alpha,0.00001);
          diffuseColor*=vec4(rgb,alpha);
        #endif
      `);
    };
    material.customProgramCacheKey=()=> 'rabbit-atlas-blend-v1';
  }
  const sprite=new T.Sprite(material);sprite.name='rabbit2d-display';sprite.center.set(.5,16/512);
  // 464 of 512 atlas pixels contain art. The feet are anchored to the rig root.
  const height=2.28*512/464;sprite.scale.set(height*.5,height,1);
  sprite.position.y=.015;sprite.visible=false;hunter.o.add(sprite);
  const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x20161e,transparent:true,opacity:.28,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.scale.set(.42,.25,1);shadow.position.y=.018;shadow.visible=false;hunter.o.add(shadow);
  const hidden=new Map();let direction=-1;
  function restore(){for(const [mesh,visible] of hidden)mesh.visible=visible;hidden.clear()}
  function setVisible(enabled){
    sprite.visible=shadow.visible=enabled;
    if(!enabled){restore();return}
    const meshes=new Set([...(hunter.base?.meshes||[]),...Object.values(hunter.active||{}).flatMap(list=>list.flatMap(asset=>asset.meshes||[]))]);
    for(const [mesh,visible] of hidden)if(!meshes.has(mesh)){mesh.visible=visible;hidden.delete(mesh)}
    for(const mesh of meshes){if(!hidden.has(mesh))hidden.set(mesh,mesh.visible);mesh.visible=false}
  }
  return {
    update(camera){
      const equipped=preview||slots.every(([slot])=>recipe(hunter.equip?.[slot],slot)?.modelSet==='forest_rabbit');
      setVisible(equipped);
      if(!equipped){direction=-1;return false}
      const next=directionFromCamera(camera.position,hunter.o.position,hunter.yaw,direction,layout.count);
      if(blend){
        const dx=camera.position.x-hunter.o.position.x,dz=camera.position.z-hunter.o.position.z;
        const angle=Math.hypot(dx,dz)<.001?next*TAU/layout.count:Math.atan2(dx,dz)-hunter.yaw;
        const pair=directionBlend(angle,layout.count),a=atlasFrame(layout,pair.a),b=atlasFrame(layout,pair.b);
        texture.offset.set(a.u,a.v);offsetUniform.value.set(b.u-a.u,b.v-a.v);mixUniform.value=pair.mix;
      }else if(next!==direction){const frame=atlasFrame(layout,next);texture.offset.set(frame.u,frame.v)}
      direction=next;return true;
    },
    get direction(){return direction},
    get count(){return layout.count},
    dispose(){restore();hunter.o.remove(sprite,shadow);material.dispose();texture.dispose();shadow.geometry.dispose();shadow.material.dispose()}
  };
}
