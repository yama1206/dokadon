import fs from 'node:fs';
import * as T from '../../lib/three.module.min.js';

// Read the exact runtime rig source from stdin (see README).
const three = new URL('../../lib/three.module.min.js', import.meta.url).href;
const source = fs.readFileSync(0, 'utf8').replace("'three'", JSON.stringify(three));
const { makeRig, mkHunterClips, fitHunterPart, previewWeaponAttack } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);
const rig = makeRig();
mkHunterClips(rig.rig);
const names = rig.rig.names;
const nodes = [
  { name: 'motionRoot', parent: null, object: rig.body },
  ...names.map(name => ({
    name, parent: rig.J[name].parent === rig.body ? 'motionRoot' : rig.J[name].parent.name,
    object: rig.J[name],
  })),
];
rig.o.updateMatrixWorld(true);
const bind = nodes.map(({ name, parent, object }) => ({ name, parent, matrix: object.matrixWorld.toArray() }));

const raw = fs.readFileSync(new URL('../../img/3d/hunter/base.glb', import.meta.url));
const jsonSize = raw.readUInt32LE(12), binaryStart = 28 + jsonSize;
const model = JSON.parse(raw.toString('utf8', 20, 20 + jsonSize));
const primitive = model.meshes[0].primitives[0];
function accessor(index, stride) {
  const declaration = model.accessors[index];
  const view = model.bufferViews[declaration.bufferView];
  const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[declaration.componentType];
  const array = new Type(raw.buffer, raw.byteOffset + binaryStart + (view.byteOffset || 0) +
    (declaration.byteOffset || 0), declaration.count * stride);
  return new T.BufferAttribute(array.slice(), stride);
}
const geometry = new T.BufferGeometry();
geometry.setAttribute('position', accessor(primitive.attributes.POSITION, 3));
if (primitive.indices !== undefined) geometry.setIndex(accessor(primitive.indices, 1));
fitHunterPart(geometry, 'base', {}, rig.seg);

const mount = new T.Group();
mount.position.set(0, -.06, .01);
mount.quaternion.set(.5, .5, .5, .5);
rig.J.handR.add(mount);
const fps = 30;
const pose = new Float32Array(names.length * 3 + 3);
const frames = [];
for (let i = 0; previewWeaponAttack(rig, mount, i / fps, pose); i++) {
  rig.o.updateMatrixWorld(true);
  frames.push(nodes.map(({ object }) => object.matrixWorld.toArray()));
}
fs.writeFileSync(process.argv[2], JSON.stringify({
  bind, fps, frames, indices: geometry.index ? [...geometry.index.array] : null,
  position: [...geometry.attributes.position.array], joints: [...geometry.attributes.skinIndex.array],
  weights: [...geometry.attributes.skinWeight.array],
}));
