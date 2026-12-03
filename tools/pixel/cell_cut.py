# debg.py が背景と一緒に消してしまった暗い部品（黒髪の頭・紺の脚絆など）を、箱の中だけで黒い輪郭線から取り出して足す
# 使い方：python cell_cut.py <元の画像> <debg の出力（上書き）> [T=輪郭の暗さ] x0,y0,x1,y1 ...（T は背景が暗い時に下げる）
import sys, numpy as np
from PIL import Image
from scipy import ndimage
raw = np.array(Image.open(sys.argv[1]).convert('RGB')).astype(int); out = np.array(Image.open(sys.argv[2]).convert('RGBA'))
T = 30
for box in sys.argv[3:]:
    if box.startswith("T="): T = int(box[2:]); continue
    x0, y0, x1, y1 = map(int, box.split(',')); c = raw[y0:y1, x0:x1]; mx = c.max(2)
    blk = mx < T; ed = np.zeros_like(blk); ed[0] = ed[-1] = ed[:, 0] = ed[:, -1] = True
    l, n = ndimage.label(blk); outer = np.isin(l, np.unique(l[ed & blk]))   # 箱のふちにつながる真っ暗な所＝背景
    wall = ndimage.binary_closing(blk & ~outer, iterations=2)   # 部品の輪郭線
    l2, n2 = ndimage.label(~wall); bg = np.isin(l2, np.unique(l2[ed & ~wall])) | outer
    fg = ndimage.binary_fill_holes(~bg); fg = ndimage.binary_opening(fg, iterations=2)
    l3, n3 = ndimage.label(fg); s = ndimage.sum(fg, l3, range(1, n3 + 1)); fg = l3 == np.argmax(s) + 1
    out[y0:y1, x0:x1, 3] = np.where(fg, 255, out[y0:y1, x0:x1, 3])
Image.fromarray(out).save(sys.argv[2])
