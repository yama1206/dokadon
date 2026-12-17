// ===== 三面図から作った小さな獣（フィールドラット・ワイルドボア） =====
// 1枚の皮のGLBと骨（asset.extras.bones）。形と絵は全員で共有し、骨だけ1匹ずつ持つ。
// 口は開閉する。ネズミは開いた口の形なので閉じる方へ、イノシシは口の線で切って下あごを開く。
// 見た目だけで、当たりや強さには関わらない。
import {openMouth, gripSkin, insideMesh, hingeOf} from './boss-mouth.js?v=0.74.0';

// girth：横倒しになった時に地面から浮かせる高さ　jaw：[閉じた角度, いっぱいに開いた角度]
const BEASTS = {
  rat:{url:'field_rat', stride:.95, girth:.34, jaw:[-.5, .16], whiskers:true},
  boar:{url:'wild_boar', stride:1.15, girth:.39, jaw:[0, .5],
    mouth:{line:[[.575,.455],[.64,.437],[.70,.418],[.78,.405],[.88,.398]], ramp:.07, fall:[.06,.13], side:[.12,.18], up:[.2,.4], roof:.03, floor:.02, chin:.03, color:0x5a1c1e, tongue:.6, teeth:[.026,.009,4]}},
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

  async function read(look) {
    const cfg = BEASTS[look], {GLTFLoader} = await import('./lib/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(`./img/3d/mobs/${cfg.url}.glb?v=0.74.0`);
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
    return {cfg, bones, inverses, geometry, material, inside, whiskers};
  }
  // 使う分だけ先に読む。読めなかった時は、部品を組み立てた前の体のまま出す
  const load = looks => Promise.all(looks.filter(look => BEASTS[look] && !models.has(look)).map(async look => {
    try { models.set(look, await read(look)); } catch (error) { console.error('雑魚の3Dモデルを読み込めませんでした', look, error); }
  }));

  function build(look) {
    const {cfg, bones, inverses, geometry, material, inside, whiskers} = models.get(look);
    const o = new T.Group(), J = {}, rest = {};
    for (const {id, parent, at} of bones) {
      const bone = J[id] = new T.Bone(), from = parent ? bones.find(b => b.id === parent).at : [0, 0, 0];
      bone.position.set(at[0]-from[0], at[1]-from[1], at[2]-from[2]); rest[id] = bone.position.clone();
      (parent ? J[parent] : o).add(bone);
    }
    const skeleton = new T.Skeleton(bones.map(({id}) => J[id]), inverses), skin = new T.SkinnedMesh(geometry, material);
    skin.receiveShadow = true;
    let mouth = null;
    if (inside) { mouth = new T.SkinnedMesh(inside.geometry, inside.material); mouth.name = 'mouth'; mouth.morphTargetInfluences[0] = 1; }
    for (const mesh of [skin, mouth]) if (mesh) { mesh.frustumCulled = false; o.add(mesh); mesh.bind(skeleton, new T.Matrix4()); }
    if (whiskers) J.head.add(new T.Mesh(whiskers.geometry, whiskers.material));
    return {o, J, rest, look, cfg, mouth, stride:cfg.stride, kind:'beast', now:{jaw:.1, head:0, turn:0, body:0, push:0}, dispose:() => skeleton.dispose()};
  }

  function setJaw(m, open) {
    const {cfg, J, mouth} = m.rig;
    J.jaw.rotation.x = cfg.jaw[0]+(cfg.jaw[1]-cfg.jaw[0])*open;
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

  function animate(m, dt) {
    const {J, rest, now, stride, look} = m.rig, rat = look === 'rat', p = aim(m), run = m.moving, sp = m.speedNow;
    for (const k of ['jaw', 'head', 'turn', 'body', 'push']) now[k] = ease(now[k], p[k], dt*p.quick);
    m.ph += dt*(run ? sp/stride*Math.PI*2 : 0);
    const fast = run ? clamp((sp-1.5)/2.5, 0, 1) : 0; // 歩きは左右交互、走りは前後の足をそろえて跳ねる
    m.rig.amp = ease(m.rig.amp || 0, run ? clamp(.3+sp*.05, .3, rat ? .62 : .72) : 0, dt*12);
    const amp = m.rig.amp, paw = !rat && m.state === 'wind' ? ramp(m.t, .34, .46)*Math.sin((m.t-.34)*21) : 0;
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
    J.head.rotation.set(now.head+beat*.12-now.body*.5, now.turn*.75, 0);
    const flick = Math.max(0, Math.sin(m.idle*1.3+m.hx))**24*Math.sin(m.idle*30)*.3, back = (fast*.35+(m.state === 'wind' || m.state === 'hit' ? .4 : 0));
    m.rig.ears = ease(m.rig.ears || 0, back, dt*9);
    J.earL.rotation.set(-m.rig.ears, m.rig.ears*.6, flick); J.earR.rotation.set(-m.rig.ears, -m.rig.ears*.6, flick*.5);
    const wave = m.idle*(run ? 9 : 2.6);
    ['tail1', 'tail2', 'tail3'].forEach((id, i) => { if (J[id]) J[id].rotation.set(rat ? (run ? .16 : 0)*(i ? -.4 : 1) : -(run ? .5 : .1+.1*breath)*(i ? .5 : 1), Math.sin(wave-i*.9)*(rat ? .22 : .3), 0); });
    setJaw(m, clamp(now.jaw, 0, 1));
  }

  // 横倒し。体の幅の分だけ持ち上げて、地面にめりこまないようにする
  function die(m) {
    const {J, rest, cfg, now} = m.rig, u = clamp(m.t/.35, 0, 1), limp = ramp(m.t, .1, .7), kick = Math.sin(m.t*30)*.22*hump(m.t, .2, 1);
    J.body.position.set(m.fall*cfg.girth*u, rest.body.y, rest.body.z); J.body.rotation.set(0, 0, 0); J.chest.rotation.set(.1*limp, 0, 0);
    J.head.rotation.set(ease(now.head, .12, limp), 0, m.fall*.16*limp);
    for (const leg of ['f', 'b']) for (const side of ['L', 'R']) { J[leg+side].rotation.x = (leg === 'f' ? -.35 : .3)*limp+kick*(side === 'L' ? 1 : -1); J[leg+'p'+side].rotation.x = .35*limp; }
    for (const id of ['tail1', 'tail2', 'tail3']) if (J[id]) J[id].rotation.set(0, J[id].rotation.y*.95, 0);
    setJaw(m, m.t < .5 ? .95 : .95-.5*ramp(m.t, .5, 1.2));
  }

  return {load, build, animate, die, ready:look => models.has(look)};
}
