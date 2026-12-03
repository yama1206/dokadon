# 弓の絵から描かれた弦（と bow.png の矢）を消し、弦の上下の端の位置（割合）を出す。ゲームが弦を引いて描く
# 使い方：python bow_string.py <id...>   （id は img/weapon/<id>.png。bow は初期の弓）
import sys, json, numpy as np
from PIL import Image
res = {}
for wid in sys.argv[1:]:
    p = f'img/weapon/{wid}.png'; a = np.array(Image.open(p).convert('RGBA')); m = a[..., 3] > 20; H, W = m.shape
    if wid == 'bow':   # 初期の弓は矢も描かれているので消す（弓の幹だけ残す）
        for y in range(258, 278): a[y, :68, 3] = 0; a[y, 92:, 3] = 0
        m = a[..., 3] > 20
    cand = []
    for y in range(H):
        xs = np.where(m[y])[0]
        if len(xs) == 0: continue
        runs = np.split(xs, np.where(np.diff(xs) > 1)[0] + 1)
        if len(runs) >= 2 and len(runs[0]) <= 9 and runs[0][0] < W * 0.45: cand.append((y, runs[0][0], runs[0][-1]))
    mx = np.median([(r[1] + r[2]) / 2 for r in cand])   # 弦はまっすぐ縦の線：真ん中の x に近いものだけ
    pts = [(y, (x0 + x1) / 2) for y, x0, x1 in cand if abs((x0 + x1) / 2 - mx) <= 4]
    for y, x in pts: a[y, int(x) - 5:int(x) + 6, 3] = np.where(m[y, int(x) - 5:int(x) + 6] & (np.abs(np.arange(int(x) - 5, int(x) + 6) - x) <= 5), 0, a[y, int(x) - 5:int(x) + 6, 3])
    pts = np.array(pts); top, bot = pts[pts[:, 0].argmin()], pts[pts[:, 0].argmax()]
    Image.fromarray(a).save(p, optimize=True)
    res[wid] = [round(top[1] / W, 3), round(top[0] / H, 3), round(bot[1] / W, 3), round(bot[0] / H, 3)]
print(json.dumps(res, separators=(',', ':')))
