// ===== ステージ5から先の景色：wild-stages.js の表から、地形・水・溶岩・置く物を作る共通の作り手 =====
// 新しい狩場は、表に1行足すだけでよい。置く物の形を増やす時は、下の SHAPES に足す。
import {buildSky, buildWater, floating, growGrass, lightUp, loadTextures, merge, mistBanks, mix, natureMaterial, patchShaders, rockGeometry, scatter, seeded, step, tubes, useLift} from './stage-kit.js?v=0.104.0';
import {block, bonesGeometry, buildGround, campFire, fieldStage, finder, pillarGeometry, tentGeometry} from './field-kit.js?v=0.104.0';
import {TILE, createField} from './field-map.js?v=0.130.0';
import {WILD_LOOKS} from './wild-stages.js?v=0.130.0';

// ---------- 置く物の形（高さ1〜3mくらい。大きさは表の size） ----------
const ramp = (a, b, y0, y1) => (x, y) => { const k = step(y0, y1, y); return a.map((v, i) => mix(v, b[i], k)); };
const lean = (g, x, z, tilt, turn) => g.rotateX(tilt).rotateY(turn).translate(x, 0, z);
const SHAPES = {
  crystal(T, random) { // 六角の結晶のかたまり
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const h = i ? .7+random()*1.3 : 2.5, r = .13+h*.085, a = i*2.4, far = i ? .22+random()*.3 : 0;
      const g = new T.CylinderGeometry(r*.92, r*.72, h, 6, 1, true).toNonIndexed().translate(0, h/2-.25, 0), tip = new T.ConeGeometry(r*.92, r*2, 6, 1, true).toNonIndexed().translate(0, h+r-.25, 0);
      for (const part of [g, tip]) { lean(part, Math.sin(a)*far, Math.cos(a)*far, i ? .2+random()*.45 : .06, a); part.computeVertexNormals(); parts.push([part, ramp([.42, .46, .5], [1.05, 1.05, 1.05], 0, 2.4)]); }
    }
    return merge(T, parts);
  },
  stalagmite:(T, random) => merge(T, [[0, 0, 1], [.75, .3, .55], [-.45, .6, .4]].map(([x, z, s]) => {
    const g = new T.CylinderGeometry(.05*s, .62*s, 2.6*s, 9, 5).translate(x, 1.2*s, z), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = 1+.16*Math.sin(p.getY(i)*5+x)+.1*random(); p.setX(i, x+(p.getX(i)-x)*v); p.setZ(i, z+(p.getZ(i)-z)*v); }
    g.computeVertexNormals(); return [g, ramp([.62, .62, .62], [1.05, 1.05, 1.05], 0, 2.4*s)]; })),
  stalactite:T => merge(T, [[0, 0, 1], [.9, .4, .6], [-.6, .8, .45]].map(([x, z, s]) => [new T.ConeGeometry(.5*s, 3*s, 8, 3).rotateX(Math.PI).translate(x, -1.4*s, z), ramp([1, 1.05, 1.1], [.45, .5, .55], -2.6*s, 0)])),
  spike(T, random) { // とがった岩
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const h = i ? .9+random()*1.1 : 2.6, a = i*2.1+random(), far = i ? .5 : 0, g = new T.ConeGeometry(.3+h*.16, h, 5, 2).toNonIndexed().translate(0, h/2-.25, 0);
      lean(g, Math.sin(a)*far, Math.cos(a)*far, i ? .15+random()*.35 : .08, a); g.computeVertexNormals(); parts.push([g, ramp([.62, .62, .62], [1.12, 1.12, 1.12], 0, 2.2)]);
    }
    return merge(T, parts);
  },
  dead(T, random) { // 葉のない曲がった木
    const list = [{root:true, sides:7, shade:y => .8+.05*y, points:[[0,-1,0,.6],[0,.4,0,.46],[.35,2.4,.2,.34],[.05,4.3,.4,.24],[.7,6.2,.1,.15],[.5,7.8,.4,.02]]}];
    for (let i = 0; i < 7; i++) { const a = i*2.2+random(), y = 2.3+i*.72, f = 2.1-i*.16+random(), c = Math.cos(a), s = Math.sin(a); list.push({sides:4, shade:() => 1.05, points:[[.25,y,.25,.15],[.25+c*f*.5,y+.5,.25+s*f*.5,.1],[.25+c*f*.85,y+1.3,.25+s*f*.85,.06],[.25+c*f*1.2,y+1.5,.25+s*f*1.2,.01]]}); }
    return tubes(T, list);
  },
  bent(T, random) { // 風でかたむいた低い木
    const parts = [[tubes(T, [{sides:6, shade:() => .9, points:[[0,-.4,0,.24],[.1,.8,0,.2],[.6,1.7,0,.15],[1.4,2.3,0,.08],[2,2.5,0,.02]]}]), () => [.34, .27, .22]]];
    for (let i = 0; i < 7; i++) parts.push([new T.IcosahedronGeometry(.42+random()*.32, 1).scale(1.5, .55, 1).translate(.8+i*.26, 2.2+random()*.5, (random()-.5)*1.1), (x, y) => { const v = .7+.5*step(1.9, 2.9, y); return [.13*v, .26*v, .17*v]; }]);
    return merge(T, parts);
  },
  pine(T, random) { // 雪をかぶった針葉樹
    const parts = [[new T.CylinderGeometry(.13, .24, 1.6, 6).translate(0, .5, 0), () => [.2, .13, .09]]];
    for (let i = 0; i < 5; i++) {
      const r = 1.75-i*.3, y = 1.2+i*1.05, g = new T.ConeGeometry(r, 1.75, 9, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) p.setY(k, p.getY(k)-(k%2 ? .26 : 0)+random()*.1);
      g.computeVertexNormals(); parts.push([g.rotateY(i).translate(0, y+.6, 0), (x, yy, z) => { const d = Math.hypot(x, z)/r; return step(.1, .95, d) > .75 ? [.1, .19, .17] : [.82, .9, 1]; }]);
    }
    return merge(T, parts);
  },
  mound:(T, random) => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i)*.34+.05*random()); g.computeVertexNormals(); return merge(T, [[g, ramp([.86, .86, .9], [1.05, 1.05, 1.05], 0, .3)]]); },
  cactus(T) { // うね入りの柱サボテン
    const tube = (points, r) => { const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), g = new T.TubeGeometry(curve, 10, r, 14, false), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const rib = (i%15)%2 ? .8 : 1.08; p.setXYZ(i, p.getX(i)-n.getX(i)*r*(1-rib), p.getY(i), p.getZ(i)-n.getZ(i)*r*(1-rib)); } g.computeVertexNormals(); return g; };
    const paint = (x, y) => { const v = .75+.13*y; return [v, v, v]; };
    return merge(T, [[tube([[0,-.2,0],[0,1.5,0],[.03,3.1,0]], .34), paint], [new T.SphereGeometry(.33, 12, 7).translate(.03, 3.1, 0), paint], [tube([[.2,1.2,0],[.85,1.25,0],[1,1.6,0],[1,2.4,0]], .2), paint], [new T.SphereGeometry(.2, 10, 6).translate(1, 2.4, 0), paint],
      [tube([[-.2,1.7,0],[-.7,1.75,.1],[-.84,2.05,.1],[-.84,2.7,.1]], .17), paint], [new T.SphereGeometry(.17, 10, 6).translate(-.84, 2.7, .1), paint], [new T.SphereGeometry(.12, 6, 5).translate(.05, 3.5, 0), () => [2.2, .55, .9]]]);
  },
  mesa(T, random) { // 遠くの平らな岩山（横しま）
    const g = new T.CylinderGeometry(5, 7.5, 15, 13, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = 1+.1*Math.sin(p.getY(i)*1.7)+.12*Math.sin(Math.atan2(p.getZ(i), p.getX(i))*3)+.05*random(); p.setX(i, p.getX(i)*v); p.setZ(i, p.getZ(i)*v); }
    g.computeVertexNormals(); return merge(T, [[g.translate(0, 5.5, 0), (x, y) => { const v = .85+.2*Math.sin(y*1.9)+.08*Math.sin(y*4.3); return [v, v, v]; }]]);
  },
  palm(T, random) { // 幅の広い葉の南国の木
    const parts = [[tubes(T, [{root:true, sides:7, shade:() => 1, points:[[0,-.5,0,.4],[0,.6,0,.28],[.25,2.4,.1,.22],[.6,4.2,.1,.18],[.7,5.2,.1,.15]]}]), (x, y) => { const v = .8+.25*Math.sin(y*9); return [.42*v, .33*v, .2*v]; }]];
    for (let i = 0; i < 11; i++) {
      const a = i*2.4, long = 2.3+random()*.9, up = .9-i*.13, pos = [], index = [], c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k <= 6; k++) { const u = k/6, r = long*u, y = 5.15+up*r-.42*r*r*.55, w = .52*Math.sin(Math.PI*Math.min(1, u*1.05+.06))*(k%2 ? 1 : .68); for (const e of [-1, 0, 1]) pos.push(.7+c*r-s*w*e, y-(e ? .16 : 0), .1+s*r+c*w*e); if (k) for (const e of [0, 1]) { const o = k*3+e; index.push(o-3, o-2, o, o, o-2, o+1); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); parts.push([g.toNonIndexed(), (x, y, z) => { const v = .7+.35*step(3.4, 5.6, y); return [.17*v, .4*v, .12*v]; }]);
    }
    return merge(T, parts);
  },
  fern(T, random) {
    const parts = [];
    for (let i = 0; i < 9; i++) { const a = i*2.4, long = .9+random()*.5, pos = [], index = [], c = Math.cos(a), s = Math.sin(a); for (let k = 0; k <= 4; k++) { const u = k/4, r = long*u, y = .9*u-.75*u*u, w = .17*Math.sin(Math.PI*Math.min(1, u+.12)); for (const e of [-1, 1]) pos.push(c*r-s*w*e, y, s*r+c*w*e); if (k) { const o = k*2; index.push(o-2, o-1, o, o, o-1, o+1); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); parts.push([g.toNonIndexed(), (x, y, z) => { const v = .55+.6*Math.hypot(x, z); return [.16*v, .42*v, .12*v]; }]); }
    return merge(T, parts);
  },
  column:(T, random) => pillarGeometry(T, random),
  statue(T) { // 台の上の、けものの石像
    const v = k => (x, y) => { const s = k*(.72+.12*y); return [s, s, s]; }, box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), ball = (r, a, b, c, x, y, z) => new T.SphereGeometry(r, 9, 7).scale(a, b, c).translate(x, y, z);
    return merge(T, [[box(1.5, .7, 1.7, 0, .3, 0), v(1)], [box(1.7, .16, 1.9, 0, .72, 0), v(1.1)], [ball(.55, .85, 1.25, .9, 0, 1.45, -.15), v(1)], [ball(.4, 1, .95, 1.05, 0, 2.35, .2), v(1.05)], [box(.3, .26, .34, 0, 2.24, .62), v(1.05)], [box(.24, .9, .3, .26, 1.2, .42), v(1)], [box(.24, .9, .3, -.26, 1.2, .42), v(1)], [new T.ConeGeometry(.13, .42, 4).translate(.24, 2.8, .12), v(1.1)], [new T.ConeGeometry(.13, .42, 4).translate(-.24, 2.8, .12), v(1.1)]]);
  },
  tomb(T) { // 丸い頭の墓石
    const stone = (x, y) => { const v = .7+.3*step(0, 1.4, y); return [v, v, v]; };
    return merge(T, [[new T.BoxGeometry(1.15, .22, .6).translate(0, .08, 0), stone], [new T.BoxGeometry(.86, .95, .24).translate(0, .6, 0), stone], [new T.CylinderGeometry(.43, .43, .24, 14, 1, false, 0, Math.PI).rotateX(Math.PI/2).rotateZ(Math.PI/2).translate(0, 1.07, 0), stone], [new T.BoxGeometry(.1, .5, .03).translate(0, .85, .13), () => [.35, .34, .4]], [new T.BoxGeometry(.32, .09, .03).translate(0, .95, .13), () => [.35, .34, .4]]]);
  },
  candle(T) { // 石の燭台と、消えない火
    const stone = () => [.42, .4, .46]; return merge(T, [[new T.CylinderGeometry(.24, .32, .16, 8).translate(0, .08, 0), stone], [new T.CylinderGeometry(.07, .1, 1.05, 7).translate(0, .62, 0), stone], [new T.CylinderGeometry(.24, .12, .16, 9).translate(0, 1.2, 0), stone], [new T.CylinderGeometry(.09, .1, .28, 8).translate(0, 1.4, 0), () => [1.1, 1.02, .85]], [new T.ConeGeometry(.09, .36, 6).translate(0, 1.72, 0), ramp([3, 2.3, 1.1], [3, 1.3, .3], 1.55, 1.85)]]);
  },
  ember:T => merge(T, [[new T.IcosahedronGeometry(.5, 0).scale(1.2, .35, 1), ramp([1, .9, .8], [.35, .2, .15], .02, .16)]]),
  vent(T) { return merge(T, [[new T.CylinderGeometry(.55, 1.5, .8, 11, 2, true).translate(0, .3, 0), ramp([.9, .9, .9], [1.15, 1, .9], 0, .7)], [new T.CircleGeometry(.6, 11).rotateX(-Math.PI/2).translate(0, .42, 0), () => [2.6, .75, .15]]]); },
  spire(T, random) { // 雲から突き出す岩の塔
    const g = new T.CylinderGeometry(1.6, 6, 34, 9, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = 1+.2*Math.sin(p.getY(i)*.6+Math.atan2(p.getZ(i), p.getX(i))*2)+.12*random(); p.setX(i, p.getX(i)*v+Math.sin(p.getY(i)*.12)*1.5); p.setZ(i, p.getZ(i)*v); }
    g.computeVertexNormals(); return merge(T, [[g.translate(0, 3, 0), (x, y) => { const v = .7+.35*step(-6, 18, y); return y > 17 ? [.5*v, .95*v, .6*v] : [v, v, v]; }]]);
  },
  cap:T => merge(T, [[0, 0, 1], [.45, .2, .6], [-.3, .4, .5]].flatMap(([x, z, s]) => [[new T.CylinderGeometry(.07*s, .12*s, .9*s, 6).translate(x, .4*s, z), () => [.75, .8, .7]], [new T.SphereGeometry(.42*s, 10, 5, 0, 6.2832, 0, 1.6).scale(1, .65, 1).translate(x, .8*s, z), ramp([.55, .55, .55], [1.1, 1.1, 1.1], .75*s, 1.05*s)]])),
  ribs:T => bonesGeometry(T),
};

// ---------- 水・溶岩・氷・雲の色（GLSL で col と alpha を決める） ----------
const PAINT = {
  lava:`vec2 q=p*.34;float n=sin(q.x*2.+sin(q.y*1.7+time*.22)*1.5)+sin(q.y*2.3-time*.26+sin(q.x*1.3)*1.4)+.5*sin(p.x*1.9+time*.4)*sin(p.y*1.7-time*.2);
        float k=smoothstep(-1.1,1.7,n);vec3 col=mix(vec3(.20,.02,.01),vec3(1.,.27,.02),k);col=mix(col,vec3(1.,.78,.26),smoothstep(.74,1.,k));float alpha=1.;`,
  pool:`float f=.2+.7*pow(1.-clamp(-see.y,0.,1.),3.);vec3 col=mix(vec3(.02,.13,.17),back*1.2,f)+.10*vec3(.3,.9,1.)*pow(max(0.,sin(p.x*1.1+sin(p.y*.9+time*.5)*1.5)*sin(p.y*1.2-time*.3)),4.);float alpha=smoothstep(0.,.1,vD)*.82;`,
  ice:`float f=.15+.5*pow(1.-clamp(-see.y,0.,1.),3.);float a=abs(sin(p.x*.31+sin(p.y*.43)*1.9)),b=abs(sin(p.y*.37+sin(p.x*.29)*2.1));float crack=smoothstep(.035,0.,min(a,b))*calm;
        vec3 col=mix(mix(vec3(.52,.74,.88),vec3(.72,.88,.96),.5+.5*sin(p.x*.5)*sin(p.y*.4)),back,f)+crack*.35;float alpha=smoothstep(0.,.05,vD)*.92;`,
  cloud:`vec2 q=p*.045+vec2(time*.012,time*.007);float n=sin(q.x*2.+sin(q.y*1.6)*1.4)+sin(q.y*2.4+sin(q.x*1.9)*1.3)+.5*sin(q.x*5.3+q.y*2.)+.4*sin(q.y*6.1-q.x*3.);
        vec3 col=haze*mix(.80,1.12,smoothstep(-1.8,1.9,n));float alpha=smoothstep(0.,2.2,vD);`,
};

function shape(field, look) {
  const {stream, creekWide} = field, wall = look.wall, lakes = (look.lake || []).map(([x, y, rx, ry]) => ({x:field.X(x), z:field.Z(y), rx:rx*TILE, rz:ry*TILE})), river = look.river, edge = field.creek ? field.dry : field.land;
  const lake = (x, z) => { let d = 9; for (const o of lakes) d = Math.min(d, (Math.hypot((x-o.x)/o.rx, (z-o.z)/o.rz)-1)*Math.min(o.rx, o.rz)+.3*Math.sin(x*.9)+.3*Math.sin(z*1.1)); return d; };
  const deep = river === 'void' ? 9 : 1.9, rough = (x, z) => .6*Math.sin(x*.21+z*.17)+.45*Math.sin(z*.37-x*.13+1)+.25*Math.sin(x*.71+z*.53);
  function height(x, z) {
    const out = -edge(x, z); let h = 0;
    if (out > 0) {
      const n = rough(x, z);
      if (wall.kind === 'drop') h = -wall.tall*step(.2, 2.4, out+n*.4)-.6*n*step(1, 4, out);
      else if (wall.kind === 'dune') h = wall.tall*(.75+.35*n)*step(-.4, 7.5, out)+wall.back*step(16, 42, out);
      else { const tall = wall.tall*(1+.2*n), first = wall.sheer ? step(0, .7, out) : wall.soft ? step(-.2, 3.4, out) : .7*step(0, 1.5, out)+.3*step(2.4, 5, out+n); h = tall*first+(wall.sheer ? 0 : .5*n*step(2, 7, out))+wall.back*step(8, 38, out); }
      if (field.creek) h *= step(creekWide+.6, creekWide+(wall.sheer ? 1.5 : 7), stream(x, z));
    }
    if (field.creek) { const bank = creekWide+(river === 'void' ? 0 : .35*Math.sin(x*.6+z*.4)+.25*Math.sin(z*1.1-x*.5)); h = mix(h, -deep, 1-step(bank-(river === 'void' ? .5 : 1.7), bank+.1, stream(x, z))); }
    return out <= 0 && lakes.length ? h-.24*(1-step(-1.4, .1, lake(x, z))) : h;
  }
  function dirt(x, z) {
    const n = 1.3*Math.sin(x*.38+z*.19+1)+1*Math.sin(z*.49-x*.22+2)+.6*Math.sin(x*.93+z*.82); let d = 1-step(1.3, 4.3, field.trail(x, z)+n);
    for (const a of field.areas) d = Math.max(d, (a.kind === 'area' ? .72 : 1)*(1-step(.28, .62, Math.hypot((x-a.x)/a.rx, (z-a.z)/a.rz)+n*.05)));
    return field.map.rooms ? d*.9 : d;
  }
  if (look.sea) field.wet = (x, z) => field.land(x, z) < -.6;
  return {height, dirt, bed:() => 0, lake, edge};
}

function falling(T, random, time, rain, count) { // 雨の筋・雪の粒。カメラのまわりだけに降らせる
  const pos = []; for (let i = 0; i < count; i++) { const p = [random()*30, random()*14, random()*30]; pos.push(...p, 0); if (rain) pos.push(...p, 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos.filter((v, i) => i%4 !== 3), 3)); g.setAttribute('end', new T.Float32BufferAttribute(pos.filter((v, i) => i%4 === 3), 1));
  const material = new T.ShaderMaterial({transparent:true, depthWrite:false, fog:false, uniforms:{time},
    vertexShader:`attribute float end;uniform float time;varying float vA;void main(){vec3 p=position;float s=${rain ? '15.' : '1.1'}+mod(position.x*7.,1.)*${rain ? '3.' : '.5'};
      p.y=mod(p.y-time*s,14.);p.x+=${rain ? '-p.y*.12' : 'sin(time*.7+position.z)*.6'};p.xz=mod(p.xz-cameraPosition.xz,30.)-15.+cameraPosition.xz;p.y+=cameraPosition.y-5.+end*.55;p.x-=end*.07;
      vec4 v=viewMatrix*vec4(p,1.);vA=smoothstep(15.,8.,-v.z)*smoothstep(.8,2.5,-v.z)*(1.-end*.8);gl_PointSize=clamp(46./max(-v.z,.1),2.,8.);gl_Position=projectionMatrix*v;}`,
    fragmentShader:rain ? 'varying float vA;void main(){gl_FragColor=vec4(.82,.88,.96,vA*.42);}' : 'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,1.,1.,(1.-smoothstep(.3,1.,d))*vA*.9);}'});
  const mesh = rain ? new T.LineSegments(g, material) : new T.Points(g, material); mesh.frustumCulled = false; mesh.renderOrder = 4; return mesh;
}

function place(T, scene, tex, time, field, look, form, lite) {
  const random = seeded(field.map.seed*31+7), rnd = (a, b) => a+random()*(b-a), find = finder(field, random, form.height, form.edge), {height, dirt} = form, small = [], far = [], shadows = [];
  const add = (list, geometry, material, items) => { const made = scatter(T, scene, geometry, material, items, block); list.push(...made); return made; };
  const solid = kind => field.solids.filter(o => o.kind === kind), rock = natureMaterial(T, tex, 'rock', look.land), clear = (x, z) => !field.creek || field.stream(x, z) > field.creekWide+1.2;
  const inside = (x, z) => field.room(x, z);
  const spots = {
    wall:n => find(n, 2.2, (x, z, d) => d < -1.4 && d > -12 && clear(x, z), 60), edge:n => find(n, 2.4, (x, z, d) => d < -.35 && d > -1.5 && clear(x, z), 160), far:n => find(n, 17, (x, z, d) => d < -20, 60),
    trail:n => find(n, 3, (x, z, d) => d > .4 && inside(x, z) > .5 && field.trail(x, z) > 2.2 && field.areas.every(a => Math.hypot(x-a.x, z-a.z) > 6), 60),
    over:n => find(n, 3, (x, z, d) => d > -6, 40).map(o => ({...o, y:look.ceiling || 15})),
    solid:() => solid('tree').map(o => ({x:o.x, y:0, z:o.z, turn:random()*6.28})), lamps:() => (field.map.lamps || []).map(([x, y]) => ({x:field.X(x), y:0, z:field.Z(y), turn:0})),
    spots:(n, prop) => prop.spots.map(([x, y]) => ({x:field.X(x), y:0, z:field.Z(y), turn:random()*6})),
  };
  for (const prop of look.props) {
    const list = spots[prop.on](Math.round((prop.n || 0)*(lite && prop.n > 60 ? .6 : 1)), prop), low = prop.on === 'trail', sunk = prop.on === 'far' && look.wall.kind === 'drop';
    if (!list.length) continue;
    for (const o of list) { const s = rnd(...prop.size), v = rnd(.86, 1.12); o.s = [s*rnd(.92, 1.1), s*rnd(.92, 1.18), s*rnd(.92, 1.1)]; o.tint = prop.tint.map(c => c*v); if (sunk) o.y = (look.sea?.level || 0)-4; else if (prop.on === 'wall' || prop.on === 'edge') o.y -= .12*s; }
    const glow = prop.glow ? new T.Color(...prop.tint.map(c => Math.min(1, c)*prop.glow*.45)) : 0x000000;
    const made = add(prop.on === 'far' ? far : small, SHAPES[prop.shape](T, random), new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide, emissive:glow}), list); if (!low && prop.on !== 'over' && prop.on !== 'far' && !prop.glow) shadows.push(...made);
  }
  const gray = () => { const v = rnd(.85, 1.05); return [v, v, v]; }, rocks = solid('rock').map(o => ({x:o.x, y:o.r*.12, z:o.z, turn:random()*6.28, s:[o.r*1.12, o.r*1.05, o.r*1.12], tint:gray()}));
  if (!field.map.rooms) for (const o of find(120, 5, (x, z, d) => d < -.4 && d > -5 && clear(x, z))) { const s = rnd(.5, 1.5); rocks.push({...o, y:o.y-.1, s:[s*rnd(.9, 1.4), s*rnd(.6, 1), s*rnd(.9, 1.3)], tint:gray()}); }
  if (rocks.length) shadows.push(...add(small, rockGeometry(T, random), rock, rocks));
  const plain = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}), one = (o, turn, s = 1) => ({x:o.x, y:0, z:o.z, turn, s:[s, s, s]});
  shadows.push(...add(small, tentGeometry(T), plain, field.tents.map(t => one(t, t.turn))), ...add(small, bonesGeometry(T), plain, field.bones.map((b, i) => one(b, i*2+.6, 1.15))));
  const pillars = solid('pillar'); if (pillars.length) shadows.push(...add(small, SHAPES[look.pillar || 'column'](T, random), new T.MeshLambertMaterial({vertexColors:true}), pillars.map(o => ({...one(o, random()*6.28), tint:look.stone || [.5, .48, .54]}))));
  for (const b of field.bridges) shadows.push(...add(small, bridge(T, b, look.river), plain, [one(b, b.turn)]));
  const flame = campFire(T, scene, field, plain, add, small);
  const blade = look.blade || [.2, .24, .06], grass = look.grass ? find(Math.round(look.grass*(lite ? .55 : 1)), 0, (x, z, d) => d > -2.4 && Math.abs(height(x, z)) < 1.2 && random() > 1.05*dirt(x, z) && Math.sin(x*.29+z*.14+1)+Math.sin(z*.33-x*.17)+rnd(-1.4, 1.4) > -.2) : [];
  for (const o of grass) { const s = rnd(.8, 1.5), v = rnd(.8, 1.15); o.s = [s*.9, s*rnd(.9, 1.3), s*.9]; o.tint = blade.map(c => c*v*rnd(.9, 1.1)); }
  for (const mesh of shadows) mesh.castShadow = true;
  return {tufts:grass.length ? growGrass(T, scene, time, lite, grass) : [], near:[], far:[], small:[...small, ...(look.sea || look.wall.kind === 'dune' ? [] : far)], flame, find};
}

function bridge(T, {wide, long}, river) { // 石の橋（黒い岩、または切り石）
  const parts = [], n = Math.ceil(long*2/1.5), tone = river === 'lava' ? [.26, .21, .2] : [.42, .39, .5];
  for (let i = 0; i < n; i++) { const v = .85+.3*((i*37)%10)/10; parts.push([new T.BoxGeometry(wide*2+.3, .5, long*2/n-.06).translate(0, -.24-.03*(i%3), (i+.5)/n*long*2-long), () => tone.map(c => c*v)]); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) parts.push([new T.BoxGeometry(.34, .75, .5).translate(s*(wide+.1), .2, (i/3-.5)*long*1.7), () => tone.map(c => c*1.25)]);
  return merge(T, parts);
}

export function buildStage({T, scene, stage:key, lite = false}) {
  const look = WILD_LOOKS[key], DIR = `./img/3d/stages/${key}/`, field = createField(key), form = shape(field, look), random = seeded(field.map.seed);
  useLift(field.lift, field.liftGLSL); patchShaders(T);
  const picture = name => DIR+name+'.webp', tone = look.dirtTone ? `base*=mix(vec3(1.),${look.dirtTone},smoothstep(.3,.7,vSplat.x));` : '';
  look.land = {name:key, ...look.land, land:tone+(look.land.land || '')};
  const time = {value:0}, tex = loadTextures(T, {grass:[picture('grass'), 0x777777], dirt:[picture(look.dirtFrom || 'dirt'), 0x777777], cliff:[picture(look.cliffFrom || 'cliff'), 0x666666], stone:[picture('stone'), 0x888888]});
  const {light} = look, sky = buildSky(T, {file:picture('far'), ...look.sky}); scene.add(sky); scene.userData.sky = sky;
  lightUp(T, scene, {...light, fog:[light.fog[0], light.fog[1], lite ? light.fog[2]*.88 : light.fog[2]]});
  const land = natureMaterial(T, tex, 'land', look.land), ground = buildGround(T, scene, land, field, form, lite), green = place(T, scene, tex, time, field, look, form, lite);
  const water = (level, paint, height, extra = {}) => scene.add(buildWater(T, sky, {level, height, size:field.size, cell:lite ? 2.8 : 2, time, haze:light.fog[0], thick:[light.fog[1]*1.4, light.fog[2]], low:.24, paint:PAINT[paint], ...extra}));
  if (look.river && look.river !== 'void') water(-.75, look.river, (x, z) => field.stream(x, z) < field.creekWide+2 ? form.height(x, z) : 1);
  if (look.water) water(-.05, look.water.paint, (x, z) => form.lake(x, z) < 1 ? form.height(x, z) : 1);
  if (look.sea) water(look.sea.level, 'cloud', form.height, {open:[60, 180, 420], haze:new T.Color(...look.sea.color), thick:[70, 260]});
  if (look.ceiling) { // 洞窟の天井
    const {size} = field, g = new T.PlaneGeometry(size.x+60, size.z+60, 90, 50).rotateX(Math.PI/2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, look.ceiling+1.6*Math.sin(p.getX(i)*.19)*Math.sin(p.getZ(i)*.23)+.9*Math.sin(p.getX(i)*.47+p.getZ(i)*.31));
    g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.count*3).fill(.62), 3)); scene.add(new T.Mesh(g, natureMaterial(T, tex, 'rock', look.land)));
  }
  if (look.mist) { const spots = green.find(lite ? 45 : 80, 13, (x, z, d) => look.mist.inside ? d > -14 && d < 3 : d < -4 && d > -34).map(({x, z}, i) => ({x, z, y:(look.sea ? look.sea.level+1.5 : .9)+field.lift(x, z), w:8+i*7%6, h:2})); if (spots.length) scene.add(mistBanks(T, spots, time, {color:look.mist.color, alpha:look.mist.alpha, sway:3})); }
  const count = lite ? 45 : 95, dots = floating(T, random, time, count, look.dots); scene.add(dots);
  if (look.rain || look.fall) scene.add(falling(T, random, time, look.rain, lite ? 260 : 620));
  return fieldStage({T, field, height:form.height, time, ground, green, lite, after:p => { dots.material.uniforms.base.value = field.lift(p.x, p.z); }, quality:ratio => dots.geometry.setDrawRange(0, Math.ceil(count*ratio))});
}
