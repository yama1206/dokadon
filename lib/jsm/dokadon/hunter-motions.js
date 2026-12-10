import { Quaternion, Vector3 } from 'three';
import { applyWeaponMotion, readWeaponMotion } from './weapon-motion.js';

const common = ['run', 'run-stop', 'walk-stop', 'roll-moving', 'roll-standing', 'death'];
const profiles = {
  greatsword: {
    draw: 'greatsword-draw', sheathe: 'greatsword-sheathe', walk: 'greatsword-walk', cover: 'greatsword-cover',
    attacks: [
      ['greatsword-slash', 0, .73, 1.15], ['greatsword-slash', 1.15, 1.67, 2.12],
      ['greatsword-slash', 2.12, 2.53, 3.53],
    ],
  },
  sword: {
    draw: 'sword-draw', sheathe: 'sword-sheathe', shieldIdle: 'sword-idle', shieldHit: 'shield-hit',
    shieldCover: 'sword-cover', attacks: [['sword-slash', 0, .57, 1.5]],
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
  spear: { shieldIdle: 'spear-shield-idle', shieldHit: 'shield-hit', shieldCover: 'sword-cover' },
};

export function hunterMotionProfile(hunter) {
  return profiles[hunter.weaponLook || 'greatsword'] || {};
}

export function loadHunterMotions(joints) {
  const names = new Set([...common, ...Object.values(profiles).flatMap(profile =>
    [...Object.entries(profile).filter(([key]) => key !== 'attacks').map(([, name]) => name),
      ...(profile.attacks || []).map(([name]) => name)])]);
  return Promise.all([...names].map(async name => {
    try {
      const url = new URL('../../../img/3d/hunter/motions/' + name + '.glb', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return [name, await readWeaponMotion(await response.arrayBuffer(), joints)];
    } catch (error) {
      console.warn('ハンターのモーションを読み込めませんでした:', name, error.message);
      return [name, null];
    }
  })).then(Object.fromEntries);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function attackTime(clip, time, start, contact, end) {
  const hit = (clip.hit[0] + clip.hit[1]) / 2;
  if (time <= hit) return start + (contact - start) * (time / hit);
  return contact + (end - contact) * ((time - hit) / (clip.dur - hit));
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
  let lastKey = '', fade = 0, hadFrame = false, fromAuthored = false;
  let previous = createPose(names), transition = createPose(names);
  const mixed = createPose(names);

  function frame(hunter, input, motions, clips, delta) {
    const action = hunter.act;
    const clip = clips[action];
    const profile = hunterMotionProfile(hunter);
    function choose(name, seconds, key = name) {
      const motion = motions[name];
      if (!motion) return null;
      return { key, motion, time: clamp(seconds, 0, motion.duration) };
    }

    if (action === 'loco') {
      const wasMoving = moving, wasRunning = running;
      moving = Math.hypot(input.mx, input.my) > .2 && hunter.spd > .05;
      running = moving && !hunter.drawn && hunter.spd >= 3.4;
      if (moving) stop = null;
      else if (wasMoving) stop = { name: wasRunning ? 'run-stop' : 'walk-stop', time: 0 };
      if (stop) {
        stop.time += delta;
        const quick = stop.name === 'run-stop';
        const length = quick ? .65 : .50;
        if (stop.time < length) return choose(stop.name, stop.time / length * (quick ? .9 : 1));
        stop = null;
      }
      const name = moving ? (hunter.drawn && profile.walk ? profile.walk : 'run') :
        (hunter.drawn && hunter.shield ? profile.shieldIdle : null);
      if (name !== loopName) { loopName = name; timeInLoop = 0; }
      else timeInLoop += delta * (moving ? .70 + clamp(hunter.spd / 6.4, 0, 1) * .48 : 1);
      return motions[name] ? choose(name, timeInLoop % motions[name].duration) : null;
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
      if (key !== lastKey) {
        [transition, previous] = [previous, transition];
        fromAuthored = Boolean(lastKey);
        fade = 0;
        lastKey = key;
      }
      if (next) applyWeaponMotion(hunter, next.motion, next.time);
      fade += delta;
      const blending = hadFrame && !next?.custom && (key || fromAuthored) && fade < .12;
      if (blending) {
        const alpha = fade / .12;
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
