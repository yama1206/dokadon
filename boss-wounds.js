// ===== 壊れた部位の見た目：傷・折れた角・切れた尻尾 =====
// 見た目だけ。どの部位が壊れたかはホストが決め、全員の画面で同じ apply を呼ぶ。
import * as T from 'three';

const noise = (x, y, z) => { const v = Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453; return v-Math.floor(v); };
// なめらかなまだら（傷の形）
function patch(x, y, z) {
  const f = v => v*v*(3-2*v), X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = f(x-X), b = f(y-Y), c = f(z-Z), mix = (p, q, t) => p+(q-p)*t;
  const row = (dy, dz) => mix(noise(X, Y+dy, Z+dz), noise(X+1, Y+dy, Z+dz), a);
  return mix(mix(row(0, 0), row(1, 0), b), mix(row(0, 1), row(1, 1), b), c);
}

// bones(zone)：その部位の骨の一覧、cut(id)：切れる所の骨
export function createWounds({root, scene, addFx, bones, cut}) {
  const skins = [];
  root.traverse(mesh => {
    // 縁どりの線は、体と同じ形を使い回しているので、1回だけ直す
    if (!mesh.isSkinnedMesh || !mesh.geometry.attributes.skinIndex || skins.some(skin => skin.mesh.geometry === mesh.geometry)) return;
    const {geometry} = mesh, count = geometry.attributes.position.count;
    if (!geometry.attributes.color) geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(count*3).fill(1), 3));
    for (const material of [mesh.material].flat()) if (!material.vertexColors) { material.vertexColors = true; material.needsUpdate = true; }
    skins.push({mesh, colors:geometry.attributes.color.array.slice(), position:geometry.attributes.position.array.slice()});
  });
  const severed = [], done = new Set();
  // その骨にいちばん強く付いている点
  function points(mesh, list) {
    const {skinIndex, skinWeight} = mesh.geometry.attributes, wanted = new Set(list.map(bone => mesh.skeleton.bones.indexOf(bone))), out = [];
    for (let i = 0; i < skinIndex.count; i++) {
      let best = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
      if (wanted.has(skinIndex.getComponent(i, best))) out.push(i);
    }
    return out;
  }
  function scar(list, share = .5) {
    for (const {mesh} of skins) {
      const {position, color} = mesh.geometry.attributes;
      for (const i of points(mesh, list)) {
        const x = position.getX(i)*4.2, y = position.getY(i)*4.2, z = position.getZ(i)*4.2, v = patch(x+9, y*.6+4, z+7)*.7+patch(x*2.3, y*2.3, z*2.3)*.3;
        if (v < 1-share) continue;
        const deep = Math.min(1, (v-1+share)*9); color.setXYZ(i, color.getX(i)*(1-.35*deep), color.getY(i)*(1-.72*deep), color.getZ(i)*(1-.72*deep));
      }
      color.needsUpdate = true;
    }
  }
  // 角などの先を、決まった所で平らに折る
  function chop(list, [axis, keep]) {
    const at = 'xyz'.indexOf(axis);
    for (const {mesh} of skins) {
      const {position, color} = mesh.geometry.attributes, set = points(mesh, list); if (!set.length) continue;
      let low = Infinity, high = -Infinity; for (const i of set) { const v = position.getComponent(i, at); low = Math.min(low, v); high = Math.max(high, v); }
      const limit = low+(high-low)*keep;
      for (const i of set) { const v = position.getComponent(i, at); if (v <= limit) continue; position.setComponent(i, at, limit+(v-limit)*.04); color.setXYZ(i, 1.5, 1.35, 1.1); }
      position.needsUpdate = color.needsUpdate = true;
    }
  }
  // 横へ張り出した角の片方を折る：外側から面をたどり、keep より先を切り口にまとめる。axis が y なら高さ（外側の角の中での割合）、x なら横の張り出し
  function snap(list, [axis, keep]) {
    for (const {mesh} of skins) {
      const {geometry} = mesh, {position, color} = geometry.attributes, set = points(mesh, list); if (!set.length) continue;
      const X = i => position.getX(i), Y = i => position.getY(i), wide = Math.max(...set.map(X)), outer = set.filter(i => X(i) > wide*.6);
      const Z = i => position.getZ(i), H = axis === 'y' ? Y : X, low = axis === 'y' ? Math.min(...outer.map(Y)) : 0, limit = low+(Math.max(...outer.map(H))-low)*keep, back = Math.min(...outer.map(Z))-.2;
      // 絵のつなぎ目で分かれた点は、同じ場所なら1つとみなす
      const ids = new Map(), node = Array.from({length:position.count}, (_, i) => { const key = [X(i), Y(i), position.getZ(i)].map(v => Math.round(v*2000)).join(); if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); });
      const near = Array.from({length:ids.size}, () => []), height = [], horn = []; node.forEach((n, i) => { height[n] = H(i); horn[n] = X(i) > wide*.35 && Z(i) > back; }); // horn：体の毛までたどらないための囲い
      const index = geometry.index?.array || node.map((_, i) => i);
      for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = node[index[i+a]], q = node[index[i+b]]; near[p].push(q); near[q].push(p); }
      const gone = new Set(outer.filter(i => X(i) > wide*.8 && H(i) > limit).map(i => node[i])), edge = new Set(), queue = [...gone];
      while (queue.length) for (const n of near[queue.pop()]) if (height[n] <= limit) edge.add(n); else if (horn[n] && !gone.has(n)) { gone.add(n); queue.push(n); }
      if (!edge.size || gone.size > ids.size*.2) continue; // 体までたどってしまう形なら、折らずに傷だけにする
      const cap = new T.Vector3(), v = new T.Vector3(); let count = 0;
      node.forEach((n, i) => { if (edge.has(n)) { cap.add(v.fromBufferAttribute(position, i)); count++; } }); cap.divideScalar(count);
      node.forEach((n, i) => { if (gone.has(n)) { position.setXYZ(i, cap.x, cap.y, cap.z); color.setXYZ(i, 1.5, 1.35, 1.1); } });
      position.needsUpdate = color.needsUpdate = true;
    }
  }
  // 尻尾：切れた先を、その時の形のまま地面に落とす
  function sever(bone, drop) {
    if (!bone) return;
    const inside = []; bone.traverse(node => inside.push(node));
    if (drop) for (const {mesh} of skins) {
      if (!mesh.visible) continue;
      const set = new Set(points(mesh, inside)); if (set.size < 12) continue;
      const {geometry} = mesh, index = geometry.index ? geometry.index.array : Array.from({length:geometry.attributes.position.count}, (_, i) => i), faces = [];
      for (let i = 0; i < index.length; i += 3) if (set.has(index[i]) && set.has(index[i+1]) && set.has(index[i+2])) faces.push(index[i], index[i+1], index[i+2]);
      if (!faces.length) continue;
      mesh.updateMatrixWorld(true); mesh.bindMatrixInverse.copy(mesh.matrixWorld).invert();
      const used = [...new Set(faces)], at = new Map(used.map((v, i) => [v, i])), pos = new Float32Array(used.length*3), v = new T.Vector3(), middle = new T.Vector3();
      used.forEach((from, i) => { mesh.applyBoneTransform(from, v.fromBufferAttribute(geometry.attributes.position, from)).applyMatrix4(mesh.matrixWorld); v.toArray(pos, i*3); middle.add(v); });
      middle.divideScalar(used.length); let low = Infinity;
      for (let i = 0; i < pos.length; i += 3) { pos[i] -= middle.x; pos[i+1] -= middle.y; pos[i+2] -= middle.z; low = Math.min(low, pos[i+1]); }
      const piece = new T.BufferGeometry(); piece.setAttribute('position', new T.BufferAttribute(pos, 3));
      for (const name of ['uv', 'uvB', 'uvF', 'wgt', 'color']) { const source = geometry.attributes[name]; if (!source) continue;
        const copy = new Float32Array(used.length*source.itemSize); used.forEach((from, i) => { for (let k = 0; k < source.itemSize; k++) copy[i*source.itemSize+k] = source.getComponent(from, k); }); piece.setAttribute(name, new T.BufferAttribute(copy, source.itemSize)); }
      piece.setIndex(faces.map(i => at.get(i))); piece.computeVertexNormals();
      const source = [mesh.material].flat()[0], material = source.clone(); material.onBeforeCompile = source.onBeforeCompile; material.customProgramCacheKey = source.customProgramCacheKey; material.side = T.DoubleSide;
      const body = new T.Mesh(piece, material); body.castShadow = body.receiveShadow = true; body.position.copy(middle);
      let fall = 3.4; const side = new T.Vector3().copy(middle).sub(root.position).setY(0).normalize().multiplyScalar(2.2), floor = -low*.92;
      addFx(body, 45, (f, dt) => {
        if (body.position.y > floor || fall > 0) { fall -= 16*dt; body.position.y = Math.max(floor, body.position.y+fall*dt); body.position.addScaledVector(side, dt); if (body.position.y === floor) fall = 0; }
        if (f.t > 43.5) body.position.y -= dt*.7;
      });
    }
    bone.scale.setScalar(.001); severed.push(bone);
  }
  return {
    // entry：boss-parts.js の1行、drop：切れた先を落とすか（途中から入った時は落とさない）
    apply(entry, drop = true) {
      if (done.has(entry.id)) return; done.add(entry.id);
      if (entry.cut) { sever(cut(entry.cut), drop); return; }
      if (entry.chop) chop(bones('head'), entry.chop);
      if (entry.snap) snap(bones('head'), entry.snap);
      scar(bones(entry.zone), entry.zone === 'body' ? .42 : .5);
    },
    reset() {
      for (const bone of severed) bone.scale.setScalar(1); severed.length = 0; done.clear();
      for (const {mesh, colors, position} of skins) { const a = mesh.geometry.attributes; a.color.array.set(colors); a.position.array.set(position); a.color.needsUpdate = a.position.needsUpdate = true; }
    },
  };
}
