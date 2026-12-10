"""Local armor processing, reusing the game's ComfyUI workflow and texture routine."""
import ctypes
import hashlib
from io import BytesIO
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
from boss_texture import visible_projections
from quadruped_texture import bake_regions

VIEWS = ('front', 'side', 'back')
BOSS_VIEWS = (*VIEWS, 'top')
PARTS = ('head', 'body', 'upperArmL', 'upperArmR', 'armL', 'armR', 'waist', 'legL', 'legR')
SOURCES = json.loads((ROOT / 'tools/armor3d/sources.json').read_text(encoding='utf-8'))
BULL = SOURCES['sets']['bull']['parts']
DATA = Path(os.environ.get('DOKADON_STUDIO_DATA', Path(os.environ['LOCALAPPDATA']) / 'DOKADON Studio'))
COMFY = Comfy('http://127.0.0.1:8188')


class Interrupted(RuntimeError):
    pass


class MeshQualityError(ValueError):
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
        return graph, {'2': prep(armor_reference(folder / 'front.png'))}, None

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
    key = hashlib.sha256(b''.join(images.values()) + json.dumps(graph, sort_keys=True).encode()).hexdigest()
    return graph, images, DATA / 'multiview-cache' / (key + '.glb')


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


def valid_glb(raw):
    return len(raw) >= 12 and raw[:4] == b'glTF' and len(raw) == int.from_bytes(raw[8:12], 'little')


def scaled_weapon_glb(path, scale):
    if scale == [1, 1, 1]:
        return path.read_bytes()
    scene = trimesh.load_scene(path)
    scene.apply_transform(np.diag([*scale, 1]))
    return scene.export(file_type='glb')


def check_body_mesh(raw):
    mesh = trimesh.load(BytesIO(raw), file_type='glb', force='mesh', process=False)
    mesh.merge_vertices(merge_tex=True, merge_norm=True)
    mesh.update_faces(mesh.nondegenerate_faces())
    edges = np.bincount(mesh.edges_unique_inverse)
    # Tolerate limited open edges, but reject scattered holes or edges shared by too many faces.
    if not len(edges) or np.mean(edges == 1) > 0.06 or np.mean(edges > 2) > 0.025:
        raise MeshQualityError('胴の3Dメッシュに多数の穴または接続不良があります')


def finish_model(folder, job, raw, seconds, update, cache=None, cached=False):
    if not valid_glb(raw):
        raise ValueError('GLBが破損しています')
    multiview = job.get('mode') == 'multiview'
    check_body = multiview and job['part'] == 'body'
    if check_body:
        check_body_mesh(raw)
    (folder / 'raw.glb').write_bytes(raw)
    full_boss = job['part'] == 'boss' and not job.get('bossComponent')
    triangles = texture_glb(folder, job.get('unlit', False), multiview=multiview,
                            repair_normals=check_body, full_boss=full_boss, head_boundary=job.get('headBoundary'))
    if cache and not cached:
        cache.parent.mkdir(exist_ok=True)
        temporary = cache.with_suffix('.tmp')
        temporary.write_bytes(raw)
        temporary.replace(cache)
    region_file = folder / 'texture-regions.json'
    regions = {'detectedHeadBoundary':json.loads(region_file.read_text(encoding='utf-8'))['headBoundary']} if region_file.exists() else {}
    update(triangles=triangles, seconds=seconds, status='done', cached=cached, **regions,
           pauseRequested=False, connectionError=None)
    return True


def armor_reference(path, box=None):
    with Image.open(path) as source:
        has_alpha = source.getchannel('A').getextrema()[0] < 255
    return reference(path, box, use_alpha=has_alpha)


def unlit_materials(tree):
    tree.setdefault('extensionsUsed', []).append('KHR_materials_unlit')
    for material in tree['materials']:
        material.setdefault('extensions', {})['KHR_materials_unlit'] = {}


def texture_glb(folder, unlit=False, *, multiview=False, repair_normals=False, full_boss=False, front_min_depth=None, head_boundary=None):
    mesh = trimesh.load(folder / 'raw.glb', force='mesh', process=False)
    if repair_normals:
        mesh.merge_vertices()
        trimesh.repair.fix_normals(mesh, multibody=True)
    if len(mesh.faces) > 4000:
        mesh = mesh.simplify_quadric_decimation(face_count=3500)
    size = mesh.extents
    if not len(mesh.faces) or min(size) <= 0:
        raise ValueError('有効なメッシュがありません')
    use_top = (folder / 'top.png').is_file()
    views = BOSS_VIEWS if use_top else VIEWS
    atlas = Image.new('RGB', (256 * len(views), 512))
    available = []
    for view in views:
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
    if full_boss or use_top:
        direction, visible_u, visible_v = visible_projections(mesh, xyz, available, front_min_depth)
        with Image.open(folder / ('side.webp' if 'side' in available else 'front.webp')) as tex:
            area = np.asarray(tex.crop((tex.width//3, tex.height//3, tex.width*2//3, tex.height*2//3)).convert('RGB'))
            neutral = tuple(np.median(area, axis=(0,1)).astype(int))
        atlas.paste(neutral, (0, 0, 16, 16))
        uv[:, :] = [8/atlas.width, 1-8/atlas.height]
    for view in views:
        mask = np.repeat(direction == view, 3)
        projection = view if view in available else 'front'
        column = available.index(projection)
        x = {'front': xyz[:, 0], 'back': 1 - xyz[:, 0], 'side': 1 - xyz[:, 2], 'top': xyz[:, 0]}[view]
        y = xyz[:, 1]
        if full_boss or use_top:
            x, y = visible_u, visible_v
        uv[mask, 0] = (column * 256 + 2.5 + x[mask] * 251) / atlas.width
        uv[mask, 1] = (130.5 + y[mask] * 251) / atlas.height
    if full_boss and use_top and set(available) == set(BOSS_VIEWS):
        references = {view:multiview_reference(folder / (view + '.png')) for view in available}
        atlas, uv, boundary = bake_regions(mesh, xyz, references, head_boundary)
        save_json(folder / 'texture-regions.json', {'headBoundary':boundary})
    material = trimesh.visual.material.PBRMaterial(baseColorTexture=atlas, metallicFactor=0, roughnessFactor=0.85)
    visual = trimesh.visual.texture.TextureVisuals(uv=uv, material=material)
    textured = trimesh.Trimesh(vertices, np.arange(len(vertices)).reshape(-1, 3),
                               vertex_normals=mesh.vertex_normals[mesh.faces].reshape(-1, 3),
                               visual=visual, process=False)
    temp = folder / 'armor.tmp'
    temp.write_bytes(textured.export(
        file_type='glb', tree_postprocessor=unlit_materials if unlit else None,
    ))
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
    triangles = texture_glb(folder, job.get('unlit', False))
    update(triangles=triangles, seconds=round(time.monotonic() - started, 3), status='done',
           pauseRequested=False, connectionError=None, samples=[capture, {'at': time.time(), **sample()}])
    return True


def execute(folder, job, update):
    """Checkpoint the server prompt before polling, so a Studio restart can resume."""
    if job.get('mode') == 'silhouette':
        return from_silhouettes(folder, job, update)
    started = time.monotonic()
    cache = None
    if not job.get('prompt'):
        graph, images, cache = generation_inputs(folder, job)
        if cache and cache.is_file():
            raw = cache.read_bytes()
            if valid_glb(raw):
                return finish_model(folder, job, raw, 0, update, cached=True)
        queue = COMFY.data('/queue')
        if queue['queue_running'] or queue['queue_pending']:
            return False
        graph = prepare_graph(folder, job, graph, images)
        prompt = COMFY.data('/prompt', {'prompt': graph})['prompt_id']
        update(prompt=prompt, status='running', samples=[], started=time.time(), connectionError=None,
               cacheKey=cache.stem if cache else None)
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
    timestamps = {event: info.get('timestamp') for event, info in status['messages'] if isinstance(info, dict)}
    start = timestamps.get('execution_start')
    end = timestamps.get('execution_success')
    seconds = (end - start) / 1000 if start and end else round(time.monotonic() - started, 1)
    key = job.get('cacheKey')
    cache = DATA / 'multiview-cache' / (key + '.glb') if key else None
    return finish_model(folder, job, raw, seconds, update, cache)
