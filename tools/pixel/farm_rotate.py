# 前腕が縦や斜め（ひじが上・拳が下）に描かれた絵を、切り分けツールが前提にする横向き（ひじが左・拳が右）に直す
# 使い方：python farm_rotate.py <透過PNG（上書き）> <前腕の列の左端x> <次の部品（もも）の左端x>
import sys, numpy as np
from PIL import Image
from scipy import ndimage
p, fx0, nx0 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
im = Image.open(p).convert('RGBA'); W, H = im.size; SH = 260
out = Image.new('RGBA', (W + SH, H), (0, 0, 0, 0))
out.paste(im.crop((0, 0, fx0, H)), (0, 0)); out.paste(im.crop((nx0, 0, W, H)), (nx0 + SH, 0))
col = np.array(im.crop((fx0, 0, nx0, H)))[..., 3] > 20; l, n = ndimage.label(col)
for i, sl in enumerate(ndimage.find_objects(l)):
    if (l[sl] == i + 1).sum() < 2000: continue
    c = l[sl] == i + 1; ys, xs = np.nonzero(c); v = np.linalg.eigh(np.cov(np.vstack([xs, ys])))[1][:, -1]
    if v[1] < 0: v = -v   # ひじ（上）→拳（下）の向き
    ang = float(np.degrees(np.arctan2(v[1], v[0])))   # 傾き（縦なら90、斜めならその角度）
    part = im.crop((fx0 + sl[1].start, sl[0].start, fx0 + sl[1].stop, sl[0].stop)).rotate(ang, expand=True, resample=Image.BICUBIC)   # 拳が右に来るよう横にする
    part = part.crop(part.getbbox())
    cy = (sl[0].start + sl[0].stop) // 2; out.alpha_composite(part, (fx0 + 10, max(0, cy - part.height // 2)))
out.save(p)
