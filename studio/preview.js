import * as T from 'three';
import { GLTFLoader } from '/lib/jsm/loaders/GLTFLoader.js';
import { makeRig, mkHunterClips, animateRig, fitHunterPart, loadTex, projMat, threeViewArmorMaterial, hunterLining, applyPose, setStudioShield, P, STAND } from '/game-rig.js';
import { ATTACK_LABELS, makeWeaponAttacks, poseWeaponAttack } from '/weapon-motions.js';
import { applyWeaponMotion, readWeaponMotion } from '/lib/jsm/dokadon/weapon-motion.js';
import { WEAPON_TYPES, WEAPON_PREVIEW_LENGTH } from '/lib/jsm/dokadon/weapon-types.js';

const defaultTransform = [0, 0, 0, 0, 0, 0, 1, 1, 1];

function fittedGLB(buffer, geometry) {
  const glb = new DataView(buffer);
  const jsonLength = glb.getUint32(12, true);
  const source = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const bin = new Uint8Array(buffer, 28 + jsonLength, glb.getUint32(20 + jsonLength, true));
  const primitive = source.meshes[0].primitives[0];
  const chunks = [bin];
  let size = bin.byteLength;
  for (const [semantic, name] of [['POSITION', 'position'], ['NORMAL', 'normal']]) {
    const attribute = geometry.attributes[name];
    const data = attribute.array;
    const accessorIndex = primitive.attributes[semantic];
    if (source.accessors[accessorIndex]?.count !== attribute.count || !(data instanceof Float32Array)) {
      throw new Error('GLBの頂点形式に対応していません');
    }
    const view = source.bufferViews.length;
    source.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength, target: 34962 });
    const accessor = { bufferView: view, componentType: 5126, count: attribute.count, type: 'VEC3' };
    if (semantic === 'POSITION') {
      geometry.computeBoundingBox();
      accessor.min = geometry.boundingBox.min.toArray();
      accessor.max = geometry.boundingBox.max.toArray();
    }
    primitive.attributes[semantic] = source.accessors.length;
    source.accessors.push(accessor);
    chunks.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    size += data.byteLength;
  }
  source.buffers[0].byteLength = size;
  const json = new TextEncoder().encode(JSON.stringify(source));
  const jsonSize = Math.ceil(json.length / 4) * 4;
  const result = new Uint8Array(28 + jsonSize + size);
  const header = new DataView(result.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(4, 2, true);
  header.setUint32(8, result.byteLength, true);
  header.setUint32(12, jsonSize, true);
  header.setUint32(16, 0x4e4f534a, true);
  result.fill(0x20, 20, 20 + jsonSize);
  result.set(json, 20);
  header.setUint32(20 + jsonSize, size, true);
  header.setUint32(24 + jsonSize, 0x004e4942, true);
  let offset = 28 + jsonSize;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Blob([result], { type: 'model/gltf-binary' });
}

function dispose(model) {
  model.traverse(node => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      material.map?.dispose();
      material.dispose();
    }
  });
}

export async function makePreview(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xffead2, 0x596977, 2.8));
  const light = new T.DirectionalLight(0xffdbb5, 2);
  light.position.set(3, 5, 4);
  const grid = new T.GridHelper(16, 64, 0x66594e, 0x37312d);
  grid.scale.setScalar(0.3125);
  scene.add(light, grid);
  const camera = new T.PerspectiveCamera(36, 1, 0.02, 30);
  const target = new T.Vector3(0, 1, 0);
  const panOffset = new T.Vector3();
  const loader = new GLTFLoader();
  const clock = new T.Clock();
  const rig = makeRig();
  const pose = P(rig.rig, STAND);
  mkHunterClips(rig.rig);
  const weaponClips = makeWeaponAttacks(rig.rig);
  scene.add(rig.o);

  async function geometryModel(url, retain = false, buffer = null) {
    if (retain && !buffer) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('生成したGLBを読み込めません');
      buffer = await response.arrayBuffer();
    }
    const model = (buffer ? await loader.parseAsync(buffer, '/') : await loader.loadAsync(url)).scene;
    model.updateMatrixWorld(true);
    let mesh;
    model.traverse(node => { if (node.isMesh && !mesh) mesh = node; });
    if (!mesh) throw new Error('GLBにメッシュがありません');
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    return { model, mesh, geo, buffer };
  }

  const stem = '/img/3d/hunter/base';
  const [source, front, back] = await Promise.all([
    geometryModel(stem + '.glb'), loadTex(stem + '_front.webp'), loadTex(stem + '_back.webp'),
  ]);
  fitHunterPart(source.geo, 'base', {}, rig.seg);
  const base = new T.SkinnedMesh(source.geo, projMat(front, back));
  rig.o.add(base);
  base.bind(rig.skel, new T.Matrix4());
  base.frustumCulled = false;
  dispose(source.model);
  const lining = hunterLining({ meshes: [base] }, {
    closed: { parts: { head: { coversFace: true } } },
  });

  const worn = new Map();
  let heldWeapon, weaponMesh, weaponMount, selectWeaponGrip, motionPose, weaponAttack;
  let weaponGear;
  const attackPose = new Float32Array(pose.length);
  let weaponRevision = 0;
  let current, revision = 0, azimuth = 0.25, elevation = 0.05, range = 4.1;
  const pointers = new Map();
  let mode = 'idle', seconds = 0, roaming = false;
  const held = new Set();
  const directions = new Map([
    ['KeyW', 'up'], ['ArrowUp', 'up'], ['KeyS', 'down'], ['ArrowDown', 'down'],
    ['KeyA', 'left'], ['ArrowLeft', 'left'], ['KeyD', 'right'], ['ArrowRight', 'right'],
  ]);
  const resetInput = () => held.clear();
  canvas.addEventListener('keydown', event => {
    if (!roaming || !directions.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
  });
  canvas.addEventListener('keyup', event => held.delete(event.code));
  canvas.addEventListener('blur', resetInput);
  window.addEventListener('blur', resetInput);

  function move(dt) {
    const active = new Set(Array.from(held, key => directions.get(key) || key));
    const forward = Number(active.has('up')) - Number(active.has('down'));
    const right = Number(active.has('right')) - Number(active.has('left'));
    if (!forward && !right) return 'idle';
    const x = -Math.sin(azimuth) * forward + Math.cos(azimuth) * right;
    const z = -Math.cos(azimuth) * forward - Math.sin(azimuth) * right;
    const speed = 3.2 * dt / Math.hypot(x, z);
    rig.o.position.x = T.MathUtils.clamp(rig.o.position.x + x * speed, -6, 6);
    rig.o.position.z = T.MathUtils.clamp(rig.o.position.z + z * speed, -6, 6);
    rig.o.rotation.y = Math.atan2(x, z);
    return 'run';
  }
  const zoom = factor => { range = T.MathUtils.clamp(range * factor, 0.35, 7); };
  function panCamera(dx, dy) {
    const worldPerPixel = 2 * range * Math.tan(T.MathUtils.degToRad(camera.fov) / 2) / canvas.clientHeight;
    const horizontal = -dx * worldPerPixel;
    const vertical = dy * worldPerPixel;
    const sinAzimuth = Math.sin(azimuth), cosAzimuth = Math.cos(azimuth);
    const tilt = vertical * Math.sin(elevation);
    panOffset.x += horizontal * cosAzimuth - tilt * sinAzimuth;
    panOffset.y += vertical * Math.cos(elevation);
    panOffset.z -= horizontal * sinAzimuth + tilt * cosAzimuth;
  }

  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (roaming) canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pan: event.button === 2,
      pick: selectWeaponGrip && event.isPrimary && event.button === 0 });
  });
  canvas.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const next = { ...previous, x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, next);
    const dx = next.x - previous.x, dy = next.y - previous.y;
    if (previous.pick) return;
    if (previous.pan) {
      panCamera(dx, dy);
    } else if (pointers.size === 1) {
      azimuth -= dx * 0.009;
      elevation = T.MathUtils.clamp(elevation + dy * 0.006, -0.6, 0.9);
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find(point => point !== next);
      const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
      const newDistance = Math.hypot(next.x - other.x, next.y - other.y);
      if (oldDistance > 0 && newDistance > 0) zoom(oldDistance / newDistance);
    }
  });
  canvas.addEventListener('pointerup', event => {
    if (pointers.get(event.pointerId)?.pick && selectWeaponGrip) {
      selectWeaponGrip(weaponGripAt(event.clientX, event.clientY));
    }
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, pointer => pointers.delete(pointer.pointerId));
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(event.deltaY * 0.001));
  }, { passive: false });

  function transform(values = defaultTransform, coversFace = false) {
    if (!current) return;
    const { mesh, original, center } = current;
    const pos = mesh.geometry.attributes.position;
    const point = new T.Vector3();
    const offset = new T.Vector3(...values.slice(0, 3));
    const angle = new T.Euler(...values.slice(3, 6).map(T.MathUtils.degToRad));
    const scale = new T.Vector3(...values.slice(6));
    for (let i = 0; i < pos.count; i++) {
      point.fromArray(original, i * 3).sub(center).multiply(scale).applyEuler(angle).add(center).add(offset);
      pos.setXYZ(i, point.x, point.y, point.z);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    current.coversFace = coversFace;
    updateLining();
  }

  function updateLining() {
    canvas.dataset.worn = [...worn.keys()].join(' ');
    lining({
      head: worn.get('head')?.coversFace ? 'closed' : 'none',
      leg: 'none',
      arm: 'none',
    });
  }

  function remove(asset) {
    rig.o.remove(asset.mesh);
    dispose(asset.mesh);
    asset.textures?.forEach(texture => texture.dispose());
    asset.sourceGeometry?.dispose();
  }

  function clear() {
    for (const asset of worn.values()) remove(asset);
    worn.clear();
    current = null;
    updateLining();
  }

  function render() {
    const dt = Math.min(clock.getDelta(), 0.05);
    requestAnimationFrame(render);
    if (!canvas.clientWidth || !canvas.clientHeight || document.hidden) return;
    seconds += dt;
    if (weaponAttack?.ready) {
      if (weaponAttack.motion) {
        if (!weaponAttack.paused && weaponAttack.elapsed >= weaponAttack.motion.duration) stopWeaponAttack();
        else applyWeaponMotion(rig, weaponAttack.motion, weaponAttack.elapsed);
      } else if (!poseWeaponAttack(rig, weaponMount, weaponAttack, weaponAttack.elapsed, attackPose)) {
        stopWeaponAttack();
      }
      if (weaponAttack && !weaponAttack.paused) weaponAttack.elapsed += dt;
    }
    if (!weaponAttack?.ready && motionPose) {
      applyPose(rig, pose);
      for (const [name, angles] of Object.entries(motionPose())) {
        const joint = rig.J[name];
        if (!joint) continue;
        joint.rotation.x += T.MathUtils.degToRad(angles[0]);
        joint.rotation.y += T.MathUtils.degToRad(angles[1]);
        joint.rotation.z += T.MathUtils.degToRad(angles[2]);
      }
    } else if (!weaponAttack?.ready) {
      if (weaponGear && !roaming && (mode === 'ready' || mode === 'attack')) {
        const elapsed = mode === 'ready' ? 0 : seconds;
        if (!poseWeaponAttack(rig, weaponMount, weaponGear, elapsed, attackPose)) {
          seconds = 0;
          poseWeaponAttack(rig, weaponMount, weaponGear, 0, attackPose);
        }
      } else animateRig(rig, roaming ? move(dt) : mode, seconds, dt, pose);
    }
    target.set(rig.o.position.x, 1, rig.o.position.z).add(panOffset);
    camera.position.set(
      target.x + Math.sin(azimuth) * range * Math.cos(elevation),
      target.y + Math.sin(elevation) * range,
      target.z + Math.cos(azimuth) * range * Math.cos(elevation),
    );
    camera.lookAt(target);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const pixelRatio = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(width * pixelRatio) || canvas.height !== Math.floor(height * pixelRatio)) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  }
  render();

  function applyWeaponGrip(weapon, values) {
    weapon.position.fromArray(values);
    weapon.rotation.set(...values.slice(3, 6).map(T.MathUtils.degToRad));
    weapon.scale.fromArray(values, 6);
  }

  function grip(values) {
    if (!heldWeapon) return;
    applyWeaponGrip(heldWeapon, values);
    if (weaponAttack?.sharedBlade) applyWeaponGrip(weaponAttack.offhand.children[0], values);
  }

  function weaponGripAt(x, y) {
    if (!weaponMesh) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x - rect.left) / rect.width * 2 - 1,
      1 - (y - rect.top) / rect.height * 2), camera);
    weaponMesh.updateWorldMatrix(true, false);
    const hit = ray.intersectObject(weaponMesh, false)[0];
    if (!hit) return null;
    const point = weaponMesh.worldToLocal(hit.point.clone());
    const bounds = weaponMesh.geometry.boundingBox;
    const surfaceDepth = (outside, direction) => {
      const origin = weaponMesh.localToWorld(new T.Vector3(point.x, point.y, outside));
      const target = weaponMesh.localToWorld(new T.Vector3(point.x, point.y, outside + direction));
      ray.set(origin, target.sub(origin).normalize());
      const surface = ray.intersectObject(weaponMesh, false)[0];
      return surface && weaponMesh.worldToLocal(surface.point).z;
    };
    const front = surfaceDepth(bounds.max.z + 1, -1);
    const back = surfaceDepth(bounds.min.z - 1, 1);
    if (front != null && back != null) point.z = (front + back) / 2;
    return point.toArray();
  }

  function weaponAnchor(anchor) {
    if (!weaponMesh) return;
    weaponMesh.position.fromArray(anchor || [0, 0, 0]).negate();
    if (weaponAttack?.sharedBlade) weaponAttack.offhand.children[0].children[0].position.copy(weaponMesh.position);
  }

  function clearWeapon() {
    weaponRevision++;
    stopWeaponAttack();
    if (!heldWeapon) return;
    detachOffhand(weaponGear);
    weaponGear = null;
    weaponMount.removeFromParent();
    dispose(weaponMount);
    heldWeapon = weaponMesh = weaponMount = null;
    delete canvas.dataset.weapon;
  }

  function stopWeaponAttack() {
    if (!weaponAttack) return;
    const attack = weaponAttack;
    weaponAttack = null;
    if (attack.motion) rig.body.quaternion.identity();
    if (attack.type === 'bow' && weaponMount) rig.J.handR.add(weaponMount);
    detachOffhand(attack);
    attack.onFinish();
  }

  function detachOffhand(gear) {
    if (!gear?.offhand) return;
    gear.offhand.removeFromParent();
    if (!gear.sharedBlade) dispose(gear.offhand);
  }

  async function makeOffhand({ type, left, shield }, primary) {
    if (type === 'dual') {
      if (!left) return { offhand: primary.clone(), sharedBlade: true };
      const mesh = await loadWeaponMesh(left);
      const fit = new T.Group();
      const settings = left.weaponSettings || {};
      applyWeaponGrip(fit, settings.grip || defaultTransform);
      mesh.position.fromArray(settings.gripAnchor || [0, 0, 0]).negate();
      fit.add(mesh);
      const offhand = makeWeaponMount(fit);
      offhand.scale.copy(primary.scale);
      return { offhand };
    }
    if (shield) {
      const equipment = {};
      setStudioShield(equipment, true);
      equipment.shield.position.set(0, -.06, .01);
      return { offhand: equipment.shield };
    }
    return {};
  }

  async function playWeaponAttack({ type, left, shield, motion, slot, pauseAt }, onFinish) {
    if (!weaponMount) return;
    stopWeaponAttack();
    const attack = {
      type, leftId: left?.id, clip: weaponClips[type], elapsed: pauseAt ?? 0,
      paused: pauseAt !== undefined, onFinish, shield, motion, slot,
    };
    weaponAttack = attack;
    try {
      const gear = await makeOffhand({ type, left, shield }, weaponMount);
      if (weaponAttack !== attack) {
        detachOffhand(gear);
        return;
      }
      Object.assign(attack, gear);
      if (attack.offhand) rig.J.handL.add(attack.offhand);
      if (type === 'bow') rig.J.handL.add(weaponMount);
      attack.ready = true;
    } catch (error) {
      if (weaponAttack !== attack) return;
      stopWeaponAttack();
      throw error;
    }
  }

  async function loadWeaponMesh(job) {
    const { model, mesh, geo } = await geometryModel('/jobs/' + job.id + '/armor.glb?attempt=' + job.attempt);
    const material = mesh.material;
    mesh.material = new T.MeshBasicMaterial();
    dispose(model);
    geo.computeBoundingBox();
    const bounds = geo.boundingBox;
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const axes = ['x', 'y', 'z'];
    const longest = axes.reduce((a, b) => size[a] >= size[b] ? a : b);
    if (!(size[longest] > 0)) {
      dispose(new T.Mesh(geo, material));
      throw new Error('武器の形状を読み込めません');
    }
    center[longest] = bounds.min[longest] + size[longest] * .18;
    geo.translate(-center.x, -center.y, -center.z);
    const scale = WEAPON_PREVIEW_LENGTH / size[longest];
    geo.scale(scale, scale, scale);
    geo.computeBoundingBox();
    return new T.Mesh(geo, material);
  }

  function makeWeaponMount(weapon) {
    const mount = new T.Group();
    mount.position.set(0, -.06, .01);
    // Weapon coordinates map to the hand axes in the same order as combat.
    mount.quaternion.set(.5, .5, .5, .5);
    mount.add(weapon);
    return mount;
  }

  return {
    grip,
    readBlenderMotion(buffer) { return readWeaponMotion(buffer, rig.rig.names); },
    seekWeaponMotion(options, seconds) {
      if (weaponAttack?.paused && weaponAttack.motion === options.motion && weaponAttack.type === options.type &&
          weaponAttack.leftId === options.left?.id && weaponAttack.shield === options.shield) {
        weaponAttack.elapsed = seconds;
        return Promise.resolve();
      }
      return playWeaponAttack({ ...options, pauseAt: seconds }, () => {});
    },
    attackLabel(type) { return ATTACK_LABELS[type]; },
    playWeaponAttack,
    stopWeaponAttack,
    weaponAnchor,
    pickWeaponGrip(callback) { selectWeaponGrip = callback; },
    motionPose(source) {
      motionPose = source;
      if (source) pose.set(P(rig.rig, {
        ...STAND, uArmR: [-Math.PI / 2, 0, 0], fArmR: [0, 0, 0], handR: [0, 0, 0],
      }));
    },
    clearWeapon,
    async loadWeapon(job, values, anchor, equipment = null) {
      const ticket = ++weaponRevision;
      const mesh = await loadWeaponMesh(job);
      if (ticket !== weaponRevision) { dispose(mesh); return; }
      const fit = new T.Group();
      fit.add(mesh);
      const mount = makeWeaponMount(fit);
      applyWeaponGrip(fit, values);
      mesh.position.fromArray(anchor || [0, 0, 0]).negate();
      let gear = null;
      if (equipment) {
        mount.scale.setScalar(WEAPON_TYPES[equipment.type].length / WEAPON_PREVIEW_LENGTH);
        try {
          gear = { ...equipment, ...await makeOffhand(equipment, mount), clip: weaponClips[equipment.type] };
        } catch (error) {
          dispose(mount);
          throw error;
        }
      }
      if (ticket !== weaponRevision) { detachOffhand(gear); dispose(mount); return; }
      clearWeapon();
      heldWeapon = fit;
      weaponMesh = mesh;
      weaponMount = mount;
      weaponGear = gear;
      rig.J[gear?.type === 'bow' ? 'handL' : 'handR'].add(mount);
      if (gear?.offhand) rig.J.handL.add(gear.offhand);
      canvas.dataset.weapon = job.id;
    },
    zoom,
    pose(value) { mode = value; seconds = 0; },
    angle(value) { azimuth = value + rig.o.rotation.y; elevation = 0.05; panOffset.set(0, 0, 0); },
    roam(enabled) {
      roaming = enabled;
      resetInput();
      grid.scale.setScalar(enabled ? 1 : 0.3125);
      if (enabled) canvas.focus({ preventScroll: true });
      else {
        rig.o.position.set(0, 0, 0);
        rig.o.rotation.y = 0;
      }
    },
    direction(key, pressed) {
      if (!roaming) return;
      if (pressed) held.add(key);
      else held.delete(key);
    },
    transform,
    exportFitted() {
      if (!current) throw new Error('出力する防具を選択してください');
      return fittedGLB(current.buffer, current.mesh.geometry);
    },
    clear() { revision++; clear(); delete canvas.dataset.loaded; },
    hasArmor() { return worn.size > 0; },
    removeJob(id, cancelLoad) {
      if (cancelLoad) revision++;
      for (const [part, asset] of worn) {
        if (asset.jobId !== id) continue;
        remove(asset);
        worn.delete(part);
        if (current === asset) {
          current = null;
          delete canvas.dataset.loaded;
        }
      }
      updateLining();
    },
    selectPart(part, id) {
      const asset = worn.get(part);
      if (asset?.jobId !== id) return false;
      current = asset;
      canvas.dataset.loaded = id;
      return true;
    },
    refit(fit) {
      if (!current?.sourceGeometry) return;
      const { mesh, sourceGeometry } = current;
      const geo = sourceGeometry.clone();
      fitHunterPart(geo, current.part, fit, rig.seg);
      geo.computeBoundingBox();
      mesh.geometry.dispose();
      mesh.geometry = geo;
      current.original = geo.attributes.position.array.slice();
      geo.boundingBox.getCenter(current.center);
    },
    async load(job, keepParts, buffer = null) {
      const ticket = ++revision;
      const modelUrl = job.modelUrl || '/jobs/' + job.id + '/armor.glb?attempt=' + job.attempt;
      const asset = await geometryModel(modelUrl, true, buffer);
      const fit = { ...job.fit, sideTexture: Boolean(job.nativeStem && job.fit.sideTexture) };
      const textures = [];
      let material;
      try {
        if (job.nativeStem) {
          const views = fit.sideTexture ? ['front', 'back', 'side'] : ['front', 'back'];
          for (const view of views) textures.push(await loadTex(job.nativeStem + '_' + view + '.webp'));
          material = fit.sideTexture ? threeViewArmorMaterial(...textures, fit.unifiedEyes) : projMat(...textures);
        } else {
          material = asset.mesh.material;
          asset.mesh.material = new T.MeshBasicMaterial();
        }
      } catch (error) {
        asset.geo.dispose();
        dispose(asset.model);
        textures.forEach(texture => texture.dispose());
        throw error;
      }
      dispose(asset.model);
      if (ticket !== revision) {
        asset.geo.dispose();
        material.map?.dispose();
        material.dispose();
        textures.forEach(texture => texture.dispose());
        return;
      }
      if (!keepParts) clear();
      else if (worn.has(job.part)) remove(worn.get(job.part));
      const sourceGeometry = job.nativeStem ? asset.geo.clone() : null;
      fitHunterPart(asset.geo, job.part, fit, rig.seg);
      asset.geo.computeBoundingBox();
      const mesh = new T.SkinnedMesh(asset.geo, material);
      rig.o.add(mesh);
      mesh.bind(rig.skel, new T.Matrix4());
      mesh.frustumCulled = false;
      current = {
        mesh, textures, sourceGeometry, jobId: job.id, part: job.part, buffer: asset.buffer, original: asset.geo.attributes.position.array.slice(),
        center: asset.geo.boundingBox.getCenter(new T.Vector3()),
      };
      worn.set(job.part, current);
      transform(job.transform, job.coversFace);
      canvas.dataset.loaded = job.id;
    },
  };
}
