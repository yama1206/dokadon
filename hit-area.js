// ===== 自分の攻撃が届く範囲を、地面にうすい色で見せる =====
// 判定の計算（hunt3d.html の alternateAttack・checkSwordHit）と同じ数字を受け取って描くだけ。判定は変えない。
import * as T from 'three';

const HEIGHT = .16; // 短い草に隠れない高さ
const MAX = 48, BLADE = .3; // BLADE：剣の通り道に付ける太さ（相手の体の太さのぶん、実際はこれより少し広く当たる）
const VERTEX = `#include <common>
varying vec2 vLocal,vGround;
void main(){vLocal=position.xz;vGround=(modelMatrix*vec4(position,1.)).xz;
  #include <begin_vertex>
  #include <project_vertex>
}`;
const COLOR = `uniform vec3 color;uniform float alpha;varying vec2 vLocal,vGround;
void paint(float inside){ // inside：ふちからの距離（m）
  if(inside<0.)discard;
  gl_FragColor=vec4(color,alpha*(.3+.6*(1.-smoothstep(.03,.08,inside))));
  #include <colorspace_fragment>
}`;
function sheet(uniforms, fragmentShader) {
  const geometry = new T.PlaneGeometry(1, 1, 12, 12).rotateX(-Math.PI/2);
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({uniforms:{color:{value:new T.Color()}, alpha:{value:0}, ...uniforms}, vertexShader:VERTEX, fragmentShader, transparent:true, depthWrite:false, side:T.DoubleSide}));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; return mesh;
}
const READY = new T.Color(0x2fc4ff), HIT = new T.Color(0xffb01e);

export function createHitArea({scene, shape}) {
  // 前へ広がる形：前後は reach まで、左右は angle まで
  const wedge = sheet({slope:{value:1}, reach:{value:1}}, COLOR+`uniform float slope,reach;
    void main(){paint(min((vLocal.y*slope-abs(vLocal.x))/sqrt(1.+slope*slope),reach-vLocal.y));}`);
  // 大剣：刃が通った線の集まり。重なっても濃くならないよう、1枚の板の上で一番近い線までの距離を測る
  const lines = Array.from({length:MAX}, () => new T.Vector4());
  const sweep = sheet({lines:{value:lines}, count:{value:0}}, `#define BLADE ${BLADE}\n`+COLOR+`uniform vec4 lines[${MAX}];uniform int count;
    void main(){float near=99.;for(int i=0;i<${MAX};i++){if(i>=count)break;vec2 a=lines[i].xy,b=lines[i].zw-a,p=vGround-a;near=min(near,length(p-b*clamp(dot(p,b)/max(dot(b,b),1e-5),0.,1.)));}paint(BLADE-near);}`);
  scene.add(wedge, sweep);
  let shown = 0, glow = 0, count = 0, act = null, swept = false, enabled = true, bladeBefore = null;
  function clear() { shown = glow = count = 0; act = bladeBefore = null; wedge.visible = sweep.visible = false; }
  function push(a, b) { if (count === MAX) { lines.push(lines.shift()); count--; } lines[count++].set(a.x, a.z, b.x, b.z); }
  return {
    clear,
    set enabled(on) { enabled = on; if (!on) clear(); },
    get enabled() { return enabled; },
    // 当たった時は、範囲の色を黄色に変える
    struck() { glow = .3; },
    // H：狩人、clip：今の技、blade：大剣の刃の根元と先（ほかの武器は null）
    update(dt, H, clip, blade) {
      if (!enabled) return;
      const windows = H.inHand && !H.dead && H.act.startsWith('atk') && clip ? clip.hits || (clip.hit ? [clip.hit] : []) : [];
      const inside = windows.some(([a, b]) => H.t >= a && H.t <= b);
      // 当たる少し前からうすく出し、連続技の合間も消さない
      const near = !blade && windows.length && H.t >= windows[0][0]-.12 && H.t <= windows.at(-1)[1];
      if (blade) {
        if (inside && act !== H.act) { count = 0; bladeBefore = null; }
        // 頭の後ろに振りかぶっている間の刃は、地面の敵に届かないので描かない
        const raised = blade.every(p => p.y > 1.6 && (p.x-H.x)*Math.sin(H.yaw)+(p.z-H.z)*Math.cos(H.yaw) < 0);
        if (inside && !raised) {
          act = H.act;
          if (bladeBefore) for (const k of [.75, .5, .25]) push(blade[0].clone().lerp(bladeBefore[0], k), blade[1].clone().lerp(bladeBefore[1], k));
          push(...blade); bladeBefore = blade.map(p => p.clone());
        } else { act = null; bladeBefore = null; }
      }
      if (inside || near) swept = Boolean(blade); // 消えていく間は、前の攻撃の形のまま
      const goal = inside ? 1 : near ? .5 : 0;
      shown = goal > shown ? Math.min(goal, shown+dt*14) : Math.max(goal, shown-dt*3.2);
      glow = Math.max(0, glow-dt);
      const mesh = swept ? sweep : wedge; (swept ? wedge : sweep).visible = false; mesh.visible = shown > .01 && (!swept || count > 0);
      if (!mesh.visible) return;
      const u = mesh.material.uniforms; u.alpha.value = shown; u.color.value.copy(glow > 0 ? HIT : READY);
      if (swept) {
        u.count.value = count;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const l of lines.slice(0, count)) { x0 = Math.min(x0, l.x, l.z); x1 = Math.max(x1, l.x, l.z); z0 = Math.min(z0, l.y, l.w); z1 = Math.max(z1, l.y, l.w); }
        mesh.position.set((x0+x1)/2, HEIGHT, (z0+z1)/2); mesh.scale.set(x1-x0+BLADE*2, 1, z1-z0+BLADE*2);
      } else if (goal > 0) { // 消えていく間は、攻撃した場所に残す
        const {reach, width} = shape(clip), slope = Math.tan(Math.min(width, 1.45));
        u.reach.value = reach; u.slope.value = slope;
        const p = mesh.geometry.attributes.position; // 板を攻撃の範囲に合わせる
        if (mesh.userData.reach !== reach || mesh.userData.slope !== slope) {
          for (let i = 0; i < p.count; i++) p.setXYZ(i, (i%13/12-.5)*2*reach*slope, 0, Math.floor(i/13)/12*reach);
          p.needsUpdate = true; Object.assign(mesh.userData, {reach, slope});
        }
        mesh.position.set(H.x, HEIGHT, H.z); mesh.rotation.y = H.yaw;
      }
    },
  };
}
