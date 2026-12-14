import { Euler, Quaternion, Vector3 } from 'three';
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
  dual: {
    hit: 'shield-hit', charge: 'dual-charge',
    attacks: [
      ['dual-combo', 0, 1.07, 1.35], ['dual-combo', 1.35, 1.73, 2.37],
      ['dual-combo', 2.37, 2.6, 3.63],
    ],
  },
  hammer: {
    charge: 'hammer-charge',
    attacks: [
      ['hammer-combo', 0, 1.77, 2.23], ['hammer-combo', 2.23, 3.07, 3.5],
      ['hammer-combo', 3.5, 4.03, 5.43],
    ],
  },
  spear: { shieldIdle: 'spear-shield-idle', shieldHit: 'shield-hit', shieldCover: 'sword-cover', guard: ['spear-shield-idle', .6] },
  bow: { aim: ['bow-shoot', 1.62] },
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

export function hunterMotionProfile(hunter) {
  return profiles[hunter.weaponLook || 'greatsword'] || {};
}

export function loadHunterMotions(joints) {
  const names = new Set([...common, ...Object.values(profiles).flatMap(profile =>
    [...Object.entries(profile).filter(([key]) => key !== 'attacks').map(([, name]) => Array.isArray(name) ? name[0] : name),
      ...(profile.attacks || []).map(([name]) => name)])]);
  return Promise.all([...names].map(async name => {
    try {
      const url = new URL('../../../img/3d/hunter/motions/' + name + '.glb', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const motion = untwistArms(repairSourceMotion(name,await readWeaponMotion(await response.arrayBuffer(), joints)));
      return [name, mirrored.has(name) ? mirrorMotion(motion) : motion];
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
  const footwork=footworkNames.map(()=>new Quaternion());
  const legDir=new Vector3(), armGoal=new Quaternion(), armEuler=new Euler();
  function naturalRunArms(hunter){
    // Derive arm phase from the actual animated thighs rather than an independent clock.
    const l=legDir.set(0,-1,0).applyQuaternion(hunter.J.thighL.quaternion).z;
    const r=legDir.set(0,-1,0).applyQuaternion(hunter.J.thighR.quaternion).z;
    const swing=clamp((l-r)*.70,-.55,.55);
    for(const [side,sign] of [['L',1],['R',-1]]){
      armGoal.setFromEuler(armEuler.set(.08+sign*swing,0,sign*.13));
      hunter.J['uArm'+side].quaternion.slerp(armGoal,.82);
      armGoal.setFromEuler(armEuler.set(-1.12-.28*Math.max(0,-sign*swing),0,0));
      hunter.J['fArm'+side].quaternion.slerp(armGoal,.82);
      armGoal.setFromEuler(armEuler.set(.06,0,0));
      hunter.J['hand'+side].quaternion.slerp(armGoal,.85);
    }
  }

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
      if (name !== loopName) { loopName = name; timeInLoop = 0; }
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
        const layerFeet=hunter.act==='loco'&&hunter.spd>.15&&(next.key.startsWith('guard-')||next.key.startsWith('aim-'));
        const lowerY=hunter.body.position.y;
        if(layerFeet)footworkNames.forEach((name,i)=>footwork[i].copy(hunter.J[name].quaternion));
        applyWeaponMotion(hunter, next.motion, next.time);
        if(layerFeet){footworkNames.forEach((name,i)=>hunter.J[name].quaternion.copy(footwork[i]));hunter.body.position.y=lowerY;}
        if(next.name==='run'&&hunter.skinned&&!hunter.drawn)naturalRunArms(hunter);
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
