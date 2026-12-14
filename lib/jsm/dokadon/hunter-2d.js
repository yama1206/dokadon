// DOKADON: opt-in rabbit 2.5D experiment; simulation and equipment remain untouched.
export const RABBIT_ATLAS_URL = new URL('../../../img/2d/hunter/forest_rabbit.png', import.meta.url);
export const DIRECTION_NAMES = ['正面','右斜め前','右側面','右斜め後ろ','背面','左斜め後ろ','左側面','左斜め前'];
const DB_NAME='dokadon-hunter2d-v1', STORE='atlas', KEY='forest_rabbit';
const CELL_W=256,CELL_H=512,TAU=Math.PI*2;
export function directionIndex(angle,previous=-1){
  const step=TAU/8;
  if(previous>=0&&Math.abs(Math.atan2(Math.sin(angle-previous*step),Math.cos(angle-previous*step)))<step/2+.045)return previous;
  return ((Math.round(angle/step)%8)+8)%8;
}
export function directionFromCamera(camera,root,yaw,previous=-1){
  const dx=camera.x-root.x,dz=camera.z-root.z;
  if(Math.hypot(dx,dz)<.001)return previous<0?0:previous;
  return directionIndex(Math.atan2(dx,dz)-yaw,previous);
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
    if(img.naturalWidth!==1024||img.naturalHeight!==1024)throw new Error('1024×1024の専用8方向アトラスを選んでください');
    return img;
  }finally{URL.revokeObjectURL(url)}
}
export async function saveRabbitAtlas(blob){
  if(!blob||blob.size>12*1024*1024)throw new Error('12MB以下の画像を選んでください');
  const img=await decodeRabbitAtlas(blob);
  await dbOperation('readwrite',store=>store.put(blob,KEY));
  return img;
}
export async function deleteRabbitAtlas(){await dbOperation('readwrite',store=>store.delete(KEY))}
export async function loadRabbitAtlas(){
  let blob;
  try{blob=await dbOperation('readonly',store=>store.get(KEY))}catch(error){console.warn('ローカル素材を取得できません',error)}
  if(blob){try{return await decodeRabbitAtlas(blob)}catch(error){console.warn(error)}}
  try{const res=await fetch(RABBIT_ATLAS_URL);if(res.ok)return await decodeRabbitAtlas(await res.blob())}catch(error){console.warn(error)}
  return null;
}
export function drawRabbitDirection(canvas,img,index){
  const ctx=canvas.getContext('2d');canvas.width=CELL_W;canvas.height=CELL_H;
  ctx.clearRect(0,0,CELL_W,CELL_H);
  if(img)ctx.drawImage(img,(index%4)*CELL_W,Math.floor(index/4)*CELL_H,CELL_W,CELL_H,0,0,CELL_W,CELL_H);
}
export function createRabbitDisplay(T,hunter,img,{preview=false,recipe,slots}={}){
  if(!img||!hunter.skinned||!hunter.base)return null;
  const texture=new T.Texture(img);
  texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=false;texture.repeat.set(.25,.5);texture.needsUpdate=true;
  const material=new T.SpriteMaterial({map:texture,transparent:true,alphaTest:.12,depthTest:true,depthWrite:true,toneMapped:false});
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
      const next=directionFromCamera(camera.position,hunter.o.position,hunter.yaw,direction);
      if(next!==direction){direction=next;texture.offset.set((next%4)*.25,next<4?.5:0)}
      return true;
    },
    get direction(){return direction},
    dispose(){restore();hunter.o.remove(sprite,shadow);material.dispose();texture.dispose();shadow.geometry.dispose();shadow.material.dispose()}
  };
}
