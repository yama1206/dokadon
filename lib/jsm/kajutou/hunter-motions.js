import { Quaternion, Vector3 } from 'three';
import { applyWeaponMotion, readWeaponMotion } from './weapon-motion.js';

const common = ['run', 'run-stop', 'walk-stop', 'roll-moving', 'roll-standing', 'death', 'bow-shoot', 'spear-torch-stab'];
const profiles = {
  greatsword: {
    draw: 'greatsword-draw', sheathe: 'greatsword-sheathe', walk: 'greatsword-walk', cover: 'greatsword-cover', guard: ['greatsword-cover', .55],
    attacks: [
      ['greatsword-slash', 0, .73, 1.15], ['greatsword-slash', 1.15, 1.67, 2.12],
      ['greatsword-slash', 2.12, 2.53, 3.53],
    ],
  },
  sword: {
    draw: 'sword-draw', sheathe: 'sword-sheathe', shieldIdle: 'sword-idle', shieldHit: 'shield-hit',
    shieldCover: 'sword-cover', guard: ['sword-cover', .45], attacks: [['sword-slash', 0, .57, 1.5]],
  },
  // 双剣と戦鎚も背中に負うので、大剣の抜刀・納刀モーションを流用する
  dual: {
    draw: 'greatsword-draw', sheathe: 'greatsword-sheathe', hit: 'shield-hit', charge: 'dual-charge',
    attacks: [
      ['dual-combo', 0, 1.07, 1.35], ['dual-combo', 1.35, 1.73, 2.37],
      ['dual-combo', 2.37, 2.6, 3.63],
    ],
  },
  hammer: {
    draw: 'greatsword-draw', sheathe: 'greatsword-sheathe', charge: 'hammer-charge',
    attacks: [
      ['hammer-combo', 0, 1.77, 2.23], ['hammer-combo', 2.23, 3.07, 3.5],
      ['hammer-combo', 3.5, 4.03, 5.43],
    ],
  },
  spear: { shieldIdle: 'spear-shield-idle', shieldHit: 'shield-hit', shieldCover: 'sword-cover', guard: ['spear-shield-idle', .6] },
  bow: { aim: ['bow-shoot', 3.75] },
};

// 左右を入れ替えて使うモーション（元は左手で突く動き。槍は右手に持つので鏡写しにする）
const mirrored = new Set(['spear-torch-stab']);
function mirrorMotion(motion) {
  const swap = name => name.replace(/^(\w+?)([LR])(\.quaternion)$/, (_, joint, side, rest) => joint + (side === 'L' ? 'R' : 'L') + rest);
  const tracks = new Map();
  for (const name of motion.tracks.keys()) {
    const source = motion.tracks.get(swap(name)) || motion.tracks.get(name);
    const position = name.endsWith('.position');
    tracks.set(name, { evaluate(time) {
      const value = Array.from(source.evaluate(time));
      if (position) value[0] = -value[0]; else { value[1] = -value[1]; value[2] = -value[2]; }
      return value;
    } });
  }
  return { ...motion, tracks };
}

// Mixamoのモーションは「Tポーズで手のひらが下」を基準にしている。
// このハンターの骨組みは腕を90°ねじったTポーズで体に付けてあるので、そのまま読むと腕全体が90°ねじれる。
// 腕・前腕・手の回転からそのねじれを打ち消して、Mixamoと同じ向きの腕にする。
const twist = {
  L: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2),
  R: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2),
};
function untwistArms(motion) {
  const tracks = new Map(motion.tracks);
  for (const side of ['L', 'R']) {
    const x = twist[side], xi = x.clone().invert();
    for (const joint of ['uArm', 'fArm', 'hand']) {
      const name = joint + side + '.quaternion', source = motion.tracks.get(name);
      if (!source) continue;
      const q = new Quaternion();
      tracks.set(name, { evaluate(time) {
        q.fromArray(source.evaluate(time)).normalize();
        if (joint !== 'uArm') q.premultiply(xi);
        q.multiply(x);
        return q.toArray();
      } });
    }
  }
  return { ...motion, tracks };
}

// The shipped sheathe clip has a 176-degree forearm discontinuity at 0.70 s.
// Preserve the last good rotation over the last two samples, then let the
// normal sheathe-to-idle crossfade finish the arm movement.
function repairSourceMotion(name, motion) {
  if (name !== 'greatsword-sheathe') return motion;
  const key='fArmR.quaternion', source=motion.tracks.get(key);
  if (!source) return motion;
  const tracks=new Map(motion.tracks);
  tracks.set(key,{evaluate(time){return source.evaluate(Math.min(time,20/30));}});
  return {...motion,tracks};
}

// The source clip already contains a complete arm swing. Retarget the
// direction of each segment, rather than replacing its motion with Euler
// angles. Build a hinge frame from the actual shoulder/elbow/wrist plane.
// With no axial turn, the scanned palm faces backwards in this frame.
// PALM turns the forearm, then the hand, so that the palm faces the thigh as in
// the resting pose. sign: +1 left, -1 right.
export const PALM={forearm:.62,hand:.83};
function retargetRunArm(upper,fore,hand,sign){
  const norm=a=>{const n=Math.hypot(...a);return n>1e-9?a.map(x=>x/n):a.slice()};
  const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const mul=([x,y,z,w],[a,b,c,d])=>[w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];
  const inv=([x,y,z,w])=>[-x,-y,-z,w];
  const rotate=(q,v)=>mul(mul(q,[...v,0]),inv(q)).slice(0,3);
  const basis=(x,y,z)=>{
    const [m11,m21,m31]=x,[m12,m22,m32]=y,[m13,m23,m33]=z;
    const trace=m11+m22+m33;let k,q;
    if(trace>0){k=.5/Math.sqrt(trace+1);q=[(m32-m23)*k,(m13-m31)*k,(m21-m12)*k,.25/k]}
    else if(m11>m22&&m11>m33){k=2*Math.sqrt(1+m11-m22-m33);q=[.25*k,(m12+m21)/k,(m13+m31)/k,(m32-m23)/k]}
    else if(m22>m33){k=2*Math.sqrt(1+m22-m11-m33);q=[(m12+m21)/k,.25*k,(m23+m32)/k,(m13-m31)/k]}
    else{k=2*Math.sqrt(1+m33-m11-m22);q=[(m13+m31)/k,(m23+m32)/k,.25*k,(m21-m12)/k]}
    return norm(q);
  };
  const down=[0,-1,0],u=norm(upper),f=norm(mul(u,norm(fore))),h=norm(mul(f,norm(hand)));
  const du=rotate(u,down),df=rotate(f,down),dh=rotate(h,down);
  const plane=cross(df,du),bend=Math.acos(Math.max(-1,Math.min(1,dot(du,df))));
  // This is only used for the locomotion clip, whose elbow is well bent.
  // In a straight-arm frame, keep the original twist instead of guessing a plane.
  if(Math.hypot(...plane)<.035)return [u,norm(fore),norm(hand)];
  const x=norm(plane),y=du.map(v=>-v),z=norm(cross(x,y));
  const uq=basis(x,y,z),fq=[-Math.sin(bend/2),0,0,Math.cos(bend/2)];
  const local=norm(rotate(inv(mul(uq,fq)),dh));
  // Retain the source wrist direction but remove axial wrist roll, and limit
  // the small bend to 30 degrees so the palm follows the forearm naturally.
  const angle=Math.min(Math.PI/6,Math.acos(Math.max(-1,Math.min(1,dot(down,local)))));
  const axis=norm(cross(down,local));
  const hq=Math.hypot(...axis)<1e-7?[0,0,0,1]:[...axis.map(v=>v*Math.sin(angle/2)),Math.cos(angle/2)];
  const about=a=>[0,Math.sin(a/2),0,Math.cos(a/2)];
  const roll=PALM.forearm*sign,full=(PALM.forearm+PALM.hand)*sign;
  return [uq,mul(fq,about(roll)),mul(mul(about(-roll),hq),about(full))];
}
function retargetRunMotion(motion){
  const tracks=new Map(motion.tracks);
  for(const side of ['L','R']){
    const names=['uArm','fArm','hand'].map(n=>n+side+'.quaternion');
    const source=names.map(n=>motion.tracks.get(n));if(source.some(t=>!t))continue;
    let lastTime=NaN,pose;
    names.forEach((name,i)=>tracks.set(name,{evaluate(time){
      if(time!==lastTime){pose=retargetRunArm(...source.map(t=>Array.from(t.evaluate(time))),side==='L'?1:-1);lastTime=time}
      return pose[i];
    }}));
  }
  return {...motion,tracks};
}

export function hunterMotionProfile(hunter) {
  return profiles[hunter.weaponLook || 'greatsword'] || {};
}

// Brings the feet of a gait under the hips by turning the thighs inwards.
function narrowStance(motion,angle){
 const tracks=new Map(motion.tracks);
 for(const [side,sign] of [['L',1],['R',-1]]){
  const name='thigh'+side+'.quaternion',source=motion.tracks.get(name);if(!source)continue;
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-angle*sign),q=new Quaternion();
  tracks.set(name,{evaluate(time){return q.fromArray(source.evaluate(time)).normalize().premultiply(turn).toArray()}});
 }
 return {...motion,tracks};
}
export function loadHunterMotions(joints,{blocky=false}={}) {
  const names = new Set([...common, ...Object.values(profiles).flatMap(profile =>
    [...Object.entries(profile).filter(([key]) => key !== 'attacks').map(([, name]) => Array.isArray(name) ? name[0] : name),
      ...(profile.attacks || []).map(([name]) => name)])]);
  return Promise.all([...names].map(async name => {
    try {
      const url = new URL('../../../img/3d/hunter/motions/' + name + '.glb?v=0.125.0', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const source=repairSourceMotion(name,await readWeaponMotion(await response.arrayBuffer(),joints));
      // Rigid cuboids are authored in ordinary bone-local axes, so no legacy
      // undersuit palm-axis compensation is needed. Keep the source animation.
      const motion=blocky?source:untwistArms(source);
      return [name, name==='run' ? narrowStance(retargetRunMotion(motion),.10) : mirrored.has(name) ? mirrorMotion(motion) : motion];
    } catch (error) {
      console.warn('ハンターのモーションを読み込めませんでした:', name, error.message);
      return [name, null];
    }
  })).then(Object.fromEntries);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function attackTime(clip, time, start, contact, end) {
  if (!clip.hit) return start + (end - start) * clamp(time / clip.dur, 0, 1);
  const hit = clamp((clip.hit[0] + clip.hit[1]) / 2, .001, Math.max(.001,clip.dur-.001));
  time=clamp(time,0,clip.dur);
  if (time <= hit) return start + (contact - start) * (time / hit);
  return contact + (end - contact) * ((time - hit) / Math.max(.001,clip.dur - hit));
}

// 防御と、片手剣・双剣の元の動きは、膝を曲げていても腰の高さが下がっていない。低いほうの足の裏が地面につくまで体を下ろす
const crouched = new Set([...Object.values(profiles).filter(profile => profile.guard).map(profile => profile.guard[0]),
  'sword-slash', 'sword-sheathe', 'sword-idle', 'shield-hit', 'dual-combo', 'dual-charge']);
const SOLE = [[0, -.121, -.04], [0, -.121, .14]], solePoint = new Vector3(), rootPoint = new Vector3(); // 足首から見た、かかととつま先
function plantFeet(hunter) {
  hunter.o.updateMatrixWorld(true);
  let low = Infinity;
  for (const foot of [hunter.J.footL, hunter.J.footR]) for (const point of SOLE)
    low = Math.min(low, foot.localToWorld(solePoint.fromArray(point)).y);
  hunter.body.position.y -= low - hunter.o.getWorldPosition(rootPoint).y;
}

function createPose(names) {
  return { position: new Vector3(), rotation: new Quaternion(), joints: names.map(() => new Quaternion()) };
}

function capture(hunter, names, pose) {
  pose.position.copy(hunter.body.position).applyQuaternion(hunter.pivot.quaternion).add(hunter.pivot.position);
  pose.rotation.multiplyQuaternions(hunter.pivot.quaternion, hunter.body.quaternion);
  names.forEach((name, index) => pose.joints[index].copy(hunter.J[name].quaternion));
}

export function createHunterMotionPlayer(names) {
  let moving = false, running = false, stop, loopName, timeInLoop = 0;
  let lastKey = '', fade = 0, hadFrame = false, fromAuthored = false, lastTime = 0, lastAction = '';
  let previous = createPose(names), transition = createPose(names);
  const mixed = createPose(names);
  const footworkNames=['hips','thighL','shinL','footL','thighR','shinR','footR'];
  const footwork=footworkNames.map(()=>new Quaternion()),turn=new Quaternion(),leg=new Quaternion();let feet=0;
  function frame(hunter, input, motions, clips, delta) {
    const action = hunter.act;
    const clip = clips[action];
    const profile = hunterMotionProfile(hunter);
    function choose(name, seconds, key = name) {
      const motion = motions[name];
      if (!motion) return null;
      return { key, name, motion, time: clamp(seconds, 0, motion.duration) };
    }

    if (action === 'loco' && hunter.guard && profile.guard) {
      moving = running = false; stop = loopName = null;
      return choose(profile.guard[0], profile.guard[1], 'guard-' + profile.guard[0]);
    }
    if (action === 'loco' && hunter.aiming && hunter.drawn && profile.aim) {
      moving = running = false; stop = loopName = null;
      return choose(profile.aim[0], profile.aim[1], 'aim-' + profile.aim[0]);
    }
    if (action === 'loco') {
      const wasMoving = moving, wasRunning = running;
      moving = hunter.spd > (moving ? .12 : .28);
      running = moving && !hunter.drawn && hunter.spd >= (wasRunning ? 3.8 : 4.5);
      if (moving) stop = null;
      else if (wasMoving && wasRunning) stop = { name: 'run-stop', time: 0 };
      if (stop) {
        stop.time += delta;
        const quick = stop.name === 'run-stop';
        const length = quick ? .65 : .50;
        if (stop.time < length) return choose(stop.name, stop.time / length * (quick ? .9 : 1));
        stop = null;
      }
      // Slow walks use the speed-matched procedural gait, not a running clip.
      const name = moving ? (hunter.drawn ? profile.walk : running ? 'run' : null) :
        (hunter.drawn && hunter.shield ? profile.shieldIdle : null);
      if (name !== loopName) { loopName = name; timeInLoop = hunter.blocky&&name==='run'&&Number.isFinite(hunter.ph) ? (hunter.ph%1)*(motions[name]?.duration||0) : 0; }
      else timeInLoop += delta * (moving ? clamp(hunter.spd / (hunter.drawn ? 2.6 : 6.4), .35, 1.5) : 1);
      const motion=motions[name];
      return motion ? {...choose(name, timeInLoop % motion.duration), loop: true} : null;
    }

    moving = running = false;
    stop = loopName = null;
    if (hunter.dead) return choose('death', hunter.dead);
    if (!clip) return null;
    const phase = clamp(hunter.t / clip.dur, 0, 1);
    if (hunter.weaponMotions?.[action]) {
      const motion = hunter.weaponMotions[action];
      return { key: 'studio-' + hunter.weaponLook + '-' + action, motion, time: phase * motion.duration, custom: true };
    }
    const timed = name => motions[name] ? choose(name, phase * motions[name].duration, action + '-' + name) : null;
    if (action === 'roll') return timed(hunter.rollMoving ? 'roll-moving' : 'roll-standing');
    if (action === 'draw' || action === 'sheathe') return timed(profile[action]);
    if (action === 'cover') return timed(hunter.shield ? profile.shieldCover : profile.cover);
    if (action === 'hit') return timed((hunter.shield && profile.shieldHit) || profile.hit);
    if (clip.motion) {
      const charging = clip.hold !== undefined && hunter.chargeT > 0 && !hunter.released && hunter.t === clip.hold;
      if (charging && clip.holdMotion) {
        const [name, from, to] = clip.holdMotion;
        return choose(name, from + (to - from) * clamp(hunter.chargeT / 1.3, 0, 1), action + '-hold');
      }
      const [name, ...span] = clip.motion;
      return choose(name, attackTime(clip, hunter.t, ...span), action + '-' + name);
    }
    if (action === 'atk1' && profile.charge && hunter.chargeT > 0 && !hunter.released && hunter.t === clip.hold) {
      return choose(profile.charge, hunter.chargeT / 2 * motions[profile.charge]?.duration);
    }
    if (action.startsWith('atk') && profile.attacks) {
      // 1種類の攻撃をくり返す武器は、連続で振るたびに次の段のモーションへ進める
      const looping = clip.next === action && profile.attacks.length > 1;
      const index = looping ? (hunter.comboStep || 0) % profile.attacks.length : Number(action.slice(3)) - 1;
      const attack = profile.attacks[index];
      if (attack) return choose(attack[0], attackTime(clip, hunter.t, ...attack.slice(1)), action + '-' + attack[0] + '-' + index);
    }
    return null;
  }

  return {
    apply(hunter, input, motions, clips, delta) {
      const next = frame(hunter, input, motions, clips, delta);
      const key = next?.key || '';
      const restarted=next&&!next.loop&&key===lastKey&&next.time+.10<lastTime&&hunter.act!=='loco';
      if (key !== lastKey || restarted || hunter.act!==lastAction) {
        [transition, previous] = [previous, transition];
        fromAuthored = Boolean(lastKey);
        fade = 0;
        lastKey = key;
      }
      if (next) {
        // A static guard/aim clip must not freeze the legs while the player moves.
        const bow=hunter.stepping||hunter.act==='loco'&&next.key.startsWith('aim-');
        const layerFeet=!bow&&hunter.act==='loco'&&hunter.spd>.15&&next.key.startsWith('guard-');
        const lowerY=hunter.body.position.y;
        feet+=((bow&&hunter.spd>.15?1:0)-feet)*Math.min(1,delta*12);
        if(layerFeet||bow)footworkNames.forEach((name,i)=>footwork[i].copy(hunter.J[name].quaternion));
        applyWeaponMotion(hunter, next.motion, next.time);
        if(layerFeet){footworkNames.forEach((name,i)=>hunter.J[name].quaternion.copy(footwork[i]));hunter.body.position.y=lowerY;}
        else if(crouched.has(next.name))plantFeet(hunter);
        // 弓は上半身の向き（狙い）を変えずに、足だけを歩かせる。腰のひねりの分だけ、ももを戻して足を正面へ向ける
        if(bow&&feet>.01){
          turn.multiplyQuaternions(hunter.body.quaternion,hunter.J.hips.quaternion).invert().multiply(footwork[0]);
          footworkNames.forEach((name,i)=>{if(!i)return;leg.copy(footwork[i]);if(name.startsWith('thigh'))leg.premultiply(turn);hunter.J[name].quaternion.slerp(leg,feet)});
          hunter.body.position.y+=(lowerY-hunter.body.position.y)*feet;
        }
      }
      lastTime=next?.time||0;lastAction=hunter.act;
      fade += Math.max(0,delta);
      // Crossfade every authored source, including Studio clips. Keep action starts quick.
      const fadeTime = hunter.act==='loco' ? (!next&&fromAuthored ? .20 : .16) : hunter.act==='roll' ? .06 : .09;
      const blending = hadFrame && (key || fromAuthored) && fade < fadeTime;
      if (blending) {
        const t=clamp(fade/fadeTime,0,1),alpha=t*t*(3-2*t);
        capture(hunter, names, mixed);
        hunter.pivot.quaternion.identity();
        hunter.body.position.copy(transition.position).lerp(mixed.position, alpha).sub(hunter.pivot.position);
        hunter.body.quaternion.copy(transition.rotation).slerp(mixed.rotation, alpha);
        names.forEach((name, index) => hunter.J[name].quaternion.copy(transition.joints[index]).slerp(mixed.joints[index], alpha));
      }
      capture(hunter, names, previous);
      hadFrame = true;
      hunter.motionPlayback = next?.key || null;
      return Boolean(next || blending);
    },
  };
}
