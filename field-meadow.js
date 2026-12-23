// ===== ステージ1「草原」の広いマップの景色 =====
// 形（エリア・道・岩と木の場所）は field-map.js が決める。ここは、その形に地形と草木をかぶせる。絵と木は stage-meadow.js にある。
import {buildSky, bushShape, farTree, foliageMaterial, growGrass, lightUp, loadTextures, merge, mix, natureMaterial, patchShaders,
  rockGeometry, scatter, seeThrough, seeded, steepness, step, treePicture, useLift} from './stage-kit.js?v=0.104.0';
import {BUSH, DIR, FIR, OAK, PICTURES, broadTree, firTree} from './stage-meadow.js?v=0.104.0';
import {block, bonesGeometry, buildGround, campFire, fieldStage, finder, tentGeometry} from './field-kit.js?v=0.104.0';
import {createField} from './field-map.js?v=0.104.0';

function shape(field) {
  const {land} = field;
  // 壁の高さ。崖の所と、草の丘の所がある（起伏は含まない。通れる所は0）
  function height(x, z) {
    const out = -land(x, z); if (out <= 0) return 0;
    const c = step(-.2, .25, Math.sin(x*.047+z*.021+1)+.6*Math.sin(z*.071-x*.033)), tall = 8.5+2*Math.sin(x*.06+2)+1.6*Math.sin(z*.09+x*.02)+.8*Math.sin(x*.31+z*.27);
    const cliff = tall*(.56*step(0, 1.6, out)+.44*step(3.2, 5, out+.7*Math.sin(x*.5+z*.4)))+1.5*step(5, 14, out);
    const hill = (tall+1)*step(-1, 13, out)+.7*Math.sin(x*.35+z*.2)*step(2, 8, out);
    return mix(hill, cliff, c)+7*step(16, 40, out);
  }
  const patches = [[field.lair, 10], [field.areas[6], 7], [field.start, 6], [field.areas[8], 6], [field.areas[4], 6]];
  function dirt(x, z) {
    const n = 1.3*Math.sin(x*.42+z*.17)+1*Math.sin(z*.51-x*.23+1)+.6*Math.sin(x*.93+z*.8);
    let d = 1-step(1.6, 4.6, field.trail(x, z)+n);
    for (const [a, r] of patches) d = Math.max(d, 1-step(r-3, r+3, Math.hypot(x-a.x, z-a.z)+n*1.6));
    return d;
  }
  const bed = (x, z) => 1-step(field.brookWide-1.8, field.brookWide+1.2, field.stones(x, z)+1.1*Math.sin(x*.5+z*.3)+.7*Math.sin(z*.9-x*.4));
  return {height, dirt, bed};
}

function flowerGeometry(T) { // 小さな花の集まり
  const random = seeded(9), parts = [];
  for (let i = 0; i < 6; i++) {
    const a = i*2.4, r = .08+i*.06, x = Math.cos(a)*r, z = Math.sin(a)*r, h = .1+random()*.13;
    parts.push([new T.CylinderGeometry(.006, .009, h, 3, 1, true).translate(x, h/2, z), () => [.16, .3, .06]]);
    parts.push([new T.ConeGeometry(.075, .04, 5, 1, true).rotateX(Math.PI+.35*(random()-.5)).translate(x, h+.015, z), (px, y, pz) => Math.hypot(px-x, pz-z) < .02 ? [1.1, .75, .1] : [1, 1, 1]]);
  }
  return merge(T, parts);
}
function plants(T, scene, tex, time, field, {height, dirt, bed}, lite) {
  const random = seeded(20261218), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock');
  const wood = seeThrough(new T.MeshLambertMaterial({vertexColors:true, color:0xffe2c0, map:tex.bark.value}), 'wood'), find = finder(field, random, height);
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const gentle = (x, z) => steepness(height, x, z) < .7, near = [], far = [], small = [], shadows = [];
  const add = (list, geometry, material, items) => { const made = scatter(T, scene, geometry, material, items, block); list.push(...made); return made; };

  // 木：壁の上の林。近くは細かい形、遠くは軽い形に入れかえる
  const trees = find(lite ? 620 : 820, 6.4, (x, z, d) => d < -3.6 && gentle(x, z));
  for (const t of trees) { const s = rnd(1, 1.6), v = rnd(.86, 1.12); t.s = [s, s*rnd(.95, 1.2), s]; t.tint = [v*rnd(.92, 1.08), v, v*.95]; t.conifer = random() < .4; t.y -= .25; }
  // 通れる所に立つ木。葉がカメラのじゃまをしないよう、高めにする
  const lone = field.solids.filter(o => o.kind === 'tree').map((o, i) => ({x:o.x, y:-.1, z:o.z, turn:random()*6.28, s:[1.35, 1.6, 1.35], tint:[1, 1, .95], conifer:i%4 === 3}));
  for (const conifer of [false, true]) {
    const full = conifer ? firTree(T, random) : broadTree(T, random), light = farTree(T, conifer ? FIR : OAK, conifer ? 9.8 : 8.6), list = trees.filter(t => t.conifer === conifer), own = lone.filter(t => t.conifer === conifer);
    const bare = items => items.map(t => ({...t, tint:null}));
    add(near, full.leaf, leaf, list); add(near, full.trunk, wood, bare(list)); add(far, light.leaf, leaf, list);
    shadows.push(...add(small, full.leaf, leaf, own), ...add(small, full.trunk, wood, bare(own)));
  }

  // 岩：通れる所の大岩と、崖や丘の足元
  const rocks = field.solids.filter(o => o.kind === 'rock').map(o => ({x:o.x, y:o.r*.1, z:o.z, turn:random()*6.28, s:[o.r*1.12, o.r*(o.big ? 1.15 : .95), o.r*1.12], tint:Array(3).fill(rnd(.92, 1.08))}));
  for (const o of find(190, 4.5, (x, z, d) => d < -.4 && d > -2.4)) { const s = Math.min(rnd(.7, 2.3), -field.land(o.x, o.z)*1.1+.3); rocks.push({...o, y:o.y*.4-s*.1, s:[s*rnd(.9, 1.3), s*rnd(.75, 1.1), s*rnd(.9, 1.25)], tint:Array(3).fill(rnd(.88, 1.1))}); }
  const boulders = [rockGeometry(T, random), rockGeometry(T, random)];
  boulders.forEach((g, i) => shadows.push(...add(small, g, rock, rocks.filter((_, k) => k%2 === i))));
  // 河原の小石
  const pebbles = find(lite ? 260 : 420, .9, (x, z, d) => d > .2 && bed(x, z) > .55, 300);
  for (const o of pebbles) { const s = rnd(.1, .34); o.s = [s*1.3, s*.7, s]; o.tint = Array(3).fill(rnd(1, 1.35)); }
  add(small, merge(T, [[new T.IcosahedronGeometry(1, 0), () => [.95, .95, .95]]]), rock, pebbles);

  // しげみ：壁の足元に並べて、通れない所が分かるようにする
  const bushes = find(lite ? 520 : 760, 1.7, (x, z, d) => d < -.5 && d > -4.5 && steepness(height, x, z) < 1);
  for (const b of bushes) { const s = Math.min(rnd(.7, 1.6), -field.land(b.x, b.z)*.8+.2); b.s = [s*1.25, s*.85, s*1.25]; b.y -= s*.05; b.tint = [rnd(.85, 1.05), rnd(.9, 1.1), .9]; }
  add(small, bushShape(T, BUSH), leaf, bushes);

  // 花畑
  const flowers = [], COLORS = [[1, 1, 1], [1, .82, .25], [.95, .55, .75], [.7, .65, 1]];
  for (const [i, count] of field.map.flowers) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 2.5, random), tint = COLORS[Math.floor(random()*COLORS.length)];
    for (let k = 0; k < 26; k++) { const a = random()*6.28, r = Math.sqrt(random())*3, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, s = rnd(.9, 1.5); if (field.room(x, z) > .3 && dirt(x, z) < .5) flowers.push({x, y:0, z, turn:a, s:[s, s, s], tint}); }
  }
  add(small, flowerGeometry(T), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), flowers);

  // テント・たき火・骨
  const plain = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), one = (o, turn, s = 1) => ({x:o.x, y:0, z:o.z, turn, s:[s, s, s]});
  shadows.push(...add(small, tentGeometry(T), plain, field.tents.map(t => one(t, t.turn))), ...add(small, bonesGeometry(T), plain, field.bones.map((b, i) => one(b, i*2+.6, 1.15))));
  const fire = campFire(T, scene, field, plain, add, small);

  // 草：風でゆれる。丈の長い草むらもある
  const grass = find(lite ? 5200 : 9000, 0, (x, z, d) => d > -4 && height(x, z) < 5 && bed(x, z) < .3 && random() > .93*dirt(x, z) && Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.4);
  for (const o of grass) { const s = rnd(.75, 1.35)*(o.y > .3 ? 1.6 : 1), v = rnd(.82, 1.15); o.s = [s, s*rnd(.8, 1.2), s]; o.tint = [.20*v*rnd(.85, 1.3), .36*v, .055*v]; }
  for (const [i, count] of field.map.tall) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 1.5, random);
    for (let k = 0; k < (lite ? 30 : 55); k++) { const a = random()*6.28, r = Math.sqrt(random())*4, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, v = rnd(.85, 1.15), s = rnd(1.5, 2); if (field.land(x, z) > -1 && dirt(x, z) < .6 && bed(x, z) < .4) grass.push({x, y:height(x, z), z, turn:a, s:[s, s*rnd(1, 1.35), s], tint:[.27*v, .37*v, .07*v]}); }
  }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:growGrass(T, scene, time, lite, grass), near, far, small, flame:fire};
}

export function buildStage({T, scene, lite = false}) {
  const field = createField('meadow'), form = shape(field), {height} = form;
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-11, haze:[.50, .66, .72, .75]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[0xb4d2dc, 45, lite ? 190 : 240], sky:0xe6f2ff, ground:0x8a9660, fill:1.9, sun:0xfff0d8, power:2.6});
  const ground = buildGround(T, scene, natureMaterial(T, tex, 'land'), field, form, lite), green = plants(T, scene, tex, time, field, form, lite);
  return fieldStage({T, field, height, time, ground, green, lite});
}
