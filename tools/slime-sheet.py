"""スライムの三面図から、体の輪郭（slime-shape.js）と体に巻く絵（img/3d/mobs/slime.jpg）を作る。
使い方: python tools/slime-sheet.py 三面図.png
"""
import json, pathlib, sys
import numpy as np
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
im = Image.open(sys.argv[1]).convert('RGB')
img = np.asarray(im).astype(np.float32); k = im.width/2000
ink = img.min(2) < 215
BOX = dict(front=(350,40,1000,570), side=(1030,40,1700,570), back=(350,580,1000,1100))   # 幅2000での範囲
CORE = dict(front=(666,359), side=(1332,359), back=(669,875))
HALF = .56                                                                               # 体の半分の幅（m）


def outline(name):
    x0, y0, x1, y1 = (int(v*k) for v in BOX[name]); part = ink[y0:y1, x0:x1]
    ys = np.where(part.sum(1) > 3)[0]; rows = []
    for y in range(ys[0], ys[-1]+1):
        xs = np.where(part[y])[0]; rows.append((xs[0]+x0, xs[-1]+x0))
    return ys[0]+y0, np.array(rows, float)


def without_core(name):
    """中の玉は3Dで別に入れるので、絵からは消して周りの色でうめる"""
    cx, cy = (v*k for v in CORE[name]); r = 50*k; R = int(r+6)
    x0, y0 = int(cx)-R, int(cy)-R; a = img[y0:y0+2*R, x0:x0+2*R].copy()
    yy, xx = np.mgrid[:2*R, :2*R]; hole = (xx-cx+x0)**2+(yy-cy+y0)**2 < r*r
    a[hole] = a[~hole].mean(0)
    for _ in range(4000):
        b = (np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/4; a[hole] = b[hole]
    img[y0:y0+2*R, x0:x0+2*R] = a


# ---- 形：正面の輪郭を高さごとに読む。足のこぶは別の値で持つ ----
top, rows = outline('front'); n = len(rows)
mid = (rows[int(n*.7)].sum())/2; s = HALF/((rows[int(n*.7),1]-rows[int(n*.7),0])/2)
H = n*s
ts = np.r_[.004, .015, .035, np.linspace(.06, .8, 17), .84, .88, .92, .955, .98, 1]        # 上から下へ
shape = []
for t in ts:
    y = min(n-1, int(t*(n-1))); lo, hi = rows[max(0,y-3):y+4].mean(0)
    cx, r = ((lo+hi)/2-mid)*s, (hi-lo)/2*s
    if t > .72:                                                                          # 足を除いた胴の下
        cx = 0; r = HALF*np.interp(t, [.72,.8,.9,.96,1], [1,.975,.92,.88,.78])
    depth = r*np.interp(t, [0,.04,.1,.18,.25], [.62,.62,.72,.88,1])                       # とがった先は細い
    foot = np.interp(t, [.8,.86,.92,.965,1], [0,.045,.105,.12,.07])
    shape.append([round(float(v),4) for v in (H*(1-t), cx, r, depth, foot)])
(root/'slime-shape.js').write_text(
    '// tools/slime-sheet.py が三面図から作る。[高さ, 中心x, 横の半径, 前後の半径, 足のこぶ]\n'
    f'export const HEIGHT = {H:.4f};\nexport const ROWS = {json.dumps(shape)};\n', encoding='utf8')

# ---- 絵：正面・横・後ろを、向きに合わせて混ぜて巻く ----
W, TH = 1024, 512
view = {}
for name in BOX:
    without_core(name); view[name] = outline(name)
P = np.array(shape); v = (np.arange(TH)+.5)/TH*(len(ts)-1)
tv = np.interp(v, np.arange(len(ts)), ts)
ang = (np.arange(W)+.5)/W*2*np.pi; out = np.zeros((TH, W, 3)); tot = np.zeros((TH, W, 1))
for name, dirs in dict(front=[(0,1)], back=[(0,-1)], side=[(1,0),(-1,0)]).items():
    t0, rr = view[name]
    for dx, dz in dirs:
        face = np.cos(ang)*dx+np.sin(ang)*dz; right = np.cos(ang)*dz-np.sin(ang)*dx         # その向きから見た右
        w = np.clip(face, 0, 1)**3
        y = np.clip(tv*(len(rr)-1), 26, len(rr)-40); lo = np.interp(y, np.arange(len(rr)), rr[:,0]); hi = np.interp(y, np.arange(len(rr)), rr[:,1])
        x = ((lo+hi)/2)[:,None]+((hi-lo)/2)[:,None]*right[None]*.91; yy = (y+t0)[:,None]+0*x
        xi, yi = np.floor(x).astype(int), np.floor(yy).astype(int); fx, fy = (x-xi)[...,None], (yy-yi)[...,None]
        c = (img[yi,xi]*(1-fx)+img[yi,xi+1]*fx)*(1-fy)+(img[yi+1,xi]*(1-fx)+img[yi+1,xi+1]*fx)*fy
        out += c*w[None,:,None]; tot += w[None,:,None]
Image.fromarray((out/tot).clip(0,255).astype(np.uint8)).save(root/'img/3d/mobs/slime.jpg', quality=90)
print('height', round(H,3), 'rows', len(shape))
