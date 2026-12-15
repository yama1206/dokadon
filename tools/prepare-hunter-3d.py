"""Run with Blender background mode. Supply input directory and output directory after --."""
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from itertools import product

def prune_hidden(mesh):
    # Only for the distant variant. Test each independent part from 26 directions.
    # Keep a ring around visible surfaces and every open seam.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    tree=BVHTree.FromBMesh(bm)
    directions=[Vector(v).normalized() for v in product([-1,0,1],repeat=3) if any(v)]
    visible=set()
    for f in bm.faces:
        center=f.calc_center_median()
        if any(e.is_boundary for e in f.edges) or any(
            tree.ray_cast(center+d*.00001,d)[0] is None for d in directions):
            visible.add(f)
    keep={other for f in visible for v in f.verts for other in v.link_faces}
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f not in keep],context='FACES')
    bm.to_mesh(mesh)
    bm.free()


src,out=map(Path,sys.argv[sys.argv.index('--')+1:])
out.mkdir(exist_ok=True,parents=True)
for source in sorted(src.glob('*.glb')):
    filename=source.stem
    if filename.endswith(('_open','_check','_full')) and filename!='female_full':
        continue
    key='rabbit' if filename=='female_full' else filename
    for level,ratio in [('near',.32),('far',.10)]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        fit_body_lod = key in ('female','male') and level == 'far'
        source_mesh = out/f'{key}-near.glb' if fit_body_lod else source
        bpy.ops.import_scene.gltf(filepath=str(source_mesh.resolve()))
        for o in list(bpy.context.scene.objects):
            if o.type!='MESH': continue
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active=o
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.remove_doubles(threshold=.000001)
            bpy.ops.object.mode_set(mode='OBJECT')
            if level=='far' and key not in ('male','female'): prune_hidden(o.data)
            mod=o.modifiers.new('LOD','DECIMATE')
            mod.ratio=ratio
            if fit_body_lod:
                group = o.vertex_groups.new(name='Preserve flexing joints')
                for vertex in o.data.vertices:
                    position = o.matrix_world @ vertex.co
                    if .11 < abs(position.x) < .78 and .30 < position.z < .70:
                        group.add([vertex.index], 1.0, 'REPLACE')
                mod.ratio = .40
                mod.vertex_group = group.name
                mod.invert_vertex_group = True
                mod.vertex_group_factor = 100
            bpy.ops.object.modifier_apply(modifier=mod.name)
            if fit_body_lod:
                bpy.ops.object.shade_smooth()
        for im in bpy.data.images:
            size=2048 if level=='near' else 1024
            if im.size[0]>size:
                im.scale(size,round(im.size[1]*size/im.size[0]))
                im.pack()
        bpy.ops.export_scene.gltf(filepath=str((out/f'{key}-{level}.glb').resolve()),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=90,export_yup=True)
