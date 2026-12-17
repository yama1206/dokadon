// ===== 雑魚（もんだんの小さな魔物）：3Dの体・動き・攻撃 =====
// 体は球やカプセルを組み合わせたアニメ調（セル塗り＋黒い輪郭）。魔物は自然の生き物なので、飾りや防具は付けない。
// 数値はもんだんの値（体力・攻撃・防御）をドカドンの大きさに合わせて倍率をかけて使う。
import {createSlimes} from './slime.js?v=0.79.0';
import {createBeasts} from './mob-beasts.js?v=0.79.0';
export const MOB_DEFS = {
  goblin:         {hp:34, atk:9,  def:2, look:'goblin',  ai:'melee',  spd:3.0, r:.42, h:1.15, reach:1.25, wind:.5},
  goblin_archer:  {hp:26, atk:10, def:1, look:'garcher', ai:'archer', spd:2.8, r:.42, h:1.15, range:14, shot:'arrow', wind:.85},
  slime:          {hp:46, atk:13, def:0, look:'slime',   ai:'hop',    spd:2.1, r:.55, h:.9,  slam:1.9, wind:.8},
  field_rat:      {hp:14, atk:6,  def:0, look:'rat',     ai:'melee',  spd:5.4, r:.32, h:.45, reach:.85, wind:.32, pack:true},
  wild_boar:      {hp:40, atk:11, def:2, look:'boar',    ai:'dash',   spd:3.4, r:.55, h:.95, dash:13, reach:1.3, wind:.75},
  forest_wolf:    {hp:42, atk:12, def:2, look:'wolf',    ai:'dash',   spd:5.0, r:.55, h:1.05, dash:14, reach:1.3, wind:.6, pack:true},
  beetle:         {hp:70, atk:13, def:6, look:'beetle',  ai:'melee',  spd:1.7, r:.7,  h:.85, reach:1.45, wind:.7, guard:true, heavy:true},
  spore_mushroom: {hp:38, atk:6,  def:1, look:'shroom',  ai:'spore',  spd:1.0, r:.5,  h:1.25, cloud:2.6, wind:1.0},
  worker_bee:     {hp:30, atk:10, def:1, look:'bee',     ai:'dash',   spd:4.6, r:.42, h:.8,  dash:12, reach:1.3, wind:.65, pack:true, fly:1.05}, // fly：ふだん飛ぶ高さ
  hanayari:       {hp:50, atk:12, def:2, look:'hanayari',ai:'turret', spd:0,   r:.5,  h:1.6, range:15, shot:'spike', wind:.9, heavy:true},
  mahibana:       {hp:45, atk:5,  def:2, look:'mahibana',ai:'turret', spd:0,   r:.5,  h:1.5, range:13, shot:'pollen', wind:1.1, heavy:true},
  poison_frog:    {hp:58, atk:15, def:2, look:'frog',    ai:'dash',   spd:2.6, r:.5,  h:.8,  dash:10, reach:1.3, hop:true, wind:.7},
  leech:          {hp:50, atk:14, def:0, look:'leech',   ai:'melee',  spd:2.4, r:.42, h:.45, reach:1.15, wind:.55, drain:true},
  carnivore_plant:{hp:90, atk:14, def:3, look:'flytrap', ai:'melee',  spd:.6,  r:.65, h:1.9, reach:2.3, wind:.65, heavy:true},
  bloater:        {hp:110,atk:16, def:2, look:'bloat',   ai:'hop',    spd:1.7, r:.9,  h:1.9, slam:2.7, wind:1.0, float:true, heavy:true},
  parasite:       {hp:70, atk:16, def:0, look:'parasite',ai:'melee',  spd:3.3, r:.42, h:.6,  reach:1.0, wind:.4},
};
const HP_MULT = 5, ATK_MULT = 1.6;

export function createMobs(ctx) {
  const {T, scene, part, joint, SPH, CAP, toon, V, rnd, clamp, wrapA} = ctx;
  // 共通の taper は面の向きが内側なので、裏返して使う（輪郭が正しく外側に出る）
  const taper = (...args) => {
    const g = ctx.taper(...args), idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i+1]; idx[i+1] = idx[i+2]; idx[i+2] = t; }
    g.index.needsUpdate = true; g.computeVertexNormals(); return g;
  };
  const list = [], shots = [], marks = [];
  const basic = c => new T.MeshBasicMaterial({color:c});
  const halfSph = new T.SphereGeometry(1, 18, 10, 0, Math.PI*2, 0, Math.PI/2);
  const cone = new T.ConeGeometry(1, 1, 8).translate(0, .5, 0);
  const torus = new T.TorusGeometry(1, .28, 8, 18);
  const markGeo = new T.CircleGeometry(1, 40).rotateX(-Math.PI/2);
  const ringGeo = new T.RingGeometry(.9, 1, 40).rotateX(-Math.PI/2);
  const markMat = new T.MeshBasicMaterial({color:0xff3020, transparent:true, opacity:.22, depthWrite:false});
  const ringMat = new T.MeshBasicMaterial({color:0xff5030, transparent:true, opacity:.7, depthWrite:false});

  function eyes(parent, x, y, z, s, iris = 0x201008, white = 0xfff6e0) {
    for (const side of [-1, 1]) {
      part(parent, SPH, white, [x*side, y, z], [s, s*1.1, s*.7], null, .012, basic(white));
      part(parent, SPH, iris, [x*side+side*s*.1, y, z+s*.45], [s*.55, s*.65, s*.4], null, 0, basic(iris));
    }
  }
  function leg2(parent, name, x, y, z, a, b, r, c, paw) {
    const up = joint(name+'U', parent, x, y, z), lo = joint(name+'L', up, 0, -a, 0);
    part(up, CAP(a, r), c, [0, -a/2, 0], null, null, .018);
    part(lo, CAP(b, r*.8), c, [0, -b/2, 0], null, null, .016);
    part(lo, SPH, paw ?? c, [0, -b, r*.4], [r*1.1, r*.6, r*1.5], null, .014);
    return [up, lo];
  }

  // ---------- 四つ足（ネズミ・イノシシ・狼） ----------
  function quad(p) {
    const o = new T.Group(), J = {};
    const bodyY = p.hip + p.bh*.25;
    const body = J.body = joint('body', o, 0, bodyY, 0);
    part(body, SPH, p.c, [0, 0, 0], [p.bw/2, p.bh/2, p.len/2], null, .022);
    part(body, SPH, p.c, [0, p.bh*.1, p.len*.24], [p.bw*.52, p.bh*.52, p.len*.28], null, .022);
    part(body, SPH, p.c2, [0, -p.bh*.2, .02], [p.bw*.4, p.bh*.32, p.len*.4], null, 0);
    if (p.mane) for (let i = 0; i < 6; i++) part(body, cone, p.mane, [0, p.bh*.38-i*.01, p.len*.32-i*p.len*.1], [p.bw*.09, p.bh*.32, p.bw*.12], [-.5, 0, 0], .012);
    const head = J.head = joint('head', body, 0, p.bh*.18, p.len*.5);
    const hs = p.hs;
    part(head, SPH, p.c, [0, 0, hs*.25], [hs*.55, hs*.5, hs*.58], null, .02);
    part(head, SPH, p.snoutC ?? p.c2, [0, -hs*.14, hs*.32+p.sl*.55], [hs*.3, hs*.27, p.sl*.62], null, .016);
    part(head, SPH, p.nose ?? 0x2a1a14, [0, -hs*.08, hs*.32+p.sl*1.12], [hs*.13, hs*.1, hs*.06], null, 0);
    eyes(head, hs*.3, hs*.12, hs*.62, hs*.1, p.eye ?? 0x1a0c06);
    if (p.ear === 'point') for (const s of [-1, 1]) part(head, cone, p.c, [s*hs*.3, hs*.32, hs*.1], [hs*.14, hs*.42, hs*.08], [-.2, 0, -s*.25], .014);
    if (p.ear === 'round') for (const s of [-1, 1]) {
      part(head, SPH, p.c, [s*hs*.36, hs*.38, hs*.05], [hs*.22, hs*.22, hs*.06], null, .012);
      part(head, SPH, p.earIn ?? p.c2, [s*hs*.36, hs*.38, hs*.09], [hs*.15, hs*.15, hs*.03], null, 0);
    }
    if (p.ear === 'flop') for (const s of [-1, 1]) part(head, SPH, p.c, [s*hs*.4, hs*.22, hs*.05], [hs*.12, hs*.2, hs*.08], [0, 0, -s*.7], .012);
    if (p.tusk) for (const s of [-1, 1]) part(head, taper([V(s*hs*.2, -hs*.22, hs*.3+p.sl*.8), V(s*hs*.32, -hs*.05, hs*.3+p.sl*.95), V(s*hs*.3, hs*.15, hs*.3+p.sl*.85)], hs*.06, hs*.015), 0xf0e6c8, null, null, null, .01);
    if (p.teeth) for (const s of [-1, 1]) part(head, cone, 0xffffff, [s*hs*.1, -hs*.3, hs*.3+p.sl*.9], [hs*.03, hs*.09, hs*.03], [Math.PI, 0, 0], 0);
    const lx = p.bw*.3, ly = -p.bh*.25, lz = p.len*.32, a = p.hip*.52, b = p.hip*.48, lr = p.legR;
    [J.flU, J.flL] = leg2(body, 'fl', lx, ly, lz, a, b, lr, p.c, p.paw);
    [J.frU, J.frL] = leg2(body, 'fr', -lx, ly, lz, a, b, lr, p.c, p.paw);
    [J.blU, J.blL] = leg2(body, 'bl', lx, ly, -lz, a, b, lr*1.1, p.c, p.paw);
    [J.brU, J.brL] = leg2(body, 'br', -lx, ly, -lz, a, b, lr*1.1, p.c, p.paw);
    J.tail = joint('tail', body, 0, p.bh*.15, -p.len*.48);
    if (p.tail === 'thin') part(J.tail, taper([V(0, 0, 0), V(0, -.05, -p.len*.4), V(0, -.02, -p.len*.85)], .035, .012), p.tailC ?? p.c2, null, null, null, .01);
    if (p.tail === 'bushy') part(J.tail, SPH, p.c, [0, -.05, -p.len*.25], [p.bw*.16, p.bw*.16, p.len*.3], [-.5, 0, 0], .018);
    if (p.tail === 'stub') part(J.tail, taper([V(0, 0, 0), V(0, -.06, -.12), V(0, -.14, -.16)], .03, .015), p.c, null, null, null, .01);
    return {o, J, bodyY, stride:p.hip*2.4, kind:'quad'};
  }
  function animQuad(m, dt) {
    const J = m.J, run = m.moving, sp = m.speedNow;
    m.ph += dt*(run ? sp/m.rig.stride*Math.PI*2 : 0);
    const amp = run ? clamp(.35+sp*.05, .35, .85) : 0;
    const legs = [['fl', 0], ['br', 0], ['fr', Math.PI], ['bl', Math.PI]];
    for (const [k, off] of legs) {
      const s = Math.sin(m.ph+off), c = Math.cos(m.ph+off);
      J[k+'U'].rotation.x = -s*amp;
      J[k+'L'].rotation.x = (k[0] === 'f' ? 1 : -1)*Math.max(0, c)*amp*.9;
    }
    J.body.position.y = m.rig.bodyY + (run ? Math.abs(Math.cos(m.ph))*.04 : Math.sin(m.idle*2)*.01);
    J.tail.rotation.y = Math.sin(m.idle*(run ? 9 : 3))*.4;
    let pitch = 0, bodyPitch = 0;
    if (m.state === 'wind') { pitch = -.35; bodyPitch = -.12; J.body.position.y -= .05; }
    if (m.state === 'strike') pitch = .35;
    if (m.state === 'dash') bodyPitch = .1;
    J.head.rotation.x += (pitch+Math.sin(m.idle*1.6)*.05-J.head.rotation.x)*Math.min(1, dt*12);
    J.body.rotation.x += (bodyPitch-J.body.rotation.x)*Math.min(1, dt*10);
  }

  // ---------- ゴブリン（二本足の小鬼。持っているのは拾った木の枝と手作りの弓だけ） ----------
  function goblin(archer) {
    const o = new T.Group(), J = {}, skin = archer ? 0x74b048 : 0x5cae3c, dark = archer ? 0x3c6a24 : 0x2a5a1a, belly = 0x9ccc6c;
    const hips = J.hips = joint('hips', o, 0, .5, 0);
    part(hips, SPH, skin, [0, .02, 0], [.2, .16, .16], null, .02);
    const spine = J.spine = joint('spine', hips, 0, .08, 0);
    part(spine, SPH, skin, [0, .2, .03], [.25, .24, .2], null, .022);
    part(spine, SPH, belly, [0, .14, .1], [.17, .16, .12], null, 0);
    const head = J.head = joint('head', spine, 0, .42, .08);
    part(head, SPH, skin, [0, .14, 0], [.22, .2, .21], null, .02);
    part(head, SPH, skin, [0, .07, .2], [.06, .07, .12], [-.3, 0, 0], .014);
    part(head, SPH, dark, [0, .27, -.02], [.17, .07, .16], null, 0);
    eyes(head, .09, .17, .17, .045, 0xd8a000, 0xfff0a0);
    part(head, SPH, 0x401010, [0, .02, .17], [.09, .025, .04], null, 0, basic(0x401010));
    for (const s of [-1, 1]) {
      part(head, cone, skin, [s*.2, .16, -.02], [.06, .34, .035], [0, 0, -s*1.25], .012);
      part(head, cone, 0xfff6e0, [s*.05, .015, .19], [.012, .04, .012], [Math.PI, 0, 0], 0);
    }
    for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
      const ua = J['uArm'+k] = joint('uArm'+k, spine, s*.25, .32, 0);
      part(ua, CAP(.2, .055), skin, [0, -.1, 0], null, null, .014);
      const fa = J['fArm'+k] = joint('fArm'+k, ua, 0, -.22, 0);
      part(fa, CAP(.2, .05), skin, [0, -.1, 0], null, null, .014);
      part(fa, SPH, skin, [0, -.23, 0], [.07, .07, .07], null, .012);
      J['hand'+k] = joint('hand'+k, fa, 0, -.24, 0);
      ua.rotation.z = s*.25;
      const th = J['thigh'+k] = joint('thigh'+k, hips, s*.1, -.06, 0);
      part(th, CAP(.16, .07), skin, [0, -.1, 0], null, null, .015);
      const sh = J['shin'+k] = joint('shin'+k, th, 0, -.2, 0);
      part(sh, CAP(.14, .055), skin, [0, -.1, 0], null, null, .014);
      part(sh, SPH, dark, [0, -.22, .06], [.07, .04, .12], null, .012);
    }
    if (!archer) {
      // 拾った木の枝のこん棒
      const club = joint('club', J.handR, 0, 0, 0);
      part(club, taper([V(0, -.05, 0), V(0, .1, .22), V(0, .2, .5)], .03, .075), 0x7a5230, null, null, null, .014);
      club.rotation.x = 1.4;
    } else {
      const bow = joint('bow', J.handL, 0, 0, 0);
      part(bow, taper([V(0, -.36, -.08), V(0, 0, .06), V(0, .36, -.08)], .022, .022), 0x7a5230, null, null, null, .01);
      part(bow, CAP(.7, .004), 0xe8e0c8, [0, 0, -.08], null, null, 0);
      bow.rotation.set(0, 0, 0);
    }
    return {o, J, kind:'biped', archer, stride:.75};
  }
  function animBiped(m, dt) {
    const J = m.J, run = m.moving;
    m.ph += dt*(run ? m.speedNow/m.rig.stride*Math.PI*2 : 0);
    const s = Math.sin(m.ph), amp = run ? .7 : 0;
    J.thighL.rotation.x = -s*amp; J.thighR.rotation.x = s*amp;
    J.shinL.rotation.x = Math.max(0, Math.cos(m.ph))*amp; J.shinR.rotation.x = Math.max(0, -Math.cos(m.ph))*amp;
    J.hips.position.y = .5 + (run ? Math.abs(Math.cos(m.ph))*.04 : Math.sin(m.idle*2.4)*.008);
    J.spine.rotation.x = .35 + (run ? .1 : 0);
    J.head.rotation.x = -.3;
    let lx = s*amp*.6, rx = -s*amp*.6, lf = -.4, rf = -.4;
    if (!m.rig.archer) {
      if (m.state === 'wind') { rx = -2.7; rf = -.6; J.spine.rotation.x = .1; }
      else if (m.state === 'strike') { rx = clamp(-2.7+m.t*16, -2.7, .4); rf = -.1; J.spine.rotation.x = .55; }
    } else if (m.state === 'wind' || m.state === 'strike') {
      lx = -1.5; lf = 0; rx = -1.4; rf = m.state === 'wind' ? -1.9 : -.6; J.spine.rotation.x = .15; J.head.rotation.x = -.1;
    }
    const k = Math.min(1, dt*14);
    J.uArmL.rotation.x += (lx-J.uArmL.rotation.x)*k; J.uArmR.rotation.x += (rx-J.uArmR.rotation.x)*k;
    J.fArmL.rotation.x += (lf-J.fArmL.rotation.x)*k; J.fArmR.rotation.x += (rf-J.fArmR.rotation.x)*k;
  }

  // ---------- 膨張体（浮かぶ袋の体） ----------
  function blob() {
    const o = new T.Group(), J = {};
    const body = J.body = joint('body', o, 0, 0, 0);
    J.float = joint('float', body, 0, 1.0, 0);
    part(J.float, SPH, 0x8a9a50, [0, 0, 0], [.9, .82, .88], null, .03);
    part(J.float, SPH, 0xb4bc78, [0, -.2, .3], [.6, .5, .55], null, 0);
    for (let i = 0; i < 11; i++) {
      const a = i*2.4, y = rnd(-.4, .6), r = Math.sqrt(1-y*y/.7);
      part(J.float, SPH, [0x8a5aa0, 0x6a8a3a, 0x9a6ab0][i%3], [Math.cos(a)*r*.84, y, Math.sin(a)*r*.82], [.12, .1, .12].map(v => v*rnd(.8, 1.5)), null, .012);
    }
    eyes(J.float, .26, .22, .7, .1, 0x501818, 0xf0f0a0);
    part(J.float, SPH, 0x3a2016, [0, -.12, .8], [.22, .1, .06], null, 0, basic(0x3a2016));
    J.tend = [];
    for (let i = 0; i < 5; i++) {
      const a = i/5*Math.PI*2, t = joint('t'+i, J.float, Math.cos(a)*.45, -.62, Math.sin(a)*.45);
      part(t, taper([V(0, 0, 0), V(0, -.25, .05), V(0, -.55, 0)], .07, .02), 0x6a7a3a, null, null, null, .012);
      J.tend.push(t);
    }
    return {o, J, kind:'blob'};
  }
  function animBlob(m, dt) {
    const J = m.J;
    let y = Math.sin(m.idle*1.8)*.12, s = 1+Math.sin(m.idle*2.2)*.03;
    if (m.state === 'wind') { y = .5+m.t*.3; s = 1.08+Math.sin(m.t*26)*.03; }
    if (m.state === 'strike') { const u = clamp(m.t/.4, 0, 1); y = (1-u*u)*.9-.55*u; s = u > .9 ? 1.25 : 1.05; }
    J.float.position.y = 1.0+y; J.float.scale.setScalar(s);
    J.tend.forEach((t, i) => { t.rotation.x = Math.sin(m.idle*3+i)*.3; t.rotation.z = Math.cos(m.idle*2.6+i)*.3; });
  }

  // ---------- 虫（森甲虫・寄生体） ----------
  function bug(parasite) {
    const o = new T.Group(), J = {};
    const body = J.body = joint('body', o, 0, parasite ? .34 : .42, 0);
    J.legs = [];
    if (!parasite) {
      const shell = 0x2f5a4c;
      part(body, halfSph, shell, [0, 0, -.12], [.6, .42, .78], null, .024);
      part(body, SPH, 0x1e3a32, [0, -.02, -.12], [.58, .14, .76], null, 0);
      part(body, CAP(1.2, .012), 0x10201a, [0, .4, -.12], null, [Math.PI/2, 0, 0], 0, basic(0x10201a));
      part(body, SPH, 0x8ad0b8, [.18, .3, -.3], [.12, .05, .2], [0, 0, -.6], 0, basic(0x9adcc6));
      part(body, SPH, shell, [0, .08, .58], [.38, .26, .26], null, .02);
      const head = J.head = joint('head', body, 0, .02, .82);
      part(head, SPH, 0x24443a, [0, 0, .05], [.24, .18, .2], null, .018);
      part(head, taper([V(0, .08, .12), V(0, .26, .34), V(0, .46, .36), V(0, .54, .26)], .08, .025), 0x1a2a24, null, null, null, .014);
      eyes(head, .16, .06, .14, .045, 0xffd040, 0x302010);
      for (const s of [-1, 1]) part(head, taper([V(s*.1, -.05, .18), V(s*.2, -.08, .32), V(s*.08, -.08, .42)], .035, .012), 0x1a2a24, null, null, null, .01);
    } else {
      part(body, SPH, 0x8a5aa0, [0, .06, -.3], [.4, .34, .48], null, .022);
      part(body, SPH, 0x6a3a80, [0, .02, .18], [.24, .2, .24], null, .02);
      for (let i = 0; i < 7; i++) part(body, SPH, 0xe0a0ff, [rnd(-.3, .3), rnd(.1, .36), rnd(-.6, -.05)], [.05, .05, .05], null, 0, basic(0xf0c0ff));
      const head = J.head = joint('head', body, 0, 0, .4);
      part(head, SPH, 0x5a2a70, [0, 0, .02], [.16, .13, .14], null, .016);
      eyes(head, .07, .05, .12, .03, 0xff4040, 0xffe0e0);
      for (const s of [-1, 1]) part(head, taper([V(s*.06, .06, .1), V(s*.14, .16, .22), V(s*.12, .22, .34)], .022, .008), 0x5a2a70, null, null, null, .008);
    }
    const n = 3;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const z = parasite ? .25-i*.22 : .45-i*.38, l = joint('leg', body, s*(parasite ? .22 : .42), -.02, z);
      const len = parasite ? .36 : .42;
      part(l, taper([V(0, 0, 0), V(s*len*.55, .12, 0), V(s*len*.9, -.1, 0), V(s*len, -(parasite ? .34 : .4), 0)], parasite ? .04 : .06, parasite ? .018 : .025), parasite ? 0x4a2060 : 0x1a2a24, null, null, null, .012);
      l.userData = {s, i};
      J.legs.push(l);
    }
    return {o, J, kind:'bug', parasite, stride:parasite ? .55 : .7};
  }
  function animBug(m, dt) {
    const J = m.J;
    m.ph += dt*(m.moving ? m.speedNow/m.rig.stride*Math.PI*2 : 0);
    for (const l of J.legs) {
      const {s, i} = l.userData, ph = m.ph + (i%2 === (s > 0 ? 0 : 1) ? 0 : Math.PI);
      l.rotation.y = Math.sin(ph)*(m.moving ? .45 : .05)*s;
      l.rotation.z = Math.max(0, Math.cos(ph))*(m.moving ? .3 : 0)*s;
    }
    J.body.position.y = (m.rig.parasite ? .34 : .42) + (m.moving ? Math.abs(Math.sin(m.ph*2))*.02 : 0);
    let hp = 0, bp = 0;
    if (m.state === 'wind') { hp = .35; bp = -.08; }
    if (m.state === 'strike') { hp = -.45; bp = .08; }
    J.head.rotation.x += (hp-J.head.rotation.x)*Math.min(1, dt*12);
    J.body.rotation.x += (bp-J.body.rotation.x)*Math.min(1, dt*10);
  }

  // ---------- 植物（毒胞子キノコ・ハナヤリ・マヒバナ・食虫花） ----------
  function plant(look) {
    const o = new T.Group(), J = {};
    J.base = joint('base', o, 0, 0, 0);
    if (look === 'shroom') {
      const body = J.body = joint('body', J.base, 0, 0, 0);
      part(body, CAP(.42, .2), 0xf2e2c4, [0, .42, 0], null, null, .02);
      eyes(body, .08, .52, .17, .045);
      part(body, SPH, 0x4a2a1a, [0, .42, .19], [.05, .025, .02], null, 0, basic(0x4a2a1a));
      J.cap = joint('cap', body, 0, .78, 0);
      part(J.cap, halfSph, 0xc86a9a, [0, -.06, 0], [.64, .46, .64], null, .024);
      part(J.cap, SPH, 0xe8c8a8, [0, -.07, 0], [.6, .07, .6], null, 0);
      for (let i = 0; i < 9; i++) {
        const a = i*2.4, r = i ? rnd(.25, .5) : 0;
        part(J.cap, SPH, 0xfff4f0, [Math.cos(a)*r, .32-r*r*.55, Math.sin(a)*r], [.08, .03, .08], [Math.sin(a)*r*.9, 0, -Math.cos(a)*r*.9], 0);
      }
      for (const s of [-1, 1]) { J['foot'+s] = joint('foot', body, s*.12, .05, 0); part(J['foot'+s], SPH, 0xe8d8b4, [0, 0, .06], [.09, .06, .13], null, .012); }
      return {o, J, kind:'plant', look, stride:.4};
    }
    for (let i = 0; i < 5; i++) {
      const a = i/5*Math.PI*2;
      part(J.base, SPH, look === 'flytrap' ? 0x3e7a32 : 0x4a9a3a, [Math.cos(a)*.38, .05, Math.sin(a)*.38], [.36, .05, .14], [0, -a, .15], .014);
    }
    if (look === 'flytrap') {
      J.stem = joint('stem', J.base, 0, 0, 0);
      part(J.stem, taper([V(0, 0, 0), V(0, .6, -.1), V(0, 1.2, .05)], .14, .1), 0x4a8a3a, null, null, null, .018);
      const head = J.head = joint('head', J.stem, 0, 1.25, .1);
      J.top = joint('top', head, 0, 0, -.1); J.bot = joint('bot', head, 0, 0, -.1);
      part(J.top, halfSph, 0x4a8a3a, [0, 0, .35], [.42, .32, .45], null, .02);
      part(J.top, SPH, 0xc03040, [0, .01, .35], [.38, .04, .41], null, 0);
      part(J.bot, halfSph, 0x4a8a3a, [0, 0, .35], [.42, .28, .45], [Math.PI, 0, 0], .02);
      part(J.bot, SPH, 0xa02030, [0, -.01, .35], [.38, .04, .41], null, 0);
      for (let i = 0; i < 9; i++) {
        const a = (i/8-.5)*Math.PI*1.1, x = Math.sin(a)*.4, z = .35+Math.cos(a)*.42;
        part(J.top, cone, 0xfff6e0, [x, 0, z], [.03, .14, .03], [Math.PI, 0, 0], 0);
        part(J.bot, cone, 0xfff6e0, [x, 0, z], [.03, .12, .03], null, 0);
      }
      eyes(J.top, .14, .2, .55, .05, 0x301010, 0xf0f080);
      return {o, J, kind:'plant', look, stride:.6};
    }
    J.stem = joint('stem', J.base, 0, 0, 0);
    const petal = look === 'hanayari' ? 0xff8ab8 : 0xf0d040, core = look === 'hanayari' ? 0xffe070 : 0x8a5a20;
    part(J.stem, taper([V(0, 0, 0), V(.05, .5, 0), V(0, 1.05, .05)], .07, .05), 0x4a9a3a, null, null, null, .016);
    for (const s of [-1, 1]) part(J.stem, SPH, 0x5aaa44, [s*.16, .55, 0], [.18, .04, .08], [0, 0, s*.5], .012);
    const head = J.head = joint('head', J.stem, 0, 1.1, .05);
    for (let i = 0; i < 7; i++) {
      const a = i/7*Math.PI*2;
      part(head, SPH, petal, [Math.cos(a)*.26, Math.sin(a)*.26, .02], [.15, .09, .04], [0, 0, a], .012);
    }
    part(head, SPH, core, [0, 0, .06], [.15, .15, .1], null, .014);
    if (look === 'hanayari') part(head, cone, 0xf4ecd0, [0, 0, .1], [.06, .5, .06], [Math.PI/2, 0, 0], .01);
    else for (let i = 0; i < 6; i++) part(head, SPH, 0xffe890, [rnd(-.08, .08), rnd(-.08, .08), .16], [.03, .03, .03], null, 0, basic(0xfff0a0));
    eyes(head, .06, .04, .16, .028);
    return {o, J, kind:'plant', look, stride:.6};
  }
  function animPlant(m, dt) {
    const J = m.J, look = m.rig.look;
    if (look === 'shroom') {
      m.ph += dt*(m.moving ? 7 : 0);
      const s = Math.sin(m.ph);
      J.body.rotation.z = s*.12; J.foot1.position.z = s*.06; J['foot-1'].position.z = -s*.06;
      let sq = 1+Math.sin(m.idle*2.5)*.03;
      if (m.state === 'wind') sq = 1-clamp(m.t, 0, 1)*.25;
      if (m.state === 'strike') sq = 1.3-clamp(m.t*2, 0, 1)*.3;
      J.cap.scale.set(1/Math.sqrt(sq), sq, 1/Math.sqrt(sq));
      return;
    }
    J.stem.rotation.z = Math.sin(m.idle*1.3)*.05;
    if (look === 'flytrap') {
      let open = .25+Math.sin(m.idle*2)*.08, lean = 0;
      if (m.state === 'wind') { open = .9; lean = -.25; }
      if (m.state === 'strike') { open = m.t < .12 ? .9 : 0; lean = .5; }
      J.top.rotation.x += (-open*.6-J.top.rotation.x)*Math.min(1, dt*16);
      J.bot.rotation.x += (open*.5-J.bot.rotation.x)*Math.min(1, dt*16);
      J.stem.rotation.x += (lean-J.stem.rotation.x)*Math.min(1, dt*10);
      return;
    }
    let lean = 0;
    if (m.state === 'wind') lean = -.3+Math.sin(m.t*30)*.03;
    if (m.state === 'strike') lean = .25;
    J.stem.rotation.x += (lean-J.stem.rotation.x)*Math.min(1, dt*10);
    J.head.rotation.z += dt*(m.state === 'wind' ? 6 : .4);
  }

  // ---------- 毒沼ガエル ----------
  function frog() {
    const o = new T.Group(), J = {};
    const body = J.body = joint('body', o, 0, .32, 0);
    part(body, SPH, 0x5a9a3a, [0, .05, 0], [.42, .3, .5], [-.25, 0, 0], .022);
    part(body, SPH, 0xe8d060, [0, -.08, .12], [.34, .18, .38], [-.25, 0, 0], 0);
    for (let i = 0; i < 8; i++) part(body, SPH, 0x1e3a18, [rnd(-.3, .3), .25+rnd(-.05, .05), rnd(-.35, .2)], [.07, .03, .07].map(v => v*rnd(.8, 1.4)), null, 0);
    const head = J.head = joint('head', body, 0, .12, .38);
    part(head, SPH, 0x5a9a3a, [0, 0, .08], [.36, .2, .3], null, .02);
    for (const s of [-1, 1]) {
      part(head, SPH, 0x5a9a3a, [s*.2, .16, .02], [.12, .12, .12], null, .016);
      part(head, SPH, 0xffb020, [s*.22, .2, .08], [.08, .08, .06], null, 0, basic(0xffb020));
      part(head, SPH, 0x101010, [s*.22, .2, .13], [.02, .06, .02], null, 0, basic(0x101010));
    }
    part(head, CAP(.4, .01), 0x2a1a10, [0, -.04, .32], null, [0, 0, Math.PI/2], 0, basic(0x2a1a10));
    const tongue = J.tongue = joint('tongue', head, 0, -.05, .28); tongue.visible = false; // 近くの相手をはたく舌
    part(tongue, SPH, 0x3a1014, [0, 0, .03], [.17, .09, .06], null, 0);
    const lash = J.lash = joint('lash', tongue, 0, 0, 0);
    part(lash, CAP(.8, .045), 0xd06078, [0, 0, .42], null, [Math.PI/2, 0, 0], .012);
    part(lash, SPH, 0xe07890, [0, 0, .86], [.1, .07, .12], null, .012);
    for (const s of [-1, 1]) {
      const th = J['th'+s] = joint('th', body, s*.3, -.05, -.25);
      part(th, SPH, 0x5a9a3a, [s*.05, 0, .08], [.13, .13, .28], null, .016);
      const sh = J['sh'+s] = joint('sh', th, s*.08, -.06, .25);
      part(sh, CAP(.3, .06), 0x4a8a30, [0, 0, -.18], null, [Math.PI/2, 0, 0], .014);
      part(sh, SPH, 0x4a8a30, [s*.04, -.16, -.3], [.12, .03, .14], null, .01);
      const fl = joint('fl', body, s*.22, -.1, .3);
      part(fl, CAP(.18, .04), 0x4a8a30, [0, -.1, 0], null, null, .012);
      part(fl, SPH, 0x4a8a30, [0, -.2, .04], [.08, .02, .08], null, .008);
    }
    return {o, J, kind:'frog'};
  }
  function animFrog(m, dt) {
    const J = m.J;
    let y = .32, ext = 0;
    if (m.moving) { const h = (m.idle*2.2)%1; y += Math.sin(h*Math.PI)*.35; ext = Math.sin(h*Math.PI); }
    if (m.state === 'dash') { const h = clamp(m.t/.6, 0, 1); y += Math.sin(h*Math.PI)*1.1; ext = 1; }
    if (m.state === 'wind') { y -= .06; J.body.rotation.x = -.15; } else J.body.rotation.x *= .8;
    const lick = m.state === 'strike' ? Math.sin(clamp(m.t/.34, 0, 1)*Math.PI) : 0; // 口を開けて舌を伸ばし、すぐ引っこめる
    J.tongue.visible = lick > .01 || (m.state === 'wind' && m.t > m.d.wind*.5);
    J.lash.scale.z = Math.max(.05, lick); J.lash.rotation.y = Math.sin(m.t*16)*.18*lick;
    J.head.position.z = .38+.1*lick;
    J.body.position.y = y;
    for (const s of [-1, 1]) { J['th'+s].rotation.x = ext*.9; J['sh'+s].rotation.x = -ext*.8; }
    J.head.scale.y = 1+(m.state === 'wind' ? Math.sin(m.t*30)*.05 : 0);
  }

  // ---------- 血吸いヒル（節の体） ----------
  function leech() {
    const o = new T.Group(), J = {segs:[]};
    for (let i = 0; i < 7; i++) {
      const s = joint('seg', o, 0, 0, 0), r = .28-Math.abs(i-2)*.03;
      part(s, SPH, 0x7a2a2a, [0, 0, 0], [r, r*.72, r*1.05], null, .018);
      part(s, SPH, 0xb05048, [0, -r*.3, 0], [r*.8, r*.4, r*.9], null, 0);
      part(s, SPH, 0x4a1418, [0, r*.66, 0], [r*.4, r*.1, r*.7], null, 0);
      J.segs.push({j:s, r});
    }
    const head = J.segs[0].j;
    part(head, torus, 0x5a1a1e, [0, 0, .22], [.13, .13, .13], null, .012);
    for (let i = 0; i < 6; i++) { const a = i/6*Math.PI*2; part(head, cone, 0xfff0e0, [Math.cos(a)*.08, Math.sin(a)*.08, .22], [.02, .06, .02], [Math.PI/2, 0, -a], 0); }
    eyes(head, .09, .14, .1, .03, 0xff6040, 0xffe0c0);
    return {o, J, kind:'leech'};
  }
  function animLeech(m, dt) {
    m.ph += dt*(m.moving ? 7 : 1.5);
    const segs = m.J.segs;
    let lift = 0;
    if (m.state === 'wind') lift = .35;
    if (m.state === 'strike') lift = -.05;
    let z = .65;
    segs.forEach(({j, r}, i) => {
      const w = Math.sin(m.ph-i*.9);
      j.position.set(w*.08, r*.7+Math.max(0, Math.sin(m.ph*.5-i*.7))*.05+(i < 2 ? lift*(2-i)*.5 : 0), z+(m.state === 'strike' && i < 3 ? .4 : 0));
      j.rotation.y = Math.cos(m.ph-i*.9)*.25;
      z -= r*1.65;
    });
  }

  const slimes = createSlimes(ctx), beasts = createBeasts(ctx);
  const BUILD = {
    rat:() => quad({len:.8, hip:.2, bw:.42, bh:.36, c:0x9a8a7a, c2:0xc8b8a8, hs:.36, sl:.18, snoutC:0xb8a898, nose:0xe0a0a0, ear:'round', earIn:0xe8a8a8, tail:'thin', tailC:0xd8a8a8, legR:.035, eye:0x200808, teeth:true}),
    boar:() => quad({len:1.15, hip:.36, bw:.62, bh:.58, c:0x6a4a34, c2:0x8a6a4a, hs:.5, sl:.26, snoutC:0x8a6a54, nose:0xd09080, ear:'point', tail:'stub', legR:.07, tusk:true, mane:0x3a2618, paw:0x2a1a12}),
    wolf:() => quad({len:1.25, hip:.55, bw:.46, bh:.48, c:0x8a7a5a, c2:0xc8b898, hs:.42, sl:.3, nose:0x1a1410, ear:'point', tail:'bushy', legR:.06, teeth:true, eye:0x402000, mane:0x6a5a40}),
    goblin:() => goblin(false), garcher:() => goblin(true),
    slime:() => slimes.build(), bloat:blob,
    beetle:() => bug(false), bee:() => bug(false), parasite:() => bug(true),
    shroom:() => plant('shroom'), hanayari:() => plant('hanayari'), mahibana:() => plant('mahibana'), flytrap:() => plant('flytrap'),
    frog, leech,
  };
  const ANIM = {quad:animQuad, biped:animBiped, blob:animBlob, slime:slimes.animate, beast:beasts.animate, bug:animBug, plant:animPlant, frog:animFrog, leech:animLeech};

  // ---------- 出現・動き ----------
  function spawn(id, x, z, opts = {}) {
    const d = MOB_DEFS[id];
    const rig = beasts.ready(d.look) ? beasts.build(d.look) : BUILD[d.look]();
    rig.o.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const scale = opts.scale || rnd(.92, 1.08);
    rig.o.scale.setScalar(scale);
    scene.add(rig.o);
    const m = {id, d, rig, J:rig.J, o:rig.o, x, z, yaw:opts.yaw ?? rnd(0, Math.PI*2), hx:x, hz:z, scale,
      hp:d.hp*HP_MULT, maxHp:d.hp*HP_MULT, state:'idle', t:0, idle:rnd(0, 9), ph:rnd(0, 6), aggro:false, cd:rnd(.5, 1.5), alt:d.fly || 0, fallV:0, nap:Math.random() < .5, side:Math.random() < .5 ? 1 : -1,
      moving:false, speedNow:0, wx:x, wz:z, wait:rnd(0, 2), group:opts.group, dead:false, hitT:0};
    list.push(m);
    place(m);
    return m;
  }
  function place(m) { m.o.position.set(m.x, 0, m.z); m.o.rotation.y = m.yaw; }
  function mark(x, z, r, life, ring) {
    const g = new T.Group();
    const fill = new T.Mesh(markGeo, markMat); fill.scale.setScalar(r); g.add(fill);
    if (ring) { const rr = new T.Mesh(ringGeo, ringMat); rr.scale.setScalar(r); g.add(rr); }
    g.position.set(x, .04, z); scene.add(g);
    const item = {g, life, t:0}; marks.push(item); return item;
  }
  function puff(x, y, z, color, n = 10, size = 1) {
    for (let i = 0; i < n; i++) {
      const mesh = new T.Mesh(SPH, new T.MeshBasicMaterial({color, transparent:true, opacity:.55, depthWrite:false}));
      mesh.position.set(x+rnd(-.4, .4)*size, y+rnd(0, .6)*size, z+rnd(-.4, .4)*size);
      mesh.scale.setScalar(rnd(.2, .45)*size);
      const v = V(rnd(-1, 1), rnd(.2, 1), rnd(-1, 1)).multiplyScalar(size);
      ctx.addFx(mesh, 1.2, (f, dt) => { mesh.position.addScaledVector(v, dt); mesh.scale.multiplyScalar(1+dt*.9); mesh.material.opacity = .55*(1-f.t/f.life); });
    }
  }
  function shoot(m, H) {
    const kind = m.d.shot, from = V(m.x+Math.sin(m.yaw)*.5, kind === 'arrow' ? 1.0 : m.d.h*.75*m.scale, m.z+Math.cos(m.yaw)*.5);
    const to = V(H.x, 1.0, H.z), dir = to.sub(from).normalize();
    const speed = kind === 'arrow' ? 19 : kind === 'spike' ? 16 : 8;
    let mesh;
    if (kind === 'pollen') mesh = new T.Mesh(SPH, new T.MeshBasicMaterial({color:0xfff080, transparent:true, opacity:.8}));
    else {
      mesh = new T.Mesh(new T.CylinderGeometry(.015, .03, .7, 5).rotateX(Math.PI/2), toon(kind === 'arrow' ? 0x8a6a40 : 0xf4ecd0));
    }
    mesh.scale.setScalar(kind === 'pollen' ? .22 : 1);
    mesh.position.copy(from); mesh.lookAt(from.clone().add(dir)); scene.add(mesh);
    shots.push({mesh, vel:dir.multiplyScalar(speed), life:2.2, dmg:m.d.atk*ATK_MULT, kind, from:m});
    ctx.sfx?.('swing');
  }
  function hurtHunter(m, dmg, kind) {
    const H = ctx.hunter();
    return ctx.hurt(dmg, kind, H.x-m.x, H.z-m.z, m);
  }
  function inFront(m, H, reach, cos = .45) {
    const dx = H.x-m.x, dz = H.z-m.z, d = Math.hypot(dx, dz);
    if (d > reach*m.scale+.45) return false;
    return d < .6 || (dx*Math.sin(m.yaw)+dz*Math.cos(m.yaw))/d > cos;
  }
  // 飛ぶ雑魚の高さ（足の先から地面まで）。休む時は地面に降り、攻撃の時と息切れの時は低くなるので近接でも届く
  function fly(m, dt) {
    const h = m.d.fly, {state:s, t} = m;
    const [to, rate] = s === 'wind' ? [h+.3, 5] : s === 'dash' ? [.3, 7] : s === 'strike' ? [.45, 14] : s === 'hit' ? [.35, 9] : s === 'recover' ? [.45, 4]
      : s === 'idle' && m.nap && m.wait > .8 ? [0, 2.2] : [h, 3];
    m.alt += (to-m.alt)*Math.min(1, dt*rate); if (to === 0 && m.alt < .01) m.alt = 0;
  }
  function begin(m, state) { m.state = state; m.t = 0; m.hitDone = false; }

  function think(m, H, dt) {
    const d = m.d, dx = H.x-m.x, dz = H.z-m.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
    const turn = (a, rate) => { m.yaw += clamp(wrapA(a-m.yaw), -rate*dt, rate*dt); };
    const walk = (speed, dir = m.yaw) => { m.x += Math.sin(dir)*speed*dt; m.z += Math.cos(dir)*speed*dt; m.moving = speed > .05; m.speedNow = speed; };
    m.moving = false; m.speedNow = 0;
    m.cd -= dt; m.t += dt;
    const hunterDown = H.dead;
    if (!m.aggro && !hunterDown && dist < (d.ai === 'archer' || d.ai === 'turret' ? d.range : 11)) aggroGroup(m);
    if (m.aggro && (hunterDown || Math.hypot(m.x-m.hx, m.z-m.hz) > 34)) { m.aggro = false; begin(m, 'idle'); }
    switch (m.state) {
      case 'hit':
        if (m.t > .32) begin(m, m.aggro ? 'chase' : 'idle');
        return;
      case 'idle': {
        if (m.aggro) { begin(m, 'chase'); return; }
        if (d.spd <= 0) { turn(m.yaw+Math.sin(m.idle*.3), .3); return; }
        m.wait -= dt;
        if (m.wait > 0) return;
        const wd = Math.hypot(m.wx-m.x, m.wz-m.z);
        if (wd < .4) { m.wait = d.fly ? rnd(3, 8) : rnd(1.5, 4); m.nap = Math.random() < .5; m.wx = m.hx+rnd(-5, 5); m.wz = m.hz+rnd(-5, 5); return; }
        turn(Math.atan2(m.wx-m.x, m.wz-m.z), 3); walk(d.spd*.35);
        return;
      }
      case 'recover':
        turn(face, 2.5);
        if (m.t > (d.heavy ? 1.1 : .7)) begin(m, 'chase');
        return;
      case 'chase': {
        if (!m.aggro) { begin(m, 'idle'); return; }
        turn(face, d.heavy ? 2.4 : 5.5);
        const aligned = Math.abs(wrapA(face-m.yaw)) < .5;
        if (d.ai === 'turret') { if (dist < d.range && m.cd <= 0 && aligned) begin(m, 'wind'); return; }
        if (d.ai === 'archer') {
          if (dist < 5) walk(-d.spd*.45, m.yaw);
          else if (dist > d.range-2) walk(d.spd);
          else if (m.cd <= 0 && aligned) begin(m, 'wind');
          return;
        }
        // 飛ぶ雑魚は、次の攻撃まで相手のまわりを回る
        if (d.fly && m.cd > 0 && dist < 5.5) { walk(d.spd*.5, face+m.side*(dist < 3.4 ? 2.1 : 1.35)); return; }
        if (d.ai === 'dash') {
          if (dist > 3.2 && dist < 11 && m.cd <= 0 && aligned) { begin(m, 'wind'); m.dashMode = true; return; }
          if (dist < 1.6 && m.cd <= 0 && aligned && d.reach) { begin(m, 'wind'); m.dashMode = false; return; }
          if (dist > (d.reach ? 1.4 : 2.2)) walk(d.spd*(dist > 11 ? 1 : .55)); // 近くでも攻撃できる雑魚は、届く所まで寄る
          return;
        }
        if (d.ai === 'hop') { if (dist < 3.4 && m.cd <= 0) begin(m, 'wind'); else walk(d.spd); return; }
        if (d.ai === 'spore') { if (dist < d.cloud*.9 && m.cd <= 0) begin(m, 'wind'); else walk(d.spd); return; }
        if (dist < d.reach*m.scale+.25 && m.cd <= 0 && aligned) { begin(m, 'wind'); return; }
        if (dist > d.reach*m.scale*.7) walk(d.spd);
        return;
      }
      case 'wind': {
        if (d.ai !== 'hop' && d.ai !== 'spore') turn(face, d.ai === 'archer' || d.ai === 'turret' ? 4 : 2.2);
        if (m.t < .02) {
          if (d.ai === 'hop') { m.tx = m.x+clamp(dx, -3, 3); m.tz = m.z+clamp(dz, -3, 3); m.mark = mark(m.tx, m.tz, d.slam*m.scale, d.wind+.55, true); }
          if (d.ai === 'spore') m.mark = mark(m.x, m.z, d.cloud, d.wind+.2, true);
        }
        if (m.t >= d.wind) {
          if (d.ai === 'dash' && m.dashMode) { begin(m, 'dash'); m.dashYaw = m.yaw; }
          else begin(m, 'strike');
        }
        return;
      }
      case 'dash': {
        const dur = d.hop ? .6 : .7;
        walk(d.dash, m.dashYaw); m.moving = !d.hop;
        if (!m.hitDone && dist < (d.r+.55)*m.scale) {
          m.hitDone = true;
          hurtHunter(m, d.atk*ATK_MULT*1.25, d.hop ? 'hit' : 'down');
        }
        if (m.t > dur) { m.cd = rnd(1.6, 2.6); m.side = Math.random() < .5 ? 1 : -1; begin(m, 'recover'); if (d.hop) ctx.dust?.(V(m.x, 0, m.z), 5, .6); }
        return;
      }
      case 'strike': {
        if (d.ai === 'archer' || d.ai === 'turret') {
          if (!m.hitDone) { m.hitDone = true; shoot(m, H); }
          if (m.t > .35) { m.cd = d.ai === 'turret' ? rnd(2.2, 3) : rnd(1.8, 2.6); begin(m, 'recover'); }
          return;
        }
        if (d.ai === 'hop') {
          const u = clamp(m.t/.5, 0, 1);
          m.x += (m.tx-m.x)*Math.min(1, dt*7); m.z += (m.tz-m.z)*Math.min(1, dt*7);
          if (u >= 1 && !m.hitDone) {
            m.hitDone = true; ctx.dust?.(V(m.x, 0, m.z), 10, d.slam*.5); ctx.shake?.(.12);
            if (m.rig.kind === 'slime') puff(m.x, .15, m.z, 0x8fe0ec, 8, .7);
            if (d.float) puff(m.x, .2, m.z, 0xa0b050, 12, 1.4);
            if (Math.hypot(H.x-m.x, H.z-m.z) < d.slam*m.scale+.35) hurtHunter(m, d.atk*ATK_MULT, d.float ? 'down' : 'hit');
          }
          if (m.t > .75) { m.cd = rnd(1.8, 2.8); begin(m, 'recover'); }
          return;
        }
        if (d.ai === 'spore') {
          if (!m.hitDone) {
            m.hitDone = true; puff(m.x, .5, m.z, 0xc070b0, 16, 1.6);
            if (dist < d.cloud+.3) hurtHunter(m, d.atk*ATK_MULT, 'hit');
          }
          if (m.t > .6) { m.cd = rnd(2.5, 3.5); begin(m, 'recover'); }
          return;
        }
        // かみつき・ひっかき・こん棒（前に少し踏みこむ）
        if (m.t < .18 && d.spd > 0) walk(2.4*m.scale);
        if (!m.hitDone && m.t > .08) {
          m.hitDone = true;
          if (inFront(m, H, d.reach)) {
            const hit = hurtHunter(m, d.atk*ATK_MULT, 'hit');
            if (hit && d.drain) { m.hp = Math.min(m.maxHp, m.hp+d.atk*2); ctx.healText?.(V(m.x, d.h, m.z), d.atk*2); }
          }
        }
        if (m.t > .45) { m.cd = rnd(1.1, 2.0)*(d.heavy ? 1.3 : 1); begin(m, 'recover'); }
        return;
      }
    }
  }
  function aggroGroup(m) {
    for (const o of list) if (!o.dead && !o.aggro && (o === m || (o.group != null && o.group === m.group) || Math.hypot(o.x-m.x, o.z-m.z) < 7)) {
      o.aggro = true; if (o.state === 'idle') begin(o, 'chase');
    }
  }

  function update(dt, H) {
    for (let i = list.length-1; i >= 0; i--) {
      const m = list[i];
      m.idle += dt;
      if (m.dead) {
        m.t += dt;
        if (m.alt > 0) { m.fallV += 9.8*dt; m.alt = Math.max(0, m.alt-m.fallV*dt); if (!m.alt) ctx.dust?.(V(m.x, 0, m.z), 4, .4); }
        if (m.rig.kind === 'slime') slimes.die(m, dt);
        if (m.rig.kind === 'beast') beasts.die(m);
        const u = clamp(m.t/.35, 0, 1);
        if (m.rig.kind !== 'slime') m.o.rotation.z = m.fall*u*Math.PI/2*(m.rig.kind === 'plant' || m.rig.kind === 'blob' ? .3 : 1);
        if (m.rig.kind === 'blob') m.o.scale.y = m.scale*Math.max(.15, 1-u*.8);
        if (m.t > 2.6) m.o.position.y = -(m.t-2.6)*.8;
        if (m.t > 4) { scene.remove(m.o); m.rig.dispose?.(); list.splice(i, 1); }
        continue;
      }
      if (H) think(m, H, dt);
      if (m.d.fly) fly(m, dt);
      ANIM[m.rig.kind](m, dt);
    }
    // 体の押し合い（雑魚どうし・ハンター）
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (a.dead) continue;
      for (let j = i+1; j < list.length; j++) {
        const b = list[j]; if (b.dead) continue;
        const dx = b.x-a.x, dz = b.z-a.z, d = Math.hypot(dx, dz), r = (a.d.r*a.scale+b.d.r*b.scale);
        if (d < r && d > 1e-4) {
          const push = (r-d)/2/d, wa = a.d.spd > 0 ? 1 : 0, wb = b.d.spd > 0 ? 1 : 0;
          a.x -= dx*push*wa*(wb ? 1 : 2); a.z -= dz*push*wa*(wb ? 1 : 2);
          b.x += dx*push*wb*(wa ? 1 : 2); b.z += dz*push*wb*(wa ? 1 : 2);
        }
      }
      if (H && !H.dead) {
        const dx = H.x-a.x, dz = H.z-a.z, d = Math.hypot(dx, dz), r = a.d.r*a.scale+.35;
        if (d < r && d > 1e-4) { H.x = a.x+dx/d*r; H.z = a.z+dz/d*r; }
      }
      const fr = Math.hypot(a.x, a.z); if (fr > 46) { a.x *= 46/fr; a.z *= 46/fr; }
      place(a);
    }
    // 飛び道具
    for (let i = shots.length-1; i >= 0; i--) {
      const s = shots[i];
      s.mesh.position.addScaledVector(s.vel, dt); s.life -= dt;
      if (s.kind === 'pollen') s.mesh.rotation.y += dt*4;
      const p = s.mesh.position;
      if (H && !H.dead && Math.hypot(p.x-H.x, p.z-H.z) < .55 && p.y > .1 && p.y < 2.1) {
        const hit = ctx.hurt(s.dmg, 'hit', s.vel.x, s.vel.z, s.from);
        if (s.kind === 'pollen' && hit) ctx.slow?.(1.6);
        s.life = 0;
      }
      if (s.life <= 0 || p.y < 0) {
        if (s.kind === 'pollen') puff(p.x, p.y, p.z, 0xfff080, 5, .6);
        scene.remove(s.mesh); s.mesh.geometry !== SPH && s.mesh.geometry.dispose(); shots.splice(i, 1);
      }
    }
    for (let i = marks.length-1; i >= 0; i--) {
      const k = marks[i]; k.t += dt;
      k.g.children[0].material.opacity = .14+Math.abs(Math.sin(k.t*8))*.14;
      if (k.t > k.life) { scene.remove(k.g); marks.splice(i, 1); }
    }
  }

  // ハンターの攻撃が当たる球（名前 'mob:番号'）
  function spheres() {
    // 小さな相手にも当てやすいよう、体の上にもう1つ球を重ねる（同じ相手には1回だけ当たる）
    const out = [];
    list.forEach((m, i) => {
      if (m.dead) return;
      const r = Math.max(.6, m.d.r*m.scale*1.2);
      const y = m.d.float ? m.J.float.position.y*m.scale : Math.max(r*.7, m.d.h*m.scale*.45);
      if (m.d.fly) { const c = m.alt+.4*m.scale; out.push(['mob:'+i, V(m.x, c, m.z), r], ['mob:'+i, V(m.x, Math.max(r*.7, c-r), m.z), r*.9]); return; } // 下からも届くように
      out.push(['mob:'+i, V(m.x, y, m.z), r], ['mob:'+i, V(m.x, y+r*1.1, m.z), r*.9]);
    });
    return out;
  }
  function byPart(name) { return list[Number(name.slice(4))]; }
  // 戻り値：実際のダメージ（はじかれたら小さくなる）。倒したら onKill を呼ぶ
  function damage(name, amount, from) {
    const m = byPart(name);
    if (!m || m.dead) return null;
    let dmg = amount*Math.max(.5, 1-m.d.def*.04);
    let guarded = false;
    if (m.d.guard && from) {
      const fx = from.x-m.x, fz = from.z-m.z, d = Math.hypot(fx, fz) || 1;
      if ((fx*Math.sin(m.yaw)+fz*Math.cos(m.yaw))/d > Math.cos(70*Math.PI/180)) { dmg *= .4; guarded = true; }
    }
    dmg = Math.max(1, Math.round(dmg));
    m.hp -= dmg;
    if (!m.aggro) aggroGroup(m);
    if (m.hp <= 0) {
      m.dead = true; m.t = 0; m.fall = Math.random() < .5 ? 1 : -1;
      if (m.mark) { m.mark.life = 0; }
      ctx.onKill?.(m);
      return {dmg, guarded, killed:true, m};
    }
    if (!m.d.heavy || amount > m.maxHp*.35) {
      if (m.state !== 'dash') { begin(m, 'hit'); if (m.mark) m.mark.life = 0; }
      if (from && m.d.spd > 0) { const fx = m.x-from.x, fz = m.z-from.z, d = Math.hypot(fx, fz) || 1; m.x += fx/d*.35; m.z += fz/d*.35; }
    }
    return {dmg, guarded, killed:false, m};
  }
  function alive(id) { return list.filter(m => !m.dead && (!id || m.id === id)).length; }
  // 出す雑魚の3Dモデルを先に読む
  const load = ids => beasts.load([...new Set(ids.map(id => MOB_DEFS[id].look))]);
  return {load, spawn, update, spheres, damage, alive, list, byPart};
}
