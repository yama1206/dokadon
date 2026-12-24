"""旧2D版の武器の絵（片手剣と盾・太刀・槌・槍と大盾・弓）から、輪郭どおりの軽い GLB を作る。

使い方: python tools/weapons-from-2d.py [武器キー ...]   例: wolf_tachi sea_bow
大剣は greatsword-from-2d.py。輪郭取りと三角形分割はそちらの関数を使う。
双剣は旧2D版に専用の絵がなく、片手剣の絵を両手に持っていた。ゲームでも片手剣の GLB を使う（weapon-models.js）。
座標は鉄シリーズと同じ：+z＝刃先、-y＝刃、原点＝右手で握る所。盾は +x＝表、+z＝上。弓は +y＝上、+z＝弦。
"""
import importlib.util, io, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

spec = importlib.util.spec_from_file_location('gs', Path(__file__).with_name('greatsword-from-2d.py'))
gs = importlib.util.module_from_spec(spec); spec.loader.exec_module(gs)
ROOT, OUT, PAD = gs.ROOT, gs.OUT, gs.PAD
BEASTS = dict(a=('boar', 'stag', 'frog', 'turtle', 'mole', 'felg', 'deer', 'skull'), b=('bull', 'wolf', 'hydra', 'sea', 'grados', 'volcano', 'ape', 'samurai'),
              c=('rhino', 'rabbit', 'venom', 'eel', 'centi', 'serpent', 'wyvern', 'spider'))
SPARE = ('deer',)   # 絵はあるが、ゲームに出ない大型獣（氷冠の大鹿）。名前を指定した時だけ作る
REV = dict(sword_b='235486c', sword_a='0c8f1a4', sword_c='7b86405', tachi_b='30b54c0', tachi_a='25d0899', tachi_c='ff70599',
           hammer='a7ce472', spear='a63cbe1', bow='de76200', shield='20ba6a9', gshield='f65b223')
NUMBERED = dict(b=1, a=2, c=3)
# シートの中の縦の範囲(px)。上から8段がステージ1〜8
ROWS = {
 'sword': dict(b=[(0,222),(218,403),(399,577),(571,765), (766,945),(938,1127),(1121,1321),(1311,1530)], a=[(0,215),(215,420),(393,608),(586,778), (782,966),(944,1125),(1109,1317),(1309,1534)], c=[(0,192),(198,379),(384,565),(572,789), (764,950),(943,1107),(1110,1311),(1304,1536)]),
 'tachi': dict(b=[(2,183),(193,349),(352,516),(514,683), (676,835),(808,985),(974,1147),(1128,1311)], a=[(1,204),(184,354),(331,547),(505,690), (674,840),(818,998),(958,1146),(1132,1312)], c=[(1,190),(179,379),(344,518),(512,703), (669,850),(819,1021),(960,1164),(1131,1312)]),
 'hammer': dict(a=[(0,203),(193,385),(350,570),(545,750), (734,926),(899,1112),(1074,1302),(1282,1534)], b=[(0,218),(208,402),(388,590),(570,765), (754,959),(929,1151),(1126,1328),(1305,1532)], c=[(0,212),(203,392),(383,567),(558,755), (730,932),(907,1114),(1083,1315),(1280,1530)]),
 'spear': dict(a=[(0,163),(136,300),(235,400),(390,531), (503,648),(618,759),(730,902),(850,1024)], b=[(0,153),(130,300),(262,390),(378,535), (508,648),(625,776),(760,902),(874,1024)], c=[(0,147),(127,286),(255,410),(385,543), (503,645),(618,771),(725,894),(850,1022)]),
}
# 握る所x、鍔（頭）の始まりx、鍔の終わりx、全長(m)。厚みの上限(m)は 鍔・刃
LAYOUT = {
 'sword': dict(b=(192,250,332), a=(185,250,335), c=(190,240,320), length=1.215, limit=(.040, .022)),
 'tachi': dict(b=(250,304,360), a=(252,306,362), c=(238,288,350), length=1.905, limit=(.048, .019)),
 'hammer': dict(a=(345,640,660), b=(345,600,620), c=(350,590,610), length=1.478, limit=(.125, .125)),
 'spear': dict(a=(320,730,760), b=(320,750,780), c=(320,700,730), length=2.337, limit=(.046, .040)),
}
# 握りと鍔の位置が、上の値と違う物
OWN = {
 'tachi': dict(mole=(238,291,342), felg=(232,277,339), skull=(238,300,356), grados=(250,303,342), volcano=(238,288,342), ape=(245,297,340), samurai=(232,310,348), centi=(228,282,356),
               serpent=(200,266,336), wyvern=(225,282,342), spider=(222,276,336)),
}
LONG_HAMMER = 1.58   # a の槌は柄が長く描いてあるので、頭が小さくならないよう少し長くする
BOW_X = dict(a=(80,340,615,880,1154,1428,1692,1970), b=(68,338,618,881,1159,1424,1692,1973), c=(90,352,613,893,1170,1432,1704,1980))   # 弦の x
BOW_GRIP = dict(a=(220,460,735,1000,1260,1540,1830,2089), b=(194,468,738,1026,1282,1557,1836,2094), c=(190,455,722,1000,1259,1515,1802,2078))   # 握りの x
# 盾の絵には裏の取っ手が横に見えている。盾の板との境目(y, x)。板だけを残し、取っ手は裏に作る
EDGE = {
 'shield': dict(
  boar=[(95,350),(130,338),(200,333),(260,318),(310,302)], stag=[(85,775),(95,758),(200,757),(235,752),(280,735)],
  frog=[(95,1236),(130,1226),(190,1222),(225,1216),(250,1200),(300,1172)], turtle=[(85,1645),(110,1640),(150,1622),(200,1616),(250,1600),(300,1588)],
  bull=[(95,143),(130,150),(200,150),(260,156),(310,165)], wolf=[(140,560),(160,572),(200,580),(250,575),(310,562)],
  hydra=[(140,1000),(170,1004),(250,1008),(315,1014)], sea=[(145,1440),(170,1449),(250,1455),(310,1462)],
  rhino=[(115,370),(140,364),(170,362),(205,352),(245,345),(300,338)], rabbit=[(110,780),(140,766),(200,762),(250,757),(300,748)],
  venom=[(120,1204),(160,1206),(210,1203),(250,1198),(300,1186)], eel=[(122,1625),(150,1617),(200,1614),(250,1604),(305,1588)],
  mole=[(530,352),(545,349),(560,346),(600,338),(640,329),(655,328),(675,321),(700,311),(730,296)], felg=[(515,782),(540,780),(580,779),(598,784),(620,777),(660,766),(680,759),(700,752),(732,741)],
  skull=[(535,1661),(560,1659),(585,1656),(600,1650),(640,1644),(670,1637),(700,1628),(738,1622)], grados=[(560,136),(572,141),(600,152),(625,157),(650,151),(680,158),(710,163),(740,167)],
  volcano=[(572,543),(590,547),(620,548),(640,552),(660,556),(700,558),(742,558)], ape=[(570,980),(620,984),(640,990),(680,997),(742,1001)],
  samurai=[(555,1424),(575,1430),(605,1430),(618,1421),(678,1421),(690,1435),(740,1444)], centi=[(538,333),(560,328),(590,324),(640,323),(660,316),(680,308),(722,303)],
  serpent=[(552,770),(580,764),(650,763),(665,757),(680,750),(700,741),(737,736)], wyvern=[(535,1202),(580,1201),(690,1202),(697,1199),(700,1180),(722,1174)],
  spider=[(540,1632),(560,1628),(575,1634),(592,1642),(640,1642),(672,1637),(678,1632),(682,1606),(697,1611),(725,1605)]),
 'gshield': dict(
  boar=[(60,322),(90,340),(140,330),(200,334),(260,326),(320,333),(370,318),(400,314)], stag=[(60,762),(100,766),(140,748),(280,744),(350,748),(400,745)],
  frog=[(60,1190),(100,1192),(150,1182),(205,1192),(255,1180),(300,1188),(340,1172),(400,1155)], turtle=[(45,1628),(80,1616),(140,1614),(200,1608),(240,1614),(300,1610),(350,1616),(410,1606)],
  bull=[(70,398),(95,392),(130,380),(180,382),(250,364),(300,364),(350,374)], wolf=[(75,822),(100,808),(150,802),(250,796),(300,792),(360,800)],
  hydra=[(80,1262),(100,1247),(150,1242),(200,1238),(260,1230),(310,1226),(360,1232)], sea=[(75,1690),(100,1675),(155,1672),(200,1658),(280,1656),(330,1644),(370,1650)],
  rhino=[(100,380),(130,366),(195,368),(250,345),(300,345),(330,360)], rabbit=[(105,795),(130,782),(200,778),(260,772),(310,764)],
  venom=[(100,1245),(130,1230),(200,1226),(260,1216),(310,1212)], eel=[(100,1662),(130,1645),(200,1640),(260,1628),(310,1626)],
  mole=[(508,320),(525,324),(545,315),(560,312),(600,312),(625,319),(645,313),(700,311),(728,314),(745,320),(765,313),(800,311),(825,315),(845,302)],
  felg=[(505,760),(525,751),(560,743),(608,748),(650,738),(700,740),(734,748),(750,741),(800,739),(836,747),(850,738)],
  skull=[(490,1629),(510,1622),(550,1621),(570,1628),(590,1635),(602,1627),(620,1631),(640,1635),(655,1631),(665,1622),(700,1631),(715,1634),(750,1627),(765,1631),(790,1631),(800,1623),(830,1625),(845,1616)],
  grados=[(490,362),(510,366),(535,360),(560,351),(590,351),(615,345),(645,349),(670,338),(700,335),(740,328),(770,328),(800,338),(815,340)],
  volcano=[(505,822),(525,813),(545,805),(580,797),(620,790),(655,793),(672,786),(720,779),(760,779),(785,782),(812,784)],
  ape=[(495,1267),(510,1262),(540,1251),(580,1247),(620,1242),(645,1246),(670,1239),(720,1231),(760,1231),(785,1238),(802,1243),(812,1242)],
  samurai=[(490,1696),(510,1684),(540,1678),(600,1674),(620,1678),(640,1672),(700,1659),(760,1659),(775,1663),(800,1670),(815,1671)],
  centi=[(530,364),(540,358),(555,356),(570,347),(600,337),(640,341),(668,349),(690,338),(720,329),(760,329),(772,331)],
  serpent=[(530,794),(550,781),(570,766),(620,760),(640,766),(655,770),(680,762),(700,765),(730,764),(760,758),(774,752)],
  wyvern=[(530,1242),(550,1228),(580,1218),(620,1220),(648,1226),(670,1216),(700,1200),(730,1195),(760,1194),(777,1196)],
  spider=[(530,1662),(575,1662),(580,1652),(600,1650),(645,1664),(670,1652),(700,1645),(730,1640),(772,1639)]),
}
HAND = dict(sword='shield', spear='gshield')
SHIELD = dict(shield=(.62, .01, .060), gshield=(.93, -.037, .075))   # 高さ・中心z・ふくらみ(m)
# 絵どうしが重なっている所の境目(x, y)。数字は「この段の下」
CUTS = {
 ('hammer', 'a', 1): [(0,375),(690,388),(740,385),(765,362),(800,352),(850,347),(880,352),(900,362),(925,385),(1000,390)],
 ('hammer', 'a', 2): [(0,570),(660,575),(690,568),(730,566),(745,560),(760,553),(800,546),(830,546),(845,555),(900,560),(1000,565)],
 ('hammer', 'a', 3): [(0,745),(650,742),(730,747),(780,742),(800,735),(840,733),(900,738),(1000,745)],
 ('hammer', 'c', 3): [(0,750),(600,750),(640,741),(700,740),(750,739),(790,742),(815,750),(1000,752)],
 ('sword', 'a', 4): [(0,946),(352,944),(366,955),(1000,956)],
 ('hammer', 'a', 4): [(0,907),(750,907),(765,911),(780,913),(820,912),(840,909),(855,907),(870,905),(885,908),(905,913),(915,919),(925,927),(1000,930)],
 ('hammer', 'a', 5): [(0,1112),(600,1112),(640,1080),(700,1085),(712,1093),(724,1092),(728,1076),(738,1077),(750,1086),(768,1083),(774,1086),(786,1100),(795,1113),(805,1110),(820,1104),(832,1103),(836,1086),(850,1088),(862,1093),(876,1099),(895,1092),(905,1080),(1000,1080)],
 ('hammer', 'c', 4): [(0,930),(598,931),(610,925),(622,919),(640,914),(665,914),(685,916),(695,920),(705,924),(725,926),(1000,930)],
 ('hammer', 'c', 5): [(0,1103),(620,1103),(645,1111),(688,1111),(689,1084),(697,1091),(705,1100),(715,1106),(730,1110),(735,1103),(745,1101),(755,1101),(765,1099),(785,1092),(1000,1095)],
 ('hammer', 'c', 6): [(0,1300),(575,1300),(600,1292),(622,1289),(640,1287),(655,1298),(668,1305),(690,1314),(705,1314),(720,1310),(735,1298),(748,1286),(765,1286),(1000,1290)],
 ('spear', 'c', 2): [(0,414),(215,414),(260,398),(760,389),(815,393),(826,403),(838,398),(900,385),(935,380),(968,362),(985,364),(1000,376),(1030,380),(1045,392),(1090,396),(1535,398)],
}
# 切り抜きに残った影（黒い線に囲まれた、なめらかな暗い所）の中の1点(x, y)
SHADOW = {
 ('sword', 'b'): [(204,1430)], ('sword', 'c'): [(263,1376),(410,1376),(295,1517)], ('hammer', 'a'): [(696,1428),(262,1430)], ('hammer', 'c'): [(771,1323)],
 ('spear', 'a'): [(343,963),(634,958),(204,954),(919,965)], ('spear', 'b'): [(1199,640)], ('spear', 'c'): [(960,891),(848,903),(1173,911)],
}
cache = {}


def sheet(kind, c):
    if (kind, c) not in cache:
        name = f'{kind}_{NUMBERED[c]}' if kind in ('sword', 'tachi') else f'{kind}_{c}'
        rev = REV.get(f'{kind}_{c}') or REV[kind]
        raw = subprocess.run(['git', 'show', f'{rev}:tools/pixel/parts_in/weapons/{name}.png'], cwd=ROOT, capture_output=True, check=True).stdout
        im = np.array(Image.open(io.BytesIO(raw)).convert('RGBA'))
        if kind == 'hammer': im[..., 3] = recut(im, c)
        if (kind, c) == ('sword', 'b'):      # 暴角の剣の上に残った影
            part = im[:72, 375:482]; label = nd.label((part[..., :3].sum(2) > 110) & (part[..., 3] > 0))[0]
            part[np.isin(label, np.setdiff1d(label[0], 0)), 3] = 0
        if (kind, c) == ('spear', 'c'):      # 雷鯰の槍の、稲妻のまわりのぼんやりした光は形にしない
            glow = im[385:437, 735:930]; r, g, b = (glow[..., k].astype(int) for k in range(3))
            glow[(r - b < 115) & (r > 70), 3] = 0
        if (kind, c) in SHADOW:
            flat = nd.label((steep(im) < 3) & (im[..., 3] > 127))[0]
            spots = np.isin(flat, [flat[y, x] for x, y in SHADOW[kind, c]]) & (flat > 0)
            im[nd.binary_dilation(spots, iterations=2), 3] = 0
        cache[kind, c] = im
    return cache[kind, c]


def steep(im):
    """となりの画素との色の差"""
    s = nd.gaussian_filter(im[..., :3].astype(float), (.7, .7, 0))
    return np.sqrt(sum(nd.sobel(s[..., k], a) ** 2 for k in range(3) for a in (0, 1))) / 8


def recut(im, c):
    """槌のシートは切り抜きに影が残り、多頭竜と大亀は体まで欠けている。透明な所に残る元の色から切り直す"""
    flat = steep(im) < 7
    far = nd.distance_transform_edt(im[..., 3] < 20) > 14
    if c == 'b': far[470:585, 640:850] = False
    if c == 'a': far[590:750, 640:730] = False
    label, n = nd.label(flat)
    back = np.zeros(n + 1, bool); back[np.unique(label[far & flat])] = True; back[0] = False
    return np.where(nd.binary_dilation(back[label], iterations=2), 0, 255).astype(np.uint8)


def largest(mask):
    label, n = nd.label(mask, np.ones((3, 3)))
    return label == 1 + np.argmax(np.bincount(label.ravel())[1:])


def row(kind, c, i):
    """1段分を取り出す。上下の武器と触れている所は、細らせた形から広げ直して分ける"""
    im = sheet(kind, c); solid = im[..., 3] > 127; lo, hi = ROWS[kind][c][i]
    ys, xs = np.mgrid[:solid.shape[0], :solid.shape[1]]
    for k, below in ((i - 1, True), (i, False)):
        if (kind, c, k) in CUTS:
            edge = np.interp(xs[0], *np.array(CUTS[kind, c, k]).T)[None]
            solid &= (ys > edge) if below else (ys < edge)
    for width in range(20):
        label, n = nd.label(nd.binary_erosion(solid, iterations=width) if width else solid)
        box = nd.find_objects(label)
        band = np.bincount(label[(lo * 2 + hi) // 3:(lo + hi * 2) // 3].ravel(), minlength=n + 1); band[0] = 0
        pick = int(band.argmax()); b = box[pick - 1][0]
        if b.start >= lo - 8 and b.stop <= hi + 8: break
    else: raise SystemExit(f'{kind}_{c}{i} を切り分けられない')
    while width:
        new = np.where(label > 0, label, nd.grey_dilation(label, size=(3, 3)) * solid)
        if (new == label).all(): break
        label = new
    return im, largest(label == pick)


def crop(im, mask):
    holes, k = nd.label(~mask)
    for i, size in enumerate(np.bincount(holes.ravel())):
        if i and size < 60: mask[holes == i] = True
    ys, xs = np.where(mask); x0, y0 = xs.min() - PAD, ys.min() - PAD
    H, W = np.ptp(ys) + 1 + PAD * 2, np.ptp(xs) + 1 + PAD * 2
    big = np.pad(im[..., :3], ((PAD, PAD), (PAD, PAD), (0, 0))); m = np.pad(mask, PAD)
    sy, sx = y0 + PAD, x0 + PAD
    return big[sy:sy + H, sx:sx + W].astype(float), m[sy:sy + H, sx:sx + W], x0, y0


def swell(mask, limit):
    """丸い断面のふくらみ(px)。柄は絵の太さどおりの丸棒に、刃や頭は limit(px, 列ごと) までの楕円になる"""
    d = nd.distance_transform_edt(mask); R = np.zeros_like(d)
    top = int(d.max())
    for r in range(1, top + 1):      # 各画素をおおう、いちばん大きい内接円の半径
        core = d >= r
        if core.any(): R[nd.distance_transform_edt(~core) < r] = r
    R = np.maximum(R, d); w = nd.gaussian_filter(mask.astype(float), 3)
    R = np.maximum(nd.gaussian_filter(R * mask, 3) / np.maximum(w, .05), d)
    cap = limit * np.tanh(R * .95 / limit)
    u = np.clip(d / np.maximum(R, 1), 0, 1)
    h = np.maximum(cap * np.sqrt(u * (2 - u)), 1.2) * mask
    return nd.gaussian_filter(h, .8) / np.maximum(nd.gaussian_filter(mask.astype(float), .8), .05), d


def relief(key, rgb, mask, h, d, M, origin, scale, line, back=None):
    """輪郭の板を作る。M は絵の(右, 下)を 3D の(y, z)へ写す行列。back があれば裏は平らな板（盾）"""
    P, tri, rim, rings = gs.mesh(mask, h, d, np.zeros_like(h), int(line))
    sample = lambda f, p: nd.map_coordinates(f, [p[:, 1] - .5, p[:, 0] - .5], order=1, mode='nearest')
    z = sample(h, P); z[:rim] = 1.2 if back is None else back[0]
    yz = (P - origin) @ np.array(M, float).T
    rear = z if back is None else np.full(len(P), back[1])
    pos = lambda side: np.c_[(z if side > 0 else -rear) if back is not None else side * z, yz] * scale
    V, N, I, off = [], [], [], 0
    for side in (-1, 1):
        v = pos(side); t = tri; f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (f[:, 0] * side).sum() < 0: t = t[:, ::-1]; f = -f
        n = np.zeros_like(v)
        for k in range(3): np.add.at(n, t[:, k], f)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        V.append(v); N.append(n); I.append(t + off); off += len(v)
    base = 0
    for ring in rings:
        k = len(ring); i = base + np.arange(k); j = base + (np.arange(k) + 1) % k
        quad = np.stack([V[0][i], V[0][j], V[1][j], V[1][i]], 1).reshape(-1, 3)
        t = P[j] - P[i]; out = np.c_[np.zeros(k), np.c_[t[:, 1], -t[:, 0]] @ np.array(M, float).T]
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        q = np.arange(k)[:, None] * 4 + off; f = np.vstack([q + [0, 1, 2], q + [0, 2, 3]])
        if (np.cross(quad[1::4] - quad[0::4], quad[2::4] - quad[0::4]) * out).sum() < 0: f = f[:, ::-1]
        V.append(quad); N.append(np.repeat(out, 4, 0)); I.append(f); off += len(quad); base += k
    # 側面と柄のふちの色は、黒い線をこえた内側から取る
    gy, gx = np.gradient(nd.gaussian_filter(d, 1))
    def inward(p, goal):
        p = p.copy()
        for _ in range(24):
            g = np.c_[sample(gx, p), sample(gy, p)]; size = np.linalg.norm(g, axis=1, keepdims=True)
            go = (sample(d, p) < goal) & (size[:, 0] > .25)
            if not go.any(): break
            p[go] += (g / np.maximum(size, 1e-6) * .6)[go]
        return p
    left = P[:, 0] < line; uv = P.copy()
    uv[left] = inward(P[left], 6); edge = np.arange(len(P)) < rim
    uv[edge & ~left] = inward(P[edge & ~left], 1.2)
    deep = inward(P[:rim], 7.5); wall = []; base = 0
    for ring in rings:
        k = len(ring); i = base + np.arange(k); j = base + (np.arange(k) + 1) % k
        wall.append(np.stack([deep[i], deep[j], deep[j], deep[i]], 1).reshape(-1, 2)); base += k
    V, N, I = np.vstack(V), np.vstack(N), np.vstack(I)
    gs.check(key, V, I, rings, mask)
    uv = np.vstack([uv, uv] + wall)
    if back is not None: uv[:len(P)] = np.nan     # 裏は無地（あとで色見本へ向ける）
    core = nd.binary_erosion(mask, iterations=1)
    idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    tex = nd.gaussian_filter(rgb[tuple(idx)], (.55, .55, 0)).clip(0, 255).astype(np.uint8)
    return dict(V=V, N=N, uv=uv, I=I, tex=tex)


def art(rgb, mask):
    return Image.fromarray(np.dstack([rgb, mask * 255]).astype(np.uint8)[PAD:-PAD, PAD:-PAD])


def long_weapon(key, kind, c, i):
    im, mask = row(kind, c, i); rgb, mask, x0, y0 = crop(im, mask)
    L = LAYOUT[kind]; grip, guard, end = (v - x0 for v in OWN.get(kind, {}).get(key.split('_')[0], L[c]))
    length = LONG_HAMMER if kind == 'hammer' and c == 'a' else L['length']
    xs = np.where(mask.any(0))[0]; scale = length / np.ptp(xs)
    X = np.arange(mask.shape[1]); g, b = (v / scale for v in L['limit'])
    limit = np.interp(X, [guard - 14, guard, end, end + 22], [999, g, g, b])
    limit[:max(0, int(guard - 14))] = 999
    h, d = swell(mask, limit[None])
    # 握る所の中心：いちばん太い芯（垂れた布は細いので選ばれない）
    axis = float(np.median([d[:, k].argmax() + .5 for k in range(int(grip) - 8, int(grip) + 9)]))
    return relief(key, rgb, mask, h, d, [[0, -1], [1, 0]], (grip, axis), scale, guard), art(rgb, mask), scale


def shield(key, kind, beast, c, i):
    im = sheet(kind, c); x0 = int(i % 4 * 443.5); top = i // 4 * 443; cell = np.zeros(im.shape[:2], bool)
    cell[top:top + 443, x0:int(x0 + 443.5)] = True
    whole = largest((im[..., 3] > 127) & cell)
    line = np.array(EDGE[kind][beast]); ys, xs = np.mgrid[:im.shape[0], :im.shape[1]]
    at = np.interp(ys[:, 0], line[:, 0], line[:, 1])[:, None]
    span = (ys >= line[0, 0]) & (ys <= line[-1, 0] + 9)
    grip = whole & span & ((xs < at) if kind == 'shield' and c == 'b' else (xs > at))
    body = largest(nd.binary_opening(whole & ~grip, iterations=2))
    tone = im[..., :3][grip & (im[..., :3].sum(2) > 130)]; tone = np.median(tone, 0)
    rgb, mask, _, _ = crop(im, body)
    H, W = mask.shape; tall, mid, puff = SHIELD[kind]; scale = tall / (H - 2 * PAD)
    h, d = swell(mask, np.full((1, W), puff / scale))
    h += .012 / scale * mask
    r = relief(key, rgb, mask, h, d, [[1, 0], [0, -1]], (W / 2, H / 2 + mid / scale), scale, -1, (.012 / scale, .012 / scale))
    # 裏の取っ手：絵に見えていた棒と留め具
    reach = tall * .2
    for x, z, sx, sz in ((-.055, 0, .012, reach), (-.035, reach, .028, .022), (-.035, -reach, .028, .022)):
        box(r, (x, 0, mid + z), (sx, .016, sz))
    return r, tone, art(rgb, mask), scale


def box(r, at, half):
    for a in range(3):
        for s in (-1, 1):
            n = np.zeros(3); n[a] = s; u, v = np.eye(3)[(a + 1) % 3], np.eye(3)[(a + 2) % 3] * s
            quad = np.array([at + (n + u * p + v * q) * half for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            k = len(r['V']); r['V'] = np.vstack([r['V'], quad]); r['N'] = np.vstack([r['N'], np.tile(n, (4, 1))])
            r['uv'] = np.vstack([r['uv'], np.full((4, 2), np.nan)]); r['I'] = np.vstack([r['I'], [[k, k+1, k+2], [k, k+2, k+3]]])


def bow(key, c, i):
    im = sheet('bow', c); label = nd.label(im[..., 3] > 127, np.ones((3, 3)))[0]
    whole = label == label[340, BOW_GRIP[c][i]]; cord = BOW_X[c][i]; mask = whole.copy(); cut = []
    # 弦は細い線の所だけを除く（弦はゲームで別に張る）
    for y in np.where(whole[:, cord])[0]:
        a = b = cord
        while whole[y, a - 1]: a -= 1
        while whole[y, b + 1]: b += 1
        if b - a < 17: cut.append((y, a, b + 1))
    cut = [v for v in cut if 40 < v[0] < 685]
    for y, a, b in cut: mask[y, a:b] = False
    cut = np.array([y for y, _, _ in cut]); mask = largest(mask)
    rgb, mask, x0, y0 = crop(im, mask); H, W = mask.shape
    scale = 1.45 / (H - 2 * PAD); h, d = swell(mask, np.full((1, W), .034 / scale))
    grip = BOW_GRIP[c][i] - x0
    r = relief(key, rgb, mask, h, d, [[0, -1], [-1, 0]], (grip, H / 2), scale, W)
    z = (grip - (cord - x0)) * scale; hi, lo = ((H / 2 - (y - y0)) * scale for y in (cut.min(), cut.max()))
    s = dict(V=np.zeros((0, 3)), N=np.zeros((0, 3)), uv=np.zeros((0, 2)), I=np.zeros((0, 3), int))
    box(s, (0, (hi + lo) / 2, z), (.003, (hi - lo) / 2, .003))
    # 見本の絵は目録の並べ方（弦が上）に合わせて回す
    ys = np.where(whole)[0]; xs = np.where(whole)[1]; b = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    pic = Image.fromarray(np.dstack([im[..., :3], whole * 255]).astype(np.uint8)[b]).transpose(Image.FLIP_LEFT_RIGHT).rotate(90, expand=True)
    return r, s, pic, scale


def iron_arrow():
    """矢は旧2D版に絵がないので、鉄の弓の矢をそのまま使う"""
    b = (OUT / 'iron_bow.glb').read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    def read(a):
        a = j['accessors'][a]; v = j['bufferViews'][a['bufferView']]; w = dict(SCALAR=1, VEC2=2, VEC3=3)[a['type']]
        return np.frombuffer(B, {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    p = next(j['meshes'][m['mesh']] for m in j['nodes'] if m.get('name') == 'arrow')['primitives'][0]; at = p['attributes']
    v = j['bufferViews'][j['images'][0]['bufferView']]; im = Image.open(io.BytesIO(B[v['byteOffset']:v['byteOffset'] + v['byteLength']])).convert('RGB')
    uv = read(at['TEXCOORD_0']) * im.size; lo = np.floor(uv.min(0)).astype(int) - 3; hi = np.ceil(uv.max(0)).astype(int) + 3
    lo = np.maximum(lo, 0); hi = np.minimum(hi, im.size)
    return dict(V=read(at['POSITION']).astype(float), N=read(at['NORMAL']).astype(float), uv=uv - lo, I=read(p['indices']).reshape(-1, 3).astype(int), tex=np.array(im.crop((*lo, *hi))))


def pack(parts, tone):
    """部品の絵を1枚に並べる。色見本（裏・取っ手・弦）は左上のすき間なしの帯に置く"""
    G = 8; wide = [p for p in parts.values() if 'tex' in p]
    W = max(p['tex'].shape[1] for p in wide); H = G * 2; at = []
    across = sum(p['tex'].shape[1] for p in wide) + G * (len(wide) - 1)
    side = across * max(p['tex'].shape[0] for p in wide) < W * sum(p['tex'].shape[0] + G for p in wide)
    x = 0
    for p in wide:
        at.append((x, H) if side else (0, H))
        if side: x += p['tex'].shape[1] + G
        else: H += p['tex'].shape[0] + G
    if side: W = across; H += max(p['tex'].shape[0] for p in wide)
    img = np.full((H, W, 3), tone, np.uint8)
    for p, (x, y) in zip(wide, at):
        a, b = p['tex'].shape[:2]; img[y:y + a, x:x + b] = p['tex']; p['uv'] = p['uv'] + (x, y)
    for p in parts.values():
        p['uv'] = np.where(np.isnan(p['uv']), G, p['uv']) if 'tex' in p else np.full_like(p['uv'], G)
        p['uv'] = p['uv'] / (W, H)
    return Image.fromarray(img)


def write(path, parts, image):
    b = io.BytesIO(); image.save(b, 'JPEG', quality=88, subsampling=0)
    buf = b''; views = []; acc = []; meshes = []
    def put(data, target=None):
        nonlocal buf
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data), **({'target': target} if target else {}))); buf += data + b'\0' * (-len(data) % 4)
        return len(views) - 1
    for name, p in parts.items():
        V = p['V'].astype(np.float32); n = len(V); assert n < 65536; k = len(acc)
        acc += [dict(bufferView=put(V.tobytes(), 34962), componentType=5126, count=n, type='VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()),
                dict(bufferView=put(p['N'].astype(np.float32).tobytes(), 34962), componentType=5126, count=n, type='VEC3'),
                dict(bufferView=put(p['uv'].astype(np.float32).tobytes(), 34962), componentType=5126, count=n, type='VEC2'),
                dict(bufferView=put(p['I'].astype(np.uint16).tobytes(), 34963), componentType=5123, count=p['I'].size, type='SCALAR')]
        meshes.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=k, NORMAL=k + 1, TEXCOORD_0=k + 2), indices=k + 3, material=0)]))
    pic = put(b.getvalue())
    j = dict(asset=dict(version='2.0', generator='kajutou weapons-from-2d'), scene=0, scenes=[dict(nodes=list(range(len(parts))))],
        nodes=[dict(name=n, mesh=i) for i, n in enumerate(parts)], meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))],
        images=[dict(bufferView=pic, mimeType='image/jpeg')], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], textures=[dict(source=0, sampler=0)],
        materials=[dict(name=path.stem, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.77))])
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    data = struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(buf), len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf
    path.write_bytes(data); return len(data)


def reference(path, pics):
    """目録の「元絵と比較」用。盾は武器の下に、3Dの並べ方と同じ倍率で置く"""
    size = [(im.width * s, im.height * s) for im, s in pics]; W = max(w for w, _ in size)
    k = 560 / W; H = sum(h for _, h in size) + .06 * (len(size) - 1); out = Image.new('RGBA', (560, round(H * k))); y = 0
    for (im, s), (w, h) in zip(pics, size):
        im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS); out.paste(im, (round((W - w) / 2 * k), round(y * k))); y += h + .06
    out.quantize(255, method=Image.FASTOCTREE).save(path, optimize=True)


def build(key):
    beast, kind = key.split('_'); kind = dict(lance='spear').get(kind, kind)
    c = next(k for k, v in BEASTS.items() if beast in v); i = BEASTS[c].index(beast); tone = (96, 70, 52)
    if kind == 'bow':
        blade, string, pic, s = bow(key, c, i); parts = dict(blade=blade, arrow=iron_arrow(), string=string); pics = [(pic, s)]
    else:
        blade, pic, s = long_weapon(key, kind, c, i); parts = dict(blade=blade); pics = [(pic, s)]
        if kind in HAND:
            parts['shield'], tone, pic, s = shield(key, HAND[kind], beast, c, i); pics.append((pic, s))
    size = write(OUT / f'{key}.glb', parts, pack(parts, tone)); reference(OUT / f'{key}_2d.png', pics)
    print(f'\n{key}: {size:,} バイト', *(f'{n} {len(p["I"])}面 ' + ' '.join(f'{a}{p["V"][:, k].min():.2f}..{p["V"][:, k].max():.2f}' for k, a in enumerate('xyz')) for n, p in parts.items()), sep='  ')


if __name__ == '__main__':
    for key in sys.argv[1:] or [f'{b}_{t}' for t in ('sword', 'tachi', 'hammer', 'lance', 'bow') for v in BEASTS.values() for b in v if b not in SPARE]: build(key)
