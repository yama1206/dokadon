"""2.5D hunter sprite production core for DOKADON Studio.

Pure Pillow + numpy (+ scipy.ndimage) so the same code runs from the Studio
server, the batch CLI and the cloud test scripts. Nothing here writes to the
game tree: exports go to a Studio project folder and are copied by the game
side (docs/hunter-2d/STUDIO_INTERFACE.md).
"""
from __future__ import annotations

import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import numpy as np
from PIL import Image
from scipy import ndimage

FORMAT = 'dokadon-hunter2d-project'
VERSION = 1
ATLAS_FORMAT = 'dokadon-hunter2d-atlas'
CELL_W, CELL_H = 256, 512
FOOT = 16          # px from the bottom of a cell to the foot line
HEIGHT = 464       # target figure height in px
LAYOUT = {8: (4, 2), 16: (4, 4), 32: (8, 4)}

# Part catalogue: id, label, bone, armor slot, parent part, optional
PARTS = [
    ('head', '頭', 'head', 'head', 'torso', False),
    ('torso', '胴', 'chest', 'body', None, False),
    ('waist', '腰', 'hips', 'waist', 'torso', False),
    ('upperArmL', '左上腕', 'uArmL', 'arm', 'torso', False),
    ('forearmL', '左前腕', 'fArmL', 'arm', 'upperArmL', False),
    ('handL', '左手', 'handL', 'arm', 'forearmL', False),
    ('upperArmR', '右上腕', 'uArmR', 'arm', 'torso', False),
    ('forearmR', '右前腕', 'fArmR', 'arm', 'upperArmR', False),
    ('handR', '右手', 'handR', 'arm', 'forearmR', False),
    ('thighL', '左太もも', 'thighL', 'leg', 'waist', False),
    ('shinL', '左すね', 'shinL', 'leg', 'thighL', False),
    ('footL', '左足', 'footL', 'leg', 'shinL', False),
    ('thighR', '右太もも', 'thighR', 'leg', 'waist', False),
    ('shinR', '右すね', 'shinR', 'leg', 'thighR', False),
    ('footR', '右足', 'footR', 'leg', 'shinR', False),
    ('earL', '左耳', 'head', 'head', 'head', True),
    ('earR', '右耳', 'head', 'head', 'head', True),
    ('ribbon', 'リボン・紐', 'chest', 'body', 'torso', True),
    ('fur', '毛皮・腰布', 'hips', 'waist', 'waist', True),
]


def layout(count):
    if count not in LAYOUT:
        raise ValueError('方向数は8・16・32のいずれかです')
    return LAYOUT[count]


def angle_of(index, count):
    return round(index * 360 / count, 4)


def source_index(index, count, base=8):
    """Index in the base set when this direction is an original, else None."""
    step = count // base
    return index // step if index % step == 0 else None


def load_rgba(path_or_image):
    image = path_or_image if isinstance(path_or_image, Image.Image) else Image.open(path_or_image)
    return image.convert('RGBA')


def split_atlas(image, count):
    cols, rows = layout(count)
    image = load_rgba(image)
    if image.size != (cols * CELL_W, rows * CELL_H):
        raise ValueError(f'{count}方向アトラスは{cols * CELL_W}×{rows * CELL_H}です（実際 {image.width}×{image.height}）')
    return [image.crop(((i % cols) * CELL_W, (i // cols) * CELL_H,
                        (i % cols + 1) * CELL_W, (i // cols + 1) * CELL_H)) for i in range(count)]


# ---------------------------------------------------------------- matte

def remove_background(image, tolerance=28, feather=1.2):
    """Make the background transparent.

    Keeps existing transparency. Otherwise floods from the border over pixels
    close to the dominant border colour, so white inside the figure (fur,
    petals) survives as long as it is enclosed by outline.
    """
    image = load_rgba(image)
    rgba = np.asarray(image).astype(np.float32)
    alpha = rgba[..., 3]
    border = np.concatenate([rgba[0], rgba[-1], rgba[:, 0], rgba[:, -1]])
    if (border[:, 3] < 8).mean() > .9:
        return image  # already transparent
    key = np.median(border[:, :3], axis=0)
    distance = np.sqrt(((rgba[..., :3] - key) ** 2).sum(-1))
    candidate = distance <= tolerance
    labels, _ = ndimage.label(candidate)
    edge_labels = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    background = np.isin(labels, edge_labels[edge_labels > 0])
    # Soft edge: fade pixels next to the background by colour distance.
    near = ndimage.binary_dilation(background, iterations=2) & ~background
    soft = np.clip((distance - tolerance * .5) / max(tolerance, 1), 0, 1)
    new_alpha = np.where(background, 0, np.where(near, np.minimum(alpha, soft * 255), alpha))
    if feather:
        blurred = ndimage.gaussian_filter(new_alpha, feather)
        new_alpha = np.where(near, blurred, new_alpha)
    rgba[..., 3] = np.clip(new_alpha, 0, 255)
    # Remove the key colour halo from semi transparent edge pixels.
    a = rgba[..., 3:4] / 255
    mix = np.clip(a, .05, 1)
    rgba[..., :3] = np.where(a < .98, np.clip((rgba[..., :3] - key * (1 - mix)) / mix, 0, 255), rgba[..., :3])
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA')


def split_sheet(image, expected=None, tolerance=28):
    """Find the figures on one sheet (grid of directions) in reading order.

    Works on transparent or plain-background sheets. Figures are connected
    components (after a small dilation so tassels stay attached), ordered
    row by row (top to bottom), left to right inside a row.
    """
    image = remove_background(load_rgba(image), tolerance)
    alpha = np.asarray(image)[..., 3] > 24
    labels, n = ndimage.label(ndimage.binary_dilation(alpha, iterations=6))
    if not n:
        raise ValueError('シートに人物が見つかりません')
    sizes = ndimage.sum(alpha, labels, range(1, n + 1))
    keep = [i for i in np.argsort(sizes)[::-1] if sizes[i] > sizes.max() * .2]
    if expected:
        keep = keep[:expected]
        if len(keep) < expected:
            raise ValueError(f'人物が{len(keep)}体しか見つかりません（{expected}体必要）')
    boxes = ndimage.find_objects(labels)
    items = []
    for i in keep:
        sy, sx = boxes[i]
        items.append(((sy.start + sy.stop) / 2, (sx.start + sx.stop) / 2, i, sy, sx))
    items.sort()
    height = np.median([it[3].stop - it[3].start for it in items])
    rows, row = [], []
    for it in items:
        if row and it[0] - row[0][0] > height * .5:
            rows.append(row)
            row = []
        row.append(it)
    rows.append(row)
    out = []
    rgba = np.asarray(image)
    for row in rows:
        for _, _, i, sy, sx in sorted(row, key=lambda t: t[1]):
            crop = rgba[sy, sx].copy()
            crop[..., 3] = np.where(labels[sy, sx] == i + 1, crop[..., 3], 0)
            out.append(Image.fromarray(crop, 'RGBA'))
    return out, [len(r) for r in rows]


def fits_cell(image, scale=None, height=HEIGHT):
    m = measure(image)
    s = scale or height / m['height']
    return m['width'] * s <= CELL_W - 4, round(m['width'] * s)


# ------------------------------------------------------------ measuring

def measure(image, threshold=24):
    """Silhouette metrics in cell pixels: bbox, foot line and foot centre."""
    a = np.asarray(load_rgba(image))[..., 3]
    ys, xs = np.nonzero(a > threshold)
    if not len(ys):
        return None
    top, bottom, left, right = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    band = a[max(top, bottom - max(4, (bottom - top) // 12)):bottom] > threshold
    cols = np.nonzero(band.any(0))[0]
    foot_x = float(cols.mean()) if len(cols) else (left + right) / 2
    weight = (a > threshold).astype(np.float32)
    cx = float((weight.sum(0) * np.arange(a.shape[1])).sum() / weight.sum())
    return {'bbox': [left, top, right, bottom], 'height': bottom - top, 'width': right - left,
            'foot': bottom, 'footX': round(foot_x, 2), 'centerX': round(cx, 2),
            'opaque': int((a > threshold).sum())}


def normalize(image, scale=None, foot=FOOT, height=HEIGHT, center='foot'):
    """Fit a figure into a 256×512 cell with a common scale and foot line.

    scale: pixels-per-source-pixel; when None the figure height becomes
    `height`. Use one scale for every direction of a set (see shared_scale).
    """
    image = load_rgba(image)
    m = measure(image)
    if not m:
        raise ValueError('不透明な画素がありません')
    left, top, right, bottom = m['bbox']
    crop = image.crop((left, top, right, bottom))
    s = scale or height / m['height']
    size = (max(1, round(crop.width * s)), max(1, round(crop.height * s)))
    crop = crop.resize(size, Image.LANCZOS)
    anchor = (m['footX'] if center == 'foot' else m['centerX']) - left
    x = round(CELL_W / 2 - anchor * s)
    y = CELL_H - foot - size[1]
    cell = Image.new('RGBA', (CELL_W, CELL_H), (0, 0, 0, 0))
    cell.alpha_composite(crop, (max(0, x), max(0, y)), (max(0, -x), max(0, -y)))
    return cell


def shared_scale(images, height=HEIGHT):
    heights = [m['height'] for m in map(measure, images) if m]
    if not heights:
        raise ValueError('画像がありません')
    return height / float(np.median(heights))


def check_cell(image, reference_height=None):
    """Return a list of (level, message) for one direction cell."""
    issues = []
    image = load_rgba(image)
    if image.size != (CELL_W, CELL_H):
        issues.append(('error', f'セルは{CELL_W}×{CELL_H}が必要です（{image.width}×{image.height}）'))
        return issues
    a = np.asarray(image)[..., 3]
    m = measure(image)
    if not m:
        return [('error', '画像が空です')]
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    if (edge > 24).mean() > .02:
        issues.append(('error', '背景が透過されていないか、人物がセルの端で切れています'))
    if (a > 0).mean() > .85:
        issues.append(('error', '背景が透過されていません'))
    foot_error = (CELL_H - FOOT) - m['foot']
    if abs(foot_error) > 2:
        issues.append(('warn', f'足元が基準線から{foot_error:+d}px'))
    ref = reference_height or HEIGHT
    if abs(m['height'] - ref) / ref > .04:
        issues.append(('warn', f'身長 {m["height"]}px（基準 {round(ref)}px）'))
    if abs(m['footX'] - CELL_W / 2) > 6:
        issues.append(('warn', f'足元の中心が{m["footX"] - CELL_W / 2:+.0f}pxずれています'))
    semi = ((a > 16) & (a < 232)).sum() / max(1, m['opaque'])
    if semi > .18:
        issues.append(('warn', f'半透明の画素が多い（{semi:.0%}）。二重像やぼけの可能性'))
    return issues


# --------------------------------------------------------------- atlas

def build_atlas(cells, count):
    cols, rows = layout(count)
    if len(cells) != count:
        raise ValueError('方向数と画像数が一致しません')
    atlas = Image.new('RGBA', (cols * CELL_W, rows * CELL_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        if cell is None:
            raise ValueError(f'方向{i}の画像がありません')
        cell = load_rgba(cell)
        if cell.size != (CELL_W, CELL_H):
            raise ValueError(f'方向{i}のセル寸法が違います')
        atlas.paste(cell, ((i % cols) * CELL_W, (i // cols) * CELL_H))
    return atlas


def atlas_metadata(project, count):
    cols, rows = layout(count)
    slots = project['slots']
    return {
        'format': ATLAS_FORMAT, 'version': VERSION, 'set': project['set'],
        'directions': count, 'columns': cols, 'rows': rows,
        'cell': {'w': CELL_W, 'h': CELL_H}, 'size': {'w': cols * CELL_W, 'h': rows * CELL_H},
        'foot': {'fromBottom': FOOT, 'height': HEIGHT}, 'order': 'front=0, clockwise, row-major',
        'turn': project.get('turn', 'right'),
        'frames': [{'index': s['index'], 'angle': angle_of(s['index'], count),
                    'rect': [(s['index'] % cols) * CELL_W, (s['index'] // cols) * CELL_H, CELL_W, CELL_H],
                    'source': s.get('method', 'source'), 'from': s.get('from'),
                    'mirroredFrom': s.get('mirroredFrom'), 'status': s.get('status')}
                   for s in slots],
    }


def export_name(set_name, count):
    return f'{set_name}.png' if count == 8 else f'{set_name}_{count}.png'


# ------------------------------------------------- optical flow interpolation

def _premul(image):
    a = np.asarray(load_rgba(image)).astype(np.float32) / 255
    out = a.copy()
    out[..., :3] *= a[..., 3:4]
    return out


def _unpremul(p):
    out = p.copy()
    alpha = np.clip(out[..., 3:4], 1e-4, 1)
    out[..., :3] = np.where(out[..., 3:4] > 1e-3, out[..., :3] / alpha, 0)
    return Image.fromarray(np.clip(out * 255 + .5, 0, 255).astype(np.uint8), 'RGBA')


def _warp(image, flow):
    """Backward warp: out(x) = image(x + flow(x)). flow[...,0]=dx, [...,1]=dy."""
    h, w = image.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    coords = [yy + flow[..., 1], xx + flow[..., 0]]
    return np.stack([ndimage.map_coordinates(image[..., c], coords, order=1, mode='constant', cval=0)
                     for c in range(image.shape[2])], -1)


def _features(p):
    # premultiplied colour + strongly weighted alpha so silhouettes drive the flow
    return np.concatenate([p[..., :3], p[..., 3:4] * 2.0], -1)


def optical_flow(a, b, levels=5, iterations=6, sigma=4.0, smooth=2.0):
    """Dense flow a->b (b(x+F) ≈ a(x)) by pyramidal Lucas–Kanade on features."""
    fa, fb = _features(a), _features(b)
    pyramid = [(fa, fb)]
    for _ in range(levels - 1):
        fa = ndimage.zoom(ndimage.gaussian_filter(fa, (1, 1, 0)), (.5, .5, 1), order=1)
        fb = ndimage.zoom(ndimage.gaussian_filter(fb, (1, 1, 0)), (.5, .5, 1), order=1)
        if min(fa.shape[:2]) < 12:
            break
        pyramid.append((fa, fb))
    flow = None
    for fa, fb in reversed(pyramid):
        h, w = fa.shape[:2]
        if flow is None:
            flow = np.zeros((h, w, 2), np.float32)
        else:
            flow = np.stack([ndimage.zoom(flow[..., c], (h / flow.shape[0], w / flow.shape[1]), order=1) * 2
                             for c in range(2)], -1)[:h, :w]
        for _ in range(iterations):
            wb = _warp(fb, flow)
            gy, gx = np.gradient((wb + fa) / 2, axis=(0, 1))
            it = wb - fa
            s = lambda v: ndimage.gaussian_filter(v.sum(-1), sigma)
            ixx, iyy, ixy = s(gx * gx) + 1e-3, s(gy * gy) + 1e-3, s(gx * gy)
            ixt, iyt = s(gx * it), s(gy * it)
            det = ixx * iyy - ixy * ixy
            du = -(iyy * ixt - ixy * iyt) / det
            dv = -(ixx * iyt - ixy * ixt) / det
            step = np.stack([du, dv], -1)
            step = np.clip(step, -2, 2)
            flow = flow + step
            flow = np.stack([ndimage.gaussian_filter(flow[..., c], smooth) for c in range(2)], -1)
    return flow


def interpolate_flow(image_a, image_b, t=.5):
    """Motion-compensated in-between (not a crossfade).

    Bidirectional flow, intermediate flow approximation (Jiang et al. 2018,
    Super SloMo eq. 4) and occlusion-aware blending by warped alpha.
    """
    a, b = _premul(image_a), _premul(image_b)
    f_ab = optical_flow(a, b)
    f_ba = optical_flow(b, a)
    f_t0 = -(1 - t) * t * f_ab + t * t * f_ba
    f_t1 = (1 - t) * (1 - t) * f_ab - t * (1 - t) * f_ba
    wa, wb = _warp(a, f_t0), _warp(b, f_t1)
    va, vb = (1 - t) * (wa[..., 3:4] + 1e-3), t * (wb[..., 3:4] + 1e-3)
    blend = (va * wa + vb * wb) / (va + vb)
    # Alpha: keep the silhouette crisp, do not average two silhouettes.
    alpha = np.maximum(wa[..., 3], wb[..., 3]) * ((wa[..., 3] > .5) | (wb[..., 3] > .5)) + \
        np.minimum(wa[..., 3], wb[..., 3]) * ~((wa[..., 3] > .5) | (wb[..., 3] > .5))
    colour = blend[..., :3] / np.clip(blend[..., 3:4], 1e-4, None) * alpha[..., None]
    out = np.concatenate([colour, alpha[..., None]], -1)
    quality = {
        'consistency': round(float(np.abs(wa - wb)[..., :3].sum(-1)[alpha > .5].mean()) if (alpha > .5).any() else 1, 4),
        'meanFlow': round(float(np.hypot(f_ab[..., 0], f_ab[..., 1])[a[..., 3] > .5].mean()), 2),
    }
    return _unpremul(out), quality


def crossfade(image_a, image_b, t=.5):
    """Reference only: used to show the user what NOT to accept."""
    return Image.blend(load_rgba(image_a), load_rgba(image_b), t)


def unexplained(candidate, image_a, image_b, threshold=.35):
    """Share of figure pixels that neither neighbour explains by motion.

    Flow-warps each neighbour onto the candidate and keeps the smaller colour
    residual per pixel. Ghosts, melted limbs and smears cannot be reached by
    moving either source image, whatever method produced the candidate (RIFE
    included). Calibrated on forest_rabbit: clean 0.5–4 %, broken 10–20 %.
    """
    pc = _premul(candidate)
    residual = None
    for source in (image_a, image_b):
        p = _premul(source)
        r = np.abs(_warp(p, optical_flow(pc, p)) - pc).sum(-1)
        residual = r if residual is None else np.minimum(residual, r)
    mask = pc[..., 3] > .5
    return float((residual[mask] > threshold).mean()) if mask.any() else 1.0


def quality_score(candidate, image_a, image_b, motion_check=True):
    """Heuristics that flag ghosting / melted silhouettes for review."""
    c = np.asarray(load_rgba(candidate))[..., 3] / 255
    a = np.asarray(load_rgba(image_a))[..., 3] / 255
    b = np.asarray(load_rgba(image_b))[..., 3] / 255
    semi = float(((c > .1) & (c < .9)).sum() / max(1, (c > .1).sum()))
    base_semi = float(((a > .1) & (a < .9)).sum() / max(1, (a > .1).sum()))
    area = (c > .5).sum() / max(1, ((a > .5).sum() + (b > .5).sum()) / 2)
    flags = []
    if semi > base_semi + .08:
        flags.append('二重像・ぼけの疑い（半透明が多い）')
    if not .85 <= area <= 1.15:
        flags.append(f'シルエットの面積が{area:.0%}')
    ys = np.nonzero((c > .5).any(1))[0]
    ya = np.nonzero((a > .5).any(1))[0]
    if len(ys) and len(ya) and abs((ys.max() - ys.min()) - (ya.max() - ya.min())) > 12:
        flags.append('身長が変化')
    result = {'semi': round(semi, 4), 'area': round(float(area), 4)}
    if motion_check:
        miss = unexplained(candidate, image_a, image_b)
        result['unexplained'] = round(miss, 4)
        if miss > .06:
            flags.append(f'前後の方向から説明できない画素が{miss:.0%}（溶け・にじみ・二重像の疑い）')
    return {**result, 'flags': flags, 'ok': not flags}


# ------------------------------------------------------------------ RIFE

def rife_executable():
    """Locate rife-ncnn-vulkan: env DOKADON_RIFE, Studio tools folder or PATH."""
    candidates = [os.environ.get('DOKADON_RIFE', '')]
    data = os.environ.get('DOKADON_STUDIO_DATA') or (Path(os.environ['LOCALAPPDATA']) / 'DOKADON Studio'
                                                     if os.environ.get('LOCALAPPDATA') else None)
    if data:
        for name in ('rife-ncnn-vulkan.exe', 'rife-ncnn-vulkan'):
            candidates.extend(str(p) for p in Path(data, 'tools').glob('rife-ncnn-vulkan*/' + name))
    candidates.append(shutil.which('rife-ncnn-vulkan') or '')
    return next((c for c in candidates if c and Path(c).is_file()), None)


def interpolate_rife(image_a, image_b, model='rife-v4.6', executable=None, gpu='auto', timeout=180):
    """RIFE middle frame (t=0.5) with alpha.

    RIFE works on RGB, so colour is interpolated premultiplied over black and
    the alpha channel is interpolated as a separate grey image, then combined.
    """
    exe = executable or rife_executable()
    if not exe:
        raise FileNotFoundError('RIFE（rife-ncnn-vulkan）が見つかりません。studio/install-rife.ps1 を実行してください')
    with tempfile.TemporaryDirectory(prefix='dokadon-rife-') as tmp:
        tmp = Path(tmp)
        for name, image in (('a', image_a), ('b', image_b)):
            p = _premul(image)
            Image.fromarray((p[..., :3] * 255 + .5).astype(np.uint8), 'RGB').save(tmp / f'{name}_rgb.png')
            alpha = (p[..., 3] * 255 + .5).astype(np.uint8)
            Image.merge('RGB', [Image.fromarray(alpha)] * 3).save(tmp / f'{name}_a.png')
        models = Path(exe).parent / model
        for kind in ('rgb', 'a'):
            command = [exe, '-0', str(tmp / f'a_{kind}.png'), '-1', str(tmp / f'b_{kind}.png'),
                       '-o', str(tmp / f'm_{kind}.png'), '-m', str(models)]
            if gpu != 'auto':
                command += ['-g', str(gpu)]
            done = subprocess.run(command, capture_output=True, text=True, timeout=timeout,
                                  creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            if done.returncode or not (tmp / f'm_{kind}.png').is_file():
                raise RuntimeError('RIFEの実行に失敗しました: ' + (done.stderr or done.stdout)[-400:])
        rgb = np.asarray(Image.open(tmp / 'm_rgb.png').convert('RGB')).astype(np.float32) / 255
        alpha = np.asarray(Image.open(tmp / 'm_a.png').convert('L')).astype(np.float32) / 255
    return _unpremul(np.concatenate([rgb, alpha[..., None]], -1))


def interpolate(image_a, image_b, t=.5, method='flow', **options):
    """Return (image, info). RIFE gives t=.5 only; other t recurse."""
    if method == 'rife':
        if abs(t - .5) < 1e-6:
            return interpolate_rife(image_a, image_b, **options), {'method': 'rife', 'model': options.get('model', 'rife-v4.6')}
        middle, _ = interpolate(image_a, image_b, .5, 'rife', **options)
        if t < .5:
            return interpolate(image_a, middle, t * 2, 'rife', **options)
        return interpolate(middle, image_b, (t - .5) * 2, 'rife', **options)
    if method == 'flow':
        image, quality = interpolate_flow(image_a, image_b, t)
        return image, {'method': 'flow', **quality}
    raise ValueError('補間方法は rife か flow です')


# --------------------------------------------------------------- projects

def new_project(project_id, name, set_name, count=8, turn='right'):
    layout(count)
    return {
        'format': FORMAT, 'version': VERSION, 'id': project_id, 'name': name, 'set': set_name,
        'directions': count, 'turn': turn,
        'cell': {'w': CELL_W, 'h': CELL_H, 'foot': FOOT, 'height': HEIGHT},
        'settings': {'matteTolerance': 28, 'interpolation': 'rife', 'rifeModel': 'rife-v4.6',
                     'mirrorLeft': False, 'normalize': 'shared'},
        'slots': [empty_slot(i, count) for i in range(count)],
        'skeleton': {'joints': {}, 'parents': {p[0]: p[4] for p in PARTS}},
        'parts': {'defs': [{'id': p[0], 'label': p[1], 'bone': p[2], 'slot': p[3], 'parent': p[4],
                            'optional': p[5]} for p in PARTS], 'directions': {}},
    }


def empty_slot(index, count):
    base = source_index(index, count)
    return {'index': index, 'angle': angle_of(index, count), 'kind': 'original' if base is not None else 'between',
            'baseIndex': base, 'image': None, 'status': 'missing', 'method': None, 'from': None, 'quality': None}


def resize_directions(project, count):
    """Change 8/16/32 keeping originals at their equivalent indices."""
    old = project['directions']
    layout(count)
    by_angle = {round(s['angle'], 3): s for s in project['slots']}
    slots = []
    for i in range(count):
        slot = empty_slot(i, count)
        previous = by_angle.get(round(angle_of(i, count), 3))
        if previous and previous.get('image'):
            slot.update({k: previous[k] for k in ('image', 'status', 'method', 'from', 'quality', 'mirroredFrom') if k in previous})
            slot['index'] = i
        slots.append(slot)
    project['directions'] = count
    project['slots'] = slots
    return old


def neighbours(index, count, filled):
    """Nearest filled originals/approved slots on both sides: (i0, i1, t)."""
    left = next(((index - k) % count for k in range(1, count) if (index - k) % count in filled), None)
    right = next(((index + k) % count for k in range(1, count) if (index + k) % count in filled), None)
    if left is None or right is None:
        return None
    span = (right - left) % count
    return left, right, ((index - left) % count) / span


def mirror_index(index, count):
    return (count - index) % count


def save_project(folder, project):
    folder.mkdir(parents=True, exist_ok=True)
    tmp = folder / 'project.json.tmp'
    tmp.write_text(json.dumps(project, ensure_ascii=False, indent=1), encoding='utf-8')
    tmp.replace(folder / 'project.json')
