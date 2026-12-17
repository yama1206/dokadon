// ===== ステージ1「草原」の広いマップの景色 =====
// 形（エリア・道・岩と木の場所）は field-map.js が決める。ここは、その形に地形と草木をかぶせる。絵は stage-meadow.js と同じ物を使う。
import {buildSky, bushShape, clamp, farTree, foliageMaterial, growGrass, lightUp, loadTextures, merge, mix, natureMaterial, patchShaders,
  rockGeometry, scatter, seeded, stageOf, steepness, step, treePicture, useLift} from './stage-kit.js?v=0.94.0';
import {BUSH, DIR, FIR, OAK, PICTURES, broadTree, firTree} from './stage-meadow.js?v=0.94.0';
import {createField} from './field-map.js?v=0.94.0';

const BLOCK = 44; // 画面の外と遠い所を描かないための、ひとまとまりの大きさ
const block = o => Math.floor(o.x/BLOCK)+':'+Math.floor(o.z/BLOCK);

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

// 地形：升目の網。崖のふちの点は、ふちの線の上へ寄せて、ぎざぎざをなくす
function buildGround(T, scene, material, field, {height, dirt, bed}, lite) {
  const cell = lite ? 2.2 : 1.6, {size} = field, w = size.x+size.margin*2-4, d = size.z+size.margin*2-4, nx = Math.ceil(w/cell), nz = Math.ceil(d/cell), row = nx+1, count = row*(nz+1);
  const pos = new Float32Array(count*3), color = new Float32Array(count*3), splat = new Float32Array(count*2), {land, lift} = field;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let x = (i/nx-.5)*w, z = (j/nz-.5)*d; const o = land(x, z);
    if (Math.abs(o) < cell*.5) { const gx = (land(x+.6, z)-land(x-.6, z))/1.2, gz = (land(x, z+.6)-land(x, z-.6))/1.2, g = gx*gx+gz*gz; if (g > .2) { x -= gx*o/g; z -= gz*o/g; } }
    const k = j*row+i, out = -land(x, z), tone = 1.02+.07*Math.sin(x*.07+z*.05)+.05*Math.sin(x*.16-z*.13+2), foot = 1-.2*(1-step(0, 3.5, Math.abs(out)));
    pos.set([x, height(x, z)+lift(x, z), z], k*3); color.set([tone*foot*.98, tone*foot, tone*foot*.94], k*3);
    splat[k*2] = out < 1 ? dirt(x, z)*(1-bed(x, z)) : 0; splat[k*2+1] = out < 1 ? bed(x, z) : 0;
  }
  const index = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j*row+i; index.push(a, a+row, a+1, a+1, a+row, a+row+1); }
  const whole = new T.BufferGeometry(), at = (name, list, n) => whole.setAttribute(name, new T.BufferAttribute(list, n));
  at('position', pos, 3); at('color', color, 3); at('splat', splat, 2); whole.setIndex(index); whole.computeVertexNormals();
  for (let k = 0; k < count; k++) pos[k*3+1] -= lift(pos[k*3], pos[k*3+2]);
  // 点はみんなで使い、面だけをまとまりに分ける
  const parts = [], n = Math.round(BLOCK/cell);
  for (let j = 0; j < nz; j += n) for (let i = 0; i < nx; i += n) {
    const list = [], box = new T.Box3(), p = new T.Vector3();
    for (let b = j; b < Math.min(nz, j+n); b++) for (let a = i; a < Math.min(nx, i+n); a++) { const o = (b*nx+a)*6; for (let q = 0; q < 6; q++) { list.push(index[o+q]); box.expandByPoint(p.fromArray(pos, index[o+q]*3)); } }
    const g = new T.BufferGeometry(); for (const name of ['position', 'color', 'splat', 'normal']) g.setAttribute(name, whole.attributes[name]);
    g.setIndex(list); g.boundingSphere = box.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 2;
    const mesh = new T.Mesh(g, material); mesh.receiveShadow = true; scene.add(mesh); parts.push(mesh);
  }
  return parts;
}

// 決まった乱数で、マップ全体から test を通る場所を count 個さがす
function finder(field, random, height) {
  const {size} = field, w = size.x+size.margin*1.5, d = size.z+size.margin*1.5;
  return (count, gap, test, tries = 30) => {
    const out = [], near = new Map(), key = (i, j) => i*4096+j;
    for (let n = 0; out.length < count && n < count*tries; n++) {
      const x = (random()-.5)*w, z = (random()-.5)*d; if (!test(x, z, field.land(x, z))) continue;
      const i = Math.floor(x/(gap || 1)), j = Math.floor(z/(gap || 1));
      if (gap) {
        let ok = true; for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) for (const o of near.get(key(i+a, j+b)) || []) if (Math.hypot(o.x-x, o.z-z) < gap) { ok = false; break; }
        if (!ok) continue;
      }
      const o = {x, y:height(x, z), z, turn:random()*6.28}; out.push(o);
      if (gap) { const k = key(i, j); if (!near.has(k)) near.set(k, []); near.get(k).push(o); }
    }
    return out;
  };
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
function tentGeometry(T) { // 皮を張ったテント：柱2本と、開いた入口
  const parts = [], hide = (x, y, z) => { const v = .8+.2*Math.sin(y*5+x*2)+.12*Math.sin(z*7); return [.52*v, .36*v, .21*v]; }, wood = () => [.3, .2, .11], g = new T.BufferGeometry();
  const top = 2.5, w = 1.75, l = 2.1, p = [];
  for (const s of [-1, 1]) for (const [a, b, c] of [[[0,top,-l],[s*w,0,-l],[0,top-.12,0]], [[s*w,0,-l],[s*w,0,0],[0,top-.12,0]], [[0,top-.12,0],[s*w,0,0],[0,top,l]], [[s*w,0,0],[s*w,0,l],[0,top,l]]]) p.push(...a, ...b, ...c);
  for (const s of [-1, 1]) p.push(0,top,-l, s*w,0,-l, 0,0,-l, 0,top,l, s*w,0,l, s*.75,0,l); // 奥はふさぎ、手前は入口を開ける
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); parts.push([g, hide]);
  for (const z of [-l-.06, l+.06]) for (const s of [-1, 1]) parts.push([new T.CylinderGeometry(.05, .06, 3.15, 5).rotateZ(s*.61).translate(s*.82, 1.36, z), wood]);
  parts.push([new T.CylinderGeometry(.05, .05, l*2+.5, 5).rotateX(Math.PI/2).translate(0, top+.03, 0), wood]);
  return merge(T, parts);
}
function bonesGeometry(T) { // 大きなけもののあばら骨と頭
  const parts = [], old = (x, y) => { const v = .82+.18*step(0, .6, y); return [.86*v, .8*v, .66*v]; }, curve = (points, r) => parts.push([new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 8, r, 5), old]);
  // 背骨を上にして、あばらが地面にささった形。前に角のある頭がころがる
  curve([[0,.5,-2.3],[0,.95,-1.4],[0,1.15,-.3],[0,1,.8],[0,.55,1.5]], .075);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = i*.42-1.4, h = 1.12-.055*(i-2.4)**2, w = .74-.05*(i-2.4)**2; curve([[0,h,z],[s*w*.75,h*.92,z-.04],[s*w,h*.5,z-.1],[s*w*.72,-.1,z-.16]], .045); }
  const skull = new T.SphereGeometry(.36, 10, 8), p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = z > 0 ? 1-z*1.15 : 1; p.setXYZ(i, p.getX(i)*k*.95, p.getY(i)*k*.85, z*(z > 0 ? 1.9 : 1)); } // 鼻先を細くのばす
  skull.computeVertexNormals(); parts.push([skull.rotateY(.5).translate(.25, .26, 2.35), old]);
  for (const s of [-1, 1]) { parts.push([new T.SphereGeometry(.085, 6, 5).translate(.25+s*.24+.1, .36, 2.5-s*.14), () => [.12, .1, .08]]); curve([[.25+s*.26,.42,2.25-s*.12],[.25+s*.62,.55,2.15-s*.3],[.25+s*.8,.9,2.35-s*.4]], .06); }
  return merge(T, parts);
}

function plants(T, scene, tex, time, field, {height, dirt, bed}, lite) {
  const random = seeded(20261218), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock');
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xffe2c0, map:tex.bark.value}), find = finder(field, random, height);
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
  const logs = []; for (let i = 0; i < 4; i++) logs.push([new T.CylinderGeometry(.07, .09, 1, 5).rotateZ(1.15).translate(.3, .2, 0).rotateY(i*1.57+.4), () => [.16, .1, .06]]);
  for (let i = 0; i < 9; i++) logs.push([new T.IcosahedronGeometry(.17, 0).translate(Math.cos(i*.7)*.72, .07, Math.sin(i*.7)*.72), () => [.42, .4, .36]]);
  add(small, merge(T, logs), plain, [one(field.fire, 0)]);
  const flames = []; for (let i = 0; i < 4; i++) flames.push([new T.ConeGeometry(.16-.02*i, .75-.1*i, 6).translate(Math.cos(i*1.8)*.1, .5-.04*i, Math.sin(i*1.8)*.1), (x, y) => { const k = step(.1, .8, y); return [1.6, mix(.95, .3, k), mix(.25, .04, k)]; }]);
  const flame = new T.Mesh(merge(T, flames), new T.MeshBasicMaterial({vertexColors:true, transparent:true, opacity:.88, fog:false})); flame.position.set(field.fire.x, 0, field.fire.z); scene.add(flame);

  // 草：風でゆれる。丈の長い草むらもある
  const grass = find(lite ? 5200 : 9000, 0, (x, z, d) => d > -4 && height(x, z) < 5 && bed(x, z) < .3 && random() > .93*dirt(x, z) && Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.4);
  for (const o of grass) { const s = rnd(.75, 1.35)*(o.y > .3 ? 1.6 : 1), v = rnd(.82, 1.15); o.s = [s, s*rnd(.8, 1.2), s]; o.tint = [.20*v*rnd(.85, 1.3), .36*v, .055*v]; }
  for (const [i, count] of field.map.tall) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 1.5, random);
    for (let k = 0; k < (lite ? 30 : 55); k++) { const a = random()*6.28, r = Math.sqrt(random())*4, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, v = rnd(.85, 1.15), s = rnd(1.5, 2); if (field.land(x, z) > -1 && dirt(x, z) < .6 && bed(x, z) < .4) grass.push({x, y:height(x, z), z, turn:a, s:[s, s*rnd(1, 1.35), s], tint:[.27*v, .37*v, .07*v]}); }
  }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:growGrass(T, scene, time, lite, grass), near, far, small, flame};
}

export function buildStage({T, scene, lite = false}) {
  const field = createField(1), form = shape(field), {height} = form;
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  // 段の高さは描く時に足すので、画面の外かどうかを調べる球も同じだけ持ち上げる
  const inside = T.Frustum.prototype.intersectsSphere, ball = new T.Sphere();
  T.Frustum.prototype.intersectsSphere = function(sphere) { ball.copy(sphere); ball.center.y += field.lift(ball.center.x, ball.center.z); ball.radius += Math.min(3, ball.radius*.3); return inside.call(this, ball); };
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-11, haze:[.50, .66, .72, .75]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[0xb4d2dc, 45, lite ? 190 : 240], sky:0xe6f2ff, ground:0x8a9660, fill:1.9, sun:0xfff0d8, power:2.6});
  const ground = buildGround(T, scene, natureMaterial(T, tex, 'land'), field, form, lite), green = plants(T, scene, tex, time, field, form, lite);
  const SWAP = lite ? 48 : 66, SMALL = lite ? 80 : 110, FAR = lite ? 180 : 230;
  const gap = (s, p) => Math.hypot(s.center.x-p.x, s.center.z-p.z)-s.radius;
  const stage = stageOf({height, time, tufts:green.tufts, update(dt, p) {
    for (const m of ground) m.visible = gap(m.geometry.boundingSphere, p) < FAR;
    // 同じまとまりは、細かい木と軽い木のどちらかだけを出す
    for (const m of green.near) m.visible = Math.hypot((Math.floor(m.boundingSphere.center.x/BLOCK)+.5)*BLOCK-p.x, (Math.floor(m.boundingSphere.center.z/BLOCK)+.5)*BLOCK-p.z) < SWAP;
    for (const m of green.far) { const c = m.boundingSphere.center, d = Math.hypot((Math.floor(c.x/BLOCK)+.5)*BLOCK-p.x, (Math.floor(c.z/BLOCK)+.5)*BLOCK-p.z); m.visible = d >= SWAP && d < FAR+30; }
    for (const m of green.small) m.visible = gap(m.boundingSphere, p) < SMALL;
    const f = 1+.12*Math.sin(time.value*11)+.08*Math.sin(time.value*17.3); green.flame.scale.set(2-f, f, 2-f); green.flame.rotation.y = time.value;
  }});
  // カメラと見る所の間に崖や大岩が入る時は、カメラを前へ寄せる
  let pull = 1;
  stage.camClip = (p, look, dt) => {
    let far = 1; const N = 14, eye = {x:look.x, y:look.y+.35, z:look.z};
    for (let i = 2; i <= N; i++) {
      const t = i/N, x = mix(eye.x, p.x, t), y = mix(eye.y, p.y, t), z = mix(eye.z, p.z, t);
      if (height(x, z) > y-.35 || field.solids.some(o => o.r > 1 && Math.hypot(x-o.x, z-o.z) < o.r+.3 && y < o.r*1.9+.5)) { far = (i-1.3)/N; break; }
    }
    pull = far < pull ? far : Math.min(far, pull+dt*1.6); pull = clamp(pull, .12, 1);
    p.x = mix(eye.x, p.x, pull); p.y = mix(eye.y, p.y, pull); p.z = mix(eye.z, p.z, pull);
  };
  return Object.assign(stage, {field});
}
