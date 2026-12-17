// ===== ステージの景色の共通部品（field-*.js と stage-*.js が使う） =====
// 見た目だけを作る。戦いの計算は今までどおり高さ0の平らな地面で行い、
// 描く時に、地面・キャラ・ボス・予告を同じ高さ（wave）だけ持ち上げて起伏に見せる。
// 位置はすべて決まった種から作るので、通信している全員が同じ景色になる。

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const step = (a, b, v) => { const t = clamp((v-a)/(b-a), 0, 1); return t*t*(3-2*t); };
export const mix = (a, b, t) => a+(b-a)*t;
export function seeded(seed) { // いつも同じ並びの乱数
  return () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15, 1|seed);
    t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
}

// ---------- 高さ ----------
// 広場のゆるい起伏。GLSL 側（WAVE_GLSL）と同じ式にする
export const wave = (x, z) => lift(x, z);
function roundWave(x, z) {
  const r = Math.hypot(x, z);
  if (r > 53) return 0;
  return .55*(1-step(42, 53, r))*(.45*Math.sin(.13*x+.07*z+.6)+.35*Math.sin(-.08*x+.15*z+2.1)+.2*Math.sin(.21*x-.11*z+4));
}
let WAVE_GLSL = `
float stageWave(vec2 p){
  return .55*(1.-smoothstep(42.,53.,length(p)))*(.45*sin(.13*p.x+.07*p.y+.6)+.35*sin(-.08*p.x+.15*p.y+2.1)+.2*sin(.21*p.x-.11*p.y+4.));
}`;
let lift = roundWave;
// 広いマップ（field-map.js）の高さに替える。patchShaders より先に呼ぶ
export function useLift(height, glsl) { lift = height; WAVE_GLSL = glsl; }

// ---------- 全部の絵を起伏に合わせて持ち上げる ----------
export function patchShaders(T) {
  const chunk = T.ShaderChunk, sprite = T.ShaderLib.sprite;
  if (chunk.project_vertex.includes('stageWave')) return;
  chunk.common += WAVE_GLSL;
  const project = chunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;',
    'mvPosition = modelMatrix * mvPosition;\nmvPosition.y += stageWave( mvPosition.xz );\nmvPosition = viewMatrix * mvPosition;');
  const world = chunk.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;',
    'worldPosition = modelMatrix * worldPosition;\nworldPosition.y += stageWave( worldPosition.xz );');
  if (project === chunk.project_vertex || world === chunk.worldpos_vertex) throw new Error('three.js の形が変わったため起伏を付けられません');
  chunk.project_vertex = project; chunk.worldpos_vertex = world;
  sprite.vertexShader = sprite.vertexShader.replace('vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );',
    'vec4 mvPosition = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );\nmvPosition.y += stageWave( mvPosition.xz );\nmvPosition = viewMatrix * mvPosition;');
}

// ---------- 画像 ----------
// list: {名前:[画像の場所, 読めない時の色]}
export function loadTextures(T, list) {
  const out = {};
  for (const [name, [file, color]] of Object.entries(list)) {
    // 読み込むまで（読めない時はずっと）1色の画像を使う
    const t = new T.DataTexture(new Uint8Array([color>>16, color>>8&255, color&255, 255]), 1, 1);
    t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
    const uniform = out[name] = {value:t};
    new T.TextureLoader().load(file, image => {
      image.wrapS = image.wrapT = T.RepeatWrapping; image.colorSpace = T.SRGBColorSpace; image.anisotropy = 4; uniform.value = image; uniform.ready?.(image);
    }, undefined, () => console.warn('地面の画像を読めないため、1色で表示します: '+file));
  }
  return out;
}

const TRIPLANAR = `
vec3 stageSide(sampler2D m,vec3 p,vec3 n,float s){
  vec2 w=abs(n.xz)+.001;w*=w;w/=w.x+w.y;
  return texture2D(m,vec2(p.z,p.y)*s).rgb*w.x+texture2D(m,vec2(p.x,p.y)*s).rgb*w.y;
}`;
const LOOK = {grass:'vec3(1.27,1.24,1.1)', dirt:1.55, dirtSize:.24, wall:'vec3(2.3,1.95,1.5)', rock:'vec3(2.1,1.8,1.42)', moss:[.8, .95], land:'', name:'meadow'};
// 場所に合わせて画像を混ぜる材質。kind: land（地形）/ rock（岩）。look: 色の強さと、最後に足す式（land）
export function natureMaterial(T, tex, kind, look) {
  look = {...LOOK, ...look};
  const m = new T.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, {tGrass:tex.grass, tDirt:tex.dirt, tCliff:tex.cliff, tStone:tex.stone});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;varying vec3 vSN;'+(kind === 'land' ? 'attribute vec2 splat;varying vec2 vSplat;' : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 stageP=vec4(transformed,1.);vec3 stageN=objectNormal;
        #ifdef USE_INSTANCING
          stageP=instanceMatrix*stageP;stageN=mat3(instanceMatrix)*stageN;
        #endif
        vSP=(modelMatrix*stageP).xyz;vSN=mat3(modelMatrix)*stageN;${kind === 'land' ? 'vSplat=splat;' : ''}`);
    const body = {
      land:`vec3 n=normalize(vSN);vec2 p=vSP.xz;
        float blend=smoothstep(-.35,.35,sin(p.x*.23+sin(p.y*.19)*1.7)+sin(p.y*.27+1.3));
        vec3 grass=mix(texture2D(tGrass,p*.42).rgb,texture2D(tGrass,mat2(.8,-.6,.6,.8)*p*.27+.37).rgb,blend)*${look.grass};
        vec3 dirt=texture2D(tDirt,p*${look.dirtSize.toFixed(2)}).rgb,flatStone=texture2D(tStone,p*.2).rgb;
        dirt=mix(dirt,vec3(dot(dirt,vec3(.33))),.22)*${look.dirt.toFixed(2)};float lum=dot(grass,vec3(.33))*1.6;
        vec3 base=mix(grass,dirt,smoothstep(.3,.7,vSplat.x+(.5-lum)*.55));
        base=mix(base,flatStone,smoothstep(.42,.58,vSplat.y+(dot(flatStone,vec3(.33))-.25)*.6));
        float steep=1.-smoothstep(.62,.8,n.y+(lum-.4)*.18);
        if(steep>.001){float band=.5+.5*sin(vSP.y*1.15+sin(vSP.x*.11)*1.5+sin(vSP.z*.13)*1.5);
          vec3 wall=mix(stageSide(tCliff,vSP*vec3(1.,.55,1.),n,.1),stageSide(tCliff,vSP.yzx*.6+3.,n,.06),.3);
          base=mix(base,wall*${look.wall}*mix(.86,1.12,band),steep);}
        ${look.land}
        diffuseColor.rgb*=base;`,
      rock:`vec3 n=normalize(vSN);vec3 moss=texture2D(tGrass,vSP.xz*.33).rgb;
        vec3 side=mix(stageSide(tCliff,vSP,n,.13)*${look.rock},texture2D(tStone,vSP.xz*.2).rgb*1.3,smoothstep(.5,.8,n.y));
        diffuseColor.rgb*=mix(side,moss,smoothstep(${look.moss},n.y+(dot(moss,vec3(.33))-.2)*.5));`,
    }[kind];
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSP;varying vec3 vSN;${kind === 'land' ? 'varying vec2 vSplat;' : ''}
        uniform sampler2D tGrass,tDirt,tCliff,tStone;${TRIPLANAR}`)
      .replace('#include <map_fragment>', '{'+body+'}');
  };
  m.customProgramCacheKey = () => 'stage-'+look.name+kind;
  return m;
}

// ---------- 空と遠景 ----------
// far: 遠景の絵の場所、1周に何枚分か、絵の下の端の角度（度）、地平線のかすみの色と強さ
export function buildSky(T, far) {
  const uniforms = {map:{value:null}, ready:{value:0}, seam:{value:0}, top:{value:new T.Color(0x3a78cc)},
    span:{value:37}, bottom:{value:far.bottom}, repeat:{value:far.repeat}, haze:{value:new T.Vector4(...far.haze)}};
  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({side:T.BackSide, depthWrite:false, fog:false, uniforms,
    vertexShader:'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 vp;uniform sampler2D map;uniform float ready,seam,span,bottom,repeat;uniform vec3 top;uniform vec4 haze;
      void main(){
        vec3 d=normalize(vp);float h=d.y;
        vec3 plain=mix(vec3(.80,.90,.95),top,smoothstep(0.,.4,h));
        vec3 high=mix(top,top*.72,smoothstep(.5,1.,h)),col=plain;
        if(ready>.5){
          float v=(degrees(asin(clamp(h,-1.,1.)))-bottom)/span;
          float u=fract(atan(d.z,d.x)/6.2831853*repeat+.5);
          // 端が合わない絵は、終わりの帯を始めに重ねる
          float x=u*(1.-seam);vec2 uv=vec2(x,clamp(v,.002,.998));
          vec3 c=texture2D(map,uv).rgb;
          if(x<seam)c=mix(texture2D(map,vec2(x+1.-seam,uv.y)).rgb,c,smoothstep(0.,seam,x));
          col=mix(c*1.12+.03,high,smoothstep(.8,1.,v));col=mix(col,haze.rgb,haze.a*(1.-smoothstep(-.02,.16,h)));
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`}));
  sky.renderOrder = -1; sky.frustumCulled = false;
  new T.TextureLoader().load(far.file, t => {
    const {width, height} = t.image;
    t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping;
    uniforms.map.value = t; uniforms.span.value = clamp(360/far.repeat*height/width, 20, 60); uniforms.ready.value = 1;
    try { // 上の端の色と、左右の端が合っているかを調べる
      const c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently:true}); c.width = 256; c.height = 64; g.drawImage(t.image, 0, 0, 256, 64);
      const px = g.getImageData(0, 0, 256, 64).data, sum = [0, 0, 0]; let ends = 0, inside = 0;
      for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) sum[k] += px[i*4+k]/256;
      uniforms.top.value.setRGB(...sum.map(v => v/255), T.SRGBColorSpace);
      for (let y = 0; y < 64; y++) for (let k = 0; k < 3; k++) {
        const at = x => px[(y*256+x)*4+k]; ends += Math.abs(at(0)-at(255));
        for (let x = 1; x < 256; x += 5) inside += Math.abs(at(x)-at(x-1))/51;
      }
      if (ends > inside*2.5) uniforms.seam.value = .06;
    } catch (error) { console.warn(error); }
  }, undefined, () => console.warn('遠景の画像を読めないため、空の色だけで表示します'));
  return sky;
}

// land: height(x,z) 地形の高さ、edge(a) 広場のふち、foot(a) ふちの暗さ、dirt / stone(x,z,r) 土と石の割合、outer ふちから外の輪の距離
export function buildLand(T, material, land) {
  const SEG = 192, inner = [], {outer} = land;
  for (let r = 2; r < 50; r += 2) inner.push(r);
  for (let r = 50; r < 58; r += .6) inner.push(r);
  const rings = inner.length+outer.length, count = 1+rings*SEG;
  const pos = new Float32Array(count*3), color = new Float32Array(count*3).fill(1), splat = new Float32Array(count*2), index = [];
  const put = (i, x, z) => {
    const r = Math.hypot(x, z), y = land.height(x, z), a = Math.atan2(z, x);
    pos.set([x, y+wave(x, z), z], i*3);
    splat[i*2] = land.dirt(x, z, r);
    splat[i*2+1] = land.stone(x, z, r);
    // 大きな色のむらと、崖の足元の暗さ
    const tone = 1.02+.07*Math.sin(x*.07+z*.05)+.05*Math.sin(x*.16-z*.13+2), foot = r > 50 ? 1-.22*(1-step(0, 5, Math.abs(r-land.edge(a))))*land.foot(a) : 1;
    color.set([tone*foot*.98, tone*foot, tone*foot*.94], i*3);
  };
  put(0, 0, 0);
  for (let k = 0; k < rings; k++) for (let j = 0; j < SEG; j++) {
    const a = j/SEG*Math.PI*2, e = land.edge(a), r = k < inner.length ? Math.min(inner[k], e-.2*(inner.length-k)) : e+outer[k-inner.length];
    put(1+k*SEG+j, Math.cos(a)*r, Math.sin(a)*r);
    const n = (j+1)%SEG;
    if (!k) index.push(0, 1+n, 1+j);
    else { const p = 1+(k-1)*SEG, q = 1+k*SEG; index.push(p+j, p+n, q+j, p+n, q+n, q+j); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(color, 3));
  g.setAttribute('splat', new T.BufferAttribute(splat, 2)); g.setIndex(index); g.computeVertexNormals();
  // 明るさは起伏も入れた形で決め、高さは描く時に足す
  for (let i = 0; i < count; i++) pos[i*3+1] -= wave(pos[i*3], pos[i*3+2]);
  g.computeBoundingSphere();
  const mesh = new T.Mesh(g, material); mesh.receiveShadow = true;
  return mesh;
}

// ---------- 形の部品 ----------
export function merge(T, parts) { // [geometry, (x,y,z)=>[r,g,b]]
  const pos = [], normal = [], color = [];
  for (const [source, paint] of parts) {
    const g = source.index ? source.toNonIndexed() : source, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(n.getX(i), n.getY(i), n.getZ(i));
      color.push(...paint(p.getX(i), p.getY(i), p.getZ(i)));
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  return g;
}
export function rockGeometry(T, random) {
  const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, cuts = [];
  for (let i = 0; i < 9; i++) { const a = random()*6.28, y = random()*1.6-.6, l = Math.hypot(1, y); cuts.push([Math.cos(a)/l, y/l, Math.sin(a)/l, .62+random()*.25]); }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    for (const [nx, ny, nz, d] of cuts) { const over = x*nx+y*ny+z*nz-d; if (over > 0) { x -= nx*over; y -= ny*over; z -= nz*over; } }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return merge(T, [[g, (x, y) => { const v = .82+.2*step(-.6, .5, y); return [v, v, v]; }]]);
}
export function treePicture(T, materials, file) {
  // 読めない時に使う、簡単な形の絵
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
  const blob = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (const [x, y] of [[0, 0], [128, 0], [128, 128]]) for (let i = 0; i < 9; i++) blob(x+64+Math.cos(i*2.4)*32, y+58+Math.sin(i*2.4)*24, 24, i%2 ? '#4f8a35' : '#5f9c3f');
  g.fillStyle = '#6b5138'; g.fillRect(186, 210, 12, 42); g.fillRect(59, 232, 10, 20);
  for (let i = 0; i < 4; i++) { g.fillStyle = i%2 ? '#3c7036' : '#47803d'; g.beginPath(); g.moveTo(64, 134+i*22); g.lineTo(30-i*6, 186+i*18); g.lineTo(98+i*6, 186+i*18); g.fill(); }
  const use = t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; for (const m of materials) m.map = t; };
  use(new T.CanvasTexture(c));
  new T.TextureLoader().load(file, use, undefined, () => console.warn('木の画像を読めないため、簡単な絵で表示します'));
}
export function foliageMaterial(T) {
  const m = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide, alphaTest:.5});
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader
      // 遠くでも葉がやせないようにし、ふちをくっきりさせる
      .replace('#include <alphatest_fragment>', `vec2 px=vMapUv*vec2(textureSize(map,0));
        float mip=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));
        float cut=diffuseColor.a*(1.+mip*.3);if(cut<.45)discard;diffuseColor.a=1.;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  };
  m.customProgramCacheKey = () => 'stage-foliage';
  return m;
}
// 木の絵は2×2の升目。cell: [列, 上から何段目, 縦横比]
// 絵を貼った板を集めて、立体の葉の形にする
export function cards(T) {
  const pos = [], normal = [], uv = [], color = [], index = [];
  return {
    // at=絵の下の真ん中, right/up=横と縦の向き（長さ込み）, light(x,y,z)=明るさ, heart=丸みの中心
    add([col, row], at, right, up, heart, light) {
      const o = pos.length/3;
      for (const [u, v] of [[-.5,0],[.5,0],[-.5,1],[.5,1]]) {
        const p = at.map((value, k) => value+right[k]*u+up[k]*v), n = p.map((value, k) => value-heart[k]), l = Math.hypot(...n) || 1, b = light(...p);
        pos.push(...p); normal.push(n[0]/l, n[1]/l, n[2]/l); color.push(b, b, b);
        uv.push((col+.016+(u+.5)*.968)/2, (1-row+.016+v*.968)/2);
      }
      index.push(o, o+1, o+2, o+1, o+3, o+2);
    },
    done() {
      const g = new T.BufferGeometry();
      for (const [name, list, size] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]]) g.setAttribute(name, new T.Float32BufferAttribute(list, size));
      g.setIndex(index); return g;
    },
  };
}
// 幹や枝：点 [x,y,z,太さ] をつないだ管。樹皮の絵を巻く。wrap: 1周の枚数、tall: 高さ1あたりの枚数、shade(y): 明るさか色、flat: 地面をはう根の向き
export function tubes(T, list) {
  const pos = [], uv = [], index = [], color = [];
  for (const {points, sides, root, flat, wrap = root ? 2 : 1, tall = .28, shade = y => mix(1.05, .6, step(3.5, 6, y))} of list) {
    const base = pos.length/3;
    points.forEach(([x, y, z, r], i) => { for (let j = 0; j <= sides; j++) {
      const a = j/sides*Math.PI*2, flare = root && i < 2 ? 1+(i ? .2 : .5)*Math.max(0, Math.sin(a*4+1)) : 1;
      if (flat) { const c = Math.cos(a)*r; pos.push(x-Math.sin(flat)*c, y+Math.sin(a)*r, z+Math.cos(flat)*c); uv.push(j/sides*wrap, i*.3); }
      else { pos.push(x+Math.cos(a)*r*flare, y, z+Math.sin(a)*r*flare); uv.push(j/sides*wrap, y*tall); }
      const v = shade(y); color.push(...(v.length ? v : [v, v, v]));
      if (i && j < sides) { const q = base+i*(sides+1)+j, o = q-sides-1; index.push(o, q, o+1, o+1, q, q+1); }
    } });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setIndex(index); g.computeVertexNormals(); return g;
}
export function farTree(T, cell, height) { // 奥の木：木の絵を、向きを変えて3枚立てる
  const set = cards(T), w = height*cell[2];
  for (let i = 0; i < 3; i++) { const a = i/3*Math.PI+.3; set.add(cell, [0, 0, 0], [Math.cos(a)*w, 0, Math.sin(a)*w], [0, height, 0], [0, height*.3, 0], () => .95); }
  return {leaf:set.done()};
}
export function bushShape(T, cell) {
  const set = cards(T), w = 2.2, h = w/cell[2];
  for (let i = 0; i < 5; i++) { const a = i*2.51, o = i ? .45 : 0; set.add(cell, [Math.cos(a*1.7)*o, -h*.22, Math.sin(a*1.7)*o], [Math.cos(a)*w, 0, Math.sin(a)*w], [0, h*(i ? .88 : 1), 0], [0, -.4, 0], (x, y) => .7+.35*step(-.3, 1.2, y)); }
  return set.done();
}
export function tuftGeometry(T) { // 草の株：細い葉6枚
  const pos = [], normal = [], color = [], index = [], random = seeded(77);
  for (let i = 0; i < 6; i++) {
    const a = i/6*Math.PI*2+random(), h = .24+random()*.26, w = .022+random()*.014, out = .07+random()*.14, c = Math.cos(a), s = Math.sin(a), o = i*5, r = random()*.09;
    const rows = [[0, w, 0], [.55, w*.85, .35]];
    for (const [u, half, bend] of rows) for (const e of [-1, 1]) pos.push(c*(r+out*bend)-s*half*e, h*u, s*(r+out*bend)+c*half*e);
    pos.push(c*(r+out), h, s*(r+out));
    for (const v of [.62, .62, .95, .95, 1.25]) { normal.push(0, 1, 0); color.push(v, v, v*.85); }
    index.push(o, o+2, o+1, o+1, o+2, o+3, o+2, o+4, o+3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3)); g.setIndex(index);
  return g;
}

// ---------- 置く ----------
// items: {x,y,z,s:[sx,sy,sz],turn,tint} を向きごとの束に分け、画面の外の束は描かないようにする
export function scatter(T, scene, geometry, material, items, sectors) {
  const groups = new Map(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), meshes = [];
  for (const item of items) {
    const key = sectors(item); if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  for (const list of groups.values()) {
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((o, i) => {
      mesh.setMatrixAt(i, m.compose(new T.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(up, o.turn), new T.Vector3(...o.s)));
      mesh.setColorAt(i, new T.Color(...(o.tint || [1, 1, 1])));
    });
    mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1;
    scene.add(mesh); meshes.push(mesh);
  }
  return meshes;
}
export const pie = n => o => Math.floor((Math.atan2(o.z, o.x)/Math.PI/2+1)*n)%n;

// 決まった乱数で、輪（r0〜r1）の中に test を通る場所を count 個さがす
export function placer(random, height) {
  return (count, r0, r1, test) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count*40; tries++) {
      const a = random()*Math.PI*2, r = Math.sqrt(mix(r0*r0, r1*r1, random())), x = Math.cos(a)*r, z = Math.sin(a)*r;
      if (test(x, z, r, a, out)) out.push({x, y:height(x, z), z, r, a, turn:random()*6.28});
    }
    return out;
  };
}
export const apart = (d, list) => (x, z) => list.every(o => Math.hypot(o.x-x, o.z-z) > d);
export const steepness = (height, x, z) => Math.hypot(height(x+.8, z)-height(x-.8, z), height(x, z+.8)-height(x, z-.8))/1.6;

// 風でゆれる草
export function growGrass(T, scene, time, lite, grass) {
  const sight = lite ? 30 : 42; // ここより遠い草は、だんだん小さくして描かない
  const blades = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
  blades.onBeforeCompile = s => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 g=instanceMatrix[3].xz; float gust=sin(time*1.5+g.x*.22+g.y*.17)+.45*sin(time*3.7+g.x*.9-g.y*.6);
          transformed*=1.-smoothstep(${(sight*.7).toFixed(1)},${sight.toFixed(1)},distance(cameraPosition.xz,g));
          transformed.xz+=vec2(.8,.45)*gust*position.y*position.y*.42; }`);
    // 葉の裏も表と同じ明るさにする
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  };
  blades.customProgramCacheKey = () => 'stage-blades';
  const tufts = scatter(T, scene, tuftGeometry(T), blades, grass, o => Math.floor((o.x+66)/22)+':'+Math.floor((o.z+66)/22));
  for (const mesh of tufts) { mesh.receiveShadow = true; mesh.userData.full = mesh.count; mesh.userData.sight = sight; }
  return tufts;
}

export function floating(T, random, time, count, color) { // ただよう光の粒。カメラのまわりだけに出す
  const pos = []; for (let i = 0; i < count; i++) pos.push(random()*36, random()*7, random()*36);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const dots = new T.Points(g, new T.ShaderMaterial({transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false, uniforms:{time, base:{value:0}}, // base: 地面の高さ
    vertexShader:`uniform float time,base;varying float vA;
      void main(){vec3 p=position;p.x+=time*.35+sin(time*.6+position.z)*.6;p.z+=time*.2+cos(time*.5+position.x)*.6;p.y=base+.3+mod(p.y+time*.12,7.);
        p.xz=mod(p.xz-cameraPosition.xz,36.)-18.+cameraPosition.xz;vec4 v=viewMatrix*vec4(p,1.);
        vA=(.5+.5*sin(time*1.3+position.x*9.))*smoothstep(18.,11.,-v.z)*smoothstep(1.5,4.,-v.z);
        gl_PointSize=clamp(60./max(-v.z,.1),2.,9.);gl_Position=projectionMatrix*v;}`,
    fragmentShader:`varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(${color.map(v => v.toFixed(2))},(1.-smoothstep(.2,1.,d))*vA*.7);
        #include <colorspace_fragment>
      }`}));
  dots.frustumCulled = false; dots.renderOrder = 3;
  return dots;
}

// 遠景の絵をさかさに映す水面。paint（GLSL）で col と alpha を決める。back=映った色、vD=深さ、p=場所、see=見る向き、dist=距離、calm=近さ
// thick: かすみが始まる距離と終わる距離、low: 映す絵の下の端（水平線のあたり）
export function buildWater(T, sky, {level, height, steps, time, haze, thick, low, uniforms = {}, define = '', paint}) {
  const SEG = 160, pos = [], deep = [], index = [];
  steps.forEach((r, k) => { for (let j = 0; j <= SEG; j++) {
    const a = j/SEG*Math.PI*2, x = Math.cos(a)*r, z = Math.sin(a)*r;
    pos.push(x, level, z); deep.push(level-height(x, z));
    if (k && j < SEG) { const q = k*(SEG+1)+j, o = q-SEG-1; index.push(o, o+1, q, o+1, q+1, q); }
  } });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('deep', new T.Float32BufferAttribute(deep, 1)); g.setIndex(index);
  const far = sky.material.uniforms, water = new T.Mesh(g, new T.ShaderMaterial({transparent:true, depthWrite:false, fog:false,
    uniforms:{time, map:far.map, ready:far.ready, seam:far.seam, span:far.span, bottom:far.bottom, repeat:far.repeat, haze:{value:new T.Color(haze)}, ...uniforms},
    vertexShader:'attribute float deep;varying float vD;varying vec3 vP;void main(){vD=deep;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float time,ready,seam,span,bottom,repeat;uniform sampler2D map;uniform vec3 haze;${define}varying float vD;varying vec3 vP;
      void main(){
        if(vD<0.)discard;
        vec2 p=vP.xz;vec3 see=vP-cameraPosition;float dist=length(see);see/=dist;
        float calm=1.-smoothstep(20.,90.,dist);
        vec2 w=vec2(sin(p.x*1.3+p.y*.7+time*.9)+.6*sin(p.y*2.3-p.x*.9+time*1.3),sin(p.y*1.5-p.x*.6+time*.8)+.6*sin(p.x*2.1+p.y*1.1-time*1.1))*.014*(.35+calm);
        vec3 d=normalize(vec3(see.x+w.x,abs(see.y)+.02+abs(w.y),see.z+w.y));
        vec3 back=vec3(.62,.68,.48);
        if(ready>.5){
          float v=(degrees(asin(clamp(d.y,-1.,1.)))-bottom)/span,x=fract(atan(d.z,d.x)/6.2831853*repeat+.5)*(1.-seam);
          back=textureLod(map,vec2(x,clamp(v,${low.toFixed(2)},.99)),0.).rgb;
        }
        ${paint}
        col=mix(col,haze,smoothstep(${thick[0].toFixed(1)},${thick[1].toFixed(1)},dist)*.85);
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`}));
  water.frustumCulled = false; water.renderOrder = 1;
  return water;
}

// ゆっくり流れる霧や水けむり。spots: [{a 向き, r 中心からの距離, y 高さ, w 横, h 縦}]、sway: 左右にただよう大きさ
export function mistBanks(T, spots, time, {color, alpha, sway}) {
  const pos = [], side = [], tall = [], index = [];
  spots.forEach(({a, r, y, w, h}, i) => {
    for (const [u, v] of [[-1,-1],[1,-1],[-1,1],[1,1]]) { pos.push(a, y, r); side.push(u, v, w, i); tall.push(h); }
    index.push(i*4, i*4+1, i*4+2, i*4+1, i*4+3, i*4+2);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('side', new T.Float32BufferAttribute(side, 4)); g.setAttribute('tall', new T.Float32BufferAttribute(tall, 1)); g.setIndex(index);
  const fog = new T.Mesh(g, new T.ShaderMaterial({transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, uniforms:{time, color:{value:new T.Color(color)}},
    vertexShader:`attribute vec4 side;attribute float tall;uniform float time;varying vec3 vB;
      void main(){float a=position.x+sin(time*.05+side.w)*${sway.toFixed(4)};vec3 at=vec3(cos(a)*position.z,position.y,sin(a)*position.z),see=at-cameraPosition;
        vec3 right=normalize(vec3(-see.z,0.,see.x));
        vB=vec3(side.xy,smoothstep(10.,26.,length(see.xz))*(.7+.3*sin(time*.21+side.w*1.9)));
        gl_Position=projectionMatrix*viewMatrix*vec4(at+right*side.x*side.z+vec3(0.,side.y*tall,0.),1.);}`,
    fragmentShader:`uniform vec3 color;varying vec3 vB;void main(){float e=max(0.,1.-dot(vB.xy,vB.xy));
        gl_FragColor=vec4(color,e*e*${alpha.toFixed(2)}*vB.z);
        #include <colorspace_fragment>
      }`}));
  fog.frustumCulled = false; fog.renderOrder = 2;
  return fog;
}

// はすの葉：切れこみのある丸い葉と、ひとつの花
export function lilyPads(T, random, flower) {
  const parts = [];
  for (const [x, z, r] of [[0, 0, .62], [.95, .3, .46], [-.5, .85, .5], [.35, -.95, .38], [-1, -.35, .33]]) {
    const turn = random()*6.28, v = .85+random()*.3;
    parts.push([new T.CircleGeometry(r, 14, .22, 5.84).rotateX(-Math.PI/2).rotateY(turn).translate(x, .03+random()*.02, z), (px, y, pz) => { const e = Math.hypot(px-x, pz-z)/r; return [v*mix(.34, .2, e), v*mix(.5, .36, e), v*.1]; }]);
  }
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 7; i++) {
    const a = i*.8976+ring*.45;
    parts.push([new T.ConeGeometry(.07, .3, 4).scale(1, 1, .45).translate(0, .15, 0).rotateX(ring ? .45 : 1.05).rotateY(a).translate(.12, .07, .1), flower]);
  }
  return merge(T, parts);
}

export function lightUp(T, scene, {fog, sky, ground, fill, sun:color, power}) {
  scene.fog = new T.Fog(...fog);
  scene.add(new T.HemisphereLight(sky, ground, fill));
  const sun = new T.DirectionalLight(color, power), shadow = sun.shadow, box = shadow.camera;
  sun.castShadow = true; shadow.mapSize.set(2048, 2048); box.left = -22; box.right = 22; box.top = 22; box.bottom = -22; box.near = 1; box.far = 140;
  shadow.bias = -.0006; shadow.normalBias = .03;
  scene.add(sun, sun.target); scene.userData.sun = sun;
}

// ゲームに渡す窓口。update: 毎回の動き、quality: 画質が変わった時
export function stageOf({height, time, tufts, update, quality}) {
  let share = 1;
  return {
    wave,
    // カメラの下の地面の高さ（起伏も入れる）
    floor:(x, z) => height(x, z)+wave(x, z),
    update(dt, camera) {
      time.value = (time.value+dt)%3600;
      for (const mesh of tufts) { const {center, radius} = mesh.boundingSphere; mesh.visible = Math.hypot(center.x-camera.x, center.z-camera.z) < radius+mesh.userData.sight; }
      update?.(dt, camera);
    },
    // 自動で画質が下がった時は、草も減らす
    setQuality(ratio) { if (ratio === share) return; share = ratio; for (const mesh of tufts) mesh.count = Math.ceil(mesh.userData.full*clamp(ratio, .35, 1)); quality?.(clamp(ratio, .35, 1)); },
  };
}
