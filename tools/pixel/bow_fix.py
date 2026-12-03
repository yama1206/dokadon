# 弓の絵：握り（真ん中の高さで弓の太さの中心）が絵の横の真ん中に来るよう余白をつける。
# 使い方：python bow_fix.py <id...>
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage
res = {}
for wid in sys.argv[1:]:
    p = f'img/weapon/{wid}.png'; a = np.array(Image.open(p).convert('RGBA')); m = a[..., 3] > 20; H, W = m.shape
    mid = m[int(H * .45):int(H * .55)]; l1, k1 = ndimage.label(mid.any(0)); sz = ndimage.sum(np.ones(W), l1, range(1, k1 + 1)); xs = np.where(l1 == np.argmax(sz) + 1)[0]; gx = (xs.min() + xs.max()) / 2   # 握り（弦の線ではなく、いちばん太い所）
    pad = int(round(2 * gx - W)) if gx > W / 2 else 0; padl = int(round(W - 2 * gx)) if gx < W / 2 else 0
    b = np.zeros((H, W + pad + padl, 4), np.uint8); b[:, padl:padl + W] = a
    Image.fromarray(b).save(p, optimize=True); res[wid] = round(gx / W, 3)
print(json.dumps(res))
