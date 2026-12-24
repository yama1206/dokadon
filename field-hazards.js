// ===== 狩場の仕掛け：流砂・蜃気楼・落石・崩れる床・隠し罠・石壁・強風・落雷・突風・瘴気だまり・毒霧 =====
// 置き場所は wild-stages.js の hazards に書く。新しい仕掛けは、下の KINDS に1つ足すだけでよい。
// 共闘では、それぞれの画面で自分の狩人にだけ効く（ほかの人の画面と時間は合わせない）。
//   at:[[x,y]…] 決まった場所（地図のます目）  areas:[番号…] そのエリアにいる時だけ起きる  every:[短い,長い] 次に起きるまでの秒
const TAU = Math.PI*2, rnd = (a, b) => a+Math.random()*(b-a), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function createHazards({T, scene, field, hit, shake, sfx, dust, hud}) {
  const {X, Z} = field, tasks = []; let clock = 0, told = 0, H = null;
  const fog = scene.fog, clear = fog && [fog.near, fog.far], tone = fog?.color.clone();
  // ---------- 部品 ----------
  const disc = (r, color, opacity, glow = false) => { // 地面の円（起伏に沿うよう、輪に分けておく）
    const m = new T.Mesh(new T.RingGeometry(.01, r, 36, 5), new T.MeshBasicMaterial({color, transparent:true, opacity, depthWrite:false, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-2, blending:glow ? T.AdditiveBlending : T.NormalBlending}));
    m.rotation.x = -Math.PI/2; m.position.y = .06; m.renderOrder = 2; scene.add(m); return m;
  };
  const picture = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const put = (o, x, z, y = o.position.y) => { o.position.set(x, y, z); return o; };
  const near = (x, z, r) => H && Math.hypot(H.x-x, H.z-z) < r;
  const here = areas => { const a = H && field.areaAt(H.x, H.z); return a && areas.includes(field.areas.indexOf(a)); };
  const free = () => H.act === 'roll' || H.act === 'hop'; // 回避中
  const label = document.createElement('div'); label.style.cssText = 'position:absolute;left:50%;bottom:22%;transform:translateX(-50%);padding:5px 16px;border-radius:4px;background:rgba(18,12,8,.62);color:#ffe9b8;font-size:14px;letter-spacing:.08em;opacity:0;transition:opacity .3s;pointer-events:none;white-space:nowrap'; hud?.append(label);
  const tell = text => { label.textContent = text; label.style.opacity = 1; told = 2.4; };
  const spin = (list, dt, speed) => list.forEach(o => { if (o.visible) o.rotation.z += dt*speed; });
  // 予告の円を出し、wait 秒後に land() を呼ぶ
  function warn(x, z, r, wait, color, land) {
    const edge = disc(r, color, .16), fill = disc(r, color, .3); put(edge, x, z); put(fill, x, z, .07); let t = 0;
    tasks.push(dt => { t += dt; fill.scale.setScalar(Math.max(.02, Math.min(1, t/wait))); if (t < wait) return true; for (const m of [edge, fill]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } land(); return false; });
  }
  // 決まった間かくで起こす
  const timer = (every, areas, start) => { let left = rnd(...every)*.6; return dt => { if (!here(areas)) return; left -= dt; if (left <= 0) { left = rnd(...every); start(); } }; };
  const rockShape = new T.IcosahedronGeometry(1, 1), p = rockShape.attributes.position; for (let i = 0; i < p.count; i++) { const k = .82+.3*Math.abs(Math.sin(p.getX(i)*5+p.getY(i)*7+p.getZ(i)*3)); p.setXYZ(i, p.getX(i)*k, p.getY(i)*k, p.getZ(i)*k); } rockShape.computeVertexNormals();
  const stone = new T.MeshLambertMaterial({color:0x9a8468, flatShading:true}), brick = new T.MeshLambertMaterial({color:0xa99b78, flatShading:true});
  function drop(x, z, r, damage, geometry, material, wait = 1.35) { // 上から落ちて、しばらく残る
    let o = null; warn(x, z, r, wait, 0xff5a2a, () => { sfx('fireBurst', {at:{x, z}, wide:true}); if (near(x, z, 16)) shake(.35); dust({x, y:.1, z}, 12, r*.55); if (near(x, z, r+.3)) hit(38, 'down', H.x-x, H.z-z); });
    let t = 0; tasks.push(dt => { t += dt; if (!o) { o = new T.Mesh(geometry, material); o.castShadow = true; o.rotation.set(rnd(0, 6), rnd(0, 6), 0); scene.add(o); }
      const k = clamp((t-wait+.55)/.55, 0, 1), end = clamp((t-wait-1.1)/.6, 0, 1); o.scale.setScalar(r*.62*(1-end)); o.position.set(x, 14*(1-k*k)+r*.35, z); if (k < 1) o.rotation.x += dt*5; o.visible = k > 0; if (end < 1) return true; scene.remove(o); return false; });
  }
  // 地面の穴やとげなど、決まった場所ごとの状態
  const places = (h, make) => h.at.map(([x, y]) => make(X(x), Z(y)));

  // ---------- 種類 ----------
  const KINDS = {
    sink(h) { // 流砂：中ほどへ引かれる。回避で抜けられる
      const tex = picture(256, (g, s) => { g.translate(s/2, s/2); for (let i = 0; i < 5; i++) { g.rotate(TAU/5); g.beginPath(); for (let k = 0; k <= 60; k++) { const a = k/60*4.4, r = 4+k/60*s*.47; g.lineTo(Math.cos(a)*r, Math.sin(a)*r); } g.lineWidth = 9; g.strokeStyle = 'rgba(96,56,22,.55)'; g.stroke(); } const f = g.createRadialGradient(0, 0, 4, 0, 0, s*.5); f.addColorStop(0, 'rgba(60,32,12,.95)'); f.addColorStop(.45, 'rgba(150,100,48,.55)'); f.addColorStop(1, 'rgba(190,140,80,0)'); g.fillStyle = f; g.fillRect(-s/2, -s/2, s, s); });
      const list = places(h, (x, z) => { const m = put(disc(h.r, 0xffffff, 1), x, z); m.material.map = tex; return m; }); let tick = 0;
      return dt => { spin(list, dt, 1.1); for (const m of list) { const dx = m.position.x-H.x, dz = m.position.z-H.z, d = Math.hypot(dx, dz); if (d > h.r || free()) continue; const v = 2.3*(1-d/h.r*.45); if (d > .1) { H.x += dx/d*Math.min(d, v*dt); H.z += dz/d*Math.min(d, v*dt); } if (d < h.r*.36 && (tick -= dt) <= 0) { tick = 1; hit(5, 'poison'); tell('流砂に足を取られている！　回避で抜け出せる'); } } };
    },
    mirage(h) { // 蜃気楼：遠くに見える水場。近づくと消える
      const o = new T.Group(), water = new T.Mesh(new T.CircleGeometry(5, 32).rotateX(-Math.PI/2).scale(1.6, 1, 1), new T.MeshBasicMaterial({color:0x9ad8f0, transparent:true, opacity:0, depthWrite:false})), tree = new T.MeshBasicMaterial({color:0x4f7f58, transparent:true, opacity:0, side:T.DoubleSide, depthWrite:false}); water.position.y = .12; o.add(water);
      for (let i = 0; i < 4; i++) { const t = new T.Group(), x = (i-1.5)*3.4; const trunk = new T.Mesh(new T.CylinderGeometry(.1, .2, 4.4, 6), tree); trunk.position.y = 2.2; t.add(trunk); for (let k = 0; k < 7; k++) { const leaf = new T.Mesh(new T.ConeGeometry(.34, 2.2, 3), tree); leaf.position.y = 4.3; leaf.rotation.set(1.95, k*TAU/7, 0, 'YXZ'); leaf.translateY(1); t.add(leaf); } t.position.set(x, 0, -4-(i%2)*2); o.add(t); }
      scene.add(o); let show = 0, place = null;
      return dt => { const on = here(h.areas); if (!place && on && show <= .01) { const a = field.areas[h.areas[Math.floor(Math.random()*h.areas.length)]], s = field.spotIn(a, 3); if (Math.hypot(s.x-H.x, s.z-H.z) > 24) { place = s; o.position.set(s.x, 0, s.z); o.rotation.y = Math.atan2(H.x-s.x, H.z-s.z); } }
        if (place && (near(place.x, place.z, 15) || Math.hypot(place.x-H.x, place.z-H.z) > 80)) place = null;
        show += ((place ? 1 : 0)-show)*Math.min(1, dt*1.4); o.visible = show > .01; water.material.opacity = show*(.62+.12*Math.sin(clock*3)); tree.opacity = show*.7; o.scale.set(1+.02*Math.sin(clock*2.4), 1+.06*Math.sin(clock*3.1), 1); };
    },
    fall:h => timer(h.every, h.areas, () => { tell('落石だ！　赤い円から離れよう'); for (let i = 0; i < 4; i++) { const a = rnd(0, TAU), d = i ? rnd(2.5, 7) : 0; const x = H.x+Math.cos(a)*d, z = H.z+Math.sin(a)*d; if (field.land(x, z) > 0) drop(x, z, i ? rnd(1.3, 1.9) : 1.8, 38, rockShape, stone, 1.35+i*.22); } }),
    crumble(h) { // 崩れる床：乗ると揺れ、少しして抜け落ちる。しばらくすると元に戻る
      const tex = picture(256, (g, s) => { g.translate(s/2, s/2); g.strokeStyle = 'rgba(24,16,14,.7)'; for (let i = 0; i < 11; i++) { let a = i/11*TAU, r = 6; g.beginPath(); g.moveTo(0, 0); while (r < s*.46) { r += 14; a += Math.sin(i*7+r)*.22; g.lineTo(Math.cos(a)*r, Math.sin(a)*r); } g.lineWidth = 1.5+(i%3)*.8; g.stroke(); } for (const r of [.2, .34]) { g.beginPath(); for (let i = 0; i <= 11; i++) { const a = i/11*TAU, q = s*(r+.03*Math.sin(i*5)); g.lineTo(Math.cos(a)*q, Math.sin(a)*q); } g.lineWidth = 1.6; g.stroke(); } });
      const list = places(h, (x, z) => { const crack = put(disc(h.r, 0xffffff, .9), x, z), hole = put(disc(h.r*.94, 0x060409, .96), x, z, .08); crack.material.map = tex; hole.visible = false; return {x, z, crack, hole, t:-1, tick:0}; });
      return dt => { for (const o of list) {
        if (o.t < 0) { if (near(o.x, o.z, h.r*.85) && !free()) { o.t = 0; sfx('scrape', {at:o}); tell('足場が崩れる！　すぐに離れよう'); } continue; }
        const was = o.t; o.t += dt; if (o.t < 1) { o.crack.position.x = o.x+rnd(-.05, .05); if (near(o.x, o.z, h.r)) shake(.06); }
        else if (was < 1) { o.hole.visible = true; sfx('stomp', {at:o}); dust({x:o.x, y:.1, z:o.z}, 14, h.r*.4); if (near(o.x, o.z, h.r)) hit(30, 'down', H.x-o.x, H.z-o.z); }
        else if (o.t < 9) { if (near(o.x, o.z, h.r*.8) && !free() && (o.tick -= dt) <= 0) { o.tick = 1; hit(6, 'poison'); } }
        else { o.hole.visible = false; o.t = -1; } if (o.t > 1) o.hole.scale.setScalar(clamp((o.t-1)*4, .02, 1)*clamp((9-o.t)*2, .02, 1)); } };
    },
    trap(h) { // 隠し罠：わずかに色の違う石。踏むと、少し遅れてとげが出る
      const spike = new T.MeshLambertMaterial({color:0xb8b0a0, flatShading:true}), cone = new T.ConeGeometry(.13, 1.5, 5).translate(0, .75, 0);
      const list = places(h, (x, z) => { const plate = put(disc(h.r*.7, 0x3a2c1c, .3), x, z), o = new T.Group(); for (let i = 0; i < 12; i++) { const a = i*2.4, r = Math.sqrt(i/12)*h.r*.9, m = new T.Mesh(cone, spike); m.position.set(Math.cos(a)*r, 0, Math.sin(a)*r); o.add(m); } o.position.set(x, 0, z); o.scale.y = .01; o.visible = false; scene.add(o); return {x, z, plate, o, t:-1}; });
      return dt => { for (const o of list) {
        if (o.t < 0) { if (near(o.x, o.z, h.r*.6)) { o.t = 0; sfx('deny'); tell('隠し罠を踏んだ！'); } continue; }
        const was = o.t; o.t += dt; if (was < .5 && o.t >= .5) { o.o.visible = true; sfx('boneBurst', {at:o}); if (near(o.x, o.z, h.r)) hit(32, 'hit', H.x-o.x, H.z-o.z); }
        o.o.scale.y = clamp((o.t-.5)*12, .01, 1)*clamp((3-o.t)*2, .01, 1); if (o.t > 3) o.o.visible = false; if (o.t > 11) o.t = -1; } };
    },
    wall(h) { // 石壁の落下：近くを通っている時に、柱や壁が崩れてくる
      const block = new T.BoxGeometry(1.5, 1.1, 1.1); return (list => dt => list.forEach(o => { if (!near(o.x, o.z, 11)) return; o.left -= dt; if (o.left > 0) return; o.left = rnd(...h.every); tell('石壁が崩れてくる！'); for (let i = 0; i < 3; i++) drop(o.x+(i ? rnd(-3, 3) : 0), o.z+(i ? rnd(-3, 3) : 0), i ? h.r*.65 : h.r, 40, block, brick, 1.4+i*.2); }))(places(h, (x, z) => ({x, z, left:rnd(1, 5)})));
    },
    wind(h) { return blow(h, 1.2, 5, '強風！　押し流される', field.areas.map((a, i) => i).slice(1), .5); },
    gust(h) { return blow(h, .9, .9, '崖ぎわの突風！　回避か防御で踏んばろう', h.areas, 1); },
    bolt:h => timer(h.every, h.areas, () => { // 落雷：足もとに光の円、そのあと雷
      for (let i = 0; i < 3; i++) { const x = H.x+(i ? rnd(-7, 7) : 0), z = H.z+(i ? rnd(-7, 7) : 0); if (field.land(x, z) < 0) continue;
        warn(x, z, 1.9, 1.15+i*.25, 0x8ad8ff, () => { const pts = []; let px = x, pz = z; for (let y = 0; y <= 26; y += 2) { pts.push(new T.Vector3(px, y, pz)); px += rnd(-.9, .9); pz += rnd(-.9, .9); } const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'catmullrom', .1), 26, .13, 5), new T.MeshBasicMaterial({color:0xe8f8ff, transparent:true, fog:false})); scene.add(m); const sun = scene.userData.sun, power = sun?.userData.power ?? sun?.intensity; if (sun) sun.userData.power = power;
          let t = 0; tasks.push(dt => { t += dt; m.material.opacity = clamp(1-t*4, 0, 1)*(Math.sin(t*90) > -.4 ? 1 : .3); if (sun) sun.intensity = power*(1+2.2*clamp(1-t*5, 0, 1)); if (t < .3) return true; scene.remove(m); m.geometry.dispose(); m.material.dispose(); if (sun) sun.intensity = power; return false; });
          sfx('thunder', {at:{x, z}, wide:true}); if (near(x, z, 14)) shake(.3); if (near(x, z, 2)) hit(42, 'down', H.x-x, H.z-z); }); } tell('落雷が来る！　光る円から離れよう'); }),
    miasma(h) { // 瘴気だまり：中にいる間、じわじわ体力が減る
      const tex = picture(256, (g, s) => { const f = g.createRadialGradient(s/2, s/2, 6, s/2, s/2, s/2); f.addColorStop(0, 'rgba(150,255,110,.75)'); f.addColorStop(.6, 'rgba(110,60,170,.6)'); f.addColorStop(1, 'rgba(70,30,110,0)'); g.fillStyle = f; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { const a = i*2.4, r = Math.sqrt(i/40)*s*.4; g.beginPath(); g.arc(s/2+Math.cos(a)*r, s/2+Math.sin(a)*r, 3+(i*7)%9, 0, TAU); g.fillStyle = 'rgba(200,255,150,.22)'; g.fill(); } });
      const puff = picture(64, (g, s) => { const f = g.createRadialGradient(s/2, s/2, 2, s/2, s/2, s/2); f.addColorStop(0, 'rgba(150,230,120,.5)'); f.addColorStop(1, 'rgba(110,60,170,0)'); g.fillStyle = f; g.fillRect(0, 0, s, s); });
      const list = places(h, (x, z) => { const m = put(disc(h.r, 0xffffff, .85), x, z); m.material.map = tex; const smoke = []; for (let i = 0; i < 6; i++) { const s = new T.Sprite(new T.SpriteMaterial({map:puff, transparent:true, depthWrite:false, opacity:.6})); s.userData = {a:i*1.05, r:h.r*.3+h.r*.12*i}; s.scale.setScalar(2.6); scene.add(s); smoke.push(s); } return {x, z, m, smoke}; }); let tick = 0;
      return dt => { for (const o of list) { o.m.rotation.z += dt*.12; const seen = near(o.x, o.z, 60); o.smoke.forEach((s, i) => { s.visible = seen; if (!seen) return; const u = (clock*.22+i/6)%1, a = s.userData.a+clock*.15; s.position.set(o.x+Math.cos(a)*s.userData.r, .3+u*2.2, o.z+Math.sin(a)*s.userData.r); s.material.opacity = .65*Math.sin(u*Math.PI); }); if (near(o.x, o.z, h.r*.9) && (tick -= dt) <= 0) { tick = 1; hit(6, 'poison'); tell('瘴気だまり！　外へ出よう'); } } };
    },
    fog(h) { // 毒霧：しばらく見通しが悪くなり、少しずつ体力が減る
      let left = 0, deep = 0, tick = 0; const color = new T.Color(0x5a7a4a), go = timer(h.every, h.areas, () => { left = 8; tick = 1.6; tell('毒霧が出てきた！　この場所を離れよう'); });
      return dt => { if (left <= 0) go(dt); left -= dt; const on = left > 0 && here(h.areas); deep += ((on ? 1 : 0)-deep)*Math.min(1, dt*1.3); if (fog && (deep > .002 || fog.far !== clear[1])) { const k = deep < .003 ? 0 : deep; fog.near = clear[0]*(1-k)+3*k; fog.far = clear[1]*(1-k)+26*k; fog.color.copy(tone).lerp(color, k*.8); } if (on && (tick -= dt) <= 0) { tick = 2; hit(4, 'poison'); } };
    },
  };
  function blow(h, wait, long, text, areas, power) { // 風：白い筋が流れ、体が押される。防御と回避の間は効かない
    const n = 26, pos = new Float32Array(n*6), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); const m = new T.LineSegments(g, new T.LineBasicMaterial({color:0xe8f4ff, transparent:true, opacity:0, depthWrite:false})); m.frustumCulled = false; scene.add(m); const seeds = Array.from({length:n}, () => [rnd(-13, 13), rnd(.4, 4), rnd(0, 26)]);
    let t = -1, way = 0; const go = timer(h.every, areas, () => { t = 0; way = rnd(0, TAU); tell(text); });
    return dt => { if (t < 0) { m.visible = false; go(dt); return; } t += dt; const k = clamp((t-wait)*3, 0, 1)*clamp((wait+long-t)*3, 0, 1), sx = Math.sin(way), sz = Math.cos(way); m.visible = true; m.material.opacity = .15+.4*k;
      seeds.forEach(([a, y, b], i) => { const u = (b+t*(10+22*k))%26-13, x = H.x+sx*u+sz*a, z = H.z+sz*u-sx*a, l = .6+1.8*k; pos.set([x, y, z, x+sx*l, y, z+sz*l], i*6); }); g.attributes.position.needsUpdate = true;
      if (k > 0 && !free() && !H.guard) { const v = h.push*power*k*.8*dt; H.x += sx*v; H.z += sz*v; } if (t > wait+long) t = -1; };
  }

  const run = (field.map.hazards || []).map(h => { if (!KINDS[h.kind]) { console.warn('知らない仕掛け', h.kind); return () => {}; } return KINDS[h.kind](h); });
  return {
    // live：狩りの最中か。終わったあとは、出ている物だけ片づける
    update(dt, hunter, live = true) {
      if (dt <= 0) return; H = hunter; clock += dt; if (told > 0 && (told -= dt) <= 0) label.style.opacity = 0;
      if (live && !H.dead) for (const f of run) f(dt);
      for (let i = tasks.length-1; i >= 0; i--) if (!tasks[i](dt)) tasks.splice(i, 1);
      if (field.push && live) field.push(H, .45);
    },
  };
}
