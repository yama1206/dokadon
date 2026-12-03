# ChatGPTの武器の絵（1枚に8本）を1本ずつ切り分けて img/weapon/<id>.png にする。持つ位置（つばの少し手前）も測る
# 使い方：python weapon_cut.py <画像> <id1,id2,...> [横|縦]
import sys, json
from PIL import Image
import numpy as np
from scipy import ndimage
src, ids = sys.argv[1], sys.argv[2].split(","); vert = len(sys.argv) > 3 and sys.argv[3] == "縦"
OUT = sys.argv[4] if len(sys.argv) > 4 else "img/weapon"
im = Image.open(src).convert("RGBA"); a = np.array(im); al = a[..., 3] > 20
lab, n = ndimage.label(al); objs = ndimage.find_objects(lab); area = ndimage.sum(al, lab, range(1, n + 1))
N = len(ids); ax = 1 if vert else 0   # 並ぶ向き（横向きの武器は縦に並ぶ＝y で分ける）
prof = ndimage.uniform_filter1d(al.sum(1 - ax).astype(float), 9); L = len(prof)
W2 = int(L / N * 0.35); cuts = [int(L * j / N) - W2 + int(np.argmin(prof[int(L * j / N) - W2:int(L * j / N) + W2])) for j in range(1, N)]
band = lambda c: sum(c >= x for x in cuts)   # 位置 → 何本目か（谷で区切る）
cen = ndimage.center_of_mass(al, lab, range(1, n + 1))
pos = np.arange(al.shape[ax])[:, None] if ax == 0 else np.arange(al.shape[1])[None, :]
bandmap = np.vectorize(band)(pos)
seed = np.zeros(al.shape, int) - 1; bm = np.broadcast_to(bandmap, al.shape); gap = L / N * 0.3
dcut = np.min(np.abs(np.broadcast_to(pos, al.shape)[..., None] - np.array(cuts)[None, None, :]), axis=2)
for i in range(n):
    if area[i] < 0.02 * area.max(): continue   # 小さいかけらは、あとでいちばん近い本体へ
    m = lab == i + 1; s0, s1 = objs[i][ax].start, objs[i][ax].stop
    cnt = np.bincount(bm[m], minlength=N)
    if band(s0) == band(s1 - 1) or cnt.max() > 0.9 * cnt.sum(): seed[m] = int(np.argmax(cnt))   # ほとんど1つの段にある部品は、まるごとその段（はみ出た角や王冠も）
    else: mm = m & (dcut > gap); seed[mm] = bm[mm]   # くっついている：線から離れた所だけを種にする
_, ind = ndimage.distance_transform_edt(seed < 0, return_indices=True)
own = np.where(al, seed[ind[0], ind[1]], -1)   # 残りは、いちばん近い種の武器
res = {}
for k, wid in enumerate(ids):
    m = own == k; l2, n2 = ndimage.label(m)   # 本体から離れた小さいくず（隣の武器の飾りのかけら）は捨てる
    if n2 > 1:
        ar = ndimage.sum(m, l2, range(1, n2 + 1)); top = int(np.argmax(ar)) + 1; near = ndimage.binary_dilation(l2 == top, iterations=12)
        m = np.isin(l2, [j + 1 for j in range(n2) if ar[j] > 0.05 * ar.max()])   # 近くのかけらも隣の武器のものが多いので捨てる
    ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    b = a[y0:y1, x0:x1].copy(); b[..., 3] = np.where(m[y0:y1, x0:x1], b[..., 3], 0)
    out = Image.fromarray(b, "RGBA")
    if not vert:
        h = (b[..., 3] > 60).sum(0).astype(float); W = len(h)   # 縦の厚み（列ごと）。つば＝柄より急に厚くなる所
        g = np.median(h[int(W * 0.06):int(W * 0.16)]); t = next((x for x in range(int(W * 0.1), int(W * 0.5)) if h[x] > 1.6 * g), int(W * 0.25))
        gx = round(max(0.06, t / W - 0.05), 3)
    else: gx = 0.5
    if out.width > 512 or out.height > 512: out.thumbnail((512, 512), Image.LANCZOS)
    out.save(f"{OUT}/{wid}.png", optimize=True); res[wid] = gx
print(json.dumps(res))
