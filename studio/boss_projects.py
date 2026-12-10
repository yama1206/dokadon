"""Editable rigs and immutable game model snapshots."""
from copy import deepcopy
import re
from shutil import copyfile
from uuid import uuid4

import numpy as np
from PIL import Image
from scipy import ndimage
from pipeline import DATA, ROOT, BOSS_VIEWS, save_json

PROJECTS = DATA / 'boss-projects'
TRIALS = DATA / 'boss-trials'
GAME = ROOT / 'img' / '3d' / 'bosses'
FORMS = {'quadruped', 'insect', 'spider', 'hopper', 'snake', 'segmented', 'wyvern', 'human', 'free'}
MOTIONS = {'idle', 'breath', 'walk', 'run', 'turn', 'roar', 'attack', 'flinch', 'fall', 'defeat',
           'takeoff', 'land'}
ENEMY = re.compile(r'[a-z][a-z0-9_]{0,59}')


def number(value, low, high):
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError('数値が範囲外です')


def vector(value, size, low, high):
    if len(value) != size:
        raise ValueError('座標を確認してください')
    for component in value:
        number(component, low, high)


def save(project, assets, jobs, read, token):
    path = PROJECTS / (token(project['id']) + '.json')
    revision = read(path)['revision'] if path.exists() else 0
    if project['revision'] != revision:
        raise ValueError('別の端末で更新されました。保存済み一覧から開き直してください')
    if not ENEMY.fullmatch(project['enemy']) or not 0 < len(project['name'].strip()) <= 80:
        raise ValueError('ボス名と敵IDを確認してください')
    if project['form'] not in FORMS or not set(project['clips']) <= MOTIONS or type(project['template']) is not bool:
        raise ValueError('骨格と動作の種類を確認してください')
    number(project['ground'], -30, 30)
    for view, image in project['images'].items():
        if view not in BOSS_VIEWS or not (assets / (token(image) + '.png')).is_file():
            raise ValueError('画像がありません')
    parts = {token(part['id']): part for part in project['parts']}
    if len(parts) != len(project['parts']) or len(parts) > 48:
        raise ValueError('パーツIDと個数を確認してください（最大48個）')
    for key, part in parts.items():
        if not 0 < len(part['name'].strip()) <= 80:
            raise ValueError('パーツ名を確認してください')
        for field in ('position', 'pivot', 'offset', 'rotation'):
            vector(part[field], 3, -360, 360)
        vector(part['size'], 3, .01, 30)
        vector(part['axis'], 3, -1, 1)
        vector(part['limits'], 2, -360, 360)
        if not any(part['axis']) or not part['limits'][0] <= 0 <= part['limits'][1]:
            raise ValueError('回転軸と可動範囲を確認してください')
        if type(part['mirror']) is not bool:
            raise ValueError('反転設定を確認してください')
        number(part['radius'], 0, 30)
        for view, image in part.get('images', {}).items():
            if view not in BOSS_VIEWS or not (assets / (token(image) + '.png')).is_file():
                raise ValueError('部位の画像がありません')
        for view, box in part['crops'].items():
            vector(box, 4, 0, 1)
            if view not in BOSS_VIEWS or box[2]-box[0] < .005 or box[3]-box[1] < .005:
                raise ValueError('切り抜き範囲を確認してください')
        for field in ('job', 'pending'):
            if part[field]:
                job = read(jobs / token(part[field]) / 'job.json')
                if job['part'] != 'boss' or field == 'job' and job['status'] != 'done':
                    raise ValueError('生成結果を確認してください')
        seen = {key}
        parent = part['parent']
        while parent:
            if parent in seen or parent not in parts:
                raise ValueError('親関節が見つからないか、親子関係が循環しています')
            seen.add(parent)
            parent = parts[parent]['parent']
    for clip in project['clips'].values():
        number(clip['duration'], .1, 30)
        if len(clip['events']) > 24:
            raise ValueError('イベントは動作ごとに24個までです')
        lift = clip.get('lift', [])
        if len(lift) > 64:
            raise ValueError('跳躍のキーフレームは64個までです')
        previous_lift_time = -1
        for time, height in lift:
            number(time, 0, clip['duration'])
            number(height, 0, 10)
            if time <= previous_lift_time:
                raise ValueError('跳躍のキーフレームの時刻を確認してください')
            previous_lift_time = time
        for part, keys in clip['tracks'].items():
            if part not in parts or len(keys) > 64:
                raise ValueError('キーフレームを確認してください')
            previous = -1
            for time, angle in keys:
                number(time, 0, clip['duration'])
                number(angle, -360, 360)
                if time <= previous:
                    raise ValueError('キーフレームの時刻を確認してください')
                previous = time
        for event in clip['events']:
            number(event['time'], 0, clip['duration'])
            number(event['length'], .02, 5)
            number(event['damage'], 0, 500)
            number(event['radius'], .01, 30)
            vector(event['offset'], 3, -30, 30)
            if event['part'] not in parts or event['kind'] not in ('hit', 'dust', 'wave', 'roar'):
                raise ValueError('イベントの関節と種類を確認してください')
    project['revision'] = revision + 1
    PROJECTS.mkdir(parents=True, exist_ok=True)
    save_json(path, project)
    return project


def transparent(image):
    pixels = np.asarray(image)
    if np.any(pixels[..., 3] < 255):
        return image
    blank = (pixels[..., :3].min(axis=2) >= 224) | (pixels[..., 3] == 0)
    edge = np.zeros_like(blank)
    edge[[0, -1], :] = blank[[0, -1], :]
    edge[:, [0, -1]] = blank[:, [0, -1]]
    outside = ndimage.binary_propagation(edge, mask=blank)
    image.putalpha(Image.fromarray(np.where(outside, 0, pixels[..., 3]).astype(np.uint8)))
    return image


def suggest(image, regions):
    image.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
    alpha = transparent(image).getchannel('A')
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError('画像に輪郭がありません')
    x, y, right, bottom = bounds
    width, height = right-x, bottom-y
    boxes = {}
    for key, region in regions.items():
        vector(region, 4, 0, 1)
        a, b, c, d = region
        x0, y0 = round(x+a*width), round(y+b*height)
        box = alpha.crop((x0, y0, round(x+c*width), round(y+d*height))).getbbox()
        if box:
            a, b, c, d = box
            boxes[key] = [max(0,x0+a-2)/image.width, max(0,y0+b-2)/image.height,
                          min(image.width,x0+c+2)/image.width, min(image.height,y0+d+2)/image.height]
    return boxes


def publish(project, jobs, *, trial=False):
    snapshot = deepcopy(project)
    models = [part for part in snapshot['parts'] if part['job']]
    if snapshot['template'] or not models or (not trial and any(part['pending'] for part in snapshot['parts'])):
        raise ValueError('ボスを保存し、生成結果を採用してから登録してください')
    folder = TRIALS / snapshot['id'] if trial else GAME / snapshot['enemy']
    release = folder / uuid4().hex
    sources = {}
    for part in models:
        source = jobs / part['job'] / 'armor.glb'
        with source.open('rb') as handle:
            if handle.read(4) != b'glTF':
                raise ValueError('モデルを開けません')
        sources[part['job']] = source
    release.mkdir(parents=True)
    for job, source in sources.items():
        copyfile(source, release / (job + '.glb'))
    for part in snapshot['parts']:
        if part['job']:
            part['model'] = release.name + '/' + part['job'] + '.glb'
        for key in ('crops', 'job', 'pending', 'images', 'region'):
            part.pop(key, None)
    for key in ('images', 'template', 'revision'):
        snapshot.pop(key)
    snapshot['version'] = 1
    save_json(folder / 'boss.json', snapshot)
    return snapshot

