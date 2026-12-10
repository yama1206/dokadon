"""Transfer one Mixamo FBX action to the DOKADON rig and export a motion GLB.

The rig's bind T-pose has the arms twisted 90 degrees from Mixamo's palms-down T-pose.
The game removes that twist when it loads hunter motions (untwistArms in
lib/jsm/dokadon/hunter-motions.js), so keep this output unchanged.
"""
import math
from pathlib import Path
import re
import runpy
import sys

import bpy
from mathutils import Quaternion, Vector


EXPORT = runpy.run_path(str(Path(__file__).with_name('export-motion.py')))
BONES = {
    'hips': ('Hips',), 'spine': ('Spine',), 'chest': ('Spine2', 'Spine1'),
    'neck': ('Neck',), 'head': ('Head',),
    **{part + suffix: (side + source,) for suffix, side in (('L', 'Left'), ('R', 'Right'))
       for part, source in (('uArm', 'Arm'), ('fArm', 'ForeArm'), ('hand', 'Hand'),
                            ('thigh', 'UpLeg'), ('shin', 'Leg'), ('foot', 'Foot'))},
}


def normalized(name):
    return re.sub(r'^mixamorig[0-9]*[_:]*', '', name.lower().rsplit(':', 1)[-1])


def lateral_angle(left, right, world):
    vector = world @ left.head_local - world @ right.head_local
    if math.hypot(vector.x, vector.y) < 1e-6:
        raise ValueError('Mixamo shoulder alignment is invalid.')
    return math.atan2(vector.y, vector.x)


def convert(source_path, output):
    scene = bpy.context.scene
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    target = bpy.data.objects[EXPORT['ARMATURE']]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(source_path), use_anim=True, ignore_leaf_bones=True, use_image_search=False)
    imported = set(bpy.data.objects) - before
    candidates = [obj for obj in imported if obj.type == 'ARMATURE' and obj.animation_data and obj.animation_data.action]
    if len(candidates) != 1:
        raise ValueError('Use one Mixamo FBX action downloaded Without Skin.')
    source = candidates[0]
    lookup = {normalized(bone.name): bone for bone in source.pose.bones}
    pairs = {}
    for name, options in BONES.items():
        match = next((lookup[option.lower()] for option in options if option.lower() in lookup), None)
        if match is None:
            raise ValueError(f'Mixamo joint is missing: {options[0]}')
        pairs[name] = match

    first, last = source.animation_data.action.frame_range
    fps = scene.render.fps / scene.render.fps_base
    duration = (last - first) / fps
    if not math.isfinite(duration) or not 0 < duration <= 10:
        raise ValueError('Use a Mixamo clip no longer than 10 seconds.')
    align = Quaternion((0, 0, 1), lateral_angle(target.data.bones['uArmL'], target.data.bones['uArmR'], target.matrix_world) -
                       lateral_angle(pairs['uArmL'].bone, pairs['uArmR'].bone, source.matrix_world))
    inverse_align = align.inverted()
    source_bind = {name: (source.matrix_world @ bone.bone.matrix_local).to_quaternion().inverted()
                   for name, bone in pairs.items()}
    target_bind = {bone.name: bone.matrix_local.to_quaternion() for bone in target.data.bones}
    root = target.pose.bones['motionRoot']
    source_hips = pairs['hips']
    leg_segments = (('thighL', 'shinL'), ('shinL', 'footL'))
    source_length = sum(((source.matrix_world @ pairs[name].bone.head_local) -
                         (source.matrix_world @ pairs[child].bone.head_local)).length
                        for name, child in leg_segments)
    target_length = sum((target.data.bones[name].head_local - target.data.bones[child].head_local).length
                        for name, child in leg_segments)
    if source_length < 1e-6:
        raise ValueError('Mixamo leg scale is invalid.')

    # Capture source samples before creating the destination action in the same scene.
    sample_rate = 30
    count = max(2, round(duration * sample_rate) + 1)
    start_height = None
    snapshots = []
    for i in range(count):
        frame = first + (last - first) * i / (count - 1)
        whole = math.floor(frame)
        scene.frame_set(whole, subframe=frame - whole)
        height = (source.matrix_world @ source_hips.matrix).translation.z
        if start_height is None:
            start_height = height
        rotations = {name: align @ (source.matrix_world @ bone.matrix).to_quaternion() @
                     source_bind[name] @ inverse_align @ target_bind[name]
                     for name, bone in pairs.items()}
        snapshots.append(((height - start_height) * target_length / source_length, rotations))

    target.animation_data_clear()
    scene.render.fps = sample_rate
    scene.render.fps_base = 1
    scene.frame_start, scene.frame_end = 1, count
    for bone in target.pose.bones:
        bone.rotation_mode = 'QUATERNION'
        bone.matrix_basis.identity()
    previous = {}
    for frame, (height, rotations) in enumerate(snapshots, 1):
        root.location = root.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, height))
        root.keyframe_insert('location', frame=frame, group=root.name)
        rotations[root.name] = target_bind[root.name]
        for name in BONES:
            bone = target.pose.bones[name]
            parent = bone.parent.name
            rest_local = target_bind[parent].inverted() @ target_bind[name]
            value = (rotations[parent] @ rest_local).inverted() @ rotations[name]
            value.normalize()
            if name in previous and value.dot(previous[name]) < 0:
                value.negate()
            bone.rotation_quaternion = value
            previous[name] = value.copy()
            bone.keyframe_insert('rotation_quaternion', frame=frame, group=name)
    target.animation_data.action.name = 'Mixamo - ' + source_path.stem[:80]
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    EXPORT['export_motion'](output)


if __name__ == '__main__':
    convert(*map(Path, sys.argv[sys.argv.index('--') + 1:]))
