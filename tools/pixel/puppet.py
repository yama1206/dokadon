# 切り絵の人形：ChatGPTが描いた部品（頭・胴・上腕・前腕・もも・すね）を骨でつなぐ。
# 骨の角度は pix4 の pose から、長さは絵に合わせる。武器は今のドット絵。
import sys, math
from PIL import Image
import numpy as np
from pix4 import pose, draw, W, H
from hybrid import place, darken, S, up, X

SHEET = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\maild\Documents\dokadon\tools\pixel\parts_in\bull\gpt_puppet2.png"
SRC = Image.open(SHEET).convert("RGBA")
SC = 0.065   # 絵1pxをドット何pxにするか
# 部品：切り出し範囲、つけ根の点、先の点（シートの座標）
PARTS = {
 "head":  ((317, 80, 743, 516), (532, 440), (532, 300)),     # 首 → 頭の真ん中（上向き）
 "torso": ((736, 117, 1081, 663), (905, 560), (923, 175)),   # 腰 → 首
 "uarm":  ((1110, 101, 1376, 550), (1238, 250), (1233, 478)), # 肩 → ひじ
 "farm":  ((1406, 234, 1620, 646), (1515, 280), (1562, 575)), # ひじ → 拳
 "thigh": ((1657, 185, 1866, 611), (1759, 235), (1748, 540)), # 足の付け根 → ひざ
 "shin":  ((1924, 185, 2147, 663), (2020, 232), (2012, 650)), # ひざ → 足の裏
}
SHOULDER = (836, 293)   # 胴の絵の中の肩の位置
IMG, DK = {}, {}
for k, (b, a, c) in PARTS.items():
    m = Image.new("RGBA", SRC.size, (0, 0, 0, 0)); m.paste(SRC.crop(b), b[:2]); IMG[k] = m; DK[k] = darken(m, 0.6)
L = {k: math.dist(a, c) * SC for k, (b, a, c) in PARTS.items()}

# 腕の大きさ（ゲームの PUP_ARM と同じ）：部位 → (長さ, 太さ) の倍率。絵を描くときだけ使う（書き出しの縮尺は変えない）
ARM = {"uarm": (0.64, 0.8), "farm": (0.88, 0.8)}
def LA(k): return L[k] * ARM[k][0]

def unit(a, b):
    d = (b[0] - a[0], b[1] - a[1]); n = math.hypot(*d) or 1; return (d[0] / n, d[1] / n)
def go(p, u, l): return (p[0] + u[0] * l, p[1] + u[1] * l)

def ik(s, t, l1, l2):
    d = min(math.dist(s, t), l1 + l2 - 0.01); base = math.atan2(t[1] - s[1], t[0] - s[0])
    off = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    best = None
    for sg in (1, -1):
        e = go(s, (math.cos(base + sg * off), math.sin(base + sg * off)), l1)
        if best is None or e[1] > best[1]: best = e
    return best, go(best, unit(best, t), l2)

def rig(J):
    """pose の角度のまま、骨の長さを絵に合わせた関節を作る"""
    R = dict(J)
    hip = J["hip"]; ut = unit(hip, J["neck"]); neck = go(hip, ut, L["torso"])
    # 肩：胴の絵の中の肩の位置を、胴の骨に合わせて写す
    (b, a, c) = PARTS["torso"]; ex = unit(a, c); ey = (-ex[1], ex[0]); v = (SHOULDER[0] - a[0], SHOULDER[1] - a[1])
    along, side = (v[0] * ex[0] + v[1] * ex[1]) * SC, (v[0] * ey[0] + v[1] * ey[1]) * SC
    uy = (-ut[1], ut[0]); sh = (hip[0] + ut[0] * along + uy[0] * side, hip[1] + ut[1] * along + uy[1] * side)
    R.update(hip=hip, neck=neck, head=go(neck, unit(J["neck"], J["head"]), L["head"]))
    SL = None
    if "sword" in J and int(J["t"] * 4) % 4 == 2:   # 前へ振る絵だけ：ひじが上に飛び出して折れて見えたので、上腕を少し下げて腕をまっすぐ気味に
        SL = (28, 2)
    if False and "sword" in J:   # （戻した）斬り：ひじは自然な向きにだけ曲げる（上腕の角度、前腕の角度）
        SL = [(70, 15), (-115, -150), (-15, -25), (45, 35)][int(J["t"] * 4) % 4]
    for s in "FB":
        el = go(sh, unit(J["sh" + s], J["el" + s]), LA("uarm")); ha = go(el, unit(J["el" + s], J["ha" + s]), LA("farm"))
        if SL and s in ("F", "B" if isinstance(SL, tuple) else "F"):
            r = [math.radians(x + (8 if s == "B" else 0)) for x in SL]; el = go(sh, (math.cos(r[0]), math.sin(r[0])), LA("uarm")); ha = go(el, (math.cos(r[1]), math.sin(r[1])), LA("farm"))
        if SL and s == "B" and not isinstance(SL, tuple):   # 奥の手は柄の少し下を握る（両手持ち）。ひじは下側に曲げる
            ang = J["sword"]; tgt = (R["haF"][0] - math.cos(ang) * 4, R["haF"][1] - math.sin(ang) * 4)
            el, ha = ik(sh, tgt, LA("uarm"), LA("farm"))
        kn = go(hip, unit(J["hip"], J["kn" + s]), L["thigh"]); ft = go(kn, unit(J["kn" + s], J["ft" + s]), L["shin"])
        R.update({"sh" + s: sh, "el" + s: el, "ha" + s: ha, "kn" + s: kn, "ft" + s: ft})
    dy = 128 + 10 - max(R["ftF"][1], R["ftB"][1]) if J.get("ground", True) else 0   # 足を地面に
    for k, v in list(R.items()):
        if isinstance(v, tuple) and len(v) == 2 and k not in ("t",): R[k] = (v[0], v[1] + dy)
    return R

def put(cv, k, a, b, dark=False):
    _, sa, sb = PARTS[k]; place(cv, (DK if dark else IMG)[k], sa, sb, X(a), X(b), ARM[k][1] / ARM[k][0] if k in ARM else 1.0)

# 武器の絵（ChatGPT）：切り出し範囲、握る点、向きの点、縮尺
WSHEET = SHEET.replace("gpt_puppet2.png", "gpt_weapons1.png")
WPN = {}
if __import__("os").path.exists(WSHEET):
    _ws = Image.open(WSHEET).convert("RGBA")
    for k, (b, a, c, sc) in {
        "katana": ((119, 202, 1074, 381), (285, 288), (429, 288), 0.069),
        "spear":  ((20, 397, 1541, 565), (793, 481), (1000, 481), 0.085),
        "bow":    ((1612, 5, 1787, 715), (1675, 360), (1675, 60), 0.081),
        "shield": ((1822, 49, 2142, 708), (1980, 380), (1980, 60), 0.09),
    }.items():
        m = Image.new("RGBA", _ws.size, (0, 0, 0, 0)); m.paste(_ws.crop(b), b[:2]); WPN[k] = (m, a, c, sc)

def weapon_art(cv, J, weapon):
    """絵の武器を手に持たせる。弓の弦と矢はここで描く"""
    from PIL import ImageDraw
    img, a, c, sc = WPN[weapon]; hx, hy = J["haF"]; l = math.dist(a, c) * sc
    if weapon == "katana": ang = J.get("sword", -0.7)
    elif weapon == "spear": ang = J.get("spear", -0.08)
    else: ang = -math.pi / 2
    hand = (hx + 2, hy) if weapon == "shield" else (hx, hy)
    place(cv, img, a, c, X(hand), X((hand[0] + math.cos(ang) * l, hand[1] + math.sin(ang) * l)), 1.0)
    d = ImageDraw.Draw(cv)
    if weapon == "katana" and J.get("arc"):
        d.arc([(hx - 42) * S, (hy - 48) * S, (hx + 38) * S, (hy + 32) * S], -75, 45, fill=(255, 255, 255, 220), width=3 * S)
    if weapon == "bow":
        top = (hx + 1.5, hy - (360 - 16) * sc); bot = (hx + 1.5, hy + (706 - 360) * sc)
        nock = J["haB"] if J.get("pull", 0) > 0 else (hx - 5, hy)
        d.line([X(top), X(nock), X(bot)], fill=(240, 236, 226, 255), width=S)
        tip = (nock[0] + 34, hy)
        d.line([X(nock), X(tip)], fill=(120, 80, 46, 255), width=2 * S)
        d.polygon([X((tip[0], tip[1] - 2)), X((tip[0] + 6, tip[1])), X((tip[0], tip[1] + 2))], fill=(236, 226, 200, 255), outline=(20, 16, 18, 255))
        d.line([X((nock[0] + 1, nock[1])), X((nock[0] + 6, nock[1] - 3))], fill=(200, 60, 40, 255), width=S)
        d.line([X((nock[0] + 1, nock[1])), X((nock[0] + 6, nock[1] + 3))], fill=(200, 60, 40, 255), width=S)

def frame(J0, weapon):
    J = rig(J0)
    base = draw(J, {"nohead": True}, "none"); full = draw(J, {"nohead": True}, weapon)
    a, b = np.array(base), np.array(full); diff = np.any(a != b, axis=2)
    wl = np.zeros_like(b); wl[diff] = b[diff]; wl = Image.fromarray(wl, "RGBA")
    cv = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    put(cv, "uarm", J["shB"], J["elB"], True); put(cv, "farm", J["elB"], J["haB"], True)
    put(cv, "shin", J["knB"], J["ftB"], True); put(cv, "thigh", J["hip"], J["knB"], True)
    put(cv, "shin", J["knF"], J["ftF"]); put(cv, "thigh", J["hip"], J["knF"])
    put(cv, "torso", J["hip"], J["neck"]); put(cv, "head", J["neck"], J["head"])
    art = weapon in WPN
    if weapon != "shield": weapon_art(cv, J, weapon) if art else cv.alpha_composite(up(wl))
    put(cv, "uarm", J["shF"], J["elF"]); put(cv, "farm", J["elF"], J["haF"])
    if weapon == "shield": weapon_art(cv, J, weapon) if art else cv.alpha_composite(up(wl))
    return cv

def sheet_and_gif(name):
    def sh(J, **kw):
        for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
    shots = [frame(pose("idle", 0.25), "katana")] + [frame(pose("slash", k / 4 + 0.01), "katana") for k in range(4)]
    J = pose("idle", 0); sh(J, elF=(84, 66), haF=(96, 66), elB=(76, 68), haB=(86, 67)); shots.append(frame(J, "spear"))
    J = pose("idle", 0); sh(J, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J["pull"] = 1; shots.append(frame(J, "bow"))
    shots.append(frame(pose("idle", 0), "shield"))
    CW = 150 * S // 2
    out = Image.new("RGBA", (4 * CW, 2 * CW), (236, 230, 216, 255))
    for i, s in enumerate(shots): out.alpha_composite(s.crop((0, 0, 150 * S, 150 * S)).resize((CW, CW), Image.LANCZOS), ((i % 4) * CW, (i // 4) * CW))
    out.convert("RGB").save(name + ".png")
    fr = [frame(pose("walk", i / 8), "katana") for i in range(8)] + [frame(pose("slash", (i // 2) / 4 + 0.01), "katana") for i in range(8)]
    gif = []
    for f in fr:
        bg = Image.new("RGBA", (CW, CW), (236, 230, 216, 255)); bg.alpha_composite(f.crop((0, 0, 150 * S, 150 * S)).resize(bg.size, Image.LANCZOS)); gif.append(bg.convert("RGB"))
    gif[0].save(name + ".gif", save_all=True, append_images=gif[1:], duration=110, loop=0)

if __name__ == "__main__":
    sheet_and_gif("puppet_bull")
