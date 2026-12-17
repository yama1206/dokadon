// ===== ステージ1「草原」の景色：崖と丘に囲まれた広場 =====
// 仕組みは stage-kit.js。ここは草原の形と、置く物を決める。
// 遠景は img/3d/stages/meadow/far.webp を置き換えるだけで替わる（左右の端が合わない絵は読み込み時に混ぜる）。
import {apart, buildLand, buildSky, bushShape, cards, farTree, foliageMaterial, growGrass, lightUp, loadTextures, mix, natureMaterial, patchShaders, pie, placer,
  rockGeometry, scatter, seeded, stageOf, steepness, step, treePicture, tubes} from './stage-kit.js?v=0.94.0';

export const DIR = './img/3d/stages/meadow/';
// 画像と、読めない時の色
export const PICTURES = {grass:[DIR+'grass.webp', 0x64963c], dirt:[DIR+'dirt.webp', 0x9c7a4c], cliff:[DIR+'cliff.webp', 0x77756a], stone:[DIR+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x77634c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
export const CROWN = [0, 0, 1.465], BUSH = [1, 0, 1.093], FIR = [0, 1, 0.92], OAK = [1, 1, 1.187];

const VALLEY = .75; // 谷へ開けている向き
const edgeAt = a => 60.5+1.9*Math.sin(3*a+1)+1.1*Math.sin(7*a+2)+.55*Math.sin(23*a)+.35*Math.sin(41*a+1);
const cliffAt = a => Math.max(step(-.25, .3, Math.sin(2*a+2.8)+.4*Math.sin(5*a+1.9)), 0);

// 動かない地形の高さ（起伏は含まない）。半径57より内側は0
export function landHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 50) return 0;
  const a = Math.atan2(z, x), out = r-edgeAt(a), c = cliffAt(a), tall = 15+4*Math.sin(4*a+.5)+2.2*Math.sin(9*a)+1.2*Math.sin(31*a);
  let y = 0;
  if (out > 0) {
    const hill = 8*step(0, 42, out)+1.6*step(4, 20, out)*Math.sin(a*13+r*.09);
    const ledge = .5+.12*Math.sin(6*a+2); // 途中に段を付ける
    const cliff = tall*(ledge*step(0, 1.8, out)+(1-ledge)*step(3.2, 5.2, out+.8*Math.sin(a*19)))+7*step(19, 23, out+2*Math.sin(a*17))+out*.05;
    y = mix(hill, cliff, c);
  }
  y -= 34*step(128, 190, r);
  // 谷の所は低いままにして、遠くの山が見えるようにする
  const off = x*Math.cos(VALLEY)+z*Math.sin(VALLEY) > 0 ? Math.abs(z*Math.cos(VALLEY)-x*Math.sin(VALLEY)) : 99;
  return y*step(3, 24, off);
}

const PATCHES = [[0,0,15],[18,20,8.5],[-22,-10,8],[8,-30,7.5],[-14,26,6],[33,-8,7]];
function dirtAt(x, z) {
  const n = 2.6*Math.sin(x*.42+z*.17)+2.1*Math.sin(z*.51-x*.23+1)+1.2*Math.sin(x*.93+z*.8);
  let d = 0;
  for (const [px, pz, r] of PATCHES) d = Math.max(d, 1-step(r-4, r+4, Math.hypot(x-px, z-pz)+n));
  return d;
}
const LAND = {height:landHeight, edge:edgeAt, foot:cliffAt, dirt:(x, z, r) => r < 46 ? dirtAt(x, z) : 0,
  stone:(x, z, r) => r > 24 && r < 58 ? .85*step(.86, .98, Math.sin(x*.21+1.1)*Math.sin(z*.19+.4)+.12*Math.sin(x*1.1+z*.7)) : 0,
  outer:[0,.45,.9,1.35,1.8,2.5,3.2,3.7,4.2,4.7,5.3,6.2,8.5,12,16,18.5,20,21.5,23,25,31,41,52,66,82,100,120,142]};

export function broadTree(T, random) { // 広葉樹：枝ごとに葉の茂みを付ける
  const set = cards(T), wood = [{root:true, sides:9, points:[[0,0,0,.9],[0,.4,0,.56],[.06,1.4,0,.43],[.16,2.9,.05,.38],[.1,4.6,.1,.3],[0,6.6,.1,.12]]}];
  const heart = [0, 5.6, 0], light = (x, y, z) => .72+.5*step(3, 8.6, y)*step(0, 3.6, Math.hypot(x, (y-5.8)*.9, z))+.1;
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    // 外を向く板と、少しずらした板を組み合わせる
    const a = Math.atan2(z, x)+(i ? (i%2 ? 1 : -1)*(.75+random()*.4) : random()*.4-.2), tilt = (y-5.6)*.09+random()*.2-.1, flip = random() < .5 ? -1 : 1, h = size/CROWN[2];
    const out = [Math.cos(a), 0, Math.sin(a)], up = [-out[0]*Math.sin(tilt)*h, Math.cos(tilt)*h, -out[2]*Math.sin(tilt)*h];
    set.add(CROWN, [x-up[0]*.5+out[0]*.25, y-up[1]*.5, z-up[2]*.5+out[2]*.25], [-out[2]*size*flip, 0, out[0]*size*flip], up, heart, light);
  } };
  for (let i = 0; i < 6; i++) { // 下の大きな枝
    const a = i*1.047+random()*.4, far = 2.5+random()*.8, y = 4.5+random()*.9, c = Math.cos(a), s = Math.sin(a);
    wood.push({sides:5, points:[[.1,2.9+i*.22,.05,.26],[c*far*.5,3.9+i*.15,s*far*.5,.17],[c*far,y+.3,s*far,.05]]});
    clump(c*far, y, s*far, 3.5+random()*.9, 3);
  }
  for (let i = 0; i < 5; i++) { const a = i*1.257+.5+random()*.4, far = 1.5+random()*.5; clump(Math.cos(a)*far, 6.5+random()*.6, Math.sin(a)*far, 3.4+random()*.7, 3); }
  clump(.1, 7.6, .1, 3.4, 4); clump(0, 5.4, 0, 4.4, 3);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
export function firTree(T, random) { // 針葉樹：枝を段ごとに、外へ向けて広げる
  const set = cards(T), heart = [0, 3, 0], light = (x, y, z) => .7+.4*step(0, 1, Math.hypot(x, z)/Math.max(.6, (9.6-y)*.36))+.15*step(1, 9, y);
  for (let k = 0; k < 8; k++) {
    const y = 1.7+k*.96, reach = 2.5*(1-k/9), n = k < 5 ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i+k*.5)/n*Math.PI*2+random()*.25, c = Math.cos(a), s = Math.sin(a), w = reach*1.15, roll = (random()-.5)*.5;
      set.add(FIR, [0, y+.9, 0], [-s*w, roll*w, c*w], [c*reach, -reach*(.5+random()*.2), s*reach], heart, light);
    }
  }
  for (let i = 0; i < 3; i++) { const a = i/3*Math.PI; set.add(FIR, [0, .9, 0], [Math.cos(a)*5.8, 0, Math.sin(a)*5.8], [0, 9.4, 0], heart, light); }
  return {leaf:set.done(), trunk:tubes(T, [{root:true, sides:8, points:[[0,0,0,.6],[0,.4,0,.4],[0,2,0,.32],[0,9,0,.05]]}])};
}

function plants(T, scene, tex, time, lite) {
  const random = seeded(20261217), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock');
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xffe2c0, map:tex.bark.value});
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const slope = (x, z) => steepness(landHeight, x, z), place = placer(random, landHeight);

  // 岩：広場の外（半径58より外）だけ。カメラとボスの届く所には置かない
  const rocks = [];
  const addRock = (x, z, s, tall = 1) => rocks.push({x, z, y:landHeight(x, z)-s*.18, turn:random()*6.28, s:[s*rnd(.9, 1.35), s*rnd(.75, 1.05)*tall, s*rnd(.9, 1.25)], tint:Array(3).fill(rnd(.88, 1.1))});
  for (const o of place(46, 60, 72, (x, z, r, a, out) => r-edgeAt(a) < (cliffAt(a) > .2 ? .3 : 7) && apart(3.2, out)(x, z))) {
    const s = Math.min(rnd(1, 3.1), (o.r-57.6)/1.4); if (s > .5) addRock(o.x, o.z, s);
  }
  for (const o of place(9, 78, 108, (x, z, r, a, out) => Math.abs(z*Math.cos(VALLEY)-x*Math.sin(VALLEY)) > 14 && apart(22, out)(x, z))) { // 岩の柱
    const s = rnd(3.4, 5.2); addRock(o.x, o.z, s, rnd(2.4, 3.6)); addRock(o.x+s, o.z+s*.5, s*.6, 1.4);
  }
  const boulders = [rockGeometry(T, random), rockGeometry(T, random)];
  boulders.forEach((g, i) => scatter(T, scene, g, rock, rocks.filter((_, k) => k%2 === i), pie(4)));

  // 木：近くは細かい形、遠くは軽い形
  const gentle = (x, z) => slope(x, z) < .55, trees = [];
  trees.push(...place(44, 64, 88, (x, z, r, a, out) => r-edgeAt(a) > 7 && gentle(x, z) && apart(5.5, out)(x, z)));
  trees.push(...place(130, 88, 140, (x, z, r, a, out) => gentle(x, z) && apart(5, out)(x, z)));
  for (const t of trees) { const s = t.r < 88 ? rnd(1, 1.55) : rnd(1.2, 1.9), v = rnd(.86, 1.12); t.s = [s, s*rnd(.95, 1.2), s]; t.tint = [v*rnd(.92, 1.08), v, v*.95]; if (t.r > 72 && t.r < 88 && random() < .16) t.s = t.s.map(v => v*1.6); t.conifer = random() < (t.r < 88 ? .35 : .55); t.y -= .25; }
  for (const conifer of [false, true]) for (const close of [true, false]) {
    const list = trees.filter(t => t.conifer === conifer && t.r < 88 === close), g = !close ? farTree(T, conifer ? FIR : OAK, conifer ? 9.8 : 8.6) : conifer ? firTree(T, random) : broadTree(T, random);
    scatter(T, scene, g.leaf, leaf, list, pie(4)); if (g.trunk) scatter(T, scene, g.trunk, wood, list.map(t => ({...t, tint:null})), pie(4));
  }
  // しげみ：崖と丘の足元
  const bushes = place(70, 59.5, 82, (x, z, r, a, out) => slope(x, z) < .6 && apart(1.6, out)(x, z));
  for (const b of bushes) { const s = Math.min(rnd(.7, 1.6), (b.r-57.8)*.8); b.s = [s*1.25, s*.85, s*1.25]; b.y -= s*.05; b.tint = [rnd(.85, 1.05), rnd(.9, 1.1), .9]; }
  scatter(T, scene, bushShape(T, BUSH), leaf, bushes, pie(4));

  // 草：風でゆれる。土の所は少なくする
  const grass = place(lite ? 3000 : 5600, 3, 66, (x, z, r, a) => {
    if (r > 50 && landHeight(x, z) > 7 || random() < .93*dirtAt(x, z)) return false;
    return Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.4;
  });
  for (const o of grass) { const s = rnd(.75, 1.35)*(o.r > 49 ? 1.7 : 1), v = rnd(.82, 1.15); o.s = [s, s*rnd(.8, 1.2), s]; o.tint = [.20*v*rnd(.85, 1.3), .36*v, .055*v]; }
  return growGrass(T, scene, time, lite, grass);
}

export function buildStage({T, scene, lite = false}) {
  patchShaders(T);
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-11, haze:[.50, .66, .72, .75]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[0xb4d2dc, 55, 330], sky:0xe6f2ff, ground:0x8a9660, fill:1.9, sun:0xfff0d8, power:2.6});
  scene.add(buildLand(T, natureMaterial(T, tex, 'land'), LAND));
  return stageOf({height:landHeight, time, tufts:plants(T, scene, tex, time, lite)});
}
