"""大型獣の動き。体の型（四つ足・二本足・長い体・多脚）ごとに、基本の動きと技の動きを作る。

角度は [x, y, z] 度。+x：下を向く・脚が後ろへ、+y：左（+x）を向く、左の脚の +z：外へ上がる。'arm*' は左右を鏡にして両方に付ける。
技の時間（当たる時 beat、動きの長さ dur）は boss-moves.js から読むので、そちらを直したら make.py を実行し直す。
"""
import cmath, json, math, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
O = (0, 0, 0)
WORLD, KITS = (json.loads((ROOT/'data'/f).read_text(encoding='utf-8')) for f in ('world.json', 'move-kits.json'))


def times(boss):
    """boss-moves.js の表から、技ごとの時間を読む"""
    text = (ROOT/'boss-moves.js').read_text(encoding='utf-8'); start = text.index(f'\n  {boss}:['); body = text[start:text.index('\n  ],', start)]
    get = lambda s, k: float(re.search(rf'\b{k}:([\d.]+)', s)[1])
    return {m[1]: dict(beat=get(m[0], 'beat'), active=get(m[0], 'active'), dur=get(m[0], 'dur')) for m in re.finditer(r"\{id:'(\w+)'.*?dur:[\d.]+", body, re.S)}


def finish(boss, moves, C, motion):
    """技の動きを足す。雑魚（boss=None）は moves に {名前: (型, 当たる時, 当たる長さ, 全体の長さ)} を直接書く"""
    if boss in WORLD['bosses'] and WORLD['bosses'][boss].get('moves'): # 表のボス：ひな形の時間と動きを使う
        body = 'weapon' if WORLD['bosses'][boss].get('weapon') else WORLD['bosses'][boss]['body']
        C.update({kit: motion(KITS[kit]['motion'][body], KITS[kit]) for kit, *_ in WORLD['bosses'][boss]['moves']}); return C
    if boss is None: C.update({name: motion(kind, dict(beat=b, active=a, dur=d)) for name, (kind, b, a, d) in moves.items()}); return C
    T = times(boss); assert set(T) == set(moves), (boss, set(T) ^ set(moves))
    C.update({name: motion(kind, T[name]) for name, kind in moves.items()}); return C


def at(keys, t):
    if t <= keys[0][0]: return keys[0][1]
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t <= b: u = (t-a)/(b-a); u = u*u*(3-2*u); return [p+(q-p)*u for p, q in zip(x, y)]
    return keys[-1][1]


def cut(clip, a, b, dur=1.):
    """動きの a〜b 秒だけを取り出し、dur 秒に伸び縮みさせる（雑魚用）"""
    put = lambda t: round((t-a)/(b-a)*dur, 4)
    return {'duration': dur, 'events': [], 'tracks': {k: [[0, at(q, a)], *[[put(t), v] for t, v in q if a < t < b], [dur, at(q, b)]] for k, q in clip['tracks'].items()}}


def mob(C, attack, beat, shot=False, dash='run', die=(.5, 2.2)):
    """ボス用の動きから、雑魚の動き（idle walk wind strike dash hit die）を切り出す"""
    q = C[attack]; end = min(q['duration'], beat+.62); full = lambda c: {**c, 'events': []}
    return {'idle': full(C['idle']), 'walk': full(C['walk']), 'wind': cut(q, 0, beat*.93), 'strike': cut(q, beat*.93, end, .5), 'dash': full(C[dash]) if isinstance(dash, str) else dash, 'hit': cut(C['flinch'], 0, .6, .4), 'die': cut(C['defeat'], *die, 1.3)}


def K(dur, tracks, lift=None, events=(), ends=True, plant=True):
    out = {}
    for name, keys in tracks.items():
        keys = sorted([(q[0], tuple(q[1:])) for q in keys]); keys = [(t, v) for t, v in keys if 0 <= t <= dur]
        if keys[0][0] > 0: keys.insert(0, (0, O))
        if ends and keys[-1][0] < dur: keys.append((dur, O))
        put = lambda n, s: out.__setitem__(n, [[round(t, 4), [round(v[0], 2), round(v[1]*s, 2), round(v[2]*s, 2)]] for t, v in keys])
        if '*' in name: put(name.replace('*', 'L'), 1); put(name.replace('*', 'R'), -1)
        else: put(name, 1)
    c = {'duration': dur, 'tracks': out, 'events': list(events)}
    if lift: c['lift'] = [[t, v] for t, v in lift]
    if plant: c['plant'] = True
    return c


def loop(dur, tracks, lift=None, n=12, plant=True, events=()):
    return K(dur, {k: [(dur*i/n, *f(i/n)) for i in range(n+1)] for k, f in tracks.items()}, lift, events, False, plant)


sn = lambda t, p=0: math.sin((t-p)*2*math.pi)
dust = lambda part, t, off=O, r=1.: dict(part=part, kind='dust', time=t, length=.1, radius=r, damage=0, offset=list(off))


def step_leg(amp, up, phase, side, knee=1.):
    """歩く脚：前 60% は地面を後ろへ、残りで持ち上げて前へ"""
    def at(t):
        p = (t+phase) % 1
        if p < .6: return amp*(-1+2*p/.6), 0
        q = (p-.6)/.4; return amp*math.cos(q*math.pi), math.sin(q*math.pi)
    return lambda t: (at(t)[0], 0, side*up*.35*at(t)[1]), lambda t: (-at(t)[0]*.5+up*at(t)[1]*knee, 0, 0)


def walk4(amp, up, knee=(1, -1)):
    legs = {}
    for hi, lo, s, p in (('armL', 'handL', 1, 0), ('thighR', 'footR', -1, .08), ('armR', 'handR', -1, .5), ('thighL', 'footL', 1, .58)):
        legs[hi], legs[lo] = step_leg(amp, up, p, s, knee[0] if hi[0] == 'a' else knee[1])
    return legs


def tail_keys(keys, n=4, lag=.05, grow=1.):
    """尾：(時間, 上下, 左右) を、先ほど遅らせて付ける"""
    return {f'tail{i+1}': [(t+lag*i, x*grow**i, y*grow**i, 0) for t, x, y in keys] for i in range(n)}


# ---------- 四つ足（羽があってもよい） ----------
def quad(boss, moves, k=1., wings=False):
    """k：動きの大きさ（重い体は小さく）。moves：{技の名前: 型の名前}"""
    C, a = {}, lambda v: v*k
    swing = lambda amp, p=.1: {f'tail{i+1}': (lambda t, i=i: (0, amp*(1+.25*i)*sn(t, p+.12*i), 0)) for i in range(4)}
    C['idle'] = K(2, {'body': [(1, -1.2, 0, 0)], 'neck': [(.6, -3, 4, 0), (1.4, 2, -4, 0)], 'head': [(.6, 2, 5, 0), (1.4, -2, -5, 0)], **tail_keys([(.7, 0, 6), (1.4, 0, -6)]), 'wing*': [(1, 0, 0, 4)]})
    C['breath'] = K(3, {'body': [(.8, -3, 0, 0), (2.2, -3, 0, 0)], 'neck': [(.6, -10, 0, 0), (1, -12, 16, 0), (1.6, -12, -16, 0), (2.3, -6, 0, 0)], 'head': [(1, 2, 18, 5), (1.6, 2, -18, -5)], 'jaw': [(2, 0, 0, 0), (2.3, 14, 0, 0), (2.7, 0, 0, 0)],
                        'wing*': [(.9, 0, 0, 14), (2, 0, 0, 12)], **tail_keys([(.9, 3, 9), (1.7, 3, -9)])})
    C['walk'] = loop(1.5, {**walk4(a(20), a(20)), 'body': lambda t: (1.2*sn(2*t), 0, 2.2*sn(t)), 'neck': lambda t: (3*sn(2*t, .1), -3*sn(t), 0), 'head': lambda t: (-3*sn(2*t, .1), -3*sn(t, .1), 0), 'wing*': lambda t: (0, 0, 3*sn(2*t)), **swing(7)}, n=16)
    C['turn'] = loop(.95, {**walk4(a(13), a(18)), 'body': lambda t: (0, 0, 1.6*sn(t)), 'neck': lambda t: (0, 6*sn(t, .1), 0), **swing(6)})
    C['run'] = loop(.6, {'body': lambda t: (2+a(7)*sn(t), 0, 0), 'neck': lambda t: (8-a(5)*sn(t), 0, 0), 'head': lambda t: (-4, 0, 0),
                         'armL': lambda t: (a(36)*sn(t, .05), 0, 0), 'armR': lambda t: (a(36)*sn(t, .13), 0, 0), 'thighL': lambda t: (-a(36)*sn(t, .02), 0, 0), 'thighR': lambda t: (-a(36)*sn(t, .1), 0, 0),
                         'handL': lambda t: (a(34)*max(0, sn(t, .3)), 0, 0), 'handR': lambda t: (a(34)*max(0, sn(t, .38)), 0, 0), 'footL': lambda t: (-a(30)*max(0, sn(t, .75)), 0, 0), 'footR': lambda t: (-a(30)*max(0, sn(t, .83)), 0, 0),
                         'wing*': lambda t: (0, 0, 10+6*sn(t)), **swing(5)}, [(0, .05), (.15, .22), (.3, .05), (.45, .12), (.6, .05)], events=[dust('body', .1, (0, -1, .8), 1.1)])
    C['cprep'] = K(1.25, {'body': [(.3, 4, 0, 0), (1.05, 6, 0, 0)], 'neck': [(.3, 16, 0, 0), (1.05, 20, 0, 0)], 'head': [(.3, 6, 0, 0), (1.05, 8, 0, 0)], 'armR': [(.3, -32, 0, 0), (.5, 24, 0, 0), (.7, -32, 0, 0), (.9, 24, 0, 0)],
                          'handR': [(.3, 40, 0, 0), (.5, 0, 0, 0), (.7, 40, 0, 0), (.9, 0, 0, 0)], 'thigh*': [(.4, 10, 0, 0), (1.05, 14, 0, 0)], 'foot*': [(1.05, -14, 0, 0)], 'wing*': [(.5, 0, 0, 22), (1.05, 0, 0, 26)], **tail_keys([(.4, 8, 0), (1, 10, 0)])}, events=[dust('handR', .5), dust('handR', .9)])
    C['brake'] = K(.9, {'body': [(.2, -6, 0, 0), (.5, 2, 0, 0)], 'arm*': [(.2, -28, 0, 5), (.5, -12, 0, 0)], 'thigh*': [(.2, -18, 0, 0)], 'neck': [(.2, 12, 0, 0), (.5, -5, 0, 0)], 'wing*': [(.2, 0, 0, 30)]}, events=[dust('body', .12, (0, -1, 1.2), 1.2)])
    rear = lambda b, h: {'body': [(h*.32, 4, 0, 0), (h*.77, -30, 0, 0), (h*.88, -31, 0, 0), (h, 6, 0, 0), (h*1.3, 4, 0, 0)], 'neck': [(h*.32, 12, 0, 0), (h*.77, 10, 0, 0), (h, 16, 0, 0), (h*1.3, 8, 0, 0)], 'head': [(h*.77, 8, 0, 0), (h, 6, 0, 0)], 'jaw': [(h*.5, 0, 0, 0), (h*.77, 28, 0, 0), (h, 4, 0, 0)],
                          'arm*': [(h*.32, -8, 0, 0), (h*.7, -46, 0, 8), (h*.88, -56, 0, 8), (h, -8, 0, 0), (h*1.3, -4, 0, 0)], 'hand*': [(h*.7, 62, 0, 0), (h*.88, 36, 0, 0), (h, 4, 0, 0)], 'thigh*': [(h*.77, 28, 0, 0), (h*.88, 29, 0, 0), (h, -6, 0, 0)], 'wing*': [(h*.77, 0, 0, 44), (h, 0, 0, -8)], **tail_keys([(h*.77, 12, 0), (h, -4, 0)])}
    C['stomp'] = K(2.4, rear(0, 1.3), events=[dust('body', 1.3, (0, -1, 1.6), 1.7)])
    C['butt'] = K(1.65, {'body': [(.45, 0, -7, -2), (.62, 0, 9, 2), (.95, 0, 6, 1)], 'neck': [(.45, 14, -36, 0), (.64, 8, 38, 0), (.95, 4, 26, 0)], 'head': [(.45, 8, -24, -10), (.64, -6, 26, 10), (.95, -2, 14, 4)], 'jaw': [(.45, 24, 0, 0), (.66, 4, 0, 0)], 'arm*': [(.45, 5, 0, 0), (.64, -8, 0, 0)], **tail_keys([(.45, 0, -16), (.7, 0, 18)])})
    C['roar'] = K(2.5, {'body': [(.4, 4, 0, 0), (.75, -11, 0, 0), (2, -11, 0, 0)], 'neck': [(.4, 16, 0, 0), (.75, -22, 0, 0), (1.15, -22, 8, 0), (1.55, -22, -8, 0), (2, -22, 0, 0)], 'head': [(.4, 12, 0, 0), (.75, -10, 0, 0), (2, -10, 0, 0)], 'jaw': [(.5, 0, 0, 0), (.75, 38, 0, 0), (2, 38, 0, 0), (2.3, 0, 0, 0)],
                        'arm*': [(.75, 9, 0, 7), (2, 9, 0, 7)], 'thigh*': [(.75, 11, 0, 0), (2, 11, 0, 0)], 'wing*': [(.75, 0, -10, 62), (2, 0, -10, 58)], **tail_keys([(.75, 9, 9), (1.2, 9, -9), (1.65, 9, 9)])})
    C['flinch'] = K(1.4, {'body': [(.14, -8, 5, 5), (.6, 3, -3, -2)], 'neck': [(.14, -22, 24, 0), (.6, 10, -12, 0)], 'head': [(.14, -10, 20, 12), (.6, 6, -10, -4)], 'jaw': [(.14, 30, 0, 0), (.6, 12, 0, 0)], 'arm*': [(.14, -14, 0, 8)], 'hand*': [(.14, 20, 0, 0)], 'thigh*': [(.14, 9, 0, 0)], 'wing*': [(.14, 0, 0, 34)]})
    down = {'arm*': (-26, 0, 66), 'hand*': (34, 0, 14), 'thigh*': (-34, 0, 62), 'foot*': (44, 0, 10), 'neck': (22, 0, 0), 'head': (4, 0, 8), 'jaw': (14, 0, 0), 'wing*': (0, 0, -18)}
    C['fall'] = K(.86, {'body': [(.16, -6, 0, 9), (.3, 3, 0, -5), (.62, 0, 0, 3)], **{n: [(.3, v[0]*.8, v[1], v[2]), (.45, *v), (.7, v[0]*.85, v[1], v[2])] for n, v in down.items()}}, events=[dust('body', .3, O, 1.8)])
    C['defeat'] = K(3, {'body': [(.5, -12, 0, -5), (1.2, 2, 0, 4), (1.6, 0, 0, 6), (3, 0, 0, 6)], **{n: [(.5, -v[0]*.2, 0, v[2]*.2), (1.2, *v), (3, *v)] for n, v in down.items()}, 'tail1': [(.5, 10, 0, 0), (1.5, -5, 6, 0), (3, -6, 8, 0)], 'tail2': [(1.6, 4, 8, 0), (3, 4, 10, 0)]}, events=[dust('body', 1.2, O, 2)], ends=False)

    def motion(kind, m):
        b, d, e = m['beat'], m['dur'], m['beat']+m['active']
        if kind == 'swipes': # 左右の爪
            half = (e-b)*.7; s = lambda t0, side: {('armL' if side > 0 else 'armR'): [(t0-.3, 0, 0, 0), (t0-.12, -72, 0, side*30), (t0+.05, -18, 0, -side*22), (t0+.3, 0, 0, 0)], ('handL' if side > 0 else 'handR'): [(t0-.3, 0, 0, 0), (t0-.12, 30, 0, 0), (t0+.05, 0, 0, 0)]}
            return K(d, {**s(b, 1), **s(b+half, -1), 'body': [(b-.12, -9, 10, -6), (b+.05, 5, -12, 4), (b+half-.12, -9, -10, 6), (b+half+.05, 5, 12, -4), (e+.2, 0, 0, 0)], 'neck': [(b-.12, -6, 12, 0), (b+.05, 10, -12, 0), (b+half+.05, 10, 12, 0)], 'jaw': [(b-.12, 24, 0, 0), (e, 6, 0, 0)]})
        if kind == 'lunge': # かみつき・突き上げ
            return K(d, {'body': [(b*.65, -5, 0, 0), (b, 5, 0, 0), (e, 4, 0, 0)], 'neck': [(b*.65, -26, 0, 0), (b*.85, -28, 0, 0), (b, 14, 0, 0), (e+.1, 10, 0, 0)], 'head': [(b*.65, 18, 0, 0), (b, -8, 0, 0)], 'jaw': [(b*.4, 0, 0, 0), (b*.7, 40, 0, 0), (b*.92, 40, 0, 0), (b+.05, 0, 0, 0)], 'arm*': [(b*.65, 14, 0, 0), (b, -20, 0, 0), (e+.1, -14, 0, 0)], 'thigh*': [(b*.65, -10, 0, 0), (b, 18, 0, 0)], 'wing*': [(b*.7, 0, 0, 24), (b, 0, 0, -8)]})
        if kind == 'toss': # 角・頭のすくい上げ
            return K(d, {'body': [(b*.7, 5, 0, 0), (b, -14, 0, 0), (e+.1, -10, 0, 0)], 'neck': [(b*.7, 34, -10, 0), (b*.85, 36, -10, 0), (b, -28, 6, 0), (e+.15, -22, 4, 0)], 'head': [(b*.7, 16, 0, -8), (b, -16, 0, 6)], 'arm*': [(b*.7, -12, 0, 4), (b, 8, 0, 0)], 'hand*': [(b*.7, 26, 0, 0), (b, 0, 0, 0)], **tail_keys([(b*.7, -4, 0), (b, 12, 0)])})
        if kind == 'spit': # 吐く・放つ（まっすぐ）
            return K(d, {'body': [(b*.6, -9, 0, 0), (b, 3, 0, 0), (e, 3, 0, 0)], 'neck': [(b*.6, -26, 0, 0), (b*.88, -28, 0, 0), (b, 4, 0, 0), (e, 4, 0, 0)], 'head': [(b*.6, 10, 0, 0), (b, 0, 0, 0), ((b+e)/2, 0, 4, 0), (e, 0, -4, 0)], 'jaw': [(b*.5, 4, 0, 0), (b*.9, 14, 0, 0), (b, 42, 0, 0), (e, 40, 0, 0), (e+.15, 0, 0, 0)], 'arm*': [(b*.6, 8, 0, 0), (b, -9, 0, 5), (e, -9, 0, 5)], 'wing*': [(b*.7, 0, 0, 30), (e, 0, 0, 22)], **tail_keys([(b*.6, 9, 0), (b, -2, 0)])})
        if kind == 'sweep': # 左右へ振りながら吐く
            return K(d, {'body': [(b*.7, -4, 12, 0), (b, 2, 12, 0), (e, 2, -12, 0)], 'neck': [(b*.7, -18, 26, 0), (b, 4, 24, 0), (e, 4, -26, 0)], 'head': [(b, 0, 12, 0), (e, 0, -12, 0)], 'jaw': [(b*.6, 0, 0, 0), (b, 42, 0, 0), (e, 40, 0, 0), (e+.15, 0, 0, 0)], 'arm*': [(b, -8, 0, 6), (e, -8, 0, 6)], 'wing*': [(b*.7, 0, 0, 34), (e, 0, 0, 26)]})
        if kind == 'whirl': # 回って尾でなぎ払う（体の回転は表の spin）
            return K(d, {'body': [(b*.6, 4, 0, 0), (e, 3, 0, 4)], 'neck': [(b*.6, 6, -26, 0), (b, 6, 20, 0), (e, 4, 24, 0)], 'arm*': [(b*.6, -8, 0, 10), (e, -8, 0, 10)], 'hand*': [(b*.6, 18, 0, 0), (e, 18, 0, 0)], 'wing*': [(b, 0, 0, 40), (e, 0, 0, 36)], **tail_keys([(b*.7, 2, 26), (b+.1, 2, -28), (e+.05, 2, -24)], lag=.03)})
        if kind == 'tail': # 後ろの相手へ尾を振る
            return K(d, {'body': [(b*.7, 0, -12, 0), (b, 0, -12, 0), (e, 0, 14, 0)], 'neck': [(b*.7, 0, -20, 0), (e, 0, 22, 0)], **tail_keys([(b*.7, 3, 34), (b*.93, 3, 36), (e, 2, -36)], lag=.03)})
        if kind == 'leap': # 跳び上がって落ちる
            rise, top = b*.36, b*.72; h = 3.4+1.2*(1-k)
            return K(d, {'body': [(rise*.8, 7, 0, 0), (rise*1.15, -24, 0, 0), (top, -6, 0, 0), (b*.95, 8, 0, 0), (b, 2, 0, 0)], 'neck': [(rise*.8, 14, 0, 0), (top, -8, 0, 0), (b, 16, 0, 0)], 'jaw': [(top, 24, 0, 0), (b, 0, 0, 0)], 'arm*': [(rise*.8, -16, 0, 6), (rise*1.2, -50, 0, 6), (top, -42, 0, 14), (b, -12, 0, 10), (b+.3, -8, 0, 4)], 'hand*': [(rise*1.2, 60, 0, 0), (top, 40, 0, 0), (b, 10, 0, 0)],
                         'thigh*': [(rise*.8, -18, 0, 0), (rise*1.2, 46, 0, 0), (top, 20, 0, 0), (b, -14, 0, 8)], 'foot*': [(rise*.8, 26, 0, 0), (rise*1.2, 10, 0, 0), (top, -24, 0, 0), (b, 16, 0, 0)], 'wing*': [(rise, 0, 0, 60), (rise*1.4, 0, 0, -16), (top, 0, 0, 54), (b, 0, 0, 10)], **tail_keys([(rise, -8, 0), (top, 14, 0), (b, -2, 0)])},
                     [(0, 0), (rise, 0), (b*.62, h), (top, h*.94), (b, 0), (d, 0)], [dust('body', rise, (0, -1, 0), 1.3), dust('body', b, (0, -1, 0), 2.2)])
        if kind == 'burrow': # 地面にもぐり、狙った所から飛び出す
            deep = -4.4
            return K(d, {'body': [(b*.22, 30, 0, 0), (b*.45, 42, 0, 0), (b*.8, -62, 0, 0), (b, -58, 0, 0), (b+.35, -20, 0, 0), (b+.6, 4, 0, 0)], 'arm*': [(b*.1, -50, 0, 20), (b*.18, 30, 0, 0), (b*.26, -50, 0, 20), (b*.34, 30, 0, 0), (b*.9, -80, 0, 30), (b+.2, -70, 0, 36), (b+.6, -10, 0, 0)], 'neck': [(b*.3, 10, 0, 0), (b, -10, 0, 0)], 'jaw': [(b*.9, 30, 0, 0), (b+.4, 0, 0, 0)], 'thigh*': [(b*.3, 20, 0, 0), (b, 30, 0, 0)]},
                     [(0, 0), (b*.18, .1), (b*.42, deep), (b*.86, deep), (b+.12, 1.1), (b+.42, .4), (b+.62, 0), (d, 0)], [dust('body', b*.15, (0, -1, 1), 2), dust('body', b*.35, (0, 0, 0), 2)], plant=False)
        if kind == 'burrows': # 続けて3回、もぐっては飛び出す（1.3秒おき）
            ts = [b, b+1.3, b+2.6]; lift = [(0, 0), (b*.2, .1), (b*.45, -4.4), (b*.84, -4.4)]; pitch = [(b*.22, 30, 0, 0), (b*.45, 42, 0, 0), (b*.8, -62, 0, 0)]; arm = [(b*.15, -50, 0, 20), (b*.3, 30, 0, 0)]
            for i, t in enumerate(ts):
                lift += [(t+.12, 1.2), (t+.32, .5)]+([(t+.6, -4.4), (t+1.05, -4.4)] if i < 2 else [(t+.6, 0), (d, 0)])
                pitch += [(t, -58, 0, 0), (t+.3, -10, 0, 0)]+([(t+.55, 46, 0, 0), (t+1.0, -62, 0, 0)] if i < 2 else [(t+.6, 4, 0, 0)])
                arm += [(t-.1, -80, 0, 30), (t+.2, -70, 0, 36), (t+.5, -10, 0, 0)]
            return K(d, {'body': pitch, 'arm*': arm, 'jaw': [(b*.9, 26, 0, 0), (ts[2]+.4, 0, 0, 0)]}, lift, [dust('body', b*.3, (0, 0, 0), 2)], plant=False)
        if kind == 'dig': # 地面を掘ってとばす
            return K(d, {'body': [(b*.4, 10, 0, 0), (b*.7, 11, 0, 0), (b, -9, 0, 0)], 'neck': [(b*.4, 18, 0, 0), (b, -22, 0, 0)], 'head': [(b*.4, 10, 0, 0), (b, -14, 0, 0)], 'armL': [(b*.35, -44, 0, 0), (b*.5, 34, 0, 0), (b*.7, -44, 0, 0), (b*.86, 34, 0, 0)], 'armR': [(b*.35, 34, 0, 0), (b*.5, -44, 0, 0), (b*.7, 34, 0, 0), (b*.86, -44, 0, 0)], 'hand*': [(b*.4, 24, 0, 0), (b, 0, 0, 0)]}, events=[dust('body', b*.5, (0, -1, 1.6), 1.4)])
        if kind == 'charge': # 走る（切り返しなど）。b まではかまえ、そのあと走る
            n = max(2, round((e-b)/.5)); beatkeys = lambda amp, s: [(b+(e-b)*i/(2*n), amp*s*(1 if i % 2 else -1), 0, 0) for i in range(2*n+1)]
            return K(d, {'body': [(b*.7, 6, 0, 0), (b, 3, 0, 0), *[(b+(e-b)*i/(2*n), 3+a(6)*(1 if i % 2 else -1), 0, 0) for i in range(1, 2*n+1)]], 'neck': [(b*.7, 20, 0, 0), (e, 16, 0, 0)], 'arm*': [(b*.7, 10, 0, 0), *beatkeys(a(34), 1)], 'thigh*': [(b*.7, -10, 0, 0), *beatkeys(a(34), -1)], 'wing*': [(b*.7, 0, 0, 26), (e, 0, 0, 22)]}, events=[dust('body', b+.05, (0, -1, 0), 1.4)])
        if kind == 'call': # 前足をつき、体から力を出す
            return K(d, {**rear(0, b), 'jaw': [(b*.6, 30, 0, 0), (e, 34, 0, 0), (e+.2, 0, 0, 0)]}, events=[dust('body', b, (0, -1, 1.6), 1.8)])
        if kind == 'howl': # 天を仰いで力を呼ぶ
            return K(d, {'body': [(b*.7, -10, 0, 0), (e, -10, 0, 0)], 'neck': [(b*.4, 14, 0, 0), (b*.7, -26, 0, 0), ((b+e)/2, -26, 8, 0), (e, -26, -6, 0)], 'head': [(b*.7, -12, 0, 0), (e, -12, 0, 0)], 'jaw': [(b*.5, 0, 0, 0), (b*.8, 38, 0, 0), (e, 36, 0, 0), (e+.2, 0, 0, 0)], 'arm*': [(b, 8, 0, 6), (e, 8, 0, 6)], 'wing*': [(b*.7, 0, 0, 64), (e, 0, 0, 60)]})
        if kind == 'flap': # 羽ばたいて風を送る
            n = 4; return K(d, {'body': [(b*.7, -14, 0, 0), (e, -14, 0, 0)], 'neck': [(b*.7, 10, 0, 0), (e, 10, 0, 0)], 'wing*': [(b*.6, 0, 0, 66), *[(b*.6+(e-b*.6)*i/(2*n), 0, 14 if i % 2 else 0, -14 if i % 2 else 62) for i in range(1, 2*n+1)]], 'arm*': [(b*.7, -18, 0, 0), (e, -18, 0, 0)], 'hand*': [(b*.7, 24, 0, 0), (e, 24, 0, 0)]})
        raise KeyError(kind)
    return finish(boss, moves, C, motion)


# ---------- 二本足（こぶし・武器） ----------
def biped(boss, moves, k=1., ape=False, weapon=False):
    """骨：body(腰) chest head jaw armL handL thighL footL。ape：こぶしをついて歩く。weapon：右手に武器"""
    C, lean = {}, 18 if ape else 0
    C['idle'] = K(2, {'chest': [(1, 2.5, 0, 0)], 'head': [(.7, 0, 6, 0), (1.4, 0, -5, 0)], 'arm*': [(1, 1, 0, 2.5)], 'hand*': [(1, -3, 0, 0)]})
    C['breath'] = K(3, {'chest': [(.8, -7, 0, 0), (1.4, -4, 10, 0), (2.2, -4, -8, 0)], 'head': [(.8, -4, 0, 0), (1.3, 0, 24, 0), (2, 0, -24, 0)], 'arm*': [(.8, 4, 0, 10), (2.2, 2, 0, 6)], 'hand*': [(1, -16, 0, 0), (2, -8, 0, 0)]})
    def stride(amp, up, arms):
        o = {}
        for s, p, side in (('L', 0, 1), ('R', .5, -1)):
            hi, lo = step_leg(amp, up, p, side, 1.6); o['thigh'+s] = hi; o['foot'+s] = lo
            o['arm'+s] = lambda t, p=p: (-arms*sn(t, .3-p)-(10 if ape else 0), 0, 0); o['hand'+s] = lambda t, p=p: (-10-arms*.4*(1+sn(t, .3-p)), 0, 0)
        return o
    C['walk'] = loop(1.5, {**stride(22*k, 24, 18), 'body': lambda t: (2, 5*sn(t, .1), 2.5*sn(t)), 'chest': lambda t: (3, -9*sn(t, .1), -2*sn(t)), 'head': lambda t: (-3, 4*sn(t, .1), 0)}, n=16)
    C['turn'] = loop(.95, {**stride(12*k, 22, 8), 'body': lambda t: (0, 0, 2*sn(t))})
    C['run'] = loop(.72, {**stride(36*k, 40, 34), 'body': lambda t: (10, 7*sn(t, .1), 3*sn(t)), 'chest': lambda t: (10+lean, -12*sn(t, .1), 0), 'head': lambda t: (-14-lean*.6, 4*sn(t), 0)}, [(0, .02), (.18, .2), (.36, .02), (.54, .2), (.72, .02)], events=[dust('body', .1, (0, -1.4, .5), 1.1)])
    C['cprep'] = K(1.25, {'body': [(.4, 6, 0, 0), (1.05, 12, 0, 0)], 'chest': [(.4, 14, -16, 0), (1.05, 18, -24, 0)], 'head': [(.4, -14, 12, 0), (1.05, -20, 20, 0)], 'armL': [(.4, -40, 0, 10), (1.05, -52, 0, 6)], 'handL': [(.4, -60, 0, 0), (1.05, -74, 0, 0)], 'armR': [(.4, 30, 0, -12), (1.05, 38, 0, -14)], 'handR': [(.4, -40, 0, 0), (1.05, -50, 0, 0)], 'thighL': [(1.05, -26, 0, 4)], 'thighR': [(1.05, 20, 0, -4)], 'footL': [(1.05, 24, 0, 0)], 'footR': [(1.05, 14, 0, 0)]})
    C['brake'] = K(.9, {'body': [(.2, -12, 0, 0), (.5, 3, 0, 0)], 'chest': [(.2, -6, 0, 0)], 'arm*': [(.2, -30, 0, 24)], 'thigh*': [(.2, -26, 0, 8)], 'foot*': [(.2, 12, 0, 0)]}, events=[dust('body', .12, (0, -1.4, .8), 1.3)])
    over = lambda b: {'body': [(b*.45, 6, 0, 0), (b*.77, -10, 0, 0), (b*.9, -11, 0, 0), (b, 22, 0, 0), (b*1.35, 18, 0, 0)], 'chest': [(b*.45, 8, 0, 0), (b*.77, -18, 0, 0), (b*.9, -20, 0, 0), (b, 34, 0, 0), (b*1.35, 30, 0, 0)], 'head': [(b*.77, -6, 0, 0), (b, -26, 0, 0), (b*1.35, -20, 0, 0)], 'arm*': [(b*.45, 20, 0, 12), (b*.72, -150, 0, 14), (b*.9, -168, 0, 10), (b, -58, 0, 6), (b*1.35, -50, 0, 6)], 'hand*': [(b*.72, -40, 0, 0), (b*.9, -46, 0, 0), (b, -6, 0, 0), (b*1.35, -8, 0, 0)],
                         'thigh*': [(b*.45, -14, 0, 6), (b*.8, 2, 0, 6), (b, -46, 0, 14), (b*1.35, -42, 0, 14)], 'foot*': [(b*.45, 26, 0, 0), (b*.8, 4, 0, 0), (b, 58, 0, 0), (b*1.35, 52, 0, 0)], 'jaw': [(b*.7, 26, 0, 0), (b, 8, 0, 0)]}
    C['stomp'] = K(2.4, over(1.3), events=[dust('body', 1.3, (0, -1.6, 2.4), 2)])
    hook = lambda t0, s, wide=1.: {'arm'+'LR'[s < 0]: [(t0-.4, 0, 0, 0), (t0-.14, 26, 0, s*62*wide), (t0+.04, -92, s*34, s*30), (t0+.22, -84, s*62, s*20), (t0+.5, 0, 0, 0)], 'hand'+'LR'[s < 0]: [(t0-.14, -70, 0, 0), (t0+.04, -8, 0, 0), (t0+.3, -16, 0, 0)]}
    twist = lambda ts: [q for t0, s in ts for q in ((t0-.14, 2, s*38, 0), (t0+.05, 12, -s*40, 0))]
    C['butt'] = K(1.65, {**hook(.6, -1), 'body': [(.46, 2, -10, 0), (.65, 8, 14, 0), (.95, 5, 10, 0)], 'chest': [*twist([(.6, -1)]), (.95, 10, 30, 0)], 'head': [(.65, -8, -20, 0)], 'thighL': [(.65, -26, 0, 5)], 'footL': [(.65, 22, 0, 0)], 'thighR': [(.65, 20, 0, -5)], 'armL': [(.46, -30, 0, 14), (.65, 24, 0, 16)], 'handL': [(.5, -60, 0, 0)]})
    C['roar'] = K(2.5, {'body': [(.4, 8, 0, 0), (.75, -8, 0, 0), (2, -8, 0, 0)], 'chest': [(.4, 22, 0, 0), (.75, -20, 0, 0), (2, -20, 0, 0)], 'head': [(.4, 14, 0, 0), (.75, -20, 0, 0), (1.2, -20, 10, 0), (1.6, -20, -10, 0), (2, -18, 0, 0)], 'jaw': [(.5, 0, 0, 0), (.75, 34, 0, 0), (2, 34, 0, 0), (2.3, 0, 0, 0)], 'arm*': [(.4, -40, 0, 0), (.75, 14, 0, 62), (2, 12, 0, 58)], 'hand*': [(.4, -90, 0, 0), (.75, -54, 0, 0), (2, -50, 0, 0)], 'thigh*': [(.75, -16, 0, 12), (2, -16, 0, 12)], 'foot*': [(.75, 24, 0, 0), (2, 24, 0, 0)]})
    C['flinch'] = K(1.4, {'body': [(.14, -10, 6, 4), (.6, 4, -3, 0)], 'chest': [(.14, -18, 12, 6), (.6, 8, -4, 0)], 'head': [(.14, -18, 18, 8), (.6, 8, -8, 0)], 'jaw': [(.14, 28, 0, 0)], 'arm*': [(.14, -20, 0, 40), (.6, -6, 0, 12)], 'hand*': [(.14, -40, 0, 0)], 'thighL': [(.14, 18, 0, 6)], 'thighR': [(.14, -18, 0, -6)], 'foot*': [(.14, 20, 0, 0)]})
    kneel = {'body': (14, 0, 0), 'chest': (34, 0, 4), 'head': (20, 0, 10), 'jaw': (16, 0, 0), 'arm*': (-44, 0, 18), 'hand*': (-26, 0, 0), 'thigh*': (-78, 0, 16), 'foot*': (124, 0, 0)}
    C['fall'] = K(.86, {n: [(.3, *[q*.8 for q in v]), (.45, *v), (.7, *[q*.9 for q in v])] for n, v in kneel.items()}, events=[dust('body', .35, (0, -1, 0), 2)])
    prone = {**kneel, 'body': (78, 0, 6), 'chest': (10, 0, 6), 'head': (-18, 26, 0), 'arm*': (-128, 0, 30), 'hand*': (-24, 0, 0), 'thigh*': (4, 0, 10), 'foot*': (10, 0, 0)}
    C['defeat'] = K(3, {n: [(.45, -v[0]*.12, 0, 0), (1, *kneel[n]), (1.55, *prone[n]), (3, *prone[n])] for n, v in kneel.items()}, events=[dust('body', 1.05, (0, -1, 0), 1.6), dust('body', 1.6, (0, 0, 1.4), 2.2)], ends=False)

    def motion(kind, m):
        b, d, e = m['beat'], m['dur'], m['beat']+m['active']
        if kind == 'hooks': # 左右の大振り
            t2 = b+(e-b)*.6; o = {**hook(b, 1), **hook(t2, -1)}
            return K(d, {**o, 'body': [(b-.14, 2, 10, 0), (b+.05, 8, -12, 0), (t2-.14, 4, -12, 0), (t2+.05, 8, 14, 0)], 'chest': twist([(b, 1), (t2, -1)]), 'head': [(b, -8, 0, 0), (t2, -8, 0, 0)], 'thighL': [(b, 14, 0, 5), (t2, -26, 0, 5)], 'thighR': [(b, -26, 0, -5), (t2, 16, 0, -5)], 'foot*': [(b, 18, 0, 0), (t2, 18, 0, 0)]})
        if kind == 'slam': return K(d, over(b), events=[dust('body', b, (0, -1.6, 2.4), 2.2)])
        if kind == 'spin': # 腕を広げて回る
            return K(d, {'body': [(b*.7, 6, 0, 0), (e, 4, 0, 5)], 'chest': [(b*.7, 6, -40, 0), (b, 8, 16, 0), (e, 8, 10, 0)], 'arm*': [(b*.7, -14, 0, 40), (b, 0, 0, 92), (e, 0, 0, 88)], 'hand*': [(b*.7, -50, 0, 0), (b, -8, 0, 0), (e, -8, 0, 0)], 'thigh*': [(b*.7, -18, 0, 10), (e, -14, 0, 12)], 'foot*': [(b*.7, 28, 0, 0), (e, 22, 0, 0)]})
        if kind == 'throw': # 地面からつかみ上げて投げる
            return K(d, {'body': [(b*.35, 24, 0, 0), (b*.7, -10, 0, 0), (b, 14, 0, 0)], 'chest': [(b*.35, 34, 0, 0), (b*.7, -24, 0, 0), (b, 26, 0, 0)], 'head': [(b*.35, 0, 0, 0), (b, -20, 0, 0)], 'arm*': [(b*.35, -60, 0, 4), (b*.68, -166, 0, 8), (b*.86, -178, 0, 8), (b, -74, 0, 8), (b+.25, -40, 0, 8)], 'hand*': [(b*.35, -10, 0, 0), (b*.7, -56, 0, 0), (b, -6, 0, 0)], 'thigh*': [(b*.35, -50, 0, 12), (b*.7, 0, 0, 8), (b, -24, 0, 8)], 'foot*': [(b*.35, 66, 0, 0), (b*.7, 6, 0, 0), (b, 30, 0, 0)]})
        if kind == 'leap':
            r, top = b*.36, b*.72
            return K(d, {'body': [(r, 20, 0, 0), (r*1.3, -8, 0, 0), (top, 4, 0, 0), (b, 24, 0, 0), (b+.3, 18, 0, 0)], 'chest': [(r, 24, 0, 0), (top, -22, 0, 0), (b, 34, 0, 0), (b+.3, 26, 0, 0)], 'arm*': [(r, 34, 0, 16), (top, -156, 0, 14), (b*.93, -166, 0, 12), (b, -56, 0, 8), (b+.3, -46, 0, 8)], 'hand*': [(top, -44, 0, 0), (b, -6, 0, 0)], 'head': [(top, 8, 0, 0), (b, -28, 0, 0)], 'jaw': [(top, 30, 0, 0), (b, 6, 0, 0)], 'thigh*': [(r, -56, 0, 10), (r*1.3, 12, 0, 6), (top, -50, 0, 10), (b, -60, 0, 16), (b+.3, -46, 0, 14)], 'foot*': [(r, 84, 0, 0), (r*1.3, 10, 0, 0), (top, 80, 0, 0), (b, 78, 0, 0), (b+.3, 60, 0, 0)]},
                     [(0, 0), (r, 0), (b*.62, 4), (top, 3.8), (b, 0), (d, 0)], [dust('body', r, (0, -1.4, 0), 1.5), dust('body', b, (0, -1.4, 1), 2.6)])
        if kind == 'call': # 両手を広げて力を呼ぶ
            return K(d, {'body': [(b*.6, -6, 0, 0), (e, -6, 0, 0)], 'chest': [(b*.35, 20, 0, 0), (b*.7, -18, 0, 0), (e, -16, 0, 0)], 'head': [(b*.7, -14, 0, 0), (e, -14, 0, 0)], 'jaw': [(b*.7, 32, 0, 0), (e, 30, 0, 0)], 'arm*': [(b*.35, -50, 0, 6), (b*.75, -96, 0, 74), (e, -92, 0, 70)], 'hand*': [(b*.35, -90, 0, 0), (b*.75, -30, 0, 0), (e, -30, 0, 0)], 'thigh*': [(b, -14, 0, 12), (e, -14, 0, 12)], 'foot*': [(b, 22, 0, 0), (e, 22, 0, 0)]})
        if kind == 'charge':
            n = max(2, round((e-b)/.36)); sw = lambda amp, s: [(b+(e-b)*i/n, amp*s*(1 if i % 2 else -1), 0, 0) for i in range(n+1)]
            return K(d, {'body': [(b*.8, 14, 0, 0), (e, 12, 0, 0)], 'chest': [(b*.8, 20, -22, 0), (e, 20, -10, 0)], 'head': [(b*.8, -24, 14, 0), (e, -24, 8, 0)], 'armL': [(b*.8, -60, 0, 8), (e, -60, 0, 8)], 'handL': [(b*.8, -80, 0, 0), (e, -80, 0, 0)], 'armR': [(b*.8, 40, 0, -14), (e, 30, 0, -14)], 'handR': [(b*.8, -50, 0, 0), (e, -40, 0, 0)], 'thighL': [(b*.8, -24, 0, 4), *sw(36, 1)], 'thighR': [(b*.8, 18, 0, -4), *sw(36, -1)], 'foot*': [(b*.8, 26, 0, 0), (e, 26, 0, 0)]}, events=[dust('body', b+.05, (0, -1.4, 0), 1.5)])
        # ---- 武器（右手） ----
        if kind == 'slash': # 右から左へなぎ払う
            return K(d, {'body': [(b*.75, 2, -22, 0), (b, 6, 20, 0), (e+.1, 6, 24, 0)], 'chest': [(b*.75, 4, -48, 0), (b*.92, 4, -52, 0), (b+.04, 12, 40, 0), (e+.12, 12, 50, 0)], 'head': [(b*.75, 0, 40, 0), (b, -6, -20, 0)], 'armR': [(b*.75, -30, 0, -96), (b*.92, -26, 0, -100), (b+.04, -84, 34, -20), (e+.12, -78, 60, -12)], 'handR': [(b*.75, -50, 0, 0), (b, -8, 0, 0)], 'armL': [(b*.75, -46, 0, 10), (b, 20, 0, 30)], 'handL': [(b*.75, -50, 0, 0), (b, -30, 0, 0)], 'thighL': [(b, -30, 0, 6)], 'thighR': [(b*.75, -14, 0, -6), (b, 22, 0, -6)], 'foot*': [(b*.75, 24, 0, 0), (b, 26, 0, 0)]})
        if kind == 'cleave': # 頭の上から振り下ろす
            return K(d, {'body': [(b*.75, -8, -8, 0), (b, 22, 6, 0), (e+.2, 18, 6, 0)], 'chest': [(b*.75, -20, -18, 0), (b*.9, -22, -20, 0), (b, 32, 12, 0), (e+.2, 28, 10, 0)], 'head': [(b*.75, 4, 10, 0), (b, -26, 0, 0)], 'armR': [(b*.7, -160, 0, -18), (b*.9, -176, 0, -14), (b, -62, 8, -4), (e+.2, -54, 8, -4)], 'handR': [(b*.7, -70, 0, 0), (b*.9, -80, 0, 0), (b, -4, 0, 0)], 'armL': [(b*.7, -110, 0, 6), (b, -50, 0, 0)], 'handL': [(b*.7, -70, 0, 0), (b, -40, 0, 0)], 'thighL': [(b, -44, 0, 8), (e+.2, -40, 0, 8)], 'thighR': [(b, 20, 0, -8)], 'footL': [(b, 44, 0, 0)], 'footR': [(b, 26, 0, 0)]}, events=[dust('body', b, (0, -1.6, 2.6), 1.6)])
        if kind == 'thrust': # 引いて突く
            return K(d, {'body': [(b*.75, 4, -18, 0), (b, 12, 14, 0), (e+.1, 12, 14, 0)], 'chest': [(b*.75, 6, -40, 0), (b, 16, 34, 0), (e+.1, 16, 32, 0)], 'head': [(b*.75, 0, 40, 0), (b, -14, -20, 0)], 'armR': [(b*.75, 36, 0, -20), (b, -86, 0, 0), (e+.1, -84, 0, 0)], 'handR': [(b*.75, -104, 0, 0), (b, -2, 0, 0)], 'armL': [(b*.75, -70, 0, 0), (b, 20, 0, 30)], 'thighL': [(b*.75, -10, 0, 6), (b, -46, 0, 6)], 'footL': [(b*.75, 24, 0, 0), (b, 42, 0, 0)], 'thighR': [(b, 34, 0, -4)], 'footR': [(b, 12, 0, 0)]})
        if kind == 'combo': # なぎ払い・返し・振り下ろし
            t = [b, b+(e-b)*.42, b+(e-b)*.86]
            return K(d, {'chest': [(b*.8, 4, -48, 0), (t[0]+.05, 10, 42, 0), (t[1]-.12, 6, 48, 0), (t[1]+.05, 10, -40, 0), (t[2]-.14, -18, -16, 0), (t[2]+.04, 30, 10, 0)], 'body': [(b*.8, 2, -16, 0), (t[0], 6, 16, 0), (t[1], 6, -14, 0), (t[2]-.14, -6, 0, 0), (t[2], 18, 0, 0)], 'armR': [(b*.8, -30, 0, -96), (t[0]+.05, -84, 40, -14), (t[1]-.12, -80, 60, -8), (t[1]+.05, -60, -30, -80), (t[2]-.14, -170, 0, -14), (t[2]+.04, -62, 6, -4)], 'handR': [(b*.8, -50, 0, 0), (t[0], -8, 0, 0), (t[2]-.14, -76, 0, 0), (t[2], -4, 0, 0)], 'armL': [(b*.8, -40, 0, 10), (t[0], 16, 0, 34), (t[2]-.14, -100, 0, 0), (t[2], -40, 0, 6)], 'thighL': [(t[0], -28, 0, 6), (t[1], 12, 0, 6), (t[2], -42, 0, 8)], 'thighR': [(t[0], 18, 0, -6), (t[1], -28, 0, -6), (t[2], 22, 0, -8)], 'foot*': [(t[0], 24, 0, 0), (t[2], 34, 0, 0)], 'head': [(t[0], -6, -16, 0), (t[2], -24, 0, 0)]})
        raise KeyError(kind)
    return finish(boss, moves, C, motion)


# ---------- 猿（ゴリラ）：こぶしをついて四足で動く ----------
def fours(name, fist, sole, hip, reach, foot=0., pitch=50):
    """四足の姿勢を作る関数を返す。骨の位置は art_rigs.json。fist・sole：こぶしの先と足の裏（高さ, 前後）、hip：腰の高さ、reach：こぶしをつく所（前後）、foot：足をつく所（股からの前後）、pitch：体の前かがみ"""
    J = {k: complex(v[1], v[2]) for k, v in json.loads((ROOT/'tools/bosses/art_rigs.json').read_text(encoding='utf-8'))[name]['joints'].items()}; J['fist'], J['sole'] = complex(*fist), complex(*sole)
    turn = lambda a: cmath.exp(1j*math.radians(a)); deg = lambda z: math.degrees(cmath.phase(z)); foot0 = J['thighL'].imag+foot

    def limb(root, goal, a, b, bend, parent): # 付け根から goal へ2本の骨を届かせる。bend：+1 は関節が後ろ（ひじ）、-1 は前（ひざ）
        way = goal-root; far = min(abs(way), (abs(a)+abs(b))*.995); way *= far/abs(way); open_ = math.degrees(math.acos(max(-1, min(1, (abs(a)**2+far**2-abs(b)**2)/(2*abs(a)*far)))))
        up = way/abs(way)*turn(bend*open_); low = way-up*abs(a); wrap = lambda v: (v+180) % 360-180; ua, la = deg(up/a), deg(low/b); return wrap(ua-parent), wrap(la-ua)

    def pose(dy=0., dp=0., look=8., yaw=0., roll=0., nod=0., hands=((0, 0), (0, 0)), feet=((0, 0), (0, 0))):
        """dy：腰の上下、dp：前かがみの足し引き、hands・feet：左右の（前後, 高さ）のずれ"""
        body, whole = (pitch+dp)*.55, pitch+dp; root = complex(hip+dy, J['body'].imag); chest = root+(J['chest']-J['body'])*turn(body); out = {'body': (body, yaw, roll), 'chest': (whole-body, -yaw*1.6, -roll), 'head': (look-whole+nod, yaw*.6, 0)}
        for i, s in enumerate('LR'):
            z, y = hands[i]; a, b = limb(chest+(J['armL']-J['chest'])*turn(whole), complex(y, reach+z), J['handL']-J['armL'], J['fist']-J['handL'], 1, whole); out['arm'+s], out['hand'+s] = (a, 0, 0), (b, 0, 0)
            z, y = feet[i]; a, b = limb(root+(J['thighL']-J['body'])*turn(body), complex(y, foot0+z), J['footL']-J['thighL'], J['sole']-J['footL'], -1, body); out['thigh'+s], out['foot'+s] = (a, 0, 0), (b, 0, 0)
        return out
    return pose


def gorilla(C, pose, moves, step, lift=.3):
    """biped の動きを、こぶしをついた姿勢から始めて、同じ姿勢へ戻るように直す。moves：{技: [(時, 四足の姿勢を残す割合)…]}、step：歩幅の半分"""
    base = pose(); cos = lambda t, p=0: math.cos((t-p)*math.tau)
    def film(dur, f, n=16, lift=None, events=(), ends=False): # f(0〜1) の姿勢を並べる
        S = [f(i/n) for i in range(n+1)]; c = {'duration': dur, 'tracks': {b: [[round(dur*i/n, 4), [round(v, 2) for v in q[b]]] for i, q in enumerate(S)] for b in S[0]}, 'events': list(events), 'plant': True}
        if lift: c['lift'] = [[round(dur*i/n, 4), round(lift(i/n), 3)] for i in range(n+1)]
        return c
    def pace(t, phase, amp, up, down=.64): # 地面についている間は後ろへ、残りで持ち上げて前へ
        p = (t-phase) % 1
        if p < down: return amp*(1-2*p/down), 0
        q = (p-down)/(1-down); return -amp*math.cos(q*math.pi), up*math.sin(q*math.pi)
    walk = lambda amp, up: lambda t: pose(.02*step*cos(2*t), 2*cos(2*t, .1), yaw=4*sn(t, .1), roll=2.5*sn(t), nod=3*cos(2*t, .2), hands=(pace(t, .25, amp, up), pace(t, .75, amp, up)), feet=(pace(t, 0, amp*.85, up*.7), pace(t, .5, amp*.85, up*.7)))
    C['idle'] = film(2, lambda t: pose(.02*step*sn(t), 1.5*sn(t), nod=3*sn(t, .1), roll=.8*sn(t, .2)), 8)
    look = film(3, lambda t: pose(.04*step*sn(t), -4*math.sin(t*math.pi)), 12); look['tracks']['head'] = [[t, [v[0], round(26*math.sin(t/3*math.tau), 2), 0]] for t, v in look['tracks']['head']]; C['breath'] = look
    C['walk'] = film(1.5, walk(step, lift)); C['turn'] = film(.95, walk(step*.45, lift*.8))
    # 走り：両こぶしを前につき、両足をその間へ引き寄せる
    def gallop(t):
        hands = tuple(pace(t, p, step*1.25, lift*1.7, .45) for p in (0, .1)); feet = tuple(pace(t, p, step*1.25, lift*1.3, .45) for p in (.5, .58)); return pose(-.06*step*cos(t, .25), 10*cos(t, .72), look=4, nod=5*cos(t, .8), hands=hands, feet=feet), min(f[1] for f in feet)
    C['run'] = film(.72, lambda t: gallop(t)[0], 18, lambda t: gallop(t)[1]+.02, [dust('body', .1, (0, -1.4, .5), 1.1)])
    ease = lambda t, a, b: (lambda u: u*u*(3-2*u))(max(0, min(1, (t-a)/(b-a))))
    def paw(t): # 突進の前：低く構え、片手で地面をかく
        k = ease(t, 0, .3)*(1-ease(t, .9, 1)); s = max(0, math.sin((t-.3)/.5*math.tau)) if .3 < t < .8 else 0; return pose(-.16*step*k, 5*k, look=8-4*k, nod=-6*k, hands=((0, 0), (-step*.5*s, lift*.5*s)), feet=((-step*.3*k, 0), (-step*.3*k, 0)))
    C['cprep'] = film(1.25, paw, 20)
    C['brake'] = film(.9, lambda t: pose(-.2*step*math.sin(math.pi*min(1, t*1.4)), -8*math.sin(math.pi*min(1, t*1.4)), hands=((step*.5*(1-ease(t, .4, .9)), 0),)*2, feet=((step*.3*(1-ease(t, .4, .9)), 0),)*2), 12, events=C['brake']['events'])
    for name, keep in moves.items():
        c = C[name]; d = c['duration']; keep = [(t, (w,)) for t, w in keep]; T = c['tracks']
        times = sorted({round(d*i/round(d/.09), 4) for i in range(round(d/.09)+1)} | {t for q in T.values() for t, _ in q})
        c['tracks'] = {b: [[t, [round(x+at(keep, t)[0]*y, 2) for x, y in zip(at(T[b], t) if b in T else O, base[b])]] for t in times] for b in base} | {b: q for b, q in T.items() if b not in base}
    return C


def chest_beat(C, a, b, name):
    """立ち上がって、左右のこぶしで交互に胸を打つ（a〜b 秒）"""
    T, d = C[name]['tracks'], C[name]['duration']; n = max(4, round((b-a)/.13))
    for s, side, odd in (('L', 1, 0), ('R', -1, 1)): # 打ち終わったら、元の動きの腕へ戻る
        for bone, x, near, wide in (('arm'+s, -26, 14, 34), ('hand'+s, -104, -44, -10)):
            rest = [q for q in T[bone] if q[0] > b+.12]; T[bone] = [[0, [0, 0, 0]], *[[round(a+(b-a)*i/n, 4), [x, 0, side*(wide if (i+odd) % 2 else near)]] for i in range(n+1)], *rest]
    return C


# ---------- 長い体（骨：body が前のほう、neck1 neck2 head jaw、seg1〜n が後ろ） ----------
def serpent(boss, moves, n=8, neck=2, legs=0, amp=13):
    C = {}
    def body_wave(a, x=0): # 体を左右にくねらせる
        o = {'body': lambda t: (0, -a*.35*sn(t), 0), 'head': lambda t: (0, a*.3*sn(t, .1), 0)}
        for i in range(neck): o[f'neck{i+1}'] = lambda t, i=i: (0, a*.25*sn(t, -.05*i), 0)
        for i in range(n): o[f'seg{i+1}'] = lambda t, i=i: (0, a*(.75+.05*i)*sn(t, .16+.13*i), 0)
        return o
    def crawl(a, rate): # 百足の脚：後ろへ波を送る
        o = {}
        for i in range(legs):
            for s, side in (('L', 1), ('R', -1)):
                o[f'leg{s}{i+1}'] = lambda t, i=i, side=side: (0, side*a*sn(t*rate, .13*i+(0 if side > 0 else .5)), side*a*.5*max(0, sn(t*rate, .13*i+.25+(0 if side > 0 else .5))))
        return o
    still = lambda keys: {k: v for k, v in keys.items()}
    trail = lambda ks, lag=.05: {f'seg{i+1}': [(t+lag*i, 0, y, 0) for t, y in ks] for i in range(n)}
    up = lambda ks: {f'neck{i+1}': [(t, x, y, z) for t, x, y, z in ks] for i in range(neck)}
    C['idle'] = loop(2, {**body_wave(amp*.45), **crawl(5, 1), **{f'neck{i+1}': (lambda t: (2.5*sn(t), 3*sn(t, .2), 0)) for i in range(neck)}, 'jaw': lambda t: (4+4*sn(t), 0, 0)}, plant=False)
    C['breath'] = K(3, {**up([(.8, -8, 0, 0), (1.2, -8, 14, 0), (1.9, -8, -14, 0), (2.4, -3, 0, 0)]), 'head': [(.8, 10, 0, 0), (1.2, 8, 18, 5), (1.9, 8, -18, -5)], 'jaw': [(1, 0, 0, 0), (1.3, 22, 0, 0), (1.8, 20, 0, 0), (2.2, 0, 0, 0)], **trail([(.9, 8), (1.8, -8)])}, plant=False)
    C['walk'] = loop(1.5, {**body_wave(amp), **crawl(16, 2)}, n=18, plant=False); C['turn'] = loop(.95, {**body_wave(amp*1.2), **crawl(16, 1)}, plant=False)
    C['run'] = loop(.62, {**body_wave(amp*.95), **crawl(24, 1), **{f'neck{i+1}': (lambda t: (20/neck, 0, 0)) for i in range(neck)}}, events=[dust('body', .1, (0, -.5, .6), .9)], plant=False)
    C['cprep'] = K(1.25, {**up([(.4, -10, 0, 0), (.8, 12, 0, 0), (1.1, 18, 0, 0)]), 'head': [(.4, 12, 0, 0), (1.1, -16, 0, 0)], 'jaw': [(.5, 24, 0, 0), (1.1, 28, 0, 0)], **trail([(.35, 20), (.65, -20), (.95, 20)], .02)}, plant=False)
    C['brake'] = K(.9, {**up([(.2, -10, 0, 0), (.5, 4, 0, 0)]), **trail([(.2, 14), (.5, -8)])}, events=[dust('body', .12, (0, -.5, 1), 1.2)], plant=False)
    high = lambda b: {**up([(b*.4, 6, 0, 0), (b*.77, -26, 0, 0), (b*.9, -28, 0, 0), (b, 30, 0, 0), (b*1.3, 26, 0, 0)]), 'head': [(b*.77, 26, 0, 0), (b, -30, 0, 0), (b*1.3, -26, 0, 0)], 'jaw': [(b*.6, 10, 0, 0), (b*.8, 34, 0, 0), (b, 6, 0, 0)], **trail([(b*.6, 14), (b, -8)], .03)}
    C['stomp'] = K(2.4, high(1.3), events=[dust('head', 1.3, O, 1.6)], plant=False)
    C['butt'] = K(1.65, {**up([(.42, -14, -16, 0), (.6, 20, 14, 0), (.95, 14, 8, 0)]), 'head': [(.42, 16, -16, 0), (.6, -22, 12, 0), (.95, -14, 6, 0)], 'jaw': [(.25, 0, 0, 0), (.42, 42, 0, 0), (.56, 40, 0, 0), (.64, 0, 0, 0)], **trail([(.42, 12), (.65, -10)], .02)}, plant=False)
    C['roar'] = K(2.5, {**up([(.4, 10, 0, 0), (.75, -20, 0, 0), (1.15, -20, 8, 0), (1.6, -20, -8, 0), (2, -18, 0, 0)]), 'head': [(.4, 10, 0, 0), (.75, 14, 0, 0), (2, 14, 0, 0)], 'jaw': [(.5, 0, 0, 0), (.75, 46, 0, 0), (2, 44, 0, 0), (2.3, 0, 0, 0)], **trail([(.75, 14), (1.2, -14), (1.65, 14)])}, plant=False)
    C['flinch'] = K(1.4, {**up([(.14, -16, 18, 6), (.6, 8, -8, 0)]), 'head': [(.14, 6, 20, 10), (.6, 0, -10, 0)], 'jaw': [(.14, 36, 0, 0)], **trail([(.16, 18), (.5, -12)], .02)}, plant=False)
    lie = {**{f'neck{i+1}': (34 if i == 0 else 6, 10, 8) for i in range(neck)}, 'head': (-24, 10, 14), 'jaw': (24, 0, 0)}
    curl = {f'seg{i+1}': (0, 20 if i < n//2 else -16, 0) for i in range(n)}
    C['fall'] = K(.86, {k: [(.3, *[q*.9 for q in v]), (.45, *v), (.7, *[q*.95 for q in v])] for k, v in lie.items()}, events=[dust('head', .35, O, 1.4)], plant=False)
    flail = {f'leg{s}{i+1}': [(t, 0, 0, side*(24+12*math.sin(t*20+i))) for t in (.3, .5, .7, .9, 1.1, 1.3, 1.5, 1.8)]+[(3, 0, 0, side*26)] for i in range(legs) for s, side in (('L', 1), ('R', -1))}
    C['defeat'] = K(3, {**{k: [(.4, -v[0]*.5, 12, 0), (.8, -v[0]*.4, -12, 0), (1.35, *v), (3, *v)] for k, v in lie.items()}, **{k: [(.4, 0, -v[1]*.6, 0), (.9, 0, v[1]*.6, 0), (1.6, *v), (3, *v)] for k, v in curl.items()}, **flail}, events=[dust('head', 1.35, O, 1.8)], ends=False, plant=False)

    def motion(kind, m):
        b, d, e = m['beat'], m['dur'], m['beat']+m['active']
        if kind == 'lunge': return K(d, {**up([(b*.7, -20, 0, 0), (b*.88, -22, 0, 0), (b, 26, 0, 0), (e+.1, 22, 0, 0)]), 'head': [(b*.7, 26, 0, 0), (b, -28, 0, 0), (e+.1, -22, 0, 0)], 'jaw': [(b*.4, 0, 0, 0), (b*.75, 48, 0, 0), (b*.95, 48, 0, 0), (b+.06, 0, 0, 0)], **trail([(b*.7, 18), (b, -6)], .02)}, plant=False)
        if kind == 'spit': return K(d, {**up([(b*.65, -16, 0, 0), (b*.9, -18, 0, 0), (b, 10, 0, 0), (e, 10, 0, 0)]), 'head': [(b*.65, 12, 0, 0), (b, -8, 0, 0), ((b+e)/2, -8, 4, 0), (e, -8, -4, 0)], 'jaw': [(b*.6, 6, 0, 0), (b, 46, 0, 0), (e, 44, 0, 0), (e+.15, 0, 0, 0)], **trail([(b*.6, 10), (b, -4)])}, plant=False)
        if kind == 'sweep': return K(d, {**up([(b*.7, -12, 22, 0), (b, 8, 22, 0), (e, 8, -24, 0)]), 'head': [(b, -6, 14, 0), (e, -6, -14, 0)], 'jaw': [(b*.7, 6, 0, 0), (b, 46, 0, 0), (e, 44, 0, 0), (e+.15, 0, 0, 0)]}, plant=False)
        if kind == 'coil': # とぐろを巻いて回る（体の回転は表の spin）
            return K(d, {**{f'seg{i+1}': [(b*.75, 0, 42, 0), (e, 0, 44, 0)] for i in range(n)}, **up([(b*.75, -4, 10, 0), (e, -4, 10, 0)]), 'jaw': [(b, 26, 0, 0), (e, 20, 0, 0)]}, plant=False)
        if kind == 'whip': # 尾を前へ振り回す
            return K(d, {**{f'seg{i+1}': [(b*.7+.02*i, 0, -20, 0), (b+.02*i, 0, 26, 0), (min(d-.05, e+.02*i), 0, 28, 0)] for i in range(n)}, 'body': [(b*.7, 0, -10, 0), (e, 0, 12, 0)], **up([(b, 4, -8, 0)])}, plant=False)
        if kind == 'charge': # 蛇行して突っ込む
            q = max(3, round((e-b)/.18)); zig = lambda a_, lag: [(b+(e-b)*i/q+lag, 0, a_*(1 if i % 2 else -1), 0) for i in range(q+1)]
            return K(d, {**{f'seg{i+1}': [(b*.6, 0, 12, 0), *zig(amp*1.25, .03*i)] for i in range(n)}, **up([(b*.6, -12, 0, 0), (b, 16, 0, 0), (e, 16, 0, 0)]), 'head': [(b, -16, 0, 0), (e, -16, 0, 0)], 'jaw': [(b, 30, 0, 0), (e, 28, 0, 0)]}, events=[dust('body', b+.05, (0, -.5, 0), 1.3)], plant=False)
        if kind == 'burrow': # 頭から地面へもぐり、狙った所から飛び出す
            return K(d, {**up([(b*.12, -18, 0, 0), (b*.3, 34, 0, 0), (b*.7, -30, 0, 0), (b+.1, -30, 0, 0), (b+.5, 4, 0, 0)]), 'body': [(b*.3, 24, 0, 0), (b*.75, -40, 0, 0), (b+.1, -34, 0, 0), (b+.6, 0, 0, 0)], 'jaw': [(b*.9, 44, 0, 0), (b+.4, 0, 0, 0)]}, [(0, 0), (b*.2, 0), (b*.45, -4.6), (b*.86, -4.6), (b+.1, .5), (b+.5, .1), (b+.7, 0), (d, 0)], [dust('body', b*.25, (0, 0, 1), 1.8)], plant=False)
        if kind == 'call': return K(d, high(b), events=[dust('head', b, O, 1.8)], plant=False)
        if kind == 'howl': return K(d, {**up([(b*.7, -22, 0, 0), ((b+e)/2, -22, 8, 0), (e, -22, -6, 0)]), 'head': [(b*.7, 6, 0, 0), (e, 6, 0, 0)], 'jaw': [(b*.6, 0, 0, 0), (b*.85, 46, 0, 0), (e, 44, 0, 0), (e+.2, 0, 0, 0)], **trail([(b, 16), ((b+e)/2, -16), (e, 16)])}, plant=False)
        raise KeyError(kind)
    finish(boss, moves, C, motion)
    if legs: # 技の間も脚を少し動かす
        for name, c in C.items():
            if name in ('idle', 'walk', 'turn', 'run', 'defeat'): continue
            q = max(2, round(c['duration']/.16))
            for i in range(legs):
                for s, side in (('L', 1), ('R', -1)): c['tracks'][f'leg{s}{i+1}'] = [[round(c['duration']*j/q, 3), [0, round(side*8*math.sin(j*2.1+i*.8), 1), 0]] for j in range(q+1)]
    return C


# ---------- 八本脚（骨：body abd(腹) head jaw* legL1〜4 shinL1〜4） ----------
def spider(boss, moves):
    C = {}
    side = lambda s: 1 if s == 'L' else -1
    def pose(fn, base=None): # fn(i, side) -> (上げる角度, 前後, すねの角度)
        o = dict(base or {})
        for i in range(4):
            for s in 'LR': o[f'leg{s}{i+1}'], o[f'shin{s}{i+1}'] = fn(i, s)
        return o
    def gait(a, up):
        def leg(i, s):
            p = (i*.25+(.5 if s == 'R' else 0)+(.5 if i % 2 else 0)) % 1; z = side(s)
            return (lambda t: (0, z*a*sn(t, p), z*up*max(0, sn(t, p+.25)))), (lambda t: (0, 0, -z*up*.6*max(0, sn(t, p+.25))))
        return pose(leg)
    C['idle'] = K(2, {'body': [(1, 1, 0, 0)], 'abd': [(1, -4, 0, 0)], 'jaw*': [(.5, 10, 0, 0), (.8, 0, 0, 0), (1.3, 10, 0, 0)], 'legL1': [(.5, 0, 0, 14), (.8, 0, 0, 0)], 'legR2': [(1.2, 0, 0, -12), (1.5, 0, 0, 0)]})
    C['breath'] = K(3, {'body': [(.8, -8, 0, 0), (1.6, -8, 8, 0), (2.2, -6, -8, 0)], 'abd': [(.8, 8, 0, 0), (2.2, 8, 0, 0)], 'leg*1': [(.8, 0, 14, 44), (1.4, 0, 0, 52), (2.2, 0, 14, 44)], 'shin*1': [(.8, 0, 0, 24), (2.2, 0, 0, 24)], 'jaw*': [(1, 20, 0, 0), (2, 18, 0, 0)]})
    C['walk'] = loop(1.1, {**gait(17, 20), 'body': lambda t: (0, 1.5*sn(t), 1.5*sn(2*t)), 'abd': lambda t: (2*sn(2*t), 3*sn(t, .2), 0)}, n=16); C['turn'] = loop(.8, gait(14, 20)); C['run'] = loop(.42, {**gait(24, 28), 'body': lambda t: (4, 0, 2*sn(t))}, events=[dust('body', .1, (0, -1, .5), .9)])
    crouch = pose(lambda i, s: ([(.5, 0, 0, side(s)*20), (1.05, 0, 0, side(s)*24)], [(.5, 0, 0, -side(s)*22), (1.05, 0, 0, -side(s)*26)]))
    C['cprep'] = K(1.25, {**crouch, 'body': [(.5, -6, 0, 0), (1.05, -8, 0, 0)], 'abd': [(.5, -14, 0, 0), (1.05, -16, 0, 0)], 'jaw*': [(.4, 22, 0, 0), (1.05, 24, 0, 0)]})
    C['brake'] = K(.9, {'body': [(.2, -8, 0, 0)], 'abd': [(.2, 10, 0, 0)], 'leg*1': [(.2, 0, -14, 10)], 'leg*2': [(.2, 0, -10, 8)]}, events=[dust('body', .12, (0, -1, 1), 1.2)])
    rear = lambda b: {'body': [(b*.4, 6, 0, 0), (b*.78, -28, 0, 0), (b*.9, -30, 0, 0), (b, 8, 0, 0), (b*1.3, 5, 0, 0)], 'abd': [(b*.78, 22, 0, 0), (b, -6, 0, 0)], 'leg*1': [(b*.6, 0, 20, 58), (b*.9, 0, 20, 70), (b, 0, 26, -8), (b*1.3, 0, 22, -4)], 'shin*1': [(b*.6, 0, 0, 40), (b*.9, 0, 0, 46), (b, 0, 0, 20)], 'leg*2': [(b*.6, 0, 14, 44), (b*.9, 0, 14, 52), (b, 0, 14, -6)], 'shin*2': [(b*.9, 0, 0, 30), (b, 0, 0, 10)], 'jaw*': [(b*.7, 28, 0, 0), (b, 0, 0, 0)]}
    C['stomp'] = K(2.4, rear(1.3), events=[dust('body', 1.3, (0, -1, 2), 1.7)])
    C['butt'] = K(1.65, {'body': [(.45, -10, -8, 0), (.6, 8, 8, 0), (.95, 5, 5, 0)], 'legR1': [(.45, 0, 10, -74), (.6, 0, -34, 6), (.95, 0, -30, 2)], 'shinR1': [(.45, 0, 0, -40), (.6, 0, 0, -26)], 'legL1': [(.45, 0, 0, 16), (.6, 0, 0, 0)], 'jaw*': [(.45, 26, 0, 0), (.62, 0, 0, 0)]})
    C['roar'] = K(2.5, {'body': [(.4, 6, 0, 0), (.75, -24, 0, 0), (2, -24, 0, 0)], 'abd': [(.75, 20, 0, 0), (2, 20, 0, 0)], 'leg*1': [(.75, 0, 0, 72), (1.1, 0, 14, 62), (1.5, 0, -10, 72), (2, 0, 0, 66)], 'shin*1': [(.75, 0, 0, 34), (2, 0, 0, 34)], 'leg*2': [(.75, 0, 0, 44), (2, 0, 0, 44)], 'jaw*': [(.75, 34, 0, 0), (1.2, 16, 0, 0), (1.6, 34, 0, 0), (2, 30, 0, 0)]})
    C['flinch'] = K(1.4, {'body': [(.14, -14, 8, 8), (.6, 4, -3, 0)], 'abd': [(.14, 12, 6, 0)], 'leg*1': [(.14, 0, 0, 40)], 'leg*3': [(.14, 0, 0, 20)], 'jaw*': [(.14, 30, 0, 0)]})
    fold = pose(lambda i, s: ((0, 0, side(s)*(58+4*i)), (0, 0, -side(s)*(92+5*i))))
    C['fall'] = K(.86, {'body': [(.16, 0, 0, 10), (.3, 0, 0, -5)], **{k: [(.35, *v), (.6, v[0], v[1], v[2]*.8)] for k, v in fold.items()}}, events=[dust('body', .3, O, 1.8)])
    C['defeat'] = K(3, {'body': [(.4, -16, 0, 0), (.9, 6, 0, 0), (1.3, 0, 0, 5), (3, 0, 0, 5)], 'abd': [(.4, 10, 0, 0), (1.3, -6, 0, 0), (3, -8, 0, 0)], **{k: [(.4, 0, 0, v[2]*.3), (1.2, *v), (1.6, v[0], v[1], v[2]*.85), (2, *v), (3, *v)] for k, v in fold.items()}, 'jaw*': [(.4, 34, 0, 0), (1.4, 6, 0, 0), (3, 8, 0, 0)]}, events=[dust('body', 1.2, O, 2)], ends=False)

    def motion(kind, m):
        b, d, e = m['beat'], m['dur'], m['beat']+m['active']
        if kind == 'stabs': # 前脚で左右に突く
            t2 = b+(e-b)*.6; o = lambda t0, s: {f'leg{s}1': [(t0-.34, 0, 0, 0), (t0-.12, 0, side(s)*8, side(s)*76), (t0+.03, 0, -side(s)*30, -side(s)*4), (t0+.3, 0, 0, 0)], f'shin{s}1': [(t0-.12, 0, 0, side(s)*44), (t0+.03, 0, 0, side(s)*24), (t0+.3, 0, 0, 0)]}
            return K(d, {**o(b, 'L'), **o(t2, 'R'), 'body': [(b-.12, -10, 6, 0), (b+.03, 8, -8, 0), (t2-.12, -10, -6, 0), (t2+.03, 8, 8, 0)], 'jaw*': [(b, 20, 0, 0), (e, 8, 0, 0)]})
        if kind == 'spit': return K(d, {'body': [(b*.7, -16, 0, 0), (b, 6, 0, 0), (e, 6, 0, 0)], 'abd': [(b*.7, 16, 0, 0), (b, -10, 0, 0), (e, -8, 0, 0)], 'leg*1': [(b*.7, 0, 0, 40), (b, 0, 10, 6)], 'jaw*': [(b*.6, 4, 0, 0), (b, 36, 0, 0), (e, 32, 0, 0), (e+.2, 0, 0, 0)]})
        if kind == 'shoot': # 腹を前へ曲げて糸を出す
            return K(d, {'body': [(b*.7, -22, 0, 0), (e, -22, 0, 0)], 'abd': [(b*.7, 52, 0, 0), (b, 66, 0, 0), (e, 62, 0, 0)], 'leg*1': [(b*.7, 0, 0, 34), (e, 0, 0, 34)], 'leg*2': [(b*.7, 0, 0, 16), (e, 0, 0, 16)]})
        if kind == 'leap':
            r, top = b*.36, b*.72; tuck = pose(lambda i, s: ([(r*.8, 0, 0, side(s)*24), (r*1.2, 0, 0, -side(s)*18), (top, 0, 0, side(s)*30), (b, 0, 0, side(s)*18), (b+.3, 0, 0, side(s)*8)], [(r*.8, 0, 0, -side(s)*26), (top, 0, 0, -side(s)*40), (b, 0, 0, -side(s)*20), (b+.3, 0, 0, -side(s)*8)]))
            return K(d, {**tuck, 'body': [(r*1.2, -18, 0, 0), (top, 0, 0, 0), (b, 6, 0, 0)], 'abd': [(top, 12, 0, 0), (b, -12, 0, 0)], 'jaw*': [(top, 34, 0, 0), (b, 4, 0, 0)]}, [(0, 0), (r, 0), (b*.62, 4.2), (top, 4), (b, 0), (d, 0)], [dust('body', r, (0, -1, 0), 1.3), dust('body', b, (0, -1, 0), 2.4)])
        if kind == 'burrow': # 砂にもぐり、狙った所から飛び出す
            return K(d, {'body': [(b*.25, 26, 0, 0), (b*.45, 34, 0, 0), (b*.8, -50, 0, 0), (b, -46, 0, 0), (b+.4, -8, 0, 0)], 'leg*1': [(b*.15, 0, 20, 30), (b*.25, 0, -14, 0), (b*.35, 0, 20, 30), (b, 0, 0, 50), (b+.5, 0, 0, 0)], 'abd': [(b*.4, 20, 0, 0), (b, -30, 0, 0), (b+.4, 0, 0, 0)]},
                     [(0, 0), (b*.2, .1), (b*.44, -3.6), (b*.86, -3.6), (b+.12, .9), (b+.45, .2), (b+.62, 0), (d, 0)], [dust('body', b*.2, (0, -1, 1), 2), dust('body', b*.4, (0, 0, 0), 2)], plant=False)
        if kind == 'spin': return K(d, {'body': [(b*.7, 6, 0, 0), (e, 5, 0, 0)], 'leg*1': [(b*.7, 0, 20, 30), (b, 0, 0, 16), (e, 0, 0, 14)], 'shin*1': [(b, 0, 0, 40), (e, 0, 0, 40)], 'leg*2': [(b, 0, 0, 14), (e, 0, 0, 12)], 'shin*2': [(b, 0, 0, 36), (e, 0, 0, 34)], 'abd': [(b, -6, -10, 0), (e, -6, 8, 0)]})
        if kind == 'charge':
            q = max(3, round((e-b)/.12)); leg = lambda i, s: ([(b+(e-b)*j/q, 0, side(s)*24*(1 if (j+i+(s == 'R')) % 2 else -1), side(s)*10) for j in range(q+1)], [(b, 0, 0, 0)])
            return K(d, {**pose(leg), 'body': [(b*.7, -8, 0, 0), (b, 6, 0, 0), (e, 5, 0, 0)], 'jaw*': [(b, 28, 0, 0), (e, 26, 0, 0)]})
        if kind == 'call': return K(d, rear(b), events=[dust('body', b, (0, -1, 2), 1.8)])
        if kind == 'howl': return K(d, {**{k: v for k, v in C['roar']['tracks'].items() if False}, 'body': [(b*.8, -26, 0, 0), (e, -26, 0, 0)], 'abd': [(b*.8, 24, 0, 0), (e, 24, 0, 0)], 'leg*1': [(b*.8, 0, 0, 72), ((b+e)/2, 0, 12, 60), (e, 0, 0, 70)], 'shin*1': [(b*.8, 0, 0, 34), (e, 0, 0, 34)], 'jaw*': [(b*.8, 34, 0, 0), (e, 30, 0, 0)]})
        raise KeyError(kind)
    return finish(boss, moves, C, motion)


# ---------- 飛ぶ雑魚（骨：body head jaw wingL tipL thighL footL tail1〜2） ----------
def flyer(beat=.5, fold=(0, 62, -24), tip=(0, 60, 0), flap=40):
    """高さは mobs.js が決める。idle は地面で休む姿、walk は羽ばたき"""
    rest = {'wing*': lambda t: fold, 'tip*': lambda t: tip}
    C = {'idle': loop(2, {**rest, 'body': lambda t: (1.5*sn(t), 0, 0), 'head': lambda t: (3*sn(t), 16*sn(t, .1), 0)})}
    C['walk'] = loop(beat, {'wing*': lambda t: (0, 6*sn(t, .25), 8+flap*sn(t)), 'tip*': lambda t: (0, 0, flap*.6*sn(t, .16)), 'body': lambda t: (4-3*sn(t, .2), 0, 0), 'head': lambda t: (-4+2*sn(t), 0, 0), 'thigh*': lambda t: (24+3*sn(t), 0, 0), 'tail1': lambda t: (6*sn(t, .3), 0, 0)})
    C['wind'] = K(1, {'body': [(.6, -32, 0, 0), (1, -36, 0, 0)], 'head': [(.6, 22, 0, 0), (1, 24, 0, 0)], 'jaw': [(.5, 30, 0, 0), (1, 34, 0, 0)], 'wing*': [(0, 0, 0, 10), (.25, 0, 0, -20), (.6, 0, 0, 58), (1, 0, 0, 64)], 'tip*': [(.6, 0, 0, 24), (1, 0, 0, 26)], 'thigh*': [(0, 20, 0, 0), (.7, -40, 0, 0), (1, -44, 0, 0)]}, ends=False, plant=False)
    C['strike'] = K(.5, {'body': [(0, -30, 0, 0), (.1, 24, 0, 0), (.3, 16, 0, 0)], 'head': [(.1, -14, 0, 0)], 'jaw': [(0, 34, 0, 0), (.12, 0, 0, 0)], 'wing*': [(0, 0, 0, 60), (.1, 0, -24, -34), (.3, 0, 0, 20)], 'tip*': [(.1, 0, 0, -20)], 'thigh*': [(0, -44, 0, 0), (.1, -60, 0, 0), (.4, 10, 0, 0)]}, plant=False)
    C['dash'] = loop(.3, {'body': lambda t: (22, 0, 5*sn(t)), 'head': lambda t: (-18, 0, 0), 'jaw': lambda t: (26, 0, 0), 'wing*': lambda t: (0, 34, 16+9*sn(t)), 'tip*': lambda t: (0, 26, 5*sn(t, .2)), 'thigh*': lambda t: (46, 0, 0)}, n=6)
    C['hit'] = K(.4, {'body': [(.08, -26, 14, 14)], 'head': [(.08, -16, 20, 0)], 'jaw': [(.08, 30, 0, 0)], 'wing*': [(.08, 0, 0, 40), (.2, 0, 0, -20)]}, plant=False)
    C['die'] = K(1.2, {'body': [(.2, -20, 0, 20), (.5, 8, 0, -8), (.8, 4, 0, 6)], 'head': [(.3, -20, 0, 0), (.7, 14, 20, 0)], 'jaw': [(.2, 30, 0, 0), (1, 12, 0, 0)], 'wing*': [(.2, 0, 0, 50), (.6, 0, 26, -14), (.8, 0, 26, -10)], 'tip*': [(.6, 0, 20, -8)], 'thigh*': [(.6, 60, 0, 10)]}, ends=False, plant=False)
    return C


# ---------- はねる・ただよう雑魚（骨：body、あれば top） ----------
def blob(hop=True):
    sq = lambda ks: [[t, [x, y, x]] for t, x, y in ks]
    C = {'idle': loop(2, {'top': lambda t: (4*sn(t), 0, 4*sn(t, .25))}), 'walk': loop(1, {'top': lambda t: (10*sn(t), 0, 4*sn(t, .3))})}
    C['idle']['squash'] = sq([(0, 1, 1), (.5, 1.04, .95), (1, 1, 1), (1.5, 1.04, .95), (2, 1, 1)])
    C['walk']['squash'] = sq([(0, 1.12, .84), (.25, .92, 1.14), (.5, .94, 1.1), (.75, 1.14, .82), (1, 1.12, .84)] if hop else [(0, 1, 1), (.5, .95, 1.07), (1, 1, 1)])
    if hop: C['walk']['lift'] = [[0, 0], [.12, 0], [.4, .24], [.68, 0], [1, 0]]
    C['wind'] = {**K(1, {'top': [(.7, -14, 0, 0), (1, -16, 0, 0)]}, ends=False), 'squash': sq([(0, 1, 1), (.5, 1.24, .68), (.9, 1.3, .62), (1, 1.3, .62)])}
    C['strike'] = {**K(.75, {'top': [(.15, 20, 0, 0), (.45, -10, 0, 0)]}), 'squash': sq([(0, 1.2, .7), (.12, .82, 1.28), (.38, .9, 1.16), (.5, 1.36, .58), (.62, .94, 1.1), (.75, 1, 1)]), **({'lift': [[0, 0], [.08, .1], [.27, 1.15], [.48, 0], [.75, 0]]} if hop else {})}
    C['dash'] = C['walk']; C['hit'] = {**K(.4, {'top': [(.08, -24, 10, 0)]}), 'squash': sq([(0, 1, 1), (.08, 1.2, .78), (.22, .92, 1.1), (.4, 1, 1)])}
    C['die'] = {**K(1.2, {'top': [(.5, 30, 0, 20)]}, ends=False), 'squash': sq([(0, 1, 1), (.12, .84, 1.24), (.45, 1.45, .3), (.6, 1.4, .34), (1.2, 1.55, .16)])}
    return C


# ---------- あとから足す部品 ----------
def of(boss):
    """data/world.json のボスの動きを、体の型から作る"""
    w = WORLD['bosses'][boss]; k = w.get('k', 1.)
    return {'quad': lambda: quad(boss, None, k), 'biped': lambda: biped(boss, None, k, w.get('ape', False), w.get('weapon', False)), 'spider': lambda: spider(boss, None)}[w['body']]()


def quad_mob(k=1., attack='lunge', beat=.9, dash='run'): return mob(quad(None, dict(atk=(attack, beat, .3, beat+1)), k), 'atk', beat, dash=dash)
def biped_mob(attack='slash', beat=.9, weapon=True, k=1.): return mob(biped(None, dict(atk=(attack, beat, .3, beat+1)), k, False, weapon), 'atk', beat)
def spider_mob(attack='stabs', beat=.9): return mob(spider(None, dict(atk=(attack, beat, .3, beat+1))), 'atk', beat)
def serpent_mob(n, neck, attack='lunge', beat=.9, amp=12): return mob(serpent(None, dict(atk=(attack, beat, .3, beat+1)), n, neck, 0, amp), 'atk', beat)


def floating(C, sink=1.1, roll=8):
    """宙に浮く体（魚・エイ）：地面に足をつけない。倒れた時だけ落ちる"""
    for name, c in C.items():
        c.pop('plant', None)
        if name in ('fall', 'defeat', 'die'): # 頭を下げすぎず、体を少しかたむけて落ちる
            for bone, q in c['tracks'].items():
                if bone.startswith('neck') or bone == 'head': c['tracks'][bone] = [[t, [v[0]*.2, v[1], v[2]]] for t, v in q]
            d = c['duration']; c['tracks']['body'] = [[0, [0, 0, 0]], [d*.4, [4, 0, roll]], [d, [4, 0, roll if name != 'fall' else 0]]]; c['lift'] = [[0, 0], [d*.4, -sink], [d, -sink]]
        elif not c.get('lift'): d = c['duration']; c['lift'] = [[round(d*i/8, 4), round(.09*math.sin(i/8*math.tau), 4)] for i in range(9)]
    return C


def flapping(C, amp=16, bones=('wing', 'tip'), rate=1.2, down=-14):
    """ひれ・羽を、どの動きの間もゆっくり打たせる"""
    for name, c in C.items():
        d = c['duration']; dead = name in ('fall', 'defeat', 'die'); n = max(1, round(d*rate*(2 if name in ('run', 'dash', 'zig') else 1)))
        for j, bone in enumerate(bones):
            for side, s in (('L', 1), ('R', -1)): c['tracks'][bone+side] = [[round(d*i/(n*8), 4), [0, 0, round(s*(down*min(1, i/8) if dead else amp*math.sin((i/8-j*.16)*math.tau)), 2)]] for i in range(n*8+1)]
    return C


def swing(C, bone, amp, rate=.8, axis=0):
    """耳・鼻・しっぽなど、1つの骨をゆらす"""
    for name, c in C.items():
        d = c['duration']; n = max(1, round(d*rate)); v = lambda i: [round(amp*math.sin(i/8*math.tau), 2) if a == axis else 0 for a in range(3)]
        c['tracks'].setdefault(bone, [[round(d*i/(n*8), 4), v(i)] for i in range(n*8+1)])
    return C


def stinger(C, sting, hit=(52, 26, 14, 8)):
    """蠍の尾を、体の動きに合わせてしならせる。sting：{動きの名前: 刺す時}、hit：刺した時の尾の節ごとの角度（元から強く巻いた尾は、先をのばす）"""
    for name, c in C.items():
        d, T = c['duration'], c['tracks']
        for i, bone in enumerate(('abd', 'tail1', 'tail2', 'tail3')):
            if name in sting: b = sting[name]; k = [(0, 0), (b*.5, -16), (b*.82, -20), (b, hit[i]), (b+.2, round(hit[i]*.86, 2)), (min(d, b+.75), 0), (d, 0)]
            elif name in ('defeat', 'fall'): k = [(0, 0), (d*.4, (-34, -20, -14, 10)[i]), (d, (-36, -20, -14, 10)[i] if name == 'defeat' else 0)]
            else: n = max(1, round(d*.8)); T[bone] = [[round(d*j/(n*8), 4), [round((3+2*i)*math.sin((j/8-.12*i)*math.tau), 2), round((3+i)*math.sin((j/8-.12*i)*math.tau), 2), 0]] for j in range(n*8+1)]; continue
            T[bone] = [[round(t, 4), [x, 0, 0]] for t, x in k]
    return C


def strider(C, k=1.):
    """二本足の鳥：走る時の脚を左右交互にする"""
    for name, dur, amp, up in (('run', .5, 44, 62), ('walk', 1.2, 24, 34)):
        legs = {}
        for s, p, side in (('L', 0, 1), ('R', .5, -1)): legs['thigh'+s], legs['foot'+s] = step_leg(amp*k, up, p, side, 1.)
        fast = name == 'run'; C[name] = loop(dur, {**legs, 'body': lambda t: ((8 if fast else 2)+2*sn(2*t), 0, 2*sn(t)), 'neck': lambda t: ((22 if fast else 6)+6*sn(2*t, .1), 0, 0), 'head': lambda t: (-(18 if fast else 6)-6*sn(2*t, .1), 0, 0), 'wing*': lambda t: (0, 0, (16 if fast else 2)+6*sn(2*t)), 'tail1': lambda t: (5*sn(2*t), 0, 0)}, [(0, .03), (dur*.25, .2), (dur*.5, .03), (dur*.75, .2), (dur, .03)] if fast else None, n=16, events=[dust('body', .1, (0, -1.4, .3), .9)] if fast else ())
    return C


def hopper():
    """カンガルー：歩く時も攻撃も、両足で跳ぶ（骨：body chest head armL handL thighL footL tail1〜3）"""
    tail = lambda f: {f'tail{i+1}': (lambda t, i=i: (f(t)*(1-.2*i), 0, 0)) for i in range(3)}
    C = {'idle': loop(2, {'chest': lambda t: (2*sn(t), 0, 0), 'head': lambda t: (2*sn(t), 14*sn(t, .1), 0), 'arm*': lambda t: (3*sn(t), 0, 0), **tail(lambda t: 3*sn(t))})}
    C['walk'] = loop(.8, {'body': lambda t: (12-12*math.cos(t*math.tau), 0, 0), 'chest': lambda t: (4*sn(t), 0, 0), 'head': lambda t: (-10+10*math.cos(t*math.tau), 0, 0), 'thigh*': lambda t: (-20+34*math.cos((t-.2)*math.tau), 0, 0), 'foot*': lambda t: (26-30*math.cos((t-.2)*math.tau), 0, 0), 'arm*': lambda t: (-8*sn(t), 0, 0), **tail(lambda t: -12+16*math.cos((t-.1)*math.tau))}, [(0, 0), (.12, .04), (.4, .5), (.68, .04), (.8, 0)], n=16, plant=False)
    C['wind'] = K(1, {'body': [(.7, 20, 0, 0), (1, 22, 0, 0)], 'chest': [(.7, 12, 0, 0), (1, 14, 0, 0)], 'head': [(.7, -28, 0, 0), (1, -30, 0, 0)], 'thigh*': [(.7, -34, 0, 0), (1, -36, 0, 0)], 'foot*': [(.7, 40, 0, 0), (1, 42, 0, 0)], 'arm*': [(.7, 24, 0, 0), (1, 26, 0, 0)], 'tail1': [(.7, -16, 0, 0), (1, -18, 0, 0)]}, ends=False)
    C['strike'] = {**K(.75, {'body': [(0, 20, 0, 0), (.14, -34, 0, 0), (.42, -30, 0, 0), (.55, 14, 0, 0)], 'head': [(0, -28, 0, 0), (.14, 20, 0, 0), (.5, 0, 0, 0)], 'thigh*': [(0, -36, 0, 0), (.14, 10, 0, 0), (.36, -78, 0, 0), (.5, -50, 0, 0)], 'foot*': [(0, 42, 0, 0), (.14, 10, 0, 0), (.36, 6, 0, 0), (.55, 30, 0, 0)], 'arm*': [(.2, -50, 0, 20)], 'tail1': [(.2, 22, 0, 0), (.5, -14, 0, 0)]}, plant=False), 'lift': [[0, 0], [.08, .1], [.27, 1.2], [.48, 0], [.75, 0]]}
    C['dash'] = C['walk']; C['hit'] = K(.4, {'body': [(.08, -14, 8, 0)], 'chest': [(.08, -14, 10, 0)], 'head': [(.08, -20, 16, 0)], 'arm*': [(.08, -40, 0, 20)]})
    C['die'] = K(1.2, {'body': [(.2, -16, 0, 10), (.7, 20, 0, 78), (1.2, 16, 0, 80)], 'chest': [(.7, 14, 0, 0)], 'head': [(.2, -20, 0, 0), (.7, 16, 0, 8)], 'thigh*': [(.7, -30, 0, 0)], 'foot*': [(.7, 40, 0, 0)], 'arm*': [(.7, -30, 0, 0)], 'tail1': [(.7, 10, 10, 0)]}, ends=False)
    return C
