import { GLTFLoader } from '../loaders/GLTFLoader.js';

const error = () => new Error('StudioのBlenderテンプレートから書き出したモーションGLBを選んでください。');
const MAX_SIZE = 250_000;

export async function readWeaponMotion(buffer, joints) {
  if (buffer.byteLength < 28 || buffer.byteLength > MAX_SIZE) throw error();
  const header = new DataView(buffer);
  const size = header.getUint32(12, true);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== buffer.byteLength || size > buffer.byteLength - 28 ||
      header.getUint32(16, true) !== 0x4e4f534a) throw error();
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, size)));
  } catch {
    throw error();
  }
  if (data?.extras?.kajutouMotion !== 1 || data.animations?.length !== 1 ||
      data.meshes || data.images || data.extensionsRequired ||
      data.buffers?.length !== 1 || data.buffers[0].uri !== undefined) throw error();

  const { animations: [motion] } = await new GLTFLoader().parseAsync(buffer, '');
  const expected = new Set(['motionRoot.position', 'motionRoot.quaternion', ...joints.map(name => name + '.quaternion')]);
  if (!motion || !(motion.duration > 0 && motion.duration <= 10) || motion.tracks.length !== expected.size) throw error();
  const tracks = new Map();
  for (const track of motion.tracks) {
    const components = track.name.endsWith('.position') ? 3 : 4;
    if (!expected.delete(track.name) || track.getValueSize() !== components ||
        track.times.length < 2 || track.times.length > 601 || track.times[0] !== 0 ||
        track.times.some((time, i) => !Number.isFinite(time) || (i > 0 && time <= track.times[i - 1])) ||
        track.values.some(value => !Number.isFinite(value) || Math.abs(value) > 5)) throw error();
    tracks.set(track.name, track.createInterpolant());
  }
  return { name: motion.name, duration: motion.duration, tracks, stride: data.extras.gait?.stride,
    hits: data.extras.hits, grip: data.extras.grip, cycle: data.extras.cycle };
}

export function applyWeaponMotion(character, motion, seconds) {
  const sourceTime = motion.sourceTime ? motion.sourceTime(seconds) : seconds;
  const sample = name => motion.tracks.get(name).evaluate(sourceTime);
  character.pivot.rotation.set(0, 0, 0);
  character.body.position.fromArray(sample('motionRoot.position')).sub(character.pivot.position);
  character.body.quaternion.fromArray(sample('motionRoot.quaternion')).normalize();
  for (const [name, joint] of Object.entries(character.J)) {
    joint.quaternion.fromArray(sample(name + '.quaternion')).normalize();
  }
}
