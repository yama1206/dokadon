// ===== 歩き回れる広いマップの形 =====
// もんだん（2D）の FIXED_MAPS と同じ並びのエリアと道を、3Dの広さに直したもの。見た目は field-meadow.js・field-forest.js が作る。
// 形は決まった種から作るので、いつも同じになる。座標は x が東、z が南。戦いの計算は高さ0の平らな地面のまま。
import {clamp, seeded} from './stage-kit.js?v=0.98.0';

export const TILE = 2.2; // もんだんの1マスを何mにするか
const STEP = 2.5;        // 段1つ分の高さ（見た目だけ）

// areas: x,y 中心 / rx,ry 広さ（マス） / up 高さの段。links: 道。rocks: [左上x,左上y,大きさ]。scatter: ばらまく岩と木
const MAPS = {
  1:{W:140, H:78, seed:101, trail:1.3, path:[4.8, 5.6], bend:5,
    areas:[
      {x:10, y:40, rx:7, ry:6, up:1, kind:'start', name:'狩り場の入口'},
      {x:30, y:30, rx:12, ry:9, up:1, name:'丈の長い草原'},
      {x:34, y:60, rx:11, ry:8, up:0, name:'小石の河原'},
      {x:56, y:15, rx:11, ry:8, up:2, name:'小高い丘'},
      {x:62, y:42, rx:13, ry:9, up:1, name:'獣の縄張り'},
      {x:62, y:68, rx:9, ry:6, up:0, name:'草むらの窪地'},
      {x:86, y:22, rx:11, ry:8, up:2, name:'はぐれ者の野営地'},
      {x:88, y:54, rx:12, ry:9, up:1, name:'風の通り道'},
      {x:112, y:68, rx:9, ry:6, up:1, name:'猪の寝床'},
      {x:117, y:32, rx:13, ry:11, up:2, kind:'lair', name:'暴角の広場'},
    ],
    links:[[0,1],[1,2],[1,3],[1,4],[2,4],[2,5],[3,6],[4,6],[4,7],[5,7],[7,8],[6,9],[7,9]],
    // もんだんでは浅い小川。ステージ1に川はいらないので、水のない小石の河原にしてある
    brook:[[50,2],[49,12],[45,24],[50,36],[47,50],[40,62],[33,76]], brookWide:2,
    rocks:[[51,11,2],[59,17,3],[110,26,2],[124,38,2]],
    scatter:[{n:16, kind:'tree', areas:[1,2,3,4,5,7,8]}, {n:12, kind:'rock'}, {n:3, kind:'tree', areas:[6]}],
    tall:[[1,16],[4,10],[7,12],[2,4],[9,4]], flowers:[[3,8],[5,5],[8,3]],
    fire:[86,23], tents:[[81,19,.5],[91,19,-.5],[7,36.5,.9]], bones:[[83,27],[112,67],[108,70]]},
  2:{W:136, H:80, seed:202, trail:1.2, path:[4.2, 5], bend:5,
    areas:[
      {x:9, y:62, rx:7, ry:6, up:1, kind:'start', name:'狩り場の入口'},
      {x:27, y:56, rx:11, ry:9, up:1, name:'森の小道'},
      {x:30, y:30, rx:10, ry:8, up:2, name:'獣道'},
      {x:16, y:12, rx:9, ry:7, up:2, name:'古木の採取場'},
      {x:51, y:46, rx:11, ry:9, up:1, name:'見張り台'},
      {x:55, y:17, rx:12, ry:9, up:2, name:'苔むした遺跡'},
      {x:58, y:68, rx:10, ry:7, up:0, name:'獣の野営地'},
      {x:86, y:40, rx:11, ry:8, up:1, name:'木漏れ日の小道'},
      {x:95, y:68, rx:10, ry:7, up:0, name:'強敵の巣'},
      {x:89, y:14, rx:11, ry:7, up:2, name:'倒木の獣道'},
      {x:116, y:40, rx:13, ry:12, up:2, kind:'lair', name:'古森の広場'},
    ],
    links:[[0,1],[1,2],[2,3],[1,4],[2,5],[4,5],[4,6],[4,7],[6,8],[5,9],[7,9],[7,10],[9,10]],
    // 森の小川。歩いては渡れず、木の橋（bridges：橋のかかる道）だけ通れる
    creek:[[70,-24],[71,0],[72,20],[69,36],[71,52],[75,64],[77,80],[78,104]], creekWide:1.8, bridges:[[4,7],[5,9],[6,8]], bridgeWide:1.45,
    rocks:[[45,41,2],[57,50,1]], pillars:[[50,13],[61,13],[49,21.5],[61,21.5],[55.5,10.6]], tower:[56.5,41],
    logs:[[35.5,26.5,.7],[84,11.5,1.2],[94.5,17,2.2]], treeSize:1.15,
    scatter:[{n:30, kind:'tree', areas:[1,2,3,4,6,7,8,9]}, {n:3, kind:'tree', areas:[5]}, {n:5, kind:'tree', areas:[10]}, {n:6, kind:'rock', areas:[1,2,6,7,8,9]}],
    tall:[[1,8],[2,10],[4,6],[7,8],[9,8],[10,4]], flowers:[[3,4],[7,4],[5,3]], caps:[[14,10],[19,14],[12,14],[33,56],[21,9],[98,71]],
    fire:[58,69], tents:[[53,64.5,.6],[6,58.5,.9]], bones:[[63,72],[97,66],[91,70]]},
};

// 線分までの距離
function toSegment(x, z, a, b) {
  const dx = b.x-a.x, dz = b.z-a.z, t = clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz || 1), 0, 1);
  return Math.hypot(x-a.x-dx*t, z-a.z-dz*t);
}
const toLine = (x, z, points) => { let d = 1e9; for (let i = 1; i < points.length; i++) d = Math.min(d, toSegment(x, z, points[i-1], points[i])); return d; };

// 点と点の間をなめらかな曲線でつなぐ
function smooth(p, cuts = 6) {
  const out = [];
  for (let i = 0; i+1 < p.length; i++) for (let k = 0; k < cuts; k++) {
    const a = p[Math.max(0, i-1)], b = p[i], c = p[i+1], d = p[Math.min(p.length-1, i+2)], t = k/cuts;
    const f = n => .5*(2*b[n]+(c[n]-a[n])*t+(2*a[n]-5*b[n]+4*c[n]-d[n])*t*t+(3*b[n]-a[n]-3*c[n]+d[n])*t*t*t);
    out.push({x:f('x'), z:f('z')});
  }
  return [...out, p[p.length-1]];
}

export function createField(stage) {
  const map = MAPS[stage]; if (!map) return null;
  const random = seeded(map.seed), rnd = (a, b) => a+random()*(b-a);
  const X = tx => (tx-map.W/2)*TILE, Z = ty => (ty-map.H/2)*TILE, at = ([tx, ty]) => ({x:X(tx), z:Z(ty)});
  const areas = map.areas.map((a, i) => ({i, x:X(a.x), z:Z(a.y), rx:a.rx*TILE, rz:a.ry*TILE, up:a.up, kind:a.kind || 'area', name:a.name}));
  const [start] = areas, lair = areas.find(a => a.kind === 'lair');
  // 入口から近い順に番号を付ける
  const next = areas.map(() => []), order = [0];
  for (const [i, j] of map.links) { next[i].push(j); next[j].push(i); }
  for (const i of order) for (const j of next[i]) if (!order.includes(j)) order.push(j);
  order.forEach((i, n) => { areas[i].n = n+1; areas[i].next = next[i]; });

  const roads = map.links.map(([i, j]) => { // 少し曲げた道
    const a = areas[i], b = areas[j], len = Math.hypot(b.x-a.x, b.z-a.z), bend = rnd(-map.bend, map.bend)*TILE;
    const wide = (i && j ? rnd(...map.path) : 3.6)*TILE, points = [];
    for (let k = 0; k <= 10; k++) { const t = k/10, o = Math.sin(t*Math.PI)*bend; points.push({x:a.x+(b.x-a.x)*t-(b.z-a.z)/len*o, z:a.z+(b.z-a.z)*t+(b.x-a.x)/len*o}); }
    return {points, wide};
  });
  const brook = map.brook?.map(at), creek = map.creek && smooth(map.creek.map(at)), creekWide = (map.creekWide || 0)*TILE;
  // 橋：道と小川が交わる所。turn は渡る向き
  const bridges = (map.bridges || []).map(([i, j]) => {
    const line = smooth(roads[map.links.findIndex(l => l[0] === i && l[1] === j)].points); let k = 1;
    for (let n = 1; n < line.length-1; n++) if (toLine(line[n].x, line[n].z, creek) < toLine(line[k].x, line[k].z, creek)) k = n;
    return {x:line[k].x, z:line[k].z, turn:Math.atan2(line[k+1].x-line[k-1].x, line[k+1].z-line[k-1].z), wide:map.bridgeWide*TILE, long:creekWide+3};
  });

  // ---------- 通れる所の地図：1mごとに、いちばん近い壁までの距離（壁の中は負）・道までの距離・河原までの距離 ----------
  const MARGIN = 46, nx = Math.ceil(map.W*TILE)+MARGIN*2+1, nz = Math.ceil(map.H*TILE)+MARGIN*2+1, x0 = -(nx-1)/2, z0 = -(nz-1)/2;
  const open = new Float32Array(nx*nz), trail = new Float32Array(nx*nz), stones = new Float32Array(nx*nz).fill(1e6), dry = creek ? new Float32Array(nx*nz) : open, stream = creek && new Float32Array(nx*nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0+i, z = z0+j, k = j*nx+i;
    let d = -1e9, t = 1e9;
    for (const a of areas) {
      const u = x-a.x, v = z-a.z, k0 = Math.hypot(u/a.rx, v/a.rz), k1 = Math.hypot(u/a.rx/a.rx, v/a.rz/a.rz);
      d = Math.max(d, k1 > 1e-6 ? -k0*(k0-1)/k1 : Math.min(a.rx, a.rz));
    }
    for (const road of roads) { const far = toLine(x, z, road.points); t = Math.min(t, far); d = Math.max(d, road.wide-far); }
    open[k] = d+1.1*Math.sin(x*.21+z*.13)+.8*Math.sin(z*.33-x*.17+2)-.4; trail[k] = t; if (brook) stones[k] = toLine(x, z, brook);
    if (creek) { // 小川で道を切り、橋の幅だけ通す
      dry[k] = open[k]; stream[k] = toLine(x, z, creek); let cut = stream[k]-creekWide;
      if (cut < 12) for (const b of bridges) { const u = x-b.x, v = z-b.z, s = Math.sin(b.turn), c = Math.cos(b.turn); cut = Math.max(cut, Math.min(b.wide-Math.abs(u*c-v*s), b.long+4-Math.abs(u*s+v*c))); }
      open[k] = Math.min(open[k], cut);
    }
  }
  const read = list => (x, z) => {
    const u = clamp(x-x0, 0, nx-1.001), v = clamp(z-z0, 0, nz-1.001), i = u|0, j = v|0, a = u-i, b = v-j, k = j*nx+i;
    return (list[k]*(1-a)+list[k+1]*a)*(1-b)+(list[k+nx]*(1-a)+list[k+nx+1]*a)*b;
  };
  const land = read(open); // 岩や木を数えない、壁までの距離

  // ---------- 岩と木 ----------
  const solids = [];
  for (const [tx, ty, k] of map.rocks) solids.push({kind:'rock', ...at([tx+k/2, ty+k/2]), r:k*TILE*.5, big:true});
  for (const [tx, ty] of map.pillars || []) solids.push({kind:'pillar', ...at([tx, ty]), r:1.6, tall:5});
  if (map.tower) solids.push({kind:'tower', ...at(map.tower), r:2.2});
  for (const [tx, ty, turn] of map.logs || []) { const p = at([tx, ty]); solids.push({kind:'log', ...p, r:1, turn}); for (const s of [-3.4, -1.7, 1.7, 3.4]) solids.push({kind:'part', x:p.x+Math.sin(turn)*s, z:p.z+Math.cos(turn)*s, r:.9}); }
  for (const s of map.scatter) {
    const pool = s.areas ? s.areas.map(i => areas[i]) : areas.slice(1), r = s.kind === 'tree' ? map.treeSize || .75 : 1.25;
    for (let n = 0, tries = 0; n < s.n && tries < s.n*60; tries++) {
      const a = pool[Math.floor(random()*pool.length)], turn = random()*Math.PI*2, far = Math.sqrt(random());
      const x = a.x+Math.cos(turn)*a.rx*far, z = a.z+Math.sin(turn)*a.rz*far;
      // エリアの真ん中は空けておく。壁やほかの物とは、ボスが通れるだけ離す
      if (Math.hypot(x-a.x, z-a.z) < 9 || land(x, z) < r+5 || solids.some(o => Math.hypot(o.x-x, o.z-z) < o.r+r+5)) continue;
      solids.push({kind:s.kind, x, z, r}); n++;
    }
  }
  const tents = map.tents.map(([tx, ty, turn]) => ({...at([tx, ty]), turn})), fire = at(map.fire);
  for (const t of tents) solids.push({kind:'tent', ...t, r:1.9});
  solids.push({kind:'fire', ...fire, r:.8});

  const room = (x, z) => { let d = land(x, z); for (const o of solids) { const far = Math.hypot(x-o.x, z-o.z)-o.r; if (far < d) d = far; } return d; };
  // 体（太さ body）を、通れる所まで押し戻す
  function push(o, body) {
    for (let n = 0; n < 4; n++) {
      const d = room(o.x, o.z); if (d >= body) return;
      let gx = room(o.x+.3, o.z)-room(o.x-.3, o.z), gz = room(o.x, o.z+.3)-room(o.x, o.z-.3); const g = Math.hypot(gx, gz);
      if (g < 1e-4) { gx = start.x-o.x; gz = start.z-o.z; }
      const s = (body-d)/(g < 1e-4 ? Math.hypot(gx, gz) || 1 : g); o.x += gx*s; o.z += gz*s;
    }
  }
  // a から b へまっすぐ進んで、太さ body の体が行ける所まで
  function reach(a, b, body) {
    const len = Math.hypot(b.x-a.x, b.z-a.z); if (len < .01) return {x:b.x, z:b.z};
    const dx = (b.x-a.x)/len, dz = (b.z-a.z)/len; let last = room(a.x, a.z), far = 0;
    while (far < len) {
      const go = Math.min(len, far+.5), d = room(a.x+dx*go, a.z+dz*go);
      if (d < body && d < last) break; // 壁ぎわから離れる時は進める
      last = d; far = go;
    }
    return {x:a.x+dx*far, z:a.z+dz*far};
  }
  const sees = (a, b, body = .2) => { const e = reach(a, b, body); return Math.hypot(e.x-b.x, e.z-b.z) < .6; };

  // ---------- 道さがし（大きな体用）：目的地からの歩数の表を作り、数の小さい方へ進む ----------
  const CELL = 2, cx = Math.ceil(map.W*TILE/CELL), cz = Math.ceil(map.H*TILE/CELL), ox = -cx*CELL/2, oz = -cz*CELL/2;
  const inStart = (x, z) => Math.hypot((x-start.x)/(start.rx+3), (z-start.z)/(start.rz+3)) < 1;
  const free = new Uint8Array(cx*cz); // 大きな体で通れる升。橋は細いので、少しゆるく見る
  for (let k = 0; k < free.length; k++) { const x = ox+(k%cx+.5)*CELL, z = oz+(Math.floor(k/cx)+.5)*CELL; free[k] = room(x, z) > (bridges.some(b => Math.hypot(x-b.x, z-b.z) < b.long+3) ? 1.5 : 2) && !inStart(x, z) ? 1 : 0; }
  const cellOf = p => clamp(Math.floor((p.z-oz)/CELL), 0, cz-1)*cx+clamp(Math.floor((p.x-ox)/CELL), 0, cx-1);
  const middle = k => ({x:ox+(k%cx+.5)*CELL, z:oz+(Math.floor(k/cx)+.5)*CELL});
  const around = (k, reachCells) => { const list = [], i = k%cx, j = Math.floor(k/cx); for (let b = Math.max(0, j-reachCells); b <= Math.min(cz-1, j+reachCells); b++) for (let a = Math.max(0, i-reachCells); a <= Math.min(cx-1, i+reachCells); a++) list.push(b*cx+a); return list; };
  function flow(to) {
    const steps = new Int32Array(cx*cz).fill(-1), queue = [];
    for (const k of around(cellOf(to), 2)) if (free[k]) { steps[k] = 0; queue.push(k); }
    for (let h = 0; h < queue.length; h++) { const k = queue[h], i = k%cx; for (const n of [i ? k-1 : -1, i < cx-1 ? k+1 : -1, k-cx, k+cx]) if (n >= 0 && n < steps.length && free[n] && steps[n] < 0) { steps[n] = steps[k]+1; queue.push(n); } }
    return {to:{x:to.x, z:to.z}, steps};
  }
  // 表に沿って、今いる所から次に目指す場所。着いていれば null
  function guide(p, {to, steps}) {
    let k = cellOf(p);
    if (steps[k] < 0) { // 壁ぎわ：近くの通れる升のうち、目的地に近い方へ
      let best = -1, cost = 1e9;
      for (const n of around(k, 4)) if (steps[n] >= 0) { const m = middle(n), c = steps[n]+Math.hypot(m.x-p.x, m.z-p.z)/CELL*1.5+(sees(p, m, .8) ? 0 : 50); if (c < cost) { cost = c; best = n; } }
      if (best < 0) return to;
      if (steps[best] <= 1) return null;
      k = best;
    }
    if (steps[k] <= 1) return null;
    let aim = middle(k);
    for (let n = 0; n < 9 && steps[k] > 0; n++) {
      const i = k%cx; let down = k; // ななめは、両どなりも通れる時だけ
      for (const o of around(k, 1)) if (steps[o] >= 0 && steps[o] < steps[down] && (o%cx === i || Math.abs(o-k) === 1 || steps[Math.floor(k/cx)*cx+o%cx] >= 0 && steps[Math.floor(o/cx)*cx+i] >= 0)) down = o;
      if (down === k) break; k = down;
      const m = middle(k); if (n && !sees(p, m, 1.5)) break; aim = m;
    }
    return aim;
  }
  function areaAt(x, z) { let best = null, far = 1.25; for (const a of areas) { const d = Math.hypot((x-a.x)/a.rx, (z-a.z)/a.rz); if (d < far) { far = d; best = a; } } return best; }
  // エリアの中の、通れる場所
  function spotIn(area, body, pick = Math.random) {
    for (let n = 0; n < 40; n++) { const a = pick()*Math.PI*2, r = Math.sqrt(pick())*.8, x = area.x+Math.cos(a)*area.rx*r, z = area.z+Math.sin(a)*area.rz*r; if (room(x, z) > body) return {x, z}; }
    return {x:area.x, z:area.z};
  }

  // ---------- 見た目の高さ：エリアごとの段を、間の道でなめらかにつなぐ（GLSL 側と同じ式） ----------
  const small = (x, z) => .3*(.45*Math.sin(.13*x+.07*z+.6)+.35*Math.sin(-.08*x+.15*z+2.1)+.2*Math.sin(.21*x-.11*z+4));
  function lift(x, z) {
    let sum = 0, high = 0;
    for (const a of areas) { const d = Math.max(0, Math.hypot((x-a.x)/a.rx, (z-a.z)/a.rz)-1), q = d*d+.03, w = 1/(q*q); sum += w; high += w*a.up; }
    return high/sum*STEP+small(x, z);
  }
  const num = v => v.toFixed(5), liftGLSL = `
float stageWave(vec2 p){
  float s=0.,h=0.,d,w;
  ${areas.map(a => `d=max(0.,length((p-vec2(${num(a.x)},${num(a.z)}))*vec2(${num(1/a.rx)},${num(1/a.rz)}))-1.);w=d*d+.03;w=1./(w*w);s+=w;h+=w*${num(a.up*STEP)};`).join('\n  ')}
  return h/s+.3*(.45*sin(.13*p.x+.07*p.y+.6)+.35*sin(-.08*p.x+.15*p.y+2.1)+.2*sin(.21*p.x-.11*p.y+4.));
}`;

  return {map, areas, start, lair, roads, solids, fire, tents, bones:map.bones.map(at), size:{x:map.W*TILE, z:map.H*TILE, margin:MARGIN},
    spawn:{x:start.x, z:start.z, yaw:Math.atan2(areas[1].x-start.x, areas[1].z-start.z)}, land, room, push, reach, sees, flow, guide, areaAt, spotIn, inStart,
    trail:read(trail), stones:read(stones), brookWide:(map.brookWide || 0)*TILE, dry:read(dry), creek, stream:creek ? read(stream) : () => 1e6, creekWide, bridges, lift, liftGLSL};
}
