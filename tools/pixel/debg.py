# 背景つきの画像（暗いグラデーション・色の光）から部品を切り抜いて透過PNGにする
# 使い方：python debg.py <元> <出力> [色の差 45] [背景の見本図 or ""] [にじみの差 90] [輪郭のすき間ふさぎ 1]
# 例：batch2 は 45 "" 90 1、female2 は 45 "" 90 3
# 1) 背景の色をなめらかな面（多項式）で見積もる 2) 背景から色が離れた所と黒い輪郭線を部品とする 3) 輪郭線の内側を埋める
import sys
from PIL import Image, ImageFilter
import numpy as np
from scipy import ndimage
src, dst = sys.argv[1], sys.argv[2]
T = float(sys.argv[3]) if len(sys.argv) > 3 else 45
im = Image.open(src).convert("RGB"); a = np.array(im).astype(float); H, W = a.shape[:2]
mx = a.max(axis=2)
# 1回目：黒い線を壁にして外からつながった所＝背景の候補
wall0 = ndimage.binary_closing(mx < 30, iterations=1)
lab, n = ndimage.label(~wall0)
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg0 = ndimage.binary_erosion(np.isin(lab, list(edge)), iterations=12)
# 背景のなめらかな面（4次の多項式）を、外れた所を除きながら当てはめる
yy, xx = np.mgrid[0:H, 0:W]; X = xx / W * 2 - 1; Y = yy / H * 2 - 1
def basis(X, Y, d=4): return np.stack([X ** i * Y ** j for i in range(d + 1) for j in range(d + 1 - i)], -1)
Bf = basis(X, Y); sel = bg0[::3, ::3]; A = Bf[::3, ::3][sel]; v = a[::3, ::3][sel]
w = np.ones(len(A), bool)
for it in range(4):
    coef, *_ = np.linalg.lstsq(A[w], v[w], rcond=None)
    r = np.abs(A @ coef - v).max(1); w = r < max(12, np.percentile(r, 85))
model = Bf @ coef
def mask(model):
    dist = np.sqrt(((a - model) ** 2).sum(2))
    T2 = float(sys.argv[5]) if len(sys.argv) > 5 else 90
    WC = int(sys.argv[6]) if len(sys.argv) > 6 else 1   # 輪郭線のすき間をふさぐ強さ
    wall = ndimage.binary_closing((mx < 34) & (dist > 14), iterations=WC)
    # 外から、輪郭線をまたがず「背景か、ぼんやりした光（背景に近い色）」だけを通ってたどれる所＝背景
    pas = ~wall & (dist < T2)
    lab, n = ndimage.label(pas)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = ~np.isin(lab, list(edge))
    fg = ndimage.binary_fill_holes(fg)
    # 部品の外側に付いた、背景に近い色のもや（光のにじみ）をはがす
    HT = 85
    for _ in range(3):
        halo = fg & ~wall & (dist < HT) & (mx > 60)   # 暗い防具は消さない
        hl, hn = ndimage.label(halo)
        outside = ndimage.binary_dilation(~fg, iterations=1)
        touch = np.unique(hl[outside & halo]); touch = touch[touch > 0]
        fg &= ~np.isin(hl, touch)
    return fg, dist, wall
fg, dist, wall = mask(model)
dist1 = dist
# 2回目：部品から離れた背景だけをぼかして、その場所の背景の色（光のにじみも含む）にする
bgm = ~ndimage.binary_dilation(fg, iterations=8)
wsum = ndimage.gaussian_filter(bgm.astype(float), 30)
local = np.stack([ndimage.gaussian_filter(a[..., c] * bgm, 30) for c in range(3)], -1) / np.maximum(wsum, 1e-6)[..., None]
k = np.clip(wsum / 0.15, 0, 1)[..., None]
model = local * k + model * (1 - k)
fg, dist, wall = mask(model)
fg = ndimage.binary_opening(fg, iterations=2)
lab2, n2 = ndimage.label(fg); sz = ndimage.sum(fg, lab2, range(1, n2 + 1))
keep = np.zeros(n2 + 1, bool); md = ndimage.mean(dist1, lab2, range(1, n2 + 1))
keep[1:] = (sz > 5000) & (md > 40)   # 背景の暗いむら（色が背景に近い塊）は捨てる
OL = len(sys.argv) > 7 and sys.argv[7] == 'outline'   # 黒い輪郭線で囲まれた塊は、暗い色（黒髪・紺の脚絆）でも残す
for i, sl in enumerate(ndimage.find_objects(lab2)):
    if OL and sz[i] > 5000:
        c = lab2[sl] == i + 1; ring = ndimage.binary_dilation(c, iterations=2) & ~ndimage.binary_erosion(c, iterations=2)
        if (mx[sl][ring] < 40).mean() > 0.35: keep[i + 1] = True
    if min(sl[0].start, sl[1].start, H - sl[0].stop, W - sl[1].stop) < 10 and md[i] < 70: keep[i + 1] = False   # 画像の端の近くの暗い背景のむらは捨てる
fg = keep[lab2]
alpha = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
Image.fromarray(np.dstack([np.array(im), np.array(alpha)]).astype(np.uint8), "RGBA").save(dst)
if len(sys.argv) > 4 and sys.argv[4]: Image.fromarray(np.clip(dist * 3, 0, 255).astype(np.uint8)).save(sys.argv[4])
print("parts", int(keep.sum()))
