"""ボスの形を組み立てて、img/3d/bosses/<ID>/ に <ID>.glb と boss.json を書き出す部品（numpy・scipy・Pillow が必要）。

形は「輪をつないだ面」を重ねて作り、模様は面ごとに計算して1枚の絵にまとめる。
書き出す形式は、三面図から作ったボスと同じ。絵から作り直した時は、フォルダの2つのファイルを入れ替えればよい。
向き：前が +z、上が +y、左が +x。名前の終わりが L の骨に付けた形は、自動で右側（R）も作る。
"""
import io, json, math, struct, re
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[2]
TAU = 2*math.pi
_table = np.random.default_rng(7).random((32, 32, 32)).astype(np.float32)


# ---------- 色と模様 ----------
def hexc(value):
    return np.array([int(value[i:i+2], 16)/255 for i in (1, 3, 5)], np.float32) if isinstance(value, str) else np.asarray(value, np.float32)


def mix(a, b, k):
    a, b = hexc(a), hexc(b)
    return a+(b-a)*np.clip(np.asarray(k), 0, 1)[..., None]


def step(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def noise(p, freq=1.0):
    q = (np.asarray(p)*np.asarray(freq)).reshape(-1, 3).T
    return map_coordinates(_table, q, order=1, mode='grid-wrap').reshape(p.shape[:-1])


def fbm(p, freq=1.0, octaves=4):
    out = 0
    for i in range(octaves):
        out = out+noise(p+i*7.3, np.asarray(freq)*2**i)*.5**i
    return out/(2-.5**(octaves-1))


def cells(x, y, seed=0):
    """ひび・うろこ用：いちばん近い点までの距離、境目までの近さ、升ごとの乱数"""
    ix, iy = np.floor(x), np.floor(y)
    best = np.full(x.shape, 9., np.float32); second = best.copy(); who = np.zeros(x.shape, np.float32)
    rnd = lambda i, j, k: np.modf(np.abs(np.sin(i*127.1+j*311.7+k*74.7+seed)*43758.5453))[0]
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = ix+a, iy+b
            d = np.hypot(i+.15+.7*rnd(i, j, 1)-x, j+.15+.7*rnd(i, j, 2)-y)
            near = d < best
            second = np.where(near, best, np.minimum(second, d)); who = np.where(near, rnd(i, j, 3), who); best = np.where(near, d, best)
    return best, second-best, who


def shade(c, k):
    return np.clip(c*np.asarray(k)[..., None], 0, 1)


def fur(base, dark, belly=None, freq=(7, 7, 2.2)):
    def paint(g):
        k = fbm(g.p, freq); c = mix(mix(dark, base, step(.25, .55, k)), np.clip(hexc(base)*1.25, 0, 1), step(.6, .8, k)*.6)
        if belly is not None: c = c+(hexc(belly)-c)*(step(.05, -.55, g.n[..., 1]+(k-.5)*.7))[..., None]
        return c
    return paint


def scales(base, dark, belly=None, size=.17, glow=None, amount=.35):
    def paint(g):
        d, edge, who = cells(g.long/size, g.around/size)
        c = shade(mix(base, dark, who*.55), 1.12-.35*step(.2, .75, d)); c = mix_to(c, dark, step(.12, .02, edge)*.8)
        c = mix_to(c, dark, step(.45, .75, fbm(g.p, 1.3))*.4)
        if glow is not None:
            vein = step(.10, .02, cells(g.long/size/3.2+fbm(g.p, 2)*.8, g.around/size/3.2)[1])*step(1-amount-.25, 1-amount+.1, fbm(g.p, .9)+.15)
            c = mix_to(c, glow, vein)
        if belly is not None:
            under = step(-.25, -.6, g.n[..., 1]); plate = .5+.5*np.sin(g.long/size*TAU*.6)
            c = c+(shade(np.broadcast_to(hexc(belly), c.shape), .82+.2*plate)-c)*under[..., None]
        return c
    return paint


def rock(base, dark, light=None, vein=None, size=.7):
    def paint(g):
        n = fbm(g.p, 1.6); c = mix(dark, base, step(.25, .6, n)); q = g.p[..., 1]*3+fbm(g.p, 1.1)*3
        c = shade(c, .92+.12*np.sin(q*2.1)); d, edge, who = cells(g.long/size+n, g.around/size+n, 3)
        c = mix_to(c, np.array(hexc(dark))*.55, step(.07, .015, edge)*.85)
        if light is not None: c = mix_to(c, light, step(.35, .8, g.n[..., 1])*step(.35, .6, fbm(g.p, 4))*.55)
        if vein is not None: c = mix_to(c, vein, step(.06, .015, cells(g.long/size/1.7+n*2, g.around/size/1.7, 9)[1])*step(.45, .62, fbm(g.p, .8)))
        return c
    return paint


def flat(color, dark=None, freq=3):
    return lambda g: shade(mix(dark if dark is not None else np.array(hexc(color))*.75, color, step(.25, .6, fbm(g.p, freq))), 1)


def grade(*stops):
    """付け根から先へ色を変える（角・つめ・結晶）"""
    stops = [hexc(s) for s in stops]
    def paint(g):
        x = np.clip(g.t, 0, 1)*(len(stops)-1); i = np.clip(x.astype(int), 0, len(stops)-2); table = np.array(stops)
        c = table[i]+(table[i+1]-table[i])*(x-i)[..., None]
        return shade(c, .92+.16*fbm(g.p, 5))
    return paint


def eye(iris, pupil='#100808', slit=.45, white=None):
    """ball に使う。前（+z）と外（+x）の間を見る目"""
    def paint(g):
        look = np.array([.62, .08, .78]); d = g.dir; side = d@np.cross([0, 1, 0], look); up = d[..., 1]-.08; front = d@look
        r = np.hypot(side, up); c = mix(white or '#1a1010', iris, step(.80, .70, r)); c = mix_to(c, np.array(hexc(iris))*.55, step(.42, .7, r)*step(.8, .7, r))
        c = mix_to(c, pupil, step(.40, .33, np.hypot(side/slit, up))); c = mix_to(c, '#ffffff', step(.17, .11, np.hypot(side-.2, up-.28)))
        return np.where((front > 0)[..., None], c, hexc(white or '#1a1010'))
    return paint


def other(id):
    """左の骨の名前（armL、legL3 など）から、右の骨の名前を作る"""
    return re.sub(r'L(\d*)$', r'R\1', id)


def mix_to(c, to, k):
    return c+(hexc(to)-c)*np.clip(np.asarray(k), 0, 1)[..., None]


class Spot:
    """模様を決める時に渡す物：p 位置、n 面の向き、t 0〜1（始めから終わり）、s 点の番号、a まわりの角度、long 長さ(m)、around まわり(m)、dir 中心からの向き"""


# ---------- 形 ----------
class Model:
    def __init__(self, boss, name, form, size=2048):
        self.boss, self.name, self.form, self.size = boss, name, form, size
        self.bones, self.patches = [], []
        self.only = False # True の間に足した形は、左の骨に付けても右には作らない（弓・盾など）
        self.pair = False # True の間に足した形は、中央の骨に付けた物も左右の両方に作る（目・角など）

    def bone(self, id, name, role, parent, at, radius=0, offset=(0, 0, 0)):
        """at はモデル全体での位置。radius があれば攻撃が当たる球になる（offset は球の中心のずれ）"""
        self.bones.append(dict(id=id, name=name, role=role, parent=parent, at=np.array(at, float), radius=radius, offset=offset))
        if other(id) != id and other(id) not in [b['id'] for b in self.bones]:
            flip = lambda v: (-v[0], v[1], v[2]); up = other(parent)
            self.bones.append(dict(id=other(id), name=name.replace('左', '右'), role=role, parent=up, at=np.array(flip(at), float), radius=radius, offset=flip(offset)))

    def add(self, grid, weight, paint, t, s, long, around, direction=None, wrap=True, facet=False, texels=1., both=None):
        weight = [weight] if isinstance(weight, str) else weight
        one = both if both is not None else getattr(self, 'only', False) or not self.pair and not any(isinstance(w, str) and other(w) != w for w in weight)
        self.patches.append(dict(grid=np.asarray(grid, float), weight=weight, paint=paint, t=t, s=s, long=long, around=around, dir=direction, wrap=wrap, facet=facet, texels=texels, one=one))

    def loft(self, points, radii, weight, paint, up=(0, 1, 0), nu=None, nv=24, power=2., facet=False, texels=1., bump=None):
        """points に沿った太さの変わる管。radii：[横, 縦] か [横, 上, 下]。weight：骨の名前、または [骨, 境目の番号, 骨, …]"""
        P, R = np.array(points, float), np.array([(r[0], r[1], r[-1]) if hasattr(r, '__len__') else (r, r, r) for r in radii], float)
        n = len(P); nu = nu or max(6, (n-1)*6); k = getattr(self, 'detail', 1) # detail：雑魚は細かさを下げる
        if k != 1 and not facet: nu, nv = max(n+1, round(nu*k)), max(6, round(nv*k)) if nv > 6 else nv
        s = np.linspace(0, n-1, nu+1)
        if facet and nu == n-1: C, D = P, np.gradient(P, axis=0)
        else:
            f = CubicSpline(np.arange(n), P, bc_type='natural') if n > 2 else None
            C = f(s) if f else P[0]+(P[1]-P[0])*s[:, None]; D = f(s, 1) if f else np.repeat((P[1]-P[0])[None], nu+1, 0)
        r = PchipInterpolator(np.arange(n), R)(s) if n > 2 else R[0]+(R[1]-R[0])*s[:, None]
        r = np.maximum(r, .002); D = D/np.linalg.norm(D, axis=1, keepdims=True)
        side = np.cross(np.array(up, float), D); side /= np.linalg.norm(side, axis=1, keepdims=True)+1e-9; top = np.cross(D, side)
        a = np.linspace(0, TAU, nv+1); ca, sa = np.cos(a), np.sin(a)
        if power != 2: ca, sa = np.sign(ca)*np.abs(ca)**(2/power), np.sign(sa)*np.abs(sa)**(2/power)
        ry = np.where(sa[None] > 0, r[:, 1:2], r[:, 2:3])
        G = C[:, None]+side[:, None]*(ca[None]*r[:, :1])[..., None]+top[:, None]*(sa[None]*ry)[..., None]
        if bump: # 岩などのでこぼこ：bump(位置) を外向きに足す
            out = G-C[:, None]; l = np.linalg.norm(out, axis=2, keepdims=True); G = G+out/np.maximum(l, 1e-6)*(bump(G)*np.minimum(1, l[..., 0]*4))[..., None]; G[:, -1] = G[:, 0]
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); wide = float(r.mean(0).sum()/3*TAU*1.4)
        self.add(G, weight, paint, s/(n-1), s, length, wide, facet=facet, texels=texels)

    def ball(self, at, r, weight, paint, n=14, facet=False, texels=1., bump=None):
        r = np.array(r if hasattr(r, '__len__') else (r, r, r), float); p = np.linspace(.02, math.pi-.02, n+1); a = np.linspace(0, TAU, n+5)
        d = np.stack([np.sin(p)[:, None]*np.cos(a), np.sin(p)[:, None]*np.sin(a), np.repeat(-np.cos(p)[:, None], n+5, 1)], 2)
        G = np.array(at)+d*r
        if bump: G = G+d*bump(G)[..., None]; G[:, -1] = G[:, 0]
        self.add(G, weight, paint, np.linspace(0, 1, n+1), np.linspace(0, 1, n+1), p*r.mean(), TAU*r.mean(), d, facet=facet, texels=texels)

    def spike(self, base, tip, r, weight, paint, n=8, curve=(0, 0, 0), facet=False, texels=.8):
        """とがった物（角・つめ・歯・とげ）"""
        a, b = np.array(base, float), np.array(tip, float); m = (a+b)/2+np.array(curve, float)
        up = (0, 1, 0) if abs((b-a)[1]) < .8*np.linalg.norm(b-a) else (0, 0, 1)
        self.loft([a, m, b], [r, r*.66, .004], weight, paint, up=up, nu=5, nv=n, facet=facet, texels=texels)

    def crystal(self, base, tip, r, weight, colors=('#2f7fb0', '#7fe0ff', '#e8fdff'), n=6, texels=.8):
        a, b = np.array(base, float), np.array(tip, float); up = (0, 1, 0) if abs((b-a)[1]) < .8*np.linalg.norm(b-a) else (0, 0, 1); tone = grade(*colors)
        def paint(g): return shade(tone(g), .82+.36*np.modf(np.abs(np.sin(np.floor(g.a/TAU*n+1e-4)*12.9+a.sum()*7)*43.7))[0])
        self.loft([a, a+(b-a)*.12, a+(b-a)*.72, b], [r*.8, r, r*.86, .004], weight, paint, up=up, nu=3, nv=n, facet=True, texels=texels)

    def sheet(self, rows, weight, paint, texels=1.):
        """羽の膜など。rows：点の列の列（付け根から先へ）。両面とも見える"""
        G = np.array(rows, float); nu, nv = G.shape[0]-1, G.shape[1]-1
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))]); around = float(np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1).mean())
        self.add(G, weight, paint, np.linspace(0, 1, nu+1), np.arange(nu+1.), long, around, wrap=False, texels=texels)

    # ---------- 書き出し ----------
    def weights(self, patch, s):
        spec, out = patch['weight'], []
        if len(spec) == 1: return [(spec[0], np.ones_like(s))]
        names, cuts = spec[::2], spec[1::2]
        gate = [step(c-.42, c+.42, s) for c in cuts]
        for i, name in enumerate(names):
            out.append((name, (gate[i-1] if i else 1)*(1-gate[i] if i < len(gate) else 1)*np.ones_like(s)))
        return out

    def bake(self):
        size, gap = self.size, 3
        want = [(max(p['long'][-1], .02)*p['texels'], max(p['around'], .02)*p['texels']) for p in self.patches]
        def pack(scale):
            boxes = [(int(np.clip(h*scale, 6, size-2*gap)), int(np.clip(w*scale, 6, size-2*gap))) for h, w in want]
            x = y = row = 0; at = [None]*len(boxes)
            for i in sorted(range(len(boxes)), key=lambda i: -boxes[i][0]):
                h, w = boxes[i]
                if x+w+2*gap > size: x, y, row = 0, y+row, 0
                if y+h+2*gap > size: return None
                at[i] = (y+gap, x+gap, h, w); x += w+2*gap; row = max(row, h+2*gap)
            return at
        low, high = 5., 900.
        for _ in range(16):
            mid = (low+high)/2; low, high = (mid, high) if pack(mid) else (low, mid)
        place = pack(low); image = np.full((size, size, 3), .35, np.float32); index = {b['id']: i for i, b in enumerate(self.bones)}
        pos, nor, uvs, joints, wts, faces, base = [], [], [], [], [], [], 0
        for patch, (y, x, h, w) in zip(self.patches, place):
            G = patch['grid']; nu, nv = G.shape[0]-1, G.shape[1]-1
            quad = np.array([[i*(nv+1)+j, i*(nv+1)+j+1, (i+1)*(nv+1)+j, (i+1)*(nv+1)+j+1] for i in range(nu) for j in range(nv)])
            F = np.concatenate([quad[:, [0, 1, 2]], quad[:, [1, 3, 2]]]); V = G.reshape(-1, 3)
            if patch['wrap'] and (np.einsum('ij,ij->i', V[F[:, 0]]-V.mean(0), np.cross(V[F[:, 1]]-V.mean(0), V[F[:, 2]]-V.mean(0)))).sum() < 0: F = F[:, ::-1]
            face = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, k], face) for k in range(3)]
            N = N.reshape(G.shape)
            if patch['wrap']: N[:, 0] = N[:, -1] = N[:, 0]+N[:, -1]
            N /= np.linalg.norm(N, axis=2, keepdims=True)+1e-12
            # 模様：面の上の点を細かく並べて色を決める
            ty, tx = np.linspace(0, nu, h), np.linspace(0, nv, w); yy, xx = np.meshgrid(ty, tx, indexing='ij'); at = np.stack([yy.ravel(), xx.ravel()])
            grid = lambda A: np.stack([map_coordinates(A[..., k], at, order=1, mode='nearest').reshape(h, w) for k in range(3)], 2).astype(np.float32)
            g = Spot(); g.p = grid(G); g.n = grid(N); line = lambda v: np.repeat(np.interp(ty, np.arange(nu+1), v)[:, None], w, 1).astype(np.float32)
            g.t, g.s, g.long = line(patch['t']), line(patch['s']), line(patch['long']); g.a = np.repeat((tx/nv*TAU)[None], h, 0).astype(np.float32); g.v = g.a/TAU; g.around = g.v*patch['around']
            if patch['dir'] is not None: g.dir = grid(patch['dir'])
            c = np.broadcast_to(patch['paint'](g), (h, w, 3)); c = np.clip(c*(1.02+.10*g.n[..., 1:2]), 0, 1) # 下を向く面は少し暗く
            image[y-gap:y+h+gap, x-gap:x+w+gap] = np.pad(c, ((gap, gap), (gap, gap), (0, 0)), 'edge')
            U = np.stack(np.meshgrid((x+.5+np.arange(nv+1)/nv*(w-1))/size, (y+.5+np.arange(nu+1)/nu*(h-1))/size), 2).reshape(-1, 2)
            blend = [(b, np.repeat(k[:, None], nv+1, 1).ravel()) for b, k in self.weights(patch, patch['s'])]
            for side in ((0,) if patch['one'] else (0, 1)):
                v, m, f, u, bl = V.copy(), N.reshape(-1, 3).copy(), F, U, blend
                if side: v[:, 0] *= -1; m[:, 0] *= -1; f = F[:, ::-1]
                if patch['facet']:
                    m = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]); half = len(quad); flatn = m[:half]+m[half:]; m = np.concatenate([flatn, flatn]) # 四角ごとに1つの向き
                    m = np.repeat(m/(np.linalg.norm(m, axis=1, keepdims=True)+1e-12), 3, 0); k = f.ravel(); v, u = v[k], u[k]; bl = [(b, q[k]) for b, q in bl]; f = np.arange(len(k)).reshape(-1, 3)
                if not patch['wrap']: # 裏の面
                    c0 = len(v); v, m, u = np.concatenate([v, v]), np.concatenate([m, -m]), np.concatenate([u, u]); bl = [(b, np.concatenate([q, q])) for b, q in bl]; f = np.concatenate([f, f[:, ::-1]+c0])
                area = np.linalg.norm(np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]), axis=1); f = f[area > 1e-10]
                W = np.stack([q for _, q in bl], 1); J = np.array([index[other(b) if side else b] for b, _ in bl]); order = np.argsort(-W, 1)[:, :4]
                jj, ww = np.zeros((len(v), 4), np.uint8), np.zeros((len(v), 4), np.float32); k = order.shape[1]
                jj[:, :k] = J[order]; ww[:, :k] = np.take_along_axis(W, order, 1); ww /= ww.sum(1, keepdims=True); jj[ww == 0] = 0
                pos.append(v); nor.append(m); uvs.append(u); joints.append(jj); wts.append(ww); faces.append(f+base); base += len(v)
        cat = lambda list_, kind: np.concatenate(list_).astype(kind)
        return cat(pos, np.float32), cat(nor, np.float32), cat(uvs, np.float32), cat(joints, np.uint8), cat(wts, np.float32), cat(faces, np.uint32), image

    def save(self, clips, mob=False, scale=1.): # self.tall=(向き, 長さ m) があれば、その大きさに合わせて縮める
        """mob：雑魚として img/3d/mobs/<ID>/ に書き出す。scale：できあがりの大きさ"""
        out = ROOT/('img/3d/mobs' if mob else 'img/3d/bosses')/self.boss; out.mkdir(parents=True, exist_ok=True)
        P, N, U, J, W, F, image = self.bake()
        if hasattr(self, 'tall'): scale = self.tall[1]/float(np.ptp(P[:, self.tall[0]]))
        P = P*np.float32(scale)
        for b in self.bones: b['at'] = b['at']*scale; b['offset'] = [v*scale for v in b['offset']]; b['radius'] *= scale
        jpg = io.BytesIO(); Image.fromarray((image*255).round().astype('uint8')).save(jpg, 'JPEG', quality=82)
        data, views, access = bytearray(), [], []
        def put(a, kind=None, typ=None, target=None, bounds=False, whole=False):
            raw = a if isinstance(a, bytes) else a.tobytes(); views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(raw), **({'target': target} if target else {})}); data.extend(raw); data.extend(b'\0'*(-len(data) % 4))
            if kind: access.append({'bufferView': len(views)-1, 'componentType': kind, 'count': a.size if typ == 'SCALAR' else len(a), 'type': typ, **({'normalized': True} if whole else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if bounds else {})})
        put(P, 5126, 'VEC3', 34962, True); put(N, 5126, 'VEC3', 34962); put(U, 5126, 'VEC2', 34962); put(J, 5121, 'VEC4', 34962); put(np.round(W*65535).astype(np.uint16), 5123, 'VEC4', 34962, whole=True)
        small = len(P) < 65536; put(F.ravel().astype(np.uint16 if small else np.uint32), 5123 if small else 5125, 'SCALAR', 34963); put(jpg.getvalue())
        doc = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'body'}],
               'meshes': [{'name': 'body', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'JOINTS_0': 3, 'WEIGHTS_0': 4}, 'indices': 5, 'material': 0}]}],
               'materials': [{'name': 'body', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .85}}],
               'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
               'images': [{'bufferView': 6, 'mimeType': 'image/jpeg'}], 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
        head = json.dumps(doc, separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
        (out/f'{self.boss}.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28+len(head)+len(data))+struct.pack('<I4s', len(head), b'JSON')+head+struct.pack('<I4s', len(data), b'BIN\0')+bytes(data))
        where = {b['id']: b['at'] for b in self.bones}; r = lambda v: [round(float(x), 4) for x in v]
        parts = [{'id': b['id'], 'name': b['name'], 'role': b['role'], 'parent': b['parent'], 'position': r(b['at']-where.get(b['parent'], 0)), 'size': [1, 1, 1], 'offset': r(b['offset']),
                  'pivot': [0, 0, 0], 'rotation': [0, 0, 0], 'axis': [1, 0, 0], 'limits': [-180, 180], 'radius': b['radius'], 'mirror': False, 'model': None} for b in self.bones]
        clips = {name: {**c, 'tracks': {k: v for k, v in c['tracks'].items() if k in where}} for name, c in clips.items()}
        import uuid
        doc = {'id': uuid.uuid5(uuid.NAMESPACE_URL, 'kajutou/'+('mob/' if mob else '')+self.boss).hex, 'name': self.name, 'enemy': self.boss, 'ground': 0, 'form': self.form, 'skin': f'{self.boss}.glb', 'version': 1, 'parts': parts, 'clips': clips}
        for key in ('glow', 'alpha', 'stride', 'sink'): # 雑魚の見え方（mob-rigs.js）
            if hasattr(self, key): doc[key] = getattr(self, key)
        (out/('mob.json' if mob else 'boss.json')).write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(self.boss, 'glb', (out/f'{self.boss}.glb').stat().st_size//1024, 'KB / 三角', len(F), '/ 大きさ', P.min(0).round(2), P.max(0).round(2), '/ 動き', len(clips))
