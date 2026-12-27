"""無料の動き（CC0 の Universal Animation Library 1・2 と、CMU の測定データ）から、狩人の攻撃・回避・ひるみなどを作る。

    python tools/motions-from-free.py 素材のフォルダー [出力先] [名前 ...]

素材のフォルダーに置く物（出どころと利用条件は docs/hunter-3d/MOTIONS.md）：
    ual1.glb  Universal Animation Library 1 の Godot/AnimationLibrary_Godot_Standard.glb
    ual2.glb  Universal Animation Library 2 の Unreal-Godot/UAL2_Standard.glb
    79_01.bvh など  CMU の BVH（cmu-mocap の data/079/79_01.bvh）
numpy だけを使う。

どちらの素材も、Tポーズ（手のひらが下、正面が +z）からの回転に直してから、狩人の骨格へ移す。
脚は足首の道すじを合わせ、腕は向きとねじれをそのまま写す。武器はこぶしの親指の向きに伸びる物として扱う。
書き出す GLB の extras.hits は、武器が正面を通る時刻（秒）。ゲームはこの時刻を、技の当たる時間の真ん中に合わせる。
"""
import importlib.util
import json
import struct
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
TACHI = HERE / 'motions-tachi.npz'   # 太刀の動き。tachi-from-kimodo.py が作る
_spec = importlib.util.spec_from_file_location('gait', HERE / 'gait-from-mocap.py')
gait = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gait)
turn, unit, frame, JOINTS, PARENT = gait.turn, gait.unit, gait.frame, gait.JOINTS, gait.PARENT
THIGH, SHIN, LEG, HIP = gait.THIGH, gait.SHIN, gait.LEG, gait.HIP

RATE = 40            # 書き出すコマの速さ（毎秒）
ANKLE = .121         # 足の裏から足首までの高さ
UPPER, FORE = .312, .289
PALM = .075          # 手首から、武器を握る所まで
# 親の関節から見た位置（hunter-rig.js の FEMALE_SK・MALE_SK）
OFFSET = {'spine': (0, .075, 0), 'chest': (0, .15, 0), 'neck': (0, .315, 0), 'head': (0, .065, 0), 'uArm': (.16, .285, -.034),
          'fArm': (0, -UPPER, 0), 'hand': (0, -FORE, 0), 'thigh': (gait.HIP_X, 0, 0), 'shin': (0, -THIGH, 0), 'foot': (0, -SHIN, 0)}
TRUNK, LIMBS = ('hips', 'spine', 'chest', 'neck', 'head'), ('uArm', 'fArm', 'hand', 'thigh', 'shin', 'foot')
MIRROR = np.diag([-1., 1, 1])
# Tポーズの腕の向き。狩人の骨は、腕を下ろして手のひらが後ろの時に回転0
T_POSE = {'L': np.array([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], float).T, 'R': np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], float).T}
UAL1 = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head',
        'uArm': 'DEF-upper_arm.', 'fArm': 'DEF-forearm.', 'hand': 'DEF-hand.', 'thigh': 'DEF-thigh.', 'shin': 'DEF-shin.', 'foot': 'DEF-foot.'}
UAL2 = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_03', 'neck': 'neck_01', 'head': 'Head',
        'uArm': 'upperarm_', 'fArm': 'lowerarm_', 'hand': 'hand_', 'thigh': 'thigh_', 'shin': 'calf_', 'foot': 'foot_'}
CMU = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'neck': 'Neck1', 'head': 'Head',
       'uArm': 'Arm', 'fArm': 'ForeArm', 'hand': 'Hand', 'thigh': 'UpLeg', 'shin': 'Leg', 'foot': 'Foot'}
KIMODO_LEG = .856    # 太刀の素材の人の、脚のつけ根から足首まで

# 名前: 元の動き、始めと終わり（秒）、hits 武器が正面を通る時刻（元の動きの秒）
#   warp  [(仕上がりの秒, 元の秒), …] 速さを変える　　yaw 正面をこの角度（度）だけ回す
#   two   左手で握る所（右手から何m後ろか）　　snap  [(元の秒, 度), …] 手首を返して、武器を腕の先の方へ倒す
#   dual  左手も同じ動きを左右逆に、この秒だけ遅らせてする　　legs  腰から下だけ使う別の動きと、時刻のずれ
#   then  続けてつなぐ動き（元の動き、始め、終わり）　　flat  体の移動を消す
#   lunge 踏み出しがいちばん深い時刻、前への長さ、下げる高さ（m）
#   bow   右手を矢の線へ寄せ始める、寄せ終わる、弦を放す、戻し終わる時刻（元の動きの秒）
#   grip  武器の持ち方：fist こぶしの向き、front いつも正面へ、up 正面の少し上へ向ける
KATANA = dict(two=.22, snap=[(0, 20), (9, 20)])   # 太刀は、手首を返して腕の先の方へ少し倒して握る
CLIPS = {
    # 片手剣
    'sword-chop': dict(src='1:Sword_Attack', a=.08, b=1.0, hits=[.44]),
    'sword-side': dict(src='2:Sword_Regular_A', a=0, b=.45, hits=[.25]),
    'sword-return': dict(src='2:Sword_Regular_B', a=.05, b=.55, hits=[.265]),
    'sword-finish': dict(src='2:Sword_Regular_C', a=0, b=1.25, hits=[.2, .695]),
    'sword-rush': dict(src='2:Sword_Dash_RM', a=.08, b=.9, hits=[.33]),
    'sword-draw': dict(src='2:Sword_Regular_A', a=0, b=.45, warp=[(0, 0), (.34, .15), (.42, .2), (.55, .27), (.8, .36)]),
    'sword-sheathe': dict(src='2:Sword_Regular_A', a=0, b=.45, warp=[(0, .34), (.14, .27), (.28, .21), (.4, .16), (.5, .14), (.8, 0)]),
    'shield-idle': dict(src='2:Idle_Shield_Loop'),
    'shield-bash': dict(src='2:Shield_Dash_RM', a=0, b=.95, hits=[.12]),
    'shield-hit': dict(src='2:Idle_Shield_Break', a=.02, b=1.0),
    # 双剣：右手の動きを左右逆にして、少し遅らせて左手にも付ける
    'dual-open': dict(src='2:Sword_Regular_A', a=0, b=.6, hits=[.25, .37], dual=.12),
    'dual-close': dict(src='2:Sword_Regular_B', a=.05, b=.6, hits=[.265, .385], dual=.12),
    'dual-spin': dict(src='2:Sword_Regular_C', a=0, b=1.15, hits=[.2, .32, .695], dual=.12),
    'dual-rush': dict(src='2:Sword_Dash_RM', a=.12, b=.9, hits=[.33, .45], dual=.12),
    'dual-dance': dict(src='2:Sword_Regular_Combo', a=0, b=2.1, hits=[.25, .37, .765, .885, 1.2, 1.7], dual=.12),
    'dual-idle': dict(src='1:Sword_Idle', dual=.01, legs=('2:Idle_Shield_Loop', 0)),
    'dual-demon': dict(src='c:79_94', a=2.0, b=4.6, warp=[(0, 2.0), (.3, 2.8), (.6, 3.5), (.9, 3.9), (1.2, 4.4)]),
    # 大剣・太刀・槌：両手で握る
    'great-chop': dict(src='c:79_01', a=2.2, b=3.35, hits=[2.875], two=.24, snap=[(2.3, 25), (2.75, 10), (2.86, 45), (2.95, 65), (3.35, 65)], legs=('1:Sword_Attack', -2.435)),
    'great-chop2': dict(src='c:79_01', a=.4, b=1.45, hits=[1.05], two=.24, snap=[(.5, 25), (.92, 10), (1.03, 45), (1.12, 65), (1.45, 65)], legs=('1:Sword_Attack', -.61)),
    'great-finish': dict(src='c:80_71', a=1.09, b=1.52, hits=[1.39], two=.24, snap=[(1.09, 60), (1.3, 10), (1.4, 50), (1.47, 80), (1.51, 125)], legs=('1:Sword_Attack', -.98)),
    'great-side': dict(src='c:124_07', a=2.3, b=3.3, hits=[2.83], two=.22, lunge=(2.83, .52, .2)),
    'great-tackle': dict(src='2:Shield_Dash_RM', a=0, b=.95, hits=[.12]),
    'great-guard': dict(src='2:Sword_Block', two=.24),
    'great-stance': dict(src='c:124_07', a=2.0, b=2.5, two=.24),
    'back-draw': dict(src='c:79_86', a=.95, b=2.2, warp=[(0, .95), (.3, 1.42), (.36, 1.5), (.5, 1.72), (.8, 2.1)]),
    'back-sheathe': dict(src='c:79_86', a=.95, b=2.2, warp=[(0, 2.05), (.2, 1.78), (.4, 1.52), (.5, 1.4), (.8, .95)]),
    'great-ready': dict(src='k:gstand', a=.5, b=1, rise=.6, flat=True, **KATANA),
    'great-walk': dict(src='k:gwalk', a=58 / 30, b=82 / 30, rise=.55, loop=True, flat=True, **KATANA),
    'tachi-down': dict(src='k:down', hits=[.5], **KATANA),
    'tachi-kesa': dict(src='k:kesa', hits=[.5], **KATANA),
    'tachi-thrust': dict(src='k:thrust', hits=[.433], **KATANA),
    'tachi-rise': dict(src='k:rise', hits=[.467], **KATANA),
    'tachi-cross': dict(src='k:cross', hits=[.367, .667], **KATANA),
    'tachi-back': dict(src='k:back', hits=[.4], flat=True, **KATANA),
    'tachi-spin': dict(src='k:spin', hits=[.9], **KATANA),
    'tachi-stance': dict(src='k:down', a=0, b=.1, **KATANA),
    'hammer-chop': dict(src='c:80_71', a=2.45, b=3.1, hits=[2.95], two=.3, snap=[(2.4, 20), (2.85, 10), (2.95, 50), (3.05, 75), (3.2, 75)], legs=('1:Sword_Attack', -2.51)),
    'hammer-chop2': dict(src='c:80_71', a=3.05, b=3.65, hits=[3.47], two=.3, snap=[(3.05, 40), (3.35, 10), (3.47, 50), (3.56, 75), (3.7, 75)], legs=('2:Sword_Regular_B', -3.205)),
    'hammer-side': dict(src='c:124_07', a=7.9, b=8.95, hits=[8.52], two=.26),
    'hammer-rise': dict(src='c:63_01', a=2.1, b=3.4, hits=[2.78], yaw=20, two=.26, snap=[(2.1, 0), (2.6, 30), (2.74, 65), (2.9, 30), (3.4, 0)]),
    'hammer-charge': dict(src='c:63_01', a=1.3, b=2.2, yaw=20, two=.26),
    # 槍：右手で突き、左手は盾
    'lance-mid': dict(src='1:Punch_Cross', a=.08, b=.9, hits=[.28], grip='front'),
    'lance-deep': dict(src='2:Melee_Hook', a=.05, b=.47, hits=[.28], grip='front'),
    'lance-high': dict(src='2:OverhandThrow', hits=[.37], warp=[(0, .12), (.25, .37), (.33, .41), (.65, .18)], grip='up'),
    'lance-sweep': dict(src='2:Sword_Regular_B', a=.05, b=.55, hits=[.265]),
    # 弓
    'bow-shoot': dict(src='c:79_86', hits=[3.75], warp=[(0, 2.45), (.65, 3.5), (1, 3.75), (1.4, 4.2), (2, 4.75)], yaw=7, flat=True, bow=(2.5, 2.75, 3.75, 4.1)),
    # 体の動き
    'roll-standing': dict(src='1:Roll', a=.03, b=1.1),
    'roll-moving': dict(src='c:127_23', a=.3, b=1.95, flat=True),
    'slide': dict(src='2:Slide_Start', a=.05, b=.5, then=('2:Slide_Exit', .12, .5)),
    'flinch': dict(src='1:Hit_Chest'),
    'flinch-head': dict(src='1:Hit_Head'),
    'knockdown': dict(src='2:Hit_Knockback', a=.05, b=.83, then=('2:LayToIdle', .08, 1.53)),
    'death': dict(src='1:Death01'),
    'dizzy': dict(src='2:Zombie_Idle_Loop'),
    'tend': dict(src='1:Fixing_Kneeling', warp=[(0, 0), (.4, .75), (1.1, 1.45)], then=('1:Fixing_Kneeling', 4.15, 4.8)),
    'run-stop': dict(src='c:16_57', a=.75, b=1.75, flat=True, face=.3),
    'drink': dict(src='c:79_38', a=.6, b=4.2, warp=[(0, .7), (.25, 1.9), (.4, 2.6), (.85, 3.0), (1.1, 4.1)]),
}


def rotation(q):
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1),
                     np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
                     np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


class Library:
    """GLB に入った動きを、関節ごとの空間での向き（行列）と位置にして読む。"""

    def __init__(self, path):
        data = path.read_bytes()
        size = struct.unpack('<I', data[12:16])[0]
        self.doc, self.bytes = json.loads(data[20:20 + size]), data[28 + size:]
        self.nodes = self.doc['nodes']
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}
        self.order = []
        stack = [i for i in range(len(self.nodes)) if i not in self.parent]
        while stack:
            i = stack.pop()
            self.order.append(i)
            stack += self.nodes[i].get('children', [])

    def read(self, index):
        a = self.doc['accessors'][index]
        width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        start = self.doc['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(self.bytes, '<f4', a['count'] * width, start).reshape(-1, width).astype(float)

    def clip(self, name):
        motion = next(a for a in self.doc['animations'] if a['name'].strip() == name)
        length = max(self.read(s['input'])[-1, 0] for s in motion['samplers'])
        clock = np.arange(round(length * 60) + 1) / 60
        moving = {}
        for c in motion['channels']:
            s = motion['samplers'][c['sampler']]
            at, value = self.read(s['input'])[:, 0], self.read(s['output']).copy()
            if c['target']['path'] == 'rotation':
                for i in range(1, len(value)):
                    value[i] *= -1 if value[i] @ value[i - 1] < 0 else 1
            moving[c['target']['node'], c['target']['path']] = np.stack([np.interp(clock, at, v) for v in value.T], -1)
        turns, points, scales = {}, {}, {}
        for i in self.order:
            node, up = self.nodes[i], self.parent.get(i)
            still = lambda key, value: np.tile(np.array(node.get(key, value), float), (len(clock), 1))
            r = rotation(moving.get((i, 'rotation'), still('rotation', [0, 0, 0, 1])))
            p = moving.get((i, 'translation'), still('translation', [0, 0, 0]))
            scales[i] = np.array(node.get('scale', [1, 1, 1])) * (1 if up is None else scales[up])
            turns[i] = r if up is None else turns[up] @ r
            points[i] = p if up is None else points[up] + np.einsum('nij,nj->ni', turns[up], p * scales[up])
        label = lambda i: self.nodes[i].get('name', str(i))
        return {label(i): turns[i] for i in turns}, {label(i): points[i] for i in points}


class Sources:
    def __init__(self, folder):
        self.folder, self.libraries, self.cache = folder, {}, {}

    def load(self, ref):
        """1コマの秒、関節ごとの「Tポーズからの回転」、位置（狩人の脚の長さに合わせたm）、武器の両手の素材か。"""
        if ref not in self.cache:
            self.cache[ref] = self.read(ref)
        return self.cache[ref]

    def read(self, ref):
        kind, name = ref.split(':')
        if kind == 'k':
            data = np.load(TACHI)
            size, sole, step = KIMODO_LEG, .07, 1 / 30
            names = data['joints'].tolist()
            turned = {j: gait.average(smooth(data[name + '_turn'][:, i].astype(float), .7)) for i, j in enumerate(names)}
            placed = {j: smooth(data[name + '_place'][:, i].astype(float), .7) for i, j in enumerate(names)}
        elif kind == 'c':
            step, turns, points, offsets = gait.read_bvh(self.folder / f'{name}.bvh')
            size = np.linalg.norm(offsets['LeftLeg']) + np.linalg.norm(offsets['LeftFoot'])
            pick = [(b, CMU[b]) for b in TRUNK] + [(b + s, w + CMU[b]) for b in LIMBS for s, w in (('L', 'Left'), ('R', 'Right'))]
            turned, placed = {j: turns[n] for j, n in pick}, {j: points[n] for j, n in pick}
            sole = np.percentile(np.minimum(placed['footL'][:, 1], placed['footR'][:, 1]), 5)
            # 測ったデータの細かいふるえを取る
            turned = {j: gait.average(smooth(r, 1.6)) for j, r in turned.items()}
            placed = {j: smooth(p, 1.6) for j, p in placed.items()}
            step = 1 / round(1 / step)
        else:
            if kind not in self.libraries:
                self.libraries[kind] = Library(self.folder / f'ual{kind}.glb')
            library, names = self.libraries[kind], UAL1 if kind == '1' else UAL2
            rest = library.clip('A_TPose')[0]
            turns, points = library.clip(name)
            side = (lambda s: s) if kind == '1' else str.lower
            pick = [(b, names[b]) for b in TRUNK] + [(b + s, names[b] + side(s)) for b in LIMBS for s in 'LR']
            turned = {j: turns[n] @ rest[n][0].T for j, n in pick}
            ground = points['root'] * [1, 0, 1]
            placed = {j: points[n] - ground for j, n in pick}
            size, sole, step = .828, .104, 1 / 60
        scale = LEG / size
        return step, turned, {j: p * scale + [0, ANKLE - sole * scale, 0] for j, p in placed.items()}


def smooth(values, width):
    reach = int(width * 3)
    bell = np.exp(-.5 * (np.arange(-reach, reach + 1) / width) ** 2)
    padded = np.concatenate([values[:1]] * reach + [values] + [values[-1:]] * reach)
    return sum(padded[k:k + len(values)] * w for k, w in enumerate(bell / bell.sum()))


def sample(values, step, times, turned):
    at = np.clip(np.asarray(times) / step, 0, len(values) - 1)
    low = np.minimum(at.astype(int), len(values) - 2)
    part = (at - low).reshape((-1,) + (1,) * (values.ndim - 1))
    mixed = values[low] * (1 - part) + values[low + 1] * part
    return gait.average(mixed) if turned else mixed


def reach_for(shoulder, target, elbow, a, b):
    """肩から target へ手首を伸ばした時の、上腕と前腕の向き。elbow はひじを向ける側。"""
    way = target - shoulder
    far = np.linalg.norm(way, axis=-1, keepdims=True)
    toward, d = way / far, np.clip(far, .12, (a + b) * .998)
    side = elbow - shoulder
    side = unit(side - np.sum(side * toward, -1, keepdims=True) * toward)
    cos = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    joint = (toward * cos + side * np.sqrt(1 - cos ** 2)) * a
    return unit(joint), unit(toward * d - joint), far[:, 0]


def across(way, side):
    """side のうち way に直角な分。"""
    return side - np.sum(side * way, -1, keepdims=True) * way


def assemble(world, hip):
    points = {'hips': hip}
    for joint, parent in PARENT.items():
        if joint != 'hips':
            offset = np.array(OFFSET[joint.rstrip('LR')]) * ([-1, 1, 1] if joint.endswith('R') else 1)
            points[joint] = points[parent] + np.einsum('nij,j->ni', world[parent], offset)
    return points


def bake(sources, src, a=0, b=None, hits=(), warp=None, yaw=0, face=None, two=0, snap=None, dual=0, legs=None, then=None, flat=False, bow=None, lunge=None, rise=0, loop=False, grip='fist'):
    step, turned, placed = sources.load(src)
    b = b or (len(placed['hips']) - 1) * step
    if warp:
        clock = np.arange(round(warp[-1][0] * RATE) + 1) / RATE
        times = np.interp(clock, *zip(*warp))
    else:
        times = a + np.arange(round((b - a) * RATE) + 1) / RATE
    rising = np.maximum.accumulate(times)  # 行って戻る動きでは、行きに通る時刻
    contact = [float(np.searchsorted(rising, h)) / RATE for h in hits]

    def take(ref, times, heading=0):
        step, turned, placed = sources.load(ref)
        spin = turn(1, heading)
        return ({j: spin @ sample(r, step, times, True) for j, r in turned.items()},
                {j: sample(p, step, times, False) @ spin.T for j, p in placed.items()})

    # CMU のデータは向きがばらばらなので、始めの向きを正面にそろえる
    heading = np.radians(yaw)
    if src.startswith('c:'):
        at = [(face if face is not None else .1)]
        ahead = sum(sample(turned[j], step, at, True)[0][:, 2] for j in ('hips', 'chest'))
        heading -= np.arctan2(ahead[0], ahead[2])
    turns, points = take(src, times, heading)
    if loop:
        # 歩きの1周期：終わりへ向けて1周期前の動きへ寄せ、始めの形にぴったり戻す
        early, before = take(src, times - (b - a), heading)
        for j in turns:
            part = np.linspace(0, 1, len(times))
            shift = points['hips'][0] * [1, 0, 1] - before['hips'][-1] * [1, 0, 1]
            turns[j] = gait.average(turns[j] * (1 - part)[:, None, None] + early[j] * part[:, None, None])
            points[j] = points[j] * (1 - part)[:, None] + (before[j] + shift) * part[:, None]
    if then:
        more = take(then[0], then[1] + np.arange(1, round((then[2] - then[1]) * RATE) + 1) / RATE)
        # つなぎ目の前後3コマずつをなじませる
        def join(x, y, spin):
            whole = np.concatenate([x, y])
            soft = smooth(whole, 2)
            near = np.exp(-.5 * ((np.arange(len(whole)) - len(x) + .5) / 3) ** 2).reshape((-1,) + (1,) * (whole.ndim - 1))
            whole = whole * (1 - near) + soft * near
            return gait.average(whole) if spin else whole
        turns = {j: join(r, more[0][j], True) for j, r in turns.items()}
        points = {j: join(p, more[1][j], False) for j, p in points.items()}
    if legs:
        # 腰から下は別の動き。上半身の向きは、元の動きのまま
        other, under = take(legs[0], times + legs[1])
        for j in ('hips', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'):
            turns[j], points[j] = other[j], under[j]
    if lunge:
        # 左足を大きく踏み出し、腰を前の低い所へ送る（始めと終わりは元の姿勢）
        at, ahead, down = lunge
        way = np.exp(-.5 * (np.where(times < at, times - at, np.maximum(times - at - .1, 0)) / .13) ** 2)[:, None]
        points = {j: p + way * [0, -down, ahead] for j, p in points.items()}
        for j, on, up in (('footL', .75, 1), ('footR', -.5, 1), ('shinL', .4, .7), ('shinR', -.25, .5)):
            points[j] = points[j] + way * [0, down * up, ahead * on]
    count = len(points['hips'])
    world = {'motionRoot': np.tile(np.eye(3), (count, 1, 1)), **{j: turns[j] for j in TRUNK}}
    for s in 'LR':
        for j in ('uArm', 'fArm', 'hand'):
            world[j + s] = turns[j + s] @ T_POSE[s]
        world['foot' + s] = turns['foot' + s]

    if src.startswith('k:'):
        # 顔はほぼ水平に前を見て、首は胸と頭の間をなだらかにつなぐ
        ahead = unit(world['head'][:, :, 2] * [1, 0, 1])
        up = np.tile([0., 1., 0.], (count, 1))
        level = frame(np.cross(up, ahead), up)
        world['head'] = gait.average(world['head'] * .3 + level * .7)
        if rise:
            # 前かがみを、この割合だけ起こす（腕の向きはそのまま）
            for j in ('spine', 'chest'):
                front = unit(world[j][:, :, 2] * [1, 0, 1])
                world[j] = gait.average(world[j] * (1 - rise) + frame(np.cross(up, front), up) * rise)
        world['neck'] = gait.average(world['chest'] + world['head'])

    middle = points['thighL'] / 2 + points['thighR'] / 2
    hip = middle.copy()
    if flat:
        hip[:, [0, 2]] = 0
    elif src[0] in 'ck' and not legs:
        hip[:, [0, 2]] -= middle[0, [0, 2]]
    for s in 'LR':
        way, knee = points['foot' + s] - points['thigh' + s], points['shin' + s] - points['thigh' + s]
        far = np.linalg.norm(way, axis=-1, keepdims=True)
        toward = way / far
        # ひざは前へ曲がる。脚がほぼ伸びている間は、ひざの横ずれを測りちがいとみなして使わない
        bent, ahead = across(toward, knee), unit(across(toward, turns['thigh' + s][:, :, 2]))
        front = np.sum(bent * ahead, -1, keepdims=True)
        sideways = (bent - front * ahead) * np.clip(front / .12, 0, 1)
        upper, lower, _ = reach_for(np.zeros_like(way), toward * np.minimum(far, LEG * .997), ahead * np.maximum(front, .03) + sideways, THIGH, SHIN)
        axis = unit(np.cross(upper, lower))  # ひざはひじと逆に曲がる
        world['thigh' + s], world['shin' + s] = frame(axis, -upper), frame(axis, -lower)

    if rise:
        # 起こした分だけ下がった右手を、元の所（腰当てに当たらないよう少し前）へ戻す
        joints, held = assemble(world, hip), points['handR'] - middle + hip + [0, .03, .10]
        upper, lower, _ = reach_for(joints['uArmR'], held, joints['fArmR'] + [-.12, -.1, 0], UPPER, FORE)
        axis = unit(np.cross(lower, upper))
        world['uArmR'], world['fArmR'] = frame(axis, -upper), frame(axis, -lower)
    if dual:
        # 左手は、右手の動きを胸から見て左右逆にした物
        late = take(src, times - dual, heading)[0]
        for j in ('uArm', 'fArm', 'hand'):
            seen = np.swapaxes(late['chest'], -1, -2) @ late[j + 'R'] @ T_POSE['R']
            world[j + 'L'] = world['chest'] @ (MIRROR @ seen @ MIRROR)
    if snap:
        lean = np.radians(np.interp(times, *zip(*snap)))
        world['handR'] = world['handR'] @ turn(2, -lean)
    if two:
        joints = assemble(world, hip)
        shaft = world['handR'][:, :, 0]
        # 左手が柄の端に届かない時は、右手の近くへ持ちかえる
        slides = np.linspace(two, .1, 15)
        grips = joints['handR'] - world['handR'][:, :, 1] * PALM - shaft * slides[:, None, None]
        gaps = np.linalg.norm(grips - joints['uArmL'], axis=-1)
        pick = np.where((gaps < UPPER + FORE - .03).any(0), (gaps < UPPER + FORE - .03).argmax(0), gaps.argmin(0))
        hold = joints['handR'] - world['handR'][:, :, 1] * PALM - shaft * smooth(slides[pick], 2)[:, None]
        # ひじとこぶしの向きは、少し長めの時間でならして、腕が急にねじれないようにする
        chest = world['chest']
        toward = unit(hold - joints['uArmL'])
        elbow = across(toward, joints['fArmL'] - joints['uArmL']) + across(toward, chest @ np.array([.7, -.6, -.4])) * .12
        elbow = across(toward, smooth(elbow, 3))
        knuckle = across(shaft, unit(hold - joints['uArmL'] - elbow))
        knuckle = unit(across(shaft, smooth(knuckle, 3)))
        hand = frame(-shaft, -knuckle)
        upper, lower, far = reach_for(joints['uArmL'], hold - knuckle * PALM, joints['uArmL'] + elbow, UPPER, FORE)
        # それでも届かない所では、左手を柄からはなす
        keep = np.clip((UPPER + FORE + .1 - far) / .1, 0, 1)
        keep = smooth(np.minimum.reduce([np.roll(keep, k) for k in (-1, 0, 1)]), 3)[:, None, None]
        axis = unit(np.cross(lower, upper))
        for j, r in (('uArmL', frame(axis, -upper)), ('fArmL', frame(axis, -lower)), ('handL', hand)):
            world[j] = gait.average(world[j] * (1 - keep) + r * keep)
    if bow:
        # 右手が弦を引く間は、矢の線（左手から真後ろ）の上へ右手を寄せる
        joints = assemble(world, hip)
        palm = world['handR'][:, :, 1] * PALM
        line = joints['handL'] - world['handL'][:, :, 1] * PALM + [-.03, .06, 0]
        line[:, 2] = np.maximum((joints['handR'] - palm)[:, 2], line[:, 2] - .8)
        upper, lower, _ = reach_for(joints['uArmR'], line + palm, joints['fArmR'], UPPER, FORE)
        pull = np.interp(times, bow, (0, 1, 1, 0))[:, None, None]
        axis = unit(np.cross(lower, upper) + world['uArmR'][:, :, 0] * .1)
        for j, r in (('uArmR', frame(axis, -upper)), ('fArmR', frame(axis, -lower))):
            world[j] = gait.average(world[j] * (1 - pull) + r * pull)
    root = hip - [0, HIP, 0]
    local = {'motionRoot': world['motionRoot']}
    for joint, parent in PARENT.items():
        local[joint] = np.swapaxes(world[parent], -1, -2) @ world[joint]
    return root, {j: gait.quaternion(r) for j, r in local.items()}, {'hits': [round(t, 3) for t in contact], 'grip': grip, **({'cycle': True} if loop else {})}


def write(path, name, root, turns, extras):
    blob, views, accessors, samplers, channels = bytearray(), [], [], [], []
    count = len(root)

    def add(values, kind, small=False, bounds=None):
        # 回転は16ビットの整数で足りる
        raw = np.round(np.asarray(values) * 32767).astype('<i2').tobytes() if small else np.asarray(values, '<f4').tobytes()
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw)})
        blob.extend(raw)
        accessors.append({'bufferView': len(views) - 1, 'componentType': 5122 if small else 5126, 'count': count, 'type': kind,
                          **({'normalized': True} if small else {}), **(bounds or {})})
        return len(accessors) - 1

    clock = add(np.arange(count) / RATE, 'SCALAR', bounds={'min': [0], 'max': [(count - 1) / RATE]})
    for index, (joint, target, values) in enumerate([('motionRoot', 'translation', root)] + [(n, 'rotation', turns[n]) for n in JOINTS]):
        samplers.append({'input': clock, 'output': add(values, 'VEC3' if target == 'translation' else 'VEC4', target == 'rotation'), 'interpolation': 'LINEAR'})
        channels.append({'sampler': index, 'target': {'node': JOINTS.index(joint), 'path': target}})
    nodes = [{'name': n} for n in JOINTS]
    for child, parent in PARENT.items():
        nodes[JOINTS.index(parent)].setdefault('children', []).append(JOINTS.index(child))
    blob.extend(b'\0' * (-len(blob) % 4))
    header = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/motions-from-free.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
                         'nodes': nodes, 'extras': {'kajutouMotion': 1, **extras}, 'bufferViews': views,
                         'accessors': accessors, 'buffers': [{'byteLength': len(blob)}],
                         'animations': [{'name': name, 'samplers': samplers, 'channels': channels}]}, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(header) + len(blob)) + struct.pack('<I4s', len(header), b'JSON') + header +
                     struct.pack('<I4s', len(blob), b'BIN\0') + blob)


if __name__ == '__main__':
    library = Sources(Path(sys.argv[1]))
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE.parent / 'img/3d/hunter/motions'
    for name in sys.argv[3:] or CLIPS:
        root, turns, extras = bake(library, **CLIPS[name])
        write(target / f'{name}.glb', name, root, turns, extras)
        print(name, f'{(len(root) - 1) / RATE:.2f}s', extras)
