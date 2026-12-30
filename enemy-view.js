// ===== 敵を1体だけ見せる表示（hunt3d.html?enemyView=<敵ID>） =====
// 形と動きは狩りと同じデータを使う。ここにあるのはカメラ・動きの順番・大きさ比べだけ。
// enemy-gallery.html の中の枠で動き、準備ができたら親の画面へ操作口（api）を渡す。
import {LABELS} from './boss-attacks.js?v=0.173.0';
import {PARRY} from './perfect-dodge.js?v=0.173.0';
import {MOVES, moveOf, planMove, placeAt, spinAt, rollAt, gallopAt} from './boss-moves.js?v=0.173.0';
import {BossEffects} from './boss-effects.js?v=0.173.0';

const LOOP = Infinity, HUNTER_HEIGHT = 1.8;

// 動き＝[内部の動き, 秒数] の並び。終わると少し待って、はじめから繰り返す
function bossMotions({bossId, chargeBoss, MCL, authored}) {
  const list = [['idle','待機',[['idle',LOOP]]], ['walk','歩く',[['walk',LOOP]]]];
  const clip = (act, label) => list.push([act, label, [[act, MCL[act].dur]]]);
  const charge = () => list.push(['charge', bossId === 'stag_beetle' ? '飛行突進' : chargeBoss?.pounce ? '飛びかかり' : '突進', [
    ['cprep', MCL.cprep.dur*(chargeBoss?.windup || 1)], ['dash', chargeBoss?.pounce || 1.4], ['brake', MCL.brake.dur]]]);
  // 攻撃は boss-moves.js の表の順。rage は体力が半分を切ってから使う
  for (const move of MOVES[bossId]) {
    if (move.id === 'cprep') charge();
    else if (move.id === 'poison') list.push(['poison', LABELS.poison, [['poison', 1.63]]]);
    else clip(move.id, (move.label || LABELS[move.id])+(move.rage ? '（怒り）' : ''));
  }
  clip('roar', '咆哮'); clip('flinch', 'ひるみ');
  if (authored) list.push(['knockdown', '転倒', [['knockdown', authored.project.clips.fall.duration+.7]]]);
  list.push(['die', '討伐', [['die', Math.max(MCL.die.dur, authored?.project.clips.defeat.duration || 0)+1]]]);
  return list;
}
function mobMotions(d) {
  const list = [['idle',d.fly ? '地面で休む' : '待機',[['idle',LOOP]]]];
  const strike = {hop:.75, spore:.6, archer:.35}[d.ai] || .45, rest = ['recover', d.heavy ? 1.1 : .7];
  if (d.spd > 0) list.push(['walk',d.fly ? '飛ぶ' : '歩く',[['walk',LOOP]]]);
  if (d.ai === 'dash') {
    list.push(['charge', d.hop ? '飛びかかり' : d.fly ? '急降下' : '突進', [['wind',d.wind],['dash',d.hop ? .6 : .7],rest]]);
    if (d.reach) list.push(['attack',d.fly ? 'ひと刺し' : d.hop ? '舌ではたく' : d.look === 'boar' ? '牙で突き上げ' : d.look === 'eel' ? '電気かみつき' : 'かみつき',[['wind',d.wind],['strike',strike],rest]]);
  } else list.push(['attack','攻撃',[['wind',d.wind],['strike',strike],rest]]);
  list.push(['die','討伐',[['die',2.4]]]);
  return list;
}

function bossActor(c) {
  const {M, MCL, MB, P, sample, blendOut, setAct, applyPose, bullGait, chargeBoss, updateAuthored} = c;
  const sway = M.rig.n*3, pounce = chargeBoss?.pounce, dashRate = (chargeBoss?.dashSpeed || 15)/7.5;
  // その場で出す攻撃は、飛ぶ物や根なども見せる（体が動く攻撃は、体の動きだけをその場で見せる）
  const quiet = () => {}, effects = new BossEffects(c.scene, {ring:quiet, dust:quiet, sfx:quiet, shake:quiet, mouth:() => M.mouthPoint?.()});
  let clock = 0, serial = 0, plan = null;
  const tick = dt => {
    const a = M.act, move = moveOf(c.bossId, a); M.t += dt; clock += dt;
    if (a === 'idle') {
      const o = bullGait(null, M.ph, 0, 'walk'); o[sway] += Math.sin(clock*1.8)*.03; o[4] = Math.sin(clock*.9)*.15; M.tmp.set(o);
    } else if (a === 'walk') { M.ph += dt; M.tmp.set(bullGait(null, M.ph, 1, 'walk')); }
    else if (a === 'dash') { M.ph += dt*dashRate; M.tmp.set(bullGait(null, M.ph, 1, 'gallop')); }
    else if (a === 'cprep') sample(MCL.cprep, M.t/(chargeBoss?.windup || 1), M.tmp);
    else if (a === 'poison') sample(MCL.stomp, M.t*1.48, M.tmp);
    else if (move && gallopAt(move, M.t)) { M.ph += dt*2.2; M.tmp.set(bullGait(null, M.ph, 1, 'gallop')); }
    else if (MCL[a]) sample(MCL[a], M.t, M.tmp);
    else M.tmp.set(P(M.rig, MB));
    blendOut(M, M.tmp, dt);
    M.o.position.set(0, pounce && a === 'dash' ? .8*Math.sin(Math.PI*Math.min(1, M.t/pounce)) : 0, 0);
    M.o.rotation.set(0, move ? plan ? placeAt(plan, move, M.t).yaw : spinAt(move, M.t) : 0, 0);
    if (move?.roll) c.rollBoss(rollAt(move, M.t), true);
    effects.update(plan && {attack:{...plan, elapsed:M.t}});
    applyPose(M, M.pose); M.o.updateMatrixWorld(true);
    if (dt > 0) updateAuthored(dt);
  };
  return {o:M.o, motions:bossMotions(c), tick,
    start(act, first) {
      setAct(M, act, first ? .01 : .2);
      const move = moveOf(c.bossId, act);
      plan = move && planMove(move, {x:0, z:0, yaw:0}, {x:0, z:8});
      if (plan?.path.length) plan = null; else if (plan) plan.id = ++serial;
    }};
}
function mobActor({mobs, id}) {
  const m = mobs.spawn(id, 0, 0, {yaw:0, scale:1}), d = m.d;
  return {o:m.o, motions:mobMotions(d), flies:!!d.fly,
    start(act) {
      m.dead = act === 'die'; m.fall = 1; m.t = 0; m.state = act === 'walk' ? 'chase' : act;
      if (d.fly) { m.nap = act === 'idle'; m.wait = 9; m.fallV = 0; if (act !== 'idle' && m.alt < .4) m.alt = d.fly; } // 休む時だけ地面に降りる
      m.o.rotation.z = 0; m.o.scale.setScalar(m.scale); m.o.position.y = 0;
      m.moving = act === 'walk' || (act === 'dash' && !d.hop);
      m.speedNow = act === 'walk' ? d.spd : act === 'dash' ? d.dash : 0;
    },
    tick(dt) { if (!m.dead) m.t += dt; mobs.update(dt, null); }};
}

// 見えている形だけの大きさと三角形の数（影の輪郭線は数えない）
function measure(T, root) {
  root.updateMatrixWorld(true);
  const box = new T.Box3(), v = new T.Vector3(); let triangles = 0;
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.material.side === T.BackSide || mesh.material.opacity === 0) return;
    const pos = mesh.geometry.attributes.position;
    triangles += (mesh.geometry.index?.count ?? pos.count)/3;
    for (let i = 0; i < pos.count; i++) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
  });
  return {box, size:box.getSize(new T.Vector3()), triangles:Math.round(triangles)};
}

async function makeHunter() {
  const {newCharacter} = await import('./lib/jsm/kajutou/wardrobe.js?v=0.173.0');
  const {animate} = await import('./lib/jsm/kajutou/wardrobe-motion.js?v=0.173.0');
  const avatar = newCharacter({}, 'male');
  await avatar.clothes.dress({}, {}, 'far');
  avatar.clothes.update(.016, animate(avatar, 'idle', 0, {}), 10);
  return avatar.o;
}

export function startEnemyView(c) {
  const {T, scene, cam, R, cv, gtex} = c;
  const actor = c.mobs ? mobActor(c) : bossActor(c);
  const state = {motion:'idle', speed:1, paused:false, yaw:.65, pitch:.12, zoom:1, auto:false, field:false, compare:false};
  let steps = [], step = 0, time = 0, hunter = null, hunterLoading = null, disposed = false;

  // 背景：無地のときは狩り場の地面や木を隠す（光はゲームと同じものを残す）
  const scenery = scene.children.filter(o => o !== actor.o && !o.isLight && o !== scene.userData.sun.target);
  const fog = scene.fog, plain = new T.Color(0x5a6577);
  const floor = new T.Mesh(new T.CircleGeometry(1, 64).rotateX(-Math.PI/2), new T.MeshToonMaterial({color:0x8792a2, gradientMap:gtex}));
  floor.receiveShadow = true; scene.add(floor);
  const sun = scene.userData.sun, off = scene.userData.sunOff || [-25,45,-18];
  sun.position.set(...off); sun.target.position.set(0, 0, 0);

  function play(id) {
    const motion = actor.motions.find(([key]) => key === id) || actor.motions[0];
    state.motion = motion[0]; steps = motion[2]; step = 0; time = 0; actor.start(steps[0][0]);
  }
  function advance(dt) {
    time += dt; actor.tick(dt);
    if (time < (steps[step]?.[1] ?? .6)) return;
    step++; time = 0;
    if (step > steps.length) step = 0;
    actor.start(steps[step]?.[0] ?? 'idle', step === 0);
  }

  actor.start('idle', true); actor.tick(0); actor.tick(.02);
  const info = measure(T, actor.o), {size} = info;
  if (actor.flies) info.box.min.y = 0; // 地面に降りても見えるように
  floor.scale.setScalar(Math.max(size.x, size.z)*.75+.5);

  function place() {
    const shown = hunter?.visible ? info.box.clone().expandByPoint(hunter.position).expandByPoint(
      new T.Vector3(hunter.position.x+.35, HUNTER_HEIGHT, hunter.position.z+.35)) : info.box;
    const aim = shown.getCenter(new T.Vector3()), r = shown.getSize(new T.Vector3()).length()/2;
    const half = Math.tan(cam.fov*Math.PI/360), fit = r/Math.min(half, half*cam.aspect)*1.02/state.zoom;
    cam.position.set(aim.x+Math.sin(state.yaw)*Math.cos(state.pitch)*fit, Math.max(.06, aim.y+Math.sin(state.pitch)*fit), aim.z+Math.cos(state.yaw)*Math.cos(state.pitch)*fit);
    cam.lookAt(aim);
  }
  cam.fov = 32; cam.near = .05; cam.updateProjectionMatrix();

  function background() {
    for (const o of scenery) o.visible = state.field;
    floor.visible = !state.field; scene.fog = state.field ? fog : null; scene.background = state.field ? null : plain;
  }
  async function compare() {
    if (state.compare && !hunter) {
      hunterLoading ||= makeHunter();
      try { hunter = await hunterLoading; } catch (error) { hunterLoading = null; state.compare = false; api.onchange?.(); throw error; }
      if (!hunter.parent) { hunter.position.set(info.box.max.x+.5, 0, info.box.max.z+.5); scene.add(hunter); }
    }
    if (hunter) hunter.visible = state.compare;
  }

  const api = {
    id:c.id, motions:actor.motions.map(([id, label]) => ({id, label:label+(PARRY.has(id === 'charge' ? 'cprep' : id) ? '（押し返せる）' : '')})),
    info:{triangles:info.triangles, height:size.y, width:size.x, length:size.z},
    state, onchange:null,
    set(next) {
      Object.assign(state, next);
      state.zoom = Math.min(5, Math.max(.5, state.zoom)); state.pitch = Math.min(1.45, Math.max(-.25, state.pitch));
      if ('motion' in next) play(next.motion);
      if ('field' in next) background();
      const done = 'compare' in next ? compare() : Promise.resolve();
      api.onchange?.();
      return done;
    },
    // 止めたまま少しだけ進める
    nudge(dt = 1/15) { state.paused = true; advance(dt); api.onchange?.(); },
  };

  // 操作：ドラッグで回転、2本指・ホイールで拡大
  const fingers = new Map(); let pinch = 0;
  const gap = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x-b.x, a.y-b.y) : 0; };
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, {x:e.clientX, y:e.clientY}); pinch = gap(); api.set({auto:false}); });
  cv.addEventListener('pointermove', e => {
    const p = fingers.get(e.pointerId); if (!p) return;
    const dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY;
    if (fingers.size > 1) { const n = gap(); if (pinch && n) api.set({zoom:state.zoom*n/pinch}); pinch = n; }
    else api.set({yaw:state.yaw-dx*.009, pitch:state.pitch+dy*.006});
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(type, e => { fingers.delete(e.pointerId); pinch = gap(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); api.set({zoom:state.zoom*Math.exp(-e.deltaY*.001)}); }, {passive:false});

  background(); play('idle');
  let last = performance.now();
  function frame(now) {
    if (disposed) return;
    const dt = Math.min(.05, Math.max(0, now-last)/1000); last = now;
    if (!state.paused) advance(dt*state.speed);
    if (state.auto) state.yaw += dt*.65;
    place(); scene.userData.sky.position.copy(cam.position); R.render(scene, cam);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // 敵を切り替えるたびに枠を開き直すので、描画の資源をすぐ返す
  addEventListener('pagehide', e => { if (e.persisted) return; disposed = true; R.dispose(); R.forceContextLoss(); });

  api.zones = c.zones; // 当たり判定のある部位（獣生態録の「弱点と部位」に使う）
  window.ENEMY_VIEW = api;
  if (window.parent !== window) window.parent.dispatchEvent(new window.parent.CustomEvent('enemy-view-ready', {detail:api}));
  return api;
}
