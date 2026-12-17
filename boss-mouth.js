// ===== ボスの口 =====
// 1枚の皮の顔を口の線で切り、下あごをあごの骨に付ける。のどの皮は切らずに伸びる。
// 口の中（上あご・下あご・舌・歯）もここで作る。座標はゲームの大きさ（足の裏が0、前がz+）。
import * as THREE from 'three';

// line：口の線 [z, y]（奥から前へ）。最初の点が口のつけ根（あごの回る軸）
// ramp：つけ根から何m前であごに完全についてくるか　fall：線から下へ [ここまで硬い, ここで動かない]
// side：[ここまで動く, ここから外は動かない]　roof/floor：口の中の高さと深さ
// up：線から上へ [ここまで硬い, ここで動かない]　bones：首と頭の骨の位置 [z, y]（形から測った位置が合わない時）　nod：首の上下にかける数
// eyes：怒った時に光る目 [左右, 高さ, 前, 大きさ, 中心のずれ, 左右での前後の差]
// taper：side を口の先で何倍に細くするか　own：もう口の中がある形。切らずに口の奥の皮を伸ばし、この半分の幅の舌だけ足す　arch：口の線を左右で下げる量
// inset：歯を奥へ入れる [左右の位置（口の幅に対する割合）, 前から下げる割合]
// chin：下あごが薄い顔を下へふくらませる量　gain：動きの表の開き具合にかける数
export const MOUTHS = {
  meadow_bull:{line:[[1.62,1.5],[2.4,1.5]], ramp:.3, fall:[.3,.6], roof:.08, floor:.1, color:0x4a1a18, tongue:.6, gain:.7},
  boar:{eyes:[.18,1.065,1.02,.032,.055,-.05], line:[[.92,.6],[1.2,.585],[1.45,.6]], ramp:.14, fall:[.2,.42], side:[.17,.27], roof:.07, floor:.03, color:0x571c1a, tongue:.6, teeth:[.06,.02,4], gain:.75},
  rhino:{eyes:[.385,.99,1.33,.035], line:[[1.2,.72],[1.38,.65],[1.55,.58],[1.68,.49],[1.9,.45]], ramp:.2, fall:[.2,.5], roof:.1, floor:.06, color:0x4c2222, tongue:.6, nod:.8, gain:.6},
  wolf:{eyes:[.115,1.885,1.28,.03], bones:{neck:[.62,1.55], head:[1.02,1.82]}, line:[[1.14,1.71],[1.24,1.695],[1.34,1.68],[1.47,1.655],[1.6,1.655]], ramp:.12, fall:[.1,.26], roof:.05, floor:.035, chin:.05, nod:.85, color:0x5a1a1c, tongue:.7, teeth:[.055,.014,5], gain:1},
  giant_frog:{eyes:[.43,1.47,.95,.055], line:[[.5,.96],[.62,.98],[.8,1.05],[1,1.12],[1.2,1.18],[1.4,1.215]], ramp:.45, fall:[.3,.72], roof:.06, floor:.1, color:0x7a2438, tongue:.5, nod:.5, gain:1},
  mushroom:{line:[[.6,1.31],[1.3,1.31]], ramp:.22, fall:[.1,.42], side:[.22,.48], roof:.06, floor:.06, color:0x241016, teeth:[.09,.035,5], drop:.34, gain:1},
  turtle:{line:[[2.1,1.04],[2.35,.98],[2.55,.98],[2.65,1.03],[2.74,1],[2.84,.91],[2.95,.88]], ramp:.3, fall:[.14,.32], roof:.07, floor:.04, color:0x6a2a2c, tongue:.6, gain:1},
  thunderEel:{line:[[2.78,.57],[3,.605],[3.2,.65],[3.4,.65],[3.75,.66]], ramp:.3, fall:[.34,.54], own:.24, arch:.9, floor:.16, color:0x5c2630, tongue:.7, gain:1},
  aquarios:{line:[[2.46,1.77],[2.72,1.71],[2.88,1.645],[2.99,1.6],[3.2,1.58]], ramp:.16, fall:[.16,.3], side:[.3,.36], taper:.28, roof:.05, floor:.03, chin:.03, color:0x5a2030, tongue:.7, teeth:[.055,.016,5], gain:1},
  forest_rabbit:{line:[[1.5,1.47],[1.68,1.47],[1.86,1.5],[2,1.52]], ramp:.16, fall:[.1,.24], roof:.06, floor:.035, chin:.03, color:0x6a2428, tongue:.6, teeth:[.085,.026,1], gain:1},
};

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t*t*(3-2*t); };
export function mouthLine(cfg, z) {
  const {line} = cfg;
  let i = 1;
  while (i < line.length-1 && z > line[i][0]) i++;
  const [a, b] = [line[i-1], line[i]];
  return a[1]+(b[1]-a[1])*(z-a[0])/(b[0]-a[0]);
}
const hinge = cfg => cfg.line[0];
export const hingeOf = cfg => [0, hinge(cfg)[1], hinge(cfg)[0]];

// 口の先ほど細い顔は、side も細くする
const narrow = (cfg, z) => cfg.taper ? 1-(1-cfg.taper)*Math.min(1, Math.max(0, (z-cfg.line[0][0])/(cfg.line.at(-1)[0]-cfg.line[0][0]))) : 1;
// その点が、どれだけ頭とあごに固くついてくるか
function grip(cfg, x, y, z) {
  const [hz] = hinge(cfg);
  if (z <= hz) return 0;
  const along = smooth((z-hz)/cfg.ramp), [hard, end] = cfg.fall;
  const off = y-mouthLine(cfg, z), [upHard, upEnd] = cfg.up || [.5, .9];
  const down = off > 0 ? 1-smooth((off-upHard)/(upEnd-upHard)) : 1-smooth((-off-hard)/(end-hard));
  const side = cfg.side ? 1-smooth((Math.abs(x)/narrow(cfg, z)-cfg.side[0])/(cfg.side[1]-cfg.side[0])) : 1;
  return along*down*side;
}

function cut(polygon, distance, keep) { // keep：1なら正の側、-1なら負の側
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i+1)%polygon.length], da = distance(a)*keep, db = distance(b)*keep;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da/(da-db); out.push(a.map((v, j) => v+(b[j]-v)*t)); }
  }
  return out.length > 2 ? out : null;
}
const slice = (polygons, distance) => polygons.flatMap(p => {
  const ds = p.map(distance);
  if (ds.every(d => d >= 0) || ds.every(d => d <= 0)) return [p];
  return [cut(p, distance, 1), cut(p, distance, -1)].filter(Boolean);
});

// 皮を切る。戻り値：geometry（新しい皮）、jaw・head（頂点ごとの、あごと頭への付き具合）、inside（口の中）
export function openMouth(source, cfg, bones = 0) {
  const layout = [], names = Object.keys(source.attributes).filter(name => !name.startsWith('skin'));
  names.sort((a, b) => (b === 'position')-(a === 'position'));
  let size = 0;
  for (const name of names) { layout.push([name, source.attributes[name].itemSize, size]); size += source.attributes[name].itemSize; }
  const count = source.attributes.position.count, vertices = [];
  for (let i = 0; i < count; i++) {
    const v = new Array(size+bones).fill(0);
    for (const [name, n, at] of layout) for (let j = 0; j < n; j++) v[at+j] = source.attributes[name].getComponent(i, j);
    // 骨の番号は混ぜられないので、骨ごとの重みに開いておく
    if (bones) for (let j = 0; j < 4; j++) v[size+source.attributes.skinIndex.getComponent(i, j)] += source.attributes.skinWeight.getComponent(i, j);
    vertices.push(v);
  }
  const [hz] = hinge(cfg), [, reach] = cfg.fall, gap = v => v[1]-mouthLine(cfg, v[2]);
  const zs = [hz, ...cfg.line.slice(1, -1).map(([z]) => z), hz+cfg.ramp*.33, hz+cfg.ramp*.66, hz+cfg.ramp];
  const above = (cfg.up?.[1] || .9)*1.1;
  const ys = [.25, .5, .75, 1].map(k => -reach*k);
  const xs = cfg.side ? [-1, -.6, -.3, .3, .6, 1].map(k => k*cfg.side[1]) : [];
  const out = [], jaw = [], head = [], rim = [], index = source.index?.array;
  const put = (v, side) => {
    const g = grip(cfg, v[0], v[1], v[2]), w = side < 0 ? g : 0;
    if (cfg.chin && w) { v = v.slice(); v[1] -= cfg.chin*w*Math.min(1, -gap(v)/.03); }
    out.push(v); head.push(g-w); jaw.push(w);
  };
  for (let i = 0, n = index ? index.length : count; i < n; i += 3) {
    const face = [0, 1, 2].map(k => vertices[index ? index[i+k] : i+k]);
    let parts = [face];
    const gaps = face.map(gap), near = Math.max(...face.map(v => v[2])) > hz && Math.min(...gaps) < above && Math.max(...gaps) > -reach*1.1;
    if (near) {
      if (cfg.own) { for (const v of face) put(v, v[2] >= hz && gap(v)+(cfg.arch || 0)*v[0]*v[0] < 0 ? -1 : 1); continue; }
      for (const z of zs) parts = slice(parts, v => v[2]-z);
      for (const x of xs) parts = slice(parts, v => v[0]-x);
      parts = parts.flatMap(p => p.every(v => v[2] >= hz-1e-6) ? [0, ...ys].reduce((list, y) => slice(list, v => gap(v)-y), [p]) : [p]);
    }
    for (const p of parts) {
      const front = p.every(v => v[2] >= hz-1e-6), side = front && p.reduce((sum, v) => sum+gap(v), 0) < 0 ? -1 : 1;
      for (let k = 1; k < p.length-1; k++) for (const v of [p[0], p[k], p[k+1]]) put(v, side);
      if (front && side > 0) for (let k = 0; k < p.length; k++) {
        const a = p[k], b = p[(k+1)%p.length];
        if (Math.abs(gap(a)) < 1e-5 && Math.abs(gap(b)) < 1e-5) rim.push([a, b]);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, n, at] of layout) {
    const data = new Float32Array(out.length*n);
    out.forEach((v, i) => { for (let j = 0; j < n; j++) data[i*n+j] = v[at+j]; });
    geometry.setAttribute(name, new THREE.BufferAttribute(data, n));
  }
  geometry.normalizeNormals();
  if (bones) {
    const bi = new Uint16Array(out.length*4), bw = new Float32Array(out.length*4);
    out.forEach((v, i) => v.slice(size).map((w, j) => [w, j]).sort((a, b) => b[0]-a[0]).slice(0, 4).forEach(([w, j], k) => { bi[i*4+k] = j; bw[i*4+k] = w; }));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bi, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4));
  }
  return {geometry, jaw, head, inside:mouthInside(cfg, rim)};
}

// 皮の重みに、頭とあごを混ぜる
export function gripSkin({geometry, jaw, head}, headBone, jawBone) {
  const bi = geometry.attributes.skinIndex.array, bw = geometry.attributes.skinWeight.array;
  for (let i = 0; i < jaw.length; i++) {
    const g = jaw[i]+head[i];
    if (g <= 0) continue;
    const all = new Map([[jawBone, jaw[i]], [headBone, head[i]]]);
    for (let k = 0; k < 4; k++) all.set(bi[i*4+k], (all.get(bi[i*4+k]) || 0)+bw[i*4+k]*(1-g));
    const top = [...all].sort((a, b) => b[1]-a[1]).slice(0, 4), sum = top.reduce((s, [, w]) => s+w, 0);
    for (let k = 0; k < 4; k++) { bi[i*4+k] = top[k]?.[0] ?? 0; bw[i*4+k] = (top[k]?.[1] ?? 0)/sum; }
  }
}

function mouthInside(cfg, rim) {
  const [hz] = hinge(cfg), zf = cfg.own ? cfg.line.at(-1)[0]-.12 : Math.max(...rim.flatMap(([a, b]) => [a[2], b[2]])), NZ = 18, NX = 10;
  // 筒のような体（drop）は、ふちのない奥まで同じ幅で口の中を作る
  const limit = cfg.drop ? cfg.side[1] : cfg.side ? cfg.side[0]*1.1 : Infinity;
  const zs = cfg.drop ? Math.max(hz, ...rim.flat().filter(v => Math.abs(Math.abs(v[0])-limit) < .03).map(v => v[2])) : hz;
  const width = z => {
    if (cfg.own) return [-cfg.own, cfg.own];
    let lo = 0, hi = 0;
    for (const [a, b] of rim) {
      if ((a[2]-z)*(b[2]-z) > 0) continue;
      const t = a[2] === b[2] ? 0 : (z-a[2])/(b[2]-a[2]), x = a[0]+(b[0]-a[0])*t;
      if (Math.abs(x) <= limit*narrow(cfg, z)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    }
    if (cfg.drop && z < zs) return [-limit, limit];
    return [lo, hi];
  };
  const position = [], color = [], jaw = [], hidden = [], c = new THREE.Color();
  const put = (x, y, z, w, hex, shade = 1) => {
    position.push(x, y-(cfg.chin ? cfg.chin*.2*w : 0), z); hidden.push(-x*.35, (mouthLine(cfg, z)-y)*.92, -.05); jaw.push(w); c.set(hex).multiplyScalar(shade); color.push(c.r, c.g, c.b);
  };
  const at = (x, z) => grip(cfg, x, mouthLine(cfg, z), z);
  const rows = Array.from({length:NZ+1}, (_, i) => { const t = 1-(1-i/NZ)**1.7, z = hz+(zf-hz-.004)*t; return {z, t, w:width(z)}; });
  const point = (side, row, j) => {
    const u = j/NX*2-1, [lo, hi] = row.w, x = (lo+hi)/2+u*(hi-lo)/2*.995;
    const deep = (1-u**4)*Math.min(1, row.t*5)*(1-row.t**5);
    return [x, mouthLine(cfg, row.z)+side*(side > 0 ? cfg.roof : cfg.floor)*deep, row.z, side < 0 ? at(x, row.z) : 0, cfg.color, .4+.6*row.t];
  };
  if (!cfg.own) for (const side of [1, -1]) for (let i = 0; i < NZ; i++) for (let j = 0; j < NX; j++) {
    const q = [point(side, rows[i], j), point(side, rows[i], j+1), point(side, rows[i+1], j+1), point(side, rows[i+1], j)];
    for (const k of [0, 1, 2, 0, 2, 3]) put(...q[k]);
  }
  // 下あごに乗った舌
  if (cfg.tongue) {
    const z0 = hz+(zf-hz)*.15, z1 = hz+(zf-hz)*.86;
    const shape = new THREE.SphereGeometry(1, 10, 6).toNonIndexed().attributes.position;
    for (let i = 0; i < shape.count; i++) {
      const z = (z0+z1)/2+shape.getZ(i)*(z1-z0)/2, [lo, hi] = width(Math.min(z, z1)), half = (hi-lo)/2*cfg.tongue;
      const x = (lo+hi)/2+shape.getX(i)*Math.min(half, (z1-z0)*.3);
      put(x, mouthLine(cfg, z)-cfg.floor*.55+shape.getY(i)*cfg.floor*.5, z, at(x, z), 0xc4606c, .85+.15*shape.getY(i));
    }
  }
  // 歯：上と下に、ふちに沿って
  if (cfg.teeth) {
    const [high, thick, n] = cfg.teeth, cone = new THREE.ConeGeometry(thick, high, 5).toNonIndexed().attributes.position;
    for (const side of [1, -1]) for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
      const across = Boolean(cfg.drop), [wide, back] = cfg.inset || [.8, 0], t = .97-back-(k+(side < 0 ? .5 : 0))*.5/n;
      let x, z;
      if (across) { x = s*(k+(side > 0 ? .5 : .15))*cfg.side[0]*1.5/n; z = zf; while (z > hz && (width(z)[1] < Math.abs(x) || width(z)[0] > -Math.abs(x))) z -= .01; z -= .03; }
      else { z = hz+(zf-hz)*t; const [lo, hi] = width(z); x = (s > 0 ? hi : lo)*wide; if (n === 1) { if (side < 0) continue; x = s*thick*.95; z = zf-.035; } }
      const big = k === 0 && n > 1 ? 1.35 : 1;
      for (let i = 0; i < cone.count; i++) {
        const y = -side*(cone.getY(i)*big+high*big*.5-.012);
        put(x+cone.getX(i), mouthLine(cfg, z)+y, z+cone.getZ(i), side < 0 ? at(x, z) : 0, 0xeee2c0);
        // 口を閉じている間は、歯を口の中へしまう
        hidden.splice(-3, 3, -cone.getX(i), -y+side*.015, -cone.getZ(i)-.02);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(hidden, 3)]; geometry.morphTargetsRelative = true;
  return {geometry, jaw};
}

// 口の中を、皮と同じ骨に付けたメッシュにする
export function insideMesh({geometry, jaw}, headBone, jawBone) {
  const bi = new Uint16Array(jaw.length*4), bw = new Float32Array(jaw.length*4);
  jaw.forEach((w, i) => { bi[i*4] = jawBone; bi[i*4+1] = headBone; bw[i*4] = w; bw[i*4+1] = 1-w; });
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bi, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide}));
  mesh.name = 'mouth'; mesh.frustumCulled = false;
  mesh.setOpen = open => { mesh.morphTargetInfluences[0] = 1-smooth(open*3.5-.2); };
  mesh.setOpen(0);
  return mesh;
}

// 骨の動きの表にあごがないボス（菌王・兎・ステージ4）の、口の開き方（0〜1）。[時間, 開き] の並び
const ROAR = [[.45,0],[.75,1],[2,1],[2.4,0]], SHOUT = (a, b) => [[a-.25,0],[a,1],[b,1],[b+.35,0]];
const HURT = [[0,0],[.15,.7],[.6,.4],[1.2,0]], DYING = [[0,0],[.5,1],[1.6,.4]];
const OPEN = {
  mushroom:{roar:ROAR, flinch:[[0,0],[.15,.7],[.6,.4],[1.2,0]], die:[[0,0],[.5,1],[1.6,.5]], capButt:SHOUT(.6,1), capSpin:SHOUT(.7,1.5), sporeCast:SHOUT(.5,1),
    capSlam:SHOUT(.6,1.1), rootSpikes:SHOUT(.8,1.4), rootCage:SHOUT(.8,1.4), sporeShot:SHOUT(.7,1.5), tripleStomp:SHOUT(.5,1.8), quakeRing:SHOUT(.9,1.7), sporeRain:SHOUT(.8,2.2)},
  turtle:{roar:ROAR, flinch:HURT, die:DYING, butt:SHOUT(.5,.75), stomp:SHOUT(.9,1.3), snapBite:[[.2,0],[.55,1],[.8,1],[.92,.05],[1.5,0]], waterJet:SHOUT(1.02,2), quakeRing:SHOUT(.9,1.5), mossRock:SHOUT(.7,1.1), shellDrop:SHOUT(.75,1.4)},
  thunderEel:{roar:ROAR, flinch:HURT, die:DYING, butt:SHOUT(.5,.75), stomp:SHOUT(.9,1.25), cprep:SHOUT(.5,1.2), gulp:[[.1,0],[.5,1],[.8,1],[.96,.05],[1.6,0]], shockRing:SHOUT(1.1,2), boltLine:SHOUT(1,1.9), thunderRush:SHOUT(.7,2.4), thunderFan:SHOUT(1.05,1.8), thunderRain:SHOUT(.6,3.1)},
  aquarios:{roar:ROAR, flinch:HURT, die:DYING, butt:SHOUT(.5,.8), stomp:SHOUT(.9,1.3), waterBreath:SHOUT(1.02,2), breathSweep:SHOUT(.94,1.85), waterBalls:[[.45,0],[.58,1],[.72,.1],[.86,1],[1,.1],[1.15,1],[1.5,0]], diveLeap:SHOUT(.7,1.5), whirlRing:SHOUT(.9,1.6), tsunami:SHOUT(.95,2.2)},
  forest_rabbit:{roar:ROAR, flinch:[[0,0],[.15,.7],[.8,0]], die:[[0,0],[.5,.8],[1.6,.35]], butt:SHOUT(.4,.8), cprep:SHOUT(.4,.8), spinKick:SHOUT(.5,.9), moonDrop:SHOUT(.45,.8), earWhip:SHOUT(.5,.9), sideKick:SHOUT(.45,.8)},
};
export function mouthOpen(boss, act, t) {
  const keys = OPEN[boss]?.[act];
  if (!keys) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [a, b] = [keys[i-1], keys[i]];
    return a[1]+(b[1]-a[1])*smooth((t-a[0])/(b[0]-a[0]));
  }
  return keys.at(-1)[1];
}
