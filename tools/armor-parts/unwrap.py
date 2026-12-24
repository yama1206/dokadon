# Blender: SET/low.glb (one mesh per part) -> SET/uv.glb with one shared atlas
import bpy,sys
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=a[0])
o=[x for x in bpy.context.scene.objects if x.type=='MESH']
for x in o:x.select_set(True)
bpy.context.view_layer.objects.active=o[0]
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-6)
bpy.ops.uv.smart_project(angle_limit=1.1,island_margin=0,area_weight=0);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True,rotate_method='ANY',margin_method='FRACTION',margin=.0008,shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')
mt=bpy.data.materials.new('m')
for x in o:x.data.name=x.name;x.data.materials.clear();x.data.materials.append(mt)
bpy.ops.export_scene.gltf(filepath=a[1],export_format='GLB',use_selection=True,export_yup=True)
