import {faceAdjustEditor} from './face-adjust.js?v=face-edit-1';
import {hairAdjustEditor} from './hair-adjust.js?v=0.119.11';
import {runPadNav} from '../../../pad-nav.js?v=0.170.0';
import * as T from 'three';
import {GLTFLoader} from '../loaders/GLTFLoader.js';
import {HN} from './hunter-rig.js?v=0.170.0';
import {APPEARANCE,readAppearance,saveAppearance,hairColorHex,parseHairColor,recommendedHairColor} from './appearance.js?v=0.122.0';
import {PORTRAIT_CUTS} from './hair-presets.js?v=0.122.0';
import {faceFor} from './face.js?v=0.122.3';
import {newCharacter,slots,zones,catalog,springDefaults,cacheSize} from './wardrobe.js?v=0.170.0';
import {animate,actions,loadClips} from './wardrobe-motion.js?v=0.170.0';

const $=id=>document.getElementById(id),entries=Object.entries,keys=Object.keys;
const note=text=>$('notice').textContent=text;
const option=(el,value,text)=>el.add(new Option(text,value));
const renderer=new T.WebGLRenderer({canvas:$('view'),alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.03,70);
scene.add(new T.HemisphereLight(0xfff6ec,0xced8fe,2.0));
const light=new T.DirectionalLight(0xfff3dc,1.8);light.position.set(3,5,4);scene.add(light);
const grid=new T.GridHelper(8,32,0x89949a,0x57616c);scene.add(grid);
const original=await catalog();
let sets=structuredClone(original),outfit={},people=[],clips={},angle=0,pitch=.03,zoom=1,time=0,
 spinning=false,paused=false,count=1,serial=0,manualHide=[],appearance=readAppearance(),sex=appearance.sex;
const local=new Map(),storage='kajutou.wardrobe.v1';
const types={wolf:'古狼',bull:'大牛',boar:'大猪'};
const labels={head:'兜',body:'胴',armL:'左前腕',armR:'右前腕',upperArmL:'左上腕',upperArmR:'右上腕',waist:'腰',legL:'左脚',legR:'右脚',plateL:'左肩当て',plateR:'右肩当て'};
const inputs={};
for(const [k,name] of entries(slots)){
 const label=document.createElement('label');label.textContent=name;
 const select=document.createElement('select');inputs[k]=select;label.append(select);$('slots').append(label);
 select.onchange=()=>{outfit[k]=select.value;refresh(k)};
 option($('target'),k,name);
}
for(const [k,v] of entries(actions))option($('motion'),k,v);
option($('rigid'),'','自動ウェイト');
for(const n of HN)option($('rigid'),n,n);
function selected(){
 const [k,part]=$('part').value.split(':');
 const spec=sets[outfit[k]]?.[sex]?.slots[k];
 return {k,part,spec};
}
function controls(){
 const {k,part,spec}=selected();
 const opt=spec?.adjust?.[part]||{};
 for(const id of ['visible','blend','rigid','spring','reset','bias'])$(id).disabled=!spec;
 $('transform').replaceChildren();$('physics').replaceChildren();$('masks').replaceChildren();
 $('masknote').textContent=spec?slots[k]+'装備時の非表示範囲':'素体のみの表示確認';
 for(const [zone,name] of entries(zones)){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';box.checked=(spec?.hide||manualHide).includes(zone);
  box.onchange=()=>{
   const values=Array.from($('masks').querySelectorAll('input:checked'),el=>el.value);
   if(spec)spec.hide=values;else manualHide=values;
   redraw();
  };
  box.value=zone;label.append(box,name);$('masks').append(label);
 }
 if(!spec)return;
 const adjust=()=>{spec.adjust??={};return spec.adjust[part]??={}};
 $('visible').checked=opt.visible!==false;
 $('visible').onchange=()=>{adjust().visible=$('visible').checked;redraw()};
 for(const [id,title,step,start] of [['position','位置',.005,0],['rotation','角度',1,0],['scale','倍率',.025,1]]){
  const label=document.createElement('label');label.textContent=title;
  for(let i=0;i<3;i++){
   const el=document.createElement('input');el.type='number';el.step=step;el.value=+(opt[id]?.[i]??start).toFixed(4);
   el.setAttribute('aria-label',title+'XYZ'[i]);
   el.onchange=()=>{const a=adjust();a[id]??=[start,start,start];a[id][i]=T.MathUtils.clamp(Number(el.value),id==='scale'?.01:-360,360);el.value=a[id][i];redraw()};
   label.append(el);
  }
  $('transform').append(label);
 }
 $('rigid').value=opt.rigid??spec.rigid??'';
 $('blend').value=opt.blend??.065;
 $('bias').value=opt.bias??0;
 $('bias').onchange=()=>{adjust().bias=+$('bias').value;redraw()};
 $('spring').value=spec.spring||'';
 $('rigid').onchange=()=>{adjust().rigid=$('rigid').value;redraw()};
 $('blend').onchange=()=>{adjust().blend=+$('blend').value;redraw()};
 $('spring').onchange=()=>{spec.spring=$('spring').value;redraw()};
 for(const [id,title,max] of [['strength','強さ',2],['damping','減衰',26],['limit','角度上限',.65],['clearance','脚との間隔',.45]]){
  const label=document.createElement('label'),el=document.createElement('input');
  el.type='range';el.min=id==='damping'?2:0;el.max=max;el.step=.01;el.value=spec.physics?.[id]??springDefaults[id];
  el.onchange=()=>{spec.physics??={};spec.physics[id]=+el.value;redraw()};
  label.append(title,el);$('physics').append(label);
 }
 $('reset').onclick=()=>{if(spec.adjust)delete spec.adjust[part];controls();redraw()};
}
function refresh(focus){
 $('part').replaceChildren();
 for(const [k,select] of entries(inputs)){
  select.replaceChildren();option(select,'none','素体');
  for(const [id,s] of entries(sets))if(s[sex]?.slots[k])option(select,id,id==='forest_rabbit'?'跳ね兎':s[sex].label||id);
  for(const [id,title] of entries(types))if(!sets[id])option(select,id,title+'（既存）');
  select.value=outfit[k]||'none';
  if(!select.value)select.value='none';
  outfit[k]=select.value;
  for(const name of sets[select.value]?.[sex]?.slots[k]?.parts||[])option($('part'),k+':'+name,labels[name]||name);
 }
 if(focus){
  const part=Array.from($('part').options).find(o=>o.value.startsWith(focus+':'));
  if(part)$('part').value=part.value;
 }
 $('presets').replaceChildren();
 for(const [id,model] of entries(sets)){
  const profile=model[sex];
  if(id==='forest_rabbit'||!keys(slots).every(k=>profile?.slots[k]))continue;
  const button=document.createElement('button');
  button.dataset.set=id;button.textContent=(profile.label||id)+'一式';
  button.onclick=()=>uniform(id);
  $('presets').append(button);
 }
 lookOptions();
 $('all').disabled=!keys(slots).every(k=>sets.forest_rabbit?.[sex]?.slots[k]);$('sex').value=sex;
 controls();return redraw();
}
function remove(r){
 r.clothes.dispose();r.skel.dispose();r.o.removeFromParent();
 r.lines.geometry.dispose();r.lines.material.dispose();
}
function create(){
 const r=newCharacter(sets,sex);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array((HN.length-1)*6),3));
 r.lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0x46ffce,depthTest:false,transparent:true}));
 r.lines.renderOrder=100;r.lines.frustumCulled=false;r.o.add(r.lines);
 return r;
}
async function redraw(){
 const rev=++serial;note('装着を更新中…');
 const next=Array.from({length:count},create);
 try{
  await Promise.all(next.map((r,i)=>r.clothes.dress(outfit,{weights:$('weights').checked,hide:manualHide,appearance:{...appearance,sex}},$('lod').value==='far'||(i&&$('lod').value==='auto')?'far':'near')));
  if(rev!==serial){next.forEach(remove);return}
  people.forEach(remove);people=next;
  people.forEach((r,i)=>{scene.add(r.o);if(count>1)r.o.position.set(i%2?1.1:-1.1,0,i<2?1:-1)});
  note('装着済み　'+(sex==='female'?'女性':'男性')+' ・ '+count+'人');
 }catch(e){next.forEach(remove);note(e.message);console.error(e)}
}
function uniform(id,overrides={}){
 outfit=Object.fromEntries(keys(slots).map(k=>[k,overrides[k]??id]));
 manualHide=[];return refresh();
}
let hairRefresh;
const hairEditor=hairAdjustEditor($('hair-adjust-body'),()=>appearance,(key,value)=>{
 if(value!==undefined)appearance[key]=value;else delete appearance[key];
 $('look-save').textContent=saveLabel;clearTimeout(hairRefresh);hairRefresh=setTimeout(redraw,75);
});
const faceEditor=faceAdjustEditor($('face-adjust-body'),()=>appearance,(key,value)=>{
 if(value!==undefined)appearance[key]=value;else delete appearance[key];
 $('look-save').textContent=saveLabel;clearTimeout(hairRefresh);hairRefresh=setTimeout(redraw,100);
});
const LOOKS=['face','eyes','hair','hairColor','helm'];
function lookPalette(){
 const rgb=hairColorHex(appearance),code=appearance.hair;
 const rec=(!APPEARANCE.hair[code]?.sex||APPEARANCE.hair[code].sex===sex)?recommendedHairColor(code):-1;
 $('look-hairCustom').value=rgb;$('look-hairHex').value=rgb;
 const list=$('look-hairColor'),custom=list.querySelector('option[value="-1"]');
 if(appearance.hairColorRgb!==undefined){if(!custom)list.add(new Option('自由色',-1));list.value=-1;}
 else{custom?.remove();list.value=appearance.hairColor;}
 $('look-hairRecommend').disabled=rec<0;
 $('look-hairRecommend').textContent=rec<0?'髪型に合う色':APPEARANCE.hairColor[rec].name+'にする';
}
function lookOptions(){
 for(const k of LOOKS){
  const select=$('look-'+k),first=k==='face'?faceFor(sex,appearance[k]):appearance[k];
  select.replaceChildren();
  const list=[...APPEARANCE[k].entries()].filter(([,v])=>(v.sex||sex)===sex);
  // Faces go by number, counted within each body.
  list.forEach(([i,v],n)=>option(select,i,k==='face'?String(n+1):k==='eyes'&&i===0?'絵のまま':v.name));
  select.value=list.some(([id])=>id===first)?first:(list[0]?.[0]??0);
 }
 lookPalette();hairEditor.sync();faceEditor.sync();
}
for(const k of LOOKS){
 const select=$('look-'+k);
 select.onchange=()=>{if(k==='hairColor'&&Number(select.value)<0)return;appearance={...appearance,[k]:+select.value};if(k==='hair'){appearance.hairFront=0;appearance.hairBack=0;lookOptions()}if(k==='hairColor'){delete appearance.hairColorRgb;lookPalette()}$('look-save').textContent=saveLabel;redraw()};
}
function localCustomColor(raw){
 const rgb=parseHairColor(raw);
 if(rgb===null){lookPalette();return;}
 appearance.hairColorRgb=rgb;lookPalette();$('look-save').textContent=saveLabel;redraw();
}
$('look-hairCustom').onchange=()=>localCustomColor($('look-hairCustom').value);
$('look-hairHex').onchange=()=>localCustomColor($('look-hairHex').value);
$('look-hairHex').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('look-hairHex').blur();}};
$('look-hairRecommend').onclick=()=>{
 const rec=recommendedHairColor(appearance.hair);
 if(rec>=0){$('look-hairColor').value=rec;$('look-hairColor').dispatchEvent(new Event('change'));}
};
const saveLabel=$('look-save').textContent;
$('look-save').onclick=()=>{
 try{appearance=saveAppearance({...appearance,sex});$('look-save').textContent='ゲームに保存しました'}
 catch(e){note('保存できません：'+e.message)}
};
$('all').onclick=()=>uniform('forest_rabbit');
$('clear').onclick=()=>uniform('none');
$('mix').onclick=()=>{outfit={head:'wolf',arm:'bull',body:'wolf',waist:'boar',leg:'wolf'};if(sex==='female')Object.assign(outfit,{body:'forest_rabbit',leg:'forest_rabbit'});refresh()};
$('sex').onchange=()=>{sex=$('sex').value;manualHide=[];$('look-save').textContent=saveLabel;refresh()};
$('part').onchange=controls;
$('weights').onchange=$('lod').onchange=redraw;
$('motion').onchange=()=>{time=0};
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'再生':'停止'};
$('crowd').onclick=()=>{if(followHead)$('whole').click();count=count===1?4:1;$('crowd').textContent=count===1?'4人表示':'1人表示';redraw()};
$('spin').onclick=()=>{spinning=!spinning};
Array.from($('angles').children).slice(0,4).forEach((el,i)=>el.onclick=()=>{angle=i*Math.PI/2;pitch=0;spinning=false});
const canvas=$('view'),touch=new Map();
const pinch=()=>{const [a,b]=touch.values();return b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0};
canvas.onpointerdown=e=>{touch.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId);spinning=false};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>touch.delete(e.pointerId);
canvas.oncontextmenu=e=>e.preventDefault();
// What the camera looks at. Sliding it keeps the viewing direction.
const centre=new T.Vector3(0,1.06,0),aim=centre.clone(),across=new T.Vector3();
let followHead=false;
$('closeup').onclick=()=>{
 followHead=true;zoom=count===4?.1:.135;pitch=0;
};
const slide=(dx,dy)=>{
 followHead=false;
 const size=2*camera.position.distanceTo(aim)*Math.tan(camera.fov*Math.PI/360)/canvas.clientHeight;
 aim.addScaledVector(across.setFromMatrixColumn(camera.matrix,0),-dx*size).addScaledVector(across.setFromMatrixColumn(camera.matrix,1),dy*size);
 aim.clamp(new T.Vector3(-1.5,-.2,-1.5),new T.Vector3(1.5,2.4,1.5));
};
// Zoom on the given screen point, so it stays under the fingers or the mouse.
const zoomAt=(k,x,y)=>{
 const next=T.MathUtils.clamp(zoom*k,.1,3),move=next/zoom-1,box=canvas.getBoundingClientRect();
 slide((x-box.left-box.width/2)*move,(y-box.top-box.height/2)*move);zoom=next;
};
$('whole').onclick=()=>{followHead=false;aim.copy(centre);zoom=1};
canvas.onpointermove=e=>{
 const prev=touch.get(e.pointerId);if(!prev)return;
 const old=pinch();touch.set(e.pointerId,e);
 const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;
 // With two fingers each one moves the middle point by half.
 if(old){
  const [a,b]=touch.values();
  slide(dx/2,dy/2);zoomAt(old/Math.max(1,pinch()),(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
 }
 else if(e.buttons&2||e.shiftKey)slide(dx,dy);
 else{angle-=dx*.012;pitch=T.MathUtils.clamp(pitch+dy*.009,-1.2,1.2)}
};
canvas.onwheel=e=>{e.preventDefault();zoomAt(Math.exp(e.deltaY*.001),e.clientX,e.clientY)};


function files(mode,key,value){
 return new Promise((ok,fail)=>{
  const open=indexedDB.open(storage,1);
  open.onupgradeneeded=()=>open.result.createObjectStore('models');
  open.onerror=()=>fail(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('models',mode),store=tx.objectStore('models');
   const req=value?store.put(value,key):store.get(key);
   tx.oncomplete=()=>{db.close();ok(req.result)};tx.onabort=()=>fail(tx.error);
  };
 });
}
function snapshot(){
 const copy=structuredClone(sets);
 for(const model of Object.values(copy))for(const profile of Object.values(model))for(const s of [profile,...Object.values(profile.slots)])for(const k of ['near','far']){
  if(local.has(s[k]))s[k]=local.get(s[k]);
 }
 return {version:1,sets:copy};
}
function safe(fn){return async()=>{try{await fn()}catch(e){note(e.message)}}}
async function restore(data){
 if(data.version!==1||!data.sets)throw Error('装着設定の形式が違います');
 for(const model of Object.values(data.sets))for(const s of Object.values(model)){
  for(const record of [s,...Object.values(s.slots)])for(const key of ['near','far']){
   if(!record[key])continue;
   if(!/^[a-z0-9_-]+\.glb$/.test(record[key]))throw Error('GLB名が不正です');
   const file=await files('readonly',record[key]);
   if(file){const url=URL.createObjectURL(file);local.set(url,record[key]);record[key]=url}
  }
  for(const [k,slot] of entries(s.slots))if(!Object.hasOwn(slots,k)||!Array.isArray(slot.parts))throw Error('部位設定が不正です');
 }
 // Older local presets predate the open-neckline correction.
 const rabbitBody=data.sets.forest_rabbit?.female?.slots?.body;
 if(rabbitBody)rabbitBody.openCollar??=original.forest_rabbit.female.slots.body.openCollar;
 sets=data.sets;
 if(data.sex){sex=data.sex;outfit=data.outfit;manualHide=data.manualHide||[]}
 await refresh();
}
$('save').onclick=safe(async()=>{localStorage.setItem(storage,JSON.stringify({...snapshot(),sex,outfit,manualHide}));note('このブラウザーに保存しました')});
$('reload').onclick=safe(async()=>{const data=localStorage.getItem(storage);if(!data)throw Error('保存された設定がありません');await restore(JSON.parse(data))});
$('import').onchange=safe(async()=>restore(JSON.parse(await $('import').files[0].text())));
function download(name,url){
 const a=document.createElement('a');a.href=url;a.download=name;a.click();
}
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));
 download('catalog.json',url);setTimeout(()=>URL.revokeObjectURL(url),5000);
};
$('model').onchange=safe(async()=>{
 const file=$('model').files[0],id=$('series').value.trim(),target=$('target').value;
 if(!/^[a-z][a-z0-9_]{0,45}$/.test(id)||id in Object.prototype||original[id]||types[id])throw Error('未使用の英小文字・数字・下線のIDを指定してください');
 const bytes=await file.arrayBuffer(),view=new DataView(bytes);
 if(view.getUint32(0,true)!==0x46546c67)throw Error('GLBを指定してください');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true))));
 if([...(json.images||[]),...(json.buffers||[])].some(v=>v.uri))throw Error('外部参照のないGLBを使用してください');
 const gltf=await new GLTFLoader().parseAsync(bytes,''),parts={};
 gltf.scene.updateMatrixWorld(true);
 gltf.scene.traverse(m=>{
  if(!m.isMesh)return;
  const k=target||(/^upperArm|^arm/.test(m.name)?'arm':/^leg/.test(m.name)?'leg':m.name);
  if(!Object.hasOwn(slots,k)||!m.name)throw Error('部位を指定してください');
  const spec=parts[k]??={parts:[],hide:[],adjust:{}};
  spec.parts.push(m.name);
  // A raw single-piece Hunyuan export is centered and normalized independently.
  // Estimate a uniform initial transform, retaining its aspect ratio.
  if(target){
   const box=new T.Box3().setFromObject(m),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   const side=/R$/.test(m.name)?-1:1;
   const [x,y,z,width,height]={
    head:[0,.93,0,.74,.48],body:[0,.53,0,.59,.39],waist:[0,-.08,0,.84,.86],
    arm:m.name.startsWith('upperArm')?[.32*side,.56,-.03,.16,.17]:[.64*side,.55,-.03,.49,.22],
    leg:[.14*side,-.51,0,.24,.95]
   }[k];
   const scale=Math.min(width/Math.max(size.x,.001),height/Math.max(size.y,.001));
   if(Math.abs(center.y-y)>.12||Math.abs(1-scale)>.45){
    spec.adjust[m.name]={position:new T.Vector3(x,y,z).sub(center).toArray(),scale:[scale,scale,scale]};
   }
  }
  m.geometry.dispose();m.material.map?.dispose();m.material.dispose();
 });
 if(!keys(parts).length)throw Error('メッシュがありません');
 const name=id+'-'+sex+(target?'-'+target:'')+'.glb',url=URL.createObjectURL(file);
 await files('readwrite',name,file);local.set(url,name);
  const series=sets[id]??={};
 const plan=series[sex]??={slots:{}};
 if(target){
  parts[target].near=url;
  plan.slots[target]=parts[target];
 }else series[sex]={near:url,slots:parts};
 for(const k of keys(parts))outfit[k]=id;
 await refresh();note('登録済み。ゲーム用には元GLBを '+name+' として配置してください');
});
const clock=new T.Clock(),point=new T.Vector3(),inverse=new T.Matrix4();
let elapsed=0,frames=0;
// Compute a small support polygon once for each visible pair of feet.
// Use the skinned support points rather than the ankle height on a bent knee.
const supportCache=new WeakMap(),sole=new T.Vector3();
function footHeight(stage){
 let low=Infinity;
 for(const mesh of stage.children){
  const g=mesh.geometry;
  if(!mesh.isSkinnedMesh)continue;
  if(!supportCache.has(g)){
   const cells=new Map(),p=g.attributes.position;
   for(let k=0;k<(g.index?.count??p.count);k++){
    const i=g.index?g.index.getX(k):k;
    if(p.getY(i)>.085)continue;
    const cell=(p.getX(i)<0?-100:100)+Math.round(p.getZ(i)*35);
    if(!cells.has(cell)||p.getY(cells.get(cell))>p.getY(i))cells.set(cell,i);
   }
   supportCache.set(g,[...cells.values()]);
  }
  for(const i of supportCache.get(g)){
   mesh.getVertexPosition(i,sole).applyMatrix4(mesh.matrixWorld);
   low=Math.min(low,sole.y);
  }
 }
 return low;
}
function draw(){
 const dt=Math.min(clock.getDelta(),.08);
 if(!paused)time+=dt;
 if(spinning)angle+=dt*.55;
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(!width||!height)return;
 if(canvas.width!==Math.floor(width*renderer.getPixelRatio())||canvas.height!==Math.floor(height*renderer.getPixelRatio()))renderer.setSize(width,height,false);
 camera.aspect=width/height;camera.updateProjectionMatrix();
 const cut=APPEARANCE.hair[appearance.hair]?.id;
 const tall=followHead&&(cut==='coil'||cut==='halfUp'||cut==='skyBob');
 const dist=zoom*(tall?(cut==='skyBob'?1.07:1.16):1)*(count===4?8.1:5.2)*Math.max(1,.78/camera.aspect);
 camera.position.setFromSphericalCoords(dist,Math.PI/2-pitch,angle);camera.position.add(aim);camera.lookAt(aim);
 for(const r of people){
  const motion=$('motion').value;
  const input=animate(r,motion,time,clips);
  const distance=camera.position.distanceTo(r.o.position);
  r.clothes.update(paused?0:dt,input,$('lod').value==='auto'?distance:$('lod').value==='far'?10:0);
  r.o.updateMatrixWorld(true);
  const feet=footHeight(r.clothes.stage);
  if(Number.isFinite(feet)&&!input.grounded&&!['roll-moving','slide','knockdown','death'].includes(motion)){
   r.body.position.y+=input.lift-feet;
   r.o.updateMatrixWorld(true);
  }
  r.lines.visible=$('bones').checked;
  if(r.lines.visible){
   const pos=r.lines.geometry.attributes.position;inverse.copy(r.o.matrixWorld).invert();
   let i=0;
   for(const name of HN.slice(1))for(const j of [r.J[name],r.J[name].parent]){
    point.setFromMatrixPosition(j.matrixWorld).applyMatrix4(inverse);pos.setXYZ(i++,point.x,point.y,point.z);
   }
   pos.needsUpdate=true;
  }
 }
 if(followHead&&people.length){
  people[0].J.head.localToWorld(aim.set(0,tall?.149:.12,0));
  camera.position.setFromSphericalCoords(dist,Math.PI/2-pitch,angle).add(aim);camera.lookAt(aim);
 }
 renderer.render(scene,camera);frames++;elapsed+=dt;
 if(elapsed>.65){
  const {render,memory}=renderer.info;
  $('stats').textContent=Math.round(frames/(performance.now()/1000-sampleStart))+' fps · '+render.triangles.toLocaleString()+' △ · '+render.calls+' draw · '+memory.textures+' tex';
  frames=0;elapsed=0;sampleStart=performance.now()/1000;
 }
}
let sampleStart=performance.now()/1000;
renderer.setAnimationLoop(draw);
const ready=loadClips();
const query=new URLSearchParams(location.search);
if(['male','female'].includes(query.get('sex')))sex=query.get('sex');
if(Object.hasOwn(actions,query.get('motion')))$('motion').value=query.get('motion');
// A shareable fitting preview. Loading the link never saves the outfit.
const sample=PORTRAIT_CUTS.find(cut=>cut.id===query.get('style'));
if(sample){
 sex='female';
 const hair=APPEARANCE.hair.findIndex(h=>h.id===sample.id);
 appearance={sex,face:sample.face,hair,hairColor:recommendedHairColor(hair),eyes:0,helm:0,skin:0};
}
const requested=query.get('set');
const overrides={};
for(const slot of keys(slots)){
 const id=query.get(slot);
 if(id==='none'||sets[id]?.[sex]?.slots[slot])overrides[slot]=id;
}
await uniform(requested==='none'||sets[requested]?.[sex] ? requested : 'none',overrides);
if(query.has('closeup'))$('closeup').click();
clips=await ready;
window.wardrobeTest={get people(){return people},get clips(){return clips},renderer,cacheSize,refresh,draw};
window.addEventListener('pagehide',e=>{if(e.persisted)return;renderer.setAnimationLoop(null);people.forEach(remove);for(const url of local.keys())URL.revokeObjectURL(url);renderer.dispose()});
// コントローラー：右スティックで回す
runPadNav({back(){location.href='./'},look(x,y){spinning=false;angle-=x*2.6;pitch=T.MathUtils.clamp(pitch+y*1.6,-1.2,1.2)}});
