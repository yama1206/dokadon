// 狩りと武器ギャラリーは同じ握り位置・両手の向き・背負う位置を使う。
import * as T from 'three';
import {rigBow} from './weapon-models.js?v=0.173.0';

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
// 戦鎚は柄を右肩に出し、頭を左腰の後ろへ下げる。打つ面は左右へ向けて、体に当てない
const HAMMER_BACK=(()=>{
 const tip=V(.42,-.90,-.09).normalize(),normal=V(0,0,-1).addScaledVector(tip,-V(0,0,-1).dot(tip)).normalize(),width=V().crossVectors(tip,normal);
 return new T.Matrix4().makeBasis(normal,width,tip).setPosition(-.19,.30,-.21);
})();
// 片手剣は納刀すると左の腰に下げる（柄が前、切っ先が後ろ下がり）。ほかの武器は背中に負う
const SW_HIP=(()=>{const m=new T.Matrix4(),z=V(.14,-.42,-.9).normalize(),x=V(1,0,0).addScaledVector(z,-z.x).normalize(),y=V().crossVectors(z,x);m.makeBasis(x,y,z);m.setPosition(.18,.08,.07);return m})();
export function sheatheWeapon(J,blade,type,side=0){
 if(type==='sword'){J.hips.add(blade);blade.applyMatrix4(SW_HIP);return}
 J.chest.add(blade);blade.applyMatrix4(type==='greatsword'?GREATSWORD_BACK:type==='dual'?DUAL_BACK[side<0?1:0]:type==='hammer'?HAMMER_BACK:SW_BACK);
}
// 背中や腰から手へ：抜いた瞬間の場所から手の中まで、CARRY 秒で動かす（一瞬で飛び移らないように）。
// 当たりの判定が始まる前に終わる長さにする
const CARRY=.13,carried=new T.Matrix4(),carryP=V(),carryQ=new T.Quaternion(),carryS=V();
// from：抜く直前の刃の行列（世界の座標）。blade はもう手に付いていること
export function startCarry(blade,from){
 if(!from)return;
 blade.parent.updateWorldMatrix(true,false);
 carried.copy(blade.parent.matrixWorld).invert().multiply(from).decompose(carryP,carryQ,carryS);
 blade.userData.carry={t:0,p:carryP.clone(),q:carryQ.clone(),restP:blade.position.clone(),restQ:blade.quaternion.clone()};
}
// 持ち方の計算（毎コマ少しずつ寄せる）の前に、途中の場所を本来の持ち方へ戻しておく
export function restCarry(blade){const c=blade?.userData.carry;if(c){blade.position.copy(c.restP);blade.quaternion.copy(c.restQ)}}
export function easeCarry(blade,dt){
 const c=blade?.userData.carry;if(!c)return;
 c.restP.copy(blade.position);c.restQ.copy(blade.quaternion);c.t+=dt;
 if(c.t>=CARRY){blade.userData.carry=null;return}
 const k=T.MathUtils.smoothstep(c.t,0,CARRY);
 blade.position.lerpVectors(c.p,c.restP,k);blade.quaternion.slerpQuaternions(c.q,c.restQ,k);
}
export function holdWeapon(H,weapon,inHand){
 for(const [blade,hand,side] of [[H.sword,H.J.handR,1],[H.offhand,H.J.handL,-1]]){
  if(!blade)continue;
  let from=null;if(inHand&&H.inHand===false){blade.updateWorldMatrix(true,false);from=blade.matrixWorld.clone()}
  blade.userData.carry=null;
  blade.scale.set(1,1,1);blade.position.set(0,0,0);blade.quaternion.identity();
  if(inHand){
   // 手の骨は形を整えるため縦に縮めてある。間に「握り」をはさんで縮みを打ち消し、武器を回しても形がゆがまないようにする
   const key=side>0?'gripR':'gripL',grip=H[key]||(H[key]=new T.Group());
   hand.add(grip);grip.position.set(0,H.skinned?-.075:-.05,.01);grip.scale.set(1/hand.scale.x,1/hand.scale.y,1/hand.scale.z);
   grip.add(blade);startCarry(blade,from)}
  else sheatheWeapon(H.J,blade,weapon.type,side<0?-.20:0)
 }
 H.inHand=inHand;
}
// 動きのファイルの人は、武器をこぶしの親指の側（右手の骨の +x、左手は -x）へ伸ばして握っている。
// 刃（武器の -y）はこぶしの向き（手の骨の -y）が基本。片手剣・双剣・太刀はいつもこの向きで、構えた時に刃が下を向く
const fist=side=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0,0,-side),V(0,1,0),V(side,0,0)));
const FIST_R=fist(1),FIST_L=fist(-1),EDGE_TURNS=new Set(['greatsword','hammer']);
const REST={greatsword:[.72,-.1,.66],tachi:[.72,-.1,.66],hammer:[.75,-.3,-.45]};
const goal=new T.Quaternion(),palm=new T.Quaternion(),basis=new T.Matrix4();
// H.motionGrip は今の動きの持ち方（fist・front・up）。手付けの姿勢の間は null で、武器ごとの決まった向きへ戻る
export function alignGrip(H,weapon,authored,dt){
 restCarry(H.sword);restCarry(H.offhand);turnGrip(H,weapon,authored,dt);easeCarry(H.sword,dt);easeCarry(H.offhand,dt);
}
function turnGrip(H,weapon,authored,dt){
 const blade=H.sword;if(!H.inHand||!H.skinned||blade.parent!==H.gripR)return;
 const grip=authored?H.motionGrip:null,follow=Math.min(1,dt*(authored?18:10));
 if(!grip){
  // 手付けの姿勢へ戻る間は、つなぎ終わるまで今の持ち方のまま
  if(authored)return;
  goal.setFromUnitVectors(V(0,0,1),V(...(REST[weapon.type]||[0,0,1])).normalize());
  blade.quaternion.slerp(goal,follow);H.offhand?.quaternion.slerp(goal.identity(),follow);
  H.gripEdge=H.prevBladeTip=null;return;
 }
 if(weapon.type==='lance'&&!H.motionPlayback?.endsWith('lance-sweep')){
  // 槍は手首が返っても、穂先を正面（上段突きは少し上）へ向けておく
  H.gripR.getWorldQuaternion(palm).invert();H.o.getWorldQuaternion(goal);
  const ahead=V(0,grip==='up'?.3:.03,1).normalize().applyQuaternion(goal).applyQuaternion(palm);
  blade.quaternion.slerp(goal.setFromUnitVectors(V(0,0,1),ahead),Math.min(1,dt*30));return;
 }
 if(EDGE_TURNS.has(weapon.type)){
  // 振り下ろす間だけ、刃を振る方向へ合わせる。振りかぶり・構え・歩きでは基本の向きに戻す（そうしないと刃と峰が逆のまま残る）
  H.gripEdge??=V(0,-1,0);
  const tip=blade.localToWorld(V(0,0,1.4)),axis=V(1,0,0),edge=V(0,-1,0);
  if(H.prevBladeTip&&dt>0){
   const v=tip.clone().sub(H.prevBladeTip).divideScalar(dt).applyQuaternion(H.gripR.getWorldQuaternion(palm).invert());
   v.x=0;if((H.act??'atk').startsWith('atk')&&v.length()>8&&v.y<0)edge.copy(v.normalize());
   H.gripEdge.lerp(edge,Math.min(1,dt*18));
  }
  H.prevBladeTip=tip;
  const back=H.gripEdge.setX(0).clone().negate();if(back.lengthSq()<1e-6)back.set(0,1,0);
  goal.setFromRotationMatrix(basis.makeBasis(V().crossVectors(back.normalize(),axis),back,axis));
 }else goal.copy(FIST_R);
 blade.quaternion.slerp(goal,follow);H.offhand?.quaternion.slerp(FIST_L,follow);
}
