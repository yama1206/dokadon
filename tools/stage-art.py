"""ステージの地面と遠景の画像を、ComfyUI の Z-Image Turbo で作る（numpy と Pillow が必要）。

  python tools/stage-art.py ground   作業フォルダ [--seeds 3]   地面の元画像 grass / dirt / stone
  python tools/stage-art.py far      作業フォルダ [--seeds 3]   遠景の元画像（横長）
  python tools/stage-art.py tree     作業フォルダ [--seeds 3]   木の材料（葉のかたまり・針葉樹の枝・木の見本・樹皮）
  python tools/stage-art.py tile     元画像 出力 [--size 1024]   上下左右の継ぎ目を消す
  python tools/stage-art.py panorama 左の画像 右の画像 出力      2枚をつなぎ、左右の端もつながる1周分にする
  python tools/stage-art.py erase    元画像 出力 x0,y0,x1,y1 ...   四角の中の物（滝など）を消し、岩に描き直す
  python tools/stage-art.py atlas    葉の茂み しげみ 針葉樹 広葉樹 出力   木の絵4つの背景を抜いて1枚にまとめる
  python tools/stage-art.py selftest                             継ぎ目消しの計算を確かめる（ComfyUI 不要）

--place forest を付けると、ステージ2の森林用の絵になる（tree は葉・シダ・つた・巨木・樹皮。atlas もこの順に渡す）。
--place swamp はステージ3の沼地用（tree は葉・ガマ・たれる苔・マングローブ・樹皮）。
--place shore はステージ4の水辺用（tree は柳の葉・アヤメ・つた・柳の木・樹皮）。
--place cave / volcano / snow / crypt / desert / ruins / storm / abyss はステージ5〜12用（tree はない。ground は grass / dirt / cliff / stone の4枚）。
元画像と途中の画像はリポジトリの外に置く。同じ名前のファイルがあれば作り直さない。
"""
import argparse, io, json, os, random, time, urllib.parse, urllib.request, uuid
import numpy as np
from PIL import Image

COMFY = 'http://127.0.0.1:8188'
PAINT = ('bright hand-painted fantasy adventure game environment art, rich natural detail, believable materials, '
         'slightly simplified anime shapes, vivid natural colors')
GROUND = {
    'grass': 'seamless game ground texture of wild untamed meadow, strictly top-down view straight from above, '
             'dense grass blades of mixed length, small clover and moss patches, close shades of natural green, '
             'evenly distributed, even flat lighting, ',
    'dirt': 'seamless game ground texture of trampled wilderness earth, strictly top-down view straight from above, '
            'warm brown soil with small pebbles, thin roots and a few dry grass bits, evenly distributed, even flat lighting, ',
    'stone': 'seamless game ground texture of a weathered cliff rock surface, strictly top-down view straight from above, '
             'warm grey layered rock with deep cracks and small moss patches, evenly distributed, even flat lighting, ',
}
PLAIN_BACK = 'isolated on a completely plain flat pure white background, nothing else in the picture, no shadow on the background, no text, '
TREE = {
    'leaf': 'one single dense round tuft of broadleaf tree foliage, many small overlapping oak leaves growing outward in all directions, '
            'leafy irregular outline with single leaves sticking out, sunlit fresh green on top and deep green shade inside and below, '
            'no trunk, no flowers, centered, fills most of the picture, ',
    'fir': 'one single fir tree branch seen from above, pointing straight down the picture, the stem starts at the top center, '
           'wide flat fan of many side twigs with dense short deep green needles, lighter green tips, full symmetrical triangular outline, centered, '
           'fills most of the picture, ',
    'tree': 'one single complete majestic old oak tree, full tree from thick roots to crown, wide layered crown made of many separate leafy clumps with gaps '
            'showing thick branches, side view, centered, ',
}
BARK = ('seamless game texture of old tree bark, strictly flat frontal view, rugged vertical ridges and deep furrows, warm grey brown, '
        'a few small moss patches, evenly distributed, even flat lighting, ')
FAR = ('very wide panoramic view of a vast untamed wilderness valley, horizon line exactly level across the lower third of the picture, '
       'deep blue summer sky with towering white cumulus clouds, huge layered rocky mountains and sheer mesas fading into blue haze, '
       'dense ancient forest with giant trees, '
       'an unbroken band of forest along the bottom edge, strong sense of scale and depth, '
       'even midday light, no water, no path, no buildings, no people, no creatures, no foreground objects, ')
ERASE = ('very wide panoramic view of layered dry rocky cliffs and mesas with solid weathered rock faces, forest below, '
         'blue summer sky with white clouds, even midday light, ')

# ステージ2「緑風の森林」の言葉（--place forest）。石と崖は草原の絵を使う
FOREST = {
    'ground': {
        'grass': 'seamless game ground texture of an ancient forest floor, strictly top-down view straight from above, '
                 'thick soft moss, tiny ferns, clover and short grass, close shades of deep fresh green, evenly distributed, even flat lighting, ',
        'dirt': 'seamless game ground texture of a forest path, strictly top-down view straight from above, dark brown humus soil covered with '
                'small fallen leaves, twigs and thin roots, muted brown colors, evenly distributed, even flat lighting, ',
    },
    'tree': {
        'leaf': TREE['leaf'],
        'fern': 'one single lush forest fern plant, many long arching feathery fronds spreading from one center point at the bottom, side view, '
                'fresh green with lighter tips, full symmetrical fan outline, no pot, no soil, centered, fills most of the picture, ',
        'branch': 'one single hanging curtain of forest vines and ivy, many strands with small green leaves hanging straight down from the top edge, '
                  'strands of different length, pointed irregular lower outline, centered, fills most of the picture, ',
        'tree': 'one single complete gigantic ancient forest tree, very tall thick straight mossy trunk, wide spreading roots, '
                'high dense crown of many leafy clumps, side view, centered, ',
    },
    'bark': ('seamless game texture of old tree bark, strictly flat frontal close-up view filling the whole picture, rugged vertical ridges and deep furrows, '
             'dark warm brown, thin green moss growing in the furrows, evenly distributed, even flat lighting, '),
    'far': 'very wide panoramic view inside a vast ancient forest, rows of gigantic straight tree trunks fading one behind another into pale green '
           'morning mist, soft sunlight rays falling between the trunks, dense leafy canopy filling the whole top of the picture, '
           'low ferns and bushes in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no water, no path, no buildings, no people, no creatures, no foreground objects, ',
}

# ステージ3の沼地の言葉（--place swamp）。石と崖は草原の絵を使う
SWAMP = {
    'ground': {
        'grass': 'seamless game ground texture of a swamp bog floor, strictly top-down view straight from above, damp olive green moss, '
                 'short flattened marsh grass and tiny duckweed leaves, close shades of muted olive green, evenly distributed, even flat lighting, ',
        'dirt': 'seamless game ground texture of wet swamp mud, strictly top-down view straight from above, smooth dark brown soft mud with '
                'small rotten leaves, thin roots and soft dents, muted grey brown colors, evenly distributed, even flat lighting, ',
    },
    'tree': {
        'leaf': 'one single dense drooping tuft of swamp cypress foliage, many fine feathery twigs with small olive green leaves hanging softly, '
                'leafy irregular outline, muted yellow green on top and deep green shade below, no trunk, no flowers, centered, fills most of the picture, ',
        'reed': 'one single clump of tall cattail reeds, many long narrow upright green blades and several brown cattail heads spreading slightly from '
                'one center point at the bottom, side view, no water, no soil, no pot, centered, fills most of the picture, ',
        'moss': 'one single hanging curtain of spanish moss, many thin ragged grey green strands hanging straight down from the top edge, '
                'strands of different length, pointed irregular lower outline, no branch, centered, fills most of the picture, ',
        'tree': 'one single complete old swamp mangrove tree, twisted dark grey trunk standing on many tall arching stilt roots, crooked branches, '
                'sparse olive green leafy clumps with hanging moss, side view, no water, no ground, centered, ',
    },
    'bark': ('seamless game texture of old swamp tree bark, strictly flat frontal close-up view filling the whole picture, twisted vertical ridges and deep furrows, '
             'dark grey brown, damp, thin olive moss in the furrows, evenly distributed, even flat lighting, '),
    'far': 'very wide panoramic view of a vast misty swamp forest, rows of twisted mangrove and cypress trees with hanging moss fading one behind another into pale '
           'yellow green fog, hazy glowing overcast sky in the upper part of the picture, reeds and low bushes in an unbroken band along the bottom edge, '
           'horizon level across the lower third, mysterious but beautiful mood, strong sense of depth, '
           'no path, no buildings, no people, no creatures, no foreground objects, ',
}
# ステージ4「蒼流の水辺」の言葉（--place shore）。石と崖は草原の絵を使う
SHORE = {
    'ground': {
        'grass': 'seamless game ground texture of a lush lakeside meadow, strictly top-down view straight from above, short soft fresh green grass, '
                 'clover and a few tiny white and blue flowers, close shades of cool fresh green, evenly distributed, even flat lighting, ',
        'dirt': 'seamless game ground texture of a clean lake beach, strictly top-down view straight from above, fine pale beige sand with many small smooth '
                'rounded river pebbles in white, grey and pale blue, evenly distributed, even flat lighting, ',
    },
    'tree': {
        'leaf': 'one single dense drooping tuft of weeping willow foliage, many long thin hanging twigs with small narrow fresh green leaves, '
                'leafy irregular outline, sunlit light green on top and cool green shade below, no trunk, no flowers, centered, fills most of the picture, ',
        'reed': 'one single clump of blue iris water plants, many long narrow upright green blades and several blue violet iris flowers spreading slightly from '
                'one center point at the bottom, side view, no water, no soil, no pot, centered, fills most of the picture, ',
        'ivy': 'one single hanging curtain of lush green ivy and fern leaves with a few small white flowers, hanging straight down from the top edge, '
               'strands of different length, pointed irregular lower outline, centered, fills most of the picture, ',
        'tree': 'one single complete big old weeping willow tree, thick short trunk, wide round crown of long hanging fresh green branches, side view, '
                'no water, no ground, centered, ',
    },
    'bark': BARK,
    'far': 'very wide panoramic view of a vast crystal clear turquoise lake surrounded by tall rocky mountains, several tall white waterfalls falling from distant cliffs, '
           'bright blue summer sky with white cumulus clouds in the upper part of the picture, green forested shores fading into blue haze, calm blue water in an '
           'unbroken band along the bottom edge, horizon line exactly level across the lower third, strong sense of scale and depth, fresh and clear mood, '
           'no path, no buildings, no boats, no people, no creatures, no foreground objects, ',
}
# ステージ5〜12の言葉。木の絵は使わず、地面（grass＝広場、dirt＝道）・壁（cliff）・石（stone）・遠景だけを作る
TOP, FRONT, END = 'strictly top-down view straight from above, ', 'strictly flat frontal view filling the whole picture, ', 'evenly distributed, even flat lighting, '
CAVE = {
    'ground': {
        'grass': 'seamless game ground texture of a crystal cave floor, ' + TOP + 'dark slate blue rock with patches of soft teal moss and many tiny pale cyan crystal chips, close shades of dark blue and teal, ' + END,
        'dirt': 'seamless game ground texture of a cave path, ' + TOP + 'grey blue gravel and packed cave dust with small rounded pebbles, muted colors, ' + END,
        'cliff': 'seamless game texture of a cave rock wall, ' + FRONT + 'dark blue grey layered rock with vertical folds and a few thin veins of pale cyan crystal, ' + END,
        'stone': 'seamless game ground texture of smooth wet cave limestone, ' + TOP + 'pale blue grey flowstone with fine cracks, ' + END},
    'far': 'very wide panoramic view inside a gigantic underground crystal cavern, dark blue rock walls fading into mist, huge glowing cyan and violet crystal clusters, '
           'countless stalactites hanging from the dark ceiling filling the top of the picture, stalagmites in an unbroken band along the bottom edge, horizon level across the '
           'lower third, no sky, no path, no buildings, no people, no creatures, no foreground objects, '}
VOLCANO = {
    'ground': {
        'grass': 'seamless game ground texture of cooled volcanic lava rock, ' + TOP + 'charcoal black basalt with rough plates and a few very thin faint orange glowing cracks, ' + END,
        'dirt': 'seamless game ground texture of volcanic ash, ' + TOP + 'warm grey ash and fine dark cinders with small porous stones, ' + END,
        'cliff': 'seamless game texture of a volcanic cliff, ' + FRONT + 'dark brown black basalt columns and layered rock with reddish edges, ' + END,
        'stone': 'seamless game ground texture of obsidian rock, ' + TOP + 'dark glossy fractured obsidian and basalt slabs, ' + END},
    'far': 'very wide panoramic view of a vast volcanic wasteland, several black volcanoes with glowing orange lava streams, smoke columns, dramatic dark red and orange sky with ash clouds '
           'in the upper part of the picture, jagged black rocks in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no path, no buildings, no people, no creatures, no foreground objects, '}
SNOW = {
    'ground': {
        'grass': 'seamless game ground texture of fresh deep snow, ' + TOP + 'soft white snow with gentle wind ripples and pale blue shadows, ' + END,
        'dirt': 'seamless game ground texture of trampled snow path, ' + TOP + 'packed pale blue grey snow with small stones and bits of ice, ' + END,
        'cliff': 'seamless game texture of an icy mountain cliff, ' + FRONT + 'blue grey rock with patches of snow on the ledges and pale blue ice, ' + END,
        'stone': 'seamless game ground texture of a frozen lake surface, ' + TOP + 'clear pale blue ice with fine white cracks, ' + END},
    'far': 'very wide panoramic view of vast snowy mountains, huge white jagged peaks and blue glaciers, clear cold pale blue sky with thin clouds in the upper part of the picture, '
           'snow covered fir forest in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of scale and depth, '
           'no path, no buildings, no people, no creatures, no foreground objects, '}
CRYPT = {
    'ground': {
        'grass': 'seamless game ground texture of an ancient crypt floor, ' + TOP + 'old cracked grey purple stone flagstones with dust and a little dark moss in the gaps, ' + END,
        'dirt': 'seamless game ground texture of a worn crypt walkway, ' + TOP + 'smooth worn pale grey flagstones, thin gaps, dusty, ' + END,
        'cliff': 'seamless game texture of an ancient underground stone wall, ' + FRONT + 'large old grey purple stone blocks with worn edges and cracks, ' + END,
        'stone': 'seamless game texture of old weathered grey granite, ' + TOP + 'fine cracks, muted grey, ' + END},
    'far': 'very wide panoramic view inside a gigantic dark underground crypt hall, endless rows of tall stone pillars and arches fading into purple mist, pale blue ghostly lights, '
           'dark vaulted ceiling filling the top of the picture, old gravestones in an unbroken band along the bottom edge, horizon level across the lower third, '
           'no sky, no path, no people, no creatures, no foreground objects, '}
DESERT = {
    'ground': {
        'grass': 'seamless game ground texture of desert sand, ' + TOP + 'warm golden sand with soft wind ripples, a few tiny pebbles, ' + END,
        'dirt': 'seamless game ground texture of dry cracked desert earth, ' + TOP + 'pale orange brown cracked clay with small stones, ' + END,
        'cliff': 'seamless game texture of a desert canyon wall, ' + FRONT + 'horizontal layers of orange and red sandstone, weathered, ' + END,
        'stone': 'seamless game ground texture of sandstone, ' + TOP + 'pale beige orange weathered sandstone with fine cracks, ' + END},
    'far': 'very wide panoramic view of a vast desert wasteland, endless golden dunes and huge red sandstone mesas and arches fading into warm haze, deep blue hot sky with thin clouds '
           'in the upper part of the picture, low dunes and rocks in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no path, no buildings, no people, no creatures, no foreground objects, '}
RUINS = {
    'ground': {
        'grass': 'seamless game ground texture of an overgrown jungle temple floor, ' + TOP + 'old stone slabs almost covered by bright green moss and small ferns, ' + END,
        'dirt': 'seamless game ground texture of an ancient temple walkway, ' + TOP + 'worn sandy beige carved stone tiles with thin moss in the gaps, ' + END,
        'cliff': 'seamless game texture of an ancient temple wall, ' + FRONT + 'large weathered beige stone blocks with simple worn geometric carvings and moss, ' + END,
        'stone': 'seamless game texture of old beige limestone, ' + TOP + 'weathered with fine cracks and moss spots, ' + END},
    'far': 'very wide panoramic view of a lost ancient stone temple city in a jungle, stepped pyramids and broken pillars fading into golden green haze, bright morning sky with soft clouds '
           'in the upper part of the picture, dense jungle in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no path, no people, no creatures, no foreground objects, '}
STORM = {
    'ground': {
        'grass': 'seamless game ground texture of a windswept island meadow, ' + TOP + 'short dark blue green wet grass with small grey stones, ' + END,
        'dirt': 'seamless game ground texture of wet grey island rock and gravel, ' + TOP + 'dark slate pebbles, damp, ' + END,
        'cliff': 'seamless game texture of a sea cliff, ' + FRONT + 'dark blue grey slate rock with vertical cracks, wet, ' + END,
        'stone': 'seamless game ground texture of wet slate rock, ' + TOP + 'dark grey blue with fine cracks, ' + END},
    'far': 'very wide panoramic view above a vast sea of clouds in a thunderstorm, floating dark rocky islands and tall rock spires rising out of white and grey clouds, dramatic dark blue storm sky '
           'with glowing gaps in the upper part of the picture, thick billowing clouds in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no lightning, no path, no buildings, no people, no creatures, no foreground objects, '}
ABYSS = {
    'ground': {
        'grass': 'seamless game ground texture of a cursed valley floor, ' + TOP + 'dark purple brown soil with sickly violet moss and tiny pale fungi, ' + END,
        'dirt': 'seamless game ground texture of dead earth, ' + TOP + 'dark grey brown dry soil with thin roots and small bone chips, ' + END,
        'cliff': 'seamless game texture of an abyss cliff, ' + FRONT + 'dark purple grey jagged rock with thin violet mineral veins, ' + END,
        'stone': 'seamless game ground texture of dark purple grey rock, ' + TOP + 'fine cracks, ' + END},
    'far': 'very wide panoramic view of a gigantic dark abyss valley, jagged purple black cliffs and huge twisted dead trees fading into violet and sickly green poisonous mist, dim dark purple sky '
           'in the upper part of the picture, low mist and dead bushes in an unbroken band along the bottom edge, horizon level across the lower third, strong sense of depth, '
           'no path, no buildings, no people, no creatures, no foreground objects, '}
PLACES = {'meadow': {'ground': GROUND, 'tree': TREE, 'bark': BARK, 'far': FAR}, 'forest': FOREST, 'swamp': SWAMP, 'shore': SHORE,
          'cave': CAVE, 'volcano': VOLCANO, 'snow': SNOW, 'crypt': CRYPT,
          'desert': DESERT, 'ruins': RUINS, 'storm': STORM, 'abyss': ABYSS}


def call(path, body=None, timeout=60, kind='application/json'):
    data = None if body is None else body if isinstance(body, bytes) else json.dumps(body).encode()
    request = urllib.request.Request(COMFY + path, data=data, headers={'Content-Type': kind})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def base_graph(prompt, seed, denoise=1):
    info = json.loads(call('/object_info'))

    def pick(node, field, key):
        return next(o for o in info[node]['input']['required'][field][0] if key in o.lower())
    return {
        '1': {'class_type': 'UNETLoader', 'inputs': {'unet_name': pick('UNETLoader', 'unet_name', 'z_image_turbo'), 'weight_dtype': 'default'}},
        '2': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': pick('CLIPLoader', 'clip_name', 'qwen_3_4b'), 'type': 'lumina2', 'device': 'default'}},
        '3': {'class_type': 'VAELoader', 'inputs': {'vae_name': pick('VAELoader', 'vae_name', 'ae.safetensors')}},
        '4': {'class_type': 'ModelSamplingAuraFlow', 'inputs': {'model': ['1', 0], 'shift': 3}},
        '5': {'class_type': 'CLIPTextEncode', 'inputs': {'text': prompt, 'clip': ['2', 0]}},
        '6': {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['5', 0]}},
        '8': {'class_type': 'KSampler', 'inputs': {
            'model': ['4', 0], 'seed': seed, 'steps': 8, 'cfg': 1, 'sampler_name': 'res_multistep', 'scheduler': 'simple',
            'positive': ['5', 0], 'negative': ['6', 0], 'latent_image': ['7', 0], 'denoise': denoise}},
        '9': {'class_type': 'VAEDecode', 'inputs': {'samples': ['8', 0], 'vae': ['3', 0]}},
        '10': {'class_type': 'SaveImage', 'inputs': {'images': ['9', 0], 'filename_prefix': 'kajutou/stage'}},
    }


def run(graph):
    pid = json.loads(call('/prompt', {'prompt': graph, 'client_id': str(uuid.uuid4())}))['prompt_id']
    start = time.time()
    while time.time() - start < 600:
        time.sleep(1.5)
        done = json.loads(call('/history/' + pid)).get(pid)
        if not done:
            continue
        if done.get('status', {}).get('status_str') == 'error':
            raise RuntimeError(json.dumps(done['status'], ensure_ascii=False)[:1000])
        image = done['outputs']['10']['images'][0]
        query = urllib.parse.urlencode({k: image[k] for k in ('filename', 'subfolder', 'type')})
        return Image.open(io.BytesIO(call('/view?' + query))).convert('RGB')
    raise RuntimeError('10分たっても終わりません')


def make(prompt, seed, w, h):
    graph = base_graph(prompt, seed)
    graph['7'] = {'class_type': 'EmptySD3LatentImage', 'inputs': {'width': w, 'height': h, 'batch_size': 1}}
    return run(graph)


def upload(image, name):
    data = io.BytesIO()
    image.save(data, 'PNG')
    mark = uuid.uuid4().hex
    head = f'--{mark}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'
    body = head.encode() + data.getvalue() + f'\r\n--{mark}--\r\n'.encode()
    return json.loads(call('/upload/image', body, kind='multipart/form-data; boundary=' + mark))['name']


def repaint_middle(image, prompt, seed, width, denoise):
    """真ん中の縦帯だけを、まわりに合わせて描き直す"""
    w, h = image.size
    x = np.abs(np.arange(w) - w / 2)
    return repaint(image, np.repeat(np.clip((width / 2 - x) / (width / 4), 0, 1)[None], h, 0), prompt, seed, denoise)


def erase(image, boxes, seed, denoise=.7, span=2048):
    """四角の左右の色で物を塗りつぶしてから、岩として描き直す。幅の広い絵は分けて作る"""
    a = np.asarray(image.convert('RGB'), float).copy()
    h, w = a.shape[:2]
    for x0, y0, x1, y1 in boxes:
        t = np.linspace(0, 1, x1 - x0)[None, :, None]
        left, right = (a[y0:y1, [(x + i) % w for i in range(-4, 5)]].mean(1)[:, None] for x in (x0 - 5, x1 + 5))
        a[y0:y1, [x % w for x in range(x0, x1)]] = left * (1 - t) + right * t
    left_boxes = sorted(boxes)
    while left_boxes:
        start = max(0, left_boxes[0][0] - 200)
        part = [b for b in left_boxes if b[2] < start + span - 60]
        left_boxes = [b for b in left_boxes if b not in part]
        rolled = np.roll(a, -start, 1)
        mask = np.zeros((h, span))
        y, x = np.mgrid[:h, :span]
        for x0, y0, x1, y1 in part:
            out = np.maximum(np.maximum(x0 - start - x, x - x1 + start), np.maximum(y0 - y, y - y1))
            mask = np.maximum(mask, np.clip(1 - out / 14, 0, 1))
        piece = Image.fromarray(rolled[:, :span].round().astype('uint8'))
        rolled[:, :span] = np.asarray(repaint(piece, mask, ERASE + PAINT, seed, denoise), float)
        a = np.roll(rolled, start, 1)
    return Image.fromarray(a.round().astype('uint8'))


def repaint(image, mask, prompt, seed, denoise):
    """mask（0〜1）の所だけを描き直す"""
    mask_image = Image.fromarray((mask * 255).astype('uint8')).convert('RGB')
    key = uuid.uuid4().hex[:10]
    graph = base_graph(prompt, seed, denoise)
    graph.update({
        '20': {'class_type': 'LoadImage', 'inputs': {'image': upload(image, f'kajutou_{key}.png')}},
        '21': {'class_type': 'LoadImageMask', 'inputs': {'image': upload(mask_image, f'kajutou_{key}_mask.png'), 'channel': 'red'}},
        '22': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['20', 0], 'vae': ['3', 0]}},
        '7': {'class_type': 'SetLatentNoiseMask', 'inputs': {'samples': ['22', 0], 'mask': ['21', 0]}},
    })
    new, old = np.asarray(run(graph), float), np.asarray(image, float)
    return Image.fromarray((old + (new - old) * mask[..., None]).round().astype('uint8'))


def fade(n):
    t = (np.arange(n) + .5) / n
    return t * t * (3 - 2 * t)


def flatten(a, strength=.85, sigma=.09):
    """大きな明るさと色のむらを消す（くり返しを目立たなくする）。端は反対側に回り込む"""
    h, w = a.shape[:2]
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    low = np.exp(-2 * (np.pi * sigma) ** 2 * ((fx * w) ** 2 + (fy * h) ** 2))
    out = a.copy()
    for c in range(3):
        soft = np.fft.ifft2(np.fft.fft2(a[..., c]) * low).real
        out[..., c] -= (soft - a[..., c].mean()) * strength
    return out


def wrap(a, axis, band=.16):
    """終わりの帯を始めの帯に重ねる。ぼけて見えないよう、ばらつきの強さを保つ"""
    a = np.moveaxis(a, axis, 0)
    n = len(a)
    b = int(n * band)
    t = fade(b).reshape(-1, *[1] * (a.ndim - 1))
    mean = a.mean((0, 1), keepdims=True)
    out = a[:n - b].copy()
    out[:b] = mean + ((a[:b] - mean) * t + (a[n - b:] - mean) * (1 - t)) / np.sqrt(t * t + (1 - t) ** 2)
    return np.moveaxis(out, 0, axis)


def tile(image, size):
    # 写りの大きなむらは継ぎ目を作る前と後の両方で消す
    a = flatten(wrap(wrap(flatten(np.asarray(image.convert('RGB'), float)), 0), 1))
    big = Image.fromarray(np.clip(np.tile(a, (3, 3, 1)), 0, 255).round().astype('uint8'))
    # 3×3に並べてから縮め、真ん中を取り出すと端の画素もつながる
    return big.resize((size * 3, size * 3), Image.LANCZOS).crop((size, size, size * 2, size * 2))


def join(a, b, band):
    """a の右端と b の左端を重ねる"""
    t = fade(band)[None, :, None]
    return np.concatenate([a[:, :-band], a[:, -band:] * (1 - t) + b[:, :band] * t, b[:, band:]], 1)


def panorama(left, right, seed, denoise=.72, band=192, repaint=640, words=FAR):
    a, b = (np.asarray(i.convert('RGB'), float) for i in (left, right))
    # 空と森の色を、高さごとの平均でそろえる
    tone = (a.mean(1) + b.mean(1)) / 2
    kernel = np.ones(81) / 81
    for part in (a, b):
        shift = tone - part.mean(1)
        shift = np.stack([np.convolve(np.pad(shift[:, c], 40, 'edge'), kernel, 'valid') for c in range(3)], 1)
        part += shift[:, None]
    round_image = join(join(a, b, band), a[:, :band], band)[:, band:]  # 右端は a の左端の続きで終わる
    image = Image.fromarray(np.clip(round_image, 0, 255).round().astype('uint8'))
    if denoise:
        w, h = image.size
        for seam in (a.shape[1] - band - band // 2, w - band // 2):
            rolled = Image.fromarray(np.roll(np.asarray(image), w // 2 - seam, 1))
            span = 2048 if w > 2048 else w // 16 * 16
            x = (w - span) // 2
            rolled.paste(repaint_middle(rolled.crop((x, 0, x + span, h)), words + PAINT, seed, repaint, denoise), (x, 0))
            image = Image.fromarray(np.roll(np.asarray(rolled), seam - w // 2, 1))
    return image


def cutout(image, trunk=True):
    """白い背景を透明にし、物の大きさに切りそろえる。trunk=False なら下の真ん中の幹も消す"""
    a = np.asarray(image.convert('RGB'), float)
    h, w = a.shape[:2]
    alpha = np.clip((238 - a.min(2)) / 60, 0, 1)
    if not trunk:
        y, x = np.mgrid[:h, :w] / h
        alpha[(y > .64) & (abs(x - .5) < .13) | (y > .77)] = 0
    ys, xs = np.where(alpha > .5)
    box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    a, alpha = a[box], alpha[box]
    # ふちに残る白を、内側の色で置きかえる
    color, known = a * (alpha > .97)[..., None], (alpha > .97).astype(float)
    solid = known > 0
    for _ in range(24):
        around = lambda v: sum(np.roll(v, s, ax) for ax in (0, 1) for s in (-1, 1))
        weight = around(known)
        new = (known == 0) & (weight > 0)
        total = around(color)
        color[new] = total[new] / weight[new][:, None]
        known[new] = 1
    color[known == 0] = a[solid].mean(0)
    # 黄色い葉を緑に寄せ（幹の茶色はそのまま）、暗い所を持ち上げる
    r, g = color[..., 0], color[..., 1]
    leaf = np.clip((g * 1.06 - r) / (g * .06 + 1), 0, 1)
    color[..., 0] = r + (np.minimum(r, g * .8) - r) * leaf
    color = 255 * (color / 255) ** .8
    return Image.fromarray(np.dstack([color, alpha * 255]).round().astype('uint8'), 'RGBA')


def atlas(crown, tuft, fir, oak, whole=False, cell=512, gap=8):
    """木の絵4つを1枚にまとめる（左上：葉の茂み、右上：しげみ、左下：針葉樹、右下：広葉樹の全体）。whole：葉の茂みに幹がない"""
    sheet = np.zeros((cell * 2, cell * 2, 4), 'uint8')
    for i, (image, trunk) in enumerate(((crown, whole), (tuft, True), (fir, True), (oak, True))):
        cut = cutout(image, trunk)
        print('縦横比', round(cut.width / cut.height, 3))
        size = cell - gap * 2
        # 色と透明度を別々に縮める（透明な所の色がにじまないように）
        part = np.dstack([np.asarray(cut.convert('RGB').resize((size, size), Image.LANCZOS)), np.asarray(cut.getchannel('A').resize((size, size), Image.LANCZOS))])
        y, x = i // 2 * cell, i % 2 * cell
        sheet[y:y + cell, x:x + cell] = np.pad(part, ((gap, gap), (gap, gap), (0, 0)), 'edge')
        sheet[y:y + cell, x:x + cell, 3][[0, 1, 2, 3, -1, -2, -3, -4]] = 0
        sheet[y:y + cell, x:x + cell, 3][:, [0, 1, 2, 3, -1, -2, -3, -4]] = 0
    return Image.fromarray(sheet, 'RGBA')


def edge_ratio(a, axis):
    """端どうしの差 ÷ 隣どうしの差の平均。1前後なら継ぎ目は見えない"""
    a = np.moveaxis(np.asarray(a, float), axis, 0)
    return np.abs(a[0] - a[-1]).mean() / np.abs(np.diff(a, axis=0)).mean()


def selftest():
    rng = np.random.default_rng(1)
    y, x = np.mgrid[:512, :512]
    noise = np.asarray(Image.fromarray(rng.integers(0, 255, (128, 128), 'uint8')).resize((512, 512), Image.BICUBIC), float)
    source = np.stack([noise * .4 + x * .2 + y * .1 + c * 10 for c in range(3)], 2)
    image = Image.fromarray(np.clip(source, 0, 255).astype('uint8'))
    result = tile(image, 256)
    for axis in (0, 1):
        before, after = edge_ratio(image, axis), edge_ratio(result, axis)
        print(f'tile axis {axis}: {before:.2f} -> {after:.2f}')
        assert after < 1.4
    wide = np.concatenate([source] * 2, 1)
    p = panorama(Image.fromarray(np.clip(wide, 0, 255).astype('uint8')), Image.fromarray(np.clip(wide[:, ::-1], 0, 255).astype('uint8')), 1, 0)
    ratio = edge_ratio(p, 1)
    print('panorama', p.size, f'{ratio:.2f}')
    assert ratio < 1.6
    print('OK')


def save_new(image, path):
    with open(path, 'xb') as file:
        image.save(file, 'PNG')
    print('作成:', path, image.size, flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['ground', 'far', 'tree', 'tile', 'panorama', 'erase', 'atlas', 'selftest'])
    parser.add_argument('paths', nargs='*')
    parser.add_argument('--seeds', type=int, default=3)
    parser.add_argument('--base', default='stage1')
    parser.add_argument('--place', choices=list(PLACES), default='meadow')
    parser.add_argument('--size', type=int, default=1024)
    args = parser.parse_args()
    words = PLACES[args.place]
    if args.command == 'selftest':
        return selftest()
    if args.command == 'tile':
        source, target = args.paths
        return save_new(tile(Image.open(source), args.size), target)
    if args.command == 'panorama':
        left, right, target = args.paths
        return save_new(panorama(Image.open(left), Image.open(right), random.Random(args.base).randrange(2**31), words=words['far']), target)
    if args.command == 'atlas':
        *sources, target = args.paths
        return save_new(atlas(*map(Image.open, sources), whole=args.place != 'meadow'), target)
    if args.command == 'erase':
        source, target, *boxes = args.paths
        boxes = [tuple(map(int, b.split(','))) for b in boxes]
        return save_new(erase(Image.open(source), boxes, random.Random(args.base).randrange(2**31)), target)
    out = args.paths[0]
    os.makedirs(out, exist_ok=True)
    jobs = {
        'ground': {k: (v, 1024, 1024) for k, v in words['ground'].items()},
        'far': {'far': (words['far'], 2048, 768)},
        'tree': {**{k: (v + PLAIN_BACK, 1024, 1024) for k, v in words.get('tree', {}).items()}, 'bark': (words.get('bark', BARK), 1024, 1024)},
    }[args.command]
    for name, (prompt, w, h) in jobs.items():
        rng = random.Random(f'{args.base}-{name}')
        for _ in range(args.seeds):
            seed = rng.randrange(1, 2**31)
            path = os.path.join(out, f'{name}_{seed}.png')
            if not os.path.exists(path):
                save_new(make(prompt + PAINT, seed, w, h), path)


if __name__ == '__main__':
    main()
