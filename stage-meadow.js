// ===== ステージ1「草原」の景色：崖と丘に囲まれた広場 =====
// 見た目だけを作る。戦いの計算は今までどおり高さ0の平らな地面で行い、
// 描く時に、地面・キャラ・ボス・予告を同じ高さ（wave）だけ持ち上げて起伏に見せる。
// 位置はすべて決まった種から作るので、通信している全員が同じ景色になる。
// 遠景は img/3d/stages/meadow/far.webp を置き換えるだけで替わる（左右の端が合わない絵は読み込み時に混ぜる）。

const DIR = './img/3d/stages/meadow/';
// 遠景の絵の貼り方：1周に何枚分か、絵の下の端の角度（度）
const FAR = {repeat:2, bottom:-11};
// 画像が読めない時の色
const PLAIN = {grass:0x64963c, dirt:0x9c7a4c, cliff:0x77756a, stone:0x8b877a};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const step = (a, b, v) => { const t = clamp((v-a)/(b-a), 0, 1); return t*t*(3-2*t); };
const mix = (a, b, t) => a+(b-a)*t;
function seeded(seed) { // いつも同じ並びの乱数
  return () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15, 1|seed);
    t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
}

// ---------- 高さ ----------
// 広場のゆるい起伏。GLSL 側（WAVE_GLSL）と同じ式にする
export function wave(x, z) {
  const r = Math.hypot(x, z);
  if (r > 53) return 0;
  return .55*(1-step(42, 53, r))*(.45*Math.sin(.13*x+.07*z+.6)+.35*Math.sin(-.08*x+.15*z+2.1)+.2*Math.sin(.21*x-.11*z+4));
}
const WAVE_GLSL = `
float stageWave(vec2 p){
  return .55*(1.-smoothstep(42.,53.,length(p)))*(.45*sin(.13*p.x+.07*p.y+.6)+.35*sin(-.08*p.x+.15*p.y+2.1)+.2*sin(.21*p.x-.11*p.y+4.));
}`;

const FALL = 2.45, EXIT = .75; // 滝と、小川が出ていく谷の向き
const edgeAt = a => 60.5+1.9*Math.sin(3*a+1)+1.1*Math.sin(7*a+2)+.55*Math.sin(23*a)+.35*Math.sin(41*a+1);
const cliffAt = a => Math.max(step(-.25, .3, Math.sin(2*a+2.8)+.4*Math.sin(5*a+1.9)), 1-step(.16, .4, Math.abs(Math.atan2(Math.sin(a-FALL), Math.cos(a-FALL)))));

// 小川：滝つぼから広場の外をまわり、谷へ抜ける
const STREAM = (() => {
  const points = [];
  for (let r = edgeAt(FALL)+.8; r > 55.6; r -= .9) points.push([Math.cos(FALL)*r, Math.sin(FALL)*r]);
  for (let a = FALL; a > EXIT; a -= .03) points.push([Math.cos(a)*(55.2+.5*Math.sin(a*9)), Math.sin(a)*(55.2+.5*Math.sin(a*9))]);
  const bend = points.length;
  for (let r = 56; r < 190; r += 4) { const a = EXIT-.04*Math.sin((r-56)*.05); points.push([Math.cos(a)*r, Math.sin(a)*r]); }
  return {points, bend};
})();
function near(points, from, x, z) {
  let best = 1e9;
  for (let i = Math.max(1, from); i < points.length; i++) {
    const [ax, az] = points[i-1], [bx, bz] = points[i], dx = bx-ax, dz = bz-az;
    const t = clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz), 0, 1);
    best = Math.min(best, Math.hypot(x-ax-dx*t, z-az-dz*t));
  }
  return best;
}
const POOL = [Math.cos(FALL)*59.6, Math.sin(FALL)*59.6]; // 滝つぼ
const streamDistance = (x, z) => Math.hypot(x, z) < 49 ? 99 : Math.min(near(STREAM.points, 1, x, z), Math.max(0, Math.hypot(x-POOL[0], z-POOL[1])-2));

// 動かない地形の高さ（起伏は含まない）。半径57より内側は、小川のくぼみ以外は0
export function landHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 50) return 0;
  const a = Math.atan2(z, x), out = r-edgeAt(a), c = cliffAt(a), tall = 15+4*Math.sin(4*a+.5)+2.2*Math.sin(9*a)+1.2*Math.sin(31*a);
  let y = 0;
  if (out > 0) {
    const hill = 8*step(0, 42, out)+1.6*step(4, 20, out)*Math.sin(a*13+r*.09);
    const ledge = .5+.12*Math.sin(6*a+2); // 途中に段を付ける
    const cliff = tall*(ledge*step(0, 1.8, out)+(1-ledge)*step(3.2, 5.2, out+.8*Math.sin(a*19)))+7*step(19, 23, out+2*Math.sin(a*17))+out*.05;
    y = mix(hill, cliff, c);
  }
  y -= 34*step(128, 190, r);
  y *= step(4, 24, near(STREAM.points, STREAM.bend, x, z)) || 0;
  return y-.75*(1-step(1.1, 3, streamDistance(x, z)));
}

// ---------- 全部の絵を起伏に合わせて持ち上げる ----------
function patchShaders(T) {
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
function loadTextures(T) {
  const out = {};
  for (const [name, color] of Object.entries(PLAIN)) {
    // 読み込むまで（読めない時はずっと）1色の画像を使う
    const t = new T.DataTexture(new Uint8Array([color>>16, color>>8&255, color&255, 255]), 1, 1);
    t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
    const uniform = out[name] = {value:t};
    new T.TextureLoader().load(DIR+name+'.webp', image => {
      image.wrapS = image.wrapT = T.RepeatWrapping; image.colorSpace = T.SRGBColorSpace; image.anisotropy = 4; uniform.value = image;
    }, undefined, () => console.warn('地面の画像を読めないため、1色で表示します: '+name));
  }
  return out;
}

const TRIPLANAR = `
vec3 stageSide(sampler2D m,vec3 p,vec3 n,float s){
  vec2 w=abs(n.xz)+.001;w*=w;w/=w.x+w.y;
  return texture2D(m,vec2(p.z,p.y)*s).rgb*w.x+texture2D(m,vec2(p.x,p.y)*s).rgb*w.y;
}`;
// 場所に合わせて画像を混ぜる材質。kind: land（地形）/ rock（岩）/ leaf（葉）
function natureMaterial(T, tex, kind) {
  const m = new T.MeshLambertMaterial({vertexColors:true, side:kind === 'leaf' ? T.DoubleSide : T.FrontSide});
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
        vec3 grass=mix(texture2D(tGrass,p*.42).rgb,texture2D(tGrass,mat2(.8,-.6,.6,.8)*p*.27+.37).rgb,blend)*vec3(1.27,1.24,1.1);
        vec3 dirt=texture2D(tDirt,p*.24).rgb,flatStone=texture2D(tStone,p*.2).rgb;
        dirt=mix(dirt,vec3(dot(dirt,vec3(.33))),.22)*1.55;float lum=dot(grass,vec3(.33))*1.6;
        vec3 base=mix(grass,dirt,smoothstep(.3,.7,vSplat.x+(.5-lum)*.55));
        base=mix(base,flatStone,smoothstep(.42,.58,vSplat.y+(dot(flatStone,vec3(.33))-.25)*.6));
        float steep=1.-smoothstep(.62,.8,n.y+(lum-.4)*.18);
        if(steep>.001){float band=.5+.5*sin(vSP.y*1.15+sin(vSP.x*.11)*1.5+sin(vSP.z*.13)*1.5);
          vec3 wall=mix(stageSide(tCliff,vSP*vec3(1.,.55,1.),n,.1),stageSide(tCliff,vSP.yzx*.6+3.,n,.06),.3);
          base=mix(base,wall*vec3(2.3,1.95,1.5)*mix(.86,1.12,band),steep);}
        diffuseColor.rgb*=base;`,
      rock:`vec3 n=normalize(vSN);vec3 moss=texture2D(tGrass,vSP.xz*.33).rgb;
        vec3 side=mix(stageSide(tCliff,vSP,n,.13)*vec3(2.1,1.8,1.42),texture2D(tStone,vSP.xz*.2).rgb*1.3,smoothstep(.5,.8,n.y));
        diffuseColor.rgb*=mix(side,moss,smoothstep(.8,.95,n.y+(dot(moss,vec3(.33))-.2)*.5));`,
      leaf:`vec3 n=normalize(vSN);vec3 w=abs(n);w/=w.x+w.y+w.z;
        vec3 leaf=texture2D(tGrass,vSP.zy*.42).rgb*w.x+texture2D(tGrass,vSP.xz*.42).rgb*w.y+texture2D(tGrass,vSP.xy*.42).rgb*w.z;
        // 近くの木だけ、ふちを葉の形に欠けさせる
        float away=distance(cameraPosition,vSP);
        if(away<60.&&abs(dot(n,normalize(cameraPosition-vSP)))<.4*(1.-away/60.)&&dot(leaf,vec3(.33))<.17)discard;
        diffuseColor.rgb*=leaf*vec3(1.75,1.7,1.2);`,
    }[kind];
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSP;varying vec3 vSN;${kind === 'land' ? 'varying vec2 vSplat;' : ''}
        uniform sampler2D tGrass,tDirt,tCliff,tStone;${TRIPLANAR}`)
      .replace('#include <map_fragment>', '{'+body+'}');
  };
  m.customProgramCacheKey = () => 'stage-'+kind;
  return m;
}

// ---------- 空と遠景 ----------
function buildSky(T) {
  const uniforms = {map:{value:null}, ready:{value:0}, seam:{value:0}, top:{value:new T.Color(0x3a78cc)},
    span:{value:37}, bottom:{value:FAR.bottom}, repeat:{value:FAR.repeat}};
  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({side:T.BackSide, depthWrite:false, fog:false, uniforms,
    vertexShader:'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 vp;uniform sampler2D map;uniform float ready,seam,span,bottom,repeat;uniform vec3 top;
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
          col=mix(c*1.12+.03,high,smoothstep(.8,1.,v));col=mix(col,vec3(.50,.66,.72),.75*(1.-smoothstep(-.02,.16,h)));
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`}));
  sky.renderOrder = -1; sky.frustumCulled = false;
  new T.TextureLoader().load(DIR+'far.webp', t => {
    const {width, height} = t.image;
    t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping;
    uniforms.map.value = t; uniforms.span.value = clamp(360/FAR.repeat*height/width, 20, 60); uniforms.ready.value = 1;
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

// ---------- 地形 ----------
const PATCHES = [[0,0,15],[18,20,8.5],[-22,-10,8],[8,-30,7.5],[-14,26,6],[33,-8,7]];
function dirtAt(x, z) {
  const n = 2.6*Math.sin(x*.42+z*.17)+2.1*Math.sin(z*.51-x*.23+1)+1.2*Math.sin(x*.93+z*.8);
  let d = 0;
  for (const [px, pz, r] of PATCHES) d = Math.max(d, 1-step(r-4, r+4, Math.hypot(x-px, z-pz)+n));
  return d;
}
function buildLand(T, material) {
  const SEG = 192, inner = [];
  for (let r = 2; r < 50; r += 2) inner.push(r);
  for (let r = 50; r < 58; r += .6) inner.push(r);
  const outer = [0,.45,.9,1.35,1.8,2.5,3.2,3.7,4.2,4.7,5.3,6.2,8.5,12,16,18.5,20,21.5,23,25,31,41,52,66,82,100,120,142];
  const rings = inner.length+outer.length, count = 1+rings*SEG;
  const pos = new Float32Array(count*3), color = new Float32Array(count*3).fill(1), splat = new Float32Array(count*2), index = [];
  const put = (i, x, z) => {
    const r = Math.hypot(x, z), water = streamDistance(x, z), y = landHeight(x, z);
    pos.set([x, y+wave(x, z), z], i*3);
    splat[i*2] = Math.max(dirtAt(x, z)*(r < 46 ? 1 : 0), .62*(1-step(2.6, 5.2, water)));
    splat[i*2+1] = Math.max(1-step(1.8, 3.6, water), r > 24 && r < 58 ? .85*step(.86, .98, Math.sin(x*.21+1.1)*Math.sin(z*.19+.4)+.12*Math.sin(x*1.1+z*.7)) : 0);
    // 大きな色のむらと、崖の足元の暗さ
    const tone = 1.02+.07*Math.sin(x*.07+z*.05)+.05*Math.sin(x*.16-z*.13+2), foot = r > 50 ? 1-.22*(1-step(0, 5, Math.abs(r-edgeAt(Math.atan2(z, x)))))*cliffAt(Math.atan2(z, x)) : 1;
    color.set([tone*foot*.98, tone*foot, tone*foot*.94], i*3);
  };
  put(0, 0, 0);
  for (let k = 0; k < rings; k++) for (let j = 0; j < SEG; j++) {
    const a = j/SEG*Math.PI*2, e = edgeAt(a), r = k < inner.length ? Math.min(inner[k], e-.2*(inner.length-k)) : e+outer[k-inner.length];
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
  const land = new T.Mesh(g, material); land.receiveShadow = true;
  return land;
}

// ---------- 形の部品 ----------
function merge(T, parts) { // [geometry, (x,y,z)=>[r,g,b]]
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
function lump(T, random, detail, rough) { // でこぼこの玉。法線はなめらかなまま
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, a = random()*9, b = random()*9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1+rough*(Math.sin(x*3.1+a)*Math.sin(y*3.7+b)+.6*Math.sin(z*4.3+a+b));
    p.setXYZ(i, x*k, y*k, z*k);
  }
  return g;
}
function rockGeometry(T, random) {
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
function trunkGeometry(T, random, height, radius) {
  const pos = [], index = [], lean = random()*.6-.3, SIDES = 8, rows = [[0,1.9],[.07,1.3],[.2,1],[.5,.82],[1,.5]];
  rows.forEach(([u, k], i) => { for (let j = 0; j <= SIDES; j++) {
    const a = j/SIDES*Math.PI*2, root = i < 2 ? 1+.35*Math.max(0, Math.sin(a*4))*(i ? .5 : 1) : 1, r = radius*k*root;
    pos.push(Math.cos(a)*r+lean*u*u*2, u*height, Math.sin(a)*r+lean*u*1.2);
    if (i && j < SIDES) { const q = i*(SIDES+1)+j, o = q-SIDES-1; index.push(o, q, o+1, o+1, q, q+1); }
  } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
// 木：幹の形と葉の形を別にする（材質が違うため）
function treeGeometry(T, random, kind, detail) {
  const bark = y => { const v = .55+.3*step(0, 3, y); return [v, v*.78, v*.58]; };
  if (kind === 'conifer') {
    const trunk = trunkGeometry(T, random, 8, .34), tiers = [];
    for (let i = 0; i < 5; i++) {
      const r = 2.7-i*.48, y = 2.1+i*1.62, g = new T.ConeGeometry(r, 2.9, detail ? 14 : 9, 1, true), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const w = 1+.22*((k%2)*2-1); p.setXYZ(k, p.getX(k)*w, p.getY(k)-(k%2)*.35, p.getZ(k)*w); }
      g.computeVertexNormals(); g.translate(0, y+1.2, 0);
      tiers.push([g, (x, yy, z) => { const v = .42+.5*step(r*1.05, 0, Math.hypot(x, z))*.4+.24*step(2, 10, yy); return [v*.72, v*.95, v*.85]; }]);
    }
    return {trunk:merge(T, [[trunk, (x, y) => bark(y)]]), leaf:merge(T, tiers)};
  }
  const height = 6.2, parts = [[trunkGeometry(T, random, height, .55), (x, y) => bark(y)]], leaves = [], blobs = detail ? 11 : 5;
  for (let i = 0; i < blobs; i++) {
    const a = i*2.4+random(), low = i%2, far = i ? (low ? 2.5 : 1.5) : 0, s = i ? 1.3+random()*.55 : 2.5, g = lump(T, random, i || !detail ? 1 : 2, .16);
    g.scale(s*1.12, s*.9, s*1.12); g.translate(Math.cos(a)*far, height+(i ? (low ? random()*.9-.5 : 1.9+random()*1.1) : 1.1), Math.sin(a)*far);
    leaves.push([g, (x, y) => { const v = .5+.62*step(height-1.6, height+3.8, y); return [v*.92, v, v*.72]; }]);
  }
  return {trunk:merge(T, parts), leaf:merge(T, leaves)};
}
function tuftGeometry(T) { // 草の株：細い葉6枚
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
function scatter(T, scene, geometry, material, items, sectors) {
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
const pie = n => o => Math.floor((Math.atan2(o.z, o.x)/Math.PI/2+1)*n)%n;

function plants(T, scene, tex, time, lite) {
  const random = seeded(20261217), rnd = (a, b) => a+random()*(b-a), leaf = natureMaterial(T, tex, 'leaf'), rock = natureMaterial(T, tex, 'rock');
  const wood = new T.MeshLambertMaterial({vertexColors:true, color:0x8f7a64});
  const slope = (x, z) => Math.hypot(landHeight(x+.8, z)-landHeight(x-.8, z), landHeight(x, z+.8)-landHeight(x, z-.8))/1.6;
  const place = (count, r0, r1, test) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count*40; tries++) {
      const a = random()*Math.PI*2, r = Math.sqrt(mix(r0*r0, r1*r1, random())), x = Math.cos(a)*r, z = Math.sin(a)*r;
      if (test(x, z, r, a, out)) out.push({x, y:landHeight(x, z), z, r, a, turn:random()*6.28});
    }
    return out;
  };
  const apart = (d, list) => (x, z) => list.every(o => Math.hypot(o.x-x, o.z-z) > d);

  // 岩：広場の外（半径58より外）だけ。カメラとボスの届く所には置かない
  const rocks = [];
  const addRock = (x, z, s, tall = 1) => rocks.push({x, z, y:landHeight(x, z)-s*.18, turn:random()*6.28, s:[s*rnd(.9, 1.35), s*rnd(.75, 1.05)*tall, s*rnd(.9, 1.25)], tint:Array(3).fill(rnd(.88, 1.1))});
  for (const o of place(46, 60, 72, (x, z, r, a, out) => r-edgeAt(a) < (cliffAt(a) > .2 ? .3 : 7) && streamDistance(x, z) > 5 && apart(3.2, out)(x, z))) {
    const s = Math.min(rnd(1, 3.1), (o.r-57.6)/1.4); if (s > .5) addRock(o.x, o.z, s);
  }
  for (const o of place(9, 78, 108, (x, z, r, a, out) => streamDistance(x, z) > 20 && apart(22, out)(x, z))) { // 岩の柱
    const s = rnd(3.4, 5.2); addRock(o.x, o.z, s, rnd(2.4, 3.6)); addRock(o.x+s, o.z+s*.5, s*.6, 1.4);
  }
  for (const i of STREAM.points.keys()) if (i < STREAM.bend && i%3 === 0) { // 小川の岸の小石
    const [x, z] = STREAM.points[i], k = 1+rnd(1.9, 2.6)/Math.hypot(x, z); rocks.push({x:x*k, z:z*k, y:landHeight(x*k, z*k), turn:random()*6, s:[rnd(.3, .7), rnd(.2, .4), rnd(.3, .6)]});
  }
  const boulders = [rockGeometry(T, random), rockGeometry(T, random)];
  boulders.forEach((g, i) => scatter(T, scene, g, rock, rocks.filter((_, k) => k%2 === i), pie(4)));

  // 木：近くは細かい形、遠くは軽い形
  const dry = (x, z) => streamDistance(x, z) > 6 && slope(x, z) < .55, trees = [];
  trees.push(...place(44, 64, 88, (x, z, r, a, out) => r-edgeAt(a) > 7 && dry(x, z) && apart(5.5, out)(x, z)));
  trees.push(...place(130, 88, 140, (x, z, r, a, out) => dry(x, z) && apart(5, out)(x, z)));
  for (const t of trees) { const s = t.r < 88 ? rnd(1, 1.55) : rnd(1.2, 1.9), v = rnd(.86, 1.12); t.s = [s, s*rnd(.95, 1.2), s]; t.tint = [v*rnd(.92, 1.08), v, v*.95]; if (t.r > 72 && t.r < 88 && random() < .16) t.s = t.s.map(v => v*1.6); t.conifer = random() < (t.r < 88 ? .35 : .55); t.y -= .25; }
  for (const conifer of [false, true]) for (const close of [true, false]) {
    const g = treeGeometry(T, random, conifer ? 'conifer' : 'broad', close), list = trees.filter(t => t.conifer === conifer && t.r < 88 === close);
    scatter(T, scene, g.leaf, leaf, list, pie(4)); scatter(T, scene, g.trunk, wood, list.map(t => ({...t, tint:null})), pie(close ? 4 : 1));
  }
  // しげみ：崖と丘の足元
  const bushes = place(70, 59.5, 82, (x, z, r, a, out) => streamDistance(x, z) > 4.5 && slope(x, z) < .6 && apart(1.6, out)(x, z));
  for (const b of bushes) { const s = Math.min(rnd(.7, 1.6), (b.r-57.8)*.8); b.s = [s*1.25, s*.85, s*1.25]; b.y -= s*.05; b.tint = [rnd(.85, 1.05), rnd(.9, 1.1), .9]; }
  scatter(T, scene, merge(T, [[lump(T, random, 1, .2), (x, y) => { const v = .55+.5*step(-.6, .9, y); return [v*.95, v, v*.75]; }]]), leaf, bushes, pie(4));

  // 草：風でゆれる。土の所は少なくする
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
  const grass = place(lite ? 3000 : 5600, 3, 66, (x, z, r, a) => {
    if (streamDistance(x, z) < 2.6 || r > 50 && landHeight(x, z) > 7 || random() < .93*dirtAt(x, z)) return false;
    return Math.sin(x*.31+z*.12)+Math.sin(z*.37-x*.15+2)+rnd(-1.4, 1.4) > -.4;
  });
  for (const o of grass) { const s = rnd(.75, 1.35)*(o.r > 49 ? 1.7 : 1), v = rnd(.82, 1.15); o.s = [s, s*rnd(.8, 1.2), s]; o.tint = [.20*v*rnd(.85, 1.3), .36*v, .055*v]; }
  const tufts = scatter(T, scene, tuftGeometry(T), blades, grass, o => Math.floor((o.x+66)/22)*8+Math.floor((o.z+66)/22));
  for (const mesh of tufts) { mesh.receiveShadow = true; mesh.userData.full = mesh.count; mesh.userData.sight = sight; }
  return tufts;
}

// ---------- 水 ----------
function waterMaterial(T, time, fall) {
  return new T.ShaderMaterial({transparent:true, depthWrite:false, fog:true, side:T.DoubleSide, uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog), time},
    vertexShader:`#include <common>
      #include <fog_pars_vertex>
      varying vec2 vU;void main(){vU=uv;vec3 transformed=position;
      #include <project_vertex>
      #include <fog_vertex>
      }`,
    fragmentShader:`#include <common>
      #include <fog_pars_fragment>
      uniform float time;varying vec2 vU;
      void main(){
        float s=vU.x,v=vU.y-time*${fall ? '7.' : '1.5'},edge=abs(s-.5)*2.;
        ${fall ? 'v*=.28;' : ''}
        float w=sin(v*${fall ? '.8+s*21.' : '1.7+s*7.'}+sin(v*.6+s*9.)*1.6)+sin(v*${fall ? '1.7-s*34.' : '2.9-s*11.'}+2.);
        float foam=smoothstep(${fall ? '.1,.7' : '1.45,1.75'},w);
        ${fall ? '' : 'foam=max(foam,(1.-smoothstep(1.,5.,vU.y+w*.6))*.85);'}
        foam=max(foam,smoothstep(.72,.95,edge+w*.06)*${fall ? '.3' : '.75'});
        vec3 c=mix(${fall ? 'vec3(.22,.50,.66)' : 'vec3(.05,.27,.36)'},vec3(.80,.93,.97),foam);
        gl_FragColor=vec4(c,${fall ? '.95*(1.-smoothstep(.8,1.,edge+w*.05))' : 'mix(.72,.92,foam)*(1.-smoothstep(.94,1.,edge))'});
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
}
function ribbon(T, rows) { // rows: [左, 右, 長さ方向の位置]
  const pos = [], uv = [], index = [];
  rows.forEach(([a, b, v], i) => { pos.push(...a, ...b); uv.push(0, v, 1, v); if (i) { const o = i*2; index.push(o-2, o-1, o, o-1, o+1, o); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}
function water(T, scene, time) {
  const pts = STREAM.points, rows = []; let length = 0;
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i-1)], [bx, bz] = pts[Math.min(pts.length-1, i+1)], d = Math.hypot(bx-ax, bz-az), nx = -(bz-az)/d, nz = (bx-ax)/d;
    if (i) length += Math.hypot(x-pts[i-1][0], z-pts[i-1][1]);
    const half = 2.15+2*(1-step(2, 5.5, Math.hypot(x-POOL[0], z-POOL[1]))), y = -.3-34*step(128, 190, Math.hypot(x, z));
    rows.push([[x+nx*half, y, z+nz*half], [x-nx*half, y, z-nz*half], length]);
  });
  const stream = new T.Mesh(ribbon(T, rows), waterMaterial(T, time, false)); stream.renderOrder = 1; scene.add(stream);
  const c = Math.cos(FALL), s = Math.sin(FALL), e = edgeAt(FALL), drop = []; let v = 0, before = null;
  for (let out = 8; out > -1.4; out -= .35) { // 崖の形にそって落とす
    const r = e+out, side = w => [c*r-s*w-c*.55, 0, s*r+c*w-s*.55], y = Math.max(-.3, ...[-2.2, 0, 2.2].map(w => landHeight(c*r-s*w, s*r+c*w)+.3));
    if (before !== null) v += Math.hypot(.35, before-y); before = y;
    const l = side(2.3), k = side(-2.3); l[1] = k[1] = y; drop.push([l, k, v]);
  }
  const fall = new T.Mesh(ribbon(T, drop), waterMaterial(T, time, true)); fall.renderOrder = 2; scene.add(fall);
}

export function buildStage({T, scene, lite = false}) {
  patchShaders(T);
  const time = {value:0}, tex = loadTextures(T), sky = buildSky(T);
  scene.add(sky); scene.userData.sky = sky;
  scene.fog = new T.Fog(0xb4d2dc, 55, 330);
  scene.add(new T.HemisphereLight(0xe6f2ff, 0x8a9660, 1.9));
  const sun = new T.DirectionalLight(0xfff0d8, 2.6), shadow = sun.shadow, box = shadow.camera;
  sun.castShadow = true; shadow.mapSize.set(2048, 2048); box.left = -22; box.right = 22; box.top = 22; box.bottom = -22; box.near = 1; box.far = 140;
  shadow.bias = -.0006; shadow.normalBias = .03;
  scene.add(sun, sun.target); scene.userData.sun = sun;
  scene.add(buildLand(T, natureMaterial(T, tex, 'land')));
  water(T, scene, time);
  const tufts = plants(T, scene, tex, time, lite);
  let share = 1;
  return {
    wave,
    // カメラの下の地面の高さ（起伏も入れる）
    floor:(x, z) => landHeight(x, z)+wave(x, z),
    update(dt, camera) {
      time.value = (time.value+dt)%3600;
      for (const mesh of tufts) { const {center, radius} = mesh.boundingSphere; mesh.visible = Math.hypot(center.x-camera.x, center.z-camera.z) < radius+mesh.userData.sight; }
    },
    // 自動で画質が下がった時は、草も減らす
    setQuality(ratio) { if (ratio === share) return; share = ratio; for (const mesh of tufts) mesh.count = Math.ceil(mesh.userData.full*clamp(ratio, .35, 1)); },
  };
}
