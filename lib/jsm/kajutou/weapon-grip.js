// 狩りと武器ギャラリーは同じ握り位置・両手の向き・背負う位置を使う。
import * as T from 'three';
import {rigBow} from './weapon-models.js?v=0.119.10';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
// 三面図から作ったモデルがある武器（鉄シリーズと旧2D版の武器）。盾・鞘も同じ材料なので、溜めの光は武器ごとにまとめて光る
export function buildModelSword(model,gtex){
 const sw=new T.Group(),bm=new T.MeshToonMaterial({map:model.map,gradientMap:gtex});sw.name='sword';
 const mesh=name=>{if(!model.parts[name])return null;const m=new T.Mesh(model.parts[name],bm);m.name=name;m.castShadow=true;return m};
 // 弓は左手に持つので、右手の武器（sw）には入れず poseGear で置く
 const blade=mesh('blade'),bow=model.key.endsWith('_bow');if(!bow)sw.add(blade);
 return {sword:sw,bladeMat:bm,gear:{shield:mesh('shield'),saya:mesh('saya'),bow:bow?rigBow(blade,model.parts):null},arrow:model.parts.arrow||null}}
// 鞘は背中につける。盾と弓は poseGear が毎フレーム置く
export function mountGear(J,gear){
 if(gear?.saya){J.chest.add(gear.saya);gear.saya.position.set(0,0,0);gear.saya.quaternion.identity();gear.saya.applyMatrix4(SW_BACK)}
}

export const SW_BACK=(()=>{const m=new T.Matrix4(),z=V(0.32,-0.95,0).normalize(),y=V(0,0,-1),x=V().crossVectors(y,z).normalize();y.crossVectors(z,x);m.makeBasis(x,y,z);m.setPosition(-0.2,0.32,-0.2);return m})();
// 大剣は幅広い刀身の平を背中に沿わせ、右肩から左腰へ斜めに渡す。
const GREATSWORD_BACK=(()=>{
 const tip=V(.68,-.73,-.04).normalize();
 const width=V().crossVectors(tip,V(0,0,-1)).normalize();
 const normal=V().crossVectors(width,tip);
 return new T.Matrix4().makeBasis(normal,width,tip).setPosition(-.26,.35,-.25);
})();
// 双剣は両肩から反対の腰へ、背中で交差させる。2本目は左右を鏡にした向きで、少しだけ後ろに重ねる
const DUAL_BACK=[1,-1].map(s=>{
 const tip=V(.60*s,-.80,-.05).normalize(),width=V().crossVectors(tip,V(0,0,-1)).normalize().multiplyScalar(s),normal=V().crossVectors(width,tip);
 return new T.Matrix4().makeBasis(normal,width,tip).setPosition(-.23*s,.27,s>0?-.115:-.145);
});
// 戦鎚は頭を右肩の後ろに上げ、柄を左腰へ下ろす。打つ面は背中と平行にして、体に当てない
const HAMMER_BACK=(()=>{
 const tip=V(-.50,.86,-.06).normalize(),normal=V(0,0,-1).addScaledVector(tip,-V(0,0,-1).dot(tip)).normalize(),width=V().crossVectors(tip,normal);
 return new T.Matrix4().makeBasis(normal,width,tip).setPosition(.17,-.36,-.235);
})();
// 片手剣は納刀すると左の腰に下げる（柄が前、切っ先が後ろ下がり）。ほかの武器は背中に負う
const SW_HIP=(()=>{const m=new T.Matrix4(),z=V(.14,-.42,-.9).normalize(),x=V(1,0,0).addScaledVector(z,-z.x).normalize(),y=V().crossVectors(z,x);m.makeBasis(x,y,z);m.setPosition(.18,.08,.07);return m})();
export function sheatheWeapon(J,blade,type,side=0){
 if(type==='sword'){J.hips.add(blade);blade.applyMatrix4(SW_HIP);return}
 J.chest.add(blade);blade.applyMatrix4(type==='greatsword'?GREATSWORD_BACK:type==='dual'?DUAL_BACK[side<0?1:0]:type==='hammer'?HAMMER_BACK:SW_BACK);
}
export function holdWeapon(H,weapon,inHand){
 for(const [blade,hand,side] of [[H.sword,H.J.handR,1],[H.offhand,H.J.handL,-1]]){
  if(!blade)continue;
  blade.scale.set(1,1,1);blade.position.set(0,0,0);blade.quaternion.identity();
  if(inHand){
   // 手の骨は形を整えるため縦に縮めてある。間に「握り」をはさんで縮みを打ち消し、武器を回しても形がゆがまないようにする
   const key=side>0?'gripR':'gripL',grip=H[key]||(H[key]=new T.Group());
   hand.add(grip);grip.position.set(0,H.skinned?-.075:-.05,.01);grip.scale.set(1/hand.scale.x,1/hand.scale.y,1/hand.scale.z);
   grip.add(blade)}
  else sheatheWeapon(H.J,blade,weapon.type,side<0?-.20:0)
 }
 H.inHand=inHand;
}
// もんだんモーション中は、両手で握る向きに武器をそろえる（右手から左手への向きの逆が刃の向き）
const SWORD_FIST=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0,0,-1),V(0,1,0),V(1,0,0)));
const TWO_HAND={greatsword:true,tachi:true};
const GRIP_DEFAULT={greatsword:[.72,-.1,.66],tachi:[.72,-.1,.66],hammer:[.75,-.3,-.45]};
export function alignGrip(H,weapon,authored,dt){
 const blade=H.sword;if(!H.inHand||!H.skinned||blade.parent!==H.gripR)return;
 H.gripDir??=V(...(GRIP_DEFAULT[weapon.type]||[0,0,1])).normalize();
 let target=V(0,0,1);
 if(authored&&TWO_HAND[weapon.type]){
  const r=H.J.handR.getWorldPosition(V()),l=H.J.handL.getWorldPosition(V());
  if(r.distanceTo(l)<.3){const q=H.J.handR.getWorldQuaternion(new T.Quaternion()).invert();H.gripDir.lerp(r.sub(l).normalize().applyQuaternion(q),Math.min(1,dt*14)).normalize()}
  target=H.gripDir;
  // 刃の向き（刃先＝剣の -y）を振る方向へ向ける。止まっている間は前の向きを保つ
  H.gripEdge??=V(0,-1,0);
  const tip=blade.localToWorld(V(0,0,1.4)),gq=H.gripR.getWorldQuaternion(new T.Quaternion()).invert();
  if(H.prevBladeTip&&dt>0){
   const v=tip.clone().sub(H.prevBladeTip).divideScalar(dt).applyQuaternion(gq);
   v.addScaledVector(target,-v.dot(target));
   if(v.length()>1.6)H.gripEdge.lerp(v.normalize(),Math.min(1,dt*12)).normalize();
  }
  H.prevBladeTip=tip;
  const z=target.clone().normalize(),y=H.gripEdge.clone().addScaledVector(z,-H.gripEdge.dot(z));
  if(y.lengthSq()<1e-6){y.set(0,Math.abs(z.y)<.9?1:0,Math.abs(z.y)<.9?0:1);y.addScaledVector(z,-y.dot(z))}
  y.normalize().negate();const x=V().crossVectors(y,z).normalize();
  const goalE=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  blade.quaternion.slerp(goalE,Math.min(1,dt*18));return;
 }
 // 片手剣で斬る間は、手の骨の +x の向きへ刃を伸ばし、刃をこぶしの向き（手の骨の -y）へ向ける。
 // 手のひらの向き（+z）に刃を出すと手首の返しが剣に伝わらず、振りかぶりでも振り下ろしでも剣が腕と直角のまま回るだけになる。
 // 構え・ガード・抜刀は今までの +z の向きのほうが自然なので、攻撃中だけにする
 if(authored&&weapon.type==='sword'&&H.act?.startsWith('atk')){blade.quaternion.slerp(SWORD_FIST,Math.min(1,dt*18));return}
 const goal=new T.Quaternion().setFromUnitVectors(V(0,0,1),target.clone().normalize());
 blade.quaternion.slerp(goal,Math.min(1,dt*(authored?18:10)));
}
