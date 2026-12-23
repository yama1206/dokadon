import {applyWeaponMotion} from './weapon-motion.js';
import {HN} from './hunter-rig.js?v=0.66.0';
import {loadHunterMotions,PALM} from './hunter-motions.js?v=0.123.0';

export const actions={
 idle:'待機',walk:'歩行',backward:'後ろ歩き',run:'走行',bind:'Tポーズ','sword-idle':'構え',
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
export function animate(r,action,time,clips){
 const {J,body,pivot}=r;
 r.bindPose??=HN.map(n=>J[n].quaternion.clone());
 pivot.rotation.set(0,0,0);body.position.set(0,-.6,0);body.quaternion.identity();
 for(const [i,n] of HN.entries()){
  if(action==='bind')J[n].quaternion.copy(r.bindPose[i]);
  else J[n].quaternion.identity();
 }
 const clip=clips[action],speed=action==='run'?6:(action==='walk'||action==='backward')?2:0;
 let lift=0;
 if(clip){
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
  const phase=time*2*Math.PI*speed/1.35;
  const drop=.045-.012*Math.cos(2*phase);
  body.position.y-=drop;
  for(const [side,sign] of [['L',1],['R',-1]]){
   const step=sign*Math.sin(phase),clearance=Math.max(0,sign*Math.cos(phase));
   // The sole travels backwards during stance and advances only while raised.
   const z=.22*step,y=thigh+shin-drop-.12*clearance;
   const distance=Math.min(Math.hypot(y,z),thigh+shin-.001);
   const knee=Math.PI-Math.acos((thigh*thigh+shin*shin-distance*distance)/(2*thigh*shin));
   const hip=-Math.atan2(z,y)-Math.acos((thigh*thigh+distance*distance-shin*shin)/(2*thigh*distance));
   J['thigh'+side].rotation.set(hip,0,.055*sign);
   J['shin'+side].rotation.x=knee;
   J['foot'+side].rotation.x=-hip-knee+.10*clearance;
   J['uArm'+side].rotation.set(.34*step,0,.10*sign);
   J['fArm'+side].rotation.set(-.18,PALM.forearm*sign,0);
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
 return {speed,lift,attack:/slash|combo|stab|shoot/.test(action)?Math.sin(time*7):0};
}
