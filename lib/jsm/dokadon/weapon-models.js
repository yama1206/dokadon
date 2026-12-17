// 三面図から作った武器の3Dモデル（img/3d/weapons/）。向きは手続きの武器と同じ：+z＝刃先、-y＝刃、原点＝右手で握る所。
import {BoxGeometry,Group,MathUtils,Matrix4,Mesh,MeshToonMaterial,Quaternion,Vector3} from 'three';
import {GLTFLoader} from '../loaders/GLTFLoader.js';
const IRON=new Set(['sword','greatsword','tachi','dual','hammer','lance','bow']);
const cache=new Map();
export function weaponModelKey(item){
 return item&&IRON.has(item.type)&&/^(starter$|practice_|iron_|stone_)/.test(item.id)?'iron_'+item.type:null;
}
// 読み込めた時は {map, parts:{blade, shield?, saya?, arrow?, string?}}、モデルがない・読めない時は null（前の形で表示する）
export function loadWeaponModel(item,version=''){
 const key=weaponModelKey(item);if(!key)return Promise.resolve(null);
 return loadWeaponAsset(key,version);
}
// ギャラリー専用の試作も同じ形式で読む。狩りのID対応表には加えない。
export function loadWeaponAsset(key,version=''){
 if(!cache.has(key))cache.set(key,new GLTFLoader().loadAsync(`img/3d/weapons/${key}.glb${version}`).then(gltf=>{
  const parts={};let map=null;
  gltf.scene.traverse(m=>{if(m.isMesh){parts[m.name]=m.geometry;map=m.material.map}});
  if(!parts.blade)throw new Error('武器の形がありません');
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
  if(inHand){
   m.position.copy(hand).addScaledVector(dir,.07);
   m.quaternion.copy(BOW_TILT).slerp(BOW_HAND,raised);
  }else{
   hunter.J.chest.getWorldQuaternion(q).premultiply(root);
   o.worldToLocal(hunter.J.chest.localToWorld(m.position.set(-.12,.10,-.22)));
   m.quaternion.copy(q).multiply(BOW_BACK);
  }
  poseString(hunter,m,inHand,loose);
 }
}
