# ドット絵の棒人間（骨組み）に、描いた防具の絵を骨ごとに貼って動かす試作
import math, sys
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from pix4 import pose, draw, Layer, INK, shade, lerp, W, H

S = 4   # ドット絵を4倍にして、その上に絵を貼る（絵の細かさを残すため）

def cutout(path, box=None):
    im = Image.open(path).convert("RGB")
    if box: im = im.crop(box)
    a = np.array(im).astype(int); w, h = im.size
    white = (a.min(axis=2) > 232)
    # 外側の白だけ消す（端からつながっている白）
    from collections import deque
    bg = np.zeros((h, w), bool); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if white[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if white[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and white[yy, xx] and not bg[yy, xx]: bg[yy, xx] = True; q.append((yy, xx))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    out = np.dstack([np.array(im), alpha]); return Image.fromarray(out, "RGBA")

def place(canvas, img, sa, sb, da, db, k=1.0):
    """絵の中の2点 sa→sb を、画面の2点 da→db に合わせて貼る（k：横幅の倍率）"""
    es = np.subtract(sb, sa); ls = np.hypot(*es); es = es / ls; ns = np.array([-es[1], es[0]])
    ed = np.subtract(db, da); ld = np.hypot(*ed); ed = ed / ld; nd = np.array([-ed[1], ed[0]])
    sA = ld / ls; sP = sA * k
    A = es[0] * ed[0] / sA + ns[0] * nd[0] / sP; B = es[0] * ed[1] / sA + ns[0] * nd[1] / sP
    D = es[1] * ed[0] / sA + ns[1] * nd[0] / sP; E = es[1] * ed[1] / sA + ns[1] * nd[1] / sP
    C = sa[0] - A * da[0] - B * da[1]; F = sa[1] - D * da[0] - E * da[1]
    t = img.transform(canvas.size, Image.AFFINE, (A, B, C, D, E, F), Image.BICUBIC)
    canvas.alpha_composite(t)

def darken(img, k):
    a = np.array(img).astype(float); a[..., :3] *= k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")

P = "parts/bull_"
PART = {
 "helm":   cutout(P + "helm_1.png"),
 "chest":  cutout(P + "chestside_0.png", (150, 285, 680, 870)),
 "thigh":  cutout(P + "thigh_0.png", (280, 290, 490, 650)),
 "greave": cutout(P + "greave_0.png", (570, 630, 710, 895)),
 "pad":    cutout(P + "pad_0.png", (140, 320, 450, 730)),
 "shield": cutout(P + "shield_1.png"),
}
GREAVE_D = {k: darken(v, 0.62) for k, v in PART.items()}

def up(img): return img.resize((W * S, H * S), Image.NEAREST)
def X(p): return (p[0] * S, p[1] * S)

def frame(J, weapon):
    base = draw(J, {"nohead": True}, "none"); full = draw(J, {"nohead": True}, weapon)
    a, b = np.array(base), np.array(full); diff = np.any(a != b, axis=2)
    wl = np.zeros_like(b); wl[diff] = b[diff]; wl = Image.fromarray(wl, "RGBA")   # 武器だけ
    L = lambda: Layer()
    ab = L(); ab.stick([J["shB"], J["elB"], J["haB"]], shade(INK, 1.7), 3); ab.circ(J["haB"], 2, shade(INK, 1.7))
    def legL(kn, ft, dark):
        l = L(); c = shade(INK, 1.7) if dark else INK; l.stick([J["hip"], kn], shade((60, 34, 28, 255), 0.62 if dark else 1), 7); l.stick([J["hip"], kn, ft], c, 4)   # ももは革のズボン
        fx, fy = ft; fc = shade((70, 42, 30, 255), 0.62 if dark else 1)
        l.poly([(fx - 3, fy - 5), (fx + 2, fy - 5), (fx + 7, fy - 1), (fx + 7, fy + 1), (fx - 4, fy + 1)], fc); return l.done()
    bd = L(); bd.stick([J["neck"], J["hip"]], INK, 7); bd.circ(J["head"], 8, INK)
    af = L(); af.stick([J["shF"], J["elF"], J["haF"]], INK, 3); af.circ(J["haF"], 2.5, INK)
    cv = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    cv.alpha_composite(up(ab.done()))
    for kn, ft, dark in ((J["knB"], J["ftB"], True), (J["knF"], J["ftF"], False)):
        cv.alpha_composite(up(legL(kn, ft, dark)))
        tg = GREAVE_D["thigh"] if dark else PART["thigh"]
        place(cv, tg, (105, 0), (105, 340), X(lerp(J["hip"], kn, -0.12)), X(lerp(J["hip"], kn, 1.02)), 0.85)
        g = GREAVE_D["greave"] if dark else PART["greave"]
        place(cv, g, (70, 12), (70, 255), X(lerp(kn, ft, -0.05)), X(lerp(kn, ft, 0.9)), 0.8)
    hp = J["hip"]; bd.poly([(hp[0] - 7, hp[1] - 9), (hp[0] + 6, hp[1] - 9), (hp[0] + 7, hp[1] + 2), (hp[0] - 8, hp[1] + 3)], (112, 48, 36, 255))   # 腰回り（革の腰当て）
    bd.line((hp[0] - 7, hp[1] - 4), (hp[0] + 6, hp[1] - 4), (90, 62, 40, 255), 2); bd.px((hp[0] + 3, hp[1] - 4), (200, 180, 120, 255))
    cv.alpha_composite(up(bd.done()))
    n, h = J["neck"], J["hip"]
    place(cv, PART["chest"], (275, 0), (275, 585), X(lerp(n, h, -0.1)), X(lerp(n, h, 1.14)), 1.2)
    hc = J["head"]
    place(cv, PART["helm"], (520, 560), (520, 760), X(hc), X((hc[0], hc[1] + 8)), 1.0)
    if weapon != "shield": cv.alpha_composite(up(wl))
    cv.alpha_composite(up(af.done()))
    sh, el = J["shF"], J["elF"]
    place(cv, PART["pad"], (150, 60), (150, 330), X(lerp(sh, el, -0.25)), X(lerp(sh, el, 0.55)), 1.0)
    if weapon == "shield":
        hx, hy = J["haF"]
        place(cv, PART["shield"], (515, 120), (515, 920), X((hx + 6, hy - 30)), X((hx + 6, hy + 30)), 0.5)
    return cv

if __name__ == "__main__":
    def sh(J, **kw):
        for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
    shots = []
    J = pose("idle", 0.25); shots.append(frame(J, "katana"))
    for k in range(4): shots.append(frame(pose("slash", k / 4 + 0.01), "katana"))
    J = pose("idle", 0); sh(J, elF=(84, 66), haF=(96, 66), elB=(76, 68), haB=(86, 67)); shots.append(frame(J, "spear"))
    J = pose("idle", 0); sh(J, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J["pull"] = 1; shots.append(frame(J, "bow"))
    J = pose("idle", 0); shots.append(frame(J, "shield"))
    CW = 150 * S // 2; CHH = 150 * S // 2
    sheet = Image.new("RGBA", (4 * CW, 2 * CHH), (236, 230, 216, 255))
    for i, s in enumerate(shots):
        s2 = s.crop((0, 0, 150 * S, 150 * S)).resize((CW, CHH), Image.LANCZOS)
        sheet.alpha_composite(s2, ((i % 4) * CW, (i // 4) * CHH))
    sheet.convert("RGB").save("hybrid_bull.png"); print(sheet.size)
    # 歩きと斬りの動き
    fr = []
    for i in range(8):
        fr.append(frame(pose("walk", i / 8), "katana"))
    for i in range(8):
        fr.append(frame(pose("slash", (i // 2) / 4 + 0.01), "katana"))
    gif = []
    for f in fr:
        bg = Image.new("RGBA", (150 * S // 2, 150 * S // 2), (236, 230, 216, 255)); bg.alpha_composite(f.crop((0, 0, 150 * S, 150 * S)).resize(bg.size, Image.LANCZOS)); gif.append(bg.convert("RGB"))
    gif[0].save("hybrid_bull.gif", save_all=True, append_images=gif[1:], duration=110, loop=0)
