import {applyWeaponMotion} from './weapon-motion.js';
import {HN} from './hunter-rig.js?v=0.153.0';
import {applyGait,gaitStride,loadHunterMotions,PALM} from './hunter-motions.js?v=0.153.0';

export const actions={
 idle:'待機',walk:'歩行',jog:'小走り',run:'走行',sprint:'全力疾走',backward:'後ろ歩き',bind:'Tポーズ','sword-idle':'構え',
 'greatsword-slash':'大剣・太刀','sword-slash':'片手剣','dual-combo':'双剣',
 'spear-torch-stab':'槍','hammer-combo':'ハンマー','bow-shoot':'弓',
 'shield-hit':'ダメージ','roll-moving':'回避',jump:'ジャンプ・着地',crouch:'しゃがみ',
 'greatsword-cover':'ガード','greatsword-draw':'抜刀','greatsword-sheathe':'納刀',death:'戦闘不能'
};
export const loadClips=()=>loadHunterMotions(HN,{blocky:true});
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
 return {speed,lift,grounded,attack:/slash|combo|stab|shoot/.test(action)?Math.sin(time*7):0};
}
