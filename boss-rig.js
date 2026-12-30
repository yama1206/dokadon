import * as THREE from 'three';
import { openMouth, gripSkin, insideMesh, hingeOf } from './boss-mouth.js?v=0.81.1';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';

const rad = Math.PI / 180;
const vec = values => new THREE.Vector3(...values);
const loader = new GLTFLoader();

export function angleAt(keys, time) {
  if (!keys?.length) return 0;
  const end = keys.findIndex(key => key[0] >= time);
  if (end < 0) return keys.at(-1)[1];
  if (end === 0) return keys[0][1];
  const [a, x] = keys[end-1], [b, y] = keys[end];
  const t = (time-a)/(b-a), ease = t*t*(3-2*t);
  return Array.isArray(x) ? x.map((value, i) => value+(y[i]-value)*ease) : x + (y-x)*ease;
}

// flight: true = 羽を広げたまま、[始め, 終わり] = その間だけ後ろばねを出す
const flying = (clip, time) => clip?.flight === true || Array.isArray(clip?.flight) && time >= clip.flight[0] && time <= clip.flight[1];

export async function loadBossRig(project, modelURL, guides = false, mouthCfg = null) {
  const root = new THREE.Group();
  root.position.y = project.ground;
  const nodes = new Map();
  const gapLines = new THREE.Group();
  const next = new THREE.Quaternion(), euler = new THREE.Euler();
  const support = new THREE.Box3();
  const parentScale = new THREE.Vector3();
  let lift = 0, jaw = null, inside = null;
  for (const part of project.parts) {
    const joint = new THREE.Group(), holder = new THREE.Group();
    joint.position.copy(vec(part.position).add(vec(part.pivot)));
    holder.position.copy(vec(part.offset).sub(vec(part.pivot)));
    holder.rotation.set(...part.rotation.map(v => v*rad));
    joint.add(holder);
    const axis = vec(part.axis).normalize();
    const marker = guides ? new THREE.AxesHelper(.24) : null;
    if (marker) joint.add(marker);
    nodes.set(part.id, { part, joint, holder, axis, marker });
  }
  for (const { part, joint } of nodes.values()) {
    const parent = nodes.get(part.parent);
    if (parent) joint.position.sub(vec(parent.part.pivot));
    (parent?.joint || root).add(joint);
  }
  await Promise.all(Array.from(nodes.values(), async entry => {
    const { part, holder } = entry;
    const url = modelURL(part);
    if (!url && !guides) return;
    const model = url ? (await loader.loadAsync(url)).scene : new THREE.Mesh(
      new THREE.SphereGeometry(.5, 16, 10), new THREE.MeshStandardMaterial({
        color: part.role === 'head' ? 0xbd834d : 0x61829e, wireframe: true,
      }));
    const bounds = new THREE.Box3().setFromObject(model, true);
    const size = bounds.getSize(new THREE.Vector3());
    if (bounds.isEmpty()) return;
    const centered = new THREE.Group(), scaled = new THREE.Group();
    centered.position.copy(bounds.getCenter(new THREE.Vector3()).negate());
    centered.add(model);
    scaled.add(centered);
    scaled.scale.set(...part.size.map((v, i) => v / Math.max(.0001, size.getComponent(i)) * (i === 0 && part.mirror ? -1 : 1)));
    model.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    holder.add(scaled);
    entry.mesh = scaled;
    const half = vec(part.size).multiplyScalar(.5);
    entry.box = new THREE.Box3(half.clone().negate(),half);
  }));
  // 1枚の皮のモデル（project.skin）：部品の関節を、そのまま骨として使う
  const skins = [], soles = [], body = [], vertex = new THREE.Vector3();
  if (project.skin) {
    const scene = (await loader.loadAsync(modelURL({model: project.skin}))).scene;
    root.updateMatrixWorld(true);
    const toRoot = root.matrixWorld.clone().invert(), list = [...nodes.values()];
    const inverses = list.map(({joint}) => toRoot.clone().multiply(joint.matrixWorld).invert());
    const joints = list.map(({joint}) => joint), headBone = list.findIndex(({part}) => part.role === 'head'), jawBone = list.length;
    if (mouthCfg && headBone >= 0) { // 口：頭の下に、あごの骨を足す
      jaw = new THREE.Group(); joints[headBone].add(jaw);
      jaw.position.copy(vec(hingeOf(mouthCfg)).applyMatrix4(inverses[headBone]));
      jaw.updateWorldMatrix(true, false); joints.push(jaw);
      inverses.push(toRoot.clone().multiply(jaw.matrixWorld).invert());
    }
    const skeleton = new THREE.Skeleton(joints, inverses), sources = [];
    scene.traverse(child => { if (child.isMesh) sources.push(child); });
    for (const source of sources) {
      let geometry = source.geometry;
      if (jaw && source === sources[0]) {
        const mouth = openMouth(geometry, mouthCfg, list.length); inside = insideMesh(mouth.inside, headBone, jawBone);
        geometry = mouth.geometry; gripSkin(mouth, headBone, jawBone);
        root.add(inside); inside.bind(skeleton, new THREE.Matrix4());
      }
      const mesh = new THREE.SkinnedMesh(geometry, source.material);
      mesh.name = source.name;
      // 絵の色が影で沈みすぎないよう、少しだけ自分の色で明るくする
      mesh.material.emissive.setScalar(.34); mesh.material.emissiveMap = mesh.material.map;
      mesh.userData.flight = source.name === 'wings';
      mesh.castShadow = !mesh.userData.flight; mesh.receiveShadow = true; mesh.frustumCulled = false;
      root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); skins.push(mesh);
    }
    // 足を地面に合わせるための点（皮の一部だけを調べる）
    const {position, skinIndex, skinWeight} = skins[0].geometry.attributes, feet = new Map();
    for (let i = 0; i < position.count; i++) {
      if (i%24 === 0) body.push(i);
      const entry = list[skinIndex.getX(i)];
      if (entry?.part.role !== 'foot' || skinWeight.getX(i) < .8) continue;
      if (!feet.has(entry)) feet.set(entry, []);
      feet.get(entry).push(i);
    }
    for (const points of feet.values()) soles.push(...points.sort((a, b) => position.getY(a)-position.getY(b)).slice(0, 24));
  }
  root.add(gapLines);

  function drawGaps() {
    for (const child of [...gapLines.children]) {
      gapLines.remove(child);
      child.geometry.dispose();
      child.material.dispose();
    }
    root.updateWorldMatrix(true, true);
    for (const { part, mesh, joint } of nodes.values()) {
      const parent = nodes.get(part.parent);
      if (!parent?.mesh || !mesh) continue;
      const a = new THREE.Box3().setFromObject(parent.mesh), b = new THREE.Box3().setFromObject(mesh);
      if (a.intersectsBox(b)) continue;
      const pivot = joint.getWorldPosition(new THREE.Vector3());
      const endpoints = [a, b].map(box => root.worldToLocal(box.clampPoint(pivot, new THREE.Vector3())));
      gapLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(endpoints),
        new THREE.LineBasicMaterial({color: 0xff674e})));
    }
    return gapLines.children.length;
  }

  function apply(clip, time, loop = false, blend = 1, extra = null) { // extra：動きに足す角度（度）{部位:角度}
    const t = clip ? (loop ? time % clip.duration : Math.min(time, clip.duration)) : 0;
    lift += (angleAt(clip?.lift, t) - lift) * blend;
    const airborne = flying(clip, t);
    for (const mesh of skins) if (mesh.userData.flight) mesh.visible = airborne;
    for (const [id, { part, axis, joint, holder }] of nodes) {
      holder.visible = !part.flightWing || airborne;
      const value = angleAt(clip?.tracks?.[id], t);
      const add = extra?.[id] || 0;
      if (Array.isArray(value)) next.setFromEuler(euler.set((value[0]+add)*rad, value[1]*rad, value[2]*rad, 'YXZ'));
      else next.setFromAxisAngle(axis, Math.min(part.limits[1], Math.max(part.limits[0], value+add))*rad);
      // 羽ばたきは速いので、なめらかにつなぐと振れ幅が消えてしまう
      joint.quaternion.slerp(next, skins.length && part.flightWing ? 1 : blend);
    }
  }

  function plantFeet(active, wholeBody = false) {
    root.position.y = project.ground + lift;
    if (!active) return;
    root.updateWorldMatrix(true,true);
    let floor = Infinity;
    if (skins.length) {
      const [mesh] = skins;
      mesh.bindMatrixInverse.copy(mesh.matrixWorld).invert(); // updateWorldMatrix では更新されない
      for (const i of wholeBody ? body : soles)
        floor = Math.min(floor, mesh.applyBoneTransform(i, vertex.fromBufferAttribute(mesh.geometry.attributes.position, i)).applyMatrix4(mesh.matrixWorld).y);
    } else for (const {part,holder,box} of nodes.values()) {
      if ((wholeBody || part.role === 'foot') && box) floor = Math.min(floor,support.copy(box).applyMatrix4(holder.matrixWorld).min.y);
    }
    if (!Number.isFinite(floor)) return;
    const scale = root.parent?.getWorldScale(parentScale).y || 1;
    const origin = root.parent?.matrixWorld.elements[13] || 0;
    root.position.y += lift - (floor-origin)/scale;
  }

  function bounds() {
    root.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    for (const {mesh} of nodes.values()) if (mesh) box.expandByObject(mesh, true);
    for (const mesh of skins) if (mesh.visible) box.expandByObject(mesh, true);
    return box;
  }

  function point(id, offset) {
    return nodes.get(id)?.joint.localToWorld(vec(offset));
  }

  return {root, nodes, jaw, inside, apply, plantFeet, bounds, point, drawGaps, gapLines};
}

export function disposeBossRig(rig) {
  const textures = new Set();
  rig.root.traverse(node => {
    node.geometry?.dispose();
    node.skeleton?.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) texture.dispose();
  rig.root.removeFromParent();
}
