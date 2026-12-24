"""旧2D版の大剣の絵（1枚シート）から、輪郭どおりの軽い GLB を作る。

使い方: python tools/greatsword-from-2d.py [武器キー ...]
元絵は git の履歴（REV の tools/pixel/parts_in/weapons/great_N.png）から読む。
座標は他の武器と同じ：+z＝刃先、-y＝刃、x＝厚み、原点＝右手で握る所。長さは鉄の大剣と同じ。
輪郭と色は絵のまま。厚みは「ふちからの距離」でふくらませ、裏は表と同じ絵を使う。
"""
import io, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import Delaunay

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'img/3d/weapons'
REV = '235486c'
LENGTH = 2.1504   # 鉄の大剣・暴角の大剣と同じ全長(m)
PAD = 6
EDGE = 3.4       # ふちの側面の半分の厚み(px)。1px は約2mm
# sheet, y範囲, 握る所x, 鍔x範囲, 高くする所[x, y, 横半径, 縦半径, 高さ, 傾き(度)]。すべてシートのpx。
# 高くする所は、絵にもう描いてある物（頭・牙・玉・岩など）だけ。
SWORDS = {
 'boar_gs':   (2, (0, 232),   185, (246, 338), [[752,96,24,66,9,20],[650,143,14,26,5,15],[308,118,30,30,7,0],[365,110,34,66,4,0]]),
 'rhino_gs':  (3, (0, 222),   195, (252, 335), [[293,120,20,30,7,0],[397,62,46,42,6,0],[468,126,58,52,6,0],[630,128,40,52,6,15],[756,150,40,34,4,0]]),
 'stag_gs':   (2, (205, 415), 182, (250, 320), [[372,310,100,64,7,0]]),
 'wolf_gs':   (1, (208, 396), 205, (262, 318), [[298,292,18,26,5,0],[374,280,52,42,13,10],[430,295,95,66,5,0]]),
 'rabbit_gs': (3, (203, 412), 190, (250, 318), [[322,296,32,32,6,0],[360,323,22,22,5,0],[505,248,105,26,7,-14],[540,322,100,26,7,14]]),
 'frog_gs':   (2, (385, 612), 182, (245, 308), [[420,505,120,62,10,0],[415,473,30,24,9,0],[808,478,58,28,4,0]]),
 'hydra_gs':  (1, (380, 582), 205, (252, 330), [[325,483,30,30,6,0],[458,412,40,24,7,10],[505,498,42,32,9,20]]),
 'venom_gs':  (3, (378, 596), 195, (250, 318), [[290,488,16,28,5,0],[357,506,30,30,10,0],[440,465,55,48,5,0]]),
 'turtle_gs': (2, (585, 782), 182, (250, 318), [[332,659,22,17,6,0],[355,697,30,24,7,0],[470,605,40,15,5,0],[445,628,30,13,4,0],[575,695,38,60,4,0],[880,695,34,60,4,0]]),
 'sea_gs':    (1, (572, 767), 205, (258, 328), [[355,667,44,44,5,0],[355,667,24,24,8,0]]),
 'eel_gs':    (3, (572, 768), 195, (255, 320), [[362,670,56,56,7,0],[290,670,18,22,4,0]]),
 'mole_gs':    (2, (770, 975),   165, (232, 312), [[640,821,45,30,8,0],[880,821,32,26,7,0],[568,910,28,50,8,-20],[706,913,20,40,7,-20],[783,905,32,56,8,-25],[855,884,34,50,8,-30],[430,843,90,60,4,0]]),
 'felg_gs':    (2, (950, 1137),  165, (232, 312), [[358,1038,60,60,5,0]]),
 'skull_gs':   (2, (1314, 1530), 165, (238, 312), [[336,1381,40,66,10,10],[619,1493,28,28,3,0]]),
 'grados_gs':  (1, (768, 953),   169, (256, 322), [[338,859,40,30,8,0],[457,888,16,16,5,0],[718,862,18,18,5,0]]),
 'volcano_gs': (1, (950, 1130),  169, (256, 322), [[394,997,60,22,9,-25],[430,1089,16,34,7,-15],[553,987,30,16,5,-25]]),
 'ape_gs':     (1, (1136, 1329), 169, (260, 330), [[491,1191,100,50,7,0],[374,1232,22,60,4,10]]),
 'samurai_gs': (1, (1322, 1521), 196, (258, 322), [[307,1416,35,25,5,0],[394,1406,28,60,4,0],[537,1416,22,60,4,0],[662,1411,48,30,4,0]]),
 'centi_gs':   (3, (747, 956),   165, (251, 312), [[573,843,230,38,8,3]]),
 'serpent_gs': (3, (951, 1120),  165, (240, 312), [[931,997,60,32,9,10],[461,1017,80,45,7,30],[716,1017,90,40,7,-25]]),
 'wyvern_gs':  (3, (1112, 1316), 165, (245, 312), [[302,1217,36,36,6,0],[358,1222,50,60,4,0],[706,1191,90,50,6,-15]]),
 'spider_gs':  (3, (1310, 1526), 208, (251, 312), [[415,1406,50,60,10,0],[346,1378,18,18,6,0],[522,1416,25,90,6,-15],[630,1400,25,90,6,-20],[750,1400,25,90,6,-20]]),
}


def sheet(n):
    raw = subprocess.run(['git', 'show', f'{REV}:tools/pixel/parts_in/weapons/great_{n}.png'], cwd=ROOT, capture_output=True, check=True).stdout
    return np.array(Image.open(io.BytesIO(raw)).convert('RGBA'))


def cutout(n, span):
    """シートから1本を切り出す。隣の剣と触れている所は、細らせた形から広げ直して分ける"""
    im = sheet(n)
    solid = im[..., 3] > 127
    for width in range(2, 20):
        label, count = nd.label(nd.binary_erosion(solid, iterations=width))
        tall = max(b[0].stop - b[0].start for b in nd.find_objects(label) if b[0].start < span[1] and b[0].stop > span[0])
        if tall <= span[1] - span[0]: break
    while True:
        grow = nd.grey_dilation(label, size=(3, 3)) * solid
        new = np.where(label > 0, label, grow)
        if (new == label).all(): break
        label = new
    mid = [(sum(span) / 2 - c[0], i) for i, c in enumerate(nd.center_of_mass(label > 0, label, range(1, count + 1)), 1)]
    inside = {i for off, i in mid if abs(off) < (span[1] - span[0]) / 2}
    mask = np.isin(label, list(inside))
    # 宙に浮いた小さな水しぶき等は、つながっていないので除く
    parts, k = nd.label(mask, np.ones((3, 3)))
    mask = parts == 1 + np.argmax(np.bincount(parts.ravel())[1:])
    holes, k = nd.label(~mask)
    for i, size in enumerate(np.bincount(holes.ravel())):
        if i and size < 60: mask[holes == i] = True
    ys, xs = np.where(mask)
    x0, y0, x1, y1 = xs.min() - PAD, ys.min() - PAD, xs.max() + PAD + 1, ys.max() + PAD + 1
    H, W = y1 - y0, x1 - x0
    out, m = np.zeros((H, W, 3)), np.zeros((H, W), bool)
    sy, sx = max(0, y0), max(0, x0)
    piece = im[sy:y1, sx:x1]
    oy, ox = sy - y0, sx - x0
    out[oy:oy + piece.shape[0], ox:ox + piece.shape[1]] = piece[..., :3]
    m[oy:oy + piece.shape[0], ox:ox + piece.shape[1]] = mask[sy:y1, sx:x1]
    return out, m, x0, y0


def loops(mask):
    """画素のふちをたどって輪郭（穴も）を取り、なめらかにして点を減らす"""
    nxt = {}
    H, W = mask.shape
    for y, x in zip(*np.where(mask)):
        for other, a, b in (((y-1, x), (x, y), (x+1, y)), ((y, x+1), (x+1, y), (x+1, y+1)),
                            ((y+1, x), (x+1, y+1), (x, y+1)), ((y, x-1), (x, y+1), (x, y))):
            if not mask[other]: nxt.setdefault(a, []).append(b)
    res = []
    while nxt:
        start = next(iter(nxt)); path = [start]; p = start
        while True:
            q = nxt[p].pop()
            if not nxt[p]: del nxt[p]
            if q == start: break
            path.append(q); p = q
        a = nd.gaussian_filter1d(np.array(path, float), 1.1, axis=0, mode='wrap')
        if len(a) > 30: res.append(simplify(a, .95))
    return res


def simplify(p, tol):
    far = int(np.argmax(((p - p[0]) ** 2).sum(1)))
    keep = {0, far}; n = len(p); q = np.vstack([p, p[:1]])
    stack = [(0, far), (far, n)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        d = q[b] - q[a]; v = q[a + 1:b] - q[a]
        t = np.clip(v @ d / max(d @ d, 1e-9), 0, 1)
        e = np.hypot(*(v - t[:, None] * d).T); k = int(e.argmax())
        if e[k] > tol: keep.add(a + 1 + k); stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return p[sorted(keep)]


def inside(rings, pts):
    c = np.zeros(len(pts), bool)
    for r in rings:
        a, b = r, np.roll(r, -1, 0)
        for (x0, y0), (x1, y1) in zip(a, b):
            if y0 == y1: continue
            hit = (pts[:, 1] < y0) != (pts[:, 1] < y1)
            c ^= hit & (pts[:, 0] < x0 + (pts[:, 1] - y0) * (x1 - x0) / (y1 - y0))
    return c


def height(mask, x0, y0, grip, guard, bumps):
    """各画素の、中心面からの厚み(px)"""
    H, W = mask.shape
    yy, xx = np.mgrid[:H, :W] + .5
    X, Y = xx + x0, yy + y0
    d = nd.distance_transform_edt(mask)
    # 黒い輪郭線の幅だけは平らに残し、その内側からふくらませる
    u = np.clip((d - 3) / 25, 0, 1)
    round_ = (u * (2 - u)) ** .7
    s = lambda a, b: np.clip((X - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((X - a) / (b - a), 0, 1))
    plate = 15 + 8 * s(guard[0] - 8, guard[0] + 12) * (1 - s(guard[1] - 14, guard[1] + 22))
    h = EDGE + (plate - EDGE) * round_
    # 柄と柄頭は丸い断面。柄から垂れた布は薄くする
    cols = int(guard[0] - x0)
    g = int(grip - x0); run = np.where(mask[:, g])[0]
    top, axis = run[0], None
    # 布のない上のふちと、握りの太さから中心を決める
    thick = np.median([np.diff(np.where(mask[:, c])[0][[0, -1]])[0] for c in range(g - 6, g + 7)])
    axis = top + thick / 2
    upper = np.array([np.argmax(mask[:, c]) if mask[:, c].any() else axis for c in range(cols)], float)
    R = np.maximum(0, axis - nd.gaussian_filter1d(upper, 1.2))
    rr = R[None] ** 2 - (yy[:, :cols] - axis) ** 2
    rod = np.sqrt(np.maximum(0, rr)) * .86
    cloth = np.minimum(h[:, :cols], EDGE + .8)
    handle = np.where(mask[:, :cols], np.maximum(rod, cloth), 0)
    t = np.clip((np.arange(cols) - (cols - 14)) / 14, 0, 1)
    h[:, :cols] = handle * (1 - t) + np.maximum(handle, h[:, :cols]) * t
    detail = np.zeros_like(h)
    for cx, cy, rx, ry, up, deg in bumps:
        a = np.radians(deg); dx, dy = X - cx, Y - cy
        r2 = ((dx * np.cos(a) + dy * np.sin(a)) / rx) ** 2 + ((-dx * np.sin(a) + dy * np.cos(a)) / ry) ** 2
        detail = np.maximum(detail, up * np.sqrt(np.maximum(0, 1 - r2)))
    h += detail * np.clip(d / 9, 0, 1)
    weight = nd.gaussian_filter(mask.astype(float), 1.2)
    return nd.gaussian_filter(h * mask, 1.2) / np.maximum(weight, .05), d, detail, axis


def mesh(mask, h, d, detail, cols):
    rings = loops(mask)
    rng = np.random.default_rng(7)
    ys, xs = np.where(d > 3.6)
    # ふちに沿う段と内側に点を置く。盛り上がる所と柄は細かく
    gap = np.clip(5.5 + .75 * d, 7.5, 25)
    gap = np.where(detail > 1, np.minimum(gap, 13), gap)
    gap[:, :cols] = np.minimum(gap[:, :cols], 12)
    level = np.minimum(abs(d - 5), np.minimum(abs(d - 12), abs(d - 24)))
    order = np.lexsort((rng.random(len(ys)), level[ys, xs] > .7))
    taken = np.zeros(mask.shape, bool); pts = []
    for k in order:
        y, x = ys[k], xs[k]
        if taken[y, x]: continue
        r = gap[y, x]; pts.append((x + .5, y + .5)); R = int(r) + 1
        a, b, c, e = max(0, y - R), y + R + 1, max(0, x - R), x + R + 1
        q = np.ogrid[a:min(b, mask.shape[0]), c:min(e, mask.shape[1])]
        taken[a:b, c:e] |= (q[0] - y) ** 2 + (q[1] - x) ** 2 < r * r
    inner = np.array(pts)
    for _ in range(20):
        P = np.vstack(rings + [inner]); tri = Delaunay(P).simplices
        edges = {tuple(sorted(e)) for t in tri for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
        base = 0; changed = False; new = []
        for r in rings:
            n = len(r); out = []
            for i in range(n):
                out.append(r[i])
                if tuple(sorted((base + i, base + (i + 1) % n))) not in edges:
                    out.append((r[i] + r[(i + 1) % n]) / 2); changed = True
            base += n; new.append(np.array(out))
        rings = new
        if not changed: break
    assert not changed, '輪郭の辺が三角形分割に残らない'
    tri = tri[inside(rings, P[tri].mean(1))]
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    tri[area < 0] = tri[area < 0][:, ::-1]
    return P, tri[abs(area) > 1e-6], sum(map(len, rings)), rings


def build(key):
    n, span, grip, guard, bumps = SWORDS[key]
    rgb, mask, x0, y0 = cutout(n, span)
    h, d, detail, axis = height(mask, x0, y0, grip, guard, bumps)
    P, tri, rim, rings = mesh(mask, h, d, detail, int(guard[0] - x0))
    scale = LENGTH / np.ptp(P[:, 0])
    sample = lambda f, p, o=1: nd.map_coordinates(f, [p[:, 1] - .5, p[:, 0] - .5], order=o, mode='nearest')
    z = sample(h, P); left = P[:, 0] < guard[0] - x0
    z[:rim] = np.where(left[:rim], 1, EDGE)
    # 面の向きは三角形から平均（ふちは表裏で分け、刃の線を残す）
    pos = lambda side: np.c_[side * z, axis - P[:, 1], P[:, 0] - (grip - x0)] * scale
    V, N, I, off = [], [], [], 0
    for side in (-1, 1):
        v = pos(side); t = tri if side < 0 else tri[:, ::-1]
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (f[:, 0] * side).sum() < 0: t = t[:, ::-1]; f = -f
        nn = np.zeros_like(v)
        for k in range(3): np.add.at(nn, t[:, k], f)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        V.append(v); N.append(nn); I.append(t + off); off += len(v)
    # 表と裏をつなぐ側面
    base = 0; n = len(P)
    for ring in rings:
        k = len(ring); i = base + np.arange(k); j = base + (np.arange(k) + 1) % k
        quad = np.stack([V[0][i], V[0][j], V[1][j], V[1][i]], 1).reshape(-1, 3)
        # 穴も外側も、たどる向きは同じなので法線の式は共通
        t = P[j] - P[i]; out = np.c_[np.zeros(k), t[:, 0], t[:, 1]]
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        q = np.arange(k)[:, None] * 4 + off
        f = np.vstack([q + [0, 1, 2], q + [0, 2, 3]])
        f0 = np.cross(quad[1::4] - quad[0::4], quad[2::4] - quad[0::4])
        if (f0 * out).sum() < 0: f = f[:, ::-1]
        V.append(quad); N.append(np.repeat(out, 4, 0)); I.append(f); off += len(quad); base += k
    V, N, I = np.vstack(V), np.vstack(N), np.vstack(I)
    # 側面と柄のふちの色は、黒い線をこえた内側から取る（線が厚みの方へ伸びないように）
    soft = nd.gaussian_filter(d, 1); gy, gx = np.gradient(soft)
    def inward(p, goal):
        p = p.copy()
        for _ in range(24):
            g = np.c_[sample(gx, p), sample(gy, p)]; size = np.linalg.norm(g, axis=1, keepdims=True)
            go = (sample(d, p) < goal) & (size[:, 0] > .25)
            if not go.any(): break
            p[go] += (g / np.maximum(size, 1e-6) * .6)[go]
        return p
    uv = P.copy(); uv[left] = inward(P[left], 6.5)
    uv[:rim][~left[:rim]] = inward(P[:rim][~left[:rim]], 1.2)
    deep = inward(P[:rim], 8.5); wall = []; base = 0
    for ring in rings:
        k = len(ring); i = base + np.arange(k); j = base + (np.arange(k) + 1) % k
        wall.append(np.stack([deep[i], deep[j], deep[j], deep[i]], 1).reshape(-1, 2)); base += k
    H, W = mask.shape
    uv = np.vstack([uv, uv] + wall) / (W, H)
    # 輪郭の外へ色をのばし、シートの細かい網目だけをならす
    core = nd.binary_erosion(mask, iterations=1)
    idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    tex = nd.gaussian_filter(rgb[tuple(idx)], (.55, .55, 0)).clip(0, 255).astype(np.uint8)
    path = OUT / f'{key}.glb'
    size = write(path, key, V, N, uv, I, Image.fromarray(tex))
    ref = np.dstack([rgb, mask * 255]).astype(np.uint8)[PAD:-PAD, PAD:-PAD]
    im = Image.fromarray(ref); im.resize((512, round(im.height * 512 / im.width)), Image.LANCZOS).save(OUT / f'{key}_2d.png', optimize=True)
    check(key, V, I, rings, mask)
    print(f'{key}: {len(I)} 三角形 {size:,} バイト  x{V[:,0].min():.3f}..{V[:,0].max():.3f} y{V[:,1].min():.3f}..{V[:,1].max():.3f} z{V[:,2].min():.3f}..{V[:,2].max():.3f}')


def check(key, V, I, rings, mask):
    """閉じた形か、輪郭が元絵と合うか"""
    ids = np.unique(V.round(6), axis=0, return_inverse=True)[1].ravel()[I]
    e = np.sort(np.vstack([ids[:, [0, 1]], ids[:, [1, 2]], ids[:, [2, 0]]]), axis=1)
    c = np.unique(e, axis=0, return_counts=True)[1]
    assert (c % 2 == 0).all(), key + ' に穴がある'
    v = V[I]; assert (np.einsum('ij,ij->i', v[:, 0], np.cross(v[:, 1], v[:, 2])).sum()) > 0, key + ' の面が裏返し'
    yy, xx = np.mgrid[:mask.shape[0], :mask.shape[1]] + .5
    got = inside(rings, np.c_[xx.ravel(), yy.ravel()]).reshape(mask.shape)
    iou = (got & mask).sum() / (got | mask).sum()
    assert iou > .985, f'{key} の輪郭が元絵と違う {iou:.4f}'
    print(f'  輪郭の一致 {iou * 100:.1f}%', end='  ')


def write(path, name, V, N, uv, I, image):
    b = io.BytesIO(); image.save(b, 'JPEG', quality=90, subsampling=0)
    V = V.astype(np.float32); chunks = [V.tobytes(), N.astype(np.float32).tobytes(), uv.astype(np.float32).tobytes(), I.astype(np.uint16).tobytes(), b.getvalue()]
    assert len(V) < 65536
    buf = b''; views = []
    for i, c in enumerate(chunks):
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(c), **({} if i == 4 else {'target': 34963 if i == 3 else 34962})))
        buf += c + b'\0' * (-len(c) % 4)
    n = len(V)
    j = dict(asset=dict(version='2.0', generator='kajutou greatsword-from-2d'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='blade', mesh=0)],
        meshes=[dict(name='blade', primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2), indices=3, material=0)])],
        accessors=[dict(bufferView=0, componentType=5126, count=n, type='VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()),
                   dict(bufferView=1, componentType=5126, count=n, type='VEC3'), dict(bufferView=2, componentType=5126, count=n, type='VEC2'),
                   dict(bufferView=3, componentType=5123, count=I.size, type='SCALAR')],
        bufferViews=views, buffers=[dict(byteLength=len(buf))], images=[dict(bufferView=4, mimeType='image/jpeg')],
        samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], textures=[dict(source=0, sampler=0)],
        materials=[dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.77))])
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    data = struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(buf), len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf
    path.write_bytes(data); return len(data)


if __name__ == '__main__':
    for key in sys.argv[1:] or SWORDS: build(key)
