"""人の動きを測ったデータ（CMU Graphics Lab Motion Capture Database のBVH）から、狩人の歩きと走りを作る。

    python tools/gait-from-mocap.py BVHのフォルダー [出力先]

BVHは https://github.com/una-dinosauria/cmu-mocap の data/035/35_01.bvh、data/016/16_35.bvh、data/016/16_46.bvh。
出どころと利用条件は docs/hunter-3d/MOTIONS.md。numpy だけを使う。

できる物（img/3d/hunter/motions/ の walk・jog・run・sprint）は1周期ぶんの繰り返しで、
左足が地面に着くのが 1/4、右足が 3/4 の所。extras.gait.stride は1周期で進む長さ（m）。
ゲームは進んだ距離から位相を決めるので、足がすべらず、足音も同じ位相で鳴る。
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

# 出力名: 元のBVH、歩幅の倍率、前傾の追加（ラジアン）
GAITS = {
    'walk': ('35_01', 1.0, 0),
    'jog': ('16_35', 1.0, .04),
    'run': ('16_46', 1.14, .09),
    'sprint': ('16_46', 1.32, .17),
}
SAMPLES = 32
# lib/jsm/kajutou/hunter-rig.js の FEMALE_SK・MALE_SK と同じ寸法（足は男女共通）
HIP, THIGH, SHIN, HIP_X = 1.04, .445, .476, .113
LEG = THIGH + SHIN
# 足首から見た、かかとと親指の付け根。つま先は wardrobe.js が地面に沿わせる
SOFT = 3.5  # 着地と蹴り出しで、ひざと足首が一瞬で折れないようにする幅（1周期を128とする）
HEEL, BALL = np.array([0, -.121, -.045]), np.array([0, -.121, .075])
PALM = (.62, .83)  # hunter-motions.js の PALM と同じ
JOINTS = ['motionRoot', 'hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'fArmL', 'handL', 'uArmR', 'fArmR', 'handR',
          'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
PARENT = {'hips': 'motionRoot', 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
          **{part + s: parent + (s if parent != 'chest' and parent != 'hips' else '') for s in 'LR' for part, parent in
             (('uArm', 'chest'), ('fArm', 'uArm'), ('hand', 'fArm'), ('thigh', 'hips'), ('shin', 'thigh'), ('foot', 'shin'))}}


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def turn(axis, angle):
    """軸まわりの回転行列。angle は配列でもよい。"""
    angle = np.asarray(angle, float)
    x, y, z = np.eye(3)[axis]
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle)[..., None, None] * k + (1 - np.cos(angle))[..., None, None] * (k @ k)


def frame(x, y):
    """y をそのまま使い、x をそれに直角にした向き。"""
    y = unit(y)
    x = unit(x - np.sum(x * y, -1, keepdims=True) * y)
    return np.stack([x, y, np.cross(x, y)], -1)


def average(m):
    """足して平均した行列を、いちばん近い回転へ戻す。"""
    u, _, vt = np.linalg.svd(m)
    fix = np.ones(u.shape[:-1])
    fix[..., 2] = np.linalg.det(u @ vt)
    return (u * fix[..., None, :]) @ vt


def soften(values, width):
    """くり返しの時間方向に、となりのコマとなじませる。"""
    reach = int(width * 3)
    bell = np.exp(-.5 * (np.arange(-reach, reach + 1) / width) ** 2)
    return sum(np.roll(values, k, 0) * w for k, w in zip(range(-reach, reach + 1), bell / bell.sum()))


def quaternion(m):
    """回転行列から x,y,z,w。となりの時刻と符号をそろえる。"""
    out = np.empty(m.shape[:-2] + (4,))
    for i, r in enumerate(m):
        k = np.array([[r[0, 0] - r[1, 1] - r[2, 2], 0, 0, 0], [r[0, 1] + r[1, 0], r[1, 1] - r[0, 0] - r[2, 2], 0, 0],
                      [r[0, 2] + r[2, 0], r[1, 2] + r[2, 1], r[2, 2] - r[0, 0] - r[1, 1], 0],
                      [r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1], np.trace(r)]])
        q = np.linalg.eigh(k)[1][:, -1]
        out[i] = -q if i and q @ out[i - 1] < 0 else q
    return out


def read_bvh(path):
    lines = path.read_text().splitlines()
    names, parents, offsets, channels, stack, i = [], [], [], [], [], 0
    while not lines[i].startswith('MOTION'):
        w = lines[i].split()
        if w and w[0] in ('ROOT', 'JOINT'):
            names.append(w[1]); parents.append(next((s for s in reversed(stack) if s is not None), None))
            offsets.append(None); channels.append([]); current = len(names) - 1
        elif w and w[0] == 'End':
            current = None
        elif w and w[0] == '{':
            stack.append(current)
        elif w and w[0] == '}':
            stack.pop()
        elif w and w[0] == 'OFFSET' and stack[-1] is not None:
            offsets[stack[-1]] = np.array([float(v) for v in w[1:]])
        elif w and w[0] == 'CHANNELS':
            channels[stack[-1]] = w[2:]
        i += 1
    step = float(lines[i + 2].split()[-1])
    data = np.array([[float(v) for v in line.split()] for line in lines[i + 3:] if line.strip()])[1:]  # 最初の1コマは測定前の姿勢
    turns, points, k = {}, {}, 0
    for name, parent, offset, use in zip(names, parents, offsets, channels):
        r, p = np.tile(np.eye(3), (len(data), 1, 1)), np.tile(offset, (len(data), 1))
        for channel in use:
            axis = 'XYZ'.index(channel[0])
            if 'position' in channel:
                p[:, axis] = data[:, k]
            else:
                r = r @ turn(axis, np.radians(data[:, k]))
            k += 1
        if parent is None:
            turns[name], points[name] = r, p
        else:
            up = names[parent]
            turns[name] = turns[up] @ r
            points[name] = points[up] + np.einsum('nij,nj->ni', turns[up], p)
    return step, turns, points, dict(zip(names, offsets))


MIRROR = np.diag([-1., 1, 1])


def one_cycle(path):
    """進む向きを +z にそろえ、くり返しの1周期を切り出して、左右を対称にする。長さは脚の長さを1とする。"""
    step, turns, points, offsets = read_bvh(path)
    leg = np.linalg.norm(offsets['LeftLeg']) + np.linalg.norm(offsets['LeftFoot'])
    hips = points['Hips']
    way = hips[-1] - hips[0]
    heading = turn(1, -np.arctan2(way[0], way[2]))
    points = {n: p @ heading.T / leg for n, p in points.items()}
    turns = {n: heading @ r for n, r in turns.items()}
    hips = points['Hips']
    rel = points['LeftFoot'][:, 2] - points['RightFoot'][:, 2]
    size = min(range(round(.5 / step), min(round(1.3 / step), len(rel) - 4)),
               key=lambda n: np.mean((rel[n:] - rel[:-n]) ** 2) + .02 * n * step * np.var(rel))
    first = (len(rel) - size) // 2
    speed = (hips[-1, 2] - hips[0, 2]) / (len(hips) - 1)
    sway = hips[:, 0] - np.linspace(*np.polyval(np.polyfit(range(len(hips)), hips[:, 0], 1), [0, len(hips) - 1]), len(hips))
    origin = np.stack([hips[:, 0] - sway, np.zeros(len(hips)), hips[0, 2] + speed * np.arange(len(hips))], -1)
    grid = first + size * np.arange(SAMPLES * 4) / (SAMPLES * 4)

    def loop(values):
        """始めと終わりのずれを1周期に分けてならす。"""
        shape = values.shape
        flat = values.reshape(len(values), -1)
        at = lambda t: np.stack([np.interp(t, range(len(flat)), c) for c in flat.T], -1)
        ease = ((grid - first) / size)[:, None]
        return (at(grid) - (at(np.array([first + size])) - at(np.array([first]))) * (ease - .5)).reshape((-1,) + shape[1:])

    points = {n: loop(p - origin) for n, p in points.items()}
    turns = {n: average(loop(r)) for n, r in turns.items()}
    half = SAMPLES * 2
    swap = lambda n: n.replace('Left', '*').replace('Right', 'Left').replace('*', 'Right')
    even = {n: (p + np.roll(points[swap(n)], half, 0) * [-1, 1, 1]) / 2 for n, p in points.items() if swap(n) in points}
    level = {n: average(r + MIRROR @ np.roll(turns[swap(n)], half, 0) @ MIRROR) for n, r in turns.items() if swap(n) in turns}
    return size * step, speed * size, level, even, offsets


def bake(path, warp, lean):
    seconds, stride, turns, points, offsets = one_cycle(path)
    stride = float(stride * LEG * warp)
    count = SAMPLES * 4
    world = {'motionRoot': np.tile(np.eye(3), (count, 1, 1))}
    tilt = lambda r, a: turn(0, a) @ r
    world['hips'] = tilt(turns['Hips'], lean * .4)
    world['spine'] = tilt(turns['Spine'], lean)
    world['chest'] = tilt(turns['Spine1'], lean)
    # 顔はいつも前を向く。上下と左右のゆれは小さく残す
    head = turns['Head']
    pitch = np.mean(np.arctan2(-head[:, 1, 2], head[:, 2, 2]))
    face = average(tilt(head, -pitch + .04) * .5 + np.eye(3) * .5)
    world['head'] = face
    world['neck'] = average(face + world['chest'])
    for name in ('hips', 'spine', 'chest'):
        # 体のひねりと傾きの平均は0に。前傾だけ残す
        mean = average(world[name].mean(0))
        world[name] = turn(0, np.arctan2(mean[2, 1], mean[1, 1])) @ mean.T @ world[name]

    # 脚：足首の道すじをそのまま縮尺し、地面についている間は同じ速さで後ろへ送る
    hip_y = points['Hips'][:, 1] * LEG
    ankles, feet = {}, {}
    for side, word in (('L', 'Left'), ('R', 'Right')):
        socket = points[word + 'UpLeg']
        path_ = (points[word + 'Foot'] - socket) * LEG
        path_[:, 2] = path_[:, 2] * warp
        toe = unit(points[word + 'ToeBase'] - points[word + 'Foot'])
        pitch = np.arctan2(-toe[:, 1], toe[:, 2])
        lift = points[word + 'Foot'][:, 1]
        # 体の真下を通る時、足の裏は平ら
        under = np.where((lift < np.percentile(lift, 45)), np.abs(path_[:, 2]), 9).argmin()
        pitch = np.unwrap(pitch)
        pitch -= pitch[under]
        yaw = np.clip(np.arctan2(toe[:, 0], np.abs(toe[:, 2]) + .3), -.15, .15) * .5
        feet[side] = turn(1, soften(yaw, SOFT)) @ turn(0, soften(pitch, SOFT))
        ankles[side] = path_
    hips_at = np.zeros((count, 3))
    hips_at[:, 0] = points['Hips'][:, 0] * LEG * .7
    sockets = {s: np.einsum('nij,j->ni', world['hips'], [sign * HIP_X, 0, 0]) for s, sign in (('L', 1), ('R', -1))}
    # 足が体の真ん中を越えて交差すると防具のすねがぶつかるので、少し外へ離す
    for side, sign in (('L', 1), ('R', -1)):
        ankles[side][:, 0] += sign * .02

    def soles(y):
        out = {}
        for s in 'LR':
            at = hips_at + sockets[s] + ankles[s]
            out[s] = np.minimum(*[(at + np.einsum('nij,j->ni', feet[s], p))[:, 1] for p in (HEEL, BALL)]) + y
        return out

    low = soles(hip_y)
    base = -np.mean([np.sort(v)[:count // 12].mean() for v in low.values()])
    hip_y = hip_y + base
    low = soles(hip_y)
    velocity = stride / count
    contact = {}
    for s in 'LR':
        # 着地している間：足の裏が地面から2.5cm以内で、後ろへ動いている
        moving = np.gradient(np.r_[ankles[s][-2:, 2], ankles[s][:, 2], ankles[s][:2, 2]])[2:-2]
        near = (low[s] < .025) & (moving < 0)
        start = next(i for i in range(count) if near[i] and not near[i - 1] and near[(i + count // 16) % count])
        length = next(n for n in range(1, count) if not near[(start + n) % count])
        contact[s] = (start, length)
        span = (start + np.arange(length)) % count
        ideal = -velocity * (np.arange(length) - (length - 1) / 2)
        fix = np.zeros(count)
        fix[span] = ideal + ankles[s][span, 2].mean() - ankles[s][span, 2]
        drop = np.zeros(count)
        drop[span] = -low[s][span]
        # 着地の前後へなめらかにつなぐ
        rest = count - length
        for edge in (fix, drop):
            a, b = edge[span[-1]], edge[span[0]]
            t = np.arange(1, rest + 1) / (rest + 1)
            fade = lambda u: 1 - np.clip(u / .45, 0, 1) ** 2 * (3 - 2 * np.clip(u / .45, 0, 1))
            edge[(start + length + np.arange(rest)) % count] = a * fade(t) + b * fade(1 - t)
        ankles[s][:, 2] += fix
        ankles[s][:, 1] += drop
        after = soles(hip_y)[s]
        ankles[s][:, 1] += np.maximum(0, .004 - after) * (after < 0)

    # 着地している足に届かない所では、腰をなめらかに下げる
    need = np.zeros(count)
    for s in 'LR':
        span = (contact[s][0] + np.arange(contact[s][1])) % count
        d = ankles[s][span]
        need[span] = np.maximum(need[span], -d[:, 1] - np.sqrt(np.maximum(.01, (LEG * .995) ** 2 - d[:, 0] ** 2 - d[:, 2] ** 2)))
    wide = count // 12
    need = np.max([np.roll(need, k) for k in range(-wide, wide + 1)], 0)
    bell = np.hanning(2 * wide + 3)[1:-1]
    need = sum(np.roll(need, k - wide) * w for k, w in enumerate(bell / bell.sum()))
    hip_y = hip_y - need
    for s in 'LR':
        ankles[s][:, 1] += need
    far = float(np.max([np.linalg.norm(ankles[s], axis=-1) for s in 'LR']))

    for s, word in (('L', 'Left'), ('R', 'Right')):
        d = soften(ankles[s], SOFT * .6)
        # 伸びきる手前からゆっくり止める。伸びきったままにすると、次に曲がる時にひざがはねる
        dist, near, full = np.linalg.norm(d, axis=-1), LEG * .95, LEG * .996
        dist = np.where(dist > near, near + (full - near) * (1 - np.exp(-(dist - near) / (full - near))), np.maximum(dist, .3))
        dist = soften(dist, SOFT)
        toward = unit(d)
        knee = points[word + 'Leg'] - points[word + 'UpLeg']
        ahead = np.array([0, 0, 1.]) * .5 + unit(knee - np.sum(knee * toward, -1, keepdims=True) * toward) * .5
        ahead = unit(ahead * [.6, 1, 1] - np.sum(ahead * [.6, 1, 1] * toward, -1, keepdims=True) * toward)
        cos = np.clip((THIGH ** 2 + dist ** 2 - SHIN ** 2) / (2 * THIGH * dist), -1, 1)
        knee = (toward * cos[:, None] + ahead * np.sqrt(1 - cos ** 2)[:, None]) * THIGH
        side = np.cross(-toward, ahead)  # ひざの軸（+x）
        world['thigh' + s] = frame(side, -knee)
        world['shin' + s] = frame(side, -(toward * dist[:, None] - knee))
        world['foot' + s] = feet[s]

    # 腕：肩・ひじ・手首の向きを写し、ひじの軸から腕のねじれを決める。手のひらは体の側へ
    for s, word, sign in (('L', 'Left', 1), ('R', 'Right', -1)):
        upper = unit(points[word + 'ForeArm'] - points[word + 'Arm'])
        fore = unit(points[word + 'Hand'] - points[word + 'ForeArm'])
        upper = unit(upper + np.array([sign * .05, 0, 0]))
        bend = np.cross(fore, upper)
        side = unit(bend + world['chest'][:, :, 0] * .25)
        world['uArm' + s] = frame(side, -upper)
        world['fArm' + s] = frame(side, -fore) @ turn(1, PALM[0] * sign)
        world['hand' + s] = frame(side, -fore) @ turn(1, (PALM[0] + PALM[1]) * sign)

    root = hips_at.copy()
    root[:, 1] = hip_y - HIP
    shift = contact['L'][0] - count // 4
    pick = (np.arange(SAMPLES + 1) * 4 + shift) % count
    local = {'motionRoot': world['motionRoot']}
    for name, parent in PARENT.items():
        local[name] = np.swapaxes(world[parent], -1, -2) @ world[name]
    info = {'stride': round(stride, 4), 'seconds': round(seconds, 3), 'contact': [round(contact[s][1] / count, 3) for s in 'LR'],
            'right': round(((contact['R'][0] - contact['L'][0]) % count) / count, 3), 'reach': round(far / LEG, 3),
            'bob': round(float(np.ptp(hip_y)), 3)}
    return seconds, root[pick], {n: quaternion(r[pick]) for n, r in local.items()}, info


def write(path, name, seconds, root, turns, info):
    blob, views, accessors, samplers, channels = bytearray(), [], [], [], []

    def add(values, kind, bounds=None):
        raw = np.asarray(values, '<f4').tobytes()
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw)})
        blob.extend(raw)
        accessors.append({'bufferView': len(views) - 1, 'componentType': 5126, 'count': SAMPLES + 1, 'type': kind, **(bounds or {})})
        return len(accessors) - 1

    clock = add(np.arange(SAMPLES + 1) / SAMPLES * seconds, 'SCALAR', {'min': [0], 'max': [seconds]})
    for index, (joint, target, values) in enumerate([('motionRoot', 'translation', root)] + [(n, 'rotation', turns[n]) for n in JOINTS]):
        samplers.append({'input': clock, 'output': add(values, 'VEC3' if target == 'translation' else 'VEC4'), 'interpolation': 'LINEAR'})
        channels.append({'sampler': index, 'target': {'node': JOINTS.index(joint), 'path': target}})
    nodes = [{'name': n} for n in JOINTS]
    for child, parent in PARENT.items():
        nodes[JOINTS.index(parent)].setdefault('children', []).append(JOINTS.index(child))
    header = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/gait-from-mocap.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
                         'nodes': nodes, 'extras': {'kajutouMotion': 1, 'gait': {'stride': info['stride']}}, 'bufferViews': views,
                         'accessors': accessors, 'buffers': [{'byteLength': len(blob)}],
                         'animations': [{'name': name, 'samplers': samplers, 'channels': channels}]}, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(header) + len(blob)) + struct.pack('<I4s', len(header), b'JSON') + header +
                     struct.pack('<I4s', len(blob), b'BIN\0') + blob)


if __name__ == '__main__':
    source = Path(sys.argv[1])
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[1] / 'img/3d/hunter/motions'
    for name, (clip, warp, lean) in GAITS.items():
        seconds, root, turns, info = bake(source / f'{clip}.bvh', warp, lean)
        write(target / f'{name}.glb', name, seconds, root, turns, info)
        print(name, info)
