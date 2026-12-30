// ===== 広いマップの画面：右上の小さな地図、今いるエリアの名前、お知らせ =====
export function createFieldHud({field, hud}) {
  const box = document.createElement('div'); box.id = 'field-map';
  box.style.cssText = 'position:absolute;top:52px;right:calc(env(safe-area-inset-right,0px) + 12px);width:min(38vw,200px,44vh);text-align:center;font-size:13px;pointer-events:none;text-shadow:0 1px 3px #000';
  const cv = document.createElement('canvas'), name = document.createElement('div'), note = document.createElement('div');
  cv.width = 400; cv.height = Math.round(400*field.size.z/field.size.x); cv.style.cssText = 'width:100%;display:block;border-radius:6px';
  note.id = 'field-note'; note.setAttribute('role', 'status');
  note.style.cssText = 'position:absolute;top:24%;left:50%;transform:translateX(-50%);padding:6px 16px;border-radius:6px;background:#1a0f08c8;color:#ffe9a8;font-size:16px;opacity:0;transition:opacity .5s;text-align:center;max-width:80vw';
  box.append(cv, name); hud.append(box, note);
  const g = cv.getContext('2d'), k = cv.width/field.size.x, X = x => (x+field.size.x/2)*k, Y = z => (z+field.size.z/2)*k;
  // 動かない部分は1回だけ描く
  const base = document.createElement('canvas'); base.width = cv.width; base.height = cv.height;
  const {map} = field, grass = map.grass || [112, 146, 78], b = base.getContext('2d'), image = b.createImageData(cv.width, cv.height);
  for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) {
    const x = (i+.5)/k-field.size.x/2, z = (j+.5)/k-field.size.z/2, d = field.land(x, z), o = (j*cv.width+i)*4;
    let c = field.wet?.(x, z) ? [...map.water, 225] : [22, 26, 18, 150];
    if (d > 0) {
      const v = .78+.05*field.lift(x, z); c = [...grass.map(n => n*v), 235];
      if (field.stones(x, z) < field.brookWide) c = [150, 146, 130, 235];
      if (field.trail(x, z) < 2.6) c = [176, 150, 102, 235];
      if (d < 1.4) c = [40, 44, 28, 255];
    }
    if (field.stream(x, z) < field.creekWide*.8) c = [...(map.water || [86, 150, 170]), d > 0 ? 255 : 225];
    image.data.set(c, o);
  }
  b.putImageData(image, 0, 0);
  for (const o of field.bridges) { b.fillStyle = o.ford ? '#b9dde4' : '#a5763f'; b.save(); b.translate(X(o.x), Y(o.z)); b.rotate(-o.turn); b.fillRect(-o.wide*k, -o.long*k, o.wide*k*2, o.long*k*2); b.restore(); }
  for (const o of field.solids) { b.fillStyle = o.kind === 'pool' ? `rgb(${map.water})` : o.kind === 'rock' || o.kind === 'pillar' ? '#5c5a50' : o.kind === 'tree' ? '#3d6a2c' : '#8a4a2c'; b.beginPath(); b.arc(X(o.x), Y(o.z), Math.max(2, o.r*k), 0, 7); b.fill(); }
  b.font = 'bold 22px sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.lineWidth = 4; b.strokeStyle = '#1a1408'; b.fillStyle = '#fff3cf';
  for (const a of field.areas) { const t = a.kind === 'start' ? '入' : String(a.n); b.strokeText(t, X(a.x), Y(a.z)); b.fillText(t, X(a.x), Y(a.z)); }

  let wait = 0, here = null, left = 0;
  const dot = (p, r, color) => { g.fillStyle = color; g.strokeStyle = '#1a1408'; g.lineWidth = 2; g.beginPath(); g.arc(X(p.x), Y(p.z), r, 0, 7); g.fill(); g.stroke(); };
  return {
    say(text) { note.textContent = text; note.style.opacity = 1; left = 3.4; },
    update(dt, {hunter, boss, mobs, fallen = []}) {
      if (left > 0 && (left -= dt) <= 0) note.style.opacity = 0;
      if ((wait -= dt) > 0) return; wait = .1;
      const area = field.areaAt(hunter.x, hunter.z);
      if (area && area !== here) { here = area; name.textContent = area.kind === 'start' ? area.name : 'エリア'+area.n+'　'+area.name; }
      g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0);
      for (const m of mobs) dot(m, 4, '#e8a040');
      for (const p of fallen) { dot(p, 9, '#4fc4ff'); g.fillStyle = '#fff'; g.fillRect(X(p.x)-1.5, Y(p.z)-5, 3, 10); g.fillRect(X(p.x)-5, Y(p.z)-1.5, 10, 3); } // 倒れた仲間
      if (boss) dot(boss, 10, boss.asleep ? '#8f8ae0' : '#e03828');
      g.save(); g.translate(X(hunter.x), Y(hunter.z)); g.rotate(-hunter.yaw); // 下が南。yaw 0 は南向き
      g.fillStyle = '#fff'; g.strokeStyle = '#143a66'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 13); g.lineTo(8, -9); g.lineTo(0, -4); g.lineTo(-8, -9); g.closePath(); g.stroke(); g.fill(); g.restore();
    },
  };
}
