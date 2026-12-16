// ===== 新しい攻撃の見た目（音・土けむり・飛ぶ物・根・舌・水） =====
// 予告と同じスナップショットから作るので、ホストでもゲストでも同じように見える。
import * as THREE from 'three';
import {areaProgress} from './boss-battle.js?v=0.63.0';

const COLORS = {rock:0x7d6f60, mud:0x6b4a2c, venom:0x8fd13a, spore:0xb06ad0, rain:0xb06ad0, water:0x6fc4f0, tongue:0xe0708a, wind:0xe8f4ff,
  mudrush:0x6b4a2c, mudwave:0x6b4a2c, root:0x6a4c30, spike:0x8a7a68};
const SOUND = {slash:'swing1', tongue:'swing1', wind:'swing1', water:'swing1', rush:'roarS', mudrush:'roarS', howl:'roar'};

export class BossEffects {
  // tools：{ring, dust, sfx, shake}（hunt3d.html のもの）
  constructor(scene, tools) {
    Object.assign(this, tools);
    this.scene = scene; this.id = null; this.items = []; this.areas = []; this.marks = new Set();
    this.ball = new THREE.IcosahedronGeometry(1, 1);
    this.cone = new THREE.ConeGeometry(1, 1, 6).translate(0, .5, 0);
    this.tube = new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI/2).translate(0, 0, .5);
  }
  clear() {
    for (const mesh of this.items) { this.scene.remove(mesh); mesh.material.dispose(); }
    this.items = []; this.areas = []; this.marks.clear();
  }
  mesh(geometry, color, opacity = 1) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({color, transparent:opacity < 1, opacity, depthWrite:opacity === 1}));
    mesh.visible = false; mesh.castShadow = opacity === 1;
    this.scene.add(mesh); this.items.push(mesh);
    return mesh;
  }
  begin(attack) {
    this.clear(); this.id = attack?.id ?? null;
    if (!attack?.fx) return;
    const {fx} = attack, color = COLORS[fx] ?? 0xcbb896;
    for (const area of attack.areas) {
      const entry = {area};
      if (area.shot) { entry.shot = this.mesh(this.ball, color); entry.shot.scale.setScalar(fx === 'rock' ? .62 : .42); }
      if (fx === 'root' || fx === 'spike') entry.spikes = [0,1,2,3,4].map(i => {
        const mesh = this.mesh(this.cone, color), a = i*Math.PI*.5, r = i ? area.radius*.55 : 0;
        mesh.position.set(area.x+Math.sin(a)*r, 0, area.z+Math.cos(a)*r);
        mesh.rotation.set(i ? .35*Math.cos(a) : 0, 0, i ? -.35*Math.sin(a) : 0);
        mesh.userData.size = [i ? .28 : .42, (i ? 1.1 : 1.9)*area.radius/1.4];
        return mesh;
      });
      if (fx === 'tongue' || fx === 'water') entry.beam = this.mesh(this.tube, color, fx === 'water' ? .8 : 1);
      this.areas.push(entry);
    }
  }
  once(key, run) { if (!this.marks.has(key)) { this.marks.add(key); run(); } }
  update(snapshot) {
    const attack = snapshot?.boss?.dead ? null : snapshot?.attack;
    if ((attack?.id ?? null) !== this.id) this.begin(attack);
    if (!attack?.fx) return;
    const now = attack.elapsed-attack.windup, {fx} = attack, color = COLORS[fx];
    const at = (x, z, y = 0) => new THREE.Vector3(x, y, z);
    this.areas.forEach(({area, shot, spikes, beam}, i) => {
      const p = areaProgress(area, now, attack.active);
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
        // 先へ伸びる。舌は口へ戻り、水は消える
        const k = now < area.until ? p : fx === 'tongue' ? Math.max(0, 1-(now-area.until)/.2) : 0, r = fx === 'water' ? .42 : .2;
        beam.visible = now >= area.from && k > .02;
        beam.position.set(area.x, fx === 'water' ? .95 : 1.25, area.z);
        beam.rotation.y = Math.atan2(area.endX-area.x, area.endZ-area.z);
        beam.scale.set(r, r, Math.max(.01, Math.hypot(area.endX-area.x, area.endZ-area.z)*k));
      }
      if (now < area.from) return;
      this.once(i, () => {
        const center = at(area.x, area.z);
        this.sfx(SOUND[fx] || 'stomp');
        if (fx === 'slash') return;
        if (area.kind === 'circle') {
          this.ring(center, 'wave', area.radius);
          this.dust(center, Math.min(8, 2+Math.ceil(24/this.areas.length)), area.radius*.45, color);
          if (fx === 'quake') this.shake(.35);
        }
        if (area.kind === 'ring') {
          this.shake(.45); this.dust(center, 10, 1.4, color);
          if (fx === 'howl') this.ring(at(area.x, area.z, 1.8), 'roar');
        }
      });
      // 走る・流れる攻撃は、通った所に跡をのこす
      if (now < area.until && area.kind === 'lane' && fx !== 'tongue' && fx !== 'slash') this.once(i+':'+Math.floor(p*9), () =>
        this.dust(at(area.x+(area.endX-area.x)*p, area.z+(area.endZ-area.z)*p), fx === 'mudwave' ? 5 : 3, fx === 'mudwave' ? 1.3 : .8, color));
    });
  }
}
