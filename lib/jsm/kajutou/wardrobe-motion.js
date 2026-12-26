<<<<<<< HEAD
import {applyWeaponMotion} from './weapon-motion.js';
=======
import {applyWeaponMotion} from './weapon-motion.js?v=0.157.0';
>>>>>>> origin/main
import {HN} from './hunter-rig.js?v=0.157.0';
import {applyGait,gaitStride,loadHunterMotions,PALM} from './hunter-motions.js?v=0.157.0';

// 武器ごとの動き：[動きの名前, よび名, 武器目録で止めて見せる時刻]
const carried=(draw,sheathe,stance)=>[[stance,'構え',.05],[draw,'抜刀',.6],[sheathe,'納刀',.2]];
const back=stance=>carried('back-draw','back-sheathe',stance);
export const weaponActions={
 greatsword:[['great-chop','ため斬り',.7],['great-chop2','強ため斬り',.68],['great-finish','真ため斬り',.3],['great-side','なぎ払い',.55],['great-tackle','タックル',.15],['great-guard','ガード',.6],...back('great-stance')],
 tachi:[['tachi-down','縦斬り',.48],['tachi-thrust','突き',.35],['tachi-rise','斬り上げ',.45],['tachi-cross','気刃斬り2',.43],['tachi-spin','気刃斬り3',.5],...back('tachi-stance')],
 sword:[['sword-chop','斬り下ろし',.36],['sword-side','横斬り',.25],['sword-finish','剣盾コンボ',.2],['sword-rush','突進斬り',.25],['sword-return','斬り返し',.23],['shield-bash','盾で打つ',.13],...carried('sword-draw','sword-sheathe','shield-idle')],
 dual:[['dual-open','二連斬り',.25],['dual-close','斬り返し',.23],['dual-spin','回転斬り',.33],['dual-rush','突進連斬',.23],['dual-dance','乱舞',.38],['dual-demon','鬼人化',.6],...back('dual-idle')],
 hammer:[['hammer-chop','縦振り',.5],['hammer-chop2','縦振り2',.43],['hammer-rise','かち上げ',.7],['hammer-side','横殴り',.63],['hammer-charge','溜め',.5],...back('great-stance')],
 lance:[['lance-mid','中段突き',.2],['lance-deep','踏み込み突き',.25],['lance-high','上段突き',.25],['lance-sweep','なぎ払い',.23],['shield-idle','構え',.4],['shield-bash','ガード',.4],['back-sheathe','納刀',.2]],
 bow:[['bow-shoot','射撃',.9],['back-sheathe','納刀',.2]]
};
export const actions={
 idle:'待機',walk:'歩行',jog:'小走り',run:'走行',sprint:'全力疾走','run-stop':'走って止まる',backward:'後ろ歩き',bind:'Tポーズ','great-stance':'構え',
 'great-chop':'大剣','great-side':'大剣（なぎ払い）','tachi-down':'太刀','sword-finish':'片手剣','dual-dance':'双剣',
 'lance-deep':'槍','hammer-chop':'ハンマー','bow-shoot':'弓',
 flinch:'ひるみ',knockdown:'吹き飛び','roll-moving':'回避',slide:'すべり込み',jump:'ジャンプ・着地',crouch:'しゃがみ',
 'great-guard':'ガード','back-draw':'抜刀','back-sheathe':'納刀',tend:'手当て',dizzy:'気絶',death:'戦闘不能'
};
export const loadClips=()=>loadHunterMotions(HN,Object.values(weaponActions).flat().map(([motion])=>({motion})));
// Original workshop gait. The knee flexes as the leg swings behind the hips.
export function backwardLegs(J,phase){
 for(const [side,sign] of [['L',1],['R',-1]]){
  J['thigh'+side].rotation.set(-.42*sign*Math.sin(phase),0,.052*sign);
  J['shin'+side].rotation.set(.46*Math.max(0,-sign*Math.cos(phase)),0,0);
  J['foot'+side].rotation.set(0,0,0);
 }
}
// One leg of the walk. The ankle follows the ground in stance and swings forward raised; the heel lands first
// and the step ends on the ball of the foot. phase: this leg's own phase, a and b: thigh and shin lengths.
const smooth=(x,from,to)=>{const t=Math.max(0,Math.min(1,(x-from)/(to-from)));return t*t*(3-2*t)};
export function stepLeg(phase,a,b,{reach=.325,drop=.05,clearance=.12,roll=1}={}){
 const step=Math.sin(phase),lift=Math.max(0,Math.cos(phase)),stance=Math.cos(phase)<0;
 const toeOff=.44*smooth(-step,stance?.35:-.2,1),strike=.20*smooth(step,stance?.72:.45,1);
 const p=(toeOff-strike)*roll,c=Math.cos(p),n=Math.sin(p);
 // The point that stays on the ground, seen from the ankle: the ball of the foot, or the heel.
 const [py,pz]=p>0?[-.094,.112]:[-.119,-.05];
 const z=step*reach+pz-(py*n+pz*c),y=a+b-drop-clearance*lift-(py-(py*c-pz*n));
 const d=Math.max(Math.abs(a-b)+.001,Math.min(a+b-.001,Math.hypot(y,z)));
 const knee=Math.PI-Math.acos(Math.max(-1,Math.min(1,(a*a+b*b-d*d)/(2*a*b))));
 const hip=-Math.atan2(z,y)-Math.acos(Math.max(-1,Math.min(1,(a*a+d*d-b*b)/(2*a*d))));
 return [hip,knee,p-hip-knee];
}
export function animate(r,action,time,clips){
 const {J,body,pivot}=r;
 r.bindPose??=HN.map(n=>J[n].quaternion.clone());
 pivot.rotation.set(0,0,0);body.position.set(0,-.6,0);body.quaternion.identity();
 for(const [i,n] of HN.entries()){
  if(action==='bind')J[n].quaternion.copy(r.bindPose[i]);
  else J[n].quaternion.identity();
 }
 const clip=clips[action],speed={walk:1.5,backward:2,jog:2.9,run:6.4,sprint:8.8}[action]||0;
 let lift=0,grounded=false;
 if(speed&&action!=='backward'&&applyGait(r,clips,speed,time*speed/gaitStride(clips,speed))){
  // 狩りと同じ、測った人の動き。足の高さも動きに入っている
  grounded=true;
 }else if(clip){
  applyWeaponMotion(r,clip,time%clip.duration);
 }else if(action==='idle'){
  for(const [name,rotation] of Object.entries(r.clothes.idlePose)){
   J[name].rotation.fromArray(rotation);
  }
  J.spine.rotation.x=.019*Math.sin(time*3);
 }else if(action==='backward'){
  const phase=time*5;
  backwardLegs(J,phase);
  for(const [side,sign] of [['L',1],['R',-1]]){
   const wave=sign*Math.sin(phase);
   J['uArm'+side].rotation.set(.28*wave-.06,.06*sign,.19*sign);
   J['fArm'+side].rotation.set(-.19-.14*Math.abs(wave),PALM.forearm*sign,0);
   J['hand'+side].rotation.y=PALM.hand*sign;
  }
  J.spine.rotation.x=.019*Math.sin(time*3);
 }else if(action==='walk'){
  const thigh=J.shinL.position.length(),shin=J.footL.position.length();
  const phase=time*2*Math.PI*speed/2;
  const drop=.042-.022*Math.cos(2*phase),swing=Math.sin(phase),sway=Math.cos(phase);
  body.position.y-=drop;
  J.hips.rotation.set(0,-.075*swing,.022*sway);
  J.spine.rotation.set(.03,.085*swing,-.022*sway);J.chest.rotation.set(.01,.06*swing,0);J.head.rotation.set(-.03,-.07*swing,0);
  for(const [side,sign] of [['L',1],['R',-1]]){
   const step=sign*swing,[hip,knee,ankle]=stepLeg(phase+(sign>0?0:Math.PI),thigh,shin,{drop});
   J['thigh'+side].rotation.set(hip,.075*swing,-.025*sign);
   J['shin'+side].rotation.x=knee;
   J['foot'+side].rotation.x=ankle;
   J['uArm'+side].rotation.set(.34*step,0,.10*sign);
   J['fArm'+side].rotation.set(-.20-.16*Math.max(0,-step),PALM.forearm*sign,0);
   J['hand'+side].rotation.y=PALM.hand*sign;
  }
 }else if(action!=='bind'){
  const u=(time%1.6)/1.6;
  const air=action==='jump'?Math.max(0,Math.sin((u-.2)*Math.PI/.55))*(u<.75?1:0):0;
  const bend=action==='crouch'?.62+.09*Math.sin(time*3):action==='jump'?.54*(Math.exp(-250*(u-.15)**2)+Math.exp(-250*(u-.79)**2))+.18*air:0;
  for(const [side,sign] of [['L',1],['R',-1]]){
   J['uArm'+side].rotation.set(-.06-bend,.06*sign,(.19+air*.64)*sign);
   J['fArm'+side].rotation.x=-.19;
   J['thigh'+side].rotation.set(-bend,0,.052*sign);
   J['shin'+side].rotation.x=2*bend;
   J['foot'+side].rotation.x=-bend;
  }
  J.spine.rotation.x= bend*.44+.019*Math.sin(time*3);
  lift=.69*air;
  body.position.y+=lift;
 }
 return {speed,lift,grounded,attack:/^(great|tachi|sword|dual|hammer|lance|bow)-(?!stance|guard|idle)/.test(action)?Math.sin(time*7):0};
}
