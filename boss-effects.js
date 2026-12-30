// ===== 新しい攻撃の見た目（音・土けむり・飛ぶ物・根・舌・水） =====
// 予告と同じスナップショットから作るので、ホストでもゲストでも同じように見える。
import * as THREE from 'three';
import {areaProgress} from './boss-battle.js?v=0.167.0';

const COLORS = {rock:0x7d6f60, mud:0x6b4a2c, venom:0xa238e6, spore:0xb06ad0, rain:0xb06ad0, water:0x6fc4f0, tongue:0xff6f94, wind:0xe8f4ff,
  mudrush:0x6b4a2c, mudwave:0x6b4a2c, root:0x6a4c30, spike:0x8a7a68,
  fire:0xff7a1e, firerush:0xff7a1e, lava:0xff5a14, ice:0xbfeeff, icerush:0xbfeeff, icicle:0xa8e2ff, crystal:0x6fe0ff, dark:0x8a4af0, darkrush:0x8a4af0, bone:0xd8ccb0,
  thunder:0xffe14a, thunderrush:0xffe14a, splash:0x6fc4f0, splashrush:0x6fc4f0, tsunami:0x6fc4f0};
// 技ごとの音：[名前, 高さ]。ここにない技は地面をたたく音
const SOUND = {slash:['swingBig', .9], tongue:['swingBig', 1.2], rush:['swingBig', .7], mudrush:['scrape', .7], wind:['windBurst'], howl:['windBurst', .8],
  water:['waterBurst', 1.1], splash:['waterBurst'], splashrush:['waterBurst'], tsunami:['waterBurst', .7], wave:['waterBurst', .8], mud:['waterBurst', .7], mudwave:['waterBurst', .6],
  thunder:['thunder'], thunderrush:['thunder', .9], fire:['fireBurst'], firerush:['fireBurst', .9], lava:['fireBurst', .75], ice:['iceBurst'], icerush:['iceBurst', .9], icicle:['iceBurst', 1.15], crystal:['iceBurst', .8],
  dark:['darkBurst'], darkrush:['darkBurst', .9], bone:['boneBurst'], venom:['poisonBurst'], spore:['poisonBurst', 1.15], rain:['poisonBurst', 1.25], root:['boneBurst', .75]};
// 吹きつける物・地面から突き出す物・自分で光る物
const BEAMS = new Set(['water', 'fire', 'ice', 'dark']), SPIKES = new Set(['root', 'spike', 'crystal', 'icicle', 'bone', 'lava']);
const GLOWS = {fire:0xc83c00, lava:0xc83000, crystal:0x1a6a90, ice:0x2a6a88, icicle:0x1e5a78, dark:0x4a14a8};

// 稲妻：z が 0→1 へのびるギザギザの帯を、十字に2枚
function boltGeometry() {
  const side = [0, .5, -.35, .6, -.55, .3, -.6, .45, 0], n = side.length-1, p = [], index = [];
  for (const flat of [0, 1]) side.forEach((s, i) => {
    const w = .24*(1-.55*i/n);
    for (const e of [-w, w]) p.push(...(flat ? [0, s+e, i/n] : [s+e, 0, i/n]));
    if (i < n) { const a = flat*(n+1)*2+i*2; index.push(a, a+1, a+2, a+1, a+3, a+2); }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setIndex(index);
}

export class BossEffects {
  // tools：{ring, dust, sfx, shake}（hunt3d.html のもの）
  constructor(scene, tools) {
    Object.assign(this, tools);
    this.scene = scene; this.id = null; this.items = []; this.areas = []; this.marks = new Set();
    this.ball = new THREE.IcosahedronGeometry(1, 1);
    this.cone = new THREE.ConeGeometry(1, 1, 6).translate(0, .5, 0);
    this.tongue = new THREE.CylinderGeometry(.62, 1, 1, 12).rotateX(Math.PI/2).translate(0, 0, .5);
    this.bolt = boltGeometry();
    this.tube = new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI/2).translate(0, 0, .5);
  }
  clear() {
    for (const mesh of this.items) { this.scene.remove(mesh); mesh.material.dispose(); }
    this.items = []; this.areas = []; this.marks.clear();
  }
  mesh(geometry, color, opacity = 1) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({color, emissive:GLOWS[this.fx] || 0, transparent:opacity < 1, opacity, depthWrite:opacity === 1}));
    mesh.visible = false; mesh.castShadow = opacity === 1;
    this.scene.add(mesh); this.items.push(mesh);
    return mesh;
  }
  // 稲妻の束：黄色い帯の中に白い芯
  bolts(count) {
    return Array.from({length:count*2}, (_, i) => {
      const mesh = new THREE.Mesh(this.bolt, new THREE.MeshBasicMaterial({color:i%2 ? 0xffffff : 0xffd21e, side:THREE.DoubleSide, transparent:true, opacity:i%2 ? 1 : .85, depthWrite:false}));
      mesh.visible = false; mesh.renderOrder = 4+i%2; mesh.frustumCulled = false; this.scene.add(mesh); this.items.push(mesh);
      return mesh;
    });
  }
  strike(bolts, area, now, p) {
    const on = now >= area.from && now < area.until+(area.kind === 'circle' ? .12 : 0), tick = Math.floor(now*22);
    bolts.forEach((mesh, j) => {
      const i = j >> 1, core = j%2 ? .4 : 1, flip = (tick+i)%2 ? 1 : -1, w = core*(.85+.3*((tick*7+i*3)%5)/5);
      mesh.visible = on && (tick+i)%5 !== 4;
      if (!mesh.visible) return;
      if (area.kind === 'lane') { // 地面を走る3本
        const dx = area.endX-area.x, dz = area.endZ-area.z, length = Math.hypot(dx, dz), side = (i-1)*area.radius*.5;
        mesh.position.set(area.x+dz/length*side, .5+.25*(i%2), area.z-dx/length*side);
        mesh.rotation.set(0, Math.atan2(dx, dz), 0); mesh.scale.set(w*flip, w*.8, Math.max(.01, length*Math.min(1, p*2.5)));
      } else if (area.kind === 'ring') { // 広がる輪の上に立つ
        const a = i*Math.PI*4/bolts.length+tick*.4, r = area.inner+(area.radius-area.inner)*p;
        mesh.position.set(area.x+Math.sin(a)*r, 0, area.z+Math.cos(a)*r);
        mesh.rotation.set(-Math.PI/2, a, 0, 'YXZ'); mesh.scale.set(w*.7*flip, w*.7, 1.5+.5*((tick+i)%3)/2);
      } else { // 空から落ちる柱
        mesh.position.set(area.x, 0, area.z);
        mesh.rotation.set(-Math.PI/2, i*1.3+tick, 0, 'YXZ'); mesh.scale.set(w*1.3*flip, w*1.3, 11);
      }
    });
  }
  begin(attack) {
    this.clear(); this.id = attack?.id ?? null;
    // fx のない技でも、上位の余波（after）の輪だけは見せる
    this.shown = attack?.fx ? attack.areas : attack?.areas.filter(area => area.after) || [];
    if (!this.shown.length) return;
    const fx = attack.fx || 'quake', color = COLORS[fx] ?? 0xcbb896;
    this.fx = fx;
    for (const area of this.shown) {
      const entry = {area};
      if (area.shot) { entry.shot = this.mesh(this.ball, color); entry.shot.scale.setScalar(fx === 'rock' ? .62 : .42); }
      if (SPIKES.has(fx) && area.kind === 'circle') entry.spikes = [0,1,2,3,4].map(i => {
        const mesh = this.mesh(this.cone, color), a = i*Math.PI*.5, r = i ? area.radius*.55 : 0;
        mesh.position.set(area.x+Math.sin(a)*r, 0, area.z+Math.cos(a)*r);
        mesh.rotation.set(i ? .35*Math.cos(a) : 0, 0, i ? -.35*Math.sin(a) : 0);
        mesh.userData.size = [i ? .28 : .42, (i ? 1.1 : 1.9)*area.radius/1.4];
        return mesh;
      });
      if (fx === 'thunder') entry.bolts = this.bolts(area.kind === 'ring' ? 12 : area.kind === 'lane' ? 3 : 2);
      if (BEAMS.has(fx) && area.kind === 'lane' && !attack.areas.some((other, i) => i > 3 && other.from === area.from)) entry.beam = this.mesh(this.tube, color, .8);
      if (fx === 'tongue' && !this.areas.length) entry.tongue = [this.mesh(this.tongue, color), this.mesh(this.ball, color)];
      for (const mesh of entry.tongue || []) mesh.material.emissive.set(0x8a2c44);
      this.areas.push(entry);
    }
  }
  once(key, run) { if (!this.marks.has(key)) { this.marks.add(key); run(); } }
  // 舌：口から伸びて、口へ戻る。なぎ払いは、伸びたまま端から端へ振る
  lick([tongue, tip], {areas}, now) {
    const first = areas[0], last = areas.at(-1), sweep = areas.length > 1, out = sweep ? .14 : first.until-first.from, start = sweep ? first.from-out : first.from;
    const k = now < start ? 0 : now < last.until ? Math.min(1, (now-start)/out) : Math.max(0, 1-(now-last.until)/.26);
    tongue.visible = tip.visible = k > .02;
    if (!tongue.visible) return;
    const turn = sweep ? Math.min(areas.length-1, Math.max(0, (now-first.from)/(last.from-first.from)*(areas.length-1))) : 0;
    const a = areas[Math.floor(turn)], b = areas[Math.ceil(turn)], f = turn%1;
    const from = this.mouth?.() || new THREE.Vector3(first.x, 1.25, first.z), reach = new THREE.Vector3(a.endX+(b.endX-a.endX)*f, .55, a.endZ+(b.endZ-a.endZ)*f);
    const to = from.clone().lerp(reach, k), wide = .3-.08*k;
    tongue.position.copy(from); tongue.lookAt(to); tongue.scale.set(wide*1.25, wide*.75, Math.max(.01, from.distanceTo(to)));
    tip.position.copy(to); tip.rotation.copy(tongue.rotation); tip.scale.set(.36, .25, .42);
  }
  update(snapshot) {
    const attack = snapshot?.boss?.dead ? null : snapshot?.attack;
    if ((attack?.id ?? null) !== this.id) this.begin(attack);
    if (!attack || !this.shown.length) return;
    const now = attack.elapsed-attack.windup, {fx} = this, color = COLORS[fx], big = fx === 'mudwave' || fx === 'tsunami';
    const at = (x, z, y = 0) => new THREE.Vector3(x, y, z);
    this.areas.forEach(({area, shot, spikes, beam, tongue, bolts}, i) => {
      if (tongue) this.lick(tongue, attack, now);
      const p = areaProgress(area, now, attack.active);
      if (bolts) this.strike(bolts, area, now, p);
      if (shot) {
        const s = area.shot, k = (now-area.from)/s.flight+1;
        shot.visible = k >= 0 && k < 1;
        if (shot.visible) {
          const sx = s.sky ? area.x : s.x, sz = s.sky ? area.z : s.z;
          const y = s.sky ? s.y*(1-k*k) : s.y*(1-k)+Math.sin(Math.PI*k)*3.2;
          shot.position.set(sx+(area.x-sx)*k, y+.2, sz+(area.z-sz)*k);
          shot.rotation.set(k*9, k*7, 0);
        }
      }
      if (spikes) for (const mesh of spikes) {
        const k = now < area.from ? 0 : now < area.until ? Math.min(1, (now-area.from)/.09) : Math.max(0, 1-(now-area.until)/.45);
        const [r, h] = mesh.userData.size;
        mesh.visible = k > .01; mesh.scale.set(r, Math.max(.01, h*k), r);
      }
      if (beam) {
        const k = now < area.until ? p : 0, r = .42;
        beam.visible = now >= area.from && k > .02;
        // 口の場所が分かるボスは、口から地面の少し上へ向けて吹く
        const from = this.mouth?.() || at(area.x, area.z, .95), to = at(area.endX, area.endZ, .95);
        beam.position.copy(from); beam.lookAt(to);
        beam.scale.set(r, r, Math.max(.01, from.distanceTo(to)*k));
      }
      if (now < area.from) return;
      this.once(i, () => {
        const center = at(area.x, area.z);
        const [name, rate = 1] = SOUND[fx] || ['stomp']; this.sfx(name, {at:center, rate, wide:true});
        if (fx === 'slash') return;
        if (area.kind === 'circle') {
          this.ring(center, 'wave', area.radius);
          this.dust(center, Math.min(8, 2+Math.ceil(24/this.areas.length)), area.radius*.45, color);
          if (fx === 'quake') this.shake(.35);
          if (fx === 'thunder') this.shake(.12);
        }
        if (area.kind === 'ring') {
          this.shake(.45); this.dust(center, 10, 1.4, color);
          if (fx === 'howl') this.ring(at(area.x, area.z, 1.8), 'roar');
        }
      });
      // 走る・流れる攻撃は、通った所に跡をのこす
      if (now < area.until && area.kind === 'lane' && fx !== 'tongue' && fx !== 'slash') this.once(i+':'+Math.floor(p*9), () =>
        this.dust(at(area.x+(area.endX-area.x)*p, area.z+(area.endZ-area.z)*p), big ? 5 : 3, big ? 1.3 : .8, color));
    });
  }
}
