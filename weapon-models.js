import * as T from 'three';

const profiles = {
  bull_gs: {shape:'blade', length:1.73, width:.23, horn:0xd0a46d, metal:0x674641, leather:0x663526},
  bull_hammer: {shape:'hammer', horn:0xc89b65, metal:0x694344, leather:0x663526},
  bull_bow: {shape:'bow', horn:0xe2b87c, metal:0x694344, leather:0x663526},
  boar_sword: {shape:'blade', length:1.07, width:.14, horn:0xffdfac, metal:0x604448, leather:0x453127},
  boar_hammer: {shape:'hammer', horn:0xffdcad, metal:0x59444b, leather:0x453127},
  bw_rhino_tachi: {shape:'blade', length:1.48, width:.108, horn:0xaebac6, metal:0x404c60, leather:0x292c37},
  bw_rhino_shuriken: {shape:'star', horn:0xbdc9d4, metal:0x404c60, leather:0x292c37},
};

// The grip is at the origin, with the blade or shaft extending along +Z.
export function buildStageOneWeapon(id, primaryMaterial, gradientMap) {
  const spec = profiles[id];
  if (!spec) return null;
  const model = new T.Group();
  model.name = id;
  const material = color => new T.MeshToonMaterial({color, gradientMap});
  const metal = material(spec.metal);
  const leather = material(spec.leather);
  const binding = material(new T.Color(spec.leather).lerp(new T.Color(spec.horn), .30));
  const edge = material(new T.Color(spec.horn).lerp(new T.Color(0xffffff), .32));
  primaryMaterial.color.setHex(spec.horn);

  function mesh(geometry, surface, position = [0, 0, 0], parent = model) {
    const part = new T.Mesh(geometry, surface);
    part.position.set(...position);
    part.castShadow = true;
    parent.add(part);
    return part;
  }

  function rod(start, end, radiusStart, radiusEnd, surface, sides = 10) {
    const a = new T.Vector3(...start), b = new T.Vector3(...end);
    const direction = b.clone().sub(a);
    const part = mesh(new T.CylinderGeometry(radiusEnd, radiusStart, direction.length(), sides),
      surface, a.clone().lerp(b, .5).toArray());
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    return part;
  }

  function plate(points, thickness, bevel, surface, parent = model) {
    const outline = new T.Shape(points.map(([y, z]) => new T.Vector2(y, z)));
    const geometry = new T.ExtrudeGeometry(outline, {
      depth:thickness, bevelEnabled:true, bevelSize:bevel, bevelThickness:bevel, bevelSegments:2,
    });
    geometry.translate(0, 0, -thickness / 2);
    geometry.applyMatrix4(new T.Matrix4().makeBasis(
      new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0)));
    return mesh(geometry, surface, undefined, parent);
  }

  function grip(length, radius) {
    rod([0, 0, -length], [0, 0, .09], radius, radius, leather);
    for (let z = -length + .034; z < .06; z += .034) {
      mesh(new T.TorusGeometry(radius, .006, 5, 12), binding, [0, 0, z]).rotation.y = .14;
    }
    rod([0, 0, -length - .04], [0, 0, -length + .014], radius * 1.16, radius * 1.28, metal, 8);
  }

  if (spec.shape === 'blade') {
    const {length, width} = spec;
    const boar = id === 'boar_sword', rhino = id === 'bw_rhino_tachi';
    const tip = rhino ? .105 : boar ? .078 : -.024;
    grip(id === 'bull_gs' ? .34 : .24, .029);
    plate([[-width*.88,.04],[-width*.76,.14],[width*.80,.16],[width,.06],[0,.03]],
      .061, .009, metal);
    plate([[-width*.43,.11],[-width*.73,length*.57],[tip-.055,length*.88],
      [tip,length],[tip+width*.62,length*.83],[width*.88,length*.48],[width*.46,.12]],
      .033, .019, edge);
    plate([[-width*.17,.13],[-width*.39,length*.57],[tip,length*.96],
      [tip+width*.42,length*.80],[width*.65,length*.47],[width*.33,.13]],
      .064, .009, primaryMaterial);
    for (let i = 0; i < 3; i++) {
      const z = .20 + i*.105;
      rod([-.046,width*.24,z], [.046,width*.24,z], .013, .013, metal, 8);
    }
  } else if (spec.shape === 'hammer') {
    const boar = id === 'boar_hammer';
    grip(.21, .038);
    rod([0,0,.08], [0,0,1.02], .04, .055, leather, 8);
    for (const z of [.23,.74,.85]) rod([0,0,z], [0,0,z+.045], .056, .059, metal, 8);
    rod([0,-.28,1.03], [0,.28,1.03], .15, .15, metal, 8);
    for (const sign of [-1,1]) {
      rod([0,sign*.20,1.03], [0,sign*.32,1.03], .16, .185, primaryMaterial, 8);
      rod([0,sign*.32,1.03], [0,sign*.36,1.03], .185, .151, edge, 8);
      plate([[sign*.03,.94],[sign*.22,.84],[sign*(boar?.36:.31),boar?.63:.73],
        [sign*.32,.90],[sign*.19,1.03]], .10, .012, primaryMaterial);
    }
    rod([-.17,0,1.03], [.17,0,1.03], .059, .059, binding, 8);
  } else if (spec.shape === 'bow') {
    rod([0,-.11,-.025], [0,.11,-.025], .041, .041, leather);
    for (const sign of [-1,1]) {
      const points = [[0,0,-.025],[0,sign*.18,-.055],[0,sign*.36,-.014],
        [0,sign*.56,.12],[0,sign*.66,.27],[0,sign*.72,.30]];
      const radii = [.045,.063,.053,.038,.019,.008];
      for (let i = 1; i < points.length; i++) {
        rod(points[i-1], points[i], radii[i-1], radii[i], i === 1 ? metal : primaryMaterial);
        if (i < points.length-1) mesh(new T.SphereGeometry(radii[i], 10, 8),
          i === 1 ? metal : primaryMaterial, points[i]);
      }
      rod([0,sign*.23,-.050], [0,sign*.29,-.037], .063, .060, binding);
    }
    rod([0,-.708,.30], [0,.708,.30], .004, .004, edge, 6);
  } else {
    const center = new T.Group();
    center.position.z = .17;
    model.add(center);
    for (let i = 0; i < 4; i++) {
      const arm = new T.Group();
      arm.rotation.x = i * Math.PI / 2;
      center.add(arm);
      plate([[-.047,.036],[-.064,.105],[.025,.225],[.094,.13],[.053,.043]],
        .025, .01, edge, arm);
      plate([[-.027,.039],[-.036,.105],[.028,.19],[.064,.115],[.035,.039]],
        .037, .007, primaryMaterial, arm);
    }
    const hub = mesh(new T.TorusGeometry(.047,.013,8,16), metal, undefined, center);
    hub.rotation.y = Math.PI / 2;
  }
  return model;
}
