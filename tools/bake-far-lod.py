"""Build a distant wardrobe GLB from its near GLB: simplify every part, then rebake colour.

blender -b --factory-startup --python-exit-code 1 -P tools/bake-far-lod.py -- near.glb far.glb [budget.json]

The near model keeps many tiny UV islands, so collapsing it directly smears the
texture and tears the silhouette. Here the welded shape is simplified without UVs,
unwrapped once, and the near colours are baked into a single atlas shared by all parts.
Open rims (neck, belt, shoulder, thigh cuts) keep more detail so parts still meet.
budget.json maps a mesh name to its target triangle count.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
SIZE = int(argv[3]) if len(argv) > 3 else 1024
RIM = 'Keep open rims'
BUDGET = dict(head=4200, body=5200, waist=14000, upperArmL=700, upperArmR=700,
              armL=1800, armR=1800, legL=4400, legR=4400)

source, target = Path(argv[0]).resolve(), Path(argv[1]).resolve()
if source == target:
    raise ValueError('入力と出力は別のファイルにしてください')
budget = BUDGET | (json.loads(Path(argv[2]).read_text('utf8')) if len(argv) > 2 else {})

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
high = sorted((o for o in bpy.context.scene.objects if o.type == 'MESH'), key=lambda o: o.name)
scene, layer = bpy.context.scene, bpy.context.view_layer


def choose(active, *others):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (active, *others):
        o.select_set(True)
    layer.objects.active = active


def triangles(mesh):
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


# Evenly spread view directions (Fibonacci sphere).
VIEWS = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - h * h), math.sin(i * 2.39996) * math.sqrt(1 - h * h), h))
         for i in range(160) for h in [1 - (2 * i + 1) / 160]]


def drop_inner_walls(bm):
    # Generated shapes contain membranes inside the solid. They are never seen and
    # their three-way edges stop the simplifier. Each part is tested on its own,
    # so surfaces covered by another part stay available when that part is removed.
    tree = BVHTree.FromBMesh(bm)
    hidden = set()
    for f in bm.faces:
        points = [f.calc_center_median()] + [f.calc_center_median().lerp(v.co, .8) for v in f.verts]
        if not any(tree.ray_cast(p + d * .00005, d)[0] is None for p in points for d in VIEWS):
            hidden.add(f)
    # A few hidden faces at the bottom of a crease are part of the skin. Removing them
    # would leave pinholes, so only membranes go: large ones, or ones hanging off the skin.
    walls = []
    while hidden:
        stack, sheet = [hidden.pop()], []
        while stack:
            f = stack.pop()
            sheet.append(f)
            for e in f.edges:
                for other in e.link_faces:
                    if other in hidden:
                        hidden.remove(other)
                        stack.append(other)
        if len(sheet) > 40 or any(len(e.link_faces) > 2 for f in sheet for e in f.edges):
            walls += sheet
    bmesh.ops.delete(bm, geom=walls, context='FACES')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=6)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])


def simplify(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00002)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.00001)
    drop_inner_walls(bm)
    # Specks smaller than 1 cm cannot be seen from eight metres away.
    todo, specks = set(bm.faces), []
    while todo:
        stack, island = [todo.pop()], []
        while stack:
            f = stack.pop()
            island.append(f)
            for e in f.edges:
                for other in e.link_faces:
                    if other in todo:
                        todo.remove(other)
                        stack.append(other)
        points = [v.co for f in island for v in f.verts]
        if max(max(p[i] for p in points) - min(p[i] for p in points) for i in range(3)) < .01:
            specks += island
    if len(specks) < len(bm.faces):
        bmesh.ops.delete(bm, geom=specks, context='FACES')
    # Detach what still meets in a three-way edge. Do this after removing specks:
    # a detached patch of skin is small too, and deleting it would open a hole.
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) > 2])
    bm.verts.index_update()
    rim = [v.index for v in bm.verts if v.is_boundary]
    bm.to_mesh(o.data)
    bm.free()
    o.vertex_groups.new(name=RIM).add(rim, 1.0, 'REPLACE')
    goal = budget.get(o.name.removesuffix('_far'), 2000)
    for _ in range(4):
        count = triangles(o.data)
        if count <= goal * 1.03:
            break
        mod = o.modifiers.new('LOD', 'DECIMATE')
        mod.ratio = goal / count
        mod.vertex_group = RIM
        mod.invert_vertex_group = True
        mod.vertex_group_factor = 4
        choose(o)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.vertex_groups.clear()
    # Join the detached joints again so the unwrap gets large connected islands.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00002)
    bm.to_mesh(o.data)
    bm.free()


low = []
for o in high:
    copy = o.copy()
    copy.data = o.data.copy()
    copy.name = o.name + '_far'
    scene.collection.objects.link(copy)
    simplify(copy)
    while copy.data.uv_layers:
        copy.data.uv_layers.remove(copy.data.uv_layers[0])
    copy.data.uv_layers.new(name='UVMap')
    low.append(copy)

# One atlas for the whole set keeps the single draw call per set.
choose(*low)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0, area_weight=0)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', margin_method='FRACTION', margin=.0008, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')
for o in low:
    choose(o)
    bpy.ops.object.shade_smooth()



def pixels(picture):
    w, h = picture.size
    data = np.empty(w * h * 4, np.float32)
    picture.pixels.foreach_get(data)
    return data.reshape(h, w, 4)[:, :, :3]


def painter(o):
    """Return the colour of the near surface closest to a point, preferring the same side."""
    mesh = o.data
    mesh.calc_loop_triangles()
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    tris = [t.vertices[:] for t in mesh.loop_triangles]
    corners = [uv[list(t.loops)] for t in mesh.loop_triangles]
    points = [v.co.copy() for v in mesh.vertices]
    tree = BVHTree.FromPolygons(points, tris)
    texture = next(n for n in mesh.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    texture = pixels(texture)
    h, w = texture.shape[:2]

    def colour(p, normal):
        hit, n, index, _ = tree.find_nearest(p)
        if n.dot(normal) < 0:
            other = tree.find_nearest(p + normal * .006)
            if other[1].dot(normal) > 0 and (other[0] - p).length < .02:
                hit, n, index, _ = other
        a, b, c = (points[i] for i in tris[index])
        u, v, q = b - a, c - a, hit - a
        uu, uv_, vv, qu, qv = u.dot(u), u.dot(v), v.dot(v), q.dot(u), q.dot(v)
        det = uu * vv - uv_ * uv_
        s, t = ((vv * qu - uv_ * qv) / det, (uu * qv - uv_ * qu) / det) if det > 1e-18 else (0, 0)
        x, y = corners[index][0] * (1 - s - t) + corners[index][1] * s + corners[index][2] * t
        return texture[min(h - 1, max(0, int(y % 1 * h))), min(w - 1, max(0, int(x % 1 * w)))]
    return colour


def paint(o, colour, canvas, done):
    size = len(canvas)
    mesh = o.data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active.data
    for tri in mesh.loop_triangles:
        a, b, c = (np.array(uv[i].uv) * size - .5 for i in tri.loops)
        p = [mesh.vertices[i].co for i in tri.vertices]
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9:
            continue
        low_, high_ = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
        x0, y0 = np.maximum(0, np.floor(low_)).astype(int)
        x1, y1 = np.minimum(size - 1, np.ceil(high_)).astype(int)
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        s = ((xs - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (ys - a[1])) / det
        t = ((b[0] - a[0]) * (ys - a[1]) - (xs - a[0]) * (b[1] - a[1])) / det
        inside = (s > -.01) & (t > -.01) & (s + t < 1.01) & ~done[y0:y1 + 1, x0:x1 + 1]
        for x, y, i, j in zip(xs[inside], ys[inside], s[inside], t[inside]):
            canvas[y, x] = colour(p[0] + (p[1] - p[0]) * float(i) + (p[2] - p[0]) * float(j), tri.normal)
            done[y, x] = True


def spread(canvas, done, steps):
    # Fill the gutter between islands so mip levels never pick up the background.
    for _ in range(steps):
        total, count = np.zeros_like(canvas), np.zeros(done.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            near = np.roll(done, (dy, dx), (0, 1))
            total += np.roll(canvas, (dy, dx), (0, 1)) * near[..., None]
            count += near
        new = ~done & (count > 0)
        canvas[new] = total[new] / count[new][:, None]
        done |= new


big = SIZE * 2
canvas, done = np.zeros((big, big, 3), np.float32), np.zeros((big, big), bool)
for o, copy in zip(high, low):
    paint(copy, painter(o), canvas, done)
covered = done.mean()
spread(canvas, done, 16)
canvas[~done] = canvas[done].mean(axis=0)
small = canvas.reshape(SIZE, 2, SIZE, 2, 3).mean(axis=(1, 3))
image = bpy.data.images.new('far', SIZE, SIZE, alpha=False)
image.pixels.foreach_set(np.dstack([small, np.ones((SIZE, SIZE), np.float32)]).astype(np.float32).ravel())
image.pack()

baked = bpy.data.materials.new('far')
baked.use_nodes = True
nodes, links = baked.node_tree.nodes, baked.node_tree.links
surface = nodes['Principled BSDF']
texture = nodes.new('ShaderNodeTexImage')
texture.image = image
before = next(n for n in high[0].data.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
for name in ('Roughness', 'Metallic'):
    surface.inputs[name].default_value = before.inputs[name].default_value
for copy in low:
    copy.data.materials.clear()
    copy.data.materials.append(baked)
links.new(texture.outputs['Color'], surface.inputs['Base Color'])

edges = {o.name: {(axis, pick): pick(v.co[axis] for v in o.data.vertices)
                  for axis in range(3) for pick in (min, max)} for o in high}
total = 0
for o, copy in zip(high, low):
    name = o.name
    before = triangles(o.data)
    o.data.name = name + '_near'
    bpy.data.objects.remove(o)
    copy.name = copy.data.name = name
    # A part that lost a tip or a rim no longer fills the box of its near version.
    for axis in range(3):
        for pick in (min, max):
            gap = abs(pick(v.co[axis] for v in copy.data.vertices) - edges[name][axis, pick])
            if gap > .02:
                raise ValueError(f'{name}: 近距離版と端が {gap:.3f} ずれています。面数の目標を増やしてください')
    count = triangles(copy.data)
    total += count
    print(f'{name}: {before} -> {count}')
choose(*low)
target.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                          export_image_format='JPEG', export_jpeg_quality=90, export_yup=True)
print('total', total, target.name, f'atlas {covered:.0%}')
