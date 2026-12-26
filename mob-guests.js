// ===== 大型獣の狩りの途中に現れる中型獣 =====
// 中型獣の狩猟（1体だけを狩る依頼）と同じ3Dモデルと動きを、小型獣の仕組み（mobs.js）で動かせる形にする。
// 強さと攻撃のしかたは data/world.json の guests、体力は狩猟の時と同じ（hunt3d.html の bossHp）。
import {loadBossRig} from './boss-rig.js?v=0.130.0';
import {MOUTHS, mouthOpen} from './boss-mouth.js?v=0.81.1';
import {MOVES} from './boss-moves.js?v=0.152.0';

// 近くの攻撃に使う動き：[技の名前, 当たる秒]
const STRIKE = {boar:['butt', .52], wolf:['clawPair', .62], forest_rabbit:['earWhip', .8], giant_frog:['butt', .52]};
const SIZE = 1.25; // 大型獣と同じ拡大（hunt3d.html の bullInit）
const POUNCE = {wolf:.8, forest_rabbit:1.5, giant_frog:1.4}; // 飛びかかる高さ

// c：{T, P, clip, sample, applyPose, bullGait, commonClips, buildSkinnedBull, clamp, version}
export async function loadGuest(id, height, c) {
  const at = new URL(`./img/3d/bosses/${id}/boss.json?v=${c.version}`, location.href), response = await fetch(at);
  if (!response.ok) throw new Error('boss.json: '+response.status);
  const project = await response.json(), o = new c.T.Group();
  const model = project.skinnedModel ? await bones(id, new URL(project.skinnedModel, at).href, height, c) : await clips(id, project, at, c);
  model.body.scale.setScalar(SIZE); o.add(model.body);
  const [, hitAt] = STRIKE[id], windOf = m => c.clamp(m.t/m.d.wind, 0, 1);
  function animate(m, dt) {
    const {state, t} = m, hop = state === 'dash' && POUNCE[id];
    m.ph += dt*(m.moving ? m.speedNow : 0)/(m.speedNow > 5 ? 7.5 : 3.6);
    if (state === 'wind') m.dashMode ? model.play('cprep', windOf(m), dt, true) : model.play('strike', windOf(m)*hitAt*.9, dt);
    else if (state === 'strike') model.play('strike', hitAt*.9+t, dt);
    else if (state === 'dash') model.walk(hop ? t*1.4 : m.ph, true, dt);
    else if (state === 'hit') model.play('flinch', t, dt);
    else if (m.moving) model.walk(m.ph, m.speedNow > 5, dt);
    else model.idle(m.idle, dt);
    model.body.position.y = hop ? hop*Math.sin(Math.PI*c.clamp(t/.6, 0, 1)) : 0;
  }
  return {o, J:{}, kind:'guest', animate, die(m, dt) { model.body.position.y *= .8; model.play('die', m.t, dt); }, dispose:model.dispose};
}

// 四つ足の骨組みのモデル（大猪・古狼・毒ガエル）：動きは hunt3d.html の大型獣と同じ計算
async function bones(id, url, height, c) {
  const b = await c.buildSkinnedBull(url, id, height), rest = {neck:[0, 0, 0], head:[0, 0, 0], tail1:[0, 0, 0], tail2:[0, 0, 0]}, own = {}, next = c.P(b.rig, rest);
  c.commonClips(b.rig, rest, own);
  const [name] = STRIKE[id], move = MOVES[id].find(entry => entry.id === name);
  own.strike = move.keys ? c.clip(b.rig, rest, move.keys) : own[name];
  b.pose = c.P(b.rig, rest);
  const show = (pose, dt, rate = 14) => { const k = Math.min(1, dt*rate); for (let i = 0; i < pose.length; i++) b.pose[i] += (pose[i]-b.pose[i])*k; c.applyPose(b, b.pose); };
  return {body:b.o, dispose() {},
    play(act, t, dt, whole) { show(c.sample(own[act], whole ? t*own[act].dur : t, next), dt, act === 'strike' ? 30 : 14); },
    walk(ph, run, dt) { show(c.bullGait(null, ph, run ? 1 : .8, run ? 'gallop' : 'walk', b.rig, rest, false), dt); },
    idle(clock, dt) { const pose = c.bullGait(null, 0, 0, 'walk', b.rig, rest, false); pose[4] = Math.sin(clock*.9)*.15; show(pose, dt, 8); }};
}

// 動きを boss.json に持つモデル（跳ね兎）
async function clips(id, project, at, c) {
  const rig = await loadBossRig(project, part => part.model ? new URL(part.model+'?v='+c.version, at).href : null, false, MOUTHS[id]);
  const body = new c.T.Group(), own = project.clips, names = {strike:STRIKE[id][0], die:'defeat'}; body.add(rig.root);
  const show = (clip, t, loop, dt, down) => { rig.apply(clip, t, loop, Math.min(1, dt*18)); rig.plantFeet(loop || down || clip.plant, down); };
  return {body, dispose() {},
    play(act, t, dt, whole) {
      const clip = own[names[act] || act]; show(clip, whole ? t*clip.duration : t, false, dt, act === 'die');
      if (rig.jaw) { const open = mouthOpen(id, act === 'strike' ? names.strike : act, t); rig.jaw.rotation.x = .75*open; rig.inside.setOpen(open); }
    },
    walk(ph, run, dt) { const clip = run ? own.run : own.walk; show(clip, ph*clip.duration, true, dt); },
    idle(clock, dt) { show(own.idle, clock, true, dt); }};
}
