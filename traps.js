// ===== 罠：落とし穴としびれ罠 =====
// 仕掛けた人は、場所を知らせるだけ。かかったかどうかはホスト（ひとりの時は自分）が決め、
// 今ある罠の一覧を毎回の同期で全員に配る。createTrapView は、その一覧を見て描くだけ。数値はすべて試し。
export const TRAPS = {
  // hold：大型獣が動けない秒、mob：小型獣と、途中で現れる中型獣が動けない秒、ail：小型獣にかかる状態（状態異常の仕組みを借りる）
  pitfall:{name:'落とし穴', act:'pit', hold:8, mob:7, ail:'stun', r:1.9},
  shock:{name:'しびれ罠', act:'para', hold:6, mob:6, ail:'para', r:1.6},
};
export const TRAP_KEYS = Object.keys(TRAPS);
export const TRAP_RULE = {
  set:1.6,             // 仕掛けるのにかかる秒
  arm:.4,              // 仕掛けてから、効き始めるまで
  life:120,            // だれもかからない時に、消えるまで
  tire:[1, .7, .5, .35], // 同じ罠に続けてかかるたび、動けない時間が短くなる
  rest:5,              // 抜け出してから、次の罠にかかるまで
  most:8,              // 狩場に置ける数（1人1つなので、念のため）
};
const near = (a, b, r) => Math.hypot(a.x-b.x, a.z-b.z) < r;

// かかったかどうかを決める側。ホストだけが使う
// boss()：かけられる時だけ {x, z, r} を返す。catchBoss(罠, 秒)：止める。held()：まだ止まっているか
// mobs(種類)：かけられる小型獣の一覧。catchMob(獣, 罠, 秒)
export class TrapField {
  constructor({boss, catchBoss, held, mobs = () => [], catchMob = () => {}}) {
    Object.assign(this, {boss, catchBoss, held, mobs, catchMob}); this.serial = 0; this.reset();
  }
  reset() { this.list = []; this.caught = {}; this.rest = 0; }
  has(by) { return this.list.some(trap => trap.by === by && !trap.on); }
  // 1人が同時に置けるのは1つ
  add(by, kind, x, z) {
    if (!Object.hasOwn(TRAPS, kind) || ![x, z].every(Number.isFinite) || this.has(by) || this.list.length >= TRAP_RULE.most) return false;
    this.list.push({id:++this.serial, by, kind, x, z, age:0, on:false, left:0, boss:false}); return true;
  }
  holdTime(kind) { const n = this.caught[kind] || 0; return TRAPS[kind].hold*TRAP_RULE.tire[Math.min(n, TRAP_RULE.tire.length-1)]; }
  update(dt) {
    this.rest -= dt;
    for (const trap of this.list) {
      trap.age += dt; const spec = TRAPS[trap.kind];
      if (trap.on) {
        trap.left -= dt;
        if (trap.boss) { if (!this.held()) { trap.left = 0; this.rest = TRAP_RULE.rest; } }
        else for (const mob of this.mobs(trap.kind)) if (near(mob, trap, spec.r+.6)) this.catchMob(mob, trap, trap.left);
        continue;
      }
      if (trap.age < TRAP_RULE.arm) continue;
      const boss = this.rest <= 0 && this.boss();
      if (boss && near(boss, trap, boss.r+spec.r*.5)) {
        const seconds = this.holdTime(trap.kind); this.caught[trap.kind] = (this.caught[trap.kind] || 0)+1;
        Object.assign(trap, {on:true, boss:true, left:seconds+1}); this.rest = seconds+TRAP_RULE.rest; this.catchBoss(trap, seconds); continue;
      }
      if (this.mobs(trap.kind).some(mob => near(mob, trap, spec.r))) Object.assign(trap, {on:true, left:spec.mob});
    }
    this.list = this.list.filter(trap => trap.on ? trap.left > 0 : trap.age < TRAP_RULE.life);
  }
  // 通信用：[番号, 仕掛けた人, 種類, x, z, かかっているか]
  pack() { return this.list.map(t => [t.id, t.by, TRAP_KEYS.indexOf(t.kind), Math.round(t.x*100)/100, Math.round(t.z*100)/100, t.on ? 1 : 0]); }
}
export function readTraps(rows) {
  return (Array.isArray(rows) ? rows : []).slice(0, TRAP_RULE.most).filter(row => Array.isArray(row) && TRAP_KEYS[row[2]] && [row[0], row[3], row[4]].every(Number.isFinite))
    .map(([id, by, kind, x, z, on]) => ({id, by, kind:TRAP_KEYS[kind], x, z, on:Boolean(on)}));
}

// ---------- 見た目 ----------
export function createTrapView({T, scene, dust, sfx, sprung = () => {}, wide = 1}) {
  const shown = new Map(); let clock = 0;
  const picture = draw => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); draw(g); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const flat = (r, map, order) => { // 地面の円。起伏に沿うよう、輪に分けておく
    const m = new T.Mesh(new T.RingGeometry(.01, r, 40, 6).rotateX(-Math.PI/2), new T.MeshBasicMaterial({map, transparent:true, depthWrite:false, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-3}));
    m.position.y = .07; m.renderOrder = order; return m;
  };
  let maps = null;
  const draw = () => maps ||= {
    net:picture(g => { // 落とし穴のふた：網に草と葉をかぶせた物
      g.fillStyle = '#6b5a34'; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill(); g.save(); g.clip();
      g.strokeStyle = '#c9ab6c'; g.lineWidth = 5; for (let i = -120; i <= 120; i += 24) for (const [a, b, c, d] of [[i-120, -120, i+120, 120], [i+120, -120, i-120, 120]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
      for (let i = 0; i < 70; i++) { const a = i*2.4, r = Math.sqrt(i/70)*116; g.save(); g.translate(Math.cos(a)*r, Math.sin(a)*r); g.rotate(i*1.7); g.fillStyle = ['#5f7a34', '#7c8f3c', '#8a6a34'][i%3]; g.beginPath(); g.ellipse(0, 0, 15, 5, 0, 0, 7); g.fill(); g.restore(); }
      g.restore(); g.strokeStyle = '#3c2c16'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke(); }),
    hole:picture(g => { const f = g.createRadialGradient(0, 0, 20, 0, 0, 126); f.addColorStop(0, '#0a0604'); f.addColorStop(.72, '#1a0f08'); f.addColorStop(.84, '#4a3018'); f.addColorStop(.93, 'rgba(122,88,48,.95)'); f.addColorStop(1, 'rgba(122,88,48,0)'); g.fillStyle = f; g.fillRect(-128, -128, 256, 256); }),
    glow:picture(g => { const f = g.createRadialGradient(0, 0, 10, 0, 0, 126); f.addColorStop(0, 'rgba(255,246,170,.75)'); f.addColorStop(.7, 'rgba(255,214,60,.35)'); f.addColorStop(.9, 'rgba(255,230,120,.85)'); f.addColorStop(1, 'rgba(255,214,60,0)'); g.fillStyle = f; g.fillRect(-128, -128, 256, 256); }),
  };
  const wood = new T.MeshLambertMaterial({color:0x7a5430, flatShading:true}), brass = new T.MeshLambertMaterial({color:0xc79a3e, flatShading:true}), stone = new T.MeshBasicMaterial({color:0xffe46a});
  const bolts = [0, 1, 2, 3, 4].map(() => new T.LineBasicMaterial({color:0xfff3a0, transparent:true, fog:false}));
  function build(trap) {
    const o = new T.Group(), r = TRAPS[trap.kind].r, pics = draw(); o.position.set(trap.x, 0, trap.z); scene.add(o);
    if (trap.kind === 'pitfall') {
      const lid = flat(r, pics.net, 2), hole = flat(r*1.5*wide, pics.hole, 2); hole.visible = false; o.add(lid, hole); const pegs = [];
      for (let i = 0; i < 6; i++) { const a = i*Math.PI/3, peg = new T.Mesh(new T.CylinderGeometry(.05, .07, .4, 6), wood); peg.position.set(Math.cos(a)*r, .16, Math.sin(a)*r); peg.castShadow = true; o.add(peg); pegs.push(peg); }
      return {o, lid, hole, pegs, on:false};
    }
    const glow = flat(r*1.15, pics.glow, 3), base = new T.Mesh(new T.CylinderGeometry(.34, .46, .22, 8), wood), rim = new T.Mesh(new T.TorusGeometry(.36, .05, 6, 16).rotateX(Math.PI/2), brass), core = new T.Mesh(new T.OctahedronGeometry(.2), stone);
    base.position.y = .14; rim.position.y = .26; core.position.y = .48; base.castShadow = true; o.add(glow, base, rim, core);
    const lines = bolts.map(mat => { const l = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(21), 3)), mat); l.frustumCulled = false; l.visible = false; o.add(l); return l; });
    return {o, glow, core, lines, on:false};
  }
  function drop(id, item) { item.o.removeFromParent(); item.o.traverse(m => { m.geometry?.dispose(); if (m.material?.map) m.material.dispose(); }); shown.delete(id); }
  return {
    update(dt, traps) {
      clock += dt; const live = new Set(traps.map(t => t.id));
      for (const [id, item] of shown) if (!live.has(id)) { dust({x:item.o.position.x, y:.1, z:item.o.position.z}, 5, .7); drop(id, item); }
      for (const trap of traps) {
        let item = shown.get(trap.id); if (!item) shown.set(trap.id, item = build(trap));
        if (trap.on && !item.on) {
          item.on = true; sprung(trap); sfx(trap.kind === 'pitfall' ? 'stomp' : 'thunder', {at:trap, wide:true}); dust({x:trap.x, y:.1, z:trap.z}, 14, 1.5);
          if (item.hole) { item.lid.visible = false; item.hole.visible = true; for (const peg of item.pegs) peg.visible = false; }
        }
        if (item.core) { item.core.rotation.y += dt*(item.on ? 12 : 2); item.glow.material.opacity = item.on ? .75+.25*Math.sin(clock*40) : .38+.14*Math.sin(clock*3); }
        if (item.lines) for (const [i, line] of item.lines.entries()) { // 稲妻：かかっている間、四方へ走る
          line.visible = item.on && Math.sin(clock*37+i*2.1) > -.35; if (!line.visible) continue;
          const at = line.geometry.attributes.position, a = Math.random()*7, far = (1.2+Math.random()*1.5)*wide, high = (.8+Math.random()*1.8)*wide;
          for (let k = 0; k < 7; k++) { const u = k/6; at.setXYZ(k, Math.cos(a)*far*u+(k ? Math.random()-.5 : 0)*.5, .5+high*u+(k ? Math.random()-.5 : 0)*.4, Math.sin(a)*far*u+(k ? Math.random()-.5 : 0)*.5); }
          at.needsUpdate = true;
        }
      }
    },
  };
}
