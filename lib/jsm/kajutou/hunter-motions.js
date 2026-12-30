import { Quaternion, Vector3 } from 'three';
import { applyWeaponMotion, readWeaponMotion } from './weapon-motion.js?v=0.173.0';

// 動きの出どころと作り方は docs/hunter-3d/MOTIONS.md
const common = ['walk', 'jog', 'run', 'sprint', 'run-stop', 'roll-moving', 'roll-standing', 'slide', 'flinch', 'flinch-head',
  'knockdown', 'death', 'dizzy', 'tend', 'drink', 'back-draw', 'back-sheathe'];
// 武器ごとの、抜刀・納刀・構え・防御。技の動きは hunter-moves.js の motion
const profiles = {
  greatsword: { draw: 'back-draw', sheathe: 'back-sheathe', stance: 'great-ready', walk: 'great-walk', guard: ['great-guard', .6] },
  tachi: { draw: 'back-draw', sheathe: 'back-sheathe', stance: 'tachi-stance' },
  sword: { draw: 'sword-draw', sheathe: 'sword-sheathe', stance: 'shield-idle', guard: ['shield-bash', .4], hit: 'shield-hit' },
  dual: { draw: 'back-draw', sheathe: 'back-sheathe', stance: 'dual-idle' },
  hammer: { draw: 'back-draw', sheathe: 'back-sheathe', stance: 'great-stance' },
  spear: { draw: 'back-draw', sheathe: 'back-sheathe', stance: 'shield-idle', guard: ['shield-bash', .4], hit: 'shield-hit' },
  bow: { draw: 'back-draw-left', sheathe: 'back-sheathe', aim: ['bow-shoot', .1] },
};

// Studio の試用画面の古い体だけは、腕を90°ねじったTポーズで付いているので、そのねじれを足す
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

// With the arm hanging and no axial turn, the scanned palm faces backwards.
// PALM turns the forearm, then the hand, so that the palm faces the thigh as in
// the resting pose. sign: +1 left, -1 right.
export const PALM={forearm:.62,hand:.83};

// 歩きから全力の走りまで。tools/gait-from-mocap.py が作った1周期の動きを、速さに合わせて混ぜる。
// どれも位相 1/4 で左足、3/4 で右足が着くので、混ぜても足はそろい、足音（listen.js）も同じ位相で鳴る
const GAITS = [['walk', 1.4], ['jog', 2.9], ['run', 6.2], ['sprint', 8.8]];
const gaitMix = speed => {
  const next = GAITS.findIndex(([, at]) => speed < at);
  if (next === 0) return [GAITS[0][0], GAITS[0][0], 0];
  if (next < 0) return [GAITS.at(-1)[0], GAITS.at(-1)[0], 0];
  const [from, low] = GAITS[next-1], [to, high] = GAITS[next];
  return [from, to, (speed-low)/(high-low)];
};
// その速さで1周期（2歩）に進む長さ。モーションがまだない時は undefined
export function gaitStride(motions, speed) {
  const [from, to, mix] = gaitMix(speed), a = motions?.[from]?.stride, b = motions?.[to]?.stride;
  return a && b ? a+(b-a)*mix : undefined;
}
const gaitQ = new Quaternion(), gaitB = new Quaternion(), hipTurn = new Quaternion(), gaitP = new Vector3(), gaitR = new Vector3();
const LEGS = ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
// weight：今の姿勢からどれだけこの動きへ寄せるか。legsOnly：上半身は今の姿勢のまま、足だけを歩かせる
export function applyGait(hunter, motions, speed, phase, weight = 1, legsOnly = false) {
  const [from, to, mix] = gaitMix(speed), a = motions?.[from], b = motions?.[to];
  if (!a || !b) return false;
  const at = ((phase%1)+1)%1, read = (key, out) => {
    out.fromArray(a.tracks.get(key).evaluate(at*a.duration));
    if (!mix) return out;
    const other = b.tracks.get(key).evaluate(at*b.duration);
    return out.isQuaternion ? out.normalize().slerp(gaitB.fromArray(other).normalize(), mix) : out.lerp(gaitR.fromArray(other), mix);
  };
  read('motionRoot.position', gaitP).sub(hunter.pivot.position);
  if (legsOnly) {
    // 腰のひねりの分だけ、ももを戻して足を正面へ向ける
    hipTurn.multiplyQuaternions(hunter.body.quaternion, hunter.J.hips.quaternion).invert().multiply(read('hips.quaternion', gaitQ));
    for (const name of LEGS) { read(name+'.quaternion', gaitQ); if (name.startsWith('thigh')) gaitQ.premultiply(hipTurn); hunter.J[name].quaternion.slerp(gaitQ, weight); }
    hunter.body.position.y += (gaitP.y-hunter.body.position.y)*weight;
    return true;
  }
  hunter.body.position.lerp(gaitP, weight);
  hunter.body.quaternion.slerp(gaitQ.identity(), weight);
  for (const [name, joint] of Object.entries(hunter.J)) joint.quaternion.slerp(read(name+'.quaternion', gaitQ), weight);
  return true;
}
// 名前が -left で終わる動きは、元の動きを左右逆にした物（弓は左手で背中から取る）
function mirrored(motion) {
  const tracks = new Map();
  for (const [name, track] of motion.tracks) {
    const other = name.replace(/([LR])(?=\.quaternion$)/, side => side === 'L' ? 'R' : 'L');
    tracks.set(other, { evaluate(time) {
      const [x, y, z, w] = track.evaluate(time);
      return w === undefined ? [-x, y, z] : [x, -y, -z, w];
    } });
  }
  return { ...motion, tracks };
}
export function hunterMotionProfile(hunter) {
  return profiles[hunter.motionSet || hunter.weaponLook || 'greatsword'] || {};
}

// moves：hunter-moves.js の技の表（1つでも、全部の武器の分でもよい）
export function loadHunterMotions(joints, moves = [], {blocky = true} = {}) {
  const names = new Set([...common, ...Object.values(profiles).flatMap(profile => Object.values(profile).map(name => Array.isArray(name) ? name[0] : name)),
    ...moves.flatMap(move => [move.motion, move.hold?.motion]).filter(Boolean)]);
  return Promise.all([...names].map(async name => {
    try {
      const url = new URL('../../../img/3d/hunter/motions/' + name.replace(/-left$/, '') + '.glb?v=0.173.0', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const read = await readWeaponMotion(await response.arrayBuffer(), joints), source = name.endsWith('-left') ? mirrored(read) : read;
      return [name, blocky || source.stride ? source : untwistArms(source)];
    } catch (error) {
      console.warn('ハンターのモーションを読み込めませんでした:', name, error.message);
      return [name, null];
    }
  })).then(Object.fromEntries);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// 技の時間を、動きの時間に直す。武器が正面を通る時刻（motion.hits）を、当たる時間の真ん中に合わせる
function attackTime(clip, time, motion) {
  const middle = ([from, to]) => (from + to) / 2;
  const windows = clip.hits || (clip.hit ? [clip.hit] : []), hits = motion.hits || [];
  // 続けて当たる技でも武器を1度しか振らない時は、始めの当たりに合わせて、そのまま止める
  const marks = windows.slice(0, hits.length).map((window, i) => [middle(window), hits[i]]);
  const keys = [[0, 0], ...marks];
  // 当たったあとは元の速さで動き、終わったらその姿勢で止まる。技より長い動きだけ、少し早送りにする
  const [last, at] = keys.at(-1), rate = clamp((motion.duration - at) / (clip.dur - last), 1, 1.6);
  keys.push([last + Math.max(.001, (motion.duration - at) / rate), motion.duration], [Infinity, motion.duration]);
  const i = Math.max(1, keys.findIndex(([to]) => time <= to)), [a, from] = keys[i - 1], [b, to] = keys[i];
  return b === Infinity ? to : from + (to - from) * clamp((time - a) / (b - a), 0, 1);
}

// 足の低い方のうらが地面につくまで体を下ろす（構えのまま動かない姿勢用）
const crouched = new Set(['great-guard', 'shield-bash']);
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
  const drinking = ['neck', 'head', 'uArmR', 'fArmR', 'handR'], sip = new Quaternion();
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

    if (action === 'loco' && hunter.guard && motions[profile.guard?.[0]]) {
      moving = running = false; stop = loopName = null;
      return choose(...profile.guard, 'guard-' + profile.guard[0]);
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
        if (stop.time < .8) return choose(stop.name, stop.time);
        stop = null;
      }
      // 歩きと走りの位相は、進んだ距離から決まる hunter.ph。足音も同じ位相で鳴る
      const back = hunter.wantDir != null && Math.cos(hunter.wantDir-hunter.yaw) < -.3;
      const upper = hunter.drawn && !back ? moving && motions[profile.walk] ? profile.walk : profile.stance : null;
      const gait = moving && !(hunter.drawn && back) && gaitStride(motions, hunter.spd) ? {gait: true, legsOnly: Boolean(hunter.drawn)} : null;
      if (upper !== loopName) { loopName = upper; timeInLoop = 0; }
      else timeInLoop += delta;
      const motion = motions[upper];
      // 構えは、始めと終わりがつながらない物も使えるように、行って戻る（息をするくらいの速さ）
      // 歩きの1周期の動きは、足と同じ位相で進める
      const base = motion ? {...choose(upper, motion.cycle ? ((hunter.ph%1)+1)%1 * motion.duration : (1 - Math.cos(timeInLoop / Math.max(1.4, motion.duration) * Math.PI)) / 2 * motion.duration), loop: true} : null;
      return gait ? {...base, ...gait, key: 'gait-'+(upper || (hunter.drawn ? 'drawn' : 'free')), loop: true} : base;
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
    if (action === 'roll') return timed(hunter.rollFast ? 'slide' : hunter.rollMoving ? 'roll-moving' : 'roll-standing');
    if (action === 'draw' || action === 'sheathe') return timed(profile[action]);
    if (action === 'hit') return timed(hunter.drawn && profile.hit || (hunter.hits % 2 ? 'flinch-head' : 'flinch'));
    if (action === 'down') return timed('knockdown');
    if (action === 'tend') return timed('tend');
    // 罠を仕掛ける・仲間を助け起こす：すぐしゃがみ、長さに関係なく、終わりぎわにすぐ立つ
    if ((action === 'set' || action === 'aid') && motions.tend) {
      const t = hunter.t, end = clip.dur-.4, u = t < .4 ? t/.4*.25 : t > end ? .75+(t-end)/.4*.25 : .25+.5*(t-.4)/(end-.4);
      return choose('tend', clamp(u, 0, 1)*motions.tend.duration, action+'-tend');
    }
    if (action === 'dizzy' && motions.dizzy) return {...choose('dizzy', hunter.t % motions.dizzy.duration), loop: true};
    if (clip.motion && motions[clip.motion]) {
      const motion = motions[clip.motion];
      const charging = clip.hold !== undefined && hunter.chargeT > 0 && !hunter.released && hunter.t === clip.hold;
      if (charging && motions[clip.holdMotion])
        return choose(clip.holdMotion, motions[clip.holdMotion].duration * clamp(hunter.chargeT / 1.3, 0, 1), action + '-hold');
      return choose(clip.motion, attackTime(clip, hunter.t, motion), action + '-' + clip.motion);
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
        if(next.motion)applyWeaponMotion(hunter, next.motion, next.time);
        if(next.gait)applyGait(hunter,motions,hunter.spd,hunter.ph,clamp((hunter.spd-.2)/.9,0,1),next.legsOnly);
        if(layerFeet){footworkNames.forEach((name,i)=>hunter.J[name].quaternion.copy(footwork[i]));hunter.body.position.y=lowerY;}
        else if(crouched.has(next.name))plantFeet(hunter);
        // 弓は上半身の向き（狙い）を変えずに、足だけを歩かせる。腰のひねりの分だけ、ももを戻して足を正面へ向ける
        if(bow&&feet>.01){
          turn.multiplyQuaternions(hunter.body.quaternion,hunter.J.hips.quaternion).invert().multiply(footwork[0]);
          footworkNames.forEach((name,i)=>{if(!i)return;leg.copy(footwork[i]);if(name.startsWith('thigh'))leg.premultiply(turn);hunter.J[name].quaternion.slerp(leg,feet)});
          hunter.body.position.y+=(lowerY-hunter.body.position.y)*feet;
        }
      }
      // 回復薬を飲む：歩きながらでも飲めるように、頭と右腕だけを重ねる
      if(hunter.drinkT>0&&motions.drink){
        const past=1-hunter.drinkT/hunter.drinkTime,weight=clamp(Math.min(past,1-past)*7,0,1);
        for(const name of drinking)hunter.J[name].quaternion.slerp(sip.fromArray(motions.drink.tracks.get(name+'.quaternion').evaluate(past*motions.drink.duration)).normalize(),weight);
      }
      lastTime=next?.time||0;lastAction=hunter.act;
      fade += Math.max(0,delta);
      // Crossfade every authored source, including Studio clips. Keep action starts quick.
      const fadeTime = hunter.act==='loco' ? (!next&&fromAuthored ? .20 : .16) : hunter.act==='roll' ? .06 : hunter.fromDraw ? .2 : .09;
      const blending = hadFrame && (key || fromAuthored) && fade < fadeTime;
      if (blending) {
        const t=clamp(fade/fadeTime,0,1),alpha=t*t*(3-2*t);
        capture(hunter, names, mixed);
        hunter.pivot.quaternion.identity();
        hunter.body.position.copy(transition.position).lerp(mixed.position, alpha).sub(hunter.pivot.position);
        hunter.body.quaternion.copy(transition.rotation).slerp(mixed.rotation, alpha);
        names.forEach((name, index) => hunter.J[name].quaternion.copy(transition.joints[index]).slerp(mixed.joints[index], alpha));
      }
      // 走りながら抜く時は、勢いがある間、足だけは走り続ける
      if (next && hunter.glide > 0 && !hunter.stepping && (hunter.act === 'draw' || hunter.act.startsWith('atk'))) applyGait(hunter, motions, hunter.glide, hunter.ph, clamp((hunter.glide-.3)/1.5, 0, 1), true);
      capture(hunter, names, previous);
      hadFrame = true;
      hunter.motionPlayback = next?.key || null;
      hunter.motionGrip = next?.motion?.grip || null; // 武器の持ち方（weapon-grip.js の alignGrip）
      return Boolean(next || blending);
    },
  };
}
