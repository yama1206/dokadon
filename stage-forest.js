// ===== ステージ2「緑風の森林」の景色：苔むした巨木に囲まれた、木もれ日の広場 =====
// 仕組みは stage-kit.js。ここは森の形と、置く物を決める。
// 遠景は img/3d/stages/forest/far.webp を置き換えるだけで替わる。石と崖の絵は草原と同じ物を使う。
import {apart, buildLand, buildSky, bushShape, cards, farTree, foliageMaterial, growGrass, lightUp, loadTextures, merge, mix, natureMaterial, patchShaders, pie, placer,
  rockGeometry, scatter, seeded, stageOf, steepness, step, treePicture, tubes} from './stage-kit.js?v=0.80.0';

const DIR = './img/3d/stages/forest/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
const PICTURES = {grass:[DIR+'grass.webp', 0x4f7f33], dirt:[DIR+'dirt.webp', 0x5d4530], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x6b4c34]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
const LEAVES = [0, 0, 1.29], FERN = [1, 0, 1.127], VINE = [0, 1, 1.023], GIANT = [1, 1, .913];

// ---------- 地形：苔の土手と、ところどころの低い岩の段。半径57より内側は0 ----------
const edgeAt = a => 60.4+1.5*Math.sin(3*a+2)+.9*Math.sin(8*a)+.4*Math.sin(21*a);
const ledgeAt = a => step(.35, .75, Math.sin(3*a+.5)+.35*Math.sin(7*a+1));
export function landHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 57) return 0;
  const a = Math.atan2(z, x), out = r-edgeAt(a);
  if (out <= 0) return 0;
  const bank = 1.5*step(0, 4, out)*(.65+.35*Math.sin(5*a)), ledge = (3.6+.9*Math.sin(11*a))*step(0, 1.5, out+.4*Math.sin(a*37));
  return mix(bank, ledge, ledgeAt(a))+4.5*step(4, 34, out)+1.1*Math.sin(x*.13+1)*Math.sin(z*.15)*step(4, 14, out)-30*step(135, 195, r);
}
const PATCHES = [[0,0,12],[15,13,7],[26,24,6],[-17,-12,7],[-30,-20,6],[12,-27,7],[-12,28,7],[36,-9,6]];
function dirtAt(x, z) {
  const n = 2.6*Math.sin(x*.42+z*.17)+2.1*Math.sin(z*.51-x*.23+1)+1.2*Math.sin(x*.93+z*.8);
  let d = 0;
  for (const [px, pz, r] of PATCHES) d = Math.max(d, 1-step(r-4, r+4, Math.hypot(x-px, z-pz)+n));
  return d;
}
const LAND = {height:landHeight, edge:edgeAt, foot:() => 1, dirt:(x, z, r) => r < 48 ? dirtAt(x, z) : 0,
  stone:(x, z, r) => r > 26 && r < 57 ? .8*step(.9, 1, Math.sin(x*.19+2)*Math.sin(z*.23+1)+.12*Math.sin(x*1.1+z*.7)) : 0,
  outer:[0,.4,.8,1.2,1.6,2.2,3,4,5.5,7.5,10,13,17,21,26,32,40,52,66,82,100,120,140]};
// 土と岩は苔の色に寄せ、地面に木もれ日のまだらを付ける
const LOOK = {name:'forest', grass:'vec3(1.12,1.,1.5)', dirt:1.75, dirtSize:.42, wall:'vec3(1.5,1.65,1.1)', rock:'vec3(1.5,1.6,1.15)', moss:[.3, .62],
  land:`vec2 q=p*.34;float leaf=sin(q.x+sin(q.y*.8)*1.3)*sin(q.y*1.1+sin(q.x*.9)*1.5)+.5*sin(p.x*1.3+sin(p.y*.9))*sin(p.y*1.15+1.);
        base*=mix(vec3(.74,.84,.82),vec3(1.34,1.3,1.02),smoothstep(-.05,.6,leaf));`};

// ---------- 木 ----------
function giantTree(T, random) { // 巨木：太い幹、地面をはう根、高い所の葉、たれ下がるつた
  const set = cards(T), shade = y => { const v = mix(1.15, .72, step(7, 20, y)), moss = .25+.75*(1-step(1, 9, y)); return [v*mix(.95, .62, moss), v*mix(.98, 1.12, moss), v*mix(.9, .62, moss)]; }, bend = random()*.8-.4;
  const wood = [{root:true, sides:11, wrap:3, tall:.15, shade, points:[[0,-.5,0,2.1],[0,.7,0,1.65],[0,2.4,0,1.35],[bend*.5,8,0,1.12],[bend,15,bend*.4,.92],[bend*.6,22,0,.5],[0,27,0,.12]]}];
  for (let i = 0; i < 7; i++) {
    const a = i*.9+random()*.5, c = Math.cos(a), s = Math.sin(a), far = 3.1+random()*1.1, turn = random()*.8-.4, tx = -s*turn, tz = c*turn;
    wood.push({flat:a, sides:6, wrap:1, shade:() => [.62, 1.08, .6], points:[[c*.7,2,s*.7,.75],[c*1.6,1,s*1.6,.55],[c*2.5+tx*.5,.35,s*2.5+tz*.5,.4],[c*far+tx,-.15,s*far+tz,.2]]});
  }
  const heart = [0, 19, 0], light = (x, y, z) => .58+.5*step(13, 27, y)+.14*step(2, 8, Math.hypot(x, z));
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    const a = Math.atan2(z, x)+(i ? (i%2 ? 1 : -1)*(.75+random()*.4) : random()*.4-.2), tilt = (y-19)*.03+random()*.24-.12, flip = random() < .5 ? -1 : 1, h = size/LEAVES[2];
    const out = [Math.cos(a), 0, Math.sin(a)], up = [-out[0]*Math.sin(tilt)*h, Math.cos(tilt)*h, -out[2]*Math.sin(tilt)*h];
    set.add(LEAVES, [x-up[0]*.5, y-up[1]*.5, z-up[2]*.5], [-out[2]*size*flip, 0, out[0]*size*flip], up, heart, light);
  } };
  for (let i = 0; i < 6; i++) {
    const a = i*1.047+random()*.5, far = 5.5+random()*2.4, y = 14.5+random()*3.5, c = Math.cos(a), s = Math.sin(a);
    wood.push({sides:5, tall:.15, shade:() => .72, points:[[bend,10.5+i*.6,0,.5],[c*far*.5,13+i*.3,s*far*.5,.34],[c*far,y,s*far,.1]]});
    clump(c*far, y+.6, s*far, 7+random()*1.6, 3);
    if (i%2) { const w = 3.4+random()*1.4, h = 4.6+random()*1.8, t = a+.5; set.add(VINE, [c*far*.8, y-h, s*far*.8], [-Math.sin(t)*w, 0, Math.cos(t)*w], [0, h, 0], [0, y, 0], () => .85); }
  }
  for (let i = 0; i < 5; i++) { const a = i*1.257+.5+random()*.4, far = 3.6+random()*1.4; clump(Math.cos(a)*far, 20.5+random()*2.2, Math.sin(a)*far, 7+random()*1.4, 3); }
  clump(.1, 25, .1, 7, 4);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
function mushroomShape(T) { // 根もとのきのこ：3本ひと組
  const parts = [], cap = y => { const v = y > .06 ? 1 : .8; return [v, v*.52, v*.3]; };
  for (const [x, z, s] of [[0, 0, 1], [.34, .12, .68], [-.2, .3, .5]]) {
    parts.push([new T.CylinderGeometry(.06*s, .09*s, .42*s, 7, 1, true).translate(x, .21*s, z), () => [.95, .88, .7]]);
    parts.push([new T.SphereGeometry(.26*s, 12, 5, 0, 6.2832, 0, 1.5).scale(1, .72, 1).translate(x, .36*s, z), (px, y) => cap((y-.36*s)/s)]);
    parts.push([new T.CircleGeometry(.258*s, 12).rotateX(Math.PI/2).translate(x, .375*s, z), () => [.8, .68, .5]]);
  }
  return merge(T, parts);
}

// ---------- 光 ----------
function sunbeams(T, random, time) { // 木もれ日の光の柱。広場の真ん中には置かない
  const pos = [], side = [], index = [];
  for (let i = 0; i < 13; i++) {
    const a = i/13*Math.PI*2+random()*.3, r = 40+random()*21, x = Math.cos(a)*r, z = Math.sin(a)*r, w = 1.3+random()*2;
    for (const [u, v] of [[-1,0],[1,0],[-1,1],[1,1]]) { pos.push(x+v*13, v*24-.5, z+v*7); side.push(u, v, w, i); }
    index.push(i*4, i*4+1, i*4+2, i*4+1, i*4+3, i*4+2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('side', new T.Float32BufferAttribute(side, 4)); g.setIndex(index);
  const beams = new T.Mesh(g, new T.ShaderMaterial({transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending, fog:false, uniforms:{time},
    vertexShader:`attribute vec4 side;uniform float time;varying vec3 vB;
      void main(){vec3 axis=normalize(vec3(13.,24.,7.)),see=cameraPosition-position;
        vec3 p=position+normalize(cross(axis,see))*side.x*side.z*(1.+side.y*.35);
        float near=smoothstep(9.,24.,length(see.xz));
        vB=vec3(side.xy,near*(.75+.25*sin(time*.5+side.w*2.3)));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 vB;void main(){float e=1.-abs(vB.x);
        gl_FragColor=vec4(1.,.95,.68,e*e*(3.-2.*e)*smoothstep(0.,.12,vB.y)*(1.-smoothstep(.45,1.,vB.y))*.34*vB.z);
        #include <colorspace_fragment>
      }`}));
  beams.frustumCulled = false; beams.renderOrder = 3;
  return beams;
}
function pollen(T, random, time, count) { // ただよう光の粒。カメラのまわりだけに出す
  const pos = []; for (let i = 0; i < count; i++) pos.push(random()*36, random()*7, random()*36);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const dots = new T.Points(g, new T.ShaderMaterial({transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false, uniforms:{time},
    vertexShader:`uniform float time;varying float vA;
      void main(){vec3 p=position;p.x+=time*.35+sin(time*.6+position.z)*.6;p.z+=time*.2+cos(time*.5+position.x)*.6;p.y=.3+mod(p.y+time*.12,7.);
        p.xz=mod(p.xz-cameraPosition.xz,36.)-18.+cameraPosition.xz;vec4 v=viewMatrix*vec4(p,1.);
        vA=(.5+.5*sin(time*1.3+position.x*9.))*smoothstep(18.,11.,-v.z)*smoothstep(1.5,4.,-v.z);
        gl_PointSize=clamp(60./max(-v.z,.1),2.,9.);gl_Position=projectionMatrix*v;}`,
    fragmentShader:`varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.95,1.,.6,(1.-smoothstep(.2,1.,d))*vA*.7);
        #include <colorspace_fragment>
      }`}));
  dots.frustumCulled = false; dots.renderOrder = 3;
  return dots;
}

// ---------- 置く ----------
function plants(T, scene, tex, time, lite) {
  const random = seeded(20261218), rnd = (a, b) => a+random()*(b-a), leaf = foliageMaterial(T), rock = natureMaterial(T, tex, 'rock', LOOK);
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0xe8dcc4, map:tex.bark.value});
  tex.bark.ready = image => { wood.map = image; }; treePicture(T, [leaf], DIR+'trees.webp');
  const slope = (x, z) => steepness(landHeight, x, z), place = placer(random, landHeight);

  // 巨木：根の先まで半径57.5より外に置く
  const giants = place(30, 64.5, 84, (x, z, r, a, out) => apart(8.2, out)(x, z));
  for (const t of giants) { const s = Math.min(rnd(.9, 1.35), (t.r-57.5)/4.9), v = rnd(.9, 1.1); t.s = [s, s*rnd(.92, 1.12), s]; t.y -= .25; t.tint = [v*rnd(.9, 1.06), v, v*.92]; }
  for (const part of [0, 1]) {
    const g = giantTree(T, random), list = giants.filter((_, i) => i%2 === part);
    scatter(T, scene, g.leaf, leaf, list, pie(4)); scatter(T, scene, g.trunk, wood, list.map(t => ({...t, tint:null})), pie(4));
  }
  const back = place(90, 86, 135, (x, z, r, a, out) => apart(6, out)(x, z));
  for (const t of back) { const s = rnd(.85, 1.35), v = rnd(.8, 1); t.s = [s, s, s]; t.y -= .6; t.tint = [v*.92, v, v*.95]; }
  scatter(T, scene, farTree(T, GIANT, 23).leaf, leaf, back, pie(4));

  // 岩：苔をかぶせる
  const rocks = [];
  for (const o of place(34, 59.5, 76, (x, z, r, a, out) => apart(4, out)(x, z) && apart(4.5, giants)(x, z))) {
    const s = Math.min(rnd(.7, 2.3), (o.r-57.6)/1.4); if (s > .45) rocks.push({...o, y:o.y-s*.2, s:[s*rnd(.9, 1.35), s*rnd(.7, 1), s*rnd(.9, 1.25)], tint:Array(3).fill(rnd(.88, 1.08))});
  }
  scatter(T, scene, rockGeometry(T, random), rock, rocks, pie(4));

  // 倒れた木：広場のふちにそって寝かせる
  const log = tubes(T, [{flat:Math.PI/2, sides:10, wrap:2, shade:() => 1, points:[[0,.6,-4.5,.02],[0,.6,-4.45,.72],[0,.62,-1.5,.78],[0,.58,1.5,.72],[0,.6,4.4,.62],[0,.6,4.45,.02]]}]);
  const logs = [.4, 2.1, 3.7, 5.3].map(a => ({x:Math.cos(a)*61, z:Math.sin(a)*61, y:landHeight(Math.cos(a)*61, Math.sin(a)*61)-.1, turn:-a+.12, s:[1, 1, 1]}));
  scatter(T, scene, log, wood, logs, () => 0);

  // シダ：ふちは大きく、広場の中は小さくまばらに
  const ferns = place(lite ? 110 : 170, 58.6, 84, (x, z, r, a, out) => slope(x, z) < 1 && apart(1.7, out)(x, z));
  for (const b of ferns) { const s = Math.min(rnd(.7, 1.7), (b.r-57.4)*.75); b.s = [s*1.2, s, s*1.2]; }
  const small = place(38, 30, 56, (x, z, r, a, out) => dirtAt(x, z) < .2 && apart(3, out)(x, z));
  for (const b of small) { const s = rnd(.26, .42); b.s = [s*1.2, s, s*1.2]; }
  for (const b of [...ferns, ...small]) { const v = rnd(.5, .74); b.tint = [v*.9, v*1.08, v*.72]; }
  scatter(T, scene, bushShape(T, FERN), leaf, [...ferns, ...small], pie(4));

  // きのこ：巨木の根もとと、ふちのあちこち
  const caps = place(46, 58, 72, (x, z, r, a, out) => slope(x, z) < .6 && apart(2, out)(x, z));
  for (const m of caps) { const s = rnd(.7, 1.7), v = rnd(.85, 1.1); m.s = [s, s*rnd(.9, 1.3), s]; m.y -= .03; m.tint = random() < .3 ? [v*.75, v*1.25, v*2] : [v, v, v]; }
  scatter(T, scene, mushroomShape(T), new T.MeshLambertMaterial({vertexColors:true}), caps, pie(4));

  const grass = place(lite ? 2800 : 5200, 3, 66, (x, z) => {
    if (random() < .95*dirtAt(x, z)) return false;
    return Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.3;
  });
  for (const o of grass) { const s = rnd(.7, 1.25)*(o.r > 49 ? 1.6 : 1), v = rnd(.8, 1.12); o.s = [s, s*rnd(.8, 1.15), s]; o.tint = [.15*v*rnd(.85, 1.4), .28*v, .06*v]; }
  return growGrass(T, scene, time, lite, grass);
}

export function buildStage({T, scene, lite = false}) {
  patchShaders(T);
  const time = {value:0}, random = seeded(5), tex = loadTextures(T, PICTURES), sky = buildSky(T, {file:DIR+'far.webp', repeat:2, bottom:-8.5, haze:[.36, .56, .42, .55]});
  scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {fog:[0x8fbd9c, 38, 210], sky:0xe2f7e4, ground:0x6f8a52, fill:1.85, sun:0xffefc4, power:2.5});
  scene.add(buildLand(T, natureMaterial(T, tex, 'land', LOOK), LAND));
  const count = lite ? 50 : 110, dots = pollen(T, random, time, count);
  scene.add(sunbeams(T, random, time), dots);
  return stageOf({height:landHeight, time, tufts:plants(T, scene, tex, time, lite), quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
