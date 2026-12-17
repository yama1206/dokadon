// ===== ステージ4「蒼流の水辺」の景色：青くすんだ湖と滝に囲まれた、草と砂の岸辺 =====
// 仕組みは stage-kit.js。ここは湖の形と、置く物を決める。水は広場の外だけ。
// 遠景は img/3d/stages/shore/far.webp を置き換えるだけで替わる（水面にも映る）。石・崖・樹皮の絵は草原と同じ物を使う。
import {apart, buildLand, buildSky, buildWater, bushShape, cards, farTree, floating, foliageMaterial, growGrass, lightUp, lilyPads, loadTextures, mistBanks, mix, natureMaterial, patchShaders, pie, placer,
  rockGeometry, scatter, seeded, stageOf, steepness, step, treePicture, tubes} from './stage-kit.js?v=0.94.0';

const DIR = './img/3d/stages/shore/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
const PICTURES = {grass:[DIR+'grass.webp', 0x6fa544], dirt:[DIR+'dirt.webp', 0xd9c5a0], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[SHARED+'bark.webp', 0x77634c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
const WILLOW = [0, 0, 1.107], IRIS = [1, 0, 1.089], IVY = [0, 1, 0.843], TREE = [1, 1, 1.058];

// ---------- 地形：砂の岸の先は遠浅の湖。3か所に滝の落ちる崖。半径57より内側は0 ----------
const WATER = -.24, FALLS = [[1.4, 9], [3.5, 6], [5.25, 7]]; // 滝の向きと幅
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a-b), Math.cos(a-b)));
const edgeAt = a => 60.2+.8*Math.sin(5*a)+.35*Math.sin(17*a)+7*step(.45, .95, Math.sin(4*a+2.6)); // 岸がはり出す所に木を置く
const cliffAt = a => 85+1.8*Math.sin(5*a+1)+.9*Math.sin(13*a);
const cliffy = a => Math.max(1-step(.62, .8, angle(a, 1.4)), 1-step(.42, .58, angle(a, 3.5)), 1-step(.45, .62, angle(a, 5.25)));
const cliffTop = a => { let cut = 0; for (const [at, w] of FALLS) cut = Math.max(cut, 1-step(w*.5, w*.5+2, angle(a, at)*86)); return 16.5+2.2*Math.sin(4*a)+1.2*Math.sin(11*a+1)-1.6*cut; };
const isles = (x, z) => .55*Math.sin(x*.083+.6)*Math.sin(z*.077+1.9)+.3*Math.sin(x*.17-z*.1+1)+.2*Math.sin(z*.24+x*.06);
export function landHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 57) return 0;
  const a = Math.atan2(z, x), out = r-edgeAt(a);
  if (out <= 0) return 0;
  const isle = step(.42, .72, isles(x, z))*step(6, 16, out)*(1-step(112, 130, r))*(r < 100 ? step(.2, .32, Math.min(...FALLS.map(([at]) => angle(a, at)))) : 1); // 滝の前には小島を置かない
  const bed = mix(-2.3*step(0, 10, out), 1.2, isle), over = r-cliffAt(a), rock = cliffy(a);
  return mix(bed, cliffTop(a)+2.5*step(6, 40, over), rock*step(0, 2.4, over))-34*step(135, 190, r);
}
const PATCHES = [[0,0,9],[18,12,7],[31,27,7],[-19,-14,8],[-34,-22,7],[12,-29,8],[-14,30,8],[38,-11,7],[-38,10,7]];
function sandAt(x, z) {
  const n = 2.6*Math.sin(x*.38+z*.16+2)+2*Math.sin(z*.45-x*.2)+1.2*Math.sin(x*.95+z*.75);
  let d = 0;
  for (const [px, pz, r] of PATCHES) d = Math.max(d, 1-step(r-4, r+4, Math.hypot(x-px, z-pz)+n));
  return d;
}
const beach = (x, z, r) => step(-7.5, -2.5, r-edgeAt(Math.atan2(z, x))+1.6*Math.sin(x*.33)*Math.sin(z*.31)); // 岸の砂
const LAND = {height:landHeight, edge:a => edgeAt(a), foot:() => 0,
  dirt:(x, z, r) => Math.max(r < 52 ? sandAt(x, z) : 0, beach(x, z, r)*(1-step(.1, .7, landHeight(x, z)))),
  stone:() => 0, outer:[0,.5,1,1.7,2.5,3.5,4.6,6,7.5,9,11,13,15,16.5,18,19.5,21,22,23,24,25,26,27,28,29.5,31.5,34,38,43,50,58,68,82,100,130]};
// 砂は明るく。水ぎわの砂はぬれて濃くなる
const LOOK = {name:'shore', grass:'vec3(.92,.94,1.08)', dirt:.98, dirtSize:.3, wall:'vec3(1.9,1.9,1.75)', rock:'vec3(1.9,1.9,1.8)', moss:[.72, .92],
  land:`base*=mix(vec3(1.),vec3(.66,.68,.70),(1.-smoothstep(-.2,-.03,vSP.y))*step(57.,length(p)));
        base*=mix(vec3(.90,.94,.96),vec3(1.08,1.06,1.),smoothstep(-.7,.8,sin(p.x*.16+sin(p.y*.12)*1.5)+sin(p.y*.2)));`};

// ---------- 滝 ----------
function waterfalls(T, time) { // 崖の上から落ちる水の幕。白いすじが流れ落ちる
  const pos = [], flow = [], index = [], COLS = 10;
  FALLS.forEach(([a, width], n) => {
    const r = cliffAt(a), top = cliffTop(a)+.3, base = pos.length/3, c = Math.cos(a), s = Math.sin(a);
    const path = [[6, top+.15, 0], [2.2, top, 4], [.6, top-.7, 6], [-.5, top-3, 8.5], [-1, top*.5, top*.5+6], [-1.4, WATER-.1, top+6]];
    path.forEach(([back, y, along], k) => { for (let i = 0; i <= COLS; i++) {
      const u = i/COLS*2-1, w = width*.5*(k < 2 ? .85 : .85+.3*(top-y)/top), d = r+back-.7*(1-u*u)*(k > 1 ? 1 : 0);
      pos.push(c*d-s*u*w, y, s*d+c*u*w); flow.push(u, along, n, width*.5);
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
// すんだ湖の色：浅い所は砂がすける空色、深い所は青。岸の波、光のきらめき、滝つぼの泡
const LAKE = `
  float f=.05+.75*pow(1.-clamp(-see.y,0.,1.),3.2);
  vec3 col=mix(vec3(.10,.50,.50),vec3(.008,.13,.25),smoothstep(.1,1.9,vD));
  float net=abs(sin(p.x*1.1+sin(p.y*.9+time*.6)*1.5)+sin(p.y*1.3+sin(p.x*.8-time*.5)*1.5));
  col+=vec3(.10,.20,.17)*(1.-smoothstep(0.,.35,net))*(1.-smoothstep(.3,1.5,vD))*calm;
  col=mix(col,back,f);
  float glint=sin(p.x*2.7+p.y*1.1+time*1.7)*sin(p.y*3.1-p.x*1.4-time*1.3)*sin(p.x*.7-p.y*.9+time*.4);
  col+=vec3(.9,.95,1.)*smoothstep(.72,.95,glint)*.55*(1.-smoothstep(30.,120.,dist));
  float wash=sin(vD*21.+time*1.1+sin(p.x*.6+p.y*.4)*1.6),foam=smoothstep(.55,.95,wash)*(1.-smoothstep(.05,.34,vD))*.75;
  for(int i=0;i<3;i++){float q=length(p-falls[i].xy),wide=falls[i].z;
    foam=max(foam,(1.-smoothstep(wide*.45,wide*1.15,q+1.6*sin(p.x*1.9+time*2.)*sin(p.y*1.7-time*1.6)))*.9);
    foam=max(foam,smoothstep(.75,1.,sin(q*1.5-time*3.))*(1.-smoothstep(wide*.8,wide*2.4,q))*.45);}
  col=mix(col,vec3(.90,.97,1.),foam);
  float alpha=max(mix(.28,.97,smoothstep(0.,1.5,vD))*smoothstep(0.,.05,vD),foam);`;

// ---------- 木 ----------
function willow(T, random) { // 柳：太い幹と、たれ下がる長い枝
  const set = cards(T), lean = random()*1.6-.8, wood = [], bark = y => mix(1.05, .72, step(3, 8, y));
  wood.push({root:true, sides:9, wrap:2, shade:bark, points:[[0,-.5,0,.95],[0,.7,0,.74],[lean*.4,2.4,.1,.6],[lean,4.6,.2,.5],[lean*1.3,7,0,.3],[lean*1.3,9,0,.08]]});
  const heart = [lean, 6, 0], light = (x, y, z) => .55+.5*step(1.5, 9.5, y)+.12*step(1.5, 5, Math.hypot(x, z));
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    const a = Math.atan2(z, x-lean)+(i ? (i%2 ? 1 : -1)*(.8+random()*.4) : random()*.4-.2), flip = random() < .5 ? -1 : 1, h = size/WILLOW[2];
    set.add(WILLOW, [x, y-h*.62, z], [-Math.sin(a)*size*flip, 0, Math.cos(a)*size*flip], [-Math.cos(a)*h*.08, h, -Math.sin(a)*h*.08], heart, light);
  } };
  for (let i = 0; i < 6; i++) {
    const a = i*1.047+random()*.5, far = 2.5+random()*1.1, y = 6.8+random()*1.2, c = Math.cos(a), s = Math.sin(a);
    wood.push({sides:5, shade:() => .75, points:[[lean,4+i*.35,.2,.3],[lean+c*far*.5,5.8,s*far*.5,.2],[lean+c*far,y,s*far,.06]]});
    clump(lean+c*far, y+.3, s*far, 4.4+random()*1.1, 2);
  }
  clump(lean*1.3+.1, 9, .1, 5.4, 4);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
function ivyCurtain(T) { // 崖にたれるつた（広場を向く2枚）
  const set = cards(T), w = 5, h = w/IVY[2];
  set.add(IVY, [0, -h, 0], [0, 0, w], [0, h, 0], [6, -h*.5, 0], (x, y) => .8+.3*step(-h, 0, y));
  set.add(IVY, [-.35, -h*.75, 1.6], [0, 0, w*.7], [.1, h*.7, 0], [6, -h*.5, 0], () => .95);
  return set.done();
}

// ---------- 置く ----------
function plants(T, scene, tex, time, lite) {
  const random = seeded(20261220), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK);
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xf4e2cc, map:tex.bark.value});
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const slope = (x, z) => steepness(landHeight, x, z), place = placer(random, landHeight), gray = (a, b) => { const v = rnd(a, b); return [v, v, v]; };

  // 柳：はり出した岸と小島に。枝の先まで広場の外に置く
  const near = place(20, 62.5, 100, (x, z, r, a, out) => landHeight(x, z) > -.05 && landHeight(x, z) < 2 && FALLS.every(([at]) => angle(a, at) > .17) && apart(6.5, out)(x, z));
  for (const t of near) { const s = Math.min(rnd(.95, 1.45), (t.r-56.5)/5.4), v = rnd(.9, 1.12); t.s = [s, s*rnd(.95, 1.15), s]; t.y -= .1; t.tint = [v*rnd(.9, 1.06), v, v*.95]; }
  for (const part of [0, 1]) {
    const g = willow(T, random), list = near.filter((_, i) => i%2 === part);
    if (!list.length) continue;
    scatter(T, scene, g.leaf, leaf, list, pie(3)); scatter(T, scene, g.trunk, wood, list.map(t => ({...t, tint:null})), pie(3));
  }
  const high = place(64, 89, 126, (x, z, r, a, out) => landHeight(x, z) > 9 && slope(x, z) < 1.2 && FALLS.every(([at, w]) => angle(a, at)*r > w*.8) && apart(4.6, out)(x, z));
  for (const t of high) { const s = rnd(.7, 1.2), v = rnd(.74, .98); t.s = [s, s, s]; t.y -= .5; t.tint = [v*.88, v, v*.98]; }
  scatter(T, scene, farTree(T, TREE, 12).leaf, leaf, high, pie(4));

  const ivy = [];
  for (let i = 0; i < 120; i++) { const a = random()*6.28, s = rnd(.7, 1.3); if (cliffy(a) > .95 && FALLS.every(([at, w]) => angle(a, at)*85 > w*.75+2) && ivy.every(o => angle(o.a, a) > .045)) ivy.push({a, x:Math.cos(a)*(cliffAt(a)+.45), z:Math.sin(a)*(cliffAt(a)+.45), y:cliffTop(a)*rnd(.72, 1.02), turn:-a, s:[1, s, s], tint:gray(.75, 1)}); }
  scatter(T, scene, ivyCurtain(T), leaf, ivy, pie(3));

  // 岩：岸と浅せ、崖の足元と滝つぼ
  const rocks = [];
  for (const o of place(34, 59.5, 80, (x, z, r, a, out) => landHeight(x, z) > -1.6 && apart(4.5, out)(x, z) && apart(3, near)(x, z))) {
    const s = Math.min(rnd(.45, 1.7), (o.r-57.6)/1.4); if (s > .4) rocks.push({...o, y:Math.max(o.y, WATER-.35)-s*.1, s:[s*rnd(.9, 1.4), s*rnd(.55, .9), s*rnd(.9, 1.3)], tint:gray(.95, 1.2)});
  }
  for (let i = 0; i < 46; i++) { const a = i/46*6.28+rnd(0, .1), s = rnd(1.4, 3.4), r = cliffAt(a)-rnd(.2, 1.6); if (cliffy(a) > .5 && FALLS.every(([at, w]) => angle(a, at)*85 > w*.5+1)) rocks.push({x:Math.cos(a)*r, z:Math.sin(a)*r, y:WATER, turn:rnd(0, 6), s:[s*rnd(.9, 1.3), s*rnd(.7, 1.2), s], tint:gray(.85, 1.1)}); }
  for (const [at, w] of FALLS) for (const side of [-1, 1]) { const a = at+side*(w*.5+1.6)/84, r = cliffAt(at)-2, s = rnd(1.6, 2.2); rocks.push({x:Math.cos(a)*r, z:Math.sin(a)*r, y:WATER, turn:rnd(0, 6), s:[s, s*1.1, s], tint:gray(.9, 1.05)}); }
  scatter(T, scene, rockGeometry(T, random), rock, rocks, pie(4));

  // アヤメ：水ぎわは大きく、広場の中は小さくまばらに
  const iris = place(lite ? 90 : 140, 58.8, 84, (x, z, r, a, out) => landHeight(x, z) > -.75 && landHeight(x, z) < 2 && Math.sin(a*11)+Math.sin(a*5+1) > -.5 && apart(1.4, out)(x, z));
  for (const b of iris) { const s = Math.min(rnd(.5, 1), (b.r-57.4)*.6); b.s = [s, s*rnd(.95, 1.25), s]; b.y = Math.max(b.y, WATER-.15)+.1*s; }
  const small = place(34, 30, 56, (x, z, r, a, out) => sandAt(x, z) < .2 && beach(x, z, r) < .4 && apart(3.5, out)(x, z));
  for (const b of small) { const s = rnd(.26, .4); b.s = [s, s, s]; b.y += .04; }
  for (const b of [...iris, ...small]) { const v = rnd(.8, 1.02); b.tint = [v, v, v*1.05]; }
  scatter(T, scene, bushShape(T, IRIS), leaf, [...iris, ...small], pie(4));

  const pads = place(lite ? 22 : 34, 63, 82, (x, z, r, a, out) => landHeight(x, z) < -.9 && landHeight(x, z) > -2.35 && FALLS.every(([at]) => angle(a, at) > .28) && apart(3, out)(x, z));
  for (const p of pads) { const s = rnd(.8, 1.4); p.y = WATER; p.s = [s, s, s]; p.tint = gray(.95, 1.2); }
  scatter(T, scene, lilyPads(T, random, (x, y) => [.75+y*.7, .85+y*.5, 1.1]), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), pads, pie(3));

  const grass = place(lite ? 2800 : 5200, 3, 64, (x, z, r) => {
    if (random() < 1.05*Math.max(sandAt(x, z), beach(x, z, r))) return false;
    return Math.sin(x*.3+z*.13+2)+Math.sin(z*.35-x*.16)+rnd(-1.4, 1.4) > -.3;
  });
  for (const o of grass) { const s = rnd(.7, 1.25)*(o.r > 48 ? 1.5 : 1), v = rnd(.85, 1.15); o.s = [s, s*rnd(.85, 1.2), s]; o.tint = [.21*v*rnd(.85, 1.25), .42*v, .1*v]; }
  return growGrass(T, scene, time, lite, grass);
}

const FOG = 0xa4cfe0;
export function buildStage({T, scene, lite = false}) {
  patchShaders(T);
  const time = {value:0}, random = seeded(11), tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-13, haze:[.40, .64, .75, .45]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[FOG, 60, 330], sky:0xe4f4ff, ground:0x8f9a78, fill:1.8, sun:0xfff3d6, power:2.7});
  scene.add(buildLand(T, natureMaterial(T, tex, 'land', LOOK), LAND));
  const falls = {value:FALLS.map(([a, w]) => new T.Vector3(Math.cos(a)*(cliffAt(a)-2), Math.sin(a)*(cliffAt(a)-2), w))};
  scene.add(buildWater(T, sky, {level:WATER, height:landHeight, time, haze:FOG, thick:[90, 380], low:.36, uniforms:{falls}, define:'uniform vec3 falls[3];', paint:LAKE,
    steps:[56,57.5,59,60,61,62,63,64.2,65.6,67.2,69,71,73.5,76,79,81,83,85,87,90,95,101,108,118,135,170,230,320,460]}));
  const mist = FALLS.flatMap(([a, w]) => Array.from({length:5}, (_, i) => ({a:a+(i-2)*w*.0032, r:cliffAt(a)-2.6-(i%2)*1.6, y:1+(i%3)*.9, w:w*.42+(i%2), h:2.6+(i%3)*.7})));
  const count = lite ? 40 : 85, dots = floating(T, random, time, count, [.85, .97, 1]);
  scene.add(waterfalls(T, time), mistBanks(T, mist, time, {color:0xf0faff, alpha:.6, sway:.006}), dots);
  return stageOf({height:(x, z) => Math.max(landHeight(x, z), WATER), time, tufts:plants(T, scene, tex, time, lite), quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
