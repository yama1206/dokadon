import * as THREE from 'three';

// The Studio mesh is normalized to a height of 1.45 before this cut.
export const hinge = new THREE.Vector3(0, .60, 1.91);
const mouthY = z => hinge.y - (z - hinge.z)*.095;

function clip(polygon, distance) {
  const output = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i+1)%polygon.length];
    const da = distance(a), db = distance(b);
    if (da >= 0) output.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da/(da-db);
      output.push(a.map((value,j) => value + (b[j]-value)*t));
    }
  }
  return output;
}

function triangulate(polygon, triangles) {
  for (let i = 1; i < polygon.length-1; i++) triangles.push(polygon[0], polygon[i], polygon[i+1]);
}

function geometryFrom(vertices, layout) {
  const result = new THREE.BufferGeometry();
  for (const [name,size,offset] of layout) {
    result.setAttribute(name, new THREE.Float32BufferAttribute(
      vertices.flatMap(vertex => vertex.slice(offset,offset+size)), size));
  }
  result.normalizeNormals();
  return result;
}

function mouthInterior(rim) {
  const points = rim.map(([x,,z]) => [x,z]).sort((a,b) => a[0]-b[0] || a[1]-b[1]);
  const area = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function edge(points) {
    const result = [];
    for (const point of points) {
      while (result.length >= 2 && area(result.at(-2),result.at(-1),point) <= 0) result.pop();
      result.push(point);
    }
    return result.slice(0,-1);
  }
  const hull = [...edge(points), ...edge(points.reverse())];
  const faces = [];
  triangulate(hull.map(([x,z]) => [x,mouthY(z),z]), faces);
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(faces.flat(),3));
  mesh.computeVertexNormals();
  return mesh;
}

function toothPositions(rim) {
  const teeth = [];
  for (const z of [2.10,2.22,2.34,2.46,2.58,2.69]) {
    const nearby = rim.filter(vertex => Math.abs(vertex[2]-z)<.065);
    for (const side of [-1,1]) {
      const edge = Math.max(0,...nearby.map(vertex => side*vertex[0]));
      if (edge>.07) teeth.push([side*(edge-.047),mouthY(z),z]);
    }
  }
  return teeth;
}

export function separateCrocJaw(geometry) {
  const layout = [];
  let offset = 0;
  for (const name of ['position','normal','uv','uv1','color']) {
    const attribute = geometry.getAttribute(name);
    if (!attribute) continue;
    layout.push([name,attribute.itemSize,offset]);
    offset += attribute.itemSize;
  }
  const vertices = Array.from({length:geometry.attributes.position.count}, (_, i) =>
    layout.flatMap(([name,size]) => Array.from({length:size}, (_,j) => geometry.attributes[name].getComponent(i,j))));
  const fixed = [], movable = [];
  const indices = geometry.index?.array ?? vertices.map((_,i) => i);
  for (let i = 0; i < indices.length; i += 3) {
    const face = [vertices[indices[i]], vertices[indices[i+1]], vertices[indices[i+2]]];
    const front = clip(face, ([,,z]) => z-hinge.z);
    triangulate(clip(face, ([,,z]) => hinge.z-z),fixed);
    triangulate(clip(front, ([,y,z]) => y-mouthY(z)),fixed);
    triangulate(clip(front, ([,y,z]) => mouthY(z)-y),movable);
  }
  const rim = movable.filter(([,y,z]) => Math.abs(y-mouthY(z)) < 1e-5);
  return {upper:geometryFrom(fixed,layout), lower:geometryFrom(movable,layout),
    inside:mouthInterior(rim), teeth:toothPositions(rim)};
}
