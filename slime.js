// ===== スライム：三面図から作った半透明の体と、中に浮く核 =====
// 体は輪郭（slime-shape.js）を回して作った1枚の面で、毎フレーム頂点を動かしてゼリーのように揺らす。
// 見た目だけで、当たりや強さには関わらない。
import {HEIGHT, ROWS} from './slime-shape.js?v=0.77.0';

const COLS = 48, CORE_Y = .43, CORE_R = .115;

export function createSlimes({T, joint, clamp}) {
  const rest = shape();
  const map = new T.TextureLoader().load('./img/3d/mobs/slime.jpg?v=0.77.0');
  map.colorSpace = T.SRGBColorSpace; map.wrapS = T.RepeatWrapping; map.anisotropy = 4;
  const gel = new T.MeshLambertMaterial({map, emissive:0xffffff, emissiveMap:map, emissiveIntensity:.62, transparent:true});
  // 正面は透けて核が見え、ふちは濃い
  gel.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
      gl_FragColor.a *= mix(.56, .97, smoothstep(.08, .7, rim));`);
  };
  // 輪郭は体のあとに描く（先に描くと、透けた体の奥に黒い面が見えてしまう）
  const line = new T.MeshBasicMaterial({color:0x1d3f5e, side:T.BackSide, transparent:true, depthWrite:false});
  line.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal)*.016;');
  };
  const ball = new T.SphereGeometry(1, 24, 16), coreLine = new T.MeshBasicMaterial({color:0x143a56, side:T.BackSide});
  // 核：絵と同じく、どこから見ても左上に光、右下に照り返し
  const coreMat = new T.MeshLambertMaterial({color:0x1d4f78, emissive:0x10304e});
  coreMat.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 cn = normalize(vNormal);
      gl_FragColor.rgb = mix(gl_FragColor.rgb*(.75+.35*cn.y), vec3(.42,.36,.66), .35*smoothstep(.2,.9,dot(cn, normalize(vec3(.6,-.6,.4)))));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.95,1.,1.), smoothstep(.95,.965,dot(cn, normalize(vec3(-.42,.5,.76)))));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.7,.93,1.), .8*smoothstep(.982,.99,dot(cn, normalize(vec3(.5,-.52,.69)))));`);
  };

  function shape() {
    const pos = [], uv = [], idx = [], n = ROWS.length;
    ROWS.forEach(([y, cx, rx, rz, foot], i) => {
      for (let j = 0; j <= COLS; j++) {
        const a = j/COLS*Math.PI*2, f = foot*(.5+.5*Math.cos(a*6))**1.6;
        pos.push(cx+(rx+f)*Math.cos(a), y, (rz+f)*Math.sin(a)); uv.push(j/COLS, 1-i/(n-1));
      }
    });
    const cap = (row, y, v) => { pos.push(ROWS[row][1], y, 0); uv.push(.25, v); return pos.length/3-1; };
    const top = cap(0, HEIGHT, 1), low = cap(n-1, 0, .02), at = (i, j) => i*(COLS+1)+j;
    for (let j = 0; j < COLS; j++) {
      idx.push(top, at(0, j+1), at(0, j), low, at(n-1, j), at(n-1, j+1));
      for (let i = 0; i < n-1; i++) idx.push(at(i, j), at(i, j+1), at(i+1, j), at(i, j+1), at(i+1, j+1), at(i+1, j));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal, v = new T.Vector3();      // つなぎ目の向きをそろえる
    for (let i = 0; i < n; i++) {
      const a = at(i, 0), b = at(i, COLS);
      v.set(N.getX(a)+N.getX(b), N.getY(a)+N.getY(b), N.getZ(a)+N.getZ(b)).normalize();
      N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
    }
    g.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), 1.6);   // 揺れても画面の端で消えないように
    return g;
  }

  function build() {
    const o = new T.Group(), J = {}, body = J.body = joint('body', o, 0, 0, 0);
    const geo = rest.clone(); geo.boundingSphere = rest.boundingSphere.clone();
    geo.attributes.position.setUsage(T.DynamicDrawUsage);
    const skin = new T.Mesh(geo, gel), edge = new T.Mesh(geo, line); skin.renderOrder = -2; edge.renderOrder = -1;  // 土煙などより先に描く
    body.add(skin, edge);
    const core = J.core = joint('core', body, 0, CORE_Y, 0);
    for (const [mat, r] of [[coreMat, CORE_R], [coreLine, CORE_R*1.1]]) { const b = new T.Mesh(ball, mat); b.scale.setScalar(r); core.add(b); }
    return {o, J, kind:'slime', geo, soft:{sy:1, vy:0, x:0, z:0, vx:0, vz:0, cy:0, cvy:0, splat:0, px:null, pz:null}, dispose:() => geo.dispose()};
  }

  function bend(m, sy, splat, air, ripple, most = 2) {
    const {geo, soft:q} = m.rig, from = rest.attributes.position.array, P = geo.attributes.position, to = P.array;
    const wide = Math.min(most, 1/Math.sqrt(sy));
    for (let i = 0; i < to.length; i += 3) {
      const h = from[i+1]/HEIGHT, low = (1-h)*(1-h), a = Math.atan2(from[i+2], from[i]);
      const k = wide*(1+splat*low-air*.24*low+ripple*Math.sin(h*9-m.idle*9)*(1-h*.6)+.012*Math.sin(a*3+m.idle*2.3)*h);
      const lean = h*h;
      to[i] = from[i]*k+q.x*lean; to[i+2] = from[i+2]*k+q.z*lean;
      to[i+1] = from[i+1]*sy*(1-(q.x*from[i]+q.z*from[i+2])*lean*.5);
    }
    P.needsUpdate = true;
  }

  function animate(m, dt) {
    const J = m.J, q = m.rig.soft, hopU = m.moving ? Math.abs(Math.sin(m.idle*6)) : 0;
    let want = 1+Math.sin(m.idle*3)*.035, y = 0, air = 0, ripple = .008;
    if (m.moving) { want = .86+hopU*.24; y = hopU*.22; air = hopU*.6; }
    if (m.state === 'wind') { want = .66+Math.sin(m.t*32)*.03; ripple = .022; }       // つぶれて力をためる
    if (m.state === 'strike') {
      const u = clamp(m.t/.5, 0, 1);
      y = Math.sin(u*Math.PI)*1.4; air = Math.sin(u*Math.PI); want = u < 1 ? 1.24 : .5;  // のび上がって、着地でつぶれる
      if (u >= 1) { if (!m.splashed) { m.splashed = true; q.splat = .5; } ripple = .03; }
    } else m.splashed = false;
    if (m.state === 'hit') { ripple = .045*(1-clamp(m.t/.32, 0, 1)); want = .84; }
    // 体が動いた向きと逆へ、先っぽが遅れてなびく
    const dx = q.px == null ? 0 : m.x-q.px, dz = q.px == null ? 0 : m.z-q.pz, s = Math.sin(m.yaw), c = Math.cos(m.yaw), inv = 1/Math.max(dt, .004);
    q.px = m.x; q.pz = m.z;
    const lim = v => clamp(v*inv*.045, -.3, .3), wx = -lim(dx*c-dz*s), wz = -lim(dx*s+dz*c);
    for (let left = Math.min(dt, .1); left > 1e-5; left -= .016) {
      const h = Math.min(left, .016);
      q.vy += ((want-q.sy)*420-q.vy*15)*h; q.sy += q.vy*h;
      q.vx += ((wx-q.x)*150-q.vx*9)*h; q.x += q.vx*h; q.vz += ((wz-q.z)*150-q.vz*9)*h; q.z += q.vz*h;
      const cw = CORE_Y*q.sy-CORE_Y; q.cvy += ((cw-q.cy)*110-q.cvy*8)*h; q.cy += q.cvy*h;  // 核は少し遅れて揺れる
    }
    q.sy = clamp(q.sy, .42, 1.45); q.splat *= Math.exp(-dt*5);
    J.body.position.y = y;
    J.core.position.set(q.x*.3, Math.max(CORE_R*1.2, CORE_Y+q.cy), q.z*.3);
    bend(m, q.sy, q.splat, air, ripple);
  }

  // 倒れると、とけて水たまりになり、核が地面に残る
  function die(m, dt) {
    const J = m.J, q = m.rig.soft, u = clamp(m.t/.7, 0, 1), e = 1-(1-u)*(1-u);
    J.body.position.y *= Math.exp(-dt*12); q.x *= Math.exp(-dt*6); q.z *= Math.exp(-dt*6);
    bend(m, q.sy+(.1-q.sy)*e, .1*e, 0, .03*(1-u), 1.4);
    const fall = Math.max(0, CORE_Y*q.sy*(1-u*u)), hop = u < 1 ? 0 : Math.abs(Math.sin(Math.min(1, (m.t-.7)/.5)*Math.PI))*.09;
    J.core.position.set(0, Math.max(CORE_R, fall)+hop, 0);
  }
  return {build, animate, die};
}
