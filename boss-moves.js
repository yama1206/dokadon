// ===== ボスの攻撃の表 =====
// 1体につき10種類。old は前からある攻撃（形は boss-attacks.js）、それ以外はここだけで完結する。
// 時間はすべて動きの時間（秒）。beat＝最初に当たる時、active＝当たる時間の合計、dur＝動きの終わり。
// shape(c) が当たる場所（areas）と体の移動（path）を返す。area の from/until は beat からの秒。
// keys があるものは共通の四つ足の骨の動き。ウサギ・クワガタとステージ4の3体は boss.json の clips に同じ名前の動きがある。

import {bossSpeed} from './boss-rhythm.js?v=0.167.0';
import {keepPoint} from './arena.js?v=0.94.0';
import {KITS, WORLD} from './world.js?v=0.167.0';

const X = v => [v, 0, 0];
const legs = (f, fl, b, bl) => ({fUL:X(f), fUR:X(f), fLL:X(fl), fLR:X(fl), bUL:X(b), bUR:X(b), bLL:X(bl), bLR:X(bl)});
const CROUCH = {neck:X(.2), ...legs(-.28, .42, .4, .3), _r:[-.25, 0, .03]};
const LAND = {neck:X(.34), ...legs(.15, .12, .1, .15), _r:[-.2, 0, .06]};
const AIR = (h, pitch = -.1) => ({...legs(-.6, .7, .6, -.1), tail1:X(-.2), _r:[h, 0, pitch]});
const REAR = {neck:X(-.35), head:X(.15), jaw:X(.45), ...legs(-.9, 1.25, .6, -.1), tail1:X(-.3), _r:[0, 0, -.6]};
const GAPE = {neck:X(-.25), head:X(-.15), jaw:X(.8), _r:[-.1, -.3, -.04]};
const SNAP = {neck:X(.16), head:X(.1), jaw:X(.02), ...legs(-.25, .1, .3, 0), _r:[-.08, .45, .05]};
const DIG = {neck:X(.72), head:X(.3), ...legs(-.2, .4, .05, .15), _r:[-.16, 0, .07]};
const TOSS = {neck:X(-.55), head:X(-.38), _r:[.06, .25, -.2]};
const INHALE = {neck:X(-.4), head:X(-.2), jaw:X(.2), _r:[.02, -.35, -.12]};
const SPIT = {neck:X(.1), jaw:X(.85), _r:[-.08, .3, .05]};
const COIL = {neck:[.1, -.35, 0], tail1:[.1, .75, 0], tail2:[0, .45, 0], ...legs(-.1, .25, .15, .25), _r:[-.18, 0, 0]};
const WHIRL = {neck:[.1, .4, 0], tail1:[.1, -.6, 0], tail2:[0, -.45, 0], ...legs(-.1, .25, .15, .25), _r:[-.16, 0, 0]};
const claw = s => {
  const side = s > 0 ? 'L' : 'R';
  return [
    {['fU'+side]:[-1.2, 0, .25*s], ['fL'+side]:X(.5), neck:[-.1, .35*s, 0], jaw:X(.35), _r:[.04, -.15, -.2]},
    {['fU'+side]:[.25, 0, -.3*s], ['fL'+side]:X(.1), neck:[.16, -.35*s, 0], jaw:X(.1), _r:[-.1, .4, .06]}];
};
// 続けて跳ぶ：[踏み切り, 着地] の並び
const jumps = (list, h, end, pitch) => [[0, {}], ...list.flatMap(([up, down], i) => [
  [i ? up : up*.8, CROUCH], [(up+down)/2, AIR(h, pitch), 'out'], [down, LAND, 'in2']]), [list.at(-1)[1]+.25, LAND], [end, {}]];
const bites = (times, end) => [[0, {}], ...times.flatMap(t => [[t-.18, GAPE, 'out'], [t, SNAP, 'in2']]), [times.at(-1)+.2, SNAP], [end, {}]];
const hold = (a, t1, b, t2, t3, end) => [[0, {}], [t1, a, 'out'], [t2, b, 'in2'], [t3, b], [end, {}]];

const front = {face:'front'}, around = {face:'any'}, behind = {face:'back'};
const old = (id, near, far, w = 3, more = front) => ({id, old:true, near, far, w, ...more});

// ----- 同じ種類の攻撃の形 -----
const rush = (points, times, radius) => c => {
  const stops = [c.here, ...points(c)], path = [], areas = [];
  times.forEach(([a, b], i) => {
    const p = stops[i], q = stops[i+1], yaw = Math.atan2(q.x-p.x, q.z-p.z);
    path.push({a, b, x0:p.x, z0:p.z, x1:q.x, z1:q.z, yaw});
    areas.push(c.lane(p, q, radius, a, b));
  });
  return {path, areas};
};
const hops = (list, stride, radius) => c => {
  const total = Math.min(Math.max(1, c.d-1.2), stride*list.length), path = [], areas = [];
  let last = c.here;
  list.forEach(([a, b], i) => {
    const to = c.front(total*(i+1)/list.length);
    path.push({a, b, x0:last.x, z0:last.z, x1:to.x, z1:to.z, ease:true});
    areas.push(c.circle(to, radius, b, b+.2));
    last = to;
  });
  return {path, areas};
};
const dropOn = (a, b, radius, short = 0) => c => {
  const to = c.beyond(c.target, -short);
  return {path:[{a, b, x0:c.here.x, z0:c.here.z, ...c.end(to), ease:true}], areas:[c.circle(c.target, radius, b, b+.22)]};
};
// 撃ち出す物：標的のまわりへ山なりに飛び、落ちた所に当たる
const shots = (offsets, radius, beat, gap, height) => c => ({areas:offsets.map(([side, ahead], i) => ({
  ...c.circle(c.near(side, ahead), radius, beat+gap*i, beat+gap*i+.2), shot:{...c.front(1.9), y:height, flight:.55}}))});
const line = (n, step, radius, beat, gap) => c => ({areas:Array.from({length:n}, (_, i) =>
  c.circle(c.front(3.4+step*i), radius+.07*i, beat+gap*i, beat+gap*i+.24))});
const wave = (outer, t0, t1) => c => ({areas:[c.ring(c.here, 1.6, outer, .45, t0, t1)]});
const fan = (angles, length, radius, t0, t1) => c => ({areas:angles.map(a => c.lane(c.front(2, 0, a), c.front(length, 0, a), radius, t0, t1))});
// 空から降る物を、標的のまわりへ次々に落とす
const rain = (n, radius, beat, gap, spread = 6.5, sky = true) => c => ({areas:Array.from({length:n}, (_, i) => {
  const a = i*2.4+c.random(), r = i%4 ? 2.5+c.random()*spread : 0, t = beat+i*gap;
  return {...c.circle({x:c.target.x+Math.sin(a)*r, z:c.target.z+Math.cos(a)*r}, radius, t, t+.22), ...(sky ? {shot:{y:13, sky:true, flight:.7}} : {})};
})});
// 地面の下を通って、標的の足元から飛び出す：[もぐり終わり, 着いた時, 飛び出す時] の並び
const burrow = (list, radius) => c => {
  const path = [], areas = [];
  let last = c.here;
  list.forEach(([a, b, hit], i) => {
    const s = i%2 ? 3.4 : -3.4, to = i ? c.near(i === list.length-1 ? 0 : s, i%2 ? 1 : -1) : c.target;
    path.push({a, b, x0:last.x, z0:last.z, ...c.end(to), ease:true}); areas.push(c.circle(to, radius, hit, hit+.24)); last = to;
  });
  return {path, areas};
};
// 体のまわりへ何本も走る筋
const star = (n, length, radius, t0, t1, first = 1.6) => c => ({areas:Array.from({length:n}, (_, i) => c.lane(c.front(first, 0, i*Math.PI*2/n), c.front(length, 0, i*Math.PI*2/n), radius, t0, t1))});
// 吐きながら左右へ振る
const sweeping = (length, radius, beat, gap = .11, wide = .2) => c => ({areas:[3,2,1,0,-1,-2,-3].map((k, i) => c.lane(c.front(2.6,0,k*wide), c.front(length,0,k*wide), radius, beat+i*gap, beat+gap*1.27+i*gap))});
const twoHits = (ahead, side, radius, beat, gap) => c => ({path:[c.step(beat-.12,beat+.06,1), c.step(beat+gap-.12,beat+gap+.06,1.2)],
  areas:[c.circle(c.front(ahead,side),radius,beat,beat+.2), c.circle(c.front(ahead+1.1,-side),radius,beat+gap,beat+gap+.2)]});
const bite = (reach, radius, beat, stepIn = 2.2) => c => ({path:[c.step(beat-.14,beat+.02,stepIn)], areas:[c.lane(c.front(2.8),c.front(reach),radius,beat,beat+.26)]});
const zig = c => {
  const n = Math.min(21, Math.max(12, c.d+5));
  return [c.front(n*.33, 2.6), c.front(n*.68, -2.6), c.front(n)];
};
const through = (c, over) => c.beyond(c.target, over);
// 横へ回り込んでから標的へ飛び込む
const flank = (side, ahead, hop, strike, radius, over) => c => {
  const s = c.random() < .5 ? -1 : 1, p = c.near(side*s, ahead), q = c.target, yaw = Math.atan2(q.x-p.x, q.z-p.z);
  const e = {x:q.x+Math.sin(yaw)*over, z:q.z+Math.cos(yaw)*over};
  return {
    path:[{a:hop[0], b:hop[1], x0:c.here.x, z0:c.here.z, ...c.end(p), ease:true},
      {a:strike[0], b:strike[1], x0:p.x, z0:p.z, ...c.end(e), yaw}],
    areas:[c.lane(p, over > 0 ? e : q, radius, strike[0], strike[1])]};
};

export const MOVES = {
  meadow_bull:[
    old('stomp',0,6.2), old('butt',0,6.2), old('headLift',0,8.6), old('leapSlam',0,6,2,around), old('shockFan',3,12.5),
    old('cprep',6,30,4), old('rearKick',0,7.4,7,behind), old('sideCheck',0,6.8,6,{face:'side'}),
    {id:'returnRush', label:'折り返し突進', near:8, far:24, w:3, ...front, damage:40, beat:.95, active:1.95, dur:3.5, fx:'rush', gallop:[[.95,1.7],[2.15,2.9]],
      shape:rush(c => [through(c, 6), c.here], [[.95,1.7],[2.15,2.9]], 1.85),
      keys:[[0,{}],[.4,DIG,'out'],[.9,{...DIG,_r:[-.2,-.3,.06]}],[2.9,DIG],[3.5,{}]]},
    {id:'rockToss', label:'大地えぐり', near:7, far:24, w:3, ...front, damage:34, beat:1.3, active:.65, dur:2.1, fx:'rock',
      shape:shots([[0,0],[-3.4,.6],[3.4,.6]], 1.75, 1.3, .2, 1.4), keys:hold(DIG, .5, TOSS, .78, 1.1, 2.1)},
  ],
  boar:[
    old('stomp',0,5.6), old('butt',0,5.6), old('headLift',0,7.8), old('leapSlam',0,5.4,3,around), old('shockFan',3,11),
    old('cprep',5,30,5), old('rearKick',0,6.6,6,behind), old('sideCheck',0,6.2,7,{face:'side'}),
    {id:'zigzag', label:'ジグザグ突進', near:7, far:24, w:4, ...front, damage:33, beat:.8, active:1.5, dur:2.9, fx:'rush', gallop:[[.8,2.3]],
      shape:rush(zig, [[.8,1.3],[1.3,1.8],[1.8,2.3]], 1.6), keys:[[0,{}],[.35,DIG,'out'],[.75,{...DIG,_r:[-.2,-.25,.06]}],[2.3,DIG],[2.9,{}]]},
    {id:'mudToss', label:'泥かけ', near:5, far:18, w:3, ...front, damage:26, beat:1.05, active:.5, dur:1.75, fx:'mud',
      shape:shots([[-2.6,0],[2.6,0],[0,2.2],[0,-1.6]], 1.45, 1.05, .1, .9), keys:hold(DIG, .38, TOSS, .58, .85, 1.75)},
  ],
  rhino:[
    old('stomp',0,6.8,4), old('butt',0,6.6), old('headLift',0,9), old('leapSlam',0,6.4,2,around), old('shockFan',3,13.5,4),
    old('cprep',7,30,4), old('rearKick',0,7.8,8,behind), old('sideCheck',0,7.2,5,{face:'side'}),
    {id:'quakeRing', label:'大地割り（転がって抜ける）', near:0, far:13, w:3, ...around, damage:40, beat:1.3, active:1.0, dur:3.1, fx:'wave',
      shape:wave(12, 1.3, 2.3), keys:[[0,{}],[.45,CROUCH,'out'],[1.0,REAR,'out'],[1.15,REAR],[1.3,LAND,'in2'],[1.9,LAND],[3.1,{}]]},
    {id:'faultLine', label:'地割れ', near:7, far:24, w:3, ...front, damage:46, beat:1.15, active:1.14, dur:2.7, fx:'spike',
      shape:line(7, 2.6, 1.45, 1.15, .15), keys:hold({...TOSS, _r:[.04,-.2,-.28]}, .7, DIG, 1.15, 1.9, 2.7)},
  ],
  wolf:[
    old('stomp',0,6.4), old('butt',0,6.4), old('cprep',6,13,4),
    {id:'clawPair', label:'両爪の引っかき', near:0, far:6.4, w:4, ...front, damage:30, beat:.62, active:.7, dur:1.8, fx:'slash',
      shape:c => ({path:[c.step(.52,.7,1), c.step(1.0,1.2,1.3)], areas:[c.circle(c.front(3.4,1.1),2,.62,.82), c.circle(c.front(4.5,-1.1),2,1.12,1.32)]}),
      keys:[[0,{}],[.42,claw(1)[0],'out'],[.64,claw(1)[1],'in2'],[.94,claw(-1)[0],'out'],[1.14,claw(-1)[1],'in2'],[1.35,claw(-1)[1]],[1.8,{}]]},
    {id:'biteCombo', label:'三連かみつき', near:0, far:8.5, w:4, ...front, damage:32, beat:.6, active:1.1, dur:2.3, fx:'slash',
      shape:c => ({path:[c.step(.48,.62,1.5), c.step(.93,1.07,1.7), c.step(1.38,1.52,2)],
        areas:[c.circle(c.front(4.1),1.6,.6,.76), c.circle(c.front(5.8),1.6,1.05,1.21), c.circle(c.front(7.8),1.9,1.5,1.7)]}),
      keys:bites([.6,1.05,1.5], 2.3)},
    {id:'tailSpin', label:'回転なぎ払い', near:0, far:5.2, w:3, ...around, damage:34, beat:.62, active:.45, dur:1.6, fx:'slash', spin:[.55,1.07,1],
      shape:c => ({areas:[c.circle(c.here,4.3,.62,1.07)]}), keys:[[0,{}],[.45,COIL,'out'],[.68,WHIRL],[1.05,WHIRL],[1.6,{}]]},
    {id:'backPounce', label:'飛び退き強襲', near:0, far:7, w:3, ...front, damage:40, beat:1.6, active:.22, dur:2.4, fx:'quake',
      shape:c => {
        const back = c.front(-6);
        return {path:[{a:.25,b:.65,x0:c.here.x,z0:c.here.z,...c.end(back),ease:true},
          {a:1.15,b:1.6,x0:back.x,z0:back.z,...c.end(c.beyond(c.target,-1.2)),ease:true}], areas:[c.circle(c.target,2.7,1.6,1.82)]};
      },
      keys:jumps([[.25,.65],[1.15,1.6]], 1.1, 2.4)},
    {id:'flankBite', label:'回り込みかみつき', near:4, far:13, w:3, ...front, damage:35, beat:1.22, active:.3, dur:2.1, fx:'slash',
      shape:flank(5, 1, [.3,.78], [1.22,1.52], 1.7, -1.2),
      keys:[[0,{}],[.28,CROUCH],[.54,AIR(.7),'out'],[.78,CROUCH,'in2'],[1.1,GAPE,'out'],[1.4,SNAP,'in2'],[1.6,SNAP],[2.1,{}]]},
    {id:'howlWave', label:'遠吠えの衝撃波（転がって抜ける）', near:0, far:12, w:2, ...around, damage:28, beat:1.1, active:.95, dur:2.6, fx:'howl',
      shape:wave(11, 1.1, 2.05), keys:[[0,{}],[.5,{neck:X(.4),_r:[-.15,0,.04]},'out'],[1.0,{neck:X(-1.05),head:X(-.6),jaw:X(.8),_r:[-.1,0,-.12]},'out2'],
        [2.0,{neck:X(-1),head:X(-.55),jaw:X(.8),_r:[-.1,0,-.12]}],[2.6,{}]]},
    {id:'crossRush', label:'疾風の三連駆け', rage:true, near:5, far:20, w:5, ...front, damage:36, beat:.85, active:2.1, dur:3.7, fx:'rush', gallop:[[.85,1.3],[1.65,2.1],[2.5,2.95]],
      shape:rush(c => [through(c, 6), c.near(6,-3), c.near(-6,2)], [[.85,1.3],[1.65,2.1],[2.5,2.95]], 1.5),
      keys:[[0,{}],[.4,CROUCH,'out'],[.8,CROUCH],[2.95,LAND],[3.7,{}]]},
  ],
  stag_beetle:[
    old('stomp',0,6.6), old('butt',0,6.4), old('cprep',6,26,3), old('airDive',4,24,3,around),
    {id:'jawSnap', label:'大顎ばさみ', near:0, far:8, w:4, ...front, damage:42, beat:.9, active:.25, dur:1.9, fx:'slash',
      shape:c => ({path:[c.step(.78,.98,2.6)], areas:[c.lane(c.front(2.6),c.front(6.2),1.35,.9,1.15)]})},
    {id:'jawSweep', label:'大顎なぎ払い', near:0, far:6.6, w:3, ...front, damage:35, beat:.75, active:.5, dur:1.9, fx:'slash',
      shape:c => ({areas:[c.circle(c.front(3.2,-2.8),1.9,.75,.95), c.circle(c.front(4.3),1.9,.9,1.1), c.circle(c.front(3.2,2.8),1.9,1.05,1.25)]})},
    {id:'bodyPress', label:'のしかかり', near:0, far:8.5, w:3, ...front, damage:44, beat:1.15, active:.24, dur:2.2, fx:'quake',
      shape:c => {
        const to = c.front(Math.min(5, Math.max(1.5, c.d-1)));
        return {path:[{a:.6,b:1.15,x0:c.here.x,z0:c.here.z,...c.end(to),ease:true}], areas:[c.circle(c.beyond(to,.6),3.3,1.15,1.39)]};
      }},
    {id:'wingGust', label:'羽ばたき突風', near:4, far:15, w:3, ...front, damage:24, beat:1.1, active:.9, dur:2.6, fx:'wind', shape:fan([-.42,0,.42], 15, 1.35, 1.1, 2.0)},
    {id:'rockFling', label:'岩はね上げ', near:7, far:22, w:3, ...front, damage:34, beat:1.4, active:.6, dur:2.2, fx:'rock', shape:shots([[0,0],[-3,1],[3,1]], 1.75, 1.4, .2, 1.2)},
    {id:'flyReturn', label:'旋回飛行', rage:true, near:6, far:24, w:5, ...front, damage:38, beat:1.15, active:2.15, dur:4.1, fx:'rush',
      shape:rush(c => [through(c, 7), c.near(8,0), c.near(-7,1)], [[1.15,1.75],[1.95,2.5],[2.7,3.3]], 1.8)},
  ],
  forest_rabbit:[
    old('stomp',0,6.6), old('butt',0,6.2), old('cprep',6,26,3),
    {id:'kickBack', label:'後ろ蹴り', near:0, far:6.6, w:8, ...behind, damage:38, beat:.72, active:.25, dur:1.6, fx:'slash',
      shape:c => ({areas:[c.lane(c.front(-1.4),c.front(-4.6),1.7,.72,.97)]})},
    {id:'tripleHop', label:'三段跳び', near:6, far:20, w:4, ...front, damage:33, beat:.85, active:1.5, dur:2.9, fx:'quake', shape:hops([[.45,.85],[1.05,1.45],[1.65,2.15]], 5, 2.5)},
    {id:'earWhip', label:'耳たたき', near:0, far:6.6, w:3, ...front, damage:32, beat:.8, active:.24, dur:1.7, fx:'quake',
      shape:c => ({areas:[-.95,.95].map(s => c.circle(c.front(4,s),1.5,.8,1.04))})},
    {id:'spinKick', label:'回し蹴り', near:0, far:5.4, w:3, ...around, damage:35, beat:.6, active:.5, dur:1.6, fx:'slash', spin:[.5,1.1,1],
      shape:c => ({areas:[c.circle(c.here,4.3,.6,1.1)]})},
    {id:'moonDrop', label:'月まで跳び', near:3, far:24, w:3, ...around, damage:46, beat:1.95, active:.22, dur:2.9, fx:'quake', shape:dropOn(.45,1.95,3.3)},
    {id:'dirtKick', label:'土かけ', near:4, far:17, w:3, ...front, damage:25, beat:1.15, active:.5, dur:1.9, fx:'mud',
      shape:shots([[-2.5,0],[2.5,0],[0,2],[0,-1.4]], 1.45, 1.15, .1, .6)},
    {id:'sideKick', label:'横っ跳び体当たり', near:3, far:13, w:3, ...front, damage:37, beat:1.2, active:.36, dur:2.2, fx:'slash',
      shape:flank(5.5, 1.5, [.25,.7], [1.2,1.56], 1.7, 2)},
  ],
  giant_frog:[
    old('stomp',0,5.8,2), old('butt',0,5.6), old('cprep',6,13,3), old('poison',3,18,3,{...front, poison:6.4}),
    {id:'tongue', label:'舌のばし', near:4, far:16, w:6, ...front, damage:35, beat:.85, active:.3, dur:1.8, fx:'tongue',
      shape:c => ({areas:[c.lane(c.front(2),c.front(15.5),.85,.85,1.15)]}), keys:hold(INHALE, .6, SPIT, .83, 1.3, 1.9)},
    {id:'tongueSweep', label:'舌なぎ払い', near:0, far:10, w:5, ...front, damage:31, beat:.95, active:.5, dur:2.1, fx:'tongue',
      shape:c => { const s = c.random() < .5 ? -1 : 1; return {areas:[-3,-2,-1,0,1,2,3].map((k, i) => c.lane(c.front(1.6,0,s*k*.28), c.front(9.5,0,s*k*.28), .95, .95+i*.065, 1.06+i*.065))}; },
      keys:[[0,{}],[.6,INHALE,'out'],[.9,{...SPIT,neck:X(0)},'in2'],[1.5,{...SPIT,neck:X(0)}],[2.1,{}]]},
    {id:'bellyFlop', label:'大跳びのしかかり', near:3, far:22, w:3, ...around, damage:46, beat:1.75, active:.24, dur:2.8, fx:'quake',
      shape:dropOn(.5,1.75,3.7), keys:jumps([[.5,1.75]], 4.2, 2.8, .08)},
    {id:'venomSpit', label:'毒弾三連', near:5, far:20, w:3, ...front, damage:27, beat:1.15, active:.8, dur:2.3, fx:'venom',
      shape:shots([[0,0],[-3,0],[3,0]], 1.7, 1.15, .28, 1.5),
      keys:[[0,{}],[.4,INHALE,'out'],[.6,SPIT,'in2'],[.74,INHALE],[.88,SPIT,'in2'],[1.02,INHALE],[1.16,SPIT,'in2'],[1.4,SPIT],[2.3,{}]]},
    {id:'poisonRing', label:'毒の輪', near:0, far:8, w:2, ...around, poison:7, damage:6, kind:'poison', interval:.68, beat:.95, active:3.4, dur:1.9, fx:'venom',
      shape:c => ({areas:Array.from({length:7}, (_, i) => {
        const a = i*Math.PI*2/7;
        return c.circle({x:c.here.x+Math.sin(a)*4.9, z:c.here.z+Math.cos(a)*4.9}, 1.75, .95, 4.35);
      })}), keys:hold(INHALE, .55, {...SPIT,...CROUCH}, .92, 1.3, 1.9)},
    {id:'hopCombo', label:'連続とび', near:6, far:20, w:3, ...front, damage:33, beat:.9, active:1.7, dur:3.1, fx:'quake',
      shape:hops([[.45,.9],[1.15,1.6],[1.85,2.4]], 4.8, 2.7), keys:jumps([[.45,.9],[1.15,1.6],[1.85,2.4]], 1.3, 3.1)},
    {id:'croakWave', label:'大鳴きの波（転がって抜ける）', near:0, far:11, w:2, ...around, damage:27, beat:1.1, active:.95, dur:2.5, fx:'howl',
      shape:wave(10.5, 1.1, 2.05), keys:hold(INHALE, .85, {...SPIT, _r:[.3,.1,-.34]}, 1.08, 2.0, 2.5)},
  ],
  swamp_croc:[
    old('crocBite',0,8,4), old('crocSweep',0,7.5,7,behind),
    {id:'doubleBite', label:'二連かみつき', near:0, far:9, w:3, ...front, damage:36, beat:.65, active:.75, dur:2, fx:'slash',
      shape:c => ({path:[c.step(.52,.67,1.6), c.step(1.1,1.27,2)], areas:[c.circle(c.front(5),1.7,.65,.83), c.circle(c.front(7),1.9,1.22,1.4)]}), keys:bites([.65,1.22], 2)},
    {id:'deathRoll', label:'回転かみつき', near:3, far:12, w:3, ...front, damage:45, beat:.9, active:.75, dur:2.4, fx:'mudrush', roll:[.85,1.65,2],
      shape:c => {
        const to = c.front(Math.min(11, c.d+2.5));
        return {path:[{a:.9,b:1.65,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.front(2.6),c.beyond(to,2.6),1.7,.9,1.65)]};
      },
      keys:[[0,{}],[.5,GAPE,'out'],[.85,{...SNAP,...legs(.5,.2,.5,.2)},'in2'],[1.65,{...SNAP,...legs(.5,.2,.5,.2)}],[2.4,{}]]},
    {id:'bellySlide', label:'腹すべり突進', near:8, far:26, w:4, ...front, damage:40, beat:1, active:.95, dur:2.8, fx:'mudrush',
      shape:c => {
        const to = c.front(Math.min(22, Math.max(12, c.d+5)));
        return {path:[{a:1,b:1.95,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.here,to,2,1,1.95)]};
      },
      keys:[[0,{}],[.5,{...CROUCH,_r:[-.1,-.5,0]},'out'],[.95,{...CROUCH,jaw:X(.3),_r:[-.1,-.6,0]}],[1.1,{...legs(.9,.1,.9,.1),jaw:X(.15),_r:[-.16,.2,0]},'in2'],
        [1.95,{...legs(.9,.1,.9,.1),jaw:X(.15),_r:[-.16,.1,0]}],[2.8,{}]]},
    {id:'tailSlam', label:'尻尾たたきつけ', near:0, far:8, w:6, ...behind, damage:42, beat:.95, active:.24, dur:1.9, fx:'quake',
      shape:c => ({areas:[c.lane(c.front(-3),c.front(-5.6),1.6,.95,1.19)]}),
      keys:[[0,{}],[.65,{neck:X(.2),tail1:X(.95),tail2:X(.5),_r:[-.05,0,.05]},'out'],[.8,{neck:X(.2),tail1:X(1.05),tail2:X(.6),_r:[-.05,0,.05]}],
        [.95,{tail1:X(-.06),_r:[.05,0,0]},'in2'],[1.3,{tail1:X(-.04)}],[1.9,{}]]},
    {id:'tailCyclone', label:'尻尾大回転', near:0, far:7, w:3, ...around, damage:38, beat:.75, active:.6, dur:2, fx:'mudrush', spin:[.65,1.35,1],
      shape:c => ({areas:[c.circle(c.here,5.4,.75,1.35)]}), keys:[[0,{}],[.55,COIL,'out'],[.8,WHIRL],[1.35,WHIRL],[2,{}]]},
    {id:'waterJet', label:'水鉄砲', near:6, far:22, w:4, ...front, damage:34, beat:1, active:.6, dur:2.2, fx:'water',
      shape:c => ({areas:[c.lane(c.front(2.8),c.front(21),1.1,1,1.6)]}), keys:hold(INHALE, .7, {neck:X(-.22), jaw:X(.55), _r:[0,.2,-.04]}, .97, 1.65, 2.2)},
    {id:'leapBite', label:'飛びかかり', near:5, far:13, w:3, ...front, damage:42, beat:1.15, active:.24, dur:2.2, fx:'quake', shape:dropOn(.6,1.15,2.6,2.6),
      keys:[[0,{}],[.5,CROUCH,'out'],[.85,{...AIR(1.2,-.12),jaw:X(.9),neck:X(-.2)},'out'],[1.15,{...LAND,jaw:X(.02)},'in2'],[1.5,LAND],[2.2,{}]]},
    {id:'mudWave', label:'泥の大波', rage:true, near:4, far:20, w:5, ...front, damage:38, beat:1.2, active:1.1, dur:2.8, fx:'mudwave',
      shape:fan([-.5,0,.5], 19, 1.75, 1.2, 2.3), keys:[[0,{}],[.6,{...REAR,tail1:X(.55)},'out'],[1.0,{...REAR,tail1:X(.55)}],[1.2,LAND,'in2'],[1.9,LAND],[2.8,{}]]},
  ],
  mushroom:[
    old('capSlam',0,5.4,3,around), old('sporeCast',3,21,3,{...around, poison:5.5}),
    {id:'capButt', label:'傘の頭突き', near:0, far:6.4, w:4, ...front, damage:36, beat:.8, active:.24, dur:1.7, fx:'quake',
      shape:c => ({path:[c.step(.62,.82,1.2)], areas:[c.circle(c.front(3.7),2.3,.8,1.04)]}),
      keys:[[0,{}],[.55,{_r:[-.1,-.2,-.28]},'out'],[.8,{_r:[.28,.2,.55]},'in2'],[1.05,{_r:[.22,.2,.48]}],[1.7,{}]]},
    {id:'capSpin', label:'傘回し', near:0, far:6.2, w:3, ...around, damage:34, beat:.7, active:.9, dur:2.1, fx:'spore', spin:[.6,1.6,2],
      shape:c => {
        const to = c.toward(2.6);
        return {path:[{a:.7,b:1.6,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.here,to,4.2,.7,1.6)]};
      }, keys:[[0,{}],[.5,{_r:[-.26,0,0]},'out'],[.75,{_r:[.1,0,.1]}],[1.6,{_r:[.1,0,.1]}],[2.1,{}]]},
    {id:'rootSpikes', label:'根の突き上げ', near:5, far:21, w:4, ...front, damage:38, beat:1, active:1.14, dur:2.5, fx:'root',
      shape:line(7, 2.5, 1.4, 1, .15), keys:[[0,{}],[.5,{_r:[.3,0,-.15]},'out'],[.9,{_r:[-.34,0,.1]},'in2'],[1.9,{_r:[-.3,0,.06]}],[2.5,{}]]},
    {id:'rootCage', label:'根の檻', near:4, far:20, w:3, ...around, damage:36, beat:.9, active:1.1, dur:2.5, fx:'root',
      shape:c => ({areas:[...Array.from({length:6}, (_, i) => c.circle({x:c.target.x+Math.sin(i*Math.PI/3)*3.9, z:c.target.z+Math.cos(i*Math.PI/3)*3.9}, 1.3, .9, 1.25)),
        c.circle(c.target, 2.1, 1.7, 2)]}),
      keys:[[0,{}],[.5,{_r:[.25,0,.12]},'out'],[.88,{_r:[-.34,0,0]},'in2'],[1.35,{_r:[.15,0,-.1]},'out'],[1.7,{_r:[-.34,0,0]},'in2'],[2.5,{}]]},
    {id:'sporeShot', label:'胞子弾', near:6, far:22, w:3, ...front, damage:26, beat:1.15, active:.9, dur:2.2, fx:'spore',
      shape:shots([[0,0],[-2.8,1],[2.8,1],[-1.6,-2.2],[1.6,-2.2]], 1.5, 1.15, .16, 2.6),
      keys:[[0,{}],[.4,{_r:[-.25,0,-.15]},'out'],[.6,{_r:[.12,0,.22]},'in2'],[.8,{_r:[-.15,0,-.1]}],[.95,{_r:[.12,0,.2]},'in2'],[1.4,{_r:[-.1,0,0]}],[2.2,{}]]},
    {id:'tripleStomp', label:'三段踏みつけ', near:5, far:18, w:3, ...front, damage:37, beat:.95, active:1.8, dur:3.4, fx:'quake',
      shape:hops([[.45,.95],[1.2,1.7],[1.95,2.55]], 4.2, 3),
      keys:[[0,{}],[.4,{_r:[-.3,0,0]}],[.7,{_r:[1,0,0]},'out'],[.95,{_r:[-.22,0,0]},'in2'],[1.2,{_r:[-.3,0,0]}],[1.45,{_r:[1.1,0,0]},'out'],[1.7,{_r:[-.22,0,0]},'in2'],
        [1.95,{_r:[-.32,0,0]}],[2.25,{_r:[1.5,0,0]},'out'],[2.55,{_r:[-.28,0,0]},'in2'],[2.9,{_r:[-.2,0,0]}],[3.4,{}]]},
    {id:'quakeRing', label:'地鳴り（転がって抜ける）', near:0, far:12, w:2, ...around, damage:30, beat:1, active:1.5, dur:2.9, fx:'wave',
      shape:c => ({areas:[c.ring(c.here,1.6,11,.45,1,1.9), c.ring(c.here,1.6,11,.45,1.6,2.5)]}),
      keys:[[0,{}],[.6,{_r:[.5,0,0]},'out'],[1,{_r:[-.34,0,0]},'in2'],[1.35,{_r:[.45,0,0]},'out'],[1.6,{_r:[-.34,0,0]},'in2'],[2.2,{_r:[-.2,0,0]}],[2.9,{}]]},
    {id:'sporeRain', label:'胞子の雨', rage:true, near:0, far:26, w:4, ...around, damage:28, beat:1.3, active:2.2, dur:3.9, fx:'rain',
      shape:c => ({areas:Array.from({length:12}, (_, i) => {
        const a = i*2.4+c.random(), r = i%4 ? 2.4+c.random()*6 : 0, t = 1.3+i*.17;
        return {...c.circle({x:c.target.x+Math.sin(a)*r, z:c.target.z+Math.cos(a)*r}, 1.6, t, t+.2), shot:{y:13, sky:true, flight:.7}};
      })}),
      keys:[[0,{}],[.5,{_r:[-.3,0,0]},'out'],[.8,{_r:[.25,0,-.12]}],[1.2,{_r:[-.1,0,.14]}],[1.6,{_r:[.1,0,-.14]}],[2,{_r:[-.1,0,.14]}],[2.4,{_r:[.1,0,-.14]}],[2.8,{_r:[-.1,0,.1]}],[3.9,{}]]},
  ],
  turtle:[
    old('stomp',0,7), old('butt',0,7), old('cprep',7,26,3),
    {id:'shellSpin', label:'甲羅回転', near:4, far:20, w:4, ...around, damage:42, beat:1.05, active:1.5, dur:3.6, fx:'splashrush', spin:[.95,2.65,4],
      shape:c => {
        const to = c.beyond(c.target, 4);
        return {path:[{a:1.05,b:2.55,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.here,to,2.4,1.05,2.55)]};
      }},
    {id:'quakeRing', label:'地響きの輪（転がって抜ける）', near:0, far:13, w:3, ...around, damage:40, beat:1.3, active:1, dur:3, fx:'wave', shape:wave(12, 1.3, 2.3)},
    {id:'snapBite', label:'首のばしかみつき', near:0, far:8, w:4, ...front, damage:38, beat:.86, active:.25, dur:1.9, fx:'slash',
      shape:c => ({path:[c.step(.74,.9,2)], areas:[c.lane(c.front(2.8),c.front(6.6),1.35,.86,1.11)]})},
    {id:'tailSwing', label:'尾なぎ払い', near:0, far:7, w:8, ...behind, damage:34, beat:.75, active:.4, dur:1.8, fx:'slash',
      shape:c => ({areas:[c.circle(c.front(-2.9),2.7,.75,1.15)]})},
    {id:'waterJet', label:'水鉄砲', near:6, far:22, w:4, ...front, damage:37, beat:1.1, active:.9, dur:2.6, fx:'water',
      shape:c => ({areas:[c.lane(c.front(3),c.front(21),1.15,1.1,2)]})},
    {id:'mossRock', label:'苔岩とばし', near:6, far:22, w:3, ...front, damage:35, beat:1.35, active:.6, dur:2.3, fx:'rock', shape:shots([[0,0],[-3.2,.6],[3.2,.6]], 1.8, 1.35, .2, 2.4)},
    {id:'shellDrop', label:'大甲羅落とし', rage:true, near:3, far:22, w:5, ...around, damage:52, beat:1.8, active:.22, dur:3, fx:'quake', shape:dropOn(.6,1.8,3.9)},
  ],
  thunderEel:[
    old('stomp',0,6.8), old('butt',0,7), old('cprep',7,28,4),
    {id:'shockRing', label:'放電の輪（転がって抜ける）', near:0, far:13, w:3, ...around, damage:36, beat:1.2, active:.95, dur:2.8, fx:'thunder', shape:wave(12, 1.2, 2.15)},
    {id:'boltLine', label:'雷柱の列', near:6, far:24, w:3, ...front, damage:42, beat:1.05, active:1.14, dur:2.5, fx:'thunder', shape:line(7, 2.6, 1.45, 1.05, .15)},
    {id:'gulp', label:'大口かみつき', near:0, far:8.5, w:4, ...front, damage:41, beat:.84, active:.26, dur:1.9, fx:'slash',
      shape:c => ({path:[c.step(.7,.86,2.6)], areas:[c.lane(c.front(3),c.front(7.4),1.5,.84,1.1)]})},
    {id:'tailWhip', label:'尾びれなぎ払い', near:0, far:7, w:4, ...around, damage:36, beat:.7, active:.5, dur:2, fx:'slash', spin:[.55,1.25,1],
      shape:c => ({areas:[c.circle(c.here,5.6,.7,1.2)]})},
    {id:'thunderRush', label:'帯電蛇行突進', near:7, far:24, w:4, ...front, damage:39, beat:.8, active:1.5, dur:3.2, fx:'thunderrush',
      shape:rush(zig, [[.8,1.3],[1.3,1.8],[1.8,2.3]], 1.8)},
    {id:'thunderFan', label:'雷撃三筋', near:4, far:17, w:3, ...front, damage:34, beat:1.1, active:.7, dur:2.4, fx:'thunder', shape:fan([-.42,0,.42], 16, 1.3, 1.1, 1.8)},
    {id:'thunderRain', label:'落雷', rage:true, near:0, far:26, w:5, ...around, damage:36, beat:1.2, active:2.2, dur:3.9, fx:'thunder',
      shape:c => ({areas:Array.from({length:12}, (_, i) => {
        const a = i*2.4+c.random(), r = i%4 ? 2.6+c.random()*6.5 : 0, t = 1.2+i*.175;
        return c.circle({x:c.target.x+Math.sin(a)*r, z:c.target.z+Math.cos(a)*r}, 1.8, t, t+.22);
      })})},
  ],
  aquarios:[
    old('stomp',0,6.8), old('butt',0,6.6), old('cprep',7,28,3),
    {id:'waterBreath', label:'水流ブレス', near:6, far:23, w:4, ...front, damage:43, beat:1.1, active:.9, dur:2.6, fx:'water',
      shape:c => ({areas:[c.lane(c.front(3),c.front(22),1.2,1.1,2)]})},
    {id:'breathSweep', label:'なぎ払いブレス', near:3, far:14, w:3, ...front, damage:36, beat:1, active:.8, dur:2.6, fx:'water',
      shape:sweeping(14, 1.15, 1)},
    {id:'waterBalls', label:'水弾三連', near:5, far:21, w:3, ...front, damage:33, beat:1.13, active:.76, dur:2.4, fx:'splash', shape:shots([[0,0],[-3,.5],[3,.5]], 1.75, 1.13, .28, 2.3)},
    {id:'tailSpin', label:'尾の回転なぎ払い', near:0, far:6.2, w:4, ...around, damage:37, beat:.62, active:.5, dur:1.8, fx:'slash', spin:[.5,1.15,1],
      shape:c => ({areas:[c.circle(c.here,4.9,.62,1.12)]})},
    {id:'diveLeap', label:'飛びかかり', near:5, far:19, w:4, ...front, damage:44, beat:1.5, active:.22, dur:2.6, fx:'quake', shape:dropOn(.55,1.5,3.1,1.6)},
    {id:'whirlRing', label:'渦の輪（転がって抜ける）', near:0, far:13, w:2, ...around, damage:37, beat:1.2, active:.95, dur:2.9, fx:'splash', shape:wave(12, 1.2, 2.15)},
    {id:'tsunami', label:'津波', rage:true, near:3, far:21, w:5, ...front, damage:46, beat:1.4, active:1.1, dur:3.2, fx:'tsunami', shape:fan([-.55,0,.55], 20, 1.9, 1.4, 2.5)},
  ],
  // ----- ステージ5：晶石の大洞窟 -----
  mole:[
    old('stomp',0,6.4), old('butt',0,6.2), old('cprep',6,26,3),
    {id:'digStrike', label:'地中からの突き上げ', near:4, far:26, w:5, ...around, damage:46, beat:2, active:.24, dur:3.2, fx:'quake', shape:burrow([[.9,1.7,2]], 3.1)},
    {id:'clawPair', label:'両爪の引っかき', near:0, far:6.4, w:5, ...front, damage:34, beat:.7, active:.7, dur:1.9, fx:'slash', shape:twoHits(3.5, 1.1, 2.05, .7, .49)},
    {id:'dirtToss', label:'土砂かけ', near:5, far:19, w:3, ...front, damage:32, beat:1.2, active:.5, dur:2, fx:'mud', shape:shots([[0,0],[-2.8,.4],[2.8,.4],[0,-2.4]], 1.6, 1.2, .1, 1)},
    {id:'crystalLine', label:'水晶の突き上げ', near:6, far:24, w:4, ...front, damage:41, beat:1.15, active:1.14, dur:2.7, fx:'crystal', shape:line(7, 2.6, 1.45, 1.15, .15)},
    {id:'quakeRing', label:'地響きの輪（転がって抜ける）', near:0, far:13, w:3, ...around, damage:38, beat:1.25, active:1, dur:2.9, fx:'wave', shape:wave(12, 1.25, 2.25)},
    {id:'crystalBolt', label:'結晶のつぶて', near:4, far:17, w:3, ...front, damage:36, beat:1.15, active:.7, dur:2.5, fx:'crystal', shape:fan([-.42,0,.42], 16, 1.3, 1.15, 1.85)},
    {id:'digChain', label:'連続もぐり突き', rage:true, near:3, far:26, w:6, ...around, damage:42, beat:1.7, active:2.84, dur:5.3, fx:'quake', shape:burrow([[.8,1.45,1.7],[2.25,2.75,3],[3.55,4.05,4.3]], 2.9)},
  ],
  centipede:[
    old('stomp',0,6.8), old('butt',0,6.6), old('cprep',7,28,4),
    {id:'poisonBite', label:'毒牙のかみつき', near:0, far:8.5, w:5, ...front, damage:40, beat:.86, active:.26, dur:1.9, fx:'slash', shape:bite(7.2, 1.45, .86)},
    {id:'tailSweep', label:'長い尾のなぎ払い', near:0, far:7.5, w:4, ...around, damage:37, beat:.85, active:.6, dur:2.2, fx:'slash', spin:[.7,1.5,1], shape:c => ({areas:[c.circle(c.here,6.2,.85,1.45)]})},
    {id:'coilCrush', label:'とぐろ締め', near:0, far:9, w:3, ...around, damage:42, beat:1.3, active:.9, dur:3, fx:'mudrush', spin:[1.1,2.3,2],
      shape:c => { const to = c.toward(5); return {path:[{a:1.2,b:2.1,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.here,to,3.3,1.3,2.2)]}; }},
    {id:'fireBalls', label:'毒液三連', near:5, far:22, w:4, ...front, damage:35, beat:1.15, active:.76, dur:2.4, fx:'venom', shape:shots([[0,0],[-3,.5],[3,.5]], 1.75, 1.15, .28, 1.9)},
    {id:'fireSweep', label:'なぎ払う毒液', near:3, far:14, w:3, ...front, damage:36, beat:1.1, active:.8, dur:2.7, fx:'venom', shape:sweeping(13.5, 1.15, 1.1)},
    {id:'zigzag', label:'蛇行突進', near:7, far:25, w:4, ...front, damage:39, beat:.9, active:1.5, dur:3.2, fx:'rush', shape:rush(zig, [[.9,1.4],[1.4,1.9],[1.9,2.4]], 1.7)},
    {id:'fireRain', label:'毒の雨', rage:true, near:0, far:26, w:5, ...around, damage:36, beat:1.3, active:2.2, dur:4, fx:'venom', shape:rain(12, 1.7, 1.3, .18)},
  ],
  grados:[
    old('stomp',0,7.2,4), old('butt',0,7), old('cprep',8,28,2),
    {id:'armSwings', label:'岩腕の連打', near:0, far:7.5, w:5, ...front, damage:44, beat:1, active:1, dur:2.8, fx:'quake', shape:twoHits(3.9, 1.2, 2.5, 1, .6)},
    {id:'armSpin', label:'岩腕の大回転', near:0, far:7.5, w:3, ...around, damage:46, beat:1.1, active:.9, dur:3, fx:'wind', spin:[1,2.1,2],
      shape:c => { const to = c.toward(3); return {path:[{a:1.1,b:2,x0:c.here.x,z0:c.here.z,...c.end(to)}], areas:[c.lane(c.here,to,5,1.1,2)]}; }},
    {id:'crystalLine', label:'石柱の列', near:6, far:25, w:4, ...front, damage:46, beat:1.35, active:1.14, dur:3, fx:'crystal', shape:line(7, 2.8, 1.65, 1.35, .15)},
    {id:'rockThrow', label:'大岩投げ', near:7, far:26, w:4, ...front, damage:47, beat:1.6, active:.62, dur:2.9, fx:'rock', shape:shots([[0,0],[-3.8,.6],[3.8,.6]], 2.1, 1.6, .2, 3.6)},
    {id:'crossRift', label:'十字の地割れ', near:0, far:16, w:3, ...around, damage:44, beat:1.4, active:.9, dur:3.1, fx:'quake', shape:star(4, 17, 1.45, 1.4, 2.3)},
    {id:'cavernFall', label:'落石', near:3, far:26, w:3, ...around, damage:38, beat:1.4, active:1.7, dur:3.6, fx:'rock', shape:rain(9, 1.9, 1.4, .18)},
    {id:'kingsWrath', label:'地底王の怒り（輪は転がって抜ける）', rage:true, near:0, far:24, w:6, ...around, damage:52, beat:1.9, active:1.7, dur:4.3, fx:'wave',
      shape:c => { const to = c.beyond(c.target, -1.6); return {path:[{a:.68,b:1.9,x0:c.here.x,z0:c.here.z,...c.end(to),ease:true}], areas:[c.circle(c.target,3.8,1.9,2.12), c.ring(to,2.4,12,.45,2.1,2.9), c.ring(to,2.4,12,.45,2.8,3.6)]}; }},
  ],
};

// ===== 技のひな形（data/move-kits.json）の当たる場所。s は体の大きさの倍率、t はひな形の時間 =====
const KIT_SHAPES = {
  claws:s => twoHits(3.5*s, 1.1*s, 2.05*s, .7, .49),
  bite:s => bite(7*s, 1.45*s, .86),
  toss:s => c => ({path:[c.step(.8, .98, 1.8)], areas:[c.lane(c.front(2.4), c.front(6.6*s), 1.6*s, .95, 1.25)]}),
  spin:s => c => ({areas:[c.circle(c.here, 6*s, .95, 1.55)]}),
  tail:s => c => ({areas:[c.circle(c.front(-4.2*s), 2.7*s, .85, 1.2)]}),
  leap:s => dropOn(.52, 1.45, 3.5*s, 1.2),
  pounce:s => flank(5.2, -1, [.2, .72], [1.1, 1.44], 1.75*s, 3.5),
  zig:s => rush(zig, [[.9,1.4],[1.4,1.9],[1.9,2.4]], 1.75*s),
  balls:() => shots([[0,0],[-3,.5],[3,.5]], 1.75, 1.2, .28, 2.2),
  dig:() => shots([[0,0],[-2.8,.4],[2.8,.4],[0,-2.4]], 1.6, 1.2, .1, 1),
  breath:() => fan([-.36,0,.36], 15.5, 1.3, 1.2, 1.9),
  sweep:() => sweeping(13.5, 1.15, 1.1),
  tongue:() => c => ({areas:[c.lane(c.front(2), c.front(12.5), .95, .95, 1.25)]}),
  line:() => line(7, 2.7, 1.5, 1.25, .15),
  ring:() => wave(12, 1.3, 2.3),
  star:() => star(5, 16, 1.4, 1.4, 2.3),
  gust:() => c => ({areas:[c.lane(c.front(2), c.front(14), 3, 1.2, 2.1)]}),
  burrow:s => burrow([[.9,1.7,2]], 3.1*s),
  rain:() => rain(12, 1.75, 1.4, .18),
  wrath:s => c => { const to = c.beyond(c.target, -1.6); return {path:[{a:.68,b:1.9,x0:c.here.x,z0:c.here.z,...c.end(to),ease:true}],
    areas:[c.circle(c.target,3.8*s,1.9,2.12), c.ring(to,2.4,12,.45,2.1,2.9), c.ring(to,2.4,12,.45,2.8,3.6)]}; },
};
// 表に moves がある大型獣：前からある3つの攻撃に、ひな形の技を足す
for (const [boss, {moves, damage, size = 1, near = 6.4}] of Object.entries(WORLD.bosses)) if (moves) MOVES[boss] = [
  old('stomp',0,near), old('butt',0,near), old('cprep',7,27,3),
  ...moves.map(([kit, label, fx, more]) => {
    const {motion, power, ...base} = KITS[kit];
    return {id:kit, label, face:'front', ...base, damage:Math.round(damage*power), ...(fx ? {fx} : {}), shape:KIT_SHAPES[kit](size), ...more};
  }),
];

export const moveOf = (boss, id) => {
  const move = MOVES[boss]?.find(entry => entry.id === id);
  return move && !move.old ? move : null;
};

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t*t*(3-2*t);
const ARENA = 45;

// 次に何をするか。最近使った3つは選ばない
export function chooseMove(boss, {distance, angle, recent = [], rage = false, poison = 0, random = Math.random}) {
  const turn = Math.abs(angle);
  const fits = MOVES[boss].filter(m => distance >= m.near && distance <= m.far && (rage || !m.rage) && !(m.poison && poison > 0) &&
    (m.face === 'any' || (m.face === 'front' ? turn <= .55 : m.face === 'side' ? turn > .72 && turn < 2.3 : turn > 1.95)));
  const fresh = fits.filter(m => !recent.slice(-3).includes(m.id));
  if (!fresh.length) return turn > .55 ? 'turn' : distance > 4.5 ? 'walk' : fits.find(m => m.id !== recent.at(-1))?.id || 'walk';
  // 横を向いたままなら、まわりへの攻撃ばかりにならないよう、向き直ることもある
  const extra = turn > .55 ? ['turn', 4] : ['walk', distance > 12 ? 4 : 0];
  let roll = random()*fresh.reduce((sum, m) => sum+m.w, extra[1]);
  for (const m of fresh) if ((roll -= m.w) < 0) return m.id;
  return extra[0];
}

export function planMove(move, boss, player, random = Math.random) {
  const speed = bossSpeed(boss), dx = player.x-boss.x, dz = player.z-boss.z, d = Math.hypot(dx, dz);
  const aim = d > .001 ? Math.atan2(dx, dz) : boss.yaw;
  const yaw = move.face === 'back' || move.spin ? boss.yaw : aim;
  const keep = p => keepPoint(boss, p, ARENA);
  const here = {x:boss.x, z:boss.z}, target = keep({x:player.x, z:player.z}), s = v => (v-move.beat)/speed;
  const c = {
    here, target, d, random,
    // 前後・左右（左が＋）・角度ちがい
    front:(f, side = 0, turn = 0) => keep({x:here.x+Math.sin(yaw+turn)*f+Math.cos(yaw)*side, z:here.z+Math.cos(yaw+turn)*f-Math.sin(yaw)*side}),
    toward:f => keep({x:here.x+Math.sin(aim)*Math.min(f, d), z:here.z+Math.cos(aim)*Math.min(f, d)}),
    beyond:(p, f) => keep({x:p.x+Math.sin(aim)*f, z:p.z+Math.cos(aim)*f}),
    near:(side, ahead) => keep({x:target.x+Math.cos(aim)*side+Math.sin(aim)*ahead, z:target.z-Math.sin(aim)*side+Math.cos(aim)*ahead}),
    end:p => ({x1:p.x, z1:p.z}),
    circle:(p, radius, a, b) => ({kind:'circle', x:p.x, z:p.z, radius, from:s(a), until:s(b)}),
    lane:(p, q, radius, a, b) => ({kind:'lane', x:p.x, z:p.z, endX:q.x, endZ:q.z, radius, from:s(a), until:s(b)}),
    ring:(p, inner, radius, width, a, b) => ({kind:'ring', x:p.x, z:p.z, inner, radius, width, from:s(a), until:s(b)}),
  };
  let walked = 0;
  c.step = (a, b, n) => {
    const p = c.front(walked), q = c.front(walked += n);
    return {a, b, x0:p.x, z0:p.z, x1:q.x, z1:q.z, ease:true};
  };
  const {areas, path = []} = move.shape(c), windup = move.beat/speed, active = move.active/speed;
  return {attackId:move.id, label:move.label, kind:move.kind || 'down', damage:move.damage, yaw, fromYaw:boss.yaw, animationSpeed:speed, fx:move.fx,
    windup, active, recovery:Math.max(.3, move.dur/speed-windup-active), ...(move.interval ? {interval:move.interval} : {}),
    areas, path, startX:boss.x, startZ:boss.z};
}

const through01 = (t, [a, b]) => clamp((t-a)/(b-a), 0, 1);
export const spinAt = (move, t) => move?.spin ? ease(through01(t, move.spin))*move.spin[2]*Math.PI*2 : 0;
export const rollAt = (move, t) => move?.roll ? through01(t, move.roll)*move.roll[2]*Math.PI*2 : 0;
export const gallopAt = (move, t) => move?.gallop?.some(([a, b]) => t >= a && t <= b) || false;

// その時の体の位置と向き（t は動きの時間）。向きの違う移動の前には、先に向き直る
const TURN = .2;
export function placeAt(attack, move, t) {
  let x = attack.startX, z = attack.startZ, yaw = attack.yaw, before = attack.fromYaw, since = 0;
  for (const p of attack.path) {
    if (p.yaw !== undefined && t >= p.a-TURN && Math.abs(wrap(p.yaw-yaw)) > .01) { before = yaw; yaw = p.yaw; since = p.a-TURN; }
    if (t < p.a) break;
    const k = through01(t, [p.a, p.b]), q = p.ease ? ease(k) : k;
    x = p.x0+(p.x1-p.x0)*q; z = p.z0+(p.z1-p.z0)*q;
  }
  return {x, z, yaw:before+wrap(yaw-before)*ease(clamp((t-since)/TURN, 0, 1))+spinAt(move, t)};
}
