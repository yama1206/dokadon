import { Vector3, Euler, Quaternion } from 'three';
import { applyPose, clip, ik2, sample, previewWeaponAttack, STAND } from '/game-rig.js';

export const ATTACK_LABELS = {
  sword: '斬り払い', dual: '左右の連続斬り', greatsword: '振り下ろし',
  spear: '突き', hammer: '叩きつけ', bow: '引き絞りと射撃',
};

const oneHand = {
  uArmR: [-.85, 0, -.25], fArmR: [-.6, 0, 0], handR: [.75, 0, 0],
  uArmL: [-.35, 0, .25], fArmL: [-.9, 0, 0],
};
const dualReady = { ...oneHand, uArmL: [-.85, 0, .25], fArmL: [-.6, 0, 0], handL: [.75, 0, 0] };
const spearReady = { ...oneHand, uArmR: [-1.25, 0, -.15], fArmR: [-.6, 0, 0], handR: [1.7, 0, 0] };
const bowReady = {
  chest: [0, -.35, 0], uArmL: [-1.55, 0, .06], fArmL: [0, 0, 0],
  uArmR: [-1.25, 0, -.2], fArmR: [-.6, 0, 0],
};

export function makeWeaponAttacks(rig) {
  return {
    sword: clip(rig, { ...STAND, ...oneHand }, [
      [0, {}],
      [.24, { chest: [0, -.65, 0], uArmR: [-1.05, -.55, -.9], fArmR: [-.95, 0, 0] }, 'out'],
      [.42, { chest: [.12, .55, 0], uArmR: [-1.25, .75, -.12], fArmR: [-.18, 0, 0],
        handR: [1.25, 0, .85], _r: [-.10, .12, 0] }, 'in'],
      [.86, {}, 'out'],
    ]),
    dual: clip(rig, { ...STAND, ...dualReady }, [
      [0, {}],
      [.19, { chest: [0, -.5, 0], uArmR: [-1, -.65, -.9], fArmR: [-.9, 0, 0] }, 'out'],
      [.34, { chest: [.12, .5, 0], uArmR: [-1.25, .8, -.1], fArmR: [-.15, 0, 0], handR: [1.2, 0, .8],
        uArmL: [-1, .6, .85], fArmL: [-.85, 0, 0], _r: [-.1, .08, 0] }, 'in'],
      [.56, { chest: [.16, -.55, 0], uArmL: [-1.3, -.8, .1], fArmL: [-.15, 0, 0], handL: [1.2, 0, -.8],
        uArmR: [-.55, 0, -.55], _r: [-.14, .18, 0] }, 'in'],
      [.96, {}, 'out'],
    ]),
    spear: clip(rig, { ...STAND, ...spearReady }, [
      [0, {}],
      [.27, { chest: [-.08, -.25, 0], uArmR: [-.75, 0, -.12], fArmR: [-1.35, 0, 0],
        handR: [2.1, 0, 0], _r: [-.08, -.12, 0] }, 'out'],
      [.43, { chest: [.16, .12, 0], uArmR: [-1.48, 0, -.08], fArmR: [-.06, 0, 0],
        handR: [1.38, 0, 0], thighL: [-.7, 0, .08], shinL: [.6, 0, 0], _r: [-.12, .26, 0] }, 'in'],
      [.57, { chest: [.1, .07, 0], uArmR: [-1.45, 0, -.1], fArmR: [-.15, 0, 0],
        handR: [1.5, 0, 0], _r: [-.1, .22, 0] }],
      [1.02, {}, 'out'],
    ]),
    hammer: clip(rig, { ...STAND, ...oneHand }, [
      [0, {}],
      [.46, { spine: [-.28, -.2, 0], uArmR: [-2.9, 0, -.24], fArmR: [-.75, 0, 0],
        handR: [-.7, 0, 0], thighR: [-.38, 0, -.14], _r: [-.08, -.05, 0] }, 'out'],
      [.69, { spine: [.66, .12, 0], uArmR: [-.63, 0, -.12], fArmR: [-.22, 0, 0],
        handR: [1.33, 0, 0], thighL: [-.8, 0, .1], shinL: [.8, 0, 0], _r: [-.34, .2, 0] }, 'in'],
      [.86, { spine: [.48, .1, 0], uArmR: [-.56, 0, -.13], fArmR: [-.3, 0, 0],
        handR: [1.24, 0, 0], _r: [-.25, .18, 0] }],
      [1.36, {}, 'out'],
    ]),
    bow: clip(rig, { ...STAND, ...bowReady }, [
      [0, { uArmL: [-1.08, 0, .13], fArmL: [-.35, 0, 0] }],
      [.28, {}],
      [.87, { chest: [0, -.44, 0], head: [0, .37, 0] }, 'sio'],
      [1.03, { chest: [-.04, -.4, 0], head: [0, .35, 0] }, 'out'],
      [1.35, { uArmL: [-1.08, 0, .13], fArmL: [-.35, 0, 0] }, 'sio'],
    ]),
  };
}

function placeHand(rig, side, target, pole) {
  const upper = rig.J['uArm' + side], lower = rig.J['fArm' + side], hand = rig.J['hand' + side];
  const { chest } = rig.J;
  ik2(upper, lower, lower.position.length(), hand.position.length(), target, chest.localToWorld(pole));
  hand.quaternion.identity();
}

export function poseWeaponAttack(rig, mount, attack, elapsed, out) {
  if (attack.type === 'greatsword' || attack.slot) {
    return previewWeaponAttack(rig, mount, elapsed, out, attack.slot, attack.type, attack.shield);
  }
  if (elapsed >= attack.clip.dur) return false;
  applyPose(rig, sample(attack.clip, elapsed, out));
  const { chest, handL, fArmL } = rig.J;
  if (attack.type === 'bow') {
    const aim = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
    handL.quaternion.copy(fArmL.getWorldQuaternion(new Quaternion()).invert().multiply(aim));
    const pull = Math.min(1, Math.max(0, (elapsed - .28) / .59));
    const grip = mount.getWorldPosition(new Vector3());
    const nock = chest.localToWorld(new Vector3(-.09 - .18 * pull, .23, .29 - .32 * pull));
    nock.lerp(grip, .65 * (1 - pull));
    if (elapsed >= .87) nock.z -= Math.min(.17, (elapsed - .87) * 1.8);
    placeHand(rig, 'R', nock, new Vector3(-.8, .08, -.12));
  } else if (!attack.shield && (attack.type === 'spear' || attack.type === 'hammer')) {
    const reach = attack.type === 'spear' ? .16 : -.08;
    placeHand(rig, 'L', mount.localToWorld(new Vector3(0, reach, 0)), new Vector3(.6, -.5, -.25));
  }
  return true;
}
