import * as T from 'three';

export const MEADOW_LIMIT = 106;
export const MEADOW_HUNT_LIMIT = 51;

export function meadowRegion(x, z) {
  if (Math.hypot(x, z) < 43) return '中央の狩り場';
  if (z < -54 && Math.abs(x) < 24) return '南の野営地';
  if (x > 36) return '東の岩棚';
  if (x < -36) return '西の林';
  return z > 0 ? '北の見晴らし丘' : '草原の外周路';
}

const smooth = T.MathUtils.smoothstep;

export function meadowHeight(x, z) {
  const radius = Math.hypot(x, z);
  const angle = Math.atan2(x, z);
  const hills = 8 + 5 * Math.sin(angle * 3 + .7) + 2 * Math.cos(angle * 5);
  return smooth(radius, 55, 93) * hills * (1 - smooth(radius, 108, 180));
}

function soilAt(x, z) {
  const clearing = 1 - smooth(Math.hypot(x / 24, (z - 7) / 21), .75, 1.15);
  const pathX = 4 * Math.sin((z + 22) * .09);
  const path = (1 - smooth(Math.abs(x - pathX), 1.2, 3.6)) * (1 - smooth(z, -1, 13));
  const angle = Math.atan2(x, z);
  const radius = Math.hypot(x, z);
  const loop = 1 - smooth(Math.abs(radius - (72 + 6 * Math.cos(angle * 3))), 1.3, 4.8);
  const north = (1 - smooth(Math.abs(x + 4 * Math.sin(z * .11)), 1, 3.8)) * smooth(z, 17, 36) * (1 - smooth(z, 92, 101));
  const camp = 1 - smooth(Math.hypot(x, (z + 72) * .8), 5, 12);
  return Math.max(clearing, path * smooth(z, -85, -72), loop, north, camp);
}

export function buildMeadow(scene, gradientMap) {
  // 固定の配置で、協力プレイでも同じ景観を表示する。
  let seed = 15291;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const range = (a, b) => a + (b - a) * random();
  const material = color => new T.MeshToonMaterial({color, gradientMap});
  const geometry = new T.PlaneGeometry(480, 480, 240, 240).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];
  const grass = new T.Color(0x73934b);
  const soil = new T.Color(0xb19466);
  const stone = new T.Color(0x898274);
  const color = new T.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const y = meadowHeight(x, z);
    positions.setY(i, y);
    const variation = Math.sin(x * .41 + Math.cos(z * .2)) * Math.cos(z * .37);
    color.copy(grass).lerp(soil, soilAt(x, z))
      .lerp(stone, smooth(y + variation, 8, 13))
      .multiplyScalar(.92 + .07 * variation + .11 * random());
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new T.Mesh(geometry, new T.MeshToonMaterial({vertexColors: true, gradientMap}));
  ground.receiveShadow = true;
  scene.add(ground);
  const distantGround = new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), material(0x73934b));
  distantGround.position.y = -.06;
  scene.add(distantGround);

  const tuft = new T.ConeGeometry(.075, .48, 3).translate(0, .24, 0);
  const grassMesh = new T.InstancedMesh(tuft, material(0xffffff), 5400);
  const dummy = new T.Object3D();
  const foliage = [0x668a3b, 0x799b48, 0x8baa53, 0xa6ad62].map(value => new T.Color(value));
  let count = 0;
  for (let i = 0; i < grassMesh.count; i++) {
    const x = range(-90, 90), z = range(-90, 90);
    if (random() < soilAt(x, z) || random() < .25 + .2 * Math.sin(x * .23 + z * .32)) continue;
    dummy.position.set(x, meadowHeight(x, z), z);
    dummy.rotation.set(range(-.26, .26), range(0, Math.PI * 2), range(-.26, .26));
    dummy.scale.setScalar(range(.55, 1.45));
    dummy.updateMatrix();
    grassMesh.setMatrixAt(count, dummy.matrix);
    grassMesh.setColorAt(count++, foliage[i % foliage.length]);
  }
  grassMesh.count = count;
  scene.add(grassMesh);

  const obstacles = [];
  const rock = new T.DodecahedronGeometry(1, 0);
  const rockMaterial = material(0x8a8679);
  for (const [x, z, size] of [[-46, 39, 4], [46, 32, 5], [26, 56, 6], [-31, -53, 3], [47, -35, 4]]) {
    for (let i = 0; i < 7; i++) {
      const px = x + range(-6, 6), pz = z + range(-6, 6);
      const scale = size * range(.3, 1);
      if (Math.hypot(px, pz) - scale * 1.2 < 48) continue;
      const mesh = new T.Mesh(rock, rockMaterial);
      mesh.position.set(px, meadowHeight(px, pz) + scale * .24, pz);
      mesh.scale.set(scale, scale * range(.5, 1.12), scale * range(.6, 1));
      mesh.rotation.set(range(-.3, .3), range(0, Math.PI * 2), range(-.3, .3));
      obstacles.push({x: px, z: pz, radius: scale * .78});
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }

  const campY = meadowHeight(11, -72);
  const tent = new T.Mesh(new T.CylinderGeometry(0, 3.1, 3.4, 4), material(0xb67745));
  tent.position.set(11, campY + 1.55, -72);
  tent.rotation.y = Math.PI / 4;
  tent.castShadow = true;
  scene.add(tent);
  obstacles.push({x: 11, z: -72, radius: 2.2});

  const trunk = new T.CylinderGeometry(.13, .31, 4.8, 7).translate(0, 2.4, 0);
  const crown = new T.IcosahedronGeometry(1, 1);
  const bark = material(0x70513a);
  const leaves = material(0x567641);
  for (const [x, z] of [[-65, -25], [60, -45], [-60, 60], [36, 77], [4, 99]]) {
    for (let i = 0; i < 9; i++) {
      const px = x + range(-13, 13), pz = z + range(-13, 13);
      if (Math.hypot(px, pz) < 57 || soilAt(px, pz) > .15) continue;
      const tree = new T.Mesh(trunk, bark);
      const s = range(.8, 1.4);
      tree.position.set(px, meadowHeight(px, pz) - .12, pz);
      tree.scale.setScalar(s);
      tree.castShadow = true;
      obstacles.push({x: px, z: pz, radius: .28 * s});
      for (const [dx, dy, dz] of [[0, 5, 0], [-1.1, 4.2, .6], [1.3, 4.4, -.5]]) {
        const branch = new T.Mesh(crown, leaves);
        branch.position.set(dx, dy, dz);
        branch.scale.set(1.9, 1.55, 1.7);
        branch.castShadow = true;
        tree.add(branch);
      }
      scene.add(tree);
    }
  }
  return obstacles;
}
