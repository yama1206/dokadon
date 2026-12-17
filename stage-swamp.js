// ===== ステージ3「沼地」の景色：霧のかかった沼に囲まれた、ぬかるみの広場 =====
// 仕組みは stage-kit.js。ここは沼の形と、置く物を決める。
// 水は広場の外だけ。広場の中の水は、毒の沼の技と見まちがえないように入れない。
// 遠景は img/3d/stages/swamp/far.webp を置き換えるだけで替わる（水面にも映る）。石と崖の絵は草原と同じ物を使う。
import {apart, buildLand, buildSky, buildWater, bushShape, cards, farTree, floating, foliageMaterial, growGrass, lightUp, lilyPads, loadTextures, merge, mistBanks, mix, natureMaterial, patchShaders, pie, placer,
  rockGeometry, scatter, seeded, stageOf, step, treePicture, tubes} from './stage-kit.js?v=0.96.0';

const DIR = './img/3d/stages/swamp/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
const PICTURES = {grass:[DIR+'grass.webp', 0x5c6b23], dirt:[DIR+'dirt.webp', 0x4d443d], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x4d463c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
const LEAVES = [0, 0, 1.153], REED = [1, 0, 1.011], MOSS = [0, 1, .836], MANGROVE = [1, 1, 1.055];

// ---------- 地形：岸の先は浅い水。ところどころに苔の島。半径57より内側は0 ----------
const WATER = -.24; // 水面の高さ
const edgeAt = a => 59.6+1.1*Math.sin(3*a+1)+.8*Math.sin(7*a+2)+.35*Math.sin(19*a);
const islands = (x, z) => .5*Math.sin(x*.105+1.3)*Math.sin(z*.093+.4)+.32*Math.sin(x*.21-z*.12+2)+.22*Math.sin(z*.27+x*.07);
export function landHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 57) return 0;
  const out = r-edgeAt(Math.atan2(z, x));
  if (out <= 0) return 0;
  const bed = -1.4+2.3*step(.12, .55, islands(x, z));
  return mix(0, bed, step(0, 3.2, out))+2.2*step(62, 85, out)-30*step(135, 195, r);
}
const PATCHES = [[0,0,11],[17,11,9],[29,25,7],[-18,-13,9],[-33,-22,8],[11,-28,9],[-13,29,9],[37,-10,8],[-37,9,8],[3,44,7],[-6,-46,7],[42,30,6]];
function mudAt(x, z) {
  const n = 2.8*Math.sin(x*.36+z*.2+1)+2.2*Math.sin(z*.47-x*.21+2)+1.3*Math.sin(x*.9+z*.85);
  let d = 0;
  for (const [px, pz, r] of PATCHES) d = Math.max(d, 1-step(r-4, r+4, Math.hypot(x-px, z-pz)+n));
  return d;
}
const LAND = {height:landHeight, edge:edgeAt, foot:() => .5, // 水ぎわと水の底は泥
  dirt:(x, z, r) => r < 52 ? mudAt(x, z) : Math.max(step(55, 59.5, r+1.5*Math.sin(x*.4)*Math.sin(z*.37)), 0)*(1-step(.05, .6, landHeight(x, z))),
  stone:() => 0, outer:[0,.5,1,1.6,2.3,3.1,4,5,6.5,8.5,11,14,17,20.5,24,28,32,37,42,48,55,62,70,80,95,115,140]};
// 泥はぬれて、空の色をうすく返す
const LOOK = {name:'swamp', grass:'vec3(.86,.8,1.5)', dirt:1.45, dirtSize:.34, wall:'vec3(1.3,1.35,1.)', rock:'vec3(1.25,1.3,1.)', moss:[.35, .68],
  land:`float wet=smoothstep(.62,.95,vSplat.x)*smoothstep(.55,1.25,sin(p.x*.52+p.y*.21)+sin(p.y*.47-p.x*.29+2.)+.8*sin(p.x*.23-p.y*.61+4.)+.45*sin(p.x*1.3+p.y*.9)*sin(p.y*1.1-p.x*.7)-(dot(dirt,vec3(.33))-.2)*2.2);
        vec3 see=normalize(cameraPosition-vSP);float shine=pow(1.-clamp(see.y,0.,1.),2.5);
        base=mix(base,base*.5+vec3(.36,.40,.27)*shine,wet*.9);
        base*=mix(vec3(.86,.9,.9),vec3(1.12,1.1,1.),smoothstep(-.7,.8,sin(p.x*.17+sin(p.y*.13)*1.5)+sin(p.y*.21)));`};

// ---------- 水 ----------
// にごった水。浅い所は底がすけ、うき草がただよう
const BOG = `
        float f=.16+.72*pow(1.-clamp(-see.y,0.,1.),3.);
        vec3 col=mix(mix(vec3(.13,.12,.055),vec3(.045,.065,.04),smoothstep(0.,1.1,vD)),back,f);
        // うき草のかたまり
        vec2 q=p+vec2(time*.04,time*.03);
        float n=sin(q.x*.31+sin(q.y*.27)*1.8)*sin(q.y*.35+sin(q.x*.22)*1.6)+.3*sin(q.x*1.1+sin(q.y*.9)*1.3)*sin(q.y*1.3+sin(q.x*.7));vec3 leaf=texture2D(weed,q*.3).rgb;
        float float_=smoothstep(.42,.56,n+(dot(leaf,vec3(.33))-.15)*1.1);
        col=mix(col,leaf*vec3(1.25,1.45,1.2),float_*.92);
        float alpha=max(smoothstep(0.,.34,vD)*.95,float_*smoothstep(.02,.1,vD));`;

// ---------- 木と草 ----------
function mangrove(T, random) { // ねじれた幹、水に立つ弓なりの根、たれた葉と苔
  const set = cards(T), lean = random()*1.6-.8, side = random()*1.6-.8, wood = [], TOP = 12;
  const spine = y => { const t = y/TOP; return [lean*(Math.sin(t*3.2)*.9+t), side*(Math.sin(t*2.6+1)*.8-.67+t)]; };
  const shade = y => { const damp = 1-step(0, 3.2, y); return [mix(1.1, .62, damp), mix(1.05, .74, damp), mix(.95, .5, damp)]; };
  wood.push({sides:9, wrap:2, tall:.16, shade, points:[1.7, 3, 5, 7.5, 10, 12].map((y, i) => { const [x, z] = spine(y); return [x, y, z, [.95, .78, .68, .58, .42, .16][i]]; })});
  const [bx, bz] = spine(2.3);
  for (let i = 0; i < 9; i++) {
    const a = i*.698+random()*.4, far = 2.2+random()*1.5, c = Math.cos(a), s = Math.sin(a), high = 2.1+random()*.9;
    wood.push({sides:5, wrap:1, tall:.2, shade, points:[[bx+c*.35, high+.35, bz+s*.35, .34],[bx+c*far*.5, high*.86, bz+s*far*.5, .27],[c*far*.86, high*.42, s*far*.86, .2],[c*far, -1.6, s*far, .15]]});
  }
  const heart = [lean, 9.5, side], light = (x, y, z) => .5+.55*step(7, 15, y)+.12*step(2, 7, Math.hypot(x, z));
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    const a = Math.atan2(z-side, x-lean)+(i ? (i%2 ? 1 : -1)*(.8+random()*.4) : random()*.4-.2), flip = random() < .5 ? -1 : 1, h = size/LEAVES[2], t = (random()-.5)*.3;
    set.add(LEAVES, [x+Math.cos(a)*t, y-h*.55, z+Math.sin(a)*t], [-Math.sin(a)*size*flip, 0, Math.cos(a)*size*flip], [Math.cos(a)*h*.12, h, Math.sin(a)*h*.12], heart, light);
  } };
  for (let i = 0; i < 6; i++) {
    const a = i*1.047+random()*.6, far = 3.8+random()*2.4, from = 6+i*.7, y = from+2+random()*1.6, c = Math.cos(a), s = Math.sin(a), [x, z] = spine(from);
    wood.push({sides:5, tall:.16, shade:() => .78, points:[[x, from, z, .36],[x+c*far*.45, from+.7+random()*.8, z+s*far*.45, .26],[x+c*far, y, z+s*far, .09]]});
    clump(x+c*far, y+.5, z+s*far, 4.8+random()*1.4, 3);
    const w = 2+random()*1.3, h = Math.min(3+random()*1.7, y-4.6), t = a+.4; // 枝からたれる苔
    set.add(MOSS, [x+c*far*.62, y-.7-h, z+s*far*.62], [-Math.sin(t)*w, 0, Math.cos(t)*w], [0, h, 0], [x, y+4, z], () => .95);
  }
  clump(lean*1.5, 13, side*1.5, 5.6, 4); clump(lean+1.6, 11.6, side-1.2, 5, 2); clump(lean-1.5, 11.8, side+1.3, 5, 2);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
function deadTree(T, random) { // 枯れ木：葉のない、曲がった枝
  const list = [{root:true, sides:8, wrap:2, tall:.16, shade:() => [1.25, 1.2, 1.1], points:[[0,-1.6,0,.8],[0,.6,0,.6],[.4,3.2,.2,.44],[.1,5.6,.5,.32],[.8,8,.2,.2],[.6,10,.5,.03]]}];
  for (let i = 0; i < 6; i++) {
    const a = i*2.2+random(), y = 3.4+i*.85, f = 2.4-i*.2+random(), c = Math.cos(a), s = Math.sin(a);
    list.push({sides:5, tall:.16, shade:() => [1.2, 1.15, 1.05], points:[[.3,y,.3,.2],[.3+c*f*.5,y+.5,.3+s*f*.5,.14],[.3+c*f*.8,y+1.5,.3+s*f*.8,.08],[.3+c*f*1.25,y+1.8,.3+s*f*1.25,.015]]});
  }
  return tubes(T, list);
}
function mushroomGroup(T) { // 大きなきのこ：3本ひと組。かさの点と裏がほのかに光る
  const parts = [], spots = [[0, .98], [.9, .72], [2.2, .78], [3.4, .7], [4.6, .8], [5.6, .68]];
  for (const [x, z, s, lean] of [[0, 0, 1, .06], [1.25, .5, .62, .2], [-.8, 1, .45, -.2]]) {
    const set = (g, high = 0) => g.translate(0, high*s, 0).rotateZ(-lean).translate(x, 0, z);
    parts.push([set(new T.CylinderGeometry(.16*s, .3*s, 2.3*s, 7, 2, true), .95), (px, y) => { const v = .55+.4*step(0, 2*s, y); return [v*.92, v*.9, v*.72]; }]);
    parts.push([set(new T.SphereGeometry(s, 13, 5, 0, 6.2832, 0, 1.62).scale(1, .72, 1), 1.95), (px, y) => { const v = .55+.6*step(1.8*s, 2.6*s, y); return [.5*v, .26*v, .62*v]; }]);
    parts.push([set(new T.CylinderGeometry(.98*s, .2*s, .2*s, 13, 1, true).scale(-1, 1, 1), 1.82), () => [.75, 1.15, .95]]);
    for (const [a, up] of spots) {
      const flat = Math.sqrt(1-up*up);
      parts.push([set(new T.SphereGeometry(.13*s, 5, 3).scale(1, .5, 1).rotateZ(-Math.acos(up)).rotateY(-a).translate(Math.cos(a)*flat*s, up*.72*s, Math.sin(a)*flat*s), 1.95), () => [1, 1.25, 1]]);
    }
  }
  return merge(T, parts);
}

// ---------- 置く ----------
function plants(T, scene, tex, time, lite) {
  const random = seeded(20261219), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK);
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xf2e6d2, map:tex.bark.value});
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const place = placer(random, landHeight), gray = (a, b) => { const v = rnd(a, b); return [v, v, v]; };

  // マングローブ：根の先まで半径57.5より外に置く
  const near = place(30, 63.5, 86, (x, z, r, a, out) => apart(7.2, out)(x, z));
  for (const t of near) { const s = Math.min(rnd(.95, 1.4), (t.r-57.5)/4.1), v = rnd(.85, 1.08); t.s = [s, s*rnd(.95, 1.2), s]; t.y = Math.max(t.y, WATER-.5)+.05; t.tint = [v*rnd(.92, 1.08), v, v*.95]; }
  for (const part of [0, 1]) {
    const g = mangrove(T, random), list = near.filter((_, i) => i%2 === part);
    scatter(T, scene, g.leaf, leaf, list, pie(4)); scatter(T, scene, g.trunk, wood, list.map(t => ({...t, tint:null})), pie(4));
  }
  const back = place(90, 88, 130, (x, z, r, a, out) => apart(6, out)(x, z));
  for (const t of back) { const s = rnd(.8, 1.3), v = rnd(.72, .95); t.s = [s, s, s]; t.y = Math.max(t.y, WATER)-.4; t.tint = [v*.98, v, v*.9]; }
  scatter(T, scene, farTree(T, MANGROVE, 17).leaf, leaf, back, pie(4));
  const dead = place(9, 62.5, 80, (x, z, r, a, out) => apart(14, out)(x, z) && apart(4.5, near)(x, z));
  for (const t of dead) { const s = rnd(.8, 1.25); t.s = [s, s*rnd(.9, 1.2), s]; t.tint = gray(.9, 1.15); }
  scatter(T, scene, deadTree(T, random), wood, dead, pie(2));

  const rocks = [];
  for (const o of place(20, 59.5, 74, (x, z, r, a, out) => apart(6, out)(x, z) && apart(4, near)(x, z))) {
    const s = Math.min(rnd(.6, 1.7), (o.r-57.6)/1.4); if (s > .45) rocks.push({...o, y:Math.max(o.y, WATER-.3)-s*.15, s:[s*rnd(.9, 1.4), s*rnd(.6, .9), s*rnd(.9, 1.3)], tint:gray(.8, 1)});
  }
  scatter(T, scene, rockGeometry(T, random), rock, rocks, pie(2));

  // 水に半分しずんだ倒木
  const log = tubes(T, [{flat:Math.PI/2, sides:9, wrap:2, shade:() => [.95, 1, .8], points:[[0,.1,-4.3,.02],[0,.1,-4.25,.55],[.3,.2,-1.5,.6],[.1,.3,1.5,.52],[-.2,.6,4.2,.38],[-.2,.6,4.25,.02]]}]);
  scatter(T, scene, log, wood, [.9, 2.4, 3.4, 4.6, 5.9].map(a => ({x:Math.cos(a)*64.5, z:Math.sin(a)*64.5, y:WATER, turn:-a+.25, s:[1, 1, 1]})), () => 0);

  // ガマ：岸と浅い水は大きく、広場の中は小さくまばらに
  const reeds = place(lite ? 120 : 190, 58.8, 80, (x, z, r, a, out) => landHeight(x, z) > -1.35 && Math.sin(a*9+1)+Math.sin(a*4) > -.7 && apart(1.3, out)(x, z));
  for (const b of reeds) { const s = Math.min(rnd(.8, 1.5), (b.r-57.4)*.75); b.s = [s*.9, s*rnd(1, 1.35), s*.9]; b.y = Math.max(b.y, WATER-.2)+.15*s; }
  const small = place(30, 34, 56, (x, z, r, a, out) => mudAt(x, z) < .3 && apart(4, out)(x, z));
  for (const b of small) { const s = rnd(.26, .38); b.s = [s*.9, s*1.15, s*.9]; b.y += .06; }
  for (const b of [...reeds, ...small]) { const v = rnd(.62, .85); b.tint = [v*1.08, v, v*.78]; }
  scatter(T, scene, bushShape(T, REED), leaf, [...reeds, ...small], pie(4));

  const pads = place(lite ? 34 : 54, 62, 80, (x, z, r, a, out) => landHeight(x, z) < -.75 && apart(2.6, out)(x, z));
  for (const p of pads) { const s = rnd(.8, 1.5); p.y = WATER; p.s = [s, s, s]; p.tint = gray(.85, 1.15); }
  scatter(T, scene, lilyPads(T, random, (x, y) => [.95, .55+y*.9, .75+y*.5]), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), pads, pie(4));

  // 大きなきのこ：岸と島に
  const caps = place(16, 61, 78, (x, z, r, a, out) => landHeight(x, z) > -.5 && apart(6, out)(x, z) && apart(3, near)(x, z));
  for (const m of caps) { const s = Math.min(rnd(.6, 1.6), (m.r-57.6)/2.4), v = rnd(.9, 1.1); m.s = [s, s*rnd(.9, 1.2), s]; m.y -= .15; m.tint = random() < .35 ? [v*.5, v*1.9, v*1.15] : [v, v, v]; }
  scatter(T, scene, mushroomGroup(T), new T.MeshLambertMaterial({vertexColors:true, emissive:0x0c1412}), caps, pie(3));

  const grass = place(lite ? 2400 : 4600, 3, 61, (x, z, r) => {
    if (random() < 1.05*(r < 52 ? mudAt(x, z) : step(57, 60.5, r)*.8)) return false;
    return Math.sin(x*.29+z*.14+1)+Math.sin(z*.33-x*.17)+rnd(-1.4, 1.4) > -.2;
  });
  for (const o of grass) { const s = rnd(.7, 1.3)*(o.r > 49 ? 1.7 : 1), v = rnd(.8, 1.12); o.s = [s*.9, s*rnd(.9, 1.3), s*.9]; o.tint = [.2*v*rnd(.85, 1.25), .24*v, .06*v]; }
  return growGrass(T, scene, time, lite, grass);
}

const FOG = 0xa9b886;
export function buildStage({T, scene, lite = false}) {
  patchShaders(T);
  const time = {value:0}, random = seeded(9), tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-9.5, haze:[.48, .55, .36, .6]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[FOG, 34, 185], sky:0xeef2d2, ground:0x6d6f4c, fill:1.85, sun:0xfff0c0, power:2.1});
  scene.add(buildLand(T, natureMaterial(T, tex, 'land', LOOK), LAND), buildWater(T, sky, {level:WATER, height:landHeight, time, haze:FOG, thick:[45, 150], low:.24, uniforms:{weed:tex.grass}, define:'uniform sampler2D weed;', paint:BOG,
    steps:[56,57.5,59,60,61,62,63,64.2,65.6,67.2,69,71,73.5,76,79,82,86,90,95,101,108,118,135,165]}));
  const banks = lite ? 12 : 20, mist = Array.from({length:banks}, (_, i) => ({a:i/banks*Math.PI*2+random()*.2, r:66+random()*24, y:1.1, w:9+i*7%6, h:2.3})); // 水の上の低い霧
  const count = lite ? 45 : 95, dots = floating(T, random, time, count, [.75, 1, .72]);
  scene.add(mistBanks(T, mist, time, {color:0xc9d3a8, alpha:.38, sway:.09}), dots);
  return stageOf({height:(x, z) => Math.max(landHeight(x, z), WATER), time, tufts:plants(T, scene, tex, time, lite), quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
