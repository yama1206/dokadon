// ===== 攻撃が当たった時の見た目：閃光・切り傷・火花・輪・体が光る・体が震える =====
// 見た目だけ。ダメージ・当たり判定・通信には関わらない。
import * as T from 'three';

const plane = new T.PlaneGeometry(1, 1), shard = new T.SphereGeometry(1, 6, 4);
const WHITE = new T.Color(1, 1, 1);
// 明るい草原でも暗い沼でも見えるよう、白い芯のまわりに色のふちを付ける
const COLORS = {normal:'255,176,48', weak:'255,74,30', guard:'140,170,200'};
// 武器ごとの当たり方：slash＝切り傷の線、blunt＝丸い衝撃、pierce＝細い星
const KIND = {hammer:'blunt', lance:'pierce', bow:'pierce'};

function picture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
// とがった星。points：とがりの数、thin：とがりの細さ
const star = (rgb, points, thin) => picture(256, (g, s) => {
  const mid = s/2, glow = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  glow.addColorStop(0, `rgba(${rgb},.95)`); glow.addColorStop(.35, `rgba(${rgb},.4)`); glow.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = glow; g.fillRect(0, 0, s, s); g.translate(mid, mid);
  for (const [scale, style] of [[1, `rgb(${rgb})`], [.74, '#fffbe8']]) {
    g.fillStyle = style; g.beginPath();
    for (let i = 0; i < points*2; i++) {
      const r = mid*scale*(i%2 ? thin : i%4 ? .68 : .97), a = i*Math.PI/points; g.lineTo(Math.cos(a)*r, Math.sin(a)*r);
    }
    g.fill();
  }
});
// 両端が細い切り傷
const cut = rgb => picture(256, (g, s) => {
  const mid = s/2;
  for (const [half, style] of [[22, `rgba(${rgb},.45)`], [14, `rgb(${rgb})`], [7, '#fffdf2']]) {
    g.fillStyle = style; g.beginPath(); g.moveTo(2, mid); g.quadraticCurveTo(mid, mid-half*2, s-2, mid); g.quadraticCurveTo(mid, mid+half*2, 2, mid); g.fill();
  }
});
const hoop = rgb => picture(256, (g, s) => {
  for (const [width, style] of [[26, `rgba(${rgb},.55)`], [9, '#fff8e0']]) { g.lineWidth = width; g.strokeStyle = style; g.beginPath(); g.arc(s/2, s/2, s*.42, 0, 7); g.stroke(); }
});

export function createHitEffects({addFx, cam, weapon}) {
  const art = {}, kind = KIND[weapon] || 'slash';
  for (const [name, rgb] of Object.entries(COLORS)) art[name] = {star:star(rgb, 8, .2), needle:star(rgb, 4, .1), cut:cut(rgb), hoop:hoop(rgb), color:new T.Color(`rgb(${rgb})`)};
  const rnd = (a, b) => a+Math.random()*(b-a);
  // カメラの方を向く板。体の中にうまらないよう、いつも手前に描く
  function board(map, point, angle, life, size) {
    const m = new T.Mesh(plane, new T.MeshBasicMaterial({map, transparent:true, depthTest:false, depthWrite:false, fog:false, toneMapped:false, side:T.DoubleSide}));
    m.position.copy(point); m.renderOrder = 8; m.frustumCulled = false;
    const place = f => { const u = Math.min(1, f.t/f.life), [w, h, a] = size(u), near = Math.min(1, cam.position.distanceTo(point)/6); // カメラが寄っている時に、画面をふさがない
      m.quaternion.copy(cam.quaternion); m.rotateZ(angle); m.scale.set(w*near, h*near, 1); m.material.opacity = a; };
    addFx(m, life, place); place({t:0, life});
  }
  function streaks(point, away, count, power, colors) {
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(shard, new T.MeshBasicMaterial({color:i%3 ? colors.color : WHITE, transparent:true, depthWrite:false, fog:false, toneMapped:false}));
      const v = new T.Vector3(rnd(-1, 1), rnd(-.3, 1.1), rnd(-1, 1)).normalize().addScaledVector(away, .8).multiplyScalar(rnd(4, 9)*power), thick = rnd(.022, .045)*power;
      m.position.copy(point); m.renderOrder = 7;
      addFx(m, rnd(.22, .42), (f, dt) => {
        v.y -= 16*dt; m.position.addScaledVector(v, dt); m.lookAt(m.position.x+v.x, m.position.y+v.y, m.position.z+v.z);
        const k = 1-f.t/f.life; m.scale.set(thick*k, thick*k, thick+v.length()*.028*k); m.material.opacity = Math.min(1, k*2);
      });
    }
  }

  // ---------- 当たった相手の体を一瞬だけ明るくする ----------
  // 小型獣は材質を仲間と共有するので、材質は変えず、当たった1体だけ明るい写しに差し替える
  const bright = new WeakMap(), lit = new Map();
  function brightOf(material) {
    if (!material?.emissive) return material;
    let copy = bright.get(material);
    if (!copy) {
      copy = material.clone(); copy.onBeforeCompile = material.onBeforeCompile; copy.customProgramCacheKey = material.customProgramCacheKey;
      if (material.emissiveMap) copy.emissive.setRGB(.68, .6, .5); else copy.emissive.add(new T.Color(.2, .17, .13));
      bright.set(material, copy);
    }
    return copy;
  }
  function flash(root, time) {
    const old = lit.get(root); if (old) { old.time = Math.max(old.time, time); return; }
    const parts = [];
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const before = mesh.material, after = Array.isArray(before) ? before.map(brightOf) : brightOf(before);
      if (Array.isArray(before) ? before.some((m, i) => m !== after[i]) : before !== after) { mesh.material = after; parts.push({mesh, before, after}); }
    });
    lit.set(root, {time, parts});
  }

  let shiver = 0, clock = 0;
  return {
    // point：当たった所、from：攻撃した人の位置、level：ための段階、root：相手の体
    hit({point, from, level = 0, weak = false, critical = false, guarded = false, killed = false, blunt = false, root, big = false}) {
      const colors = art[guarded ? 'guard' : weak ? 'weak' : 'normal'], way = blunt ? 'blunt' : kind;
      const power = (guarded ? .65 : 1)*(1+.22*level)*(weak ? 1.15 : 1)*(critical ? 1.2 : 1)*(killed ? 1.3 : 1);
      const away = from.clone().sub(point).setY(0).normalize(), turn = rnd(0, Math.PI);
      board(way === 'pierce' ? colors.needle : colors.star, point, way === 'pierce' ? turn*.15 : turn, .17+.02*level, u => { const s = power*(1.05+1.25*Math.sqrt(u)); return [s, s, u < .4 ? 1 : (1-u)/.6]; });
      if (way === 'slash' && !guarded) {
        const line = angle => board(colors.cut, point, angle, .24, u => [power*(1.8+1.7*Math.sqrt(u)), power*.95*(1-u*u), 1-u*u]);
        const lean = rnd(.25, .8)*(Math.random() < .5 ? 1 : -1); line(lean); if (critical || level >= 2) line(lean+Math.PI/2);
      }
      if (way === 'blunt' || level >= 2 || killed || critical) board(colors.hoop, point, 0, .3, u => { const s = power*(.5+2.3*Math.sqrt(u)); return [s, s, (1-u)*.9]; });
      streaks(point, away, Math.round((guarded ? 5 : 11+level*4)*(killed ? 1.5 : 1)), Math.min(1.7, power), colors);
      if (root && !guarded) flash(root, .1+.02*level);
      if (big) shiver = Math.max(shiver, .05+.02*level);
    },
    update(dt) {
      clock += dt; shiver *= Math.exp(-dt*11); if (shiver < .003) shiver = 0;
      for (const [root, one] of lit) {
        one.time -= dt; if (one.time > 0) continue;
        for (const {mesh, before, after} of one.parts) if (mesh.material === after) mesh.material = before;
        lit.delete(root);
      }
    },
    // 大型獣を描く時だけ足す、左右の震え（位置そのものは変えない）
    get shake() { return shiver*Math.sin(clock*95); },
  };
}
// 当たり判定の球の中心ではなく、攻撃した側の体の表面。中心のままだと、火花が体の中にうまって見えない
export function surfacePoint(center, radius, from) {
  const out = from.clone().sub(center); out.y *= .5;
  const far = out.length(); return center.clone().addScaledVector(out, Math.min(radius*.85, far*.8)/(far || 1));
}
