// ===== 水辺（ステージ4）の雑魚：水棲トカゲ・泡沫クラゲ・川牙ピラニア・滝守の甲殻獣・雷電ウナギ =====
// 体は輪郭の輪をつないだ1枚の面。模様は頂点の色、泳ぐ・くねる動きは頂点シェーダーで曲げる。
// 見た目だけで、当たりや強さには関わらない（それは mobs.js）。
export function createShore({T, toon, clamp}) {
  const C = hex => new T.Color(hex), mix = (a, b, k) => a.clone().lerp(b, clamp(k, 0, 1)), ease = (a, b, k) => a+(b-a)*Math.min(1, k);
  const ss = (a, b, x) => { x = clamp((x-a)/(b-a), 0, 1); return x*x*(3-2*x); }, hump = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t-a)/(b-a)*Math.PI);
  const noise = (x, y, z) => { const n = Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453; return n-Math.floor(n); };

  // ---------- 形を1つにまとめる入れ物 ----------
  class Shape {
    pos = []; col = []; idx = [];
    vert(x, y, z, c) { this.pos.push(x, y, z); this.col.push(c.r, c.g, c.b); return this.pos.length/3-1; }
    rings(rows) { // rows：後ろから前へ並んだ、頂点番号の輪
      const n = rows[0].length;
      for (let i = 0; i+1 < rows.length; i++) for (let j = 0; j < n; j++) { const k = (j+1)%n, a = rows[i], b = rows[i+1]; this.idx.push(a[j], a[k], b[j], a[k], b[k], b[j]); }
    }
    // keys：[z, y, 横の半分, 上の高さ, 下の高さ]（尾から頭へ）。paint(z, 上下 -1〜1, x, y) で色を決める
    loft(keys, paint, seg = 40, ring = 28) {
      const curve = i => new T.CatmullRomCurve3(keys.map(k => new T.Vector3(k[0], k[i], 0)), false, 'centripetal'), curves = [1, 2, 3, 4].map(curve), rows = [];
      for (let i = 0; i <= seg; i++) {
        const p = curves.map(c => c.getPoint(i/seg)), z = p[0].x, [y, w, up, down] = p.map(v => v.y), row = [];
        for (let j = 0; j < ring; j++) {
          const a = j/ring*Math.PI*2, s = Math.sin(a), x = Math.cos(a)*Math.max(.002, w), h = y+s*Math.max(.002, s > 0 ? up : down);
          row.push(this.vert(x, h, z, paint(z, s, x, h)));
        }
        rows.push(row);
        if (i === 0 || i === seg) { const m = this.vert(0, y, z, paint(z, 0, 0, y)); row.forEach((v, j) => { const k = row[(j+1)%ring]; i ? this.idx.push(m, v, k) : this.idx.push(m, k, v); }); } // 先をふさぐ
      }
      this.rings(rows); return this;
    }
    ball([x, y, z], [rx, ry, rz], color, n = 14) {
      const rows = [];
      for (let i = 0; i <= n; i++) { const p = i/n*Math.PI, row = []; for (let j = 0; j < n+4; j++) { const a = j/(n+4)*Math.PI*2, s = Math.sin(p)+1e-4, d = [Math.cos(a)*s, Math.sin(a)*s, -Math.cos(p)]; row.push(this.vert(x+d[0]*rx, y+d[1]*ry, z+d[2]*rz, typeof color === 'function' ? color(...d) : color)); } rows.push(row); }
      this.rings(rows); return this;
    }
    // points に沿った管。radii は太さ
    tube(points, radii, color, ring = 9, seg = 12) {
      const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), rows = [], side = new T.Vector3(.31, .17, .93).normalize();
      for (let i = 0; i <= seg; i++) {
        const u = i/seg, c = path.getPoint(u), t = path.getTangent(u), a = side.clone().cross(t).normalize(), b = t.clone().cross(a), q = u*(radii.length-1), k = Math.min(radii.length-2, Math.floor(q)), r = radii[k]+(radii[k+1]-radii[k])*(q-k), row = [];
        for (let j = 0; j < ring; j++) { const w = j/ring*Math.PI*2, v = c.clone().addScaledVector(a, Math.cos(w)*r).addScaledVector(b, Math.sin(w)*r); row.push(this.vert(v.x, v.y, v.z, typeof color === 'function' ? color(u) : color)); }
        rows.push(row);
      }
      const cap = (row, p, flip) => { const m = this.vert(...points[p], typeof color === 'function' ? color(p ? 1 : 0) : color); row.forEach((v, j) => { const w = row[(j+1)%row.length]; flip ? this.idx.push(m, w, v) : this.idx.push(m, v, w); }); };
      this.rings(rows); cap(rows[0], 0, true); cap(rows[seg], points.length-1, false); return this;
    }
    // ひれ：付け根の点の列と先の点の列の間に張る。裏表とも見える
    fin(base, tip, from, to) {
      for (const flip of [false, true]) {
        const a = base.map(p => this.vert(...p, from)), b = tip.map(p => this.vert(...p, to));
        for (let i = 0; i+1 < a.length; i++) flip ? this.idx.push(a[i], b[i], a[i+1], a[i+1], b[i], b[i+1]) : this.idx.push(a[i], a[i+1], b[i], a[i+1], b[i+1], b[i]);
      }
      return this;
    }
    cone(at, to, r, color, n = 7) {
      const a = new T.Vector3(...at), t = new T.Vector3(...to), d = t.clone().sub(a).normalize(), u = (Math.abs(d.y) < .9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).cross(d).normalize(), v = d.clone().cross(u), row = [], tip = this.vert(...to, color);
      for (let j = 0; j < n; j++) { const w = j/n*Math.PI*2, p = a.clone().addScaledVector(u, Math.cos(w)*r).addScaledVector(v, Math.sin(w)*r); row.push(this.vert(p.x, p.y, p.z, color)); }
      row.forEach((p, j) => this.idx.push(p, row[(j+1)%n], tip)); return this;
    }
    build() {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx); g.computeVertexNormals(); return g;
    }
  }
  // 輪郭の点をなめらかにつなぐ
  const smooth = (list, n = 26) => { const c = new T.CatmullRomCurve3(list.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'centripetal'); return Array.from({length:n+1}, (_, i) => { const p = c.getPoint(i/n); return [Math.max(.002, p.x), p.y]; }); };
  const store = new Map(), once = (key, make) => { if (!store.has(key)) store.set(key, make().build()); return store.get(key); };

  // ---------- 曲がる材質 ----------
  // wave：[進み, 大きさ, 細かさ, 頭のゆれの割合]　span：[頭の z, 尾の z]　rear：頭を持ち上げる高さ
  const bendOf = (span = [1, -1], k = 3, head = .15) => ({uWave:{value:new T.Vector4(0, 0, k, head)}, uSpan:{value:new T.Vector2(...span)}, uRear:{value:0}});
  function offset(u, z) { const w = u.uWave.value, s = clamp((u.uSpan.value.x-z)/(u.uSpan.value.x-u.uSpan.value.y), 0, 1); return [Math.sin(z*w.z+w.x)*w.y*(w.w+(1-w.w)*s), u.uRear.value*clamp(z/u.uSpan.value.x, 0, 1)**2]; }
  function bent(mat, u, line = 0) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = 'uniform vec4 uWave; uniform vec2 uSpan; uniform float uRear;\n'+s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${line ? `transformed += normalize(normal)*${line.toFixed(4)};` : ''}
        transformed.x += sin(position.z*uWave.z+uWave.x)*uWave.y*mix(uWave.w, 1., clamp((uSpan.x-position.z)/(uSpan.x-uSpan.y), 0., 1.));
        float rearAt = clamp(position.z/uSpan.x, 0., 1.); transformed.y += uRear*rearAt*rearAt;`);
    };
    mat.customProgramCacheKey = () => 'shore'+line; return mat;
  }
  const skinBase = toon(0xffffff), still = bendOf();
  function skin(rig, parent, geo, {u = still, line = .012, clear = 0, glow = 0} = {}) {
    const mat = skinBase.clone(); mat.vertexColors = true; if (glow) { mat.emissive.set(glow); mat.emissiveIntensity = .4; }
    if (clear) { mat.transparent = true; mat.opacity = clear; mat.depthWrite = false; mat.side = T.DoubleSide; }
    rig.mats.push(bent(mat, u)); const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; parent.add(mesh);
    if (line) { const ink = bent(new T.MeshBasicMaterial({color:0x151a20, side:T.BackSide}), u, line); rig.mats.push(ink); const o = new T.Mesh(geo, ink); o.frustumCulled = false; mesh.add(o); }
    return mesh;
  }
  function start(type, u) {
    const o = new T.Group(), body = new T.Group(); o.add(body);
    const rig = {o, J:{body}, kind:'shore', type, u, mats:[], dispose() { for (const m of rig.mats) m.dispose(); }}; return rig;
  }
  const group = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  function eye(shape, at, r, iris, out = 1) { // 横向きの目：白目なし、縦の瞳と光
    const s = Math.sign(at[0]) || 1, [x, y, z] = at;
    shape.ball(at, [r*.8, r, r], C(iris), 12).ball([x+s*r*.52*out, y, z+r*.12], [r*.36, r*.72, r*.34], C(0x0a0a0c), 10).ball([x+s*r*.74*out, y+r*.38, z+r*.34], [r*.17, r*.2, r*.2], C(0xffffff), 8);
  }

  // ---------- 水棲トカゲ ----------
  const TEAL = C(0x2f8c7c), DEEP = C(0x14504e), SAND = C(0xd8dcae), LIME = C(0x8fdc9c);
  function lizard() {
    const u = bendOf([.95, -1.35], 2.6, .1), rig = start('lizard', u), B = rig.J.body;
    const paint = (z, s, x, y) => { let c = mix(SAND, TEAL, ss(-.45, -.1, s)); if (s > -.1) { const band = ss(.35, .9, Math.sin(z*11+Math.abs(x)*6)); c = mix(c, DEEP, band*.75*ss(-.1, .3, s)); if (noise(Math.round(z*17), Math.round(x*19), 1) > .82) c = mix(c, LIME, .6); } return c; };
    skin(rig, B, once('lizard', () => { const g = new Shape();
      g.loft([[-1.36,.16,.004,.004,.004],[-1.15,.17,.03,.05,.045],[-.8,.2,.07,.09,.08],[-.45,.27,.15,.14,.13],[-.1,.32,.235,.18,.18],[.2,.34,.22,.18,.17],[.42,.38,.165,.15,.13],[.58,.42,.2,.15,.08],[.74,.42,.175,.12,.05],[.9,.40,.115,.07,.035],[.97,.39,.03,.02,.015]], paint, 56, 30);
      const n = 18, base = [], tip = []; for (let i = 0; i < n; i++) { const z = .45-i/(n-1)*1.65, h = .13*Math.sin(Math.min(1, i/(n-1)*1.05)*Math.PI)**.6*(i%2 ? .72 : 1.15), top = z > -.1 ? .5+(z > .3 ? .02 : 0) : .5-(-.1-z)*.25; base.push([0, top-.04, z]); tip.push([0, top+h, z-.07]); }
      g.fin(base, tip, C(0x1c6a64), C(0xf08a4a));
      for (const s of [-1, 1]) { g.fin([[s*.16,.46,.46],[s*.18,.40,.44],[s*.16,.34,.44]], [[s*.33,.56,.30],[s*.37,.40,.26],[s*.30,.26,.30]], C(0x1c6a64), C(0xf08a4a)); for (let i = 0; i < 6; i++) g.cone([s*(.165-i*.014), .375, .70+i*.04], [s*(.168-i*.014), .325, .705+i*.04], .014, C(0xfff8e0), 5); }
      return g; }), {u});
    skin(rig, B, once('lizardEyes', () => { const g = new Shape(); for (const s of [-1, 1]) { eye(g, [s*.155,.52,.64], .058, 0xffd84a); g.ball([s*.05,.455,.925], [.012,.012,.012], C(0x0a2a2a), 6); } return g; }), {u, line:0});
    const jaw = rig.J.jaw = group(B, 0, .36, .56);
    skin(rig, jaw, once('lizardJaw', () => new Shape().loft([[-.02,-.02,.12,.02,.07],[.15,-.02,.155,.012,.06],[.3,-.01,.10,.01,.04],[.385,.0,.02,.008,.01]], (z, s) => s > .1 ? C(0x9c3a48) : SAND, 14, 18)));
    rig.J.legs = [[1,.24],[-1,.24],[1,-.36],[-1,-.36]].map(([s, z], i) => { const leg = group(B, s*.19, .30, z); skin(rig, leg, once('lizardLeg'+s, () => { const g = new Shape(); g.tube([[0,0,0],[s*.19,.02,-.03],[s*.25,-.13,.0],[s*.26,-.25,.03]], [.085,.075,.052,.05], v => mix(TEAL, DEEP, v*.7)); g.ball([s*.27,-.265,.06], [.075,.035,.09], DEEP, 8); for (let k = -1; k < 2; k++) g.tube([[s*(.27+k*.045),-.27,.10],[s*(.275+k*.07),-.28,.19]], [.02,.007], C(0xe8e0b0), 6, 4); return g; }), {line:.01}); return {leg, s, ph:(i === 0 || i === 3) ? 0 : Math.PI}; });
    return rig;
  }
  // ---------- 雷電ウナギ ----------
  function eel() {
    const u = bendOf([1.15, -1.5], 3.6, .35), rig = start('eel', u), B = rig.J.body, BLUE = C(0x3c4fc0), NIGHT = C(0x1a2260), PALE = C(0xb8c8f4), VOLT = C(0xffe64a);
    skin(rig, B, once('eel', () => { const g = new Shape();
      g.loft([[-1.52,.14,.004,.05,.05],[-1.2,.15,.04,.09,.08],[-.7,.16,.10,.12,.11],[-.1,.17,.145,.145,.14],[.45,.18,.15,.15,.14],[.8,.2,.15,.14,.11],[1.0,.21,.135,.10,.06],[1.14,.20,.06,.045,.03]],
        (z, s) => { let c = mix(PALE, BLUE, ss(-.55, -.15, s)); c = mix(c, NIGHT, ss(.35, .95, s)); const zig = .12+.2*(2*Math.abs((z*2.6)%1+(z < 0 ? 1 : 0)-.5)-.5); return z < .72 && z > -1.35 && Math.abs(s-zig) < .13 ? VOLT : c; }, 72, 34);
      const line = (y0, dir, from, to, h) => { const n = 26, a = [], b = []; for (let i = 0; i < n; i++) { const z = from+(to-from)*i/(n-1), t = i/(n-1); a.push([0, y0(z), z]); b.push([0, y0(z)+dir*h*Math.sin(Math.min(1, t*1.08+.04)*Math.PI)**.5*(i%2 ? .8 : 1.1), z-.05]); } g.fin(a, b, C(0xd8a020), VOLT); };
      line(z => z > -.7 ? .29 : .29+(z+.7)*.1, 1, .62, -1.5, .17); line(z => z > -.7 ? .06 : .06+(-.7-z)*.05, -1, -.5, -1.5, .06);
      for (const s of [-1, 1]) { g.fin([[s*.13,.22,.66],[s*.14,.17,.63],[s*.13,.12,.60]], [[s*.34,.30,.48],[s*.38,.16,.42],[s*.30,.06,.46]], C(0xd8a020), VOLT); g.tube([[s*.08,.17,1.08],[s*.16,.12,1.2],[s*.2,.16,1.32]], [.013,.009,.003], VOLT, 6, 6); }
      return g; }), {u});
    skin(rig, B, once('eelEyes', () => { const g = new Shape(); for (const s of [-1, 1]) eye(g, [s*.125,.265,.93], .044, 0xffe84a); return g; }), {u, line:0});
    const jaw = rig.J.jaw = group(B, 0, .165, .82);
    skin(rig, jaw, once('eelJaw', () => { const g = new Shape().loft([[-.05,-.01,.10,.015,.06],[.12,-.01,.115,.01,.045],[.25,0,.07,.01,.03],[.31,.005,.015,.006,.008]], (z, s) => s > .1 ? C(0xa03a58) : PALE, 12, 16); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.cone([s*(.095-i*.018),0,.10+i*.05], [s*(.09-i*.018),.05,.105+i*.05], .011, C(0xffffff), 5); return g; }));
    // 電気の筋（攻撃の前後だけ光る）
    const bolt = new T.MeshBasicMaterial({color:0xfff27a, transparent:true, opacity:0, depthWrite:false}); rig.mats.push(bolt);
    rig.J.bolts = [0, 1, 2, 3].map(i => { const b = new T.Mesh(once('bolt', () => { const g = new Shape(); g.tube([[0,0,0],[.12,.14,.03],[.05,.24,-.04],[.2,.42,.02]], [.012,.016,.012,.002], C(0xffffff), 5, 9); return g; }), bolt); b.position.set(0, .25, .7-i*.45); B.add(b); return b; });
    rig.bolt = bolt; return rig;
  }
  // ---------- 川牙ピラニア ----------
  function piranha() {
    const u = bendOf([.42, -.62], 4.2, .06), rig = start('piranha', u), B = rig.J.body, SLATE = C(0x46586c), RED = C(0xd8482e), GOLD = C(0xf6b060);
    skin(rig, B, once('piranha', () => { const g = new Shape();
      g.loft([[-.40,0,.02,.05,.05],[-.30,0,.045,.075,.075],[-.12,0,.10,.19,.19],[.08,0,.135,.25,.235],[.24,.01,.135,.215,.15],[.36,.02,.105,.145,.06],[.43,.02,.05,.07,.03]],
        (z, s, x, y) => { let c = mix(RED, SLATE, ss(-.25, .25, s+z*.5)); c = mix(c, GOLD, ss(-.5, -.95, s)); const n = noise(Math.round(z*34), Math.round(y*34), 3); return n > .7 && z < .2 ? mix(c, C(0xf4d8b0), .35) : z > .17 && z < .2 && Math.abs(s) < .7 ? mix(c, C(0x20242c), .7) : c; }, 40, 28);
      g.fin([[0,.06,-.38],[0,.02,-.40],[0,-.02,-.40],[0,-.06,-.38]], [[0,.27,-.66],[0,.09,-.55],[0,-.09,-.55],[0,-.27,-.66]], RED, C(0x5a1418));
      g.fin([[0,.21,.06],[0,.215,-.02],[0,.18,-.12],[0,.10,-.24]], [[0,.40,-.08],[0,.38,-.17],[0,.30,-.24],[0,.19,-.31]], SLATE, C(0x222c38));
      g.fin([[0,-.18,-.06],[0,-.14,-.16],[0,-.08,-.27]], [[0,-.34,-.18],[0,-.27,-.27],[0,-.16,-.34]], RED, C(0x5a1418));
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.cone([s*(.10-i*.013), -.015+i*.004, .30+i*.018], [s*(.097-i*.013), -.075+i*.004, .305+i*.018], .013, C(0xffffff), 5);
      return g; }), {u, line:.009});
    skin(rig, B, once('piranhaEyes', () => { const g = new Shape(); for (const s of [-1, 1]) eye(g, [s*.112,.085,.27], .05, 0xffd23a); return g; }), {u, line:0});
    const jaw = rig.J.jaw = group(B, 0, -.055, .20);
    skin(rig, jaw, once('piranhaJaw', () => { const g = new Shape().loft([[-.06,-.03,.10,.02,.09],[.08,-.02,.122,.015,.10],[.2,0,.085,.015,.075],[.27,.02,.02,.008,.03]], (z, s) => s > .1 ? C(0x8a2030) : mix(GOLD, RED, ss(-.9, .1, s)), 12, 18); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.cone([s*(.105-i*.015),0,.09+i*.027], [s*(.10-i*.015),.075,.10+i*.027], .015, C(0xffffff), 5); return g; }), {line:.009});
    rig.J.fins = [-1, 1].map(s => { const f = group(B, s*.12, -.06, .12); skin(rig, f, once('piranhaFin'+s, () => new Shape().fin([[0,.04,0],[0,0,0],[0,-.04,0]], [[s*.17,.03,-.10],[s*.19,-.04,-.13],[s*.13,-.10,-.12]], RED, C(0x5a1418))), {line:0}); return {f, s}; });
    return rig;
  }
  // ---------- 滝守の甲殻獣（カニ） ----------
  function crab() {
    const rig = start('crab', still), B = rig.J.body, RUST = C(0xb8562c), BROWN = C(0x5c2a1c), CREAM = C(0xf0dcb4), MOSS = C(0x5c8a4a), STEEL = C(0x7a8890);
    skin(rig, B, once('crab', () => { const g = new Shape();
      g.loft([[-.52,.42,.06,.04,.04],[-.44,.43,.36,.15,.10],[-.22,.44,.60,.27,.15],[.04,.44,.70,.31,.16],[.26,.43,.64,.25,.14],[.40,.41,.46,.14,.10],[.46,.40,.2,.05,.05]],
        (z, s, x, y) => { if (s < -.12) return CREAM; if (s < .1) return BROWN; const cell = Math.sin(x*9)*Math.sin(z*11+Math.abs(x)*3); let c = mix(RUST, BROWN, ss(.25, .8, cell)*.75); if (noise(Math.round(x*12), Math.round(z*12), 5)+s*.25-z*.3 > .98) c = mix(c, MOSS, .85); return c; }, 40, 40);
      for (const [x, y, z, r] of [[0,.74,.0,.11],[.26,.70,.02,.09],[-.26,.70,.02,.09],[.13,.70,-.20,.085],[-.13,.70,-.20,.085],[.42,.60,-.12,.075],[-.42,.60,-.12,.075]]) g.ball([x,y-.02,z], [r*1.15,r*.6,r*1.15], C(0x8a4024), 10).cone([x,y,z], [x*1.06,y+r*1.35,z-r*.4], r*.6, STEEL, 8);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.cone([s*(.30+i*.085), .44, .36-i*.13], [s*(.40+i*.105), .45, .44-i*.12], .045, CREAM, 6);
      for (const s of [-1, 1]) { g.tube([[s*.11,.44,.40],[s*.13,.56,.47]], [.028,.024], BROWN, 7, 4); for (let i = 0; i < 2; i++) g.tube([[s*(.05+i*.03),.37,.42],[s*(.06+i*.04),.31,.48],[s*.03,.27,.46]], [.022,.018,.006], CREAM, 6, 5); }
      return g; }), {line:.015});
    skin(rig, B, once('crabEyes', () => { const g = new Shape(); for (const s of [-1, 1]) { g.ball([s*.135,.60,.49], [.052,.058,.052], C(0x1a1012), 10).ball([s*.135,.60,.522], [.03,.036,.026], C(0xff8a2a), 8).ball([s*.125,.622,.546], [.009,.01,.006], C(0xffffff), 6); } return g; }), {line:.006});
    rig.J.legs = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const leg = group(B, s*.50, .38, .10-i*.21), turn = (.28-i*.42)*s; leg.rotation.y = -turn*.9;
      skin(rig, leg, once('crabLeg'+s, () => new Shape().tube([[0,0,0],[s*.26,.16,0],[s*.38,.14,0]], [.075,.07,.055], RUST, 9, 8).tube([[s*.37,.15,0],[s*.52,-.12,0],[s*.56,-.38,0]], [.058,.04,.006], v => mix(RUST, BROWN, v*1.3), 8, 8).ball([s*.375,.145,0], [.066,.066,.066], CREAM, 8)), {line:.011});
      rig.J.legs.push({leg, s, y:leg.rotation.y, ph:i*2.1+(s > 0 ? Math.PI : 0)});
    }
    rig.J.claws = [-1, 1].map(s => { const big = s > 0 ? 1.2 : 1, arm = group(B, s*.50, .42, .26);
      skin(rig, arm, once('crabArm'+s, () => new Shape().tube([[0,0,0],[s*.20,.05,.10],[s*.20,.02,.27]], [.085,.09,.07], v => mix(BROWN, RUST, v), 9, 8)));
      const hand = group(arm, s*.19, .02, .29); hand.scale.setScalar(big); hand.rotation.y = -s*.55;
      const shell = (z, q) => q < -.35 ? CREAM : z > .33 ? mix(RUST, CREAM, ss(.33, .5, z)) : mix(RUST, BROWN, ss(.3, .9, q)*.7);
      skin(rig, hand, once('crabHand', () => { const g = new Shape().loft([[-.08,0,.05,.05,.05],[.04,0,.13,.15,.14],[.2,-.02,.14,.15,.15],[.34,-.08,.085,.07,.09],[.48,-.07,.05,.045,.05],[.60,-.02,.01,.01,.01]], shell, 26, 20); for (let i = 0; i < 4; i++) g.cone([0,-.02-i*.004,.31+i*.06], [0,.035-i*.006,.32+i*.06], .022, C(0xffffff), 6); g.cone([0,.12,.06],[0,.21,.03],.035,STEEL,7); return g; }), {line:.013});
      const pinch = group(hand, 0, .07, .20); skin(rig, pinch, once('crabPinch', () => { const g = new Shape().loft([[-.05,0,.05,.05,.05],[.08,.03,.075,.07,.05],[.22,.03,.055,.055,.04],[.34,-.01,.03,.03,.03],[.41,-.06,.006,.006,.006]], shell, 18, 16); for (let i = 0; i < 3; i++) g.cone([0,-.005-i*.008,.12+i*.07], [0,-.06-i*.008,.13+i*.07], .02, C(0xffffff), 6); return g; }), {line:.013});
      return {arm, hand, pinch, s}; });
    return rig;
  }
  // ---------- 泡沫クラゲ ----------
  function jelly() {
    const rig = start('jelly', still), B = rig.J.body, SKY = C(0x9fcbff), ICE = C(0xeaf6ff), VIO = C(0xa88cf0), PINK = C(0xff9ccc);
    const bell = rig.J.bell = group(B, 0, .15, 0);
    // 中の光る器官は先に、透ける傘は後に描く
    skin(rig, bell, once('jellyCore', () => { const g = new Shape(); g.ball([0,.12,0], [.15,.12,.15], C(0x7a60e0)); for (let i = 0; i < 4; i++) { const a = i*Math.PI/2+.4; g.ball([Math.cos(a)*.15,.15,Math.sin(a)*.15], [.09,.055,.09], PINK, 10); } return g; }), {line:0, glow:0x9060ff});
    const dome = skin(rig, bell, once('jellyBell', () => { const g = new Shape(), rows = [], N = 48, prof = [[.42,-.12],[.475,-.07],[.485,.03],[.45,.15],[.37,.26],[.24,.345],[.1,.38],[.004,.385]];
      for (const [r, y] of smooth(prof)) { const row = []; for (let j = 0; j < N; j++) { const a = j/N*Math.PI*2, f = y < 0 ? Math.cos(a*12)*.022 : 0, rib = .5+.5*Math.cos(a*12); let c = mix(SKY, ICE, ss(.05, .38, y)); c = mix(c, VIO, (y < -.05 ? .75 : rib > .86 && y < .27 ? .5 : 0)); row.push(g.vert(Math.cos(a)*(r+f), y+f, -Math.sin(a)*(r+f), c)); } rows.push(row); }
      g.rings(rows); return g; }), {line:0, clear:.62, glow:0x5a8ad8}); dome.renderOrder = 2;
    skin(rig, bell, once('jellyEyes', () => { const g = new Shape(); for (const s of [-1, 1]) g.ball([s*.145,.06,.44], [.034,.055,.03], C(0x1a2450), 10).ball([s*.135,.082,.466], [.011,.014,.008], C(0xffffff), 6); return g; }), {line:0});
    rig.J.arms = []; for (let i = 0; i < 12; i++) { const a = i/12*Math.PI*2, inner = i%3 === 0, r = inner ? .13 : .37, arm = group(bell, Math.sin(a)*r, -.08, Math.cos(a)*r), low = group(arm, 0, inner ? -.24 : -.3, 0);
      const at = inner ? [[.05,.045],[.045,.02]] : [[.018,.014],[.014,.004]], len = inner ? .26 : .32, col = inner ? C(0xd8b8ff) : SKY;
      for (const [g, w, k] of [[arm, at[0], 0], [low, at[1], 1]]) skin(rig, g, once('jellyArm'+inner+k, () => new Shape().tube([[0,.02,0],[inner ? .03 : .01,-len*.5,0],[0,-len,0]], [w[0],w[0]*.8+w[1]*.2,w[1]], v => mix(col, PINK, k*v), 7, 7)), {line:0, clear:.85, glow:0x5a8ad8});
      rig.J.arms.push({arm, low, a, inner}); }
    return rig;
  }
  const BUILD = {lizard, eel, piranha, crab, jelly};

  // ---------- 動き ----------
  const MOVE = {
    lizard(m, dt, J, u) {
      const dash = m.state === 'dash', fast = clamp((m.speedNow || 0)/3, 0, 2.4), w = u.uWave.value; m.ph += dt*(m.moving ? 5+fast*4 : 1.4);
      w.x = m.ph; w.y = ease(w.y, dash ? .05 : m.moving ? .13 : .035, dt*8); u.uRear.value = ease(u.uRear.value, m.state === 'wind' ? -.05 : m.state === 'strike' ? .10 : 0, dt*12);
      const leap = dash ? Math.sin(clamp(m.t/.7, 0, 1)*Math.PI) : 0; J.body.position.y = leap*.55+(m.state === 'wind' ? -.05 : 0); J.body.rotation.x = dash ? -.35+leap*.0+clamp(m.t/.7, 0, 1)*.7 : 0;
      for (const l of J.legs) { l.leg.rotation.y = dash ? l.s*.7 : m.moving ? Math.sin(m.ph*1.3+l.ph)*.55*l.s : 0; l.leg.rotation.z = dash ? l.s*.5 : m.moving ? Math.max(0, Math.cos(m.ph*1.3+l.ph)*l.s*l.s)*.3*l.s : 0; }
      jaw(m, J, u, dt, .56, .36, m.state === 'wind' ? .45 : dash ? .7 : m.state === 'strike' ? (m.t < .12 ? .6 : .02) : .04+Math.max(0, Math.sin(m.idle*1.3))*.04);
    },
    eel(m, dt, J, u) {
      const w = u.uWave.value, wind = m.state === 'wind', hot = wind || m.state === 'dash' || m.state === 'strike'; m.ph += dt*(m.state === 'dash' ? 16 : m.moving ? 8 : 2);
      w.x = m.ph; w.y = ease(w.y, m.state === 'dash' ? .10 : m.moving ? .2 : .1, dt*6); u.uRear.value = ease(u.uRear.value, wind ? .55 : m.state === 'dash' ? .1 : m.aggro ? .28 : .06, dt*8);
      J.body.position.y = m.state === 'dash' ? Math.sin(clamp(m.t/.7, 0, 1)*Math.PI)*.35 : 0;
      jaw(m, J, u, dt, .82, .165, hot ? .6 : .05);
      m.rig.bolt.opacity = ease(m.rig.bolt.opacity, hot ? .95 : 0, dt*14); J.bolts.forEach((b, i) => { const [x, y] = offset(u, b.position.z), n = Math.floor(m.idle*18+i*3); b.position.x = x; b.position.y = .22+y; b.rotation.set(0, noise(n, i, 1)*6.28, (noise(n, i, 2)-.5)*2.2); b.scale.setScalar(.5+noise(n, i, 3)*.7); });
    },
    piranha(m, dt, J, u) {
      const w = u.uWave.value, bite = m.state === 'strike', wind = m.state === 'wind'; m.ph += dt*(m.moving ? 15 : 7);
      w.x = m.ph; w.y = ease(w.y, m.moving || wind ? .10 : .05, dt*8); J.body.position.y = m.alt+Math.sin(m.idle*2.3)*.06; J.body.position.z = bite ? hump(m.t, 0, .4)*.45 : wind ? -m.t*.35 : 0; J.body.rotation.x = wind ? -.3 : bite ? .15 : 0; J.body.rotation.z = Math.sin(m.idle*1.9)*.08;
      for (const {f, s} of J.fins) f.rotation.z = Math.sin(m.ph*.8)*.4*s;
      jaw(m, J, u, dt, .20, -.055, wind ? .75 : bite ? (m.t < .1 ? .8 : 0) : .12+Math.max(0, Math.sin(m.idle*5))*.12);
    },
    crab(m, dt, J) {
      const wind = m.state === 'wind', hit = m.state === 'strike'; m.ph += dt*(m.moving ? 9 : 1.5); J.body.position.y = Math.abs(Math.sin(m.ph))*(m.moving ? .035 : .01)+(wind ? .06 : 0); J.body.rotation.x = wind ? -.14 : hit ? .16*hump(m.t, 0, .4) : 0; J.body.rotation.z = m.moving ? Math.sin(m.ph)*.03 : 0;
      for (const l of J.legs) { const a = m.moving ? Math.sin(m.ph+l.ph) : 0; l.leg.rotation.y = l.y+a*.28; l.leg.rotation.z = m.moving ? Math.max(0, Math.cos(m.ph+l.ph))*.35*l.s : 0; }
      for (const c of J.claws) { // ふだんは前に構えて守り、右の大きなはさみを振り上げて打つ
        const main = c.s > 0, up = wind ? clamp(m.t/.35, 0, 1) : 0, k = Math.min(1, dt*(hit ? 26 : 9));
        c.arm.rotation.x += ((wind ? (main ? -1.25 : -.25)*up : hit ? (main ? .35 : 0) : Math.sin(m.idle*1.6+c.s)*.06)-c.arm.rotation.x)*k; c.arm.rotation.y += ((hit && main ? -.35 : 0)-c.arm.rotation.y)*k;
        c.pinch.rotation.x += ((wind && main ? -.75 : hit ? 0 : -.18-Math.max(0, Math.sin(m.idle*2.2+c.s))*.22)-c.pinch.rotation.x)*k;
      }
    },
    jelly(m, dt, J) {
      const wind = m.state === 'wind', burst = m.state === 'strike'; m.ph += dt*(m.moving ? 4.2 : 2.4); const beat = Math.sin(m.ph), sq = wind ? .28*clamp(m.t/.8, 0, 1)+Math.sin(m.t*40)*.02 : burst ? -.35*hump(m.t, 0, .5) : beat*.09;
      J.body.position.y = m.alt+Math.sin(m.ph-.8)*.08; J.bell.scale.set(1-sq, 1+sq*.8, 1-sq); J.body.rotation.z = Math.sin(m.idle*.9)*.09; J.body.rotation.x = m.moving ? .22 : 0;
      for (const a of J.arms) { const s = Math.sin(m.ph-1.1+a.a*2)*.22-beat*.12+(wind ? -.35 : burst ? .9*hump(m.t, 0, .6) : 0); a.arm.rotation.x = -Math.cos(a.a)*s*(a.inner ? .5 : 1); a.arm.rotation.z = Math.sin(a.a)*s*(a.inner ? .5 : 1); const q = Math.sin(m.ph-2+a.a*2)*.4; a.low.rotation.x = -Math.cos(a.a)*q; a.low.rotation.z = Math.sin(a.a)*q; }
    },
  };
  function jaw(m, J, u, dt, z, y, open) { const [x, lift] = offset(u, z); J.jaw.position.set(x, y+lift, z); J.jaw.rotation.x = ease(J.jaw.rotation.x, open, dt*22); }
  function animate(m, dt) { MOVE[m.rig.type](m, dt, m.J, m.rig.u); }
  // 倒れた時：魚とトカゲは腹を上に、クラゲはつぶれる
  function die(m, dt) {
    const J = m.J, t = m.t, k = ss(0, .5, t), type = m.rig.type;
    if (type === 'jelly') { const flat = 1-k*.88; J.body.scale.set(1+k*.5, flat, 1+k*.5); J.body.position.y = m.alt+.1; return; }
    const half = {lizard:.3, eel:.18, piranha:0, crab:.46}[type], roll = type === 'piranha' || type === 'eel' ? Math.PI/2 : Math.PI*.96;
    J.body.rotation.set(0, 0, m.fall*k*roll); const a = J.body.rotation.z; // 体の中心を軸に転がす
    J.body.position.set(Math.sin(a)*half, half-Math.cos(a)*half+m.alt+k*({piranha:.13, crab:.12, lizard:.02, eel:0}[type])+hump(t, 0, .5)*.25, 0);
    if (m.rig.u !== still) { const w = m.rig.u.uWave.value; w.x += dt*(t < 1.2 ? 14 : 0); w.y = ease(w.y, t < 1.2 ? .08 : .05, dt*5); m.rig.u.uRear.value = ease(m.rig.u.uRear.value, 0, dt*8); if (J.jaw) jaw(m, J, m.rig.u, dt, J.jaw.position.z, {lizard:.36, eel:.165, piranha:-.055}[type], .5); }
    if (m.rig.bolt) m.rig.bolt.opacity = 0;
    if (J.legs) for (const l of J.legs) l.leg.rotation.z = ease(l.leg.rotation.z, l.s*(type === 'crab' ? .9 : .5)+(t < 1 ? Math.sin(t*24+(l.ph || 0))*.2 : 0), dt*8);
  }
  return {names:Object.keys(BUILD), build:type => BUILD[type](), animate, die};
}
