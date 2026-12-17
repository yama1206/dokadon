// ===== ステージ2「緑風の森林」の巨木・きのこ・光と絵（field-forest.js が使う） =====
// 遠景は img/3d/stages/forest/far.webp を置き換えるだけで替わる。石と崖の絵は草原と同じ物を使う。
import {cards, merge, mix, step, tubes} from './stage-kit.js?v=0.101.0';

export const DIR = './img/3d/stages/forest/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
export const PICTURES = {grass:[DIR+'grass.webp', 0x4f7f33], dirt:[DIR+'dirt.webp', 0x5d4530], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x6b4c34]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
export const LEAVES = [0, 0, 1.29], FERN = [1, 0, 1.127], VINE = [0, 1, 1.023], GIANT = [1, 1, .913];

// 土と岩は苔の色に寄せ、地面に木もれ日のまだらを付ける
export const LOOK = {name:'forest', grass:'vec3(1.12,1.,1.5)', dirt:1.75, dirtSize:.42, wall:'vec3(1.5,1.65,1.1)', rock:'vec3(1.5,1.6,1.15)', moss:[.3, .62],
  land:`vec2 q=p*.34;float leaf=sin(q.x+sin(q.y*.8)*1.3)*sin(q.y*1.1+sin(q.x*.9)*1.5)+.5*sin(p.x*1.3+sin(p.y*.9))*sin(p.y*1.15+1.);
        base*=mix(vec3(.74,.84,.82),vec3(1.34,1.3,1.02),smoothstep(-.05,.6,leaf));`};

// ---------- 木 ----------
export function giantTree(T, random) { // 巨木：太い幹、地面をはう根、高い所の葉、たれ下がるつた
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
export function mushroomShape(T) { // 根もとのきのこ：3本ひと組
  const parts = [], cap = y => { const v = y > .06 ? 1 : .8; return [v, v*.52, v*.3]; };
  for (const [x, z, s] of [[0, 0, 1], [.34, .12, .68], [-.2, .3, .5]]) {
    parts.push([new T.CylinderGeometry(.06*s, .09*s, .42*s, 7, 1, true).translate(x, .21*s, z), () => [.95, .88, .7]]);
    parts.push([new T.SphereGeometry(.26*s, 12, 5, 0, 6.2832, 0, 1.5).scale(1, .72, 1).translate(x, .36*s, z), (px, y) => cap((y-.36*s)/s)]);
    parts.push([new T.CircleGeometry(.258*s, 12).rotateX(Math.PI/2).translate(x, .375*s, z), () => [.8, .68, .5]]);
  }
  return merge(T, parts);
}

export const logShape = T => tubes(T, [{flat:Math.PI/2, sides:10, wrap:2, shade:() => 1, points:[[0,.6,-4.5,.02],[0,.6,-4.45,.72],[0,.62,-1.5,.78],[0,.58,1.5,.72],[0,.6,4.4,.62],[0,.6,4.45,.02]]}]);

// ---------- 光 ----------
export function sunbeams(T, random, time, spots) { // 木もれ日の光の柱。spots: 足元の場所
  const pos = [], side = [], index = [];
  spots.forEach(({x, y, z}, i) => {
    const w = 1.3+random()*2;
    for (const [u, v] of [[-1,0],[1,0],[-1,1],[1,1]]) { pos.push(x+v*13, y+v*24-.5, z+v*7); side.push(u, v, w, i); }
    index.push(i*4, i*4+1, i*4+2, i*4+1, i*4+3, i*4+2);
  });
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
