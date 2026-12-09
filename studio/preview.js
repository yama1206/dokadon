import * as T from 'three';
import { GLTFLoader } from '/lib/jsm/loaders/GLTFLoader.js';
import { makeRig, mkHunterClips, animateRig, applyPose, fitHunterPart, loadTex, projMat, hunterLining, P, STAND } from '/game-rig.js';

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
  scene.add(light, new T.GridHelper(5, 20, 0x66594e, 0x37312d));
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 30);
  const target = new T.Vector3(0, 1, 0);
  const loader = new GLTFLoader();
  const clock = new T.Clock();
  const rig = makeRig();
  const pose = P(rig.rig, STAND);
  mkHunterClips(rig.rig);
  scene.add(rig.o);

  async function geometryModel(url, retain = false) {
    let buffer;
    if (retain) {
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
    legs: { parts: { legL: { liningHeight: 0.78 } } },
    arms: { parts: {} },
    sleeves: { parts: { upperArmL: {}, upperArmR: {} } },
  });

  const worn = new Map();
  let current, revision = 0, azimuth = 0.25, elevation = 0.05, range = 4.1;
  let drag, mode = 'idle', seconds = 0;
  let heldWeapon, motionPose, weaponRevision = 0;
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    drag = [event.clientX, event.clientY];
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    azimuth -= (event.clientX - drag[0]) * 0.009;
    elevation = T.MathUtils.clamp(elevation + (event.clientY - drag[1]) * 0.006, -0.6, 0.9);
    drag = [event.clientX, event.clientY];
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, () => { drag = null; });
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    range = T.MathUtils.clamp(range * Math.exp(event.deltaY * 0.001), 1.6, 7);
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
    const sleeves = worn.has('upperArmL') && worn.has('upperArmR');
    const arms = worn.has('armL') && worn.has('armR');
    const legs = worn.has('legL') && worn.has('legR');
    lining({
      head: worn.get('head')?.coversFace ? 'closed' : 'none',
      leg: legs ? 'legs' : 'none',
      arm: sleeves ? 'sleeves' : arms ? 'arms' : 'none',
    });
  }

  function remove(asset) {
    rig.o.remove(asset.mesh);
    dispose(asset.mesh);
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
    if (motionPose) {
      applyPose(rig, pose);
      for (const [name, angles] of Object.entries(motionPose())) {
        const joint = rig.J[name];
        if (!joint) continue;
        joint.rotation.x += T.MathUtils.degToRad(angles[0]);
        joint.rotation.y += T.MathUtils.degToRad(angles[1]);
        joint.rotation.z += T.MathUtils.degToRad(angles[2]);
      }
    } else animateRig(rig, mode, seconds, dt, pose);
    camera.position.set(
      Math.sin(azimuth) * range * Math.cos(elevation),
      target.y + Math.sin(elevation) * range,
      Math.cos(azimuth) * range * Math.cos(elevation),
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

  function grip(values) {
    if (!heldWeapon) return;
    heldWeapon.position.fromArray(values);
    heldWeapon.rotation.set(...values.slice(3, 6).map(T.MathUtils.degToRad));
    heldWeapon.scale.fromArray(values, 6);
  }

  function clearWeapon() {
    weaponRevision++;
    if (!heldWeapon) return;
    heldWeapon.removeFromParent();
    dispose(heldWeapon);
    heldWeapon = null;
    delete canvas.dataset.weapon;
  }

  return {
    grip,
    motionPose(source) {
      motionPose = source;
      if (source) pose.set(P(rig.rig, STAND));
    },
    clearWeapon,
    async loadWeapon(job, values) {
      const ticket = ++weaponRevision;
      const { model, mesh, geo } = await geometryModel('/jobs/' + job.id + '/armor.glb?attempt=' + job.attempt);
      const material = mesh.material;
      mesh.material = new T.MeshBasicMaterial();
      dispose(model);
      if (ticket !== weaponRevision) {
        dispose(new T.Mesh(geo, material));
        return;
      }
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
      const scale = .92 / size[longest];
      geo.scale(scale, scale, scale);
      clearWeapon();
      heldWeapon = new T.Mesh(geo, material);
      rig.J.handR.add(heldWeapon);
      grip(values);
      canvas.dataset.weapon = job.id;
    },
    zoom(value) { range = Math.min(9, Math.max(1.2, range * value)); },
    pose(value) { mode = value; seconds = 0; },
    angle(value) { azimuth = value; elevation = 0.05; },
    transform,
    exportFitted() {
      if (!current) throw new Error('出力する防具を選択してください');
      return fittedGLB(current.buffer, current.mesh.geometry);
    },
    clear() { revision++; clear(); delete canvas.dataset.loaded; },
    async load(job, keepParts) {
      const ticket = ++revision;
      const asset = await geometryModel('/jobs/' + job.id + '/armor.glb?attempt=' + job.attempt, true);
      if (ticket !== revision) { asset.geo.dispose(); dispose(asset.model); return; }
      if (!keepParts) clear();
      else if (worn.has(job.part)) remove(worn.get(job.part));
      const fit = { ...job.fit, sideTexture: false };
      fitHunterPart(asset.geo, job.part, fit, rig.seg);
      asset.geo.computeBoundingBox();
      const material = asset.mesh.material;
      asset.mesh.material = new T.MeshBasicMaterial();
      dispose(asset.model);
      const mesh = new T.SkinnedMesh(asset.geo, material);
      rig.o.add(mesh);
      mesh.bind(rig.skel, new T.Matrix4());
      mesh.frustumCulled = false;
      current = {
        mesh, part: job.part, buffer: asset.buffer, original: asset.geo.attributes.position.array.slice(),
        center: asset.geo.boundingBox.getCenter(new T.Vector3()),
      };
      worn.set(job.part, current);
      transform(job.transform, job.coversFace);
      canvas.dataset.loaded = job.id;
    },
  };
}
