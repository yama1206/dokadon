# 横C×縦R に並んだ素材（盾など）を切り分ける: python grid_cut.py <img> <ids> <C> <R> [flip]
import sys, numpy as np
from PIL import Image, ImageOps
from scipy import ndimage
src, ids, C, R = sys.argv[1], sys.argv[2].split(','), int(sys.argv[3]), int(sys.argv[4]); flip = len(sys.argv) > 5 and sys.argv[5] == 'flip'
a = np.array(Image.open(src).convert('RGBA')); m = a[..., 3] > 20; H, W = m.shape
lab, n = ndimage.label(m); com = ndimage.center_of_mass(m, lab, range(1, n + 1)); area = ndimage.sum(m, lab, range(1, n + 1))
cell = np.zeros(n + 1, int) - 1
for j, (cy, cx) in enumerate(com): cell[j + 1] = min(int(cy / H * R), R - 1) * C + min(int(cx / W * C), C - 1)
for k, wid in enumerate(ids):
    sel = [j + 1 for j in range(n) if cell[j + 1] == k]; big = max(area[j - 1] for j in sel)
    mm = np.isin(lab, [j for j in sel if area[j - 1] > 0.02 * big])   # 小さいくずは捨てる
    ys, xs = np.where(mm); b = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
    b[..., 3] = np.where(mm[ys.min():ys.max() + 1, xs.min():xs.max() + 1], b[..., 3], 0)
    im = Image.fromarray(b, 'RGBA')
    if flip: im = ImageOps.mirror(im)   # 表が右（敵の方）を向くようにそろえる
    im.thumbnail((512, 512)); im.save(f'img/weapon/{wid}.png', optimize=True)
print('ok', len(ids))
