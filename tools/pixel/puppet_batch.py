# 4シリーズまとめの画像（4段×6部品）から人形を組む
import sys, math
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from scipy import ndimage
import puppet as P
from hybrid import darken, S

ORDER = ["head", "torso", "uarm", "farm", "thigh", "shin"]
# 部品ごとの「つけ根」「先」の位置（切り出し枠の中の割合）
FR = {"head": ((0.60, 0.94), (0.60, 0.50)), "torso": ((0.50, 0.92), (0.45, 0.10)), "uarm": ((0.42, 0.33), (0.42, 0.88)),
      "farm": ((0.10, 0.42), (0.88, 0.55)), "thigh": ((0.50, 0.06), (0.50, 0.94)), "shin": ((0.43, 0.05), (0.40, 0.99))}
SHOULDER_FR = (0.28, 0.24)
TORSO_PX = 28   # 胴の長さ（ドット）
# 暴角に合わせる：骨の長さ（ドット）と、胴の中の肩の位置（胴の長さに対する割合：腰→首の方向へ・背中の方へ）
BULL_L = {k: math.dist(a, c) * P.SC for k, (b, a, c) in P.PARTS.items()}
_b, _a, _c = P.PARTS["torso"]; _ex = ((_c[0] - _a[0]) / math.dist(_a, _c), (_c[1] - _a[1]) / math.dist(_a, _c)); _ey = (-_ex[1], _ex[0])
_v = (P.SHOULDER[0] - _a[0], P.SHOULDER[1] - _a[1]); BULL_SH = ((_v[0] * _ex[0] + _v[1] * _ex[1]) / math.dist(_a, _c), (_v[0] * _ey[0] + _v[1] * _ey[1]) / math.dist(_a, _c))
BULL_HEAD_H = 24   # 兜の絵の高さ（ドット）

def split(sheet, th=None):
    im = Image.open(sheet).convert("RGBA")
    if th:   # うすい影がついている絵：影を消してから、くっきりした所だけで分ける
        arr = np.array(im); arr[..., 3] = np.where(arr[..., 3] < 120, 0, arr[..., 3]); im = Image.fromarray(arr, "RGBA")
        lab, n = ndimage.label(arr[..., 3] > th)
    else:
        a = np.array(im)[..., 3] > 20
        lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=2))
    boxes = []
    for s in ndimage.find_objects(lab):
        y0, y1, x0, x1 = s[0].start, s[0].stop, s[1].start, s[1].stop
        if (x1 - x0) * (y1 - y0) >= (3000 if th else 800): boxes.append((x0, y0, x1, y1))
    boxes.sort(key=lambda b: (b[1] + b[3]) / 2); rows = [boxes[i:i + 6] for i in range(0, len(boxes), 6)]
    out = []
    for r in rows:
        r.sort(key=lambda b: b[0])
        # 並び：頭・胴・上腕・前腕（横長）・もも・すね
        out.append(dict(zip(ORDER, r)))
    return im, out

NECK_TOP, NECK_DARK, NECK_SAT, LEAN = 0.18, 80, 30, 0.047
def neck_x(im, b):
    """胴の絵の首の付け根（上の方の暗い筒）の真ん中の x。羽・髪・毛皮で枠が横に広がっても体の真ん中を通すため。
    上から18%の帯で、不透明で暗く色の薄い所の x の中央値（見つからなければ None）"""
    a = np.array(im.crop((b[0], b[1], b[2], b[1] + max(3, int((b[3] - b[1]) * NECK_TOP))))).astype(int)
    rgb = a[..., :3]; m = (a[..., 3] > 200) & (rgb.max(2) < NECK_DARK) & (rgb.max(2) - rgb.min(2) < NECK_SAT)
    xs = np.where(m)[1]; return b[0] + float(np.median(xs)) if len(xs) else None

def front_h(im, b, frac=0.45):
    """頭の絵の前（右）側 frac の幅だけで、上から下までの高さ（後ろに伸びた髪を数えない兜と首の高さ）"""
    a = np.array(im.crop((round(b[2] - (b[2] - b[0]) * frac), b[1], b[2], b[3])))[..., 3] > 100
    ys = np.where(a.any(1))[0]; return (ys[-1] - ys[0] + 1, b[1] + ys[0]) if len(ys) else (b[3] - b[1], b[1])

def head_box(im, row, ref):
    """女の頭は兜の後ろに髪が伸びて枠が大きくなる。男の同じシリーズの頭と「前側の高さ」が同じになる大きさの枠を、
    前（右）の端と兜の上の端にそろえて作り、「兜の枠」とする。つけ根・先の位置と頭の大きさはこの枠で決める（絵は髪ごと全部使う）"""
    b = row["head"]
    if ref == "auto":   # 男の絵がまだ無いとき：男の頭の枠は「前側の高さ」の約1.03倍、横は縦の約1.15倍（1〜4回目の男16人の中央値）
        fh, top = front_h(im, b); H = 1.03 * fh; return (b[2] - 1.15 * H, top, b[2], top + H)
    mim, mrow = ref; mb = mrow["head"]
    mh, _ = front_h(mim, mb); fh, top = front_h(im, b)
    H = (mb[3] - mb[1]) * fh / mh; Wd = (mb[2] - mb[0]) * H / (mb[3] - mb[1])
    return (b[2] - Wd, top, b[2], top + H)

# 女の頭の大きさの倍率（測ると男とほぼ同じ高さだが、女の兜は細く首が長く描かれていて小さく見えるので、少し大きくする）
FEM_HEAD_K = 1.1
HEAD_K = {"f2a": 1.2,   # 大顎の女は兜がとくに小さく描かれている
          "3c": 1.15,  # 毒蟲（男）は頭の絵に羽が付いて枠が大きく、兜が小さくなる（男にも使う）
          "f3c": 1.25,  # 毒蟲の女：男の1.15倍に合わせて 1.1×1.15
          "8a": 1.35,  # 首狩り：頭は兜でなく、えりと青い炎。枠の高さで合わせると小さすぎる
          "f8a": 1.35}  # 首狩りの女：兜が無いので女の1.1倍はかけず、男と同じ

def use(im, row, fix=None, ref=None, head_k=1.0):
    """ref：女の見た目のとき、男の同じシリーズの（画像, 段）。頭の大きさを男にそろえる"""
    fix = fix or {}
    P.PARTS.clear(); P.IMG.clear(); P.DK.clear()
    hbox = head_box(im, row, ref) if ref else None
    for k, b in row.items():
        fa, fb = fix.get(k, FR[k]); g = hbox if (k == "head" and hbox) else b; w, h = g[2] - g[0], g[3] - g[1]
        A = (g[0] + w * fa[0], g[1] + h * fa[1]); B = (g[0] + w * fb[0], g[1] + h * fb[1])
        if k == "torso" and k not in fix:   # 首の付け根の真ん中に合わせ、腰は暴角と同じだけ後ろ（左）へ
            nx = neck_x(im, b)
            if nx is not None: B = (nx, B[1]); A = (nx - LEAN * (A[1] - B[1]), A[1])
        P.PARTS[k] = (b, A, B)
        m = Image.new("RGBA", im.size, (0, 0, 0, 0)); m.paste(im.crop(b), b[:2]); P.IMG[k] = m; P.DK[k] = darken(m, 0.6)
    _, a, c = P.PARTS["torso"]; lt = math.dist(a, c); ex = ((c[0] - a[0]) / lt, (c[1] - a[1]) / lt); ey = (-ex[1], ex[0])
    P.SHOULDER = (a[0] + (ex[0] * BULL_SH[0] + ey[0] * BULL_SH[1]) * lt, a[1] + (ex[1] * BULL_SH[0] + ey[1] * BULL_SH[1]) * lt)
    P.L.clear(); P.L.update(BULL_L)
    hb, ha, hc = P.PARTS["head"]; hb = hbox or hb; P.L["head"] = BULL_HEAD_H * math.dist(ha, hc) / (hb[3] - hb[1]) * head_k
    P.SC = P.L["torso"] / lt

def lineup(sheet, names, out, weapons=None):
    im, rows = split(sheet)
    def sh(J, **kw):
        for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
    CW = 150 * S // 2; poses = 4
    big = Image.new("RGBA", (poses * CW, len(rows) * CW), (236, 230, 216, 255))
    saved = dict(P.WPN)
    for r, row in enumerate(rows):
        use(im, row); P.WPN.clear()
        J2 = P.pose("idle", 0); sh(J2, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J2["pull"] = 1
        J3 = P.pose("idle", 0); sh(J3, elF=(84, 66), haF=(96, 66), elB=(76, 68), haB=(86, 67))
        shots = [P.frame(P.pose("idle", 0.25), "katana"), P.frame(P.pose("slash", 0.51), "katana"), P.frame(J3, "spear"), P.frame(J2, "bow")]
        for c, s in enumerate(shots):
            big.alpha_composite(s.crop((0, 0, 150 * S, 150 * S)).resize((CW, CW), Image.LANCZOS), (c * CW, r * CW))
    P.WPN.update(saved)
    d = ImageDraw.Draw(big); f = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 22)
    for r, nm in enumerate(names): d.text((10, r * CW + 6), nm, fill=(40, 30, 30), font=f)
    big.convert("RGB").save(out); return rows

if __name__ == "__main__":
    rows = lineup(sys.argv[1], sys.argv[3].split(","), sys.argv[2])
    for r in rows: print(r)
