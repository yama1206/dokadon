"""Build the editable Blender template from an exported snapshot of the game rig."""
import json
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector


HERE = Path(__file__).resolve().parent
exporter = runpy.run_path(str(HERE / 'export-motion.py'))
AXES, ARMATURE, game_matrix = (exporter[key] for key in ('AXES', 'ARMATURE', 'game_matrix'))
data_path, target = map(Path, sys.argv[sys.argv.index('--') + 1:])
source = json.loads(data_path.read_text(encoding='utf-8'))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
armature = bpy.data.armatures.new(ARMATURE)
rig = bpy.data.objects.new(ARMATURE, armature)
scene.collection.objects.link(rig)
rig['dokadon_bind'] = json.dumps(source['bind'])
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
armature.display_type = 'STICK'

definition = source['bind']
bind = {item['name']: game_matrix(item['matrix']) for item in definition}
bpy.ops.object.mode_set(mode='EDIT')
for item in definition:
    name = item['name']
    bone = armature.edit_bones.new(name)
    bone.head = (AXES @ bind[name]).translation
    child = next((candidate['name'] for candidate in definition if candidate['parent'] == name), None)
    bone.tail = (AXES @ bind[child]).translation if child else bone.head + Vector((0, 0, .14))
    if (bone.head - bone.tail).length < .04:
        bone.tail = bone.head + Vector((0, 0, .14))
    if item['parent']:
        bone.parent = armature.edit_bones[item['parent']]
bpy.ops.object.mode_set(mode='OBJECT')


def material(name, color, metallic=0):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*color, 1)
    item.metallic = metallic
    return item


def mesh_object(name, vertices, faces, surface):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(surface)
    return obj


positions = [AXES @ Vector(source['position'][i:i + 3]) for i in range(0, len(source['position']), 3)]
indices = source['indices'] or list(range(len(positions)))
faces = [indices[i:i + 3] for i in range(0, len(indices), 3)]
body = mesh_object('Hunter base', positions, faces, material('Hunter clay', (.32, .42, .50)))
body.parent = rig
groups = [body.vertex_groups.new(name=item['name']) for item in definition if item['name'] != 'motionRoot']
for index in range(len(positions)):
    for slot in range(index * 4, index * 4 + 4):
        weight = source['weights'][slot]
        if weight > 0:
            groups[source['joints'][slot]].add([index], weight, 'ADD')
deform = body.modifiers.new('Game skin weights', 'ARMATURE')
deform.object = rig
for polygon in body.data.polygons:
    polygon.use_smooth = True

sword = mesh_object('Greatsword reference',
                    [(-.02, -.09, -.17), (-.02, .09, -.17), (-.02, .09, .60),
                     (-.02, 0, .75), (-.02, -.09, .60), (.02, -.09, -.17),
                     (.02, .09, -.17), (.02, .09, .60), (.02, 0, .75), (.02, -.09, .60)],
                    [(4, 3, 2, 1, 0), (5, 6, 7, 8, 9), (0, 1, 6, 5), (1, 2, 7, 6),
                     (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9)],
                    material('Greatsword reference', (.62, .46, .19), .4))
sword.parent = rig
sword.parent_type = 'BONE'
sword.parent_bone = 'handR'
bpy.context.view_layer.update()
sword.matrix_world = AXES @ bind['handR'] @ Matrix.Translation((0, -.06, .01))

scene.render.fps = source['fps']
scene.frame_start = 1
scene.frame_end = len(source['frames'])
corrections = {
    name: (AXES @ game_bind).inverted() @ armature.bones[name].matrix_local
    for name, game_bind in bind.items()
}
for frame, samples in enumerate(source['frames'], 1):
    scene.frame_set(frame)
    for item, matrix in zip(definition, samples):
        name = item['name']
        bone = rig.pose.bones[name]
        bone.rotation_mode = 'QUATERNION'
        previous_quat = bone.rotation_quaternion.copy()
        bone.matrix = AXES @ game_matrix(matrix) @ corrections[name]
        if frame > 1 and bone.rotation_quaternion.dot(previous_quat) < 0:
            bone.rotation_quaternion.negate()
        bpy.context.view_layer.update()
        if name == 'motionRoot':
            bone.keyframe_insert('location', frame=frame, group=name)
        bone.keyframe_insert('rotation_quaternion', frame=frame, group=name)

action = rig.animation_data.action
action.name = 'Greatsword - Overhead'
for curve in action.layers[0].strips[0].channelbag(rig.animation_data.action_slot).fcurves:
    for key in curve.keyframe_points:
        key.interpolation = 'LINEAR'
scene.frame_set(scene.frame_start)

export_text = bpy.data.texts.load(str(HERE / 'export-motion.py'))
export_text.name = 'Export Studio GLB.py'
readme = bpy.data.texts.new('START HERE')
readme.write('DOKADON Studio — Hunter motion template\n\n'
             'Edit the active action in Pose Mode. Keep the named bones and their hierarchy.\n'
             'Use Save As for your own project. Set the scene playback range to the action.\n'
             'Open Export Studio GLB.py in the Text Editor and choose Run Script.\n'
             'The motion-only .glb exports next to the .blend. Import it in Studio Weapon Workshop.\n')
for workspace in bpy.data.workspaces:
    for screen in workspace.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'MATERIAL'
                space.region_3d.view_location = (0, 0, 1)
                space.region_3d.view_rotation = Quaternion((.887, .43, .07, .15)).normalized()
                space.region_3d.view_distance = 3.7
            elif area.type == 'TEXT_EDITOR':
                area.spaces.active.text = export_text
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
exporter['export_motion'](target.with_suffix('.motion.glb'))
