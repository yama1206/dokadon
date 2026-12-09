"""Local armor processing, reusing the game's ComfyUI workflow and texture routine."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.parse
from uuid import uuid4

import numpy as np
from PIL import Image, ImageOps
import trimesh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools/armor3d'))
from generate import Comfy, SOURCE, WORKFLOW, multiview_reference, prep, reference
from pack import project_texture

VIEWS = ('front', 'side', 'back')
PARTS = ('head', 'body', 'upperArmL', 'upperArmR', 'armL', 'armR', 'waist', 'legL', 'legR')
SOURCES = json.loads((ROOT / 'tools/armor3d/sources.json').read_text(encoding='utf-8'))
BULL = SOURCES['sets']['bull']['parts']
DATA = Path(os.environ.get('DOKADON_STUDIO_DATA', Path(os.environ['LOCALAPPDATA']) / 'DOKADON Studio'))
COMFY = Comfy('http://127.0.0.1:8188')


class Interrupted(RuntimeError):
    pass


def save_json(path, data):
    temp = path.with_name(path.name + '.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(path)


def crop(image, box, path):
    with Image.open(image) as source:
        source.load()
        rgba = source.convert('RGBA')
    rgba = rgba.crop(tuple(round(n * size) for n, size in zip(box, rgba.size * 2)))
    rgba.save(path)


def sample():
    usage = {}
    try:
        result = subprocess.check_output(
            ['nvidia-smi', '--query-gpu=utilization.gpu,memory.used,memory.total',
             '--format=csv,noheader,nounits'], text=True, timeout=3,
            creationflags=subprocess.CREATE_NO_WINDOW).splitlines()[0]
        usage.update(zip(('gpuPercent', 'vramMiB', 'vramTotalMiB'), map(int, result.split(','))))
    except (OSError, ValueError, subprocess.SubprocessError, IndexError):
        pass
    memory = (ctypes.c_ulonglong * 8)()
    memory[0] = ctypes.sizeof(memory)
    if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(memory)):
        usage['ramMiB'] = (memory[1] - memory[2]) // 1048576
    return usage


def generation_inputs(folder, job):
    graph = json.loads(WORKFLOW.read_text(encoding='utf-8'))
    graph['7']['inputs'].update(steps=24 if job['low'] else 30, seed=job['seed'])
    graph['8']['inputs'].update(octree_resolution=192 if job['low'] else 256)
    graph['10']['inputs'].update(target_face_count=3500, placement_mode='midpoint')
    if job.get('mode') != 'multiview':
        return graph, {'2': prep(armor_reference(folder / 'front.png'))}

    graph['1']['inputs']['ckpt_name'] = 'hunyuan3d-dit-v2-mv_fp16.safetensors'
    graph['7']['inputs'].update(steps=20, cfg=7.5)
    graph['10']['inputs'].update(target_face_count=4500)
    images = {}
    conditions = {}
    for view, node, encoder, slot in (
        ('front', '2', '3', 'front'), ('side', '2b', '3b', 'left'), ('back', '2c', '3c', 'back'),
    ):
        images[node] = prep(multiview_reference(folder / (view + '.png')))
        graph[node] = {'class_type': 'LoadImage', 'inputs': {'image': 'input.png'}}
        graph[encoder] = {'class_type': 'CLIPVisionEncode', 'inputs': {
            'clip_vision': ['1', 1], 'image': [node, 0], 'crop': 'none',
        }}
        conditions[slot] = [encoder, 0]
    graph['4'] = {'class_type': 'Hunyuan3Dv2ConditioningMultiView', 'inputs': conditions}
    return graph, images


def prepare_graph(folder, job, graph, images):
    graph['12']['inputs']['filename_prefix'] = 'dokadon-studio/' + folder.name
    for node, image in images.items():
        name = f'studio-{folder.name}-{job["attempt"]}-{node}.png'
        boundary = uuid4().hex
        header = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"'
                  '\r\nContent-Type: image/png\r\n\r\n').encode()
        body = header + image + f'\r\n--{boundary}--\r\n'.encode()
        uploaded = json.loads(COMFY.request('/upload/image', body, {'Content-Type': f'multipart/form-data; boundary={boundary}'}))
        graph[node]['inputs']['image'] = uploaded['name']
    return graph


def armor_reference(path, box=None):
    with Image.open(path) as source:
        has_alpha = source.getchannel('A').getextrema()[0] < 255
    return reference(path, box, use_alpha=has_alpha)


def texture_glb(folder, *, multiview=False):
    mesh = trimesh.load(folder / 'raw.glb', force='mesh', process=False)
    size = mesh.extents
    if not len(mesh.faces) or min(size) <= 0:
        raise ValueError('有効なメッシュがありません')
    atlas = Image.new('RGB', (768, 512))
    available = []
    for view in VIEWS:
        image = folder / (view + '.png')
        if not image.exists():
            continue
        target = folder / (view + '.webp')
        project_texture(image, None, target, 256, read_reference=multiview_reference if multiview else armor_reference)
        with Image.open(target) as tex:
            atlas.paste(tex.resize((252, 252), Image.Resampling.LANCZOS), (len(available) * 256 + 2, 130))
        available.append(view)
    normals = mesh.face_normals
    direction = np.where(normals[:, 2] < 0, 'back', 'front')
    direction[np.abs(normals[:, 0]) > np.abs(normals[:, 2])] = 'side'
    vertices = mesh.vertices[mesh.faces].reshape(-1, 3)
    xyz = (vertices - mesh.bounds[0]) / size
    uv = np.zeros((len(vertices), 2))
    for view in VIEWS:
        mask = np.repeat(direction == view, 3)
        projection = view if view in available else 'front'
        column = available.index(projection)
        x = {'front': xyz[:, 0], 'back': 1 - xyz[:, 0], 'side': 1 - xyz[:, 2]}[view]
        uv[mask, 0] = (column * 256 + 2.5 + x[mask] * 251) / atlas.width
        uv[mask, 1] = (130.5 + xyz[mask, 1] * 251) / atlas.height
    material = trimesh.visual.material.PBRMaterial(baseColorTexture=atlas, metallicFactor=0, roughnessFactor=0.85)
    visual = trimesh.visual.texture.TextureVisuals(uv=uv, material=material)
    textured = trimesh.Trimesh(vertices, np.arange(len(vertices)).reshape(-1, 3),
                               vertex_normals=mesh.vertex_normals[mesh.faces].reshape(-1, 3),
                               visual=visual, process=False)
    temp = folder / 'armor.tmp'
    temp.write_bytes(textured.export(file_type='glb'))
    temp.replace(folder / 'armor.glb')
    return len(mesh.faces)


def from_silhouettes(folder, job, update):
    from views import mesh_from_views

    started = time.monotonic()
    capture = {'at': time.time(), **sample()}
    update(started=capture['at'], samples=[capture])
    images = [armor_reference(folder / (view + '.png')) for view in VIEWS]
    part = job['part']
    opening = [0.64, 0.161, 0.213, 0.5] if part == 'head' and job.get('faceOpening') else None
    mesh = mesh_from_views(*images, opening=opening, preserve_tips='profile' if part == 'head' else False,
                           collar=[0.22, 0.17] if part == 'body' else None, boot_toe=part.startswith('leg'))
    if len(mesh.faces) > 3500:
        mesh = mesh.simplify_quadric_decimation(face_count=3500)
    mesh.export(folder / 'raw.glb')
    triangles = texture_glb(folder)
    update(triangles=triangles, seconds=round(time.monotonic() - started, 3), status='done',
           pauseRequested=False, connectionError=None, samples=[capture, {'at': time.time(), **sample()}])
    return True


def execute(folder, job, update):
    """Checkpoint the server prompt before polling, so a Studio restart can resume."""
    if job.get('mode') == 'silhouette':
        return from_silhouettes(folder, job, update)
    started = time.monotonic()
    if not job.get('prompt'):
        queue = COMFY.data('/queue')
        if queue['queue_running'] or queue['queue_pending']:
            return False
        graph, images = generation_inputs(folder, job)
        graph = prepare_graph(folder, job, graph, images)
        prompt = COMFY.data('/prompt', {'prompt': graph})['prompt_id']
        update(prompt=prompt, status='running', samples=[], started=time.time(), connectionError=None)
    prompt = job['prompt']
    while True:
        metrics = sample()
        if metrics:
            update(samples=[*job['samples'], {'at': time.time(), **metrics}])
        history = COMFY.data('/history/' + prompt).get(prompt)
        if history:
            break
        queue = COMFY.data('/queue')
        entries = queue['queue_running'] + queue['queue_pending']
        if not any(entry[1] == prompt for entry in entries):
            # A completion can move from queue to history between requests.
            history = COMFY.data('/history/' + prompt).get(prompt)
            if history:
                break
            if json.loads((folder / 'job.json').read_text(encoding='utf-8')).get('pauseRequested'):
                raise Interrupted
            raise RuntimeError('ComfyUIの生成履歴が見つかりません。再試行してください。')
        time.sleep(4)
    status = history['status']
    if status['status_str'] != 'success':
        if any(kind == 'execution_interrupted' for kind, _ in status['messages']):
            raise Interrupted
        errors = [message for kind, message in status['messages'] if kind == 'execution_error']
        raise RuntimeError(errors[-1]['exception_message'] if errors else status['status_str'])
    output = history['outputs']['12']
    meta = next(item for group in output.values() for item in group
                if isinstance(item, dict) and item.get('filename', '').endswith('.glb'))
    url = '/view?' + urllib.parse.urlencode({key: meta[key] for key in ('filename', 'subfolder', 'type')})
    raw = COMFY.request(url)
    if raw[:4] != b'glTF' or len(raw) != int.from_bytes(raw[8:12], 'little'):
        raise ValueError('GLBが破損しています')
    (folder / 'raw.glb').write_bytes(raw)
    timestamps = {event: info.get('timestamp') for event, info in status['messages'] if isinstance(info, dict)}
    start = timestamps.get('execution_start')
    end = timestamps.get('execution_success')
    seconds = (end - start) / 1000 if start and end else round(time.monotonic() - started, 1)
    update(triangles=texture_glb(folder, multiview=job.get('mode') == 'multiview'), seconds=seconds, status='done', pauseRequested=False, connectionError=None)
    return True
