// ===== ステージ4「蒼流の水辺」の広いマップの景色：滝つぼから流れる川と、東に広がる湖 =====
// 形（エリア・道・川・浅瀬・岩と木の場所）は field-map.js、部品は field-kit.js。柳・つた・水の色は stage-shore.js にある。
import {buildSky, buildWater, bushShape, farTree, floating, foliageMaterial, growGrass, lightUp, lilyPads, loadTextures, mistBanks, mix, natureMaterial, patchShaders,
  rockGeometry, scatter, seeThrough, seeded, steepness, step, treePicture, useLift} from './stage-kit.js?v=0.104.0';
import {DIR, IRIS, LAKE, LOOK, PICTURES, TREE, ivyCurtain, willow} from './stage-shore.js?v=0.104.0';
import {block, bonesGeometry, buildGround, campFire, fieldStage, finder, pillarGeometry, tentGeometry} from './field-kit.js?v=0.104.0';
import {TILE, createField} from './field-map.js?v=0.130.0';

const WATER = -.24, TOP = 15, BED = -1.7;              // 水面、滝の上、川底の高さ
const FALLS = [[75, 11], [69.6, 3.6], [80.2, 4.6]];    // 滝の場所（マス）と幅（m）

function shape(field) {
  const {dry, stream, creekWide, size, X, Z, basin} = field, shrine = field.areas[6], cliffZ = basin.z-basin.rz-.4;
  const falls = FALLS.map(([tx, wide]) => ({x:X(tx), z:cliffZ, wide}));
  const shoreAt = (x, z) => creekWide+.45*Math.sin(x*.5+z*.4)+.3*Math.sin(z*.9-x*.5);
  // 湖の岸の線から東へ何mか
  const lake = (x, z) => { const ty = z/TILE+field.map.H/2; return x-X(110+5*Math.sin(ty/9)+3*Math.sin(ty/4.3+1)); };
  // 北と西は岩の崖、ほかは水辺
  const rocky = (x, z) => step(-.2, .5, Math.max((-.36-z/size.z*2)*2.4, (-.88-x/size.x*2)*5)+.3*Math.sin(x*.045+1)*Math.sin(z*.06+2))*(1-step(-18, -4, lake(x, z)))
    *(1-(1-step(26, 34, Math.abs(x-basin.x)))*step(-1, 3, z-cliffZ)); // 滝つぼの両わきは低くして、滝を見せる
  const isles = (x, z) => .55*Math.sin(x*.083+.6)*Math.sin(z*.077+1.9)+.3*Math.sin(x*.17-z*.1+1)+.2*Math.sin(z*.24+x*.06);
  // 浅瀬の中なら1
  const ford = (x, z) => { let f = 0; for (const b of field.bridges) { const u = x-b.x, v = z-b.z, s = Math.sin(b.turn), c = Math.cos(b.turn); f = Math.max(f, (1-step(b.wide-.6, b.wide+1.2, Math.abs(u*c-v*s)))*(1-step(b.long+3, b.long+5, Math.abs(u*s+v*c)))); } return f; };
  function height(x, z) {
    const out = -dry(x, z), far = stream(x, z); let h = 0;
    if (out > 0) {
      const open = step(-6, 4, lake(x, z)), isle = step(.3, .62, isles(x, z))*step(3, 11, out)*(1-open)*step(creekWide+2, creekWide+7, far)*step(26, 34, Math.hypot(x-basin.x, z-basin.z));
      const low = mix(-2*step(0, 9, out)-2*step(0, 30, lake(x, z)), 1.1, isle), k = rocky(x, z)*step(creekWide+1, creekWide+9, far);
      if (k > 0) {
        const tall = 6.4+1.3*Math.sin(x*.07+1)+1*Math.sin(z*.11-x*.03)+.5*Math.sin(x*.37+z*.21);
        h = mix(low, tall*(.6*step(0, 1.6, out)+.4*step(2.8, 4.6, out+.6*Math.sin(x*.6+z*.5)))+7*step(10, 38, out), k);
      } else h = low;
    }
    const w = shoreAt(x, z); if (far < w+.1) h = mix(Math.min(h, BED), h, Math.max(step(w-2.4, w+.1, far), ford(x, z)));
    // 滝の落ちる高い崖。滝の所だけ少しへこませる
    const side = Math.abs(x-basin.x), wall = step(0, 2.3, cliffZ-z)*(1-step(15.5, 23, side))*step(-.2, 1.2, out);
    if (wall > 0) { let cut = 0; for (const f of falls) cut = Math.max(cut, 1-step(f.wide*.5, f.wide*.5+1.8, Math.abs(x-f.x))); h = mix(h, TOP+.9*Math.sin(x*.21+1)+.6*Math.sin(x*.47)+3*step(6, 34, cliffZ-z)+(1-cut)*1.5, wall); }
    return h;
  }
  const sandy = [[field.lair, 11], [field.start, 6], [field.areas[8], 7], [field.areas[7], 6], [field.areas[1], 6], [field.areas[4], 5], [field.areas[9], 5]];
  function dirt(x, z) {
    const n = 1.3*Math.sin(x*.38+z*.16+2)+1*Math.sin(z*.45-x*.2)+.6*Math.sin(x*.95+z*.75);
    let d = 1-step(1.2, 4, field.trail(x, z)+n);
    for (const [a, r] of sandy) d = Math.max(d, 1-step(r-3, r+3, Math.hypot(x-a.x, z-a.z)+n*1.7));
    return Math.max(d, (1-step(1.6, 4.6, dry(x, z)+n*.6))*(1-rocky(x, z)), 1-step(creekWide+.8, creekWide+3.4, stream(x, z)+n*.4)); // 岸は砂
  }
  // 祠の石だたみ
  const bed = (x, z) => (1-step(8, 11.5, Math.hypot((x-shrine.x)*.85, z-shrine.z)+1.5*Math.sin(x*.7)+1.2*Math.sin(z*.6+1)))*step(-1.1, -.5, Math.sin(x*.5+z*.23)+Math.sin(z*.57-x*.2));
  field.wet = (x, z) => height(x, z) < WATER;
  return {height, dirt, bed, edge:dry, lake, rocky, falls, ford};
}

// 滝：崖の上から落ちる水の幕。白いすじが流れ落ちる
function waterfalls(T, time, falls) {
  const pos = [], flow = [], index = [], COLS = 10, top = TOP+.5;
  falls.forEach((f, n) => {
    const base = pos.length/3, path = [[7, top+.9, 0], [2.6, top+.4, 4], [1, top-.5, 6], [-.4, top-3, 8.5], [-1, top*.5, top*.5+6], [-1.4, WATER-.5, top+6]];
    path.forEach(([back, y, along], k) => { for (let i = 0; i <= COLS; i++) {
      const u = i/COLS*2-1, w = f.wide*.5*(k < 2 ? .85 : .85+.3*(top-y)/top);
      pos.push(f.x+u*w, y, f.z-back+.7*(1-u*u)*(k > 1 ? 1 : 0)); flow.push(u, along, n, f.wide*.5);
      if (k && i < COLS) { const q = base+k*(COLS+1)+i, o = q-COLS-1; index.push(o, o+1, q, o+1, q+1, q); }
    } });
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('flow', new T.Float32BufferAttribute(flow, 4)); g.setIndex(index); g.computeBoundingSphere();
  const mesh = new T.Mesh(g, new T.ShaderMaterial({transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, uniforms:{time},
    vertexShader:'attribute vec4 flow;varying vec4 vF;void main(){vF=flow;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float time;varying vec4 vF;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
      void main(){
        float x=vF.x*vF.w+vF.z*17.,y=vF.y-time*8.5;
        float lines=noise(vec2(x*2.6,y*.22))*.55+noise(vec2(x*6.,y*.45))*.45,lumps=noise(vec2(x*1.1,y*.5));
        float foam=smoothstep(.36,.72,lines*.75+lumps*.35);
        vec3 col=mix(vec3(.16,.46,.62),vec3(.92,.98,1.),foam);
        float side=1.-smoothstep(.72,1.,abs(vF.x)+(lines-.5)*.35);
        gl_FragColor=vec4(col,side*mix(.72,.97,foam));
        #include <colorspace_fragment>
      }`}));
  mesh.renderOrder = 2;
  return mesh;
}

// 浅瀬：足首の深さで水がさらさら流れる所。川下のふちは、小さな段になって白くあわ立つ
function fordWater(T, scene, field, time) {
  const pos = [], flow = [], index = [], N = 14;
  for (const b of field.bridges) {
    const s = Math.sin(b.turn), c = Math.cos(b.turn), down = s > 0 ? -1 : 1, half = b.wide+1.4, long = field.creekWide+1.2, base = pos.length/3; // down: 南が川下
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = (i/N*2-1)*half, v = (j/N*2-1)*long, over = step(b.wide-.7, b.wide+1.2, Math.abs(u));
      pos.push(b.x+u*c+v*s, mix(.07, WATER+.03, over), b.z-u*s+v*c); flow.push(u*down, v, b.wide, field.creekWide);
      if (i && j) { const q = base+j*(N+1)+i, o = q-N-1; index.push(o-1, q-1, o, o, q-1, q); }
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('flow', new T.Float32BufferAttribute(flow, 4));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i%3 === 1 ? 1 : 0), 3)); g.setIndex(index);
  const m = new T.MeshLambertMaterial({transparent:true, depthWrite:false, side:T.DoubleSide});
  m.onBeforeCompile = s => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 flow;varying vec4 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow=flow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time;varying vec4 vFlow;')
      .replace('#include <map_fragment>', `float run=vFlow.x-time*1.5,across=vFlow.y;
        float w=sin(across*2.1+sin(run*.9)*1.3+run*.4)+.7*sin(across*4.3-run*1.1+sin(run*.6+across)*1.8);
        float streak=smoothstep(1.,1.5,w),lip=smoothstep(vFlow.z-1.6,vFlow.z-.1,vFlow.x+.5*sin(across*2.7)+.3*sin(across*6.1+time*3.));
        float bank=1.-smoothstep(vFlow.w-1.3,vFlow.w+.7,abs(across)+.35*sin(vFlow.x*1.3)+.2*sin(vFlow.x*3.1)),ends=1.-smoothstep(vFlow.z+.5,vFlow.z+1.4,abs(vFlow.x));
        diffuseColor.rgb=mix(vec3(.16,.52,.58),vec3(.85,.96,1.),max(streak*.75,lip*.8));
        diffuseColor.a=max(.34+streak*.3,lip*(.55+.3*sin(across*3.3+time*2.5)))*bank*ends;`);
  };
  m.customProgramCacheKey = () => 'field-ford';
  const water = new T.Mesh(g, m); water.receiveShadow = true; water.renderOrder = 2; water.frustumCulled = false; scene.add(water);
}

function plants(T, scene, tex, time, field, {height, dirt, bed, edge, lake, rocky, falls, ford}, lite) {
  const random = seeded(20261220), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK), {stream, creekWide, basin} = field;
  const wood = seeThrough(new T.MeshLambertMaterial({vertexColors:true, color:0xf4e2cc, map:tex.bark.value}), 'wood'), find = finder(field, random, height, edge);
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const near = [], far = [], small = [], shadows = [], bare = list => list.map(t => ({...t, tint:null})), gray = (a, b) => { const v = rnd(a, b); return [v, v, v]; };
  const add = (list, geometry, material, items) => { const made = scatter(T, scene, geometry, material, items, block); list.push(...made); return made; };
  const solid = kind => field.solids.filter(o => o.kind === kind), atFalls = (x, z, more) => falls.some(f => Math.abs(x-f.x) < f.wide*.5+more && z < f.z+6 && z > f.z-10);

  // 柳：小島と、崖の上
  const trees = find(lite ? 260 : 360, 7.5, (x, z, d) => d < -4.5 && height(x, z) > -.1 && steepness(height, x, z) < .8 && stream(x, z) > creekWide+5 && !atFalls(x, z, 5), 80);
  trees.forEach((t, i) => { const s = Math.min(rnd(.95, 1.45), (-edge(t.x, t.z)+1)/4.6), v = rnd(.86, 1.1); t.s = [s, s*rnd(.95, 1.15), s]; t.y -= .15; t.tint = [v*rnd(.9, 1.06), v, v*.95]; t.part = i%2; });
  const lone = solid('tree').map((o, i) => { const s = rnd(.68, .78); return {x:o.x, y:-.06, z:o.z, turn:random()*6.28, s:[s, s*1.15, s], tint:[1, 1, .96], part:i%2}; });
  for (const part of [0, 1]) {
    const g = willow(T, random), list = trees.filter(t => t.part === part), own = lone.filter(t => t.part === part);
    add(near, g.leaf, leaf, list); add(near, g.trunk, wood, bare(list));
    shadows.push(...add(small, g.leaf, leaf, own), ...add(small, g.trunk, wood, bare(own)));
  }
  add(far, farTree(T, TREE, 12.5).leaf, leaf, trees);

  // つた：崖の、広場を向いた面に。滝のわきにも
  const ivy = find(lite ? 130 : 210, 4, (x, z, d) => d < -.9 && d > -1.9 && height(x, z) > 2.4 && steepness(height, x, z) > 1.2, 200).map(o => {
    const gx = edge(o.x+.6, o.z)-edge(o.x-.6, o.z), gz = edge(o.x, o.z+.6)-edge(o.x, o.z-.6), l = Math.hypot(gx, gz) || 1, s = rnd(.45, .7); return {...o, x:o.x+gx/l*.6, z:o.z+gz/l*.6, y:o.y+rnd(.1, .6), turn:Math.atan2(gz, -gx), s:[1, s, s]};
  });
  for (let x = basin.x-18; x < basin.x+18; x += rnd(1.6, 3)) if (!atFalls(x, basin.z-basin.rz, 2)) { const s = rnd(.8, 1.3); ivy.push({x, z:falls[0].z-.35, y:TOP*rnd(.68, 1), turn:Math.PI/2, s:[1, s, s]}); }
  for (const o of ivy) o.tint = gray(.75, 1);
  add(small, ivyCurtain(T), leaf, ivy);

  // 岩：決まった岩、岸と崖の足元、川岸、滝つぼ
  const rocks = solid('rock').map(o => ({x:o.x, y:o.r*.1, z:o.z, turn:random()*6.28, s:[o.r*1.12, o.r*(o.big ? 1.05 : .95), o.r*1.12], tint:gray(1, 1.2)}));
  for (const o of find(190, 4.5, (x, z, d) => d < -.5 && d > -4 && height(x, z) > -1.5 && stream(x, z) > creekWide+.5)) { const s = Math.min(rnd(.5, 1.8), -edge(o.x, o.z)+.2); rocks.push({...o, y:Math.min(Math.max(o.y, WATER-.3), 1)*.5-s*.1, s:[s*rnd(.9, 1.4), s*rnd(.6, .95), s*rnd(.9, 1.3)], tint:gray(.9, 1.2)}); }
  for (const o of find(lite ? 90 : 140, 1.5, (x, z) => Math.abs(stream(x, z)-creekWide+.6) < 1 && ford(x, z) < .05, 400)) { const s = rnd(.25, .85); if (field.room(o.x, o.z) < -.1) rocks.push({...o, y:Math.max(o.y, WATER-.2)-.08, s:[s*1.25, s*.8, s], tint:gray(.95, 1.2)}); }
  for (const b of field.bridges) for (let i = 0; i < 11; i++) for (const side of [-1, 1]) { // 浅瀬の両わきに石を並べ、わたる所が分かるように
    const u = side*(b.wide+rnd(.5, 1.5)), v = (i/10*2-1)*creekWide+rnd(-.3, .3), s = rnd(.3, .62), turn = b.turn; rocks.push({x:b.x+u*Math.cos(turn)+v*Math.sin(turn), y:WATER, z:b.z-u*Math.sin(turn)+v*Math.cos(turn), turn:random()*6, s:[s*1.3, s*.85, s], tint:gray(.95, 1.2)});
  }
  for (const f of falls) for (const side of [-1, 1]) { const s = rnd(1.3, 2); rocks.push({x:f.x+side*(f.wide*.5+1), z:f.z+.8, y:WATER, turn:rnd(0, 6), s:[s, s*1.1, s], tint:gray(.9, 1.05)}); }
  [rockGeometry(T, random), rockGeometry(T, random)].forEach((g, i) => shadows.push(...add(small, g, rock, rocks.filter((_, k) => k%2 === i))));
  shadows.push(...add(small, pillarGeometry(T, random), rock, solid('pillar').map((o, i) => ({x:o.x, y:0, z:o.z, turn:i*1.7, s:[1, [1, .55, .85, .4, 1.05][i], 1], tint:[1, 1, 1]}))));
  const plain = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), one = (o, turn, s = 1) => ({x:o.x, y:0, z:o.z, turn, s:[s, s, s]});
  shadows.push(...add(small, tentGeometry(T), plain, field.tents.map(t => one(t, t.turn))), ...add(small, bonesGeometry(T), plain, field.bones.map((b, i) => one(b, i*2+.6, 1.15))));
  const flame = campFire(T, scene, field, plain, add, small);

  // アヤメ：水ぎわは大きく並べ、通れない所が分かるように。広場の中は小さく
  const iris = find(lite ? 480 : 760, 1.4, (x, z, d) => d < -.4 && d > -4.5 && height(x, z) > -.8 && height(x, z) < 1.6 && stream(x, z) > creekWide+.3 && Math.sin(x*.21+z*.13)+Math.sin(z*.19-x*.09+1) > -.6);
  for (const b of iris) { const s = Math.min(rnd(.5, 1), -edge(b.x, b.z)*.6+.2); b.s = [s, s*rnd(.95, 1.25), s]; b.y = Math.max(b.y, WATER-.15)+.1*s; }
  const petite = b => { const s = rnd(.26, .42); iris.push({...b, y:.04, s:[s, s, s]}); };
  find(120, 4, (x, z) => field.room(x, z) > .6 && dirt(x, z) < .2 && bed(x, z) < .3, 60).forEach(petite);
  for (const [i, count] of field.map.flowers) for (let n = 0; n < count; n++) { const c = field.spotIn(field.areas[i], 2, random); for (let k = 0; k < 7; k++) { const a = random()*6.28, r = random()*2.4, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r; if (field.room(x, z) > .4) petite({x, z, turn:a}); } }
  for (const b of iris) { const v = rnd(.8, 1.02); b.tint = [v, v, v*1.05]; }
  add(small, bushShape(T, IRIS), leaf, iris);

  const pads = find(lite ? 90 : 150, 3, (x, z, d) => d < -2.5 && d > -22 && height(x, z) < -.8 && stream(x, z) > creekWide+3 && lake(x, z) < 8);
  for (const p of pads) { const s = rnd(.8, 1.4); p.y = WATER; p.s = [s, s, s]; p.tint = gray(.95, 1.2); }
  add(small, lilyPads(T, random, (x, y) => [.75+y*.7, .85+y*.5, 1.1]), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), pads);

  // 草：風でゆれる。丈の長い草むらもある
  const grass = find(lite ? 5600 : 9600, 0, (x, z, d) => d > -8 && height(x, z) > -.1 && height(x, z) < 2.4 && bed(x, z) < .4 && random() > 1.02*dirt(x, z) && Math.sin(x*.3+z*.13+2)+Math.sin(z*.35-x*.16)+rnd(-1.4, 1.4) > -.4);
  for (const o of grass) { const s = rnd(.7, 1.25)*(o.y > .3 ? 1.5 : 1), v = rnd(.85, 1.15); o.s = [s, s*rnd(.85, 1.2), s]; o.tint = [.21*v*rnd(.85, 1.25), .42*v, .1*v]; }
  for (const [i, count] of field.map.tall) for (let n = 0; n < count; n++) {
    const c = field.spotIn(field.areas[i], 1.5, random);
    for (let k = 0; k < (lite ? 30 : 55); k++) { const a = random()*6.28, r = Math.sqrt(random())*3.6, x = c.x+Math.cos(a)*r, z = c.z+Math.sin(a)*r, v = rnd(.85, 1.15), s = rnd(1.4, 1.9); if (field.land(x, z) > 0 && dirt(x, z) < .6 && bed(x, z) < .4) grass.push({x, y:0, z, turn:a, s:[s, s*rnd(1, 1.3), s], tint:[.24*v, .44*v, .11*v]}); }
  }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:growGrass(T, scene, time, lite, grass), near, far, small, flame};
}

const FOG = 0xa4cfe0;
export function buildStage({T, scene, lite = false}) {
  const field = createField('shore'), form = shape(field), random = seeded(11), {falls} = form;
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  const time = {value:0}, tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-13, haze:[.40, .64, .75, .45]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[FOG, 60, 330], sky:0xe4f4ff, ground:0x8f9a78, fill:1.8, sun:0xfff3d6, power:2.7});
  const ground = buildGround(T, scene, natureMaterial(T, tex, 'land', LOOK), field, form, lite), green = plants(T, scene, tex, time, field, form, lite);
  const spray = falls.flatMap(f => Array.from({length:5}, (_, i) => ({x:f.x+(i-2)*f.wide*.24, z:f.z+2.6+(i%2)*1.6, y:1+(i%3)*.9, w:f.wide*.42+(i%2), h:2.6+(i%3)*.7})));
  const count = lite ? 40 : 85, dots = floating(T, random, time, count, [.85, .97, 1]);
  scene.add(buildWater(T, sky, {level:WATER, height:form.height, size:field.size, cell:lite ? 2.8 : 2, open:[25, 70, 150, 300], time, haze:FOG, thick:[90, 380], low:.36,
    uniforms:{falls:{value:falls.map(f => new T.Vector3(f.x, f.z+1.5, f.wide))}}, define:'uniform vec3 falls[3];', paint:LAKE}), waterfalls(T, time, falls), mistBanks(T, spray, time, {color:0xf0faff, alpha:.6, sway:.5}), dots);
  fordWater(T, scene, field, time);
  return fieldStage({T, field, height:(x, z) => Math.max(form.height(x, z), WATER), time, ground, green, lite, after:p => { dots.material.uniforms.base.value = field.lift(p.x, p.z); }, quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
