"""Run this text in the template's Blender Text Editor to export the active motion."""
import json
import struct
from pathlib import Path

import bpy
from mathutils import Matrix


ARMATURE = 'DOKADON Hunter Rig'
# Convert the game's Y-up coordinates to Blender's Z-up coordinates.
AXES = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def game_matrix(values):
    return Matrix(tuple(tuple(values[column * 4 + row] for column in range(4)) for row in range(4)))


def export_motion(path):
    rig = bpy.data.objects[ARMATURE]
    scene = bpy.context.scene
    first, last = scene.frame_start, scene.frame_end
    fps = scene.render.fps / scene.render.fps_base
    duration = (last - first) / fps
    if not 0 < duration <= 10 or last - first > 600:
        raise ValueError('Set a playback range of 2–601 frames and at most 10 seconds.')
    definition = json.loads(rig['dokadon_bind'])
    indices = {item['name']: i for i, item in enumerate(definition)}
    nodes = [{'name': item['name']} for item in definition]
    for index, item in enumerate(definition):
        if item['parent'] is not None:
            nodes[indices[item['parent']]].setdefault('children', []).append(index)
    inverse_axes = AXES.inverted()
    corrections = {
        item['name']: rig.data.bones[item['name']].matrix_local.inverted() @ AXES @ game_matrix(item['matrix'])
        for item in definition
    }
    root_positions, rotations = [], [[] for _ in nodes]
    old_frame = scene.frame_current
    try:
        for frame in range(first, last + 1):
            scene.frame_set(frame)
            world = {name: inverse_axes @ rig.pose.bones[name].matrix @ correction
                     for name, correction in corrections.items()}
            root_positions.extend(world['motionRoot'].translation)
            for i, item in enumerate(definition):
                transform = world[item['name']]
                if item['parent'] is not None:
                    transform = world[item['parent']].inverted() @ transform
                    if frame == first:
                        nodes[i]['translation'] = list(transform.translation)
                quat = transform.to_quaternion().normalized()
                samples = rotations[i]
                values = (quat.x, quat.y, quat.z, quat.w)
                if samples and sum(a * b for a, b in zip(samples[-4:], values)) < 0:
                    values = tuple(-value for value in values)
                samples.extend(values)
    finally:
        scene.frame_set(old_frame)

    binary = bytearray()
    views, accessors, samplers, channels = [], [], [], []
    count = last - first + 1

    def floats(values, kind, bounds=None):
        offset = len(binary)
        binary.extend(struct.pack(f'<{len(values)}f', *values))
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(binary) - offset})
        accessors.append({'bufferView': len(views) - 1, 'componentType': 5126, 'count': count, 'type': kind})
        if bounds:
            accessors[-1].update(min=[bounds[0]], max=[bounds[1]])
        return len(accessors) - 1

    times = floats([i / fps for i in range(count)], 'SCALAR', (0, duration))

    def channel(node, name, output):
        channels.append({'sampler': len(samplers), 'target': {'node': node, 'path': name}})
        samplers.append({'input': times, 'output': output, 'interpolation': 'LINEAR'})

    channel(0, 'translation', floats(root_positions, 'VEC3'))
    for i, values in enumerate(rotations):
        channel(i, 'rotation', floats(values, 'VEC4'))
    action = rig.animation_data and rig.animation_data.action
    gltf = {'asset': {'version': '2.0', 'generator': 'DOKADON Studio / Blender'},
            'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
            'extras': {'dokadonMotion': 1},
            'bufferViews': views, 'accessors': accessors, 'buffers': [{'byteLength': len(binary)}],
            'animations': [{'name': action.name if action else path.stem, 'samplers': samplers, 'channels': channels}]}
    header = json.dumps(gltf, ensure_ascii=False, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(header) + len(binary)) +
                     struct.pack('<I4s', len(header), b'JSON') + header +
                     struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    return path


if __name__ == '__main__':
    if not bpy.data.filepath:
        raise ValueError('Save the project before exporting.')
    output = export_motion(Path(bpy.data.filepath).with_suffix('.motion.glb'))
    print(f'DOKADON Studio motion exported: {output}')
