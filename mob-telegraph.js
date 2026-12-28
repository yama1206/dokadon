// ===== 小型獣・中型獣の攻撃の予告：当たる場所を地面に赤く見せる =====
// mobs.js の判定（think の strike・dash）と同じ数字から描くだけ。判定は変えない。
// 構えている間、濃い赤が広がっていき、いっぱいになった時に攻撃が来る。
import * as T from 'three';

const HEIGHT = .15; // 短い草に隠れない高さ
const SHOT = 18;    // 飛び道具の通り道を見せる長さ（m）。先へ行くほどうすくなる
const FAN = Math.acos(.45); // かみつき・ひっかきの、左右の角度（mobs.js の inFront）
const CIRCLE = 0, LANE = 1, WEDGE = 2;

const VERTEX = `#include <common>
uniform vec3 box;varying vec2 at;
void main(){
  vec3 transformed=vec3(position.x*box.x,0.,mix(box.y,box.z,position.z));at=transformed.xz;
  #include <project_vertex>
}`;
// inside：ふちからの距離（m）、along：濃い赤が進む向きの位置（0〜1）
const FRAGMENT = `uniform int kind;uniform float radius,reach,progress,alpha,passed,fade;varying vec2 at;
void main(){
  float inside,along,far=length(at);
  if(kind==${LANE}){inside=radius-length(at-vec2(0.,clamp(at.y,0.,reach)));along=(at.y+radius)/(reach+radius*2.);}
  else{inside=radius-far;along=far/radius;
    if(kind==${WEDGE})inside=max(min(inside,at.y*${Math.sin(FAN).toFixed(4)}-abs(at.x)*${Math.cos(FAN).toFixed(4)}),.6-far);}
  if(inside<0.||at.y<passed)discard;
  float edge=1.-smoothstep(.04,.10,inside);
  float shade=max(edge*.85,along<progress?.42:.17);
  gl_FragColor=vec4(mix(vec3(1.,.10,.17),vec3(1.,.42,.26),edge),shade*alpha*(1.-fade*smoothstep(.45,1.,along)));
  #include <colorspace_fragment>
}`;

// 1体の攻撃の形。x・z・yaw は構えている間ずっと追い、攻撃が始まったら止める
function shapeOf(m) {
  const {d, scale} = m;
  if (d.ai === 'hop') return {kind:CIRCLE, x:m.tx, z:m.tz, radius:d.slam*scale+.35, reach:0, after:.5};
  if (d.ai === 'spore') return {kind:CIRCLE, x:m.x, z:m.z, radius:d.cloud+.3, reach:0, after:0};
  if (d.ai === 'archer') return {kind:LANE, x:m.x, z:m.z, radius:.55, reach:SHOT, after:0, fade:1};
  if (d.ai === 'dash' && m.dashMode) return {kind:LANE, x:m.x, z:m.z, radius:(d.r+.55)*scale, reach:d.dash*(d.hop ? .6 : .7), after:0};
  const step = .22*scale; // 当たる時までに前へ踏みこむ分
  return {kind:WEDGE, x:m.x+Math.sin(m.yaw)*step, z:m.z+Math.cos(m.yaw)*step, radius:d.reach*scale+.45, reach:0, after:.08};
}

export function createMobTelegraph(scene) {
  const plane = new T.PlaneGeometry(2, 1, 6, 16).rotateX(-Math.PI/2).translate(0, 0, .5); // 起伏に沿うよう細かく分ける
  const free = [], shown = new Map(); // shown：雑魚 → 印
  function take() {
    const mesh = free.pop() || new T.Mesh(plane, new T.ShaderMaterial({vertexShader:VERTEX, fragmentShader:FRAGMENT, transparent:true, depthWrite:false, side:T.DoubleSide,
      uniforms:{box:{value:new T.Vector3()}, kind:{value:0}, radius:{value:1}, reach:{value:0}, progress:{value:0}, alpha:{value:0}, passed:{value:0}, fade:{value:0}}}));
    mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.material.uniforms.alpha.value = 0; scene.add(mesh);
    return {mesh, shape:null};
  }
  function drop(m) { const {mesh} = shown.get(m); scene.remove(mesh); free.push(mesh); shown.delete(m); }
  return {
    clear() { for (const m of [...shown.keys()]) drop(m); },
    update(list, dt) {
      for (const m of [...shown.keys()]) if (!list.includes(m)) drop(m);
      for (const m of list) {
        const winding = !m.dead && m.state === 'wind', item = shown.get(m) || (winding ? take() : null);
        if (!item) continue;
        shown.set(m, item);
        const {mesh} = item, u = mesh.material.uniforms;
        if (winding) {
          const s = item.shape = shapeOf(m), r = s.radius;
          u.kind.value = s.kind; u.radius.value = r; u.reach.value = s.reach; u.fade.value = s.fade || 0; u.passed.value = -99;
          u.box.value.set(r, s.kind === WEDGE ? -.6 : -r, s.reach+r);
          mesh.position.set(s.x, HEIGHT, s.z); mesh.rotation.y = m.yaw;
        }
        const s = item.shape, dashing = !m.dead && m.state === 'dash';
        const waiting = !m.dead && m.state === 'strike' && m.t < s.after; // 構えの後、当たるまでの短い間
        u.progress.value = winding ? m.t/(m.d.wind+s.after) : waiting ? (m.d.wind+m.t)/(m.d.wind+s.after) : 1;
        if (dashing) u.passed.value = (m.x-s.x)*Math.sin(mesh.rotation.y)+(m.z-s.z)*Math.cos(mesh.rotation.y)-s.radius; // 通りすぎた所は消す
        const on = winding || waiting || dashing, a = u.alpha;
        a.value = on ? Math.min(1, a.value+dt*10) : a.value-dt*7;
        if (a.value <= 0) drop(m);
      }
    },
  };
}
