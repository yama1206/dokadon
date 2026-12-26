import * as T from 'three';
import {runPadNav} from '../../../pad-nav.js?v=0.146.0';
import {loadWeaponAsset,poseGear} from './weapon-models.js?v=0.146.0';
import {buildModelSword,mountGear,holdWeapon,alignGrip} from './weapon-grip.js?v=0.146.0';
import {catalog,slots,newCharacter} from './wardrobe.js?v=0.146.0';
import {loadClips,animate} from './wardrobe-motion.js?v=0.146.0';
import {readAppearance} from './appearance.js?v=0.122.0';

const $=id=>document.getElementById(id);
const canvas=$('view'),status=$('status'),clamp=T.MathUtils.clamp;
const kinds={greatsword:'大剣',sword:'片手剣',tachi:'太刀',dual:'双剣',hammer:'戦槌',lance:'槍',bow:'弓'};
const beasts={boar:'轟牙',bull:'暴角',rhino:'鎧犀',wolf:'古狼',stag:'大顎',rabbit:'跳ね兎',frog:'大蛙',hydra:'多頭竜',venom:'毒蟲',turtle:'大亀',sea:'蒼海竜',eel:'雷鯰',
 mole:'晶土竜',centi:'晶百足',grados:'地底王',volcano:'炎獄竜',felg:'熔鉄',serpent:'紅蓮',ape:'剛猿',wyvern:'永冬竜',samurai:'怨霊',spider:'冥蜘蛛',skull:'骨竜'};
// art＝比べる元絵。双剣は片手剣の絵を両手に持つ形で、専用の元絵はない
const items=Object.entries(kinds).flatMap(([type,kind])=>[
 ...Object.entries(beasts).map(([id,name])=>{
  const key=id+'_'+(type==='greatsword'?'gs':type);
  return {key,type,name:name+'の'+kind,old:true,art:type==='dual'?null:key==='bull_gs'?'hw1b.png':key+'_2d.png'};
 }),
 {key:'iron_'+type,type,name:'鉄の'+kind}
]);
const params=new URLSearchParams(location.search);
let item=items.find(w=>w.key===params.get('weapon'))||items.find(w=>w.key==='bull_gs');
let mode='solo',revision=0,display=null,hunter=null,dirty=true,spin=false;
let yaw=0,roll=0,span=1,zoom=1,panX=0,panY=0;
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(1.8,devicePixelRatio));
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,60);
const key=new T.DirectionalLight(0xfff4de,1.48),rim=new T.DirectionalLight(0xd3eaff,1.05);
scene.add(new T.HemisphereLight(0xfffaf3,0xd3dcf5,2.05),key,rim);
const grid=new T.GridHelper(10,40,0x919da5,0x62707d);
grid.material.transparent=true;grid.material.opacity=.52;grid.visible=false;scene.add(grid);
const gradient=new T.DataTexture(new Uint8Array([95,95,95,255,175,175,175,255,255,255,255,255]),3,1);
gradient.minFilter=gradient.magFilter=T.NearestFilter;gradient.needsUpdate=true;
const vec=(...v)=>new T.Vector3(...v);
function pressed(node,on){node.setAttribute('aria-pressed',String(on))}
function spinning(on){spin=on;pressed($('spin'),on)}
function frame(){
 zoom=1;panX=panY=0;$('zoom').value=100;dirty=true;
}
function angle(view){
 spinning(false);
 const fit=mode==='fit';
 yaw=({front:0,back:Math.PI,side:fit?Math.PI/2:0,angle:fit?.64:.42})[view];
 roll=({front:0,back:0,side:fit?0:Math.PI/2,angle:fit?.16:.79})[view];
 if(fit&&view==='angle'&&$('motion').value==='greatsword-slash')yaw=-.93;
 for(const b of document.querySelectorAll('[data-angle]'))pressed(b,b.dataset.angle===view);
 dirty=true;
}
function rotate(x,y){
 yaw+=x;roll+=y;
 if(mode==='fit')roll=clamp(roll,-1.45,1.45);
 for(const b of document.querySelectorAll('[data-angle]'))pressed(b,false);
 dirty=true;
}
// どの方向でも柄から剣先までを同じ倍率で見られるよう、単体は平行投影。
function project(w,h,height,center,rotation,x=0,y=0){
 span=height;
 const width=height*w/h;
 Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2});
 camera.quaternion.setFromEuler(rotation);
 camera.position.set(x,y,9).applyQuaternion(camera.quaternion).add(center);
 camera.updateProjectionMatrix();
 key.position.set(-3,4,4).applyQuaternion(camera.quaternion);
 rim.position.set(3,2,-4).applyQuaternion(camera.quaternion);
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
 if(hunter){
  const height=Math.max(fitHeight,fitWidth*h/w);
  project(w,h,height/zoom,focus,new T.Euler(-roll,yaw,0,'YXZ'),panX,panY);
 }else if(display){
  const size=display.size;
  const height=Math.max(size.y*1.26,size.x*1.12*h/w,size.x*(mode==='compare'?.32:.49));
  if(mode==='compare')$('reference').querySelector('img').style.width=Math.round(size.x*h/height)+'px';
  project(w,h,height/zoom,vec(),new T.Euler(-roll,yaw,0,'XYZ'),panX,panY);
 }
 renderer.render(scene,camera);dirty=false;
}
new ResizeObserver(()=>dirty=true).observe(canvas);

// GLBの部品を正面に並べる。試着時はゲームと同じボーンに戻す。
function showcase(model,type){
 const mat=new T.MeshStandardMaterial({map:model.map,roughness:.78,metalness:0});
 const object=new T.Group();
 function add(name,x=0,y=0){
  const m=new T.Mesh(model.parts[name],mat);
  m.rotation.y=Math.PI/2;
  if(type==='bow'&&name!=='arrow')m.rotation.set(0,Math.PI/2,Math.PI/2,'ZXY');
  m.position.set(x,y,0);object.add(m);
 }
 add('blade');
 if(type==='dual')add('blade',0,-.39);
 if(model.parts.shield){
  // 盾は表をこちらへ向けて立て、武器の真ん中の下に置く
  const b=model.parts.blade.boundingBox||(model.parts.blade.computeBoundingBox(),model.parts.blade.boundingBox);
  model.parts.shield.computeBoundingBox();const s=model.parts.shield.boundingBox;
  const m=new T.Mesh(model.parts.shield,mat);m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(vec(0,0,1),vec(1,0,0),vec(0,1,0)));
  m.position.set((b.min.z+b.max.z-s.min.y-s.max.y)/2,b.min.y-.06-s.max.z,0);object.add(m);
 }
 if(model.parts.saya)add('saya',-.25,-.48);
 if(model.parts.string)add('string');
 if(model.parts.arrow)add('arrow',0,-.41);
 const box=new T.Box3().setFromObject(object);
 object.position.sub(box.getCenter(vec()));
 return {object,mat,size:box.getSize(vec())};
}
async function asset(w){
 const model=await loadWeaponAsset(w.key,'?v=0.113.0');
 if(!model)throw Error(w.name+'の読み込みに失敗しました');
 model.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 return model;
}
// 同じ描画器で一覧画像を一度だけ作り、各ボタンには小さな静止画を残す。
async function thumbnail(w,thumb){
 const model=await asset(w),mini=showcase(model,w.type);
 const preview=new T.Scene();
 const thumbKey=key.clone(),thumbRim=rim.clone();
 thumbKey.position.set(-3,4,4);thumbRim.position.set(3,2,-4);
 preview.add(new T.HemisphereLight(0xfffaf3,0xd3dcf5,2.05),thumbKey,thumbRim);
 preview.add(mini.object);
 const width=240,height=92;
 const cam=new T.OrthographicCamera(-1,1,1,-1,.01,30);
 const sy=Math.max(mini.size.y*1.08,mini.size.x*height/width*1.06)/2;
 cam.top=sy;cam.bottom=-sy;cam.right=sy*width/height;cam.left=-cam.right;cam.position.z=5;cam.updateProjectionMatrix();
 renderer.setSize(width,height,false);renderer.render(preview,cam);
 thumb.width=width;thumb.height=height;
 thumb.getContext('2d').drawImage(canvas,0,0,width,height);
 mini.mat.dispose();draw();
}

const motions={
 greatsword:[['greatsword-draw','抜刀',.75],['greatsword-slash','斬撃',.4],['greatsword-cover','ガード',.35],['greatsword-walk','歩行',.2],['greatsword-sheathe','納刀',.6]],
 sword:[['sword-idle','構え',.2],['sword-slash','斬撃',.45],['sword-cover','ガード',.45],['sword-draw','抜刀',.62],['sword-sheathe','納刀',.6]],
 dual:[['dual-combo','連撃',.4],['dual-charge','溜め',.5]],
 hammer:[['hammer-combo','連撃',.9],['hammer-charge','溜め',.5]],
 lance:[['spear-shield-idle','構え',.4],['spear-torch-stab','突き',.8]],
 bow:[['bow-shoot','射撃',1.4]]
};
motions.tachi=motions.greatsword;
let sets,clips,playing=false,time=0,duration=0,focus=vec(),fitHeight,fitWidth;
const appearance=readAppearance();
function armorOptions(){
 const sex=$('sex').value,select=$('armor'),old=select.value||'bull';
 select.replaceChildren(new Option('防具なし','none'));
 for(const [id,set] of Object.entries(sets)){
  const profile=set[sex];
  if(Object.keys(slots).every(k=>profile?.slots[k])){
   select.add(new Option((id==='bull'?'暴角':profile.label||id)+'一式',id));
  }
 }
 select.value=old;
 if(!select.value)select.value='bull';
}
function removeWeapon(r){
 for(const part of [r.sword,r.offhand,r.gear?.shield,r.gear?.saya,r.gear?.bow])part?.removeFromParent();
 r.bladeMat?.dispose();
 // 弓の弦だけは rigBow が固有の形と材料を持つ。
 const string=r.gear?.bow?.userData.string;
 if(string){string.strings[0].geometry.dispose();string.strings[0].material.dispose()}
}
function disposeHunter(r){
 r.o.removeFromParent();removeWeapon(r);r.clothes.dispose();r.skel.dispose();
}
let standby=null,loading;
async function tryOn(model,rev){
 if(!sets){
  loading??=Promise.all([catalog(),loadClips()]).catch(e=>{loading=null;throw e});
  [sets,clips]=await loading;
  if(rev!==revision)return;
  armorOptions();
 }
 if(!$('armor').value)armorOptions();
 const sex=$('sex').value,armor=$('armor').value;
 const outfit=sex+'_'+armor;
 const r=standby||newCharacter(sets,sex);
 standby=null;
 try{
  if(r.outfit!==outfit)await r.clothes.dress(Object.fromEntries(Object.keys(slots).map(k=>[k,armor])),{appearance:{...appearance,sex,helm:0}});
  if(rev!==revision){disposeHunter(r);return}
  r.outfit=outfit;
  Object.assign(r,buildModelSword(model,gradient),{skinned:true});
  if(item.type==='dual')r.offhand=r.sword.clone();
  mountGear(r.J,r.gear);
  const select=$('motion'),old=select.value;
  select.replaceChildren();
  for(const [action,label] of motions[item.type])if(clips[action])select.add(new Option(label,action));
  if(!select.length)throw Error('動作を読み込めませんでした');
  if([...select.options].some(o=>o.value===old))select.value=old;
  hunter=r;scene.add(r.o);grid.visible=true;
  setMotion();
 }catch(e){disposeHunter(r);hunter=null;throw e}
}
function play(on){
 playing=on;$('play').textContent=on?'停止':'再生';
}
function step(t,dt){
 const action=$('motion').value,r=hunter;
 const input=animate(r,action,t,clips);
 r.clothes.update(dt,input,0);
 const held=action.endsWith('-draw')?t>=.34:action.endsWith('-sheathe')?t<=.4:true;
 if(held!==r.inHand)holdWeapon(r,item,held);
 r.o.updateMatrixWorld(true);
 r.act=/slash|combo|stab/.test(action)?'atk':'loco';alignGrip(r,item,true,dt);
 poseGear(r,held,action==='bow-shoot'&&t>1.65);
}
function seek(t){
 // 動作の途中へ移動しても同じ角度になるように両手の補間を先頭から再計算。
 hunter.gripDir=hunter.gripEdge=hunter.prevBladeTip=null;
 holdWeapon(hunter,item,true);
 const frames=Math.ceil(t*60);
 for(let i=-12;i<=frames;i++)step(clamp(i/60,0,t),1/60);
 time=t;dirty=true;
}
function setMotion(){
 play(false);frame();
 const action=$('motion').value;
 duration=clips[action].duration;
 const sample=motions[item.type].find(([name])=>name===action)[2];
 $('time').max=duration;
 seek(Math.min(sample,duration-.001));
 focus.set(0,1.24,0);fitHeight=3.5;fitWidth=4.55;
 if(action==='greatsword-draw'){
  focus.set(-.36,1.14,.25);fitHeight=2.72;fitWidth=3.25;
 }else if(action==='greatsword-slash'){
  focus.set(0,1.49,0);fitHeight=3.94;fitWidth=4.55;
 }
 angle('angle');
}
function clear(reuse=false){
 if(display){display.object.removeFromParent();display.mat.dispose();display=null}
 if(standby&&!reuse){disposeHunter(standby);standby=null}
 if(hunter){
  if(reuse){
   hunter.o.removeFromParent();removeWeapon(hunter);
   hunter.offhand=null;hunter.gear=null;hunter.sword=null;hunter.bladeMat=null;
   standby=hunter;
  }else disposeHunter(hunter);
  hunter=null;
 }
 grid.visible=false;play(false);dirty=true;
}
async function show(next=mode){
 const rev=++revision;
 const reuse=next==='fit'&&(hunter||standby)?.outfit===$('sex').value+'_'+$('armor').value;
 clear(reuse);frame();
 mode=next==='compare'&&!item.art?'solo':next;
 const fit=mode==='fit',compare=mode==='compare';
 const url=new URL(location.href);
 url.searchParams.set('weapon',item.key);
 url.searchParams.set('mode',mode);
 history.replaceState(null,'',url);
 $('fit').hidden=!fit;
 $('reference').hidden=$('caption').hidden=!compare;
 if(compare){const art=$('reference').querySelector('img');art.alt='旧2D版の'+item.name;art.src='img/3d/weapons/'+item.art}
 $('name').textContent=item.name;$('mark').hidden=!item.old;
 $('stats').textContent='';status.textContent='読み込み中…';
 for(const b of document.querySelectorAll('[data-mode]')){
  b.hidden=b.dataset.mode==='compare'&&!item.art;
  pressed(b,b.dataset.mode===mode);
 }
 for(const b of $('list').children)pressed(b,b.dataset.key===item.key);
 for(const id of ['sex','armor','motion','play','time'])$(id).disabled=true;
 angle('front');
 try{
  const model=await asset(item);
  if(rev!==revision)return;
  const count=Object.values(model.parts).reduce((n,g)=>n+(g.index||g.attributes.position).count/3,0);
  $('stats').textContent=(item.old?'旧2D版の絵から':'鉄シリーズ')+'　'+count.toLocaleString('ja-JP')+' 三角形';
  if(fit)await tryOn(model,rev);
  else{display=showcase(model,item.type);scene.add(display.object)}
  if(rev!==revision)return;
  if(fit)for(const id of ['sex','armor','motion','play','time'])$(id).disabled=false;
  status.textContent='';dirty=true;
 }catch(e){
  if(rev===revision){console.error(e);status.textContent='読み込めませんでした。もう一度選んでください。'}
 }
}

function filter(){
 for(const [i,w] of items.entries())$('list').children[i].hidden=w.type!==$('kind').value;
}
function choose(w){
 item=w;
 if($('kind').value!==w.type){$('kind').value=w.type;filter()}
 show();
}
for(const w of items){
 const b=document.createElement('button'),thumb=document.createElement('canvas');
 b.dataset.key=w.key;thumb.setAttribute('aria-hidden','true');b.append(thumb,w.name);
 b.onclick=()=>choose(w);$('list').append(b);
}
for(const [type,name] of Object.entries(kinds))$('kind').add(new Option(name,type));
$('kind').value=item.type;$('kind').onchange=filter;filter();
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>show(b.dataset.mode);
for(const b of document.querySelectorAll('[data-angle]'))b.onclick=()=>angle(b.dataset.angle);
$('sex').onchange=()=>{armorOptions();show()};
$('armor').onchange=()=>show();
$('motion').onchange=setMotion;
$('time').oninput=()=>{play(false);seek(Math.min(duration-.001,+$('time').value))};
$('play').onclick=()=>play(!playing);
$('spin').onclick=()=>spinning(!spin);
$('whole').onclick=()=>{frame();angle(mode==='fit'?'angle':'front')};
$('light').onclick=()=>pressed($('light'),document.querySelector('section').classList.toggle('light'));

const pointers=new Map();
function pinch(){
 const [a,b]=pointers.values();
 return b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0;
}
function zoomAt(factor,x,y){
 const next=clamp(zoom*factor,.5,5),box=canvas.getBoundingClientRect();
 if(x!=null){
  const scale=span/box.height*(1-zoom/next);
  panX+=(x-box.left-box.width/2)*scale;
  panY-=(y-box.top-box.height/2)*scale;
 }
 zoom=next;$('zoom').value=zoom*100;dirty=true;
}
$('zoom').oninput=()=>zoomAt(+$('zoom').value/100/zoom);
$('plus').onclick=()=>zoomAt(1.25);
$('minus').onclick=()=>zoomAt(.8);
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{pointers.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId);spinning(false)};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.onpointermove=e=>{
 const prev=pointers.get(e.pointerId);if(!prev)return;
 const old=pinch(),dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;
 pointers.set(e.pointerId,e);
 if(old||e.buttons&2||e.shiftKey){
  const scale=span/canvas.clientHeight/(old?2:1);
  panX-=dx*scale;panY+=dy*scale;dirty=true;
  if(old){
   const [a,b]=pointers.values();
   zoomAt(pinch()/old,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
  }
 }else rotate(-dx*.012,dy*.012);
};
canvas.onwheel=e=>{e.preventDefault();zoomAt(Math.exp(-e.deltaY*.001),e.clientX,e.clientY)};
runPadNav({
 back(){location.href='./'},
 look(x,y){spinning(false);rotate(-x*2.6,y*1.6)},
 tab(dir){choose(items[(items.indexOf(item)+dir+items.length)%items.length])}
});
let last=0;
renderer.setAnimationLoop(now=>{
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(spin)rotate(mode==='fit'?dt*.74:0,mode==='fit'?0:dt*.8);
 if(hunter&&playing){
  time+=dt;
  if(time>=duration)seek(time%duration);
  else step(time,dt);
  dirty=true;
 }
 if(dirty){
  if(hunter){
   $('time').value=time;
   $('stamp').textContent=time.toFixed(2)+' 秒';
  }
  draw();
 }
});
window.addEventListener('pagehide',e=>{
 if(e.persisted)return;
 revision++;renderer.setAnimationLoop(null);clear();gradient.dispose();renderer.dispose();
});
await show(['fit','compare'].includes(params.get('mode'))?params.get('mode'):'solo');
// 一覧の小さな絵は、見えた武器の分だけ順番に作る（全部のモデルを一度に読み込まない）
let queue=Promise.resolve();
const seen=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){
  seen.unobserve(e.target);
  const w=items.find(w=>w.key===e.target.dataset.key);
  queue=queue.then(()=>thumbnail(w,e.target.firstChild)).catch(e=>console.warn(e));
 }
});
for(const b of $('list').children)seen.observe(b);
