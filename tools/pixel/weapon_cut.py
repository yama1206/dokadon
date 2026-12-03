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
big = sorted([i for i in range(n) if area[i] > 0.25 * max(area)], key=lambda i: area[i], reverse=True)[:len(ids)]
key = (lambda s: (s[1].start + s[1].stop) / 2) if vert else (lambda s: (s[0].start + s[0].stop) / 2)
big.sort(key=lambda i: key(objs[i]))
owner = np.zeros(n, int) - 1
for k, i in enumerate(big): owner[i] = k
for i in range(n):   # 小さいかけら（飾り・ふさ）は、いちばん近い本体につける
    if owner[i] >= 0 or area[i] < 15: continue
    c = key(objs[i]); owner[i] = min(range(len(big)), key=lambda k: abs(key(objs[big[k]]) - c))
res = {}
for k, wid in enumerate(ids):
    m = np.isin(lab, [i + 1 for i in range(n) if owner[i] == k])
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
