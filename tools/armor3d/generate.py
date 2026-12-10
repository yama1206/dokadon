"""Generate individual hunter meshes in ComfyUI, serially and with a content cache."""
import argparse
import hashlib
import io
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'img/3d'
CACHE = ROOT / '.armor3d-cache'
WORKFLOW = SOURCE / 'src/hy3d_workflow_api.json'


def foreground(image):
    image = image.convert('RGBA')
    white = Image.new('RGB', image.size, 'white')
    rgb = Image.alpha_composite(Image.new('RGBA', image.size, 'white'), image).convert('RGB')
    mask = ImageChops.difference(rgb, white).convert('L').point(lambda value: 255 if value > 36 else 0)
    box = mask.getbbox()
    if box is None:
        raise ValueError('No foreground found')
    rgb.putalpha(mask)
    return rgb.crop(box)


def reference(path, box=None, *, use_alpha=False):
    with Image.open(path) as source:
        image = source.convert('RGBA')
    if box:
        image = image.crop(tuple(round(n * size) for n, size in zip(box, image.size * 2)))
    if use_alpha:
        bounds = image.getchannel('A').getbbox()
        if bounds is None:
            raise ValueError(f'No foreground found in {path}')
        return image.crop(bounds)
    return foreground(image)


def multiview_reference(path, box=None):
    from PIL import ImageDraw

    with Image.open(path) as source:
        image = source.convert('RGBA')
    if box:
        image = image.crop(tuple(round(n * size) for n, size in zip(box, image.size * 2)))
    alpha = image.getchannel('A')
    if alpha.getextrema()[0] == 255:
        red, green, blue = image.convert('RGB').split()
        white = ImageChops.darker(ImageChops.darker(red, green), blue)
        white = white.point(lambda value: 255 if value >= 224 else 0)
        border = ImageOps.expand(white, border=1, fill=255)
        ImageDraw.floodfill(border, (0, 0), 128)
        alpha = border.crop((1, 1, image.width + 1, image.height + 1)).point(
            lambda value: 0 if value == 128 else 255
        )
        image.putalpha(alpha)
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError(f'No foreground found in {path}')
    return image.crop(bounds)


def prep(image):
    image = ImageOps.contain(image, (456, 456), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (512, 512), (250, 250, 250))
    canvas.paste(image, ((512-image.width)//2, (512-image.height)//2), image)
    buffer = io.BytesIO()
    canvas.save(buffer, format='PNG')
    return buffer.getvalue()


def generation(name, spec):
    graph = json.loads(WORKFLOW.read_text(encoding='utf-8'))
    graph['7']['inputs']['steps'] = 30
    graph['8']['inputs']['octree_resolution'] = 256
    graph['10']['inputs']['target_face_count'] = 18000 if name == 'base' else 4500
    images = {'2': prep(reference(SOURCE / spec['front'], spec.get('frontBox')))}
    if spec.get('multiView'):
        graph['2b'] = {'class_type': 'LoadImage', 'inputs': {'image': 'back.png'}}
        graph['3b'] = {'class_type': 'CLIPVisionEncode', 'inputs': {
            'clip_vision': ['1', 1], 'image': ['2b', 0], 'crop': 'none',
        }}
        graph['4'] = {'class_type': 'Hunyuan3Dv2ConditioningMultiView', 'inputs': {
            'front': ['3', 0], 'back': ['3b', 0],
        }}
        images['2b'] = prep(reference(SOURCE / spec['back'], spec.get('backBox')))
    digest = hashlib.sha256(b''.join(images.values()) + json.dumps(graph, sort_keys=True).encode()).hexdigest()[:20]
    return images, graph, CACHE / f'{name}-{digest}.glb'



class Comfy:
    def __init__(self, url):
        self.url = url.rstrip('/')

    def request(self, route, payload=None, headers=None):
        if isinstance(payload, dict):
            payload = json.dumps(payload).encode()
            headers = {'Content-Type': 'application/json'}
        req = urllib.request.Request(self.url + route, payload, headers or {})
        with urllib.request.urlopen(req, timeout=60) as response:
            return response.read()

    def data(self, route, payload=None):
        return json.loads(self.request(route, payload))

    def generate(self, images, graph, target):
        key = target.stem.rsplit('-', 1)[1]
        if target.exists() and target.read_bytes()[:4] == b'glTF':
            return target
        for node, image in images.items():
            name = f'dokadon-{node}-{key}.png'
            boundary = 'dokadon-' + key
            field = f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'.encode()
            body = field + image + f'\r\n--{boundary}--\r\n'.encode()
            self.request('/upload/image', body, {'Content-Type': f'multipart/form-data; boundary={boundary}'})
            graph[node]['inputs']['image'] = name
        graph['12']['inputs']['filename_prefix'] = f'dokadon/individual/{target.stem}'
        try:
            prompt = self.data('/prompt', {'prompt': graph})['prompt_id']
        except urllib.error.HTTPError as error:
            raise RuntimeError(error.read().decode()) from error
        for _ in range(360):
            time.sleep(5)
            history = self.data('/history/' + prompt).get(prompt)
            if history is None:
                continue
            if history['status']['status_str'] != 'success':
                errors = [message for kind, message in history['status']['messages'] if kind == 'execution_error']
                raise RuntimeError(errors[-1].get('exception_message') if errors else history['status']['status_str'])
            output = history['outputs']['12']
            meta = next(item for group in output.values() for item in group if isinstance(item, dict) and item.get('filename', '').endswith('.glb'))
            data = self.request('/view?' + urllib.parse.urlencode(meta))
            if data[:4] != b'glTF':
                raise ValueError('ComfyUI returned an invalid GLB')
            temporary = target.with_suffix('.tmp')
            temporary.write_bytes(data)
            temporary.replace(target)
            return target
        raise TimeoutError(f'ComfyUI prompt {prompt} is still pending')


def models(manifest):
    yield 'base', manifest['base']
    for name, armor in manifest['sets'].items():
        for part, entry in armor['parts'].items():
            yield f'{name}_{part}', entry


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8188')
    parser.add_argument('--manifest', type=Path, default=Path(__file__).with_name('sources.json'))
    parser.add_argument('names', nargs='*', help='Generate only these model names')
    args = parser.parse_args()
    comfy = Comfy(args.url)
    CACHE.mkdir(exist_ok=True)
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    entries = dict(models(manifest))
    names = args.names or [name for name, spec in entries.items() if 'side' not in spec]
    for name in names:
        if 'side' in entries[name]:
            parser.error(f'{name} uses three-view reconstruction. Run pack.py for this asset.')
        path = comfy.generate(*generation(name, entries[name]))
        print(f'{name}: {path.name}', flush=True)


if __name__ == '__main__':
    main()
