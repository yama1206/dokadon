// 三面図から作った武器の3Dモデル（img/3d/weapons/）。向きは手続きの武器と同じ：+z＝刃先、-y＝刃、原点＝右手で握る所。
import {BoxGeometry,Group,MathUtils,Matrix4,Mesh,MeshToonMaterial,Quaternion,Vector3} from 'three';
import {GLTFLoader} from '../loaders/GLTFLoader.js';
const IRON=new Set(['sword','greatsword','tachi','dual','hammer','lance','bow']);
// 武器の見た目の大きさ（握る所を中心にした倍率）。狩人の背丈と武器の比率をモンハンに寄せる。当たり判定と射程には影響しない。
// ここにない大剣と弓はモデルのままの大きさ
export const WEAPON_SIZE={sword:.76,dual:.71,tachi:.88,hammer:.80,lance:.86};
const SHIELD_SIZE={sword:.80,lance:.84};
// 刃の幅（刃と峰の向き）だけの倍率。刃の中心線からの幅を縮めるので、反りは残る。握り（原点より後ろ）は細くしない
export const WEAPON_SLIM={sword:.54,dual:.54,tachi:.5};
// 武器の絵の色合い。旧2D版の絵は防具より鮮やかなので、褪せた色にして防具になじませる（1＝元のまま）。saturation＝鮮やかさ、contrast＝明暗の差（下げるほど黒が浅く白がくすむ）、brightness＝明るさ
// 元絵の黒い縁どり線を消す。黒に近い所を、まわりの色を少し暗くした色で外側から埋めていく（passes＝埋める太さ、shade＝埋めた色の暗さ）
export const WEAPON_INK={dark:45,passes:4,shade:.72};
function unink(d,w,h){
 const {dark,passes,shade}=WEAPON_INK,lum=i=>.299*d[i]+.587*d[i+1]+.114*d[i+2];
 const known=new Uint8Array(w*h);let todo=[];
 for(let p=0;p<w*h;p++)if(lum(p*4)>=dark)known[p]=1;else todo.push(p);
 for(let pass=0;pass<passes&&todo.length;pass++){
  const done=[],rest=[];
  for(const p of todo){
   const x=p%w,y=(p-x)/w;let r=0,g=0,b=0,n=0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const q=Y*w+X;
    if(known[q]===1){r+=d[q*4];g+=d[q*4+1];b+=d[q*4+2];n++}
   }
   if(n){const k=pass?1:shade;done.push([p,r/n*k,g/n*k,b/n*k])}else rest.push(p);
  }
  for(const [p,r,g,b] of done){d[p*4]=r;d[p*4+1]=g;d[p*4+2]=b;known[p]=1}
  todo=rest;
 }
}
export const WEAPON_TONE={saturation:.35,contrast:.85,brightness:.95};
function tone(map){
 const img=map?.image;if(!img?.width||Object.values(WEAPON_TONE).every(v=>v===1))return;
 const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
 const data=g.getImageData(0,0,c.width,c.height),d=data.data;unink(d,c.width,c.height);const {saturation:s,contrast:t,brightness:b}=WEAPON_TONE;
 for(let i=0;i<d.length;i+=4){const l=.299*d[i]+.587*d[i+1]+.114*d[i+2];for(let k=0;k<3;k++)d[i+k]=(128+(l+(d[i+k]-l)*s-128)*t)*b}
 g.putImageData(data,0,0);map.image=c;map.needsUpdate=true;
}
// 刃の長さだけの倍率（原点＝握りより先だけを伸ばす。握りの長さは変えない）
export const WEAPON_LENGTH={sword:1.5,dual:1.5};
function slim(geometry,f){
 const pos=geometry.attributes.position,nor=geometry.attributes.normal,n=pos.count,step=.02;
 let z0=Infinity,z1=-Infinity;for(let i=0;i<n;i++){const z=pos.getZ(i);z0=Math.min(z0,z);z1=Math.max(z1,z)}
 const bins=Math.ceil((z1-z0)/step)+1,lo=new Float32Array(bins).fill(Infinity),hi=new Float32Array(bins).fill(-Infinity);
 for(let i=0;i<n;i++){const b=Math.round((pos.getZ(i)-z0)/step),y=pos.getY(i);lo[b]=Math.min(lo[b],y);hi[b]=Math.max(hi[b],y)}
 // 中心線は近くの段と平均してなめらかにする
 const mid=[...lo].map((v,b)=>isFinite(v)?(v+hi[b])/2:null),center=mid.map((_,b)=>{let s=0,c=0;for(let k=b-3;k<=b+3;k++)if(mid[k]!=null){s+=mid[k];c++}return c?s/c:0});
 for(let i=0;i<n;i++){
  const z=pos.getZ(i),k=1+(f-1)*Math.min(1,Math.max(0,z/.15)),c=center[Math.round((z-z0)/step)];
  pos.setY(i,c+(pos.getY(i)-c)*k);
  if(nor){const x=nor.getX(i),y=nor.getY(i)/k,w=nor.getZ(i),l=Math.hypot(x,y,w)||1;nor.setXYZ(i,x/l,y/l,w/l)}
 }
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
}
// 旧2D版の絵から作った武器。ゲームの大型獣のIDと、モデルの名前の頭
const BEAST={meadow_bull:'bull',boar:'boar',rhino:'rhino',wolf:'wolf',stag_beetle:'stag',forest_rabbit:'rabbit',giant_frog:'frog',hydra:'hydra',venomKing:'venom',turtle:'turtle',aquarios:'sea',thunderEel:'eel',
 mole:'mole',centipede:'centi',grados:'grados',volcano_dragon:'volcano',felgnas:'felg',crimson_serpent:'serpent',ice_ape:'ape',frost_wyvern:'wyvern',yomi_samurai:'samurai',abyss_spider:'spider'};
// まだ専用の3Dが無い大型獣の武器は、似た武器で代わりをする。専用の3Dができたら、上の BEAST に足せばそちらになる。ここに無い物は鉄の武器の形
// skull は旧2D版の「首なし騎士」の武器。骨と青い火なので、骨竜に使う
const STAND_IN={mushroom:'frog',eternal_beast:'ape',bone_dragon:'skull',giant_scorpion:'stag',sidewinder:'serpent',cassowary:'rabbit',wolverine:'mole',marlin:'eel',manta:'sea',anteater:'boar',musk_ox:'bull',
 armadillo:'rhino',flower_dragon:'spider',hermit_crab:'turtle',dune_horn:'rhino',pangolin:'mole',stone_lion:'wolf',plumed_serpent:'sea',griffon:'wyvern',basilisk:'serpent',kama_mantis:'stag',salamander:'sea'};
// 大型獣のIDがデータに入っていない武器
const BY_ID={bull_gs:'bull_gs',stag_gs:'stag_gs',rabbit_gs:'rabbit_gs',wolf_lance:'wolf_lance',frog_lance:'frog_lance',beetle_gs:'stag_gs',beetle_hammer:'stag_hammer'};
const cache=new Map();
export function weaponModelKey(item){
 if(!item||!IRON.has(item.type))return null;
 if(/^(starter$|practice_|iron_|stone_)/.test(item.id))return 'iron_'+item.type;
 if(BY_ID[item.id])return BY_ID[item.id];
 if(item.id.startsWith('bee_'))return 'venom_'+(item.type==='greatsword'?'gs':item.type); // 蜂針の武器は、毒蟲の武器の形を借りる
 const beast=Object.hasOwn(BEAST,item.boss??'')?BEAST[item.boss]:STAND_IN[item.boss];
 return beast?beast+'_'+(item.type==='greatsword'?'gs':item.type):'iron_'+item.type;
}
// 読み込めた時は {map, parts:{blade, shield?, saya?, arrow?, string?}}、モデルがない・読めない時は null（前の形で表示する）
export function loadWeaponModel(item,version=''){
 const key=weaponModelKey(item);if(!key)return Promise.resolve(null);
 return loadWeaponAsset(key,version);
}
// 旧2D版の双剣は片手剣の絵を両手に持つ形だったので、片手剣のモデルから刃だけを使う
export function loadWeaponAsset(key,version=''){
 const type=key.split('_')[1],twin=type==='dual'&&key!=='iron_dual',file=twin?key.replace('_dual','_sword'):key;
 if(!cache.has(key))cache.set(key,new GLTFLoader().loadAsync(`img/3d/weapons/${file}.glb${version}`).then(gltf=>{
  const parts={};let map=null;
  gltf.scene.traverse(m=>{if(m.isMesh){parts[m.name]=m.geometry;map=m.material.map}});
  if(!parts.blade)throw new Error('武器の形がありません');
  if(twin)delete parts.shield;
  tone(map);
  const size=WEAPON_SIZE[type];
  if(size)for(const [name,geometry] of Object.entries(parts)){const s=name==='shield'?SHIELD_SIZE[type]:size;geometry.scale(s,s,s)}
  if(WEAPON_SLIM[type])for(const name of ['blade','saya'])if(parts[name])slim(parts[name],WEAPON_SLIM[type]);
  if(WEAPON_LENGTH[type]&&parts.blade){
   const pos=parts.blade.attributes.position,nor=parts.blade.attributes.normal,L=WEAPON_LENGTH[type];
   for(let i=0;i<pos.count;i++){const z=pos.getZ(i);if(z>0){pos.setZ(i,z*L);if(nor){const x=nor.getX(i),y=nor.getY(i),w=nor.getZ(i)/L,l=Math.hypot(x,y,w)||1;nor.setXYZ(i,x/l,y/l,w/l)}}}
   parts.blade.computeBoundingBox();parts.blade.computeBoundingSphere();
  }
  return {key,map,parts};
 }).catch(error=>{cache.delete(key);console.warn('武器の3Dモデルを読み込めません',key,error);return null}));
 return cache.get(key);
}

// 盾と弓の置き方。毎フレーム、関節の姿勢が決まった後に呼ぶ（自分も仲間も同じ計算なので、通信で送る必要はない）
const basis=(x,y,z)=>new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(...x),new Vector3(...y),new Vector3(...z)));
const SHIELD_ARM=basis([1,0,0],[0,0,-1],[0,1,0]), SHIELD_FRONT=basis([0,0,1],[1,0,0],[0,1,0]);
const BOW_HAND=basis([-1,0,0],[0,1,0],[0,0,-1]), BOW_TILT=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-.35).multiply(BOW_HAND);
const BOW_BACK=basis([0,0,-1],[.5,.866,0],[.866,-.5,0]);
const at=new Vector3(),hand=new Vector3(),dir=new Vector3(),root=new Quaternion(),q=new Quaternion();
const UP=new Vector3(0,1,0),FORWARD=new Vector3(0,0,1),nock=new Vector3(),end=new Vector3(),line=new Vector3();
// 弓に弦（上下2本）とつがえた矢をつける。引くほど弓の両端が手前へしなる（同じ材料の矢は細いので、しなりの影響は見えない）
export function rigBow(bow,parts){
 if(!parts.string)return bow;
 parts.string.computeBoundingBox();parts.arrow.computeBoundingBox();
 const {min,max}=parts.string.boundingBox,bend={value:0},half=Math.max(max.y,-min.y);
 bow.material.onBeforeCompile=shader=>{shader.uniforms.bowBend=bend;
  shader.vertexShader='uniform float bowBend;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  float limb=transformed.y/${half.toFixed(4)};transformed.z+=bowBend*.16*limb*limb;transformed.y*=1.-bowBend*.12*abs(limb);`)};
 const cord=new MeshToonMaterial({color:0xe3d8c6,gradientMap:bow.material.gradientMap}),shape=new BoxGeometry(.007,1,.007);
 const strings=[max.y,min.y].map(y=>{const m=new Mesh(shape,cord);m.userData.y=y;bow.add(m);return m});
 const arrow=new Mesh(parts.arrow,bow.material);arrow.visible=false;bow.add(arrow);
 bow.userData.string={bend,strings,arrow,tail:parts.arrow.boundingBox.min.z,rest:(min.z+max.z)/2,pull:0,held:false,last:new Vector3(),time:0,freed:0};
 return bow;
}
// 右手が弦の線の上にある間は弦が手についてくる。手が横へ外れるか loose の時に放して、弦はふるえて戻る
function poseString(hunter,bow,inHand,loose){
 const s=bow.userData.string;if(!s)return;
 const now=performance.now()/1000,dt=Math.min(.05,now-s.time);s.time=now;
 bow.updateWorldMatrix(true,false);
 bow.worldToLocal(hunter.J.handR.localToWorld(nock.set(0,-.075,.01)));
 const held=Boolean(inHand&&!loose&&nock.z>s.rest&&nock.z<1&&Math.abs(nock.x)<(s.held?.16:.14)&&Math.abs(nock.y)<.3);
 if(s.held&&!held)s.freed=now;
 s.held=held;s.pull=held?Math.min(1,s.pull+dt/.05):0;
 if(held){nock.set(nock.x*s.pull,nock.y*s.pull,s.rest+(nock.z-s.rest)*s.pull);s.last.copy(nock)}
 else{const age=now-s.freed;nock.set(0,0,s.rest+(inHand&&age<.5?(s.last.z-s.rest)*.16*Math.exp(-age*11)*Math.cos(age*75):0))}
 const bend=s.bend.value=MathUtils.clamp((nock.z-s.rest)/.6,-.2,1);
 for(const m of s.strings){
  end.set(0,m.userData.y*(1-bend*.12),s.rest+bend*.16);line.subVectors(end,nock);
  const length=line.length();m.position.copy(nock).addScaledVector(line,.5);m.scale.y=length;m.quaternion.setFromUnitVectors(UP,line.divideScalar(length));
 }
 s.arrow.visible=held&&s.pull>.5;
 if(s.arrow.visible){line.copy(nock).negate().normalize();s.arrow.quaternion.setFromUnitVectors(FORWARD,line);s.arrow.position.copy(nock).addScaledVector(line,-s.tail)}
}
export function poseGear(hunter,inHand,loose=false){
 const gear=hunter.gear,o=hunter.o;if(!gear?.shield&&!gear?.bow)return;
 o.updateMatrixWorld(true);o.getWorldQuaternion(root).invert();
 const arm=hunter.J.fArmL;
 o.worldToLocal(hunter.J.handL.getWorldPosition(hand));o.worldToLocal(arm.getWorldPosition(at));
 dir.subVectors(hand,at).normalize();
 const raised=MathUtils.smoothstep(dir.z,.3,.65);
 if(gear.shield){
  const m=gear.shield;if(m.parent!==o)o.add(m);
  // 武器を構えて前腕を上げているほど、盾を体の正面へ向けて立てる。腕を下げている時と納刀中は前腕に沿わせる
  const front=inHand?MathUtils.smoothstep(dir.y,-.8,-.4):0;gear.front=(gear.front??front)+(front-(gear.front??front))*.2;
  arm.getWorldQuaternion(q).premultiply(root);
  m.position.set(.085,-.13,0).applyQuaternion(q).add(at);
  hand.z+=.11;hand.y+=.04;m.position.lerp(hand,gear.front);
  m.quaternion.copy(q).multiply(SHIELD_ARM).slerp(SHIELD_FRONT,gear.front);
 }
 if(gear.bow){
  const m=gear.bow;if(m.parent!==o)o.add(m);
  // 背中と左手の間は、少しずつ動かす
  gear.held=MathUtils.clamp((gear.held??(inHand?1:0))+(inHand?.14:-.14),0,1);
  const held=MathUtils.smoothstep(gear.held,0,1);
  if(held<1){
   hunter.J.chest.getWorldQuaternion(q).premultiply(root);
   o.worldToLocal(hunter.J.chest.localToWorld(m.position.set(-.12,.10,-.22)));
   m.quaternion.copy(q).multiply(BOW_BACK);
  }
  if(held>0){
   m.position.lerp(hand.addScaledVector(dir,.07),held);
   m.quaternion.slerp(q.copy(BOW_TILT).slerp(BOW_HAND,raised),held);
  }
  poseString(hunter,m,inHand,loose);
 }
}
