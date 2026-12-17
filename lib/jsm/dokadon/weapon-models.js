// 三面図から作った武器の3Dモデル（img/3d/weapons/）。向きは手続きの武器と同じ：+z＝刃先、-y＝刃、原点＝右手で握る所。
import {MathUtils,Matrix4,Quaternion,Vector3} from 'three';
import {GLTFLoader} from '../loaders/GLTFLoader.js';
const IRON=new Set(['sword','greatsword','tachi','dual','hammer','lance','bow']);
const cache=new Map();
export function weaponModelKey(item){
 return item&&IRON.has(item.type)&&/^(starter$|practice_|iron_|stone_)/.test(item.id)?'iron_'+item.type:null;
}
// 読み込めた時は {map, parts:{blade, shield?, saya?, arrow?}}、モデルがない・読めない時は null（前の形で表示する）
export function loadWeaponModel(item,version=''){
 const key=weaponModelKey(item);if(!key)return Promise.resolve(null);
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
export function poseGear(hunter,inHand){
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
 }
}
