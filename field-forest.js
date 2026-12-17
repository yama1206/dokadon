// ===== ステージ2「緑風の森林」の広いマップの景色 =====
// 形（エリア・道・小川・橋・岩と木の場所）は field-map.js、部品は field-kit.js。絵と巨木は stage-forest.js と同じ物を使う。
import {buildSky, bushShape, farTree, floating, foliageMaterial, growGrass, lightUp, loadTextures, merge, mix, natureMaterial, patchShaders,
  rockGeometry, scatter, seeded, steepness, step, treePicture, useLift} from './stage-kit.js?v=0.96.0';
import {DIR, FERN, GIANT, LOOK, PICTURES, giantTree, logShape, mushroomShape, sunbeams} from './stage-forest.js?v=0.96.0';
import {block, bonesGeometry, buildGround, campFire, fieldStage, finder, tentGeometry} from './field-kit.js?v=0.96.0';
import {TILE, createField} from './field-map.js?v=0.96.0';

const WATER = -1.15, BED = 2.1; // 小川の水面の高さと、川底の深さ

function shape(field) {
  const {dry, stream, creekWide} = field, ruins = field.areas[5];
  const shoreAt = (x, z) => creekWide+.45*Math.sin(x*.6+z*.4)+.3*Math.sin(z*1.1-x*.5);
  // 苔の土手と、低い岩の段。小川の所は谷にする。通れる所は0
  function height(x, z) {
    const out = -dry(x, z), far = stream(x, z); let h = 0;
    if (out > 0) {
      const c = step(-.1, .4, Math.sin(x*.052-z*.03+2)+.6*Math.sin(z*.083+x*.04)), tall = 4.6+1.1*Math.sin(x*.07+1)+.9*Math.sin(z*.11-x*.03)+.5*Math.sin(x*.37+z*.21);
      const ledge = tall*(.62*step(0, 1.5, out)+.38*step(2.6, 4.4, out+.6*Math.sin(x*.6+z*.5))), bank = tall*step(-.8, 6.5, out)+.5*Math.sin(x*.4+z*.3)*step(2, 7, out);
      h = (mix(bank, ledge, c)+3*step(6, 22, out)+8*step(20, 42, out))*step(creekWide+1, creekWide+10, far);
    }
    return h-BED*(1-step(shoreAt(x, z)-2, shoreAt(x, z)+.1, far));
  }
  const patches = [[field.lair, 11], [field.areas[8], 8], [field.start, 6], [field.areas[6], 7], [field.areas[4], 6], [field.areas[2], 5]];
  function dirt(x, z) {
    const n = 1.3*Math.sin(x*.42+z*.17)+1*Math.sin(z*.51-x*.23+1)+.6*Math.sin(x*.93+z*.8);
    let d = 1-step(1.4, 4.2, field.trail(x, z)+n);
    for (const [a, r] of patches) d = Math.max(d, 1-step(r-3, r+3, Math.hypot(x-a.x, z-a.z)+n*1.7));
    return Math.max(d, 1-step(creekWide, creekWide+1.4, stream(x, z)));
  }
  // 遺跡の石だたみ。ところどころ土と苔がのぞく
  const bed = (x, z) => (1-step(8.5, 12.5, Math.hypot((x-ruins.x)*.8, z-ruins.z)+1.6*Math.sin(x*.7)+1.4*Math.sin(z*.6+1)))*step(-1.1, -.5, Math.sin(x*.5+z*.23)+Math.sin(z*.57-x*.2));
  return {height, dirt, bed, edge:dry};
}

// 小川：川にそった帯。高さは地面の段といっしょに下る
function buildCreek(T, scene, field, time, look) {
  const line = field.creek, pos = [], flow = [], index = [], half = field.creekWide+.9; let far = 0;
  const points = []; for (let i = 0; i+1 < line.length; i++) { const a = line[i], b = line[i+1], n = Math.ceil(Math.hypot(b.x-a.x, b.z-a.z)/2); for (let k = 0; k < n; k++) points.push({x:mix(a.x, b.x, k/n), z:mix(a.z, b.z, k/n)}); }
  points.forEach((p, i) => {
    const a = points[Math.max(0, i-2)], b = points[Math.min(points.length-1, i+2)], len = Math.hypot(b.x-a.x, b.z-a.z) || 1, nx = -(b.z-a.z)/len, nz = (b.x-a.x)/len;
    if (i) far += Math.hypot(p.x-points[i-1].x, p.z-points[i-1].z);
    for (const s of [-1, 1]) { pos.push(p.x+nx*half*s, WATER, p.z+nz*half*s); flow.push(s, far); }
    if (i) { const o = i*2; index.push(o-2, o-1, o, o-1, o+1, o); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('flow', new T.Float32BufferAttribute(flow, 2));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i%3 === 1 ? 1 : 0), 3)); g.setIndex(index);
  const m = new T.MeshLambertMaterial({transparent:true, depthWrite:false, side:T.DoubleSide});
  m.onBeforeCompile = s => {
    s.uniforms.time = time; s.uniforms.deep = {value:new T.Color(look.deep)}; s.uniforms.pale = {value:new T.Color(look.pale)};
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flow;varying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow=flow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time;uniform vec3 deep,pale;varying vec2 vFlow;')
      .replace('#include <map_fragment>', `float side=abs(vFlow.x),run=vFlow.y-time*1.7,bend=vFlow.x*4.6;
        float w=sin(bend*1.7+sin(run*.8)*1.4+run*.35)+.7*sin(bend*3.1-run*1.2+sin(run*.43)*2.);
        float streak=smoothstep(1.05,1.5,w),edge=smoothstep(.62,.84,side+.07*sin(vFlow.y*2.1)+.05*sin(run*2.7));
        diffuseColor.rgb=mix(deep,pale,.28+.16*w)+streak*.28;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.95,.9),edge*.45);
        diffuseColor.a=mix(.86,.5,edge);`);
  };
  m.customProgramCacheKey = () => 'field-creek';
  const water = new T.Mesh(g, m); water.receiveShadow = true; water.renderOrder = 1; water.frustumCulled = false; scene.add(water);
}

// 木の橋：丸太のけたに板を並べ、両はしに低い手すり
function bridgeGeometry(T, {wide, long}, random) {
  const parts = [], wood = v => () => [.27*v, .175*v, .1*v], n = Math.round(long*2/.52);
  for (let i = 0; i < n; i++) { const z = -long+(i+.5)*long*2/n, v = .8+random()*.4; parts.push([new T.BoxGeometry(wide*2+.5+random()*.5, .16, long*2/n-.05, 6, 1, 1).rotateY((random()-.5)*.02).translate((random()-.5)*.3, -.045+random()*.02, z), wood(v)]); }
  for (const x of [-.8, -.28, .28, .8]) parts.push([new T.CylinderGeometry(.26, .28, long*2+1.2, 7, 4).rotateX(Math.PI/2).translate(x*wide, -.38, 0), wood(.55)]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) parts.push([new T.CylinderGeometry(.13, .16, 1.9, 6).translate(s*(wide+.15), .3, -long+.6+i*(long*2-1.2)/3), wood(.75)]);
    parts.push([new T.CylinderGeometry(.09, .09, long*2, 6, 4).rotateX(Math.PI/2).translate(s*(wide+.15), 1.05, 0), wood(.95)]);
  }
  return merge(T, parts);
}
// 遺跡の柱：四角い台に、継ぎ目のある丸い柱。上は折れている
function pillarGeometry(T, random) {
  const parts = [], stone = () => { const v = 1.15+random()*.3; return () => [v, v, v*.95]; };
  parts.push([new T.BoxGeometry(3, .5, 3).translate(0, .2, 0), stone()], [new T.BoxGeometry(2.5, .4, 2.5).translate(0, .62, 0), stone()]);
  for (let i = 0; i < 4; i++) { const g = new T.CylinderGeometry(.95-.03*i, .98-.03*i, 1.06, 11).rotateY(random()).translate((random()-.5)*.1, 1.35+i*1.08, (random()-.5)*.1); if (i === 3) { const p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) > 4.8) p.setY(k, p.getY(k)+.5*Math.sin(p.getX(k)*3+1)-.35); g.computeVertexNormals(); } parts.push([g, stone()]); }
  parts.push([new T.CylinderGeometry(.9, .9, 1, 10).rotateZ(1.5).rotateY(.6).translate(1.7, .42, 1.1), stone()]);
  return merge(T, parts);
}
// 見張り台：4本足のやぐら、はしご、草の屋根
function towerGeometry(T) {
  const parts = [], wood = v => () => [.48*v, .34*v, .2*v], bar = (a, b, r, v) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), c = A.add(B).multiplyScalar(.5); parts.push([new T.CylinderGeometry(r, r*1.1, d.length(), 6).applyQuaternion(q).translate(c.x, c.y, c.z), wood(v)]); };
  for (const x of [-1, 1]) for (const z of [-1, 1]) bar([x*1.7, -.4, z*1.7], [x*1.25, 8, z*1.25], .17, .8);
  for (const s of [-1, 1]) { bar([-1.6, 1, s*1.6], [1.35, 4.9, s*1.4], .09, .9); bar([1.6, 1, s*1.6], [-1.35, 4.9, s*1.4], .09, .9); bar([s*1.6, 1, -1.6], [s*1.4, 4.9, 1.35], .09, .9); bar([s*1.35, 6.3, -1.5], [s*1.35, 6.3, 1.5], .08, 1); bar([-1.5, 6.3, s*1.35], [1.5, 6.3, s*1.35], .08, 1); }
  for (let i = 0; i < 7; i++) parts.push([new T.BoxGeometry(.43, .12, 3.4).translate(-1.4+i*.467, 5.15, 0), wood(.85+.1*(i%3))]);
  for (const x of [-.32, .32]) bar([x, -.2, 2.5], [x, 5.5, 1.6], .06, 1); for (let i = 0; i < 9; i++) bar([-.34, .4+i*.56, 2.42-i*.088], [.34, .4+i*.56, 2.42-i*.088], .04, 1);
  parts.push([new T.ConeGeometry(2.6, 1.6, 4, 2).rotateY(Math.PI/4).translate(0, 8.6, 0), (x, y, z) => { const v = .8+.25*Math.sin(x*9+z*7+y*5); return [.42*v, .4*v, .17*v]; }]);
  return merge(T, parts);
}

function plants(T, scene, tex, time, field, {height, dirt, bed, edge}, lite) {
  const random = seeded(20261219), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK), {stream, creekWide} = field;
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xe8dcc4, map:tex.bark.value}), find = finder(field, random, height, edge);
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const near = [], far = [], small = [], shadows = [], bare = list => list.map(t => ({...t, tint:null}));
  const add = (list, geometry, material, items) => { const made = scatter(T, scene, geometry, material, items, block); list.push(...made); return made; };
  const onBridge = (x, z) => field.bridges.some(b => { const u = x-b.x, v = z-b.z, s = Math.sin(b.turn), c = Math.cos(b.turn); return Math.abs(u*c-v*s) < b.wide+.8 && Math.abs(u*s+v*c) < b.long+.5; });
  const dryLand = (x, z, more = 0) => stream(x, z) > creekWide+more, solid = kind => field.solids.filter(o => o.kind === kind);

  // 巨木：土手の上。近くは細かい形、遠くは絵を立てた軽い形
  const giants = find(lite ? 430 : 560, 8, (x, z, d) => d < -5.4 && dryLand(x, z, 4.5) && steepness(height, x, z) < .9);
  giants.forEach((t, i) => { const s = Math.min(rnd(.75, 1.3), (-edge(t.x, t.z)-1.2)/4.4), v = rnd(.88, 1.1); t.s = [s, s*rnd(.92, 1.15), s]; t.y -= .35; t.tint = [v*rnd(.9, 1.06), v, v*.92]; t.part = i%2; });
  // 通れる所の木：細めの巨木。葉は高い所にある
  const lone = solid('tree').map((o, i) => { const s = rnd(.56, .66); return {x:o.x, y:-.12, z:o.z, turn:random()*6.28, s:[s, s*1.25, s], tint:[1, 1, .94], part:i%2}; });
  for (const part of [0, 1]) {
    const g = giantTree(T, random), list = giants.filter(t => t.part === part), own = lone.filter(t => t.part === part);
    add(near, g.leaf, leaf, list); add(near, g.trunk, wood, bare(list));
    shadows.push(...add(small, g.leaf, leaf, own), ...add(small, g.trunk, wood, bare(own)));
  }
  add(far, farTree(T, GIANT, 25).leaf, leaf, giants);

  // 岩と遺跡の柱
  const rocks = solid('rock').map(o => ({x:o.x, y:o.r*.1, z:o.z, turn:random()*6.28, s:[o.r*1.12, o.r*(o.big ? 1.15 : .95), o.r*1.12], tint:Array(3).fill(rnd(.92, 1.08))}));
  for (const o of find(150, 5, (x, z, d) => d < -.4 && d > -2.4 && dryLand(x, z, 1))) { const s = Math.min(rnd(.7, 2), -edge(o.x, o.z)*1.1+.3); rocks.push({...o, y:o.y*.4-s*.1, s:[s*rnd(.9, 1.3), s*rnd(.75, 1.1), s*rnd(.9, 1.25)], tint:Array(3).fill(rnd(.86, 1.08))}); }
  for (const o of find(lite ? 90 : 150, 1.5, (x, z) => Math.abs(stream(x, z)-creekWide+.5) < .9, 400)) { const s = rnd(.25, .8); if (field.room(o.x, o.z) < -.1) rocks.push({...o, y:o.y*.5-.1, s:[s*1.25, s*.8, s], tint:Array(3).fill(rnd(.9, 1.15))}); } // 川岸の石
  const boulders = [rockGeometry(T, random), rockGeometry(T, random)];
  boulders.forEach((g, i) => shadows.push(...add(small, g, rock, rocks.filter((_, k) => k%2 === i))));
  shadows.push(...add(small, pillarGeometry(T, random), rock, solid('pillar').map((o, i) => { const h = [1, .62, .8, 1.05, .45][i%5]; return {x:o.x, y:0, z:o.z, turn:i*1.7, s:[1, h, 1], tint:[1, 1, 1]}; })));

  // 倒れた木、見張り台、橋、テント、骨、たき火
  const plain = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), one = (o, turn, s = 1) => ({x:o.x, y:0, z:o.z, turn, s:[s, s, s]});
  const logs = solid('log').map(o => ({...one(o, o.turn), y:.12, s:[1.15, 1.15, 1.02]}));
  for (const o of find(34, 14, (x, z, d) => d < -3 && d > -6 && dryLand(x, z, 6) && steepness(height, x, z) < .35)) logs.push({...o, y:o.y-.15, s:[1, 1, 1]});
  shadows.push(...add(small, logShape(T), wood, logs));
  shadows.push(...add(small, towerGeometry(T), plain, solid('tower').map(o => one(o, .3))));
  for (const b of field.bridges) shadows.push(...add(small, bridgeGeometry(T, b, random), plain, [one(b, b.turn)]));
  shadows.push(...add(small, tentGeometry(T), plain, field.tents.map(t => one(t, t.turn))), ...add(small, bonesGeometry(T), plain, field.bones.map((b, i) => one(b, i*2+.6, 1.15))));
  const flame = campFire(T, scene, field, plain, add, small);

  // シダ：土手の足元は大きく並べ、通れない所が分かるように。広場の中は小さく
  const ferns = find(lite ? 620 : 950, 1.7, (x, z, d) => d < -.5 && d > -5.5 && dryLand(x, z, .6) && steepness(height, x, z) < 1.1);
  for (const b of ferns) { const s = Math.min(rnd(.7, 1.7), -edge(b.x, b.z)*.8+.2), v = rnd(.5, .76); b.s = [s*1.2, s, s*1.2]; b.tint = [v*.9, v*1.08, v*.72]; }
  for (const b of find(170, 4, (x, z) => field.room(x, z) > .6 && !onBridge(x, z) && dirt(x, z) < .2 && bed(x, z) < .3, 60)) { const s = rnd(.26, .42), v = rnd(.55, .74); ferns.push({...b, s:[s*1.2, s, s*1.2], tint:[v*.9, v*1.08, v*.72]}); }
  add(small, bushShape(T, FERN), leaf, ferns);

  // きのこ：土手の足元と、決まった場所の群れ
  const caps = find(150, 3, (x, z, d) => d < .6 && d > -2.6 && dryLand(x, z, .6) && !onBridge(x, z) && steepness(height, x, z) < .8, 60);
  for (const [tx, ty] of field.map.caps) for (let n = 0; n < 7; n++) { const a = random()*6.28, r = .5+random()*2.4, x = (tx-field.map.W/2)*TILE+Math.cos(a)*r, z = (ty-field.map.H/2)*TILE+Math.sin(a)*r; caps.push({x, y:height(x, z), z, turn:a}); }
  for (const m of caps) { const s = rnd(.7, 1.7), v = rnd(.85, 1.1); m.s = [s, s*rnd(.9, 1.3), s]; m.y -= .03; m.tint = random() < .3 ? [v*.75, v*1.25, v*2] : [v, v, v]; }
  add(small, mushroomShape(T), new T.MeshLambertMaterial({vertexColors:true}), caps);

  // 草：風でゆれる。丈の長い草むらもある
  const grass = find(lite ? 5200 : 9000, 0, (x, z, d) => d > -4 && height(x, z) < 4 && height(x, z) > -.1 && !onBridge(x, z) && bed(x, z) < .4 && random() > .95*dirt(x, z) && Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.4);
  for (const o of grass) { const s = rnd(.7, 1.25)*(o.y > .3 ? 1.6 : 1), v = rnd(.8, 1.12); o.s = [s, s*rnd(.8, 1.15), s]; o.tint = [.15*v*rnd(.85, 1.4), .28*v, .06*v]; }
  for (const [i, count] of field.map.tall) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 1.5, random);
    for (let k = 0; k < (lite ? 30 : 55); k++) { const a = random()*6.28, r = Math.sqrt(random())*3.6, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, v = rnd(.85, 1.15), s = rnd(1.4, 1.9); if (field.land(x, z) > 0 && !onBridge(x, z) && dirt(x, z) < .6 && bed(x, z) < .4) grass.push({x, y:0, z, turn:a, s:[s, s*rnd(1, 1.3), s], tint:[.18*v, .31*v, .07*v]}); }
  }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:growGrass(T, scene, time, lite, grass), near, far, small, flame};
}

export function buildStage({T, scene, lite = false}) {
  const field = createField(2), form = shape(field), random = seeded(5);
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-8.5, haze:[.36, .56, .42, .55]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[0x8fbd9c, 34, lite ? 170 : 210], sky:0xe2f7e4, ground:0x6f8a52, fill:1.85, sun:0xffefc4, power:2.5});
  const ground = buildGround(T, scene, natureMaterial(T, tex, 'land', LOOK), field, form, lite), green = plants(T, scene, tex, time, field, form, lite);
  buildCreek(T, scene, field, time, {deep:0x24594e, pale:0x7fc4ac});
  // 木もれ日は、エリアのふちと小川の上に
  const beams = []; for (const a of field.areas) for (let i = 0; i < 4; i++) { const t = i*1.57+random(), x = a.x+Math.cos(t)*a.rx*.8, z = a.z+Math.sin(t)*a.rz*.8; beams.push({x, y:field.lift(x, z), z}); }
  for (const b of field.bridges) beams.push({x:b.x, y:field.lift(b.x, b.z)-1, z:b.z+9});
  const count = lite ? 50 : 110, dots = floating(T, random, time, count, [.95, 1, .6]);
  scene.add(sunbeams(T, random, time, beams), dots);
  return fieldStage({T, field, height:(x, z) => Math.max(form.height(x, z), 0), time, ground, green, lite, after:p => { dots.material.uniforms.base.value = field.lift(p.x, p.z); }, quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
