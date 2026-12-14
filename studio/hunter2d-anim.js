// 2.5D hunter: skeleton template, camera-plane projection and motion playback.
// Reuses the game's rig (hunter-rig.js) and motion GLBs (hunter-motions.js)
// without modifying them.
import * as THREE from 'three';
import { makeHunterRig, HN } from '/lib/jsm/dokadon/hunter-rig.js';
import { loadHunterMotions } from '/lib/jsm/dokadon/hunter-motions.js';
import { applyWeaponMotion } from '/lib/jsm/dokadon/weapon-motion.js';

// 2D joints and their parents (FK order).
export const JOINTS = ['hips', 'chest', 'neck', 'headTop',
  'shoulderL', 'elbowL', 'wristL', 'fingerL', 'shoulderR', 'elbowR', 'wristR', 'fingerR',
  'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR'];
export const JOINT_PARENT = { chest: 'hips', neck: 'chest', headTop: 'neck',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', fingerL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', fingerR: 'wristR',
  hipL: 'hips', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'hips', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR' };
export const JOINT_LABEL = { hips: '腰', chest: '胸', neck: '首', headTop: '頭頂',
  shoulderL: '左肩', elbowL: '左肘', wristL: '左手首', fingerL: '左指先', shoulderR: '右肩', elbowR: '右肘', wristR: '右手首', fingerR: '右指先',
  hipL: '左股', kneeL: '左膝', ankleL: '左足首', toeL: '左つま先', hipR: '右股', kneeR: '右膝', ankleR: '右足首', toeR: '右つま先' };
// 2D bones: [start joint, end joint]. Part defs refer to these by rig bone name.
export const BONES = { hips: ['hips', 'chest'], chest: ['chest', 'neck'], head: ['neck', 'headTop'],
  uArmL: ['shoulderL', 'elbowL'], fArmL: ['elbowL', 'wristL'], handL: ['wristL', 'fingerL'],
  uArmR: ['shoulderR', 'elbowR'], fArmR: ['elbowR', 'wristR'], handR: ['wristR', 'fingerR'],
  thighL: ['hipL', 'kneeL'], shinL: ['kneeL', 'ankleL'], footL: ['ankleL', 'toeL'],
  thighR: ['hipR', 'kneeR'], shinR: ['kneeR', 'ankleR'], footR: ['ankleR', 'toeR'] };

// Rest template in metres (+x = hunter's left, +y up, +z forward), A-pose
// close to the drawn sheets. Proportions follow SLENDER_SK in hunter-rig.js.
export const TEMPLATE = {
  hips: [0, 1.04, 0], chest: [0, 1.265, 0], neck: [0, 1.58, 0], headTop: [0, 1.93, .01],
  shoulderL: [.16, 1.47, 0], elbowL: [.2, 1.2, -.01], wristL: [.22, .93, .02], fingerL: [.23, .76, .04],
  shoulderR: [-.16, 1.47, 0], elbowR: [-.2, 1.2, -.01], wristR: [-.22, .93, .02], fingerR: [-.23, .76, .04],
  hipL: [.113, 1.0, 0], kneeL: [.12, .56, .02], ankleL: [.12, .1, -.02], toeL: [.12, .02, .15],
  hipR: [-.113, 1.0, 0], kneeR: [-.12, .56, .02], ankleR: [-.12, .1, -.02], toeR: [-.12, .02, .15],
};
// T-pose sheets (arms out to the sides, slightly lowered) — ideal for part splitting.
export const TEMPLATE_T = { ...TEMPLATE,
  elbowL: [.42, 1.45, 0], wristL: [.67, 1.42, 0], fingerL: [.84, 1.4, 0],
  elbowR: [-.42, 1.45, 0], wristR: [-.67, 1.42, 0], fingerR: [-.84, 1.4, 0] };
export const templateFor = pose => pose === 'tpose' ? TEMPLATE_T : TEMPLATE;
const SHOULDER_H = 1.47, GROUND = .02;

// Character yaw for a view angle. turn='right': at 90° the hunter's right side faces the camera.
export function viewYaw(angleDeg, turn = 'right') {
  return (turn === 'left' ? -1 : 1) * angleDeg * Math.PI / 180;
}
// world point -> [screenX(m, right +), up(m), depth(+ toward camera)]
export function project([x, y, z], yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, y, -x * s + z * c];
}

// Estimate art joints for one direction cell from the silhouette.
export function autoJoints(alpha, w, h, angleDeg, turn, pose = 'apose') {
  const T = templateFor(pose);
  let top = h, bottom = 0;
  const widths = new Float32Array(h), centres = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (alpha[y * w + x] > 40) { if (l < 0) l = x; r = x; }
    if (l >= 0) { top = Math.min(top, y); bottom = y; widths[y] = r - l; centres[y] = (l + r) / 2; }
  }
  if (bottom <= top) return null;
  const height = bottom - top;
  // shoulder: strongest width increase in the 12–50 % band from the top
  let best = top + height * .25, gain = -1;
  for (let y = Math.round(top + height * .12); y < top + height * .5; y++) {
    const g = widths[Math.min(h - 1, y + 6)] - widths[Math.max(0, y - 6)];
    if (g > gain) { gain = g; best = y; }
  }
  const k = (bottom - best) / (SHOULDER_H - GROUND);
  let cx = 0, n = 0;
  for (let y = bottom - Math.round(height * .08); y <= bottom; y++) if (widths[y] > 0) { cx += centres[y]; n++; }
  cx = n ? cx / n : w / 2;
  const yaw = viewYaw(angleDeg, turn), out = {};
  for (const name of JOINTS) {
    const [px, py] = project(T[name], yaw);
    out[name] = [round(cx + px * k), round(bottom - (py - GROUND) * k)];
  }
  return out;
}
const round = v => Math.round(v * 10) / 10;

// Default draw order for a direction: far parts first (by template depth).
export function depthOrder(parts, angleDeg, turn, pose = 'apose') {
  const yaw = viewYaw(angleDeg, turn), T = templateFor(pose);
  const depth = part => {
    const bone = BONES[part.bone] || BONES.chest;
    const a = project(T[bone[0]], yaw), b = project(T[bone[1]], yaw);
    // arms hang beside the body: draw them over the torso edge unless depth says otherwise
    const bias = /^(ear)/.test(part.id) ? -.02 : /ribbon|fur/.test(part.id) ? .03 : /^(torso|waist)/.test(part.id) ? -.001
      : /^(upperArm|forearm|hand)/.test(part.id) ? .035 : 0;
    return (a[2] + b[2]) / 2 + bias;
  };
  return [...parts].sort((p, q) => depth(p) - depth(q)).map(p => p.id);
}

// ------------------------------------------------------------- motion
let rigPromise = null;
export function motionRig() {
  rigPromise ??= (async () => {
    const rig = makeHunterRig(THREE, true);
    const motions = await loadHunterMotions(HN);
    rig.o.updateMatrixWorld(true);
    // rest-local offsets for the end points that have no joint in the rig
    const restQ = name => rig.J[name].getWorldQuaternion(new THREE.Quaternion());
    const tips = {
      headTop: ['head', new THREE.Vector3(0, .3, .01)],
      fingerL: ['handL', null], fingerR: ['handR', null],
      toeL: ['footL', new THREE.Vector3(0, -.08, .15)], toeR: ['footR', new THREE.Vector3(0, -.08, .15)],
    };
    for (const [name, [joint, offset]] of Object.entries(tips)) {
      if (!offset) continue;
      tips[name][1] = offset.clone().applyQuaternion(restQ(joint).invert());
    }
    return { rig, motions, tips };
  })();
  return rigPromise;
}

export const MOTIONS = [
  { id: 'idle', label: '待機', clip: null },
  { id: 'walk', label: '歩行', clip: 'greatsword-walk' },
  { id: 'run', label: '走行', clip: 'run' },
  { id: 'dodge', label: '回避', clip: 'roll-moving' },
  { id: 'attack', label: '攻撃（片手剣）', clip: 'sword-slash' },
  { id: 'attack2', label: '攻撃（大剣）', clip: 'greatsword-slash' },
  { id: 'guard', label: 'ガード', clip: 'sword-cover' },
];

const clipFloor = {};
let sampling = false;
// World joint positions (metres) for a motion at time t. Root is kept in place.
export function sampleMotion(state, motionId, t) {
  const { rig, motions, tips } = state;
  const spec = MOTIONS.find(m => m.id === motionId) || MOTIONS[0];
  const clip = spec.clip && motions[spec.clip];
  if (!clip) {
    // idle: template + breathing and a little arm sway (no idle clip exists)
    const out = {};
    const b = Math.sin(t * 2.2) * .012, sway = Math.sin(t * 1.1) * .015;
    for (const name of JOINTS) {
      const [x, y, z] = TEMPLATE[name];
      const upper = /chest|neck|head|shoulder|elbow|wrist|finger/.test(name);
      const arm = /elbow|wrist|finger/.test(name);
      out[name] = [x, y + (upper ? b : 0), z + (arm ? sway * (name.endsWith('L') ? 1 : -1) * (y < 1.2 ? 1.5 : 1) : 0)];
    }
    return { joints: out, duration: Math.PI * 2 / 1.1, clip: null };
  }
  const time = t % clip.duration;
  applyWeaponMotion(rig, clip, time);
  rig.body.position.x = 0; rig.body.position.z = 0;
  rig.o.updateMatrixWorld(true);
  const W = name => rig.J[name].getWorldPosition(new THREE.Vector3());
  const map = { hips: 'hips', chest: 'chest', neck: 'neck', shoulderL: 'uArmL', elbowL: 'fArmL', wristL: 'handL',
    shoulderR: 'uArmR', elbowR: 'fArmR', wristR: 'handR', hipL: 'thighL', kneeL: 'shinL', ankleL: 'footL',
    hipR: 'thighR', kneeR: 'shinR', ankleR: 'footR' };
  const out = {};
  for (const [name, joint] of Object.entries(map)) out[name] = W(joint).toArray();
  for (const [name, [joint, offset]] of Object.entries(tips)) {
    if (offset) {
      const q = rig.J[joint].getWorldQuaternion(new THREE.Quaternion());
      out[name] = W(joint).add(offset.clone().applyQuaternion(q)).toArray();
    } else {
      const wrist = W(joint), elbow = new THREE.Vector3().fromArray(out['elbow' + name.slice(-1)]);
      out[name] = wrist.clone().add(wrist.clone().sub(elbow).normalize().multiplyScalar(.17)).toArray();
    }
  }
  // Each clip has its own floor height: use the lowest foot over the whole
  // clip as ground so the 2D solver can tell contact from real jumps.
  const footMin = o => Math.min(o.toeL[1], o.toeR[1], o.ankleL[1] - .08, o.ankleR[1] - .08);
  if (!(spec.clip in clipFloor) && !sampling) {
    sampling = true;
    let floor = Infinity;
    for (let i = 0; i <= 40; i++) floor = Math.min(floor, footMin(sampleMotion(state, motionId, clip.duration * i / 40).joints));
    clipFloor[spec.clip] = floor;
    sampling = false;
    applyWeaponMotion(rig, clip, time); rig.body.position.x = 0; rig.body.position.z = 0; rig.o.updateMatrixWorld(true);
  }
  const shift = sampling ? 0 : GROUND - clipFloor[spec.clip];
  for (const name of JOINTS) out[name][1] += shift;
  return { joints: out, duration: clip.duration, clip: spec.clip };
}

// 2D FK: keep the art's bone lengths, take directions from the projected motion.
// Returns per joint {pos:[x,y]} and per bone {rot, scale} relative to the art rest.
export function solvePose(artJoints, poseWorld, angleDeg, turn, options = {}) {
  const yaw = viewYaw(angleDeg, turn);
  const rest = {}, cur = {}, T = templateFor(options.restPose);
  for (const name of JOINTS) { rest[name] = project(T[name], yaw); cur[name] = project(poseWorld[name], yaw); }
  const k = options.pixelsPerMetre || 240;
  const pos = {};
  const art = name => artJoints[name];
  // root: art hips + projected displacement of the hips
  pos.hips = [art('hips')[0] + (cur.hips[0] - rest.hips[0]) * k, art('hips')[1] - (cur.hips[1] - rest.hips[1]) * k];
  const rotation = {}, stretch = {};
  for (const name of JOINTS) {
    if (name === 'hips') continue;
    const parent = JOINT_PARENT[name];
    const rv = [rest[name][0] - rest[parent][0], -(rest[name][1] - rest[parent][1])];
    const cv = [cur[name][0] - cur[parent][0], -(cur[name][1] - cur[parent][1])];
    const rl = Math.hypot(...rv), cl = Math.hypot(...cv);
    let rot = 0, f = 1;
    if (rl > 1e-4 && cl > 1e-4) {
      rot = Math.atan2(cv[1], cv[0]) - Math.atan2(rv[1], rv[0]);
      rot = Math.atan2(Math.sin(rot), Math.cos(rot));
      // A bone pointing at the camera has an unstable 2D angle: fade its
      // rotation toward the parent's as the projected length collapses.
      const ratio = cl / rl, w = Math.max(0, Math.min(1, (ratio - .25) / .35));
      rot = rot * w + (rotation[parent] || 0) * (1 - w);
      f = Math.max(options.minStretch ?? .6, Math.min(options.maxStretch ?? 1.12, ratio));
      if (name === 'chest') {
        // The pelvis segment is short: when the hip line is visible use its
        // tilt instead, and never let the pelvis tip over more than ~35°.
        const rh = [rest.hipL[0] - rest.hipR[0], -(rest.hipL[1] - rest.hipR[1])];
        const ch = [cur.hipL[0] - cur.hipR[0], -(cur.hipL[1] - cur.hipR[1])];
        const hr = Math.hypot(...ch) / Math.max(1e-4, Math.hypot(...rh));
        if (Math.hypot(...rh) > .05 && hr > .5) {
          let hip = Math.atan2(ch[1], ch[0]) - Math.atan2(rh[1], rh[0]);
          hip = Math.atan2(Math.sin(hip), Math.cos(hip));
          rot = hip * Math.min(1, (hr - .5) / .3) + rot * (1 - Math.min(1, (hr - .5) / .3));
        }
        const limit = (options.maxPelvisTilt ?? 35) * Math.PI / 180;
        rot = Math.max(-limit, Math.min(limit, rot));
      }
    }
    const av = [art(name)[0] - art(parent)[0], art(name)[1] - art(parent)[1]];
    const c = Math.cos(rot), s = Math.sin(rot);
    pos[name] = [pos[parent][0] + (av[0] * c - av[1] * s) * f, pos[parent][1] + (av[0] * s + av[1] * c) * f];
    rotation[name] = rot; stretch[name] = f;
  }
  // Ground contact: plant the lowest foot on the art's foot line unless the
  // motion itself lifts both feet (jumps, rolls) — then keep that height.
  if (options.ground !== false) {
    const artGround = Math.max(art('toeL')[1], art('toeR')[1], art('ankleL')[1], art('ankleR')[1]);
    const lowest = Math.max(pos.toeL[1], pos.toeR[1], pos.ankleL[1], pos.ankleR[1]);
    const air = Math.max(0, Math.min(cur.toeL[1], cur.toeR[1], cur.ankleL[1] - .08, cur.ankleR[1] - .08) - GROUND);
    const shift = artGround - air * k - lowest;
    for (const name of JOINTS) pos[name] = [pos[name][0], pos[name][1] + shift];
  }
  const bones = {};
  for (const [bone, [a, b]] of Object.entries(BONES)) {
    bones[bone] = { pivot: pos[a], rot: rotation[b] || 0, scale: stretch[b] || 1, artPivot: art(a),
      depth: (cur[a][2] + cur[b][2]) / 2 };
  }
  return { pos, bones };
}
