"""Read sheets with columns for head, body, upper arms, forearms, waist and legs."""
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage


# Left and right are from the wearer's perspective.
ROW_PARTS = {
    'front': [('head',), ('body',), ('upperArmR', 'upperArmL'), ('armR', 'armL'),
              ('waist',), ('legR', 'legL')],
    'side': [('head',), ('body',), ('upperArmL', 'upperArmR'), ('armL', 'armR'),
             ('waist',), ('legL', 'legR')],
    'back': [('head',), ('body',), ('upperArmL', 'upperArmR'), ('armL', 'armR'),
             ('waist',), ('legL', 'legR')],
}


def read_sheet(image):
    preview = image.copy()
    preview.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
    width, height = preview.size
    white = Image.new('RGBA', preview.size, 'white')
    ink = np.asarray(ImageOps.grayscale(Image.alpha_composite(white, preview))) < 225
    labels, _ = ndimage.label(ink, structure=np.ones((3, 3)))
    boxes = []
    for y, x in ndimage.find_objects(labels):
        if y.stop - y.start >= height * .11 and x.stop - x.start >= width * .025:
            boxes.append((x.start, y.start, x.stop, y.stop))

    invalid = ValueError('部位を分離できませんでした。白背景または透明背景に、部位を離して正面・側面・背面の順で並べてください。')
    if not boxes:
        raise invalid
    row_gap = np.median([y1 - y0 for _, y0, _, y1 in boxes]) * .45
    rows = []
    previous = -height
    for box in sorted(boxes, key=lambda b: b[1] + b[3]):
        center = (box[1] + box[3]) / 2
        if center - previous > row_gap:
            rows.append([])
        rows[-1].append(box)
        previous = center
    if [len(row) for row in rows] != [9, 6, 9]:
        raise invalid

    crops = {}
    columns = []
    pad = max(2, round(min(width, height) * .004))
    for (view, groups), row in zip(ROW_PARTS.items(), rows):
        ordered = iter(sorted(row))
        view_columns = []
        for parts in groups:
            group = [next(ordered) for _ in parts] if view != 'side' else [next(ordered)]
            view_columns.append((group[0][0], group[-1][2]))
            for part, (x0, y0, x1, y1) in zip(parts, group if view != 'side' else group * len(parts)):
                crops.setdefault(part, {})[view] = [
                    max(0, x0-pad)/width, max(0, y0-pad)/height,
                    min(width, x1+pad)/width, min(height, y1+pad)/height,
                ]
        columns.append(view_columns)
    for aligned in zip(*columns):
        if max(left for left, _ in aligned) >= min(right for _, right in aligned):
            raise invalid

    # Flood only edge-connected white so pale details inside armor outlines survive.
    pixels = np.asarray(image)
    background = (pixels[..., :3].min(axis=2) >= 224) | (pixels[..., 3] == 0)
    edge = np.zeros_like(background)
    edge[[0, -1], :] = background[[0, -1], :]
    edge[:, [0, -1]] = background[:, [0, -1]]
    outside = ndimage.binary_propagation(edge, mask=background)
    image.putalpha(Image.fromarray(np.where(outside, 0, pixels[..., 3]).astype(np.uint8)))
    return crops


def boss_sheet_boxes(image, *, count):
    preview = image.convert('RGBA')
    preview.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
    pixels = np.asarray(preview)
    ink = (pixels[..., 3] > 64) & (pixels[..., :3].min(axis=2) < 224)
    total = np.count_nonzero(ink)
    if min(preview.size) < 24 or total < 50:
        raise ValueError('ボス画像が見つかりません')

    def divisions(counts):
        size = len(counts)
        cuts = []
        for fraction in (i / count for i in range(1, count)):
            target = int(size * fraction)
            radius = int(size * .4 / count)
            candidates = range(target - radius, target + radius + 1)
            cut = min(candidates, key=lambda i: (counts[i], abs(i-target)))
            if counts[cut] > max(2, counts.max() * .025):
                return None
            cuts.append(cut)
        return cuts

    layouts = [(0, divisions(ink.sum(axis=0))), (1, divisions(ink.sum(axis=1)))]
    layouts.sort(key=lambda layout: preview.size[layout[0]], reverse=True)
    for axis, cuts in layouts:
        if cuts is None:
            continue
        size = preview.size[axis]
        boxes = []
        edges = [0, *cuts, size]
        for start, end in zip(edges, edges[1:]):
            window = ink[:, start:end] if axis == 0 else ink[start:end, :]
            if np.count_nonzero(window) < total * .12:
                break
            boxes.append([start/size, 0, end/size, 1] if axis == 0 else [0, start/size, 1, end/size])
        if len(boxes) == count:
            return boxes
    raise ValueError('4方向を分けられませんでした。余白を置いて並べるか、画像を4枚に分けてください')
