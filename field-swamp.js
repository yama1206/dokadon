// ===== ステージ3「沼地」の広いマップの景色：にごった水に浮かぶ、ぬかるみの島々 =====
// 形（エリア・道・水たまり・木の場所）は field-map.js、部品は field-kit.js。木の形と水の色は stage-swamp.js にある。
import {buildSky, buildWater, bushShape, farTree, floating, foliageMaterial, growGrass, lightUp, lilyPads, loadTextures, mistBanks, mix, natureMaterial, patchShaders,
  rockGeometry, scatter, seeThrough, seeded, step, treePicture, tubes, useLift} from './stage-kit.js?v=0.104.0';
import {BOG, DIR, LOOK, MANGROVE, PICTURES, REED, deadTree, mangrove, mushroomGroup} from './stage-swamp.js?v=0.104.0';
import {block, bonesGeometry, buildGround, campFire, fieldStage, finder, tentGeometry} from './field-kit.js?v=0.104.0';
import {TILE, createField} from './field-map.js?v=0.130.0';

const WATER = -.24; // 水面の高さ

function shape(field) {
  const pools = field.solids.filter(o => o.kind === 'pool'), mud = field.map.mud.map(line => line.map(([x, y]) => ({x:field.X(x), z:field.Z(y)})));
  const islands = (x, z) => .5*Math.sin(x*.105+1.3)*Math.sin(z*.093+.4)+.32*Math.sin(x*.21-z*.12+2)+.22*Math.sin(z*.27+x*.07);
  // 水たまりのふちは、少しゆがんだ丸
  const pool = (x, z) => { let d = 9; for (const o of pools) { const u = x-o.x, v = z-o.z; d = Math.min(d, Math.hypot(u, v)-o.r+.3*Math.sin(Math.atan2(v, u)*3+o.x)+.15); } return d; };
  // 岸の先は浅い水。ところどころに苔の島。通れる所は0
  function height(x, z) {
    const out = -field.land(x, z);
    if (out <= 0) return -1.1*(1-step(-1.3, .2, pool(x, z)));
    return mix(0, -1.4+2.3*step(.12, .55, islands(x, z)), step(0, 3.2, out))+2.2*step(24, 40, out);
  }
  function dirt(x, z) {
    const n = 1.3*Math.sin(x*.36+z*.2+1)+1.1*Math.sin(z*.47-x*.21+2)+.7*Math.sin(x*.9+z*.85);
    let d = 1-step(1.2, 4.4, field.trail(x, z)+n);
    for (const a of field.areas) d = Math.max(d, 1-step(.22, .55, Math.hypot((x-a.x)/a.rx, (z-a.z)/a.rz)+n*.05));
    for (const line of mud) for (let i = 1; i < line.length; i++) { // ぬかるみの帯
      const a = line[i-1], b = line[i], dx = b.x-a.x, dz = b.z-a.z, t = Math.max(0, Math.min(1, ((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz))); d = Math.max(d, 1-step(3, 6, Math.hypot(x-a.x-dx*t, z-a.z-dz*t)+n));
    }
    return Math.max(d, 1-step(.6, 2.6, field.land(x, z)+n*.4), 1-step(.2, 1.4, pool(x, z)));
  }
  field.wet = (x, z) => height(x, z) < WATER;
  return {height, dirt, bed:() => 0, pool};
}

function plants(T, scene, tex, time, field, {height, dirt, pool}, lite) {
  const random = seeded(20261219), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK), {land} = field;
  const wood = seeThrough(new T.MeshLambertMaterial({vertexColors:true, color:0xf2e6d2, map:tex.bark.value}), 'wood'), find = finder(field, random, height);
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const near = [], far = [], small = [], shadows = [], bare = list => list.map(t => ({...t, tint:null})), gray = (a, b) => { const v = rnd(a, b); return [v, v, v]; };
  const add = (list, geometry, material, items) => { const made = scatter(T, scene, geometry, material, items, block); list.push(...made); return made; };
  const solid = kind => field.solids.filter(o => o.kind === kind);

  // マングローブ：水の中に立つ。近くは細かい形、遠くは絵を立てた軽い形
  const trees = find(lite ? 330 : 450, 8, (x, z, d) => d < -4.6 && (d < -20 || Math.sin(x*.075+z*.05+1)+Math.sin(z*.09-x*.04) > -.35)); // 所々あけて、水面を見せる
  trees.forEach((t, i) => { const s = Math.min(rnd(.95, 1.4), (-land(t.x, t.z)-.4)/4.1), v = rnd(.82, 1.06); t.s = [s, s*rnd(.95, 1.2), s]; t.y = Math.max(t.y, WATER-.5)+.05; t.tint = [v*rnd(.92, 1.08), v, v*.95]; t.part = i%2; });
  // 通れる所の木：細いマングローブと枯れ木
  const lone = solid('tree').map((o, i) => { const s = rnd(.5, .58); return {x:o.x, y:.02, z:o.z, turn:random()*6.28, s:[s, s*1.2, s], tint:[1, 1, .95], part:i%3}; });
  for (const part of [0, 1]) {
    const g = mangrove(T, random), list = trees.filter(t => t.part === part), own = lone.filter(t => t.part === part);
    add(near, g.leaf, leaf, list); add(near, g.trunk, wood, bare(list));
    shadows.push(...add(small, g.leaf, leaf, own), ...add(small, g.trunk, wood, bare(own)));
  }
  add(far, farTree(T, MANGROVE, 16.5).leaf, leaf, trees);
  const dead = find(46, 16, (x, z, d) => d < -2.4 && d > -12); for (const t of dead) { const s = rnd(.75, 1.2); t.s = [s, s*rnd(.9, 1.2), s]; t.tint = gray(.9, 1.15); }
  shadows.push(...add(small, deadTree(T, random), wood, [...dead, ...lone.filter(t => t.part === 2).map(t => ({...t, s:[1, 1, 1], tint:null}))]));

  // 岩、しずんだ倒木、野営の道具
  const rocks = solid('rock').map(o => ({x:o.x, y:o.r*.1, z:o.z, turn:random()*6.28, s:[o.r*1.12, o.r*.95, o.r*1.12], tint:gray(.85, 1)}));
  for (const o of find(110, 6, (x, z, d) => d < -.5 && d > -5)) { const s = Math.min(rnd(.5, 1.6), -land(o.x, o.z)*.8+.2); rocks.push({...o, y:Math.max(o.y, WATER-.3)-s*.1, s:[s*rnd(.9, 1.4), s*rnd(.6, .9), s*rnd(.9, 1.3)], tint:gray(.8, 1)}); }
  shadows.push(...add(small, rockGeometry(T, random), rock, rocks));
  const log = tubes(T, [{flat:Math.PI/2, sides:9, wrap:2, shade:() => [.95, 1, .8], points:[[0,.1,-4.3,.02],[0,.1,-4.25,.6],[.15,.2,-1.5,.68],[.05,.3,1.5,.6],[-.1,.45,4.2,.46],[-.1,.45,4.25,.02]]}]);
  const logs = solid('log').map(o => ({x:o.x, y:.15, z:o.z, turn:o.turn, s:[1.2, 1.2, 1]}));
  for (const o of find(26, 18, (x, z, d) => d < -5.2 && d > -9 && height(x, z) < -.6)) logs.push({...o, y:WATER, s:[1, 1, 1]});
  shadows.push(...add(small, log, wood, logs));
  const plain = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), one = (o, turn, s = 1) => ({x:o.x, y:0, z:o.z, turn, s:[s, s, s]});
  shadows.push(...add(small, tentGeometry(T), plain, field.tents.map(t => one(t, t.turn))), ...add(small, bonesGeometry(T), plain, field.bones.map((b, i) => one(b, i*2+.6, 1.15))));
  const flame = campFire(T, scene, field, plain, add, small);

  // ガマ：岸と浅い水は大きく並べ、通れない所が分かるように。水たまりのふちと広場の中は小さく
  const reeds = find(lite ? 620 : 950, 1.35, (x, z, d) => d < -.5 && d > -7 && height(x, z) > -1.35 && Math.sin(x*.19+z*.11)+Math.sin(z*.23-x*.07+1) > -.75);
  for (const b of reeds) { const s = Math.min(rnd(.8, 1.5), -land(b.x, b.z)*.7+.25); b.s = [s*.9, s*rnd(1, 1.35), s*.9]; b.y = Math.max(b.y, WATER-.2)+.15*s; }
  const little = b => { const s = rnd(.28, .42); b.s = [s*.9, s*1.2, s*.9]; b.y = Math.max(b.y, WATER)+.06; reeds.push(b); };
  find(170, 4, (x, z) => field.room(x, z) > .6 && dirt(x, z) < .3, 60).forEach(little);
  for (const o of solid('pool')) for (let i = 0; i < 8; i++) { const a = i*.785+random()*.5, r = o.r*rnd(.8, 1); little({x:o.x+Math.cos(a)*r, y:0, z:o.z+Math.sin(a)*r, turn:a}); }
  for (const b of reeds) { const v = rnd(.62, .85); b.tint = [v*1.08, v, v*.78]; }
  add(small, bushShape(T, REED), leaf, reeds);

  const pads = find(lite ? 150 : 260, 2.6, (x, z, d) => d < -2.5 && d > -20 && height(x, z) < -.75);
  for (const o of solid('pool')) pads.push({x:o.x+rnd(-.5, .5), z:o.z+rnd(-.5, .5), turn:random()*6});
  for (const p of pads) { const s = rnd(.8, 1.4); p.y = WATER; p.s = [s, s, s]; p.tint = gray(.85, 1.15); }
  add(small, lilyPads(T, random, (x, y) => [.95, .55+y*.9, .75+y*.5]), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), pads);

  // 大きなきのこ：岸と島、決まった場所の群れ。地図に書いた所は小さめで、ぶつからない
  const caps = find(120, 6, (x, z, d) => d < -1.6 && d > -14 && height(x, z) > -.5, 60).map(m => ({...m, big:Math.min(rnd(.6, 1.6), -land(m.x, m.z)/2.2)}));
  for (const [tx, ty] of field.map.caps) for (let n = 0; n < 5; n++) { const a = random()*6.28, r = .6+random()*2.4; caps.push({x:(tx-field.map.W/2)*TILE+Math.cos(a)*r, y:0, z:(ty-field.map.H/2)*TILE+Math.sin(a)*r, turn:a, big:rnd(.2, .42)}); }
  for (const m of caps) { const s = m.big, v = rnd(.9, 1.1); m.s = [s, s*rnd(.9, 1.2), s]; m.y -= .15*s; m.tint = random() < .35 ? [v*.5, v*1.9, v*1.15] : [v, v, v]; }
  add(small, mushroomGroup(T), seeThrough(new T.MeshLambertMaterial({vertexColors:true, emissive:0x0c1412}), 'mushroom'), caps);

  // 草：風でゆれる。丈の長い草むらもある
  const grass = find(lite ? 5200 : 9000, 0, (x, z, d) => d > -2 && height(x, z) > -.12 && random() > 1.02*dirt(x, z) && Math.sin(x*.29+z*.14+1)+Math.sin(z*.33-x*.17)+rnd(-1.4, 1.4) > -.4);
  for (const o of grass) { const s = rnd(.75, 1.35), v = rnd(.8, 1.12); o.s = [s*.9, s*rnd(.9, 1.3), s*.9]; o.tint = [.2*v*rnd(.85, 1.25), .24*v, .06*v]; }
  for (const [i, count] of field.map.tall) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 1.5, random);
    for (let k = 0; k < (lite ? 30 : 55); k++) { const a = random()*6.28, r = Math.sqrt(random())*3.6, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, v = rnd(.85, 1.15), s = rnd(1.4, 2); if (land(x, z) > 0 && pool(x, z) > .2 && dirt(x, z) < .75) grass.push({x, y:0, z, turn:a, s:[s*.9, s*rnd(1, 1.4), s*.9], tint:[.23*v, .27*v, .07*v]}); }
  }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:growGrass(T, scene, time, lite, grass), near, far, small, flame, find};
}

const FOG = 0xa9b886;
export function buildStage({T, scene, lite = false}) {
  const field = createField('swamp'), form = shape(field), random = seeded(9);
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-9.5, haze:[.48, .55, .36, .6]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[FOG, 34, lite ? 160 : 185], sky:0xeef2d2, ground:0x6d6f4c, fill:1.85, sun:0xfff0c0, power:2.1});
  const ground = buildGround(T, scene, natureMaterial(T, tex, 'land', LOOK), field, form, lite), green = plants(T, scene, tex, time, field, form, lite);
  // 水の上の低い霧
  const mist = green.find(lite ? 55 : 95, 13, (x, z, d) => d < -5 && d > -30).map(({x, z}, i) => ({x, z, y:1.1+field.lift(x, z), w:8+i*7%6, h:2.2}));
  const count = lite ? 45 : 95, dots = floating(T, random, time, count, [.75, 1, .72]);
  scene.add(buildWater(T, sky, {level:WATER, height:form.height, size:field.size, cell:lite ? 2.8 : 2, time, haze:FOG, thick:[45, 150], low:.24, uniforms:{weed:tex.grass}, define:'uniform sampler2D weed;', paint:BOG}),
    mistBanks(T, mist, time, {color:0xc9d3a8, alpha:.38, sway:3}), dots);
  return fieldStage({T, field, height:(x, z) => Math.max(form.height(x, z), WATER), time, ground, green, lite, after:p => { dots.material.uniforms.base.value = field.lift(p.x, p.z); }, quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
