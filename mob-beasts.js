// ===== 1枚の皮の雑魚（フィールドラット・ワイルドボア・フォレストウルフ・ビートル・毒胞子キノコ・働き蜂・ヒル・毒ガエル） =====
// 三面図から作った形。ウルフと毒ガエルは、ボスの体を小さくして色を変えたもの。
// 1枚の皮のGLBと骨（asset.extras.bones）。形と絵は全員で共有し、骨だけ1匹ずつ持つ。
// 口は開閉する。ネズミは開いた口の形なので閉じる方へ、ほかは口の線で切って下あごを開く。虫は左右の大あごを開く。ヒルは丸い口をすぼめる。
// 見た目だけで、当たりや強さには関わらない。
import {openMouth, gripSkin, insideMesh, hingeOf} from './boss-mouth.js?v=0.81.1';

// girth：横倒しになった時に地面から浮かせる高さ　jaw：[閉じた角度, いっぱいに開いた角度]
const BEASTS = {
  rat:{url:'field_rat', stride:.95, girth:.34, jaw:[-.5, .16], whiskers:true},
  boar:{url:'wild_boar', stride:1.15, girth:.39, jaw:[0, .5],
    mouth:{line:[[.575,.455],[.64,.437],[.70,.418],[.78,.405],[.88,.398]], ramp:.07, fall:[.06,.13], side:[.12,.18], up:[.2,.4], roof:.03, floor:.02, chin:.03, color:0x5a1c1e, tongue:.6, teeth:[.026,.009,4]}},
  wolf:{url:'forest_wolf', stride:1.7, girth:.29, jaw:[0, .62],
    mouth:{line:[[.635,.953],[.691,.944],[.746,.936],[.819,.922],[.891,.922]], ramp:.067, fall:[.056,.145], up:[.28,.5], roof:.028, floor:.02, chin:.028, color:0x5a1a1c, tongue:.7, teeth:[.031,.008,5], inset:[.62,.16]}},
  beetle:{url:'beetle', move:'bug', stride:.8, girth:.96},
  // feelers：触角　wings：羽の絵と、付け根の位置
  bee:{url:'worker_bee', move:'bee', girth:.6, half:.47, feelers:true, wings:{url:'worker_bee_wing', at:[.10, .48, .17]}},
  // lash：伸ばす舌の付け根
  frog:{url:'poison_frog', move:'frog', girth:.79, half:.6, jaw:[-.02, .5], lash:[0, .455, .44],
    mouth:{line:[[.217,.417],[.269,.425],[.347,.456],[.434,.486],[.521,.512],[.608,.527]], ramp:.195, fall:[.13,.312], up:[.22,.4], roof:.03, floor:.05, color:0x7a2438, tongue:.5}},
  // radii：頭から尾までの、体の太さの半分（地面に腹をつける高さ）
  leech:{url:'leech', move:'leech', girth:.228, radii:[.182, .177, .185, .198, .208, .206, .186, .152, .128, .112, .096, .078]},
  // drop：あごを回さず、この長さだけ下げる（平たい顔なので）
  shroom:{url:'spore_mushroom', move:'shroom', stride:.5, girth:.68, drop:.075,
    mouth:{line:[[.1,.531],[.4,.531]], ramp:.1, fall:[.035,.19], side:[.075,.16], up:[.05,.16], roof:.03, floor:.035, color:0x3a1418, tongue:.6, teeth:[.04,.013,2], drop:1}},
};

export function createBeasts({T, clamp}) {
  const models = new Map(), ease = (a, b, k) => a+(b-a)*Math.min(1, k), hump = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t-a)/(b-a)*Math.PI);
  const ramp = (t, a, b) => { t = clamp((t-a)/(b-a), 0, 1); return t*t*(3-2*t); };

  function whiskerGeometry() {
    const pos = [];
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const a = new T.Vector3(s*.055, .262-i*.012, .505), b = new T.Vector3(s*(.26-i*.02), .30-i*.06, .40), mid = a.clone().lerp(b, .5).add(new T.Vector3(0, .03, .04));
      const curve = new T.QuadraticBezierCurve3(a, mid, b);
      const rings = [0, .25, .5, .75, 1].map(u => [0, 1, 2].map(k => curve.getPoint(u).add(new T.Vector3(0, Math.cos(k*2.094), Math.sin(k*2.094)).multiplyScalar(.0026-.0021*u))));
      for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) {
        const [p, q, r, u] = [rings[j][k], rings[j][(k+1)%3], rings[j+1][(k+1)%3], rings[j+1][k]];
        for (const v of [p, q, r, p, r, u]) pos.push(v.x, v.y, v.z);
      }
    }
    return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  }

  // 節のある触角。明るい節と暗い節を交互に
  function feelerGeometry() {
    const pos = [], color = [], tones = [[.20, .095, .035], [.05, .026, .014]];
    const path = new T.CatmullRomCurve3([[.026, .47, .465], [.066, .548, .487], [.10, .596, .515], [.155, .572, .58], [.205, .50, .64], [.228, .445, .66]].map(p => new T.Vector3(...p)));
    const steps = 12, ring = u => { const c = path.getPoint(u), t = path.getTangent(u), a = new T.Vector3(0, 0, 1).cross(t).normalize(), b = t.clone().cross(a); return k => c.clone().addScaledVector(a, Math.cos(k)).addScaledVector(b, Math.sin(k)).sub(c); };
    for (const s of [-1, 1]) for (let i = 0; i < steps; i++) {
      const [u, v] = [i/steps, (i+1)/steps], [c, d] = [path.getPoint(u), path.getPoint(v)], [f, g] = [ring(u), ring(v)], last = i === steps-1;
      const size = .0105*(1-u*.45), end = last ? .0005 : size*1.25; // 節ごとに先が少し太い
      for (let k = 0; k < 5; k++) {
        const [a, b] = [k/5*Math.PI*2, (k+1)/5*Math.PI*2], at = (m, r, w, n) => m.clone().addScaledVector(r(w), n);
        const [p, q, r, t] = [at(c, f, a, size), at(c, f, b, size), at(d, g, b, end), at(d, g, a, end)];
        for (const n of [p, q, r, p, r, t]) { pos.push(n.x*s, n.y, n.z); color.push(...tones[i%2].map(v => v*(k < 2 ? 1.25 : .9))); }
      }
    }
    return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3)).setAttribute('color', new T.Float32BufferAttribute(color, 3));
  }
  // 片側の前羽と後ろ羽（1枚の絵から切り出した板）。付け根が原点、外へ＋x、前へ＋z
  function wingGeometry(side) {
    const pos = [], uv = [], W = 456, H = 296, k = .00118;
    for (const [x, y, w, h, root, level] of [[2, 2, 452, 197, 175, 0], [2, 202, 306, 92, 6, -.008]])
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(side*a*w*k, level+a*.03, (root-b*h)*k); uv.push((x+a*w)/W, 1-(y+b*h)/H); }
    return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3)).setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  }

  // 長い舌。先が少しふくらむ。付け根が原点、前へ＋z
  function lashGeometry() {
    const shape = new T.LatheGeometry([[0, 0], [.04, .01], [.034, .3], [.03, .82], [.058, .94], [.05, 1.02], [0, 1.06]].map(p => new T.Vector2(...p)), 8).rotateX(Math.PI/2).scale(1.2, .75, 1);
    const {position, normal} = shape.attributes, color = [];
    for (let i = 0; i < position.count; i++) { const k = .78+.22*normal.getY(i); color.push(.62*k, .13*k, .19*k); }
    return shape.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  }

  async function read(look) {
    const cfg = BEASTS[look], {GLTFLoader} = await import('./lib/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(`./img/3d/mobs/${cfg.url}.glb?v=0.81.1`);
    let source; gltf.scene.traverse(o => { if (o.isMesh) source = o; });
    const bones = gltf.asset.extras.bones.map(([id, parent, ...at]) => ({id, parent, at})), headBone = bones.findIndex(b => b.id === 'head');
    let {geometry, material} = source, inside = null;
    if (cfg.mouth) {
      const cut = openMouth(geometry, cfg.mouth, bones.length), jawBone = bones.length;
      bones.push({id:'jaw', parent:'head', at:hingeOf(cfg.mouth)});
      gripSkin(cut, headBone, jawBone); geometry = cut.geometry; inside = insideMesh(cut.inside, headBone, jawBone);
    }
    // 絵の色が影で沈みすぎないよう、少しだけ自分の色で明るくする（ボスと同じ）
    material.emissive.setScalar(.34); material.emissiveMap = material.map; material.map.anisotropy = 4;
    const inverses = bones.map(({at}) => new T.Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    const whiskers = cfg.whiskers && {geometry:whiskerGeometry().translate(...bones[headBone].at.map(v => -v)), material:new T.MeshBasicMaterial({color:0xd8ccb8, side:T.DoubleSide})};
    const feelers = cfg.feelers && {geometry:feelerGeometry().translate(...bones[headBone].at.map(v => -v)), material:new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})};
    const lash = cfg.lash && {geometry:lashGeometry(), material:new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})};
    let wings = null;
    if (cfg.wings) {
      const map = await new T.TextureLoader().loadAsync(`./img/3d/mobs/${cfg.wings.url}.webp?v=0.81.1`); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
      wings = {geometry:{L:wingGeometry(1), R:wingGeometry(-1)}, material:new T.MeshBasicMaterial({map, transparent:true, side:T.DoubleSide, depthWrite:false, alphaTest:.04})};
    }
    return {cfg, bones, inverses, geometry, material, inside, wings, lash, extras:[whiskers, feelers].filter(Boolean)};
  }
  // 使う分だけ先に読む。読めなかった時は、部品を組み立てた前の体のまま出す
  const load = looks => Promise.all(looks.filter(look => BEASTS[look] && !models.has(look)).map(async look => {
    try { models.set(look, await read(look)); } catch (error) { console.error('雑魚の3Dモデルを読み込めませんでした', look, error); }
  }));

  function build(look) {
    const {cfg, bones, inverses, geometry, material, inside, extras, wings, lash} = models.get(look);
    const o = new T.Group(), tilt = new T.Group(), J = {}, rest = {};
    o.add(tilt);
    for (const {id, parent, at} of bones) {
      const bone = J[id] = new T.Bone(), from = parent ? bones.find(b => b.id === parent).at : [0, 0, 0];
      bone.position.set(at[0]-from[0], at[1]-from[1], at[2]-from[2]); rest[id] = bone.position.clone();
      (parent ? J[parent] : tilt).add(bone);
    }
    const skeleton = new T.Skeleton(bones.map(({id}) => J[id]), inverses), skin = new T.SkinnedMesh(geometry, material);
    skin.receiveShadow = true;
    let mouth = null;
    if (inside) { mouth = new T.SkinnedMesh(inside.geometry, inside.material); mouth.name = 'mouth'; mouth.morphTargetInfluences[0] = 1; }
    for (const mesh of [skin, mouth]) if (mesh) { mesh.frustumCulled = false; o.add(mesh); mesh.bind(skeleton, new T.Matrix4()); }
    for (const extra of extras) J.head.add(new T.Mesh(extra.geometry, extra.material));
    if (lash) {
      const root = J.lash = new T.Group(), [x, y, z] = bones.find(b => b.id === 'head').at;
      root.position.set(cfg.lash[0]-x, cfg.lash[1]-y, cfg.lash[2]-z); root.visible = false; root.add(new T.Mesh(lash.geometry, lash.material)); J.head.add(root);
    }
    const wing = {};
    if (wings) for (const [side, s] of [['L', 1], ['R', -1]]) {
      const w = wing[side] = new T.Mesh(wings.geometry[side], wings.material), [x, y, z] = cfg.wings.at, root = bones[0].at;
      w.position.set(s*x-root[0], y-root[1], z-root[2]); w.rotation.order = 'ZYX'; J.body.add(w);
    }
    return {o, tilt, J, rest, look, cfg, mouth, wing, stride:cfg.stride, kind:'beast', now:{jaw:.1, head:0, turn:0, body:0, push:0}, dispose:() => skeleton.dispose()};
  }

  function setJaw(m, open) {
    const {cfg, J, mouth} = m.rig;
    if (cfg.drop) J.jaw.position.y = m.rig.rest.jaw.y-cfg.drop*open;
    else J.jaw.rotation.x = cfg.jaw[0]+(cfg.jaw[1]-cfg.jaw[0])*open;
    if (mouth) { const t = clamp(open*3.5-.2, 0, 1); mouth.morphTargetInfluences[0] = 1-t*t*(3-2*t); }
  }

  // jaw：口の開き（0〜1）　head・turn：首の上下と左右　body：胴の傾き（＋で前下がり）　push：前への突き出し
  function aim(m) {
    const {t, state, idle} = m, rat = m.rig.look === 'rat';
    const p = {jaw:0, head:Math.sin(idle*1.6)*.05, turn:0, body:0, push:0, quick:10};
    if (rat) {
      if (state === 'wind') Object.assign(p, {jaw:1, head:-.3, body:-.16, push:-.07, quick:16});
      else if (state === 'strike') Object.assign(p, {jaw:t < .1 ? 1 : t < .3 ? 0 : .3, head:.22*(1-ramp(t, .2, .45)), body:.1*(1-ramp(t, .2, .45)), push:.16*(1-ramp(t, .15, .42)), quick:34});
      else if (state === 'hit') Object.assign(p, {jaw:.95, head:-.35, turn:Math.sin(t*26)*.3, body:-.12, quick:24});
      else if (state === 'recover') p.jaw = .4+.15*Math.sin(idle*11);
      else if (state === 'chase') { p.jaw = .42+.12*Math.sin(idle*9); p.head += .04; }
      else { p.head += Math.sin(idle*17)*.025*(Math.sin(idle*.9) > 0 ? 1 : 0); p.turn = Math.sin(idle*.7)*.28; p.jaw = .6*Math.max(0, Math.sin(idle*.53)-.86)/.14; }
    } else if (m.rig.look === 'wolf') {
      const bite = m.dashMode === false;
      if (state === 'wind') Object.assign(p, bite ? {jaw:.9, head:-.22, body:-.05, push:-.1, quick:14} // うなって身を沈め、飛び出す
        : {jaw:.45+.12*Math.sin(t*34), head:.34, turn:Math.sin(t*30)*.03, body:.12, push:-.14, quick:12});
      else if (state === 'dash') Object.assign(p, {jaw:t < .45 ? 1 : .25, head:-.08, body:-.04, quick:20});
      else if (state === 'strike') Object.assign(p, {jaw:t < .1 ? 1 : t < .32 ? 0 : .3, head:.2*(1-ramp(t, .2, .45)), turn:Math.sin(t*28)*.16*hump(t, .1, .42), push:.2*(1-ramp(t, .15, .42)), quick:32});
      else if (state === 'hit') Object.assign(p, {jaw:.85, head:-.3, turn:Math.sin(t*24)*.25, body:-.08, quick:24});
      else if (state === 'recover') p.jaw = .4+.15*Math.sin(idle*10);
      else if (state === 'chase') { p.jaw = .25+.08*Math.sin(idle*8); p.head += .16; }
      else { p.turn = Math.sin(idle*.6)*.35; p.head += .22*Math.max(0, Math.sin(idle*.37)-.3); p.jaw = .55*Math.max(0, Math.sin(idle*.45)-.7)/.3; }
    } else {
      if (state === 'wind') { // 口を開けて威嚇してから、頭を下げて地面をかく
        const down = ramp(t, .34, .52);
        Object.assign(p, {jaw:1-.75*down, head:-.34+.62*down, turn:Math.sin(t*22)*.14*(1-down), body:-.06+.13*down, push:-.07*down, quick:14});
      } else if (state === 'dash') Object.assign(p, {jaw:.3, head:.2, body:.05, quick:14});
      else if (state === 'strike') Object.assign(p, {jaw:.7*(1-ramp(t, .2, .4)), head:t < .07 ? .3 : -.5*(1-ramp(t, .2, .45)), body:-.07*hump(t, .05, .4), push:.12*hump(t, 0, .4), quick:26});
      else if (state === 'hit') Object.assign(p, {jaw:.9, head:-.28, turn:Math.sin(t*24)*.2, quick:22});
      else if (state === 'recover') p.jaw = .32+.2*Math.sin(idle*8);
      else if (state === 'chase') p.jaw = .16+.08*Math.sin(idle*7);
      else { p.turn = Math.sin(idle*.6)*.2; p.head += .16*Math.max(0, Math.sin(idle*.45)); p.jaw = .6*Math.max(0, Math.sin(idle*.45)-.75)/.25*Math.abs(Math.sin(idle*5)); }
    }
    return p;
  }

  // ---------- 6本足の虫 ----------
  function bug(m, dt) {
    const {J, rest, now, stride} = m.rig, {t, state, idle} = m, run = m.moving, p = {jaw:.12, head:Math.sin(idle*1.3)*.05, turn:0, body:0, push:0, quick:10};
    if (state === 'wind') Object.assign(p, {jaw:1, head:.34, turn:Math.sin(t*30)*.03, body:.07, push:-.08, quick:9}); // 角を低く構え、あごを開く
    else if (state === 'strike') Object.assign(p, {jaw:t < .12 ? 1 : t < .3 ? 0 : .25, head:-.6*(1-ramp(t, .22, .5)), body:-.13*(1-ramp(t, .2, .5)), push:.2*(1-ramp(t, .18, .5)), quick:30}); // 角で突き上げて、はさむ
    else if (state === 'hit') Object.assign(p, {jaw:.9, head:.25, turn:Math.sin(t*24)*.18, body:-.04, quick:22});
    else if (state === 'recover') Object.assign(p, {jaw:.35+.3*Math.sin(idle*6), head:.1});
    else if (state === 'chase') p.jaw = .35+.35*Math.sin(idle*9);
    else { p.turn = Math.sin(idle*.6)*.22; p.jaw = .15+.75*Math.max(0, Math.sin(idle*.5)-.6)/.4*Math.abs(Math.sin(idle*5)); }
    for (const k of ['jaw', 'head', 'turn', 'body', 'push']) now[k] = ease(now[k], p[k], dt*p.quick);
    m.ph += dt*(run ? m.speedNow/stride*Math.PI*2 : 0);
    const amp = m.rig.amp = ease(m.rig.amp || 0, run ? 1 : 0, dt*10);
    // 3本ずつ交互に出す（左前・右中・左後 → 右前・左中・右後）
    ['a', 'm', 'r'].forEach((leg, i) => { for (const [side, s] of [['L', 1], ['R', -1]]) {
      const phase = m.ph+((i+(s > 0 ? 0 : 1))%2 ? Math.PI : 0), bone = J[leg+side], brace = now.body*(leg === 'r' ? .6 : -.3);
      bone.rotation.set(0, -Math.sin(phase)*.3*amp*s, Math.max(0, Math.cos(phase))*.28*amp*s);
      bone.position.z = rest[leg+side].z+now.push*.25; bone.position.y = rest[leg+side].y+Math.abs(brace)*.1;
    } });
    J.body.position.set(0, rest.body.y+Math.abs(Math.sin(m.ph))*.018*amp+Math.sin(idle*1.8)*.006+Math.abs(now.body)*.25, rest.body.z+now.push);
    J.body.rotation.set(now.body, 0, Math.sin(m.ph)*.025*amp);
    J.chest.rotation.set(now.head*.3, now.turn*.4, 0);
    J.head.rotation.set(now.head*.75, now.turn*.7, 0);
    setPincers(m, now.jaw);
  }
  function setPincers(m, open) { for (const [side, s] of [['L', 1], ['R', -1]]) m.rig.J['jaw'+side].rotation.set(-.12*open, 0, s*(-.12+.95*open)); }

  // ---------- 飛ぶハチ ----------（高さ m.alt は mobs.js が決める）
  function bee(m, dt) {
    const {J, rest, now, tilt} = m.rig, {t, state, idle} = m, air = clamp(m.alt/.4, 0, 1);
    // curl：腹を前へ曲げて針を向ける　legs：足をたたむ　beat：羽ばたきの大きさ
    const p = {jaw:.1, head:Math.sin(idle*1.5)*.06, turn:0, body:-.12*air, push:0, curl:.12*air+Math.sin(idle*2.1)*.04, legs:air, beat:air, quick:9};
    if (state === 'wind') { // 身を起こしてあごを鳴らし、針を前へ出す
      const u = ramp(t, .12, m.d.wind);
      Object.assign(p, {jaw:.55+.45*Math.sin(t*36), head:.35*u, turn:Math.sin(t*32)*.04, body:-.2-.45*u, push:-.14*u, curl:.25+.5*u, beat:1.15, quick:13});
    } else if (state === 'dash') Object.assign(p, {jaw:.9, head:.5, body:-.62, push:.05, curl:1, legs:1.25, quick:20}); // 針を向けて急降下
    else if (state === 'strike') { const u = 1-ramp(t, .2, .45); Object.assign(p, {jaw:.8*u, head:.45*u, body:-.12-.6*u, push:.26*u, curl:.12+.95*u, quick:30}); }
    else if (state === 'hit') Object.assign(p, {jaw:.9, head:-.25, turn:Math.sin(t*26)*.35, body:.3, curl:-.1, beat:.75, quick:22});
    else if (state === 'recover') Object.assign(p, {jaw:.3+.25*Math.sin(idle*7), head:.15, body:-.02, beat:.85});
    else if (state === 'chase') Object.assign(p, {jaw:.35+.3*Math.sin(idle*10), body:-.05+(m.moving ? .12 : 0)});
    else { p.turn = Math.sin(idle*.7)*.4; p.jaw = .12+.7*Math.max(0, Math.sin(idle*.55)-.65)/.35*Math.abs(Math.sin(idle*6)); if (m.moving) p.body += .1; }
    for (const k of ['jaw', 'head', 'turn', 'body', 'push', 'curl', 'legs', 'beat']) now[k] = ease(now[k] || 0, p[k], dt*p.quick);
    // 横へ動いた分だけ体をかたむける
    const px = m.rig.px ?? m.x, pz = m.rig.pz ?? m.z, side = dt > 0 ? ((m.x-px)*Math.cos(m.yaw)-(m.z-pz)*Math.sin(m.yaw))/dt : 0; m.rig.px = m.x; m.rig.pz = m.z;
    m.rig.bank = ease(m.rig.bank || 0, clamp(-side*.1, -.4, .4)*air, dt*6);
    tilt.position.set(0, m.alt/m.scale+Math.sin(idle*3.1)*.05*air, 0); tilt.rotation.set(0, 0, 0);
    J.body.position.set(Math.sin(idle*1.7)*.03*air, rest.body.y, rest.body.z+now.push); J.body.rotation.set(now.body, 0, m.rig.bank);
    J.head.rotation.set(now.head-now.body*.55, now.turn, 0);
    J.abd.rotation.set(-now.curl*.95, 0, 0); J.abd2.rotation.set(-now.curl*.75, 0, 0);
    ['a', 'm', 'r'].forEach((leg, i) => { for (const [q, s] of [['L', 1], ['R', -1]]) {
      const sway = Math.sin(idle*2.7+i*1.3+s)*.06*now.legs;
      J[leg+q].rotation.set((-.1+i*.28)*now.legs+sway, 0, -s*(.42-i*.04)*now.legs); J[leg+'p'+q].rotation.set((.1+i*.2)*now.legs+sway, 0, -s*.4*now.legs);
    } });
    m.rig.flap = (m.rig.flap || m.ph)+dt*(62+16*now.beat);
    setWings(m, Math.sin(m.rig.flap)*.72*now.beat*air+.16*air, 1.2-.95*air, Math.cos(m.rig.flap)*.28*air);
    setMandibles(m, clamp(now.jaw, 0, 1));
  }
  // 大あご。閉じると先が合わさり、開くと左右へ大きくはね上がる
  function setMandibles(m, open) { for (const [side, s] of [['L', 1], ['R', -1]]) m.rig.J['jaw'+side].rotation.set(-.25*open, 0, s*(-.3+1.25*open)); }
  // up：上げ下げ　back：後ろへたたむ角度　twist：ひねり
  function setWings(m, up, back, twist) { for (const [side, s] of [['L', 1], ['R', -1]]) m.rig.wing[side].rotation.set(twist, s*back, s*up); }

  // ---------- 這うヒル ----------
  // 体の曲がりを尾から頭へたどって、骨を1本ずつ置く。arch：山の高さ　lift：頭を持ち上げる角度　sway：左右のくねり
  function crawl(m, {arch, lift, sway, shift, foot, flat}) {
    const {J, rest, cfg} = m.rig, R = cfg.radii, n = R.length, id = i => i ? 's'+i : 'head';
    const px = [0], py = [0], pz = [0]; // 尾（n-1）から頭（0）へ
    for (let k = 1; k < n; k++) {
      const gap = rest[id(n-1-k)].z-rest[id(n-k)].z, u = (k-.5)/(n-1);
      const pitch = arch*Math.sin(clamp((u-.04)/.8, 0, 1)*Math.PI*2)+lift*(ramp(u, .5, .68)-1.05*ramp(u, .8, .98)), yaw = sway*Math.sin(u*5.2+m.ph*.5);
      px.push(px[k-1]+Math.sin(yaw)*Math.cos(pitch)*gap); py.push(py[k-1]+Math.sin(pitch)*gap); pz.push(pz[k-1]+Math.cos(yaw)*Math.cos(pitch)*gap);
    }
    const span = pz[n-1], drift = py[n-1]-lift*.3, side = px.reduce((a, b) => a+b)/n;
    for (let k = 0; k < n; k++) {
      const i = n-1-k, u = k/(n-1), ground = flat ? 0 : R[i]*.9;
      const tail = flat ? 0 : .05*hump(u, -.3, .3); // 尾は吸盤の上へのせる
      J[id(i)].position.set(px[k]-side, ground+tail+Math.max(flat ? -9 : 0, py[k]-drift*u)+(k === 0 ? foot : 0), pz[k]-span/2+shift*u);
    }
    for (let k = 0; k < n; k++) {
      const i = n-1-k, a = J[id(n-1-Math.max(0, k-1))].position, b = J[id(n-1-Math.min(n-1, k+1))].position, bone = J[id(i)];
      bone.rotation.order = 'YXZ'; bone.rotation.set(-Math.atan2(b.y-a.y, Math.hypot(b.x-a.x, b.z-a.z)), Math.atan2(b.x-a.x, b.z-a.z), 0);
    }
    const end = J[id(n-1)].position; J.foot.position.set(end.x, foot+(flat ? -.05 : 0), end.z-.03);
  }
  // 体をふくらみが伝わる（飲みこむ・はねる）。at は頭から尾への位置（0〜1）
  function swell(m, at, size) { const n = m.rig.cfg.radii.length; for (let i = 1; i < n; i++) { const s = 1+size*Math.exp(-(((i/(n-1)-at)/.11)**2)); m.rig.J['s'+i].scale.set(s, s, 1); } }
  // 丸い口。0ですぼみ、1でいっぱいに開く
  function setSucker(m, open) {
    const {J, rest} = m.rig, lip = .56+.54*open, gum = .06+1.0*open;
    J.lip.scale.set(lip, lip, 1); J.gum.scale.set(gum, gum, .35+.65*open); J.lip.position.z = rest.lip.z+.05*(1-open); J.gum.position.z = rest.gum.z+.045*(1-open);
  }
  function leech(m, dt) {
    const {now, J} = m.rig, {t, state, idle} = m, run = m.moving;
    m.rig.pace = ease(m.rig.pace || 0, run ? 1 : 0, dt*8);
    m.ph += dt*(run ? clamp(m.speedNow/.62, .5, 2.7)*Math.PI*2 : 1.4);
    // 縮む時は頭を止めて尾を寄せ、伸びる時は尾を止めて頭を出す
    const step = .5+.5*Math.sin(m.ph), p = {jaw:.28+.22*Math.sin(idle*1.3), arch:.78+Math.sin(idle*1.1)*.07, lift:.12+Math.sin(idle*.8)*.1, sway:.16, shift:0, turn:Math.sin(idle*.6)*.25, gulp:0, quick:8};
    if (state === 'wind') { const u = ramp(t, .05, m.d.wind*.8); Object.assign(p, {jaw:u, arch:.78+.45*u, lift:.95*u, sway:.1, shift:-.16*u, turn:Math.sin(t*22)*.08, quick:14}); }
    else if (state === 'strike') { const back = ramp(t, .24, .5); Object.assign(p, {jaw:t < .12 ? 1 : .12+.2*back, arch:.2+.5*back, lift:.2, sway:.03, shift:.4*(1-back), turn:0, quick:t < .12 ? 34 : 18}); } // 伸びて吸い付き、口をすぼめる
    else if (state === 'recover') Object.assign(p, {jaw:.1+.12*Math.sin(t*14), arch:.85, lift:.3, turn:Math.sin(idle*2)*.12});
    else if (state === 'hit') Object.assign(p, {jaw:1, arch:1.15, lift:.45, sway:.42, shift:-.12, turn:Math.sin(t*28)*.4, quick:24});
    else if (state === 'chase') Object.assign(p, {jaw:.55+.3*Math.sin(idle*6), lift:.22});
    for (const k of ['jaw', 'arch', 'lift', 'sway', 'shift', 'turn']) now[k] = ease(now[k] || 0, p[k], dt*p.quick);
    const pace = m.rig.pace, arch = now.arch*(1-pace)+(.3+.95*step)*pace;
    tiltFlat(m); crawl(m, {arch, lift:now.lift, sway:now.sway, shift:now.shift, foot:pace*.05*Math.max(0, Math.cos(m.ph))});
    J.head.rotation.y += now.turn;
    const drink = state === 'strike' ? (t-.16)/.9 : state === 'recover' ? (t+.29)/.9 : -1; // 吸ったものが尾へ流れていく
    swell(m, drink < 0 ? -1 : drink*1.1, drink < 0 ? 0 : .24);
    setSucker(m, clamp(now.jaw, 0, 1));
  }
  function tiltFlat(m) { m.rig.tilt.position.set(0, 0, 0); m.rig.tilt.rotation.set(0, 0, 0); }

  // ---------- 歩くキノコ ----------
  function shroom(m, dt) {
    const {J, rest, now, stride} = m.rig, {t, state, idle} = m, run = m.moving;
    // swell：体のふくらみ　cap：かさの開き（－ですぼむ）　arm：腕を上げる角度
    const p = {jaw:0, head:Math.sin(idle*1.4)*.04, turn:0, body:0, push:0, swell:0, cap:0, arm:0, quick:9};
    if (state === 'wind') { // 息を吸ってふくらみ、かさをすぼめる
      const u = ramp(t, .1, .9), shake = Math.sin(t*38)*.02*u;
      Object.assign(p, {jaw:t < .35 ? .7*ramp(t, 0, .2) : .1, head:-.16*u, turn:shake, swell:.2*u, cap:-.1*u, arm:.75*u, quick:12});
    } else if (state === 'strike') { // 口とかさから胞子を吐き出す
      const u = 1-ramp(t, .3, .6);
      Object.assign(p, {jaw:u, head:.26*u, body:.1*u, push:.05*u, swell:-.12*u, cap:(t < .12 ? .14 : .05+.05*Math.sin(t*36))*u, arm:.5*u, quick:26});
    } else if (state === 'hit') Object.assign(p, {jaw:.9, head:-.2, turn:Math.sin(t*24)*.22, swell:-.07, cap:.07, arm:.6, quick:22});
    else if (state === 'recover') Object.assign(p, {jaw:.35+.2*Math.sin(idle*6), head:.12, swell:-.03+.04*Math.sin(idle*6)});
    else if (state === 'chase') Object.assign(p, {jaw:.25+.2*Math.sin(idle*5), arm:.22});
    else { p.turn = Math.sin(idle*.6)*.3; p.jaw = .8*Math.max(0, Math.sin(idle*.4)-.75)/.25; p.arm = .5*Math.max(0, Math.sin(idle*.4)-.75)/.25; } // 時々あくび
    for (const k of ['jaw', 'head', 'turn', 'body', 'push', 'swell', 'cap', 'arm']) now[k] = ease(now[k] || 0, p[k], dt*p.quick);
    m.ph += dt*(run ? m.speedNow/stride*Math.PI*2 : 0);
    const amp = m.rig.amp = ease(m.rig.amp || 0, run ? 1 : 0, dt*9), sway = Math.sin(m.ph)*amp, breath = Math.sin(idle*1.9)*.012;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const step = s*Math.sin(m.ph), lift = Math.max(0, s*Math.cos(m.ph))*amp;
      J['leg'+side].rotation.x = -step*.5*amp; J['leg'+side].position.y = rest['leg'+side].y+lift*.05;
      J['arm'+side].rotation.set(step*.45*amp-now.arm*.35, 0, s*(now.arm+breath*3));
      J['hand'+side].rotation.set(-.15*amp, 0, s*now.arm*.35);
    }
    J.body.position.set(0, rest.body.y+Math.abs(Math.cos(m.ph))*.02*amp, now.push);
    J.body.rotation.set(now.body, 0, sway*.09);
    J.body.scale.set(1+now.swell+breath, 1-now.swell*.35-breath, 1+now.swell+breath);
    // 頭とかさには、体のふくらみをうつしすぎない
    const back = k => 1/(1+k*.75);
    J.head.scale.set(back(now.swell), 1+now.swell*.3, back(now.swell)); J.head.rotation.set(now.head, now.turn, -sway*.05);
    J.cap.scale.set(1+now.cap, 1-now.cap*1.2+breath, 1+now.cap); J.cap.rotation.set(-now.head*.35-Math.cos(m.ph*2)*.03*amp, 0, -Math.sin(m.ph-.6)*.07*amp);
    setJaw(m, clamp(now.jaw, 0, 1));
  }

  // ---------- 跳ねるカエル ----------
  function frog(m, dt) {
    const {J, rest, now} = m.rig, {t, state, idle} = m, run = m.moving, near = m.dashMode === false;
    // crouch：しゃがむ深さ　hop：跳んでいる高さ　kick：後ろ足の伸び　reach：前足を前へ　puff：のどと腹のふくらみ　lick：舌の長さ
    const breath = Math.sin(idle*2.1), p = {jaw:0, head:breath*.02, turn:0, body:0, push:0, crouch:0, kick:0, reach:0, puff:.012*breath, quick:10};
    let hop = 0, lick = 0;
    if (run) { // ぴょんぴょん跳ねて寄る
      const h = (idle*2.2)%1, u = hump(h, .1, .9); hop = u*.3;
      Object.assign(p, {jaw:.12+.12*u, body:.16*Math.cos(h*Math.PI)*-u, kick:.8*u*(1-h*.5), reach:.5*u, crouch:.05*(1-u), quick:22});
    }
    if (state === 'wind') { // しゃがんでのどをふくらませ、口を開ける
      const u = ramp(t, .05, m.d.wind*.75), open = ramp(t, m.d.wind*.45, m.d.wind*.9);
      Object.assign(p, {jaw:open*(near ? .9 : .6), head:near ? -.12*u : -.2*u, body:-.06*u, crouch:.04*u, push:-.06*u, puff:.11*u+.015*Math.sin(t*30)*u, quick:14});
    } else if (state === 'dash') { // 大きく飛びかかる
      const h = clamp(t/.6, 0, 1), u = Math.sin(h*Math.PI); hop = u*1.05;
      Object.assign(p, {jaw:1, head:-.12, body:-.42*Math.cos(h*Math.PI), kick:1.15*(1-ramp(h, .6, 1)), reach:.9, quick:24});
    } else if (state === 'strike') { // 舌ではたく
      lick = Math.sin(clamp(t/.34, 0, 1)*Math.PI); const u = 1-ramp(t, .26, .45);
      Object.assign(p, {jaw:.95*u, head:.1*u, body:.05*u, push:.1*u, quick:32});
    } else if (state === 'hit') Object.assign(p, {jaw:.9, head:-.22, turn:Math.sin(t*25)*.2, crouch:.05, puff:-.04, quick:24});
    else if (state === 'recover') Object.assign(p, {jaw:.18+.14*Math.sin(idle*8), crouch:.03, puff:.03*Math.sin(idle*8)});
    else if (state === 'idle' && !run) { // 見回し、のどをふくらませて鳴く
      const croak = Math.max(0, Math.sin(idle*.5)-.6)/.4; p.turn = Math.sin(idle*.6)*.18; p.puff += croak*.07*(1+Math.sin(idle*14)*.4); p.jaw = croak*(.45+.3*Math.sin(idle*14));
    }
    for (const k of ['jaw', 'head', 'turn', 'body', 'push', 'crouch', 'kick', 'reach', 'puff']) now[k] = ease(now[k] || 0, p[k], dt*p.quick);
    J.body.position.set(0, rest.body.y+hop-now.crouch, rest.body.z+now.push); J.body.rotation.set(now.body, 0, 0);
    J.chest.rotation.set(0, now.turn*.3, 0); J.chest.scale.set(1+now.puff, 1+now.puff*.6, 1+now.puff*.5);
    J.head.rotation.set(now.head-now.body*.4, now.turn*.7, 0);
    for (const side of ['L', 'R']) { // しゃがむ時も足の裏は地面のまま
      J['f'+side].position.y = rest['f'+side].y+now.crouch; J['b'+side].position.y = rest['b'+side].y+now.crouch;
      J['f'+side].rotation.x = -now.reach-(hop ? 0 : now.body); J['fp'+side].rotation.x = now.reach*.5;
      J['b'+side].rotation.x = now.kick-(hop ? 0 : now.body); J['bp'+side].rotation.x = now.kick*.7;
    }
    J.lash.visible = lick > .02; J.lash.scale.z = Math.max(.02, lick); J.lash.rotation.set(.16, Math.sin(t*16)*.16*lick, 0);
    setJaw(m, clamp(now.jaw, 0, 1));
  }

  function animate(m, dt) {
    if (m.rig.cfg.move) return {bug, shroom, bee, leech, frog}[m.rig.cfg.move](m, dt);
    const {J, rest, now, stride, look} = m.rig, rat = look === 'rat', p = aim(m), run = m.moving, sp = m.speedNow;
    for (const k of ['jaw', 'head', 'turn', 'body', 'push']) now[k] = ease(now[k], p[k], dt*p.quick);
    m.ph += dt*(run ? sp/stride*Math.PI*2 : 0);
    const fast = run ? clamp((sp-1.5)/2.5, 0, 1) : 0; // 歩きは左右交互、走りは前後の足をそろえて跳ねる
    m.rig.amp = ease(m.rig.amp || 0, run ? clamp(.3+sp*.05, .3, rat ? .62 : .72) : 0, dt*12);
    const amp = m.rig.amp, paw = look === 'boar' && m.state === 'wind' ? ramp(m.t, .34, .46)*Math.sin((m.t-.34)*21) : 0;
    for (const [side, walk, gallop] of [['L', 0, 0], ['R', Math.PI, .5]]) for (const leg of ['f', 'b']) {
      const phase = m.ph+(leg === 'f' ? walk : walk+Math.PI)*(1-fast)+(leg === 'f' ? gallop : gallop+Math.PI*.9)*fast;
      const swing = -Math.sin(phase)*amp, lift = Math.max(0, Math.cos(phase))*amp;
      const upper = J[leg+side], foot = J[leg+'p'+side];
      upper.rotation.x = swing-now.body*(leg === 'f' ? .6 : .4);
      foot.rotation.x = rat ? -swing*.7+lift*.5 : (leg === 'f' ? 1 : .7)*lift*1.2-Math.max(0, -swing)*.15;
      upper.position.y = rest[leg+side].y+lift*(rat ? .05 : .04);
      if (leg === 'f' && side === 'R' && paw) { upper.rotation.x += -.35-.4*paw; foot.rotation.x += .7+.3*paw; }
    }
    const beat = Math.cos(m.ph+.4)*amp*fast, breath = Math.sin(m.idle*2.2);
    J.body.position.set(0, rest.body.y+(run ? Math.abs(Math.sin(m.ph))*.035*(rat ? 1 : 1.2) : breath*.004)+Math.abs(now.body)*.4, rest.body.z+now.push);
    J.body.rotation.set(now.body+beat*.16, 0, 0);
    J.chest.rotation.set(-beat*.3-now.body*.3, now.turn*.25, 0);
    if (J.neck) J.neck.rotation.set(now.head*.6, now.turn*.35, 0);
    J.head.rotation.set(now.head*(J.neck ? .55 : 1)+beat*.12-now.body*.5, now.turn*(J.neck ? .45 : .75), 0);
    const flick = Math.max(0, Math.sin(m.idle*1.3+m.hx))**24*Math.sin(m.idle*30)*.3, back = (fast*.35+(m.state === 'wind' || m.state === 'hit' ? .4 : 0));
    m.rig.ears = ease(m.rig.ears || 0, back, dt*9);
    J.earL.rotation.set(-m.rig.ears, m.rig.ears*.6, flick); J.earR.rotation.set(-m.rig.ears, -m.rig.ears*.6, flick*.5);
    const wave = m.idle*(run ? 9 : 2.6);
    ['tail1', 'tail2', 'tail3'].forEach((id, i) => { if (J[id]) J[id].rotation.set(rat ? (run ? .16 : 0)*(i ? -.4 : 1) : -(run ? .5 : .1+.1*breath)*(i ? .5 : 1), Math.sin(wave-i*.9)*(rat ? .22 : .3), 0); });
    setJaw(m, clamp(now.jaw, 0, 1));
  }

  // 横倒し。体の幅の分だけ持ち上げて、地面にめりこまないようにする
  function die(m) {
    const {J, rest, cfg, now, tilt} = m.rig, u = clamp(m.t/.35, 0, 1), limp = ramp(m.t, .1, .7), kick = Math.sin(m.t*30)*.22*hump(m.t, .2, 1);
    const raise = h => tilt.position.set(m.fall*h*Math.sin(u*Math.PI/2), h*Math.cos(u*Math.PI/2), 0); // 体は m.fall の向きへ90度倒されるので、その中での真上へ
    if (cfg.move === 'bug') { // あお向けにひっくり返って、足をちぢめる
      tilt.rotation.z = m.fall*u*Math.PI/2; raise(Math.hypot(.82*Math.sin(u*Math.PI), cfg.girth*Math.min(0, Math.cos(u*Math.PI))));
      J.body.position.copy(rest.body); J.body.rotation.set(0, 0, 0); J.chest.rotation.set(0, 0, 0); J.head.rotation.set(.2*limp, 0, 0);
      const curl = ramp(m.t, .5, 1.3);
      for (const [i, leg] of ['a', 'm', 'r'].entries()) for (const [side, s] of [['L', 1], ['R', -1]]) { J[leg+side].position.copy(rest[leg+side]); J[leg+side].rotation.set(0, 0, s*(Math.sin(m.t*26+i*2+s)*.3*hump(m.t, .15, 1.2)-.55*curl)); }
      return setPincers(m, m.t < .5 ? 1 : 1-.6*curl);
    }
    if (cfg.move === 'frog') { // あお向けにひっくり返って、足をけいれんさせる
      tilt.rotation.z = m.fall*u*Math.PI/2; raise(Math.hypot(cfg.half*Math.sin(u*Math.PI), cfg.girth*Math.min(0, Math.cos(u*Math.PI))));
      J.body.position.copy(rest.body); J.body.rotation.set(0, 0, 0); J.chest.rotation.set(0, 0, 0); J.chest.scale.set(1, 1, 1); J.head.rotation.set(0, 0, 0); J.lash.visible = false;
      for (const [side, s] of [['L', 1], ['R', -1]]) { J['f'+side].position.copy(rest['f'+side]); J['b'+side].position.copy(rest['b'+side]); J['f'+side].rotation.x = -.3*limp+kick*s; J['fp'+side].rotation.x = .3*limp; J['b'+side].rotation.x = .45*limp-kick*s*1.3; J['bp'+side].rotation.x = .4*limp; }
      return setJaw(m, m.t < .5 ? 1 : 1-.6*ramp(m.t, .5, 1.2));
    }
    if (cfg.move === 'bee') { // 羽が止まって落ち、あお向けで足をちぢめる
      tilt.rotation.z = m.fall*u*Math.PI/2; raise((m.alt+Math.hypot(cfg.half*Math.sin(u*Math.PI), cfg.girth*Math.min(0, Math.cos(u*Math.PI)))*m.scale)/m.scale);
      const curl = ramp(m.t, .55, 1.4), buzz = hump(m.t, 0, 1.1);
      J.body.position.copy(rest.body); J.body.rotation.set(.06*limp, 0, 0); J.head.rotation.set(.35*limp, 0, 0); J.abd.rotation.set(-.35*curl, 0, 0); J.abd2.rotation.set(-.5*curl, 0, 0);
      for (const [i, leg] of ['a', 'm', 'r'].entries()) for (const [side, s] of [['L', 1], ['R', -1]]) { J[leg+side].rotation.set(0, 0, s*(Math.sin(m.t*27+i*2+s)*.25*buzz-.45*curl)); J[leg+'p'+side].rotation.set(0, 0, -s*.9*curl); }
      setWings(m, Math.sin(m.t*70)*.5*buzz*(1-u*.7)+.12, .35+.35*limp, 0);
      return setMandibles(m, m.t < .5 ? 1 : 1-.6*curl);
    }
    if (cfg.move === 'leech') { // 横に倒れてのたうち、丸く縮む
      const wild = hump(m.t, 0, 1.3), curl = ramp(m.t, .7, 1.7);
      raise(cfg.girth*Math.sin(u*Math.PI/2)); m.ph += .2*wild;
      crawl(m, {arch:.75+.6*wild*Math.sin(m.t*13)+.7*curl, lift:.4*wild*Math.cos(m.t*11), sway:.08*wild, shift:0, foot:0, flat:u > .5}); swell(m, -1, 0);
      return setSucker(m, m.t < .5 ? 1 : 1-.55*ramp(m.t, .5, 1.3));
    }
    if (cfg.move === 'shroom') { // かさのふちと足で地面に寝る
      tilt.rotation.z = m.fall*u*.2; raise(cfg.girth*u**1.2);
      J.body.position.copy(rest.body); J.body.rotation.set(0, 0, 0); J.body.scale.set(1-.05*limp, 1, 1-.05*limp); J.head.scale.set(1, 1, 1); J.head.rotation.set(.1*limp, 0, 0); J.cap.scale.set(1, 1, 1); J.cap.rotation.set(0, 0, 0);
      for (const [side, s] of [['L', 1], ['R', -1]]) { J['leg'+side].position.copy(rest['leg'+side]); J['leg'+side].rotation.x = kick*s*1.4; J['arm'+side].rotation.set(-.3*limp+kick*s, 0, s*.5*(1-limp)); J['hand'+side].rotation.set(0, 0, 0); }
      return setJaw(m, m.t < .5 ? 1 : 1-.45*ramp(m.t, .5, 1.2));
    }
    J.body.position.set(m.fall*cfg.girth*u, rest.body.y, rest.body.z); J.body.rotation.set(0, 0, 0); J.chest.rotation.set(.1*limp, 0, 0);
    J.head.rotation.set(ease(now.head, .12, limp), 0, m.fall*.16*limp);
    for (const leg of ['f', 'b']) for (const side of ['L', 'R']) { J[leg+side].rotation.x = (leg === 'f' ? -.35 : .3)*limp+kick*(side === 'L' ? 1 : -1); J[leg+'p'+side].rotation.x = .35*limp; }
    for (const id of ['tail1', 'tail2', 'tail3']) if (J[id]) J[id].rotation.set(0, J[id].rotation.y*.95, 0);
    setJaw(m, m.t < .5 ? .95 : .95-.5*ramp(m.t, .5, 1.2));
  }

  return {load, build, animate, die, ready:look => models.has(look)};
}
