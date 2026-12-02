# 自作ドット絵 その3：墨のしずくのような丸い体に、筆の線のような細い手足の棒人間（オリジナルの形）
# 防具は丸い体と手足に付ける（兜は頭のてっぺん、胴は体の前、肩・草摺り・すね当て）
import math
from PIL import Image, ImageDraw
import numpy as np

W = H = 200
OX, OY = 10, 10   # 長い武器が切れないよう、まわりに余白
INK = (22, 18, 24, 255); OUT = (14, 10, 16, 255)
def shade(c, k): return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

class Layer:
    def __init__(self): self.fill = Image.new("RGBA", (W, H), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.fill)
    def stick(self, pts, col=INK, w=2):
        for a, b in zip(pts, pts[1:]): self.d.line([a, b], fill=col, width=w)
    def poly(self, pts, col): self.d.polygon(pts, fill=col)
    def circ(self, c, r, col): self.d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=col)
    def ell(self, c, rx, ry, col): self.d.ellipse([c[0] - rx, c[1] - ry, c[0] + rx, c[1] + ry], fill=col)
    def px(self, p, col): self.d.point([(round(p[0]), round(p[1]))], fill=col)
    def line(self, a, b, col, w=1): self.d.line([a, b], fill=col, width=w)
    def done(self, outline=True):
        if not outline: return self.fill
        a = np.array(self.fill)[..., 3] > 0; grow = np.zeros_like(a)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): grow |= np.roll(np.roll(a, dy, 0), dx, 1)
        o = np.zeros((H, W, 4), np.uint8); o[grow & ~a] = OUT
        base = Image.fromarray(o, "RGBA"); base.alpha_composite(self.fill); return base

BAND = (200, 32, 38, 255); SKIN = (226, 180, 140, 255)

def pose(name, t):
    """人の等身（頭は体の6分の1くらい）。head：頭の真ん中、neck：首、hip：腰。手足は細い線"""
    s = math.sin(t * 2 * math.pi); c = math.cos(t * 2 * math.pi); J = {"t": t}
    if name == "idle":
        b = round(s * 0.8)
        J.update(head=(76, 38 + b), neck=(74, 48 + b), hip=(70, 86 + b))
        J.update(knF=(80, 106), ftF=(86, 128), knB=(64, 107), ftB=(58, 128))
        J.update(shF=(75, 54 + b), elF=(84, 70 + b), haF=(94, 72 + b), shB=(72, 54 + b), elB=(76, 72 + b), haB=(88, 74 + b))
    elif name == "walk":
        b = -abs(round(s * 2))
        J.update(head=(77, 37 + b), neck=(75, 47 + b), hip=(70, 85 + b))
        J.update(knF=(72 + 10 * s, 106 + b), ftF=(70 + 18 * s, 128 - max(0, -c) * 5), knB=(68 - 10 * s, 106 + b), ftB=(66 - 18 * s, 128 - max(0, c) * 5))
        J.update(shF=(76, 53 + b), elF=(84, 69 + b), haF=(94, 71 + b), shB=(73, 53 + b), elB=(77, 70 + b), haB=(88, 73 + b))
    elif name == "slash":
        k = int(t * 4) % 4; lean = [0, -4, 7, 6][k]; dn = 3 if k >= 2 else 0
        J.update(head=(76 + lean, 38 + dn), neck=(74 + lean, 48 + dn), hip=(70 + lean // 2, 86))
        J.update(knF=(84, 105), ftF=(94, 128), knB=(60, 107), ftB=(50, 128))
        arm = [((84, 66), (94, 62)), ((76, 36), (70, 24)), ((90, 56), (104, 60)), ((88, 72), (98, 82))][k]
        J.update(shF=(75 + lean, 54 + dn), elF=arm[0], haF=arm[1], shB=(72 + lean, 54 + dn), elB=(arm[0][0] - 6, arm[0][1] + 4), haB=(arm[1][0] - 4, arm[1][1] + 2))
        J["sword"] = [-0.7, -2.3, 0.3, 1.1][k]; J["arc"] = k == 2
    return J

def draw(J, gear=None, weapon="katana"):
    g = gear or {}; L = []; t = J["t"]; hc0 = J["head"]; n = J["neck"]; h = J["hip"]
    # 鉢巻・房のなびき
    tl = Layer(); col = g.get("tassel", BAND); base = (hc0[0] - 7, hc0[1] - 3)
    for i in (range(2) if not g.get("nohead") else []):
        w = math.sin(t * 2 * math.pi + i * 1.3) * 3
        tl.line(base, (base[0] - 11, base[1] + 2 + w + i * 3), col, 2); tl.line((base[0] - 11, base[1] + 2 + w + i * 3), (base[0] - 18, base[1] + 4 + w * 1.6 + i * 3), col, 1)
    L.append(tl.done(False))
    if "wings" in g:  # 背中の翼（竜の翼の形）
        wg = Layer(); wc = g["wings"]; fl = math.sin(t * 2 * math.pi) * 2
        b0 = (n[0] - 2, n[1] + 4)
        wg.poly([b0, (b0[0] - 10, b0[1] - 16 + fl), (b0[0] - 26, b0[1] - 20 + fl), (b0[0] - 22, b0[1] - 8 + fl), (b0[0] - 28, b0[1] + 2 + fl), (b0[0] - 16, b0[1] + 4), (b0[0] - 18, b0[1] + 14)], wc)
        for e in ((-26, -20), (-28, 2), (-18, 14)): wg.line(b0, (b0[0] + e[0], b0[1] + e[1] + (fl if e[1] < 10 else 0)), shade(wc, 0.6))
        L.append(wg.done())
    if "tail" in g:   # 腰から下がる尻尾（ゆれる）
        tl2 = Layer(); tc = g["tail"]; sw2 = math.sin(t * 2 * math.pi) * 3
        pts = [(h[0] - 6, h[1] + 2), (h[0] - 14, h[1] + 8), (h[0] - 22 + sw2, h[1] + 14), (h[0] - 30 + sw2, h[1] + 16)]
        for a0, b1 in zip(pts, pts[1:]): tl2.line(a0, b1, tc, 5 if a0 == pts[0] else 4)
        tl2.line(pts[-1], (pts[-1][0] - 6, pts[-1][1] - 2), g.get("tailtip", shade(tc, 1.4)), 3)
        L.append(tl2.done())
    if "cape" in g:   # マント：首から後ろへ、なびく
        cp = Layer(); cc0 = g["cape"]; sw = math.sin(t * 2 * math.pi) * 3
        cp.poly([(n[0] - 2, n[1] - 1), (n[0] + 3, n[1] + 1), (h[0] - 6, h[1] + 20), (h[0] - 22 + sw, h[1] + 18), (h[0] - 16 + sw, h[1] - 4)], cc0)
        cp.line((n[0] - 1, n[1]), (h[0] - 18 + sw, h[1] + 16), shade(cc0, 1.3)); cp.poly([(n[0] - 3, n[1] - 2), (n[0] + 4, n[1] - 1), (n[0] + 3, n[1] + 3), (n[0] - 3, n[1] + 3)], g.get("clasp", shade(cc0, 1.5)))
        L.append(cp.done())
    if "scarf" in g:  # 長いマフラー
        sf = Layer(); sc0 = g["scarf"]
        for i in range(2):
            w2 = math.sin(t * 2 * math.pi + i) * 3
            sf.line((n[0] - 2, n[1] + 1), (n[0] - 16, n[1] + 4 + w2 + i * 4), sc0, 3); sf.line((n[0] - 16, n[1] + 4 + w2 + i * 4), (n[0] - 26, n[1] + 6 + w2 * 1.5 + i * 4), sc0, 2)
        L.append(sf.done())
    # 後ろの腕・足
    a = Layer(); a.stick([J["shB"], J["elB"], J["haB"]], shade(INK, 1.7), 3); a.circ(J["haB"], 2, shade(INK, 1.7)); L.append(a.done(False))
    def leg(L_, kn, ft, dark):
        k = 0.62 if dark else 1.0
        l = Layer(); l.stick([J["hip"], kn, ft], shade(INK, 1.7) if dark else INK, 4)
        fx, fy = ft
        if "feet" in g:   # 鉄の足甲：つま先のとがった板と、足首の帯
            fc = shade(g["feet"], k); l.poly([(fx - 3, fy - 5), (fx + 2, fy - 5), (fx + 7, fy - 1), (fx + 7, fy + 1), (fx - 4, fy + 1)], fc)
            l.line((fx - 3, fy - 4), (fx + 3, fy - 4), shade(fc, 1.4)); l.line((fx - 4, fy + 1), (fx + 7, fy + 1), shade(fc, 0.6))
        else:             # 草鞋：足の甲（肌）と、わらの底と、ひも
            l.poly([(fx - 3, fy - 4), (fx + 2, fy - 4), (fx + 7, fy - 1), (fx - 3, fy - 1)], shade(SKIN, k))
            l.line((fx - 5, fy), (fx + 8, fy), shade((176, 150, 90, 255), k), 2); l.line((fx - 1, fy - 4), (fx + 2, fy - 1), shade((150, 40, 40, 255), k))
        if "legs" in g:   # すね当て：すねの傾きに沿った、ふくらはぎ側が少し太い板
            lc = shade(g["legs"], k); dx, dy = ft[0] - kn[0], ft[1] - kn[1]; ln = math.hypot(dx, dy) or 1; ux, uy = dx / ln, dy / ln; nx, ny = -uy, ux
            P = lambda a, w: (kn[0] + ux * ln * a + nx * w, kn[1] + uy * ln * a + ny * w)
            l.poly([P(0.12, -3.5), P(0.12, 3.5), P(0.82, 2.5), P(0.82, -2.5)], lc)
            l.line(P(0.15, 2.0), P(0.8, 1.5), shade(lc, 1.45))            # 前側の光
            l.line(P(0.47, -3.0), P(0.47, 3.0), shade(lc, 0.6))           # 留めひも
            l.poly([P(-0.06, -3), P(-0.06, 3), P(0.1, 3), P(0.1, -3)], shade(lc, 1.15))   # ひざ当て
        L_.append(l.done())
    leg(L, J["knB"], J["ftB"], True)
    leg(L, J["knF"], J["ftF"], False)
    # 胴（太めの墨の線）と頭（目のない丸）
    b = Layer(); b.stick([n, h], INK, 7)
    if not g.get("nohead"): b.circ(hc0, 8, INK)
    if "head" not in g: b.line((hc0[0] - 8, hc0[1] - 3), (hc0[0] + 8, hc0[1] - 4), BAND, 3)
    L.append(b.done())
    if "body" in g:
        p = Layer(); bc = g["body"]
        p.poly([(n[0] - 7, n[1] + 2), (n[0] + 7, n[1] + 1), (h[0] + 8, h[1] - 4), (h[0] - 7, h[1] - 3)], bc)
        p.poly([(n[0] + 1, n[1] + 1), (n[0] + 7, n[1] + 1), (h[0] + 8, h[1] - 4), (h[0] + 3, h[1] - 4)], shade(bc, 1.2))
        pat = g.get("pattern", "plate")
        if pat == "plate":
            for i in range(1, 5):
                y0 = lerp(n, h, i / 5); p.line((y0[0] - 7, y0[1] + 1), (y0[0] + 8, y0[1]), shade(bc, 0.6))
        elif pat == "scale":
            for i in range(1, 9):
                y0 = lerp(n, h, i / 9)
                for x in range(-6, 8, 3): p.px((y0[0] + x + (i % 2), y0[1]), shade(bc, 0.6 if (x + i) % 2 else 1.35))
        elif pat == "fur":
            for x in range(-9, 11, 2): p.line((n[0] + x, n[1] - 1), (n[0] + x + 1, n[1] + 4), g.get("furc", (200, 200, 205, 255)), 2)
            for i in range(2, 5):
                y0 = lerp(n, h, i / 5); p.line((y0[0] - 7, y0[1] + 1), (y0[0] + 8, y0[1]), shade(bc, 0.6))
        if "gem" in g:
            c2 = lerp(n, h, 0.45); p.circ((c2[0] + 2, c2[1]), 2.5, g["gem"]); p.px((c2[0] + 1, c2[1] - 1), (255, 255, 255, 255))
        if "trim" in g:
            for i in range(1, 5): y0 = lerp(n, h, i / 5); p.px((y0[0] + 4, y0[1] - 1), g["trim"])
        L.append(p.done())
    if "robe" in g:   # ローブ・長い上着：腰からひざ下まで広がる
        rb = Layer(); rc = g["robe"]; sw = math.sin(t * 2 * math.pi) * 1.5
        rb.poly([(n[0] - 7, n[1] + 2), (n[0] + 7, n[1] + 1), (h[0] + 9, h[1] - 2), (h[0] + 15 + sw, h[1] + 24), (h[0] - 14 + sw, h[1] + 25), (h[0] - 8, h[1] - 2)], rc)
        rb.poly([(n[0] + 1, n[1] + 1), (n[0] + 7, n[1] + 1), (h[0] + 9, h[1] - 2), (h[0] + 15 + sw, h[1] + 24), (h[0] + 8 + sw, h[1] + 24)], shade(rc, 1.18))
        rb.line((h[0] - 14 + sw, h[1] + 24), (h[0] + 15 + sw, h[1] + 23), g.get("rtrim", shade(rc, 1.6)), 2)
        rb.line((n[0] + 2, n[1] + 2), (h[0] + 2, h[1] + 22), g.get("rtrim", shade(rc, 1.6)))
        rb.line((h[0] - 8, h[1] - 2), (h[0] + 9, h[1] - 3), g.get("belt", (60, 40, 30, 255)), 2)
        L.append(rb.done())
    if "waist" in g:
        p = Layer(); wc = g["waist"]
        def thigh(kn, k):   # 腿当て：太ももの向きに沿った短い板（股から半分くらいまで）
            c0 = shade(wc, k); dx, dy = kn[0] - h[0], kn[1] - h[1]; ln = math.hypot(dx, dy) or 1; ux, uy = dx / ln, dy / ln; nx, ny = -uy, ux
            P = lambda a, w: (h[0] + ux * ln * a + nx * w, h[1] + uy * ln * a + ny * w)
            p.poly([P(0.05, -4.5), P(0.05, 4.5), P(0.62, 3.5), P(0.62, -3.5)], c0)
            p.line(P(0.33, -4), P(0.33, 4), shade(c0, 0.6)); p.line(P(0.08, 3.0), P(0.58, 2.5), shade(c0, 1.4))
        thigh(J["knB"], 0.65); thigh(J["knF"], 1.0)
        p.poly([(h[0] - 9, h[1] - 4), (h[0] + 9, h[1] - 5), (h[0] + 9, h[1]), (h[0] - 9, h[1] + 1)], g.get("belt", shade(wc, 0.55)))   # ベルト
        p.poly([(h[0] + 1, h[1] - 4), (h[0] + 5, h[1] - 4), (h[0] + 5, h[1]), (h[0] + 1, h[1])], g.get("buckle", (210, 180, 90, 255)))  # 留め金
        L.append(p.done())
    if "head" in g:
        hm = Layer(); hc = g["head"]; c = hc0; cc = g.get("horn", (220, 180, 60, 255))
        ht = g.get("hat", "kabuto")
        if False: pass
        elif ht == "beast":     # モンスターの頭をかぶった兜：上あごが前に出て、牙と目がある
            hm.poly([(c[0] - 11, c[1] + 4), (c[0] - 11, c[1] - 6), (c[0] - 5, c[1] - 12), (c[0] + 8, c[1] - 11), (c[0] + 16, c[1] - 6), (c[0] + 17, c[1] - 1), (c[0] + 6, c[1] - 1), (c[0] + 2, c[1] + 4)], hc)
            hm.poly([(c[0] - 4, c[1] - 12), (c[0] + 8, c[1] - 11), (c[0] + 15, c[1] - 6), (c[0] + 2, c[1] - 7)], shade(hc, 1.3))
            hm.px((c[0] + 9, c[1] - 7), g.get("eye", (250, 220, 80, 255))); hm.px((c[0] + 10, c[1] - 7), g.get("eye", (250, 220, 80, 255)))
            for x in (8, 12, 15): hm.poly([(c[0] + x, c[1] - 1), (c[0] + x + 1, c[1] + 3), (c[0] + x + 2, c[1] - 1)], g.get("fang", (245, 240, 225, 255)))
            if "mane" in g:
                for i in range(5): hm.line((c[0] - 10 + i * 2, c[1] - 9 - (i % 2)), (c[0] - 16 + i * 2, c[1] - 2 + i), g["mane"], 2)
        elif ht == "bull":      # 牛：横に広い頭、短い鼻づら、横へ大きく張り出す角、鼻輪
            hm.poly([(c[0] - 11, c[1] + 5), (c[0] - 12, c[1] - 6), (c[0] - 4, c[1] - 11), (c[0] + 9, c[1] - 9), (c[0] + 14, c[1] - 3), (c[0] + 14, c[1] + 3), (c[0] + 8, c[1] + 4), (c[0] + 3, c[1] + 7)], hc)
            hm.poly([(c[0] + 8, c[1] - 3), (c[0] + 15, c[1] - 2), (c[0] + 15, c[1] + 4), (c[0] + 8, c[1] + 4)], shade(hc, 1.25))      # 鼻づら
            hm.d.arc([c[0] + 11, c[1] + 2, c[0] + 16, c[1] + 7], 0, 300, fill=(220, 190, 80, 255), width=1)                             # 鼻輪
            hm.px((c[0] + 6, c[1] - 5), g.get("eye", (250, 200, 60, 255)))
            for sx, x0 in ((1, c[0] + 4), (-1, c[0] - 6)):                                                                              # 横へ張る角
                hm.line((x0, c[1] - 9), (x0 + 12 * sx, c[1] - 12), cc, 4); hm.line((x0 + 12 * sx, c[1] - 12), (x0 + 15 * sx, c[1] - 20), cc, 3)
        elif ht == "wolf":      # 狼：細長い鼻づら、とがった耳、首の後ろに毛
            hm.poly([(c[0] - 10, c[1] + 6), (c[0] - 11, c[1] - 5), (c[0] - 3, c[1] - 10), (c[0] + 6, c[1] - 8), (c[0] + 20, c[1] - 2), (c[0] + 20, c[1] + 1), (c[0] + 8, c[1] + 1), (c[0] + 3, c[1] + 6)], hc)
            hm.poly([(c[0] + 6, c[1] - 8), (c[0] + 20, c[1] - 2), (c[0] + 8, c[1] - 3)], shade(hc, 1.3))
            for x0 in (-5, 2): hm.poly([(c[0] + x0 - 3, c[1] - 9), (c[0] + x0 + 1, c[1] - 20), (c[0] + x0 + 4, c[1] - 9)], hc); hm.line((c[0] + x0, c[1] - 11), (c[0] + x0 + 1, c[1] - 17), shade(hc, 1.5))
            for x in (11, 15, 18): hm.poly([(c[0] + x, c[1] + 1), (c[0] + x + 1, c[1] + 4), (c[0] + x + 2, c[1] + 1)], g.get("fang", (245, 240, 225, 255)))
            hm.px((c[0] + 8, c[1] - 5), g.get("eye", (120, 200, 250, 255))); hm.px((c[0] + 9, c[1] - 5), g.get("eye", (120, 200, 250, 255)))
            for i in range(5): hm.line((c[0] - 11, c[1] - 3 + i * 2), (c[0] - 17 + (i % 2) * 2, c[1] + i * 3), g.get("mane", shade(hc, 1.4)), 2)
        elif ht == "sea":       # 海竜：つるっとした流線形、背びれのような高いひれ、えらのひれ
            hm.poly([(c[0] - 10, c[1] + 4), (c[0] - 10, c[1] - 6), (c[0] - 2, c[1] - 10), (c[0] + 10, c[1] - 7), (c[0] + 18, c[1] - 2), (c[0] + 9, c[1] + 1), (c[0] + 2, c[1] + 5)], hc)
            hm.poly([(c[0] - 8, c[1] - 7), (c[0] - 6, c[1] - 26), (c[0] + 2, c[1] - 22), (c[0] + 6, c[1] - 9)], cc)                # 高いひれ
            for i in range(3): hm.line((c[0] - 6 + i * 3, c[1] - 8), (c[0] - 5 + i * 3, c[1] - 23 + i * 2), shade(cc, 0.7))
            hm.poly([(c[0] - 10, c[1] - 1), (c[0] - 18, c[1] - 6), (c[0] - 16, c[1] + 3)], cc)                                     # えらのひれ
            hm.px((c[0] + 9, c[1] - 4), g.get("eye", (250, 250, 160, 255)))
        elif ht == "ape":       # 猿：鼻づらなし、張り出した眉の骨、ぼさぼさの白い毛
            hm.circ((c[0] - 1, c[1] - 2), 11, g.get("mane", hc))
            for i in range(8):
                a = 3.6 + i * 0.35; hm.line((c[0] - 1 + math.cos(a) * 9, c[1] - 2 + math.sin(a) * 9), (c[0] - 1 + math.cos(a) * 14, c[1] - 2 + math.sin(a) * 14), g.get("mane", hc), 2)
            hm.poly([(c[0] + 1, c[1] - 8), (c[0] + 12, c[1] - 7), (c[0] + 12, c[1] - 4), (c[0] + 2, c[1] - 4)], hc)                # 眉の骨
            hm.poly([(c[0] + 3, c[1] - 4), (c[0] + 11, c[1] - 4), (c[0] + 11, c[1] + 4), (c[0] + 4, c[1] + 6)], g.get("face", (150, 190, 220, 255)))
            hm.px((c[0] + 8, c[1] - 2), (240, 60, 40, 255))
        elif ht == "dragon":    # 火竜：後ろへのびる2本の角、うろこのとさか、あご
            hm.poly([(c[0] - 10, c[1] + 5), (c[0] - 11, c[1] - 6), (c[0] - 2, c[1] - 11), (c[0] + 10, c[1] - 8), (c[0] + 18, c[1] - 3), (c[0] + 16, c[1] + 2), (c[0] + 7, c[1] + 2), (c[0] + 2, c[1] + 6)], hc)
            for sx in (0, 4): hm.line((c[0] - 2 + sx, c[1] - 10), (c[0] - 16 + sx, c[1] - 18), cc, 3); hm.line((c[0] - 16 + sx, c[1] - 18), (c[0] - 22 + sx, c[1] - 17), cc, 2)
            for i in range(4): hm.poly([(c[0] - 8 + i * 4, c[1] - 10 + i), (c[0] - 7 + i * 4, c[1] - 15 + i), (c[0] - 5 + i * 4, c[1] - 10 + i)], shade(cc, 1.2))
            for x in (9, 13): hm.poly([(c[0] + x, c[1] + 2), (c[0] + x + 1, c[1] + 5), (c[0] + x + 2, c[1] + 2)], (245, 240, 225, 255))
            hm.px((c[0] + 9, c[1] - 5), g.get("eye", (250, 120, 40, 255))); hm.px((c[0] + 10, c[1] - 5), g.get("eye", (250, 120, 40, 255)))
        elif ht == "hydra":     # 多頭竜：頭巾の上に、首の長い小さな蛇の頭が3つ
            hm.poly([(c[0] - 11, c[1] + 8), (c[0] - 11, c[1] - 4), (c[0] - 5, c[1] - 11), (c[0] + 6, c[1] - 11), (c[0] + 10, c[1] - 5), (c[0] + 4, c[1] - 3), (c[0] + 2, c[1] + 6), (c[0] - 4, c[1] + 10)], hc)
            for i, (bx, tx, ty) in enumerate(((-6, -14, -22), (0, -2, -26), (5, 10, -21))):
                hm.line((c[0] + bx, c[1] - 9), (c[0] + tx, c[1] + ty), cc, 3)
                hm.poly([(c[0] + tx - 2, c[1] + ty - 2), (c[0] + tx + 5, c[1] + ty), (c[0] + tx - 2, c[1] + ty + 3)], cc); hm.px((c[0] + tx, c[1] + ty - 1), (250, 230, 80, 255))
        elif ht == "stone":     # 岩の王：ごつごつした岩の兜と、宝石の付いた王冠
            hm.poly([(c[0] - 12, c[1] + 6), (c[0] - 13, c[1] - 4), (c[0] - 8, c[1] - 11), (c[0] + 2, c[1] - 12), (c[0] + 11, c[1] - 9), (c[0] + 13, c[1] - 1), (c[0] + 9, c[1] + 5), (c[0] + 3, c[1] + 2)], hc)
            for p0, p1 in (((-9, -6), (-4, -9)), ((2, -10), (7, -4)), ((-6, 1), (0, -2))): hm.line((c[0] + p0[0], c[1] + p0[1]), (c[0] + p1[0], c[1] + p1[1]), shade(hc, 0.6))
            hm.poly([(c[0] - 8, c[1] - 11), (c[0] - 8, c[1] - 19), (c[0] - 4, c[1] - 14), (c[0], c[1] - 21), (c[0] + 4, c[1] - 14), (c[0] + 8, c[1] - 19), (c[0] + 8, c[1] - 11)], cc)
            hm.px((c[0], c[1] - 16), g.get("gem", (170, 90, 230, 255))); hm.px((c[0] + 1, c[1] - 16), g.get("gem", (170, 90, 230, 255)))
            hm.px((c[0] + 8, c[1] - 4), (170, 90, 230, 255))
        elif ht == "oni":       # 鬼面の兜：三日月の前立てと、牙のある赤い面
            hm.poly([(c[0] - 11, c[1] + 2), (c[0] - 11, c[1] - 6), (c[0] - 5, c[1] - 12), (c[0] + 5, c[1] - 12), (c[0] + 11, c[1] - 6), (c[0] + 11, c[1] - 3), (c[0] - 11, c[1] - 3)], hc)
            for i in range(4): hm.line((c[0] - 12, c[1] - 2 + i * 2), (c[0] - 4, c[1] - 1 + i * 2), shade(hc, 0.6 if i % 2 else 1.3))
            hm.d.arc([c[0] - 12, c[1] - 34, c[0] + 14, c[1] - 8], 15, 165, fill=cc, width=3)
            hm.poly([(c[0] + 1, c[1] - 3), (c[0] + 12, c[1] - 3), (c[0] + 12, c[1] + 6), (c[0] + 3, c[1] + 8)], g.get("mask", (170, 30, 40, 255)))
            hm.px((c[0] + 8, c[1] - 1), (250, 220, 90, 255)); hm.poly([(c[0] + 7, c[1] + 4), (c[0] + 8, c[1] + 8), (c[0] + 9, c[1] + 4)], (245, 240, 225, 255))
        elif ht == "boar":      # 猪：前に突き出た鼻づら、上へ曲がる牙、背中の剛毛
            hm.poly([(c[0] - 10, c[1] + 6), (c[0] - 11, c[1] - 5), (c[0] - 3, c[1] - 10), (c[0] + 8, c[1] - 7), (c[0] + 17, c[1] - 1), (c[0] + 17, c[1] + 4), (c[0] + 6, c[1] + 4), (c[0] + 2, c[1] + 7)], hc)
            hm.poly([(c[0] + 14, c[1] - 2), (c[0] + 19, c[1] - 1), (c[0] + 19, c[1] + 4), (c[0] + 14, c[1] + 4)], shade(hc, 1.3))
            hm.line((c[0] + 12, c[1] + 3), (c[0] + 15, c[1] - 4), cc, 2); hm.line((c[0] + 8, c[1] + 4), (c[0] + 10, c[1] - 2), cc, 2)
            for i in range(6): hm.line((c[0] - 9 + i * 3, c[1] - 8 - (i % 2)), (c[0] - 12 + i * 3, c[1] - 15 - (i % 2) * 2), g.get("mane", shade(hc, 0.6)), 2)
            hm.px((c[0] + 7, c[1] - 4), g.get("eye", (250, 90, 60, 255)))
        elif ht == "rhino":     # 犀：重い板の兜、鼻先の大きな角と小さな角
            hm.poly([(c[0] - 11, c[1] + 6), (c[0] - 12, c[1] - 6), (c[0] - 4, c[1] - 11), (c[0] + 9, c[1] - 8), (c[0] + 16, c[1] - 1), (c[0] + 15, c[1] + 4), (c[0] + 3, c[1] + 6)], hc)
            for y in (-6, -1, 3): hm.line((c[0] - 11, c[1] + y), (c[0] + 13, c[1] + y - 2), shade(hc, 0.6))
            hm.poly([(c[0] + 12, c[1] - 2), (c[0] + 22, c[1] - 14), (c[0] + 16, c[1] - 1)], cc); hm.poly([(c[0] + 6, c[1] - 7), (c[0] + 9, c[1] - 13), (c[0] + 10, c[1] - 7)], cc)
            hm.px((c[0] + 8, c[1] - 3), (30, 30, 30, 255))
        elif ht == "beetle":    # 甲虫：つやのある殻の兜、前へ大きく伸びるはさみの角
            hm.ell((c[0], c[1] - 3), 11, 9, hc); hm.ell((c[0] - 2, c[1] - 6), 6, 3, shade(hc, 1.5))
            hm.line((c[0] + 8, c[1] - 6), (c[0] + 18, c[1] - 16), cc, 3); hm.line((c[0] + 18, c[1] - 16), (c[0] + 24, c[1] - 13), cc, 2); hm.line((c[0] + 13, c[1] - 11), (c[0] + 16, c[1] - 8), cc, 2)
            hm.line((c[0] + 8, c[1] + 1), (c[0] + 18, c[1] - 2), cc, 3); hm.line((c[0] + 18, c[1] - 2), (c[0] + 22, c[1] + 2), cc, 2)
        elif ht == "rabbit":    # 跳ね兎：長い垂れ耳のふわふわ頭巾（可愛い）
            hm.circ((c[0], c[1] - 1), 11, hc)
            for x0, lean in ((-6, -6), (1, 2)): hm.poly([(c[0] + x0, c[1] - 8), (c[0] + x0 + lean - 2, c[1] - 28), (c[0] + x0 + lean + 3, c[1] - 29), (c[0] + x0 + 5, c[1] - 8)], hc); hm.line((c[0] + x0 + 2, c[1] - 10), (c[0] + x0 + lean + 1, c[1] - 25), g.get("inner", (250, 180, 190, 255)), 2)
            hm.poly([(c[0] + 2, c[1] - 4), (c[0] + 10, c[1] - 4), (c[0] + 9, c[1] + 5), (c[0] + 3, c[1] + 6)], (250, 238, 226, 255)); hm.px((c[0] + 7, c[1] - 1), (40, 30, 30, 255))
        elif ht == "frog":      # 大蛙：平たく横に広い頭、てっぺんに飛び出した目
            hm.poly([(c[0] - 11, c[1] + 5), (c[0] - 12, c[1] - 4), (c[0] - 4, c[1] - 8), (c[0] + 10, c[1] - 6), (c[0] + 17, c[1] - 1), (c[0] + 15, c[1] + 4), (c[0] + 2, c[1] + 6)], hc)
            for x0 in (-4, 6): hm.circ((c[0] + x0, c[1] - 9), 4, hc); hm.circ((c[0] + x0, c[1] - 10), 2.5, (250, 230, 90, 255)); hm.line((c[0] + x0, c[1] - 11), (c[0] + x0, c[1] - 9), (20, 20, 20, 255))
            hm.line((c[0] + 3, c[1] + 2), (c[0] + 16, c[1] + 1), shade(hc, 0.55)); hm.poly([(c[0] - 6, c[1] - 2), (c[0] + 8, c[1] - 3), (c[0] + 6, c[1] + 2), (c[0] - 6, c[1] + 2)], g.get("belly", shade(hc, 1.4)))
        elif ht == "insect":    # 毒虫：大きな複眼の面、2本の触角、とげ
            hm.ell((c[0], c[1] - 2), 11, 10, hc)
            hm.ell((c[0] + 7, c[1] - 3), 4, 5, g.get("eye", (220, 60, 160, 255))); hm.px((c[0] + 8, c[1] - 5), (255, 220, 240, 255))
            hm.line((c[0] + 2, c[1] - 11), (c[0] + 10, c[1] - 24), cc, 1); hm.line((c[0] - 2, c[1] - 11), (c[0] + 2, c[1] - 25), cc, 1)
            for x in (-8, -4, 0): hm.poly([(c[0] + x, c[1] - 10), (c[0] + x + 1, c[1] - 15), (c[0] + x + 3, c[1] - 10)], cc)
            hm.poly([(c[0] + 8, c[1] + 4), (c[0] + 14, c[1] + 8), (c[0] + 9, c[1] + 6)], cc)
        elif ht == "turtle":    # 亀：まるい甲羅の兜（六角の模様）と、くちばしの面頬
            hm.ell((c[0] - 1, c[1] - 5), 13, 9, hc)
            for p0 in ((-6, -7), (1, -9), (-2, -3), (5, -4)): hm.d.regular_polygon(((c[0] + p0[0], c[1] + p0[1]), 3), 6, fill=shade(hc, 1.25), outline=shade(hc, 0.6))
            hm.poly([(c[0] + 6, c[1] - 1), (c[0] + 15, c[1] + 1), (c[0] + 10, c[1] + 5)], g.get("beak", (200, 180, 120, 255)))
        elif ht == "eel":       # 雷鰻：つるっとした細長い頭、稲妻のとさか
            hm.poly([(c[0] - 10, c[1] + 5), (c[0] - 10, c[1] - 6), (c[0] - 1, c[1] - 10), (c[0] + 12, c[1] - 6), (c[0] + 20, c[1] - 1), (c[0] + 9, c[1] + 2), (c[0] + 2, c[1] + 6)], hc)
            hm.line((c[0] - 6, c[1] - 9), (c[0] - 2, c[1] - 16), cc, 2); hm.line((c[0] - 2, c[1] - 16), (c[0] - 5, c[1] - 18), cc, 2); hm.line((c[0] - 5, c[1] - 18), (c[0] + 1, c[1] - 26), cc, 2)
            hm.line((c[0] + 4, c[1] - 9), (c[0] + 8, c[1] - 15), cc, 2); hm.line((c[0] + 8, c[1] - 15), (c[0] + 6, c[1] - 17), cc, 2); hm.line((c[0] + 6, c[1] - 17), (c[0] + 11, c[1] - 22), cc, 2)
            hm.px((c[0] + 10, c[1] - 4), (255, 250, 120, 255))
        elif ht == "mole":      # 土竜：とがった鼻の帽子と、大きなゴーグル
            hm.ell((c[0], c[1] - 3), 11, 9, hc)
            hm.poly([(c[0] + 8, c[1] - 3), (c[0] + 19, c[1]), (c[0] + 8, c[1] + 3)], shade(hc, 1.2)); hm.circ((c[0] + 19, c[1]), 1.5, (240, 140, 150, 255))
            hm.circ((c[0] + 4, c[1] - 7), 4, (60, 50, 40, 255)); hm.circ((c[0] + 4, c[1] - 7), 2.5, g.get("lens", (120, 220, 240, 255)))
            hm.line((c[0] - 10, c[1] - 7), (c[0], c[1] - 7), (60, 50, 40, 255), 2)
            for p0 in ((-7, -11), (-3, -12)): hm.poly([(c[0] + p0[0], c[1] + p0[1]), (c[0] + p0[0] + 1, c[1] + p0[1] - 5), (c[0] + p0[0] + 3, c[1] + p0[1])], g.get("crystal", (170, 220, 250, 255)))
        elif ht == "centipede": # 百足：節のある細長い兜、左右に開く大あご、長い触角
            for i in range(4): hm.ell((c[0] - 6 + i * 4, c[1] - 3 - i), 6, 7 - i, shade(hc, 1.0 + (i % 2) * 0.2))
            hm.line((c[0] + 9, c[1] - 1), (c[0] + 17, c[1] + 2), cc, 2); hm.line((c[0] + 17, c[1] + 2), (c[0] + 14, c[1] + 5), cc, 2)
            hm.line((c[0] + 9, c[1] - 6), (c[0] + 17, c[1] - 9), cc, 2); hm.line((c[0] + 17, c[1] - 9), (c[0] + 15, c[1] - 5), cc, 2)
            hm.line((c[0] + 6, c[1] - 9), (c[0] + 16, c[1] - 26), cc, 1); hm.line((c[0] + 3, c[1] - 9), (c[0] + 6, c[1] - 28), cc, 1)
        elif ht == "lion":      # 熔鉄の獣：顔のまわりに、溶けた鉄のたてがみ
            for i in range(12):
                a = i * 0.52; r1, r2 = 9, 15 + (i % 2) * 3
                hm.line((c[0] + math.cos(a) * r1, c[1] - 2 + math.sin(a) * r1), (c[0] + math.cos(a) * r2, c[1] - 2 + math.sin(a) * r2), g.get("mane", (240, 120, 40, 255)), 3)
            hm.circ((c[0] + 1, c[1] - 2), 9, hc); hm.poly([(c[0] + 6, c[1] - 3), (c[0] + 14, c[1] - 1), (c[0] + 12, c[1] + 4), (c[0] + 5, c[1] + 4)], shade(hc, 1.2))
            hm.px((c[0] + 7, c[1] - 5), (255, 220, 80, 255)); hm.line((c[0] - 4, c[1] - 6), (c[0] + 2, c[1] + 2), (255, 150, 50, 255))
        elif ht == "cobra":     # 紅蓮蛇：頭の後ろに大きく広がるコブラのえり
            hm.poly([(c[0] - 4, c[1] - 14), (c[0] - 16, c[1] - 6), (c[0] - 17, c[1] + 6), (c[0] - 8, c[1] + 12), (c[0] - 2, c[1] + 6)], g.get("hood", shade(hc, 0.8)))
            for i in range(3): hm.line((c[0] - 14 + i * 3, c[1] - 4), (c[0] - 12 + i * 3, c[1] + 6), shade(hc, 1.3))
            hm.poly([(c[0] - 9, c[1] + 5), (c[0] - 9, c[1] - 6), (c[0] - 1, c[1] - 10), (c[0] + 10, c[1] - 6), (c[0] + 17, c[1] - 1), (c[0] + 8, c[1] + 3), (c[0] + 2, c[1] + 6)], hc)
            hm.px((c[0] + 9, c[1] - 4), (250, 220, 80, 255)); hm.line((c[0] + 16, c[1]), (c[0] + 21, c[1] + 2), (240, 60, 60, 255))
        elif ht == "deer":      # 氷冠の大鹿：鹿の頭をかたどった細長い兜、青く光る目、大きく枝分かれした氷の角
            hm.poly([(c[0] - 9, c[1] + 6), (c[0] - 10, c[1] - 5), (c[0] - 3, c[1] - 10), (c[0] + 7, c[1] - 8), (c[0] + 19, c[1] - 1), (c[0] + 20, c[1] + 2), (c[0] + 9, c[1] + 3), (c[0] + 3, c[1] + 7)], hc)
            hm.poly([(c[0] - 2, c[1] - 10), (c[0] + 7, c[1] - 8), (c[0] + 18, c[1] - 2), (c[0] + 6, c[1] - 4)], shade(hc, 1.3))
            hm.poly([(c[0] - 8, c[1] - 7), (c[0] - 15, c[1] - 11), (c[0] - 9, c[1] - 3)], hc)                                   # 耳
            hm.line((c[0] + 7, c[1] - 5), (c[0] + 10, c[1] - 5), g.get("eye", (140, 230, 255, 255)), 1); hm.px((c[0] + 8, c[1] - 6), (255, 255, 255, 255))   # 光る目
            hm.line((c[0] + 2, c[1] + 1), (c[0] + 18, c[1] + 1), shade(hc, 0.6))                                               # 口の線
            ice = cc; hi = (240, 252, 255, 255)
            for sx, base in ((1, (c[0] + 2, c[1] - 9)), (-1, (c[0] - 4, c[1] - 10))):                                         # 左右に大きく広がる角（奥は少し暗く）
                col = ice if sx > 0 else shade(ice, 0.78)
                m1 = (base[0] + 5 * sx, base[1] - 7); m2 = (m1[0] + 5 * sx, m1[1] - 7); top = (m2[0] + 3 * sx, m2[1] - 7)
                hm.line(base, m1, col, 3); hm.line(m1, m2, col, 2); hm.line(m2, top, col, 2)
                hm.line(m1, (m1[0] - 2 * sx, m1[1] - 8), col, 2); hm.line((m1[0] - 2 * sx, m1[1] - 8), (m1[0] - 1 * sx, m1[1] - 13), col, 1)   # 上へのびる枝
                hm.line(m2, (m2[0] + 8 * sx, m2[1] - 1), col, 2); hm.line((m2[0] + 8 * sx, m2[1] - 1), (m2[0] + 11 * sx, m2[1] - 4), col, 1)   # 外へのびる枝
                hm.line(m2, (m2[0] - 1 * sx, m2[1] - 9), col, 1)
                for p in (top, (m1[0] - 1 * sx, m1[1] - 13), (m2[0] + 11 * sx, m2[1] - 4)): hm.px(p, hi)
        elif ht == "wyvern":    # 永冬竜：細い竜の頭、頭の横に広がる翼のようなひれ
            hm.poly([(c[0] - 9, c[1] + 5), (c[0] - 9, c[1] - 6), (c[0] - 1, c[1] - 10), (c[0] + 10, c[1] - 6), (c[0] + 18, c[1] - 2), (c[0] + 9, c[1] + 2), (c[0] + 2, c[1] + 6)], hc)
            hm.poly([(c[0] - 6, c[1] - 6), (c[0] - 22, c[1] - 16), (c[0] - 18, c[1] - 8), (c[0] - 24, c[1] - 4), (c[0] - 8, c[1] - 1)], cc)
            for e in ((-22, -16), (-24, -4)): hm.line((c[0] - 6, c[1] - 4), (c[0] + e[0], c[1] + e[1]), shade(cc, 0.6))
            hm.line((c[0] - 2, c[1] - 9), (c[0] - 8, c[1] - 18), cc, 2); hm.px((c[0] + 9, c[1] - 4), (150, 230, 255, 255))
        elif ht == "headless":  # 首狩り騎士：首から上がなく、高いえりから青い魂の炎が燃え上がる（炎の中に目の穴）
            hm.poly([(c[0] - 10, c[1] + 12), (c[0] - 11, c[1] + 2), (c[0] - 6, c[1] - 1), (c[0] + 7, c[1] - 1), (c[0] + 11, c[1] + 2), (c[0] + 10, c[1] + 12)], hc)   # 高いえり
            hm.line((c[0] - 9, c[1] + 2), (c[0] + 9, c[1] + 2), shade(hc, 1.4)); hm.line((c[0] - 10, c[1] + 6), (c[0] + 10, c[1] + 6), shade(hc, 0.6))
            fl = (70, 140, 240, 255); fl2 = (170, 225, 255, 255); fl3 = (240, 252, 255, 255)
            for i in range(7):   # 後ろへなびく、ゆらめく炎
                x = c[0] - 8 + i * 2.6; hgt = 10 + (3 - abs(i - 3)) * 4 + math.sin(t * 7 + i * 1.7) * 2.5; lean = -5 - (3 - abs(i - 3))
                hm.poly([(x - 2, c[1] + 1), (x + lean + math.sin(t * 5 + i), c[1] + 1 - hgt), (x + 2, c[1] + 1)], fl)
            hm.poly([(c[0] - 4, c[1] + 1), (c[0] - 6, c[1] - 14), (c[0] + 3, c[1] - 9), (c[0] + 5, c[1] + 1)], fl2)
            hm.poly([(c[0] - 2, c[1] + 1), (c[0] - 2, c[1] - 7), (c[0] + 3, c[1] - 3), (c[0] + 3, c[1] + 1)], fl3)
            hm.px((c[0] + 1, c[1] - 6), (20, 40, 90, 255)); hm.px((c[0] + 4, c[1] - 6), (20, 40, 90, 255))                      # 炎の中の目
        elif ht == "spider":    # 冥府蜘蛛：たくさんの赤い目と、頭から生える足のとげ
            hm.ell((c[0], c[1] - 2), 11, 10, hc)
            for p0 in ((5, -6), (9, -5), (6, -2), (10, -1), (3, -9), (8, -9)): hm.px((c[0] + p0[0], c[1] + p0[1]), (240, 40, 40, 255))
            for sx, ang in ((1, -0.9), (1, -1.4), (-1, -0.9), (-1, -1.4)):
                b0 = (c[0] + 4 * sx, c[1] - 9); b1 = (b0[0] + math.cos(ang) * 8 * sx, b0[1] + math.sin(ang) * 8); hm.line(b0, b1, cc, 2); hm.line(b1, (b1[0] + 4 * sx, b1[1] + 5), cc, 1)
            hm.poly([(c[0] + 8, c[1] + 4), (c[0] + 12, c[1] + 8), (c[0] + 9, c[1] + 7)], cc); hm.poly([(c[0] + 4, c[1] + 5), (c[0] + 6, c[1] + 9), (c[0] + 7, c[1] + 5)], cc)
        elif ht == "kabuto":
            hm.poly([(c[0] - 10, c[1] + 2), (c[0] - 10, c[1] - 5), (c[0] - 5, c[1] - 11), (c[0] + 5, c[1] - 11), (c[0] + 10, c[1] - 5), (c[0] + 10, c[1] - 2), (c[0] - 10, c[1] - 2)], hc)
            hm.poly([(c[0] - 4, c[1] - 11), (c[0] + 5, c[1] - 11), (c[0] + 9, c[1] - 6), (c[0] + 1, c[1] - 6)], shade(hc, 1.35))
            hm.line((c[0] - 10, c[1] - 3), (c[0] + 10, c[1] - 3), shade(hc, 0.55), 2)
            for i in range(3): hm.line((c[0] - 11, c[1] + i * 2), (c[0] - 3, c[1] + i * 2 + 1), shade(hc, 0.7 if i % 2 else 1.1))
        elif ht == "wizard":    # とんがり帽子
            hm.poly([(c[0] - 14, c[1] - 4), (c[0] + 15, c[1] - 5), (c[0] + 9, c[1] - 8), (c[0] - 8, c[1] - 7)], hc)
            hm.poly([(c[0] - 7, c[1] - 7), (c[0] + 8, c[1] - 8), (c[0] - 6, c[1] - 30), (c[0] - 14, c[1] - 26)], hc)
            hm.line((c[0] - 6, c[1] - 9), (c[0] + 6, c[1] - 10), g.get("band", shade(hc, 1.5)), 2)
            if "star" in g: hm.px((c[0] - 4, c[1] - 18), g["star"]); hm.px((c[0] - 3, c[1] - 17), g["star"])
        elif ht == "brim":      # つばの広い帽子
            hm.poly([(c[0] - 16, c[1] - 3), (c[0] + 17, c[1] - 4), (c[0] + 12, c[1] - 7), (c[0] - 12, c[1] - 6)], hc)
            hm.poly([(c[0] - 8, c[1] - 6), (c[0] + 8, c[1] - 7), (c[0] + 7, c[1] - 15), (c[0] - 7, c[1] - 15)], hc)
            hm.line((c[0] - 8, c[1] - 8), (c[0] + 8, c[1] - 9), g.get("band", shade(hc, 0.6)), 2)
            if "feather" in g: hm.line((c[0] - 6, c[1] - 9), (c[0] - 16, c[1] - 20), g["feather"], 3)
        elif ht == "hood":      # 布の頭巾（顔の前だけ開いている）
            hm.poly([(c[0] - 11, c[1] + 8), (c[0] - 11, c[1] - 4), (c[0] - 5, c[1] - 11), (c[0] + 6, c[1] - 11), (c[0] + 10, c[1] - 5), (c[0] + 4, c[1] - 3), (c[0] + 2, c[1] + 6), (c[0] - 4, c[1] + 10)], hc)
            hm.line((c[0] + 4, c[1] - 3), (c[0] + 2, c[1] + 6), shade(hc, 0.6), 2)
            if g.get("ears"):   # 猫や兎の耳
                e = g["ears"]
                if e == "cat":
                    for x0 in (-7, 2): hm.poly([(c[0] + x0, c[1] - 9), (c[0] + x0 + 3, c[1] - 17), (c[0] + x0 + 7, c[1] - 9)], hc); hm.px((c[0] + x0 + 3, c[1] - 12), g.get("inner", (240, 170, 180, 255)))
                elif e == "bunny":
                    for x0 in (-6, 1): hm.poly([(c[0] + x0, c[1] - 9), (c[0] + x0 - 3, c[1] - 26), (c[0] + x0 + 3, c[1] - 27), (c[0] + x0 + 4, c[1] - 9)], hc); hm.line((c[0] + x0 + 1, c[1] - 11), (c[0] + x0, c[1] - 23), g.get("inner", (240, 170, 180, 255)), 2)
        elif ht == "greathelm": # 騎士の兜（目のすきま）
            hm.poly([(c[0] - 10, c[1] + 8), (c[0] - 10, c[1] - 8), (c[0] - 6, c[1] - 12), (c[0] + 7, c[1] - 12), (c[0] + 11, c[1] - 7), (c[0] + 11, c[1] + 8)], hc)
            hm.poly([(c[0] + 1, c[1] - 12), (c[0] + 7, c[1] - 12), (c[0] + 11, c[1] - 7), (c[0] + 11, c[1] + 8), (c[0] + 6, c[1] + 8)], shade(hc, 1.3))
            hm.line((c[0] + 2, c[1] - 2), (c[0] + 11, c[1] - 2), (10, 8, 12, 255), 2)
            for y in (3, 6): hm.px((c[0] + 8, c[1] + y), (10, 8, 12, 255))
        elif ht == "bandana":   # 頭に巻いた布
            hm.poly([(c[0] - 9, c[1] - 1), (c[0] - 8, c[1] - 7), (c[0] - 2, c[1] - 10), (c[0] + 6, c[1] - 9), (c[0] + 9, c[1] - 4), (c[0] + 9, c[1] - 1)], hc)
            for i in range(3): hm.px((c[0] - 4 + i * 5, c[1] - 6), shade(hc, 1.6))
        elif ht == "mushroom":  # きのこの帽子
            hm.ell((c[0], c[1] - 9), 15, 9, hc); hm.poly([(c[0] - 15, c[1] - 8), (c[0] + 15, c[1] - 8), (c[0] + 12, c[1] - 3), (c[0] - 12, c[1] - 3)], shade(hc, 0.75))
            for p0 in ((-8, -12), (2, -15), (8, -9), (-2, -8)): hm.circ((c[0] + p0[0], c[1] + p0[1]), 2, g.get("dots", (250, 246, 236, 255)))
        elif ht == "viking":    # 角付きの丸兜
            hm.ell((c[0], c[1] - 4), 10, 9, hc); hm.poly([(c[0] - 11, c[1] - 1), (c[0] + 11, c[1] - 1), (c[0] + 11, c[1] + 2), (c[0] - 11, c[1] + 2)], shade(hc, 0.7))
            hm.line((c[0] + 2, c[1] - 1), (c[0] + 2, c[1] + 6), shade(hc, 1.3), 3)
        elif ht == "crown_only":
            pass
        elif ht == "ninja":     # 忍びの覆面（目だけ出る）
            hm.circ(c, 9, hc); hm.line((c[0] + 1, c[1] - 1), (c[0] + 9, c[1] - 1), g.get("eye", (240, 230, 220, 255)), 2)
        cc = g.get("horn", (220, 180, 60, 255)); cr = None if g.get("hat") in ("bull", "wolf", "sea", "ape", "dragon", "hydra", "stone", "oni", "boar", "rhino", "beetle", "rabbit", "frog", "insect", "turtle", "eel", "mole", "centipede", "lion", "cobra", "deer", "wyvern", "headless", "spider") else g.get("crest", "horn" if "horn" in g else None)
        if cr == "horn":
            for sx in (1, -1):
                p0 = (c[0] + 3 * sx, c[1] - 10); hm.line(p0, (p0[0] + 7 * sx, p0[1] - 6), cc, 3); hm.line((p0[0] + 7 * sx, p0[1] - 6), (p0[0] + 5 * sx, p0[1] - 14), cc, 2)
        elif cr == "crescent":
            hm.d.arc([c[0] - 9, c[1] - 30, c[0] + 11, c[1] - 6], 20, 160, fill=cc, width=3)
        elif cr == "ears":
            for x0 in (-6, 4):
                hm.poly([(c[0] + x0, c[1] - 10), (c[0] + x0 + 3, c[1] - 19), (c[0] + x0 + 6, c[1] - 10)], hc); hm.line((c[0] + x0 + 2, c[1] - 11), (c[0] + x0 + 3, c[1] - 16), shade(hc, 1.4))
        elif cr == "fin":
            hm.poly([(c[0] - 6, c[1] - 10), (c[0] - 2, c[1] - 22), (c[0] + 4, c[1] - 24), (c[0] + 2, c[1] - 10)], cc); hm.line((c[0] - 2, c[1] - 11), (c[0] + 1, c[1] - 22), shade(cc, 1.4))
            hm.poly([(c[0] + 6, c[1] - 6), (c[0] + 14, c[1] - 12), (c[0] + 9, c[1] - 3)], cc)
        elif cr == "crown":
            hm.poly([(c[0] - 8, c[1] - 9), (c[0] - 8, c[1] - 17), (c[0] - 4, c[1] - 13), (c[0], c[1] - 19), (c[0] + 4, c[1] - 13), (c[0] + 8, c[1] - 17), (c[0] + 8, c[1] - 9)], cc)
            for x in (-8, 0, 8): hm.px((c[0] + x, c[1] - (19 if x == 0 else 17)), g.get("gem", (160, 80, 220, 255)))
        elif cr == "flame":
            for i, x in enumerate((-6, -1, 4)):
                hh = 12 + (i % 2) * 5; hm.poly([(c[0] + x - 3, c[1] - 10), (c[0] + x + 1, c[1] - 10 - hh), (c[0] + x + 4, c[1] - 10)], cc); hm.line((c[0] + x, c[1] - 11), (c[0] + x + 1, c[1] - 6 - hh), (255, 220, 90, 255))
        elif cr == "tri":
            for x in (-6, 0, 6): hm.line((c[0] + x, c[1] - 10), (c[0] + x + 2, c[1] - 17), cc, 2)
        elif cr == "plume":
            hm.line((c[0] - 2, c[1] - 11), (c[0] - 12, c[1] - 24), cc, 3); hm.line((c[0] - 12, c[1] - 24), (c[0] - 20, c[1] - 26), cc, 2)
        elif cr == "antlers":
            for sx in (1, -1):
                p0 = (c[0] + 3 * sx, c[1] - 10); p1 = (p0[0] + 8 * sx, p0[1] - 10); hm.line(p0, p1, cc, 2); hm.line((p0[0] + 4 * sx, p0[1] - 5), (p0[0] + 8 * sx, p0[1] - 3), cc, 2); hm.line(p1, (p1[0] + 3 * sx, p1[1] - 4), cc, 1)
        if "mask" in g: hm.poly([(c[0] + 2, c[1]), (c[0] + 10, c[1]), (c[0] + 9, c[1] + 6), (c[0] + 3, c[1] + 7)], g["mask"])
        L.append(hm.done())
    # 前の腕・肩
    a = Layer(); a.stick([J["shF"], J["elF"], J["haF"]], INK, 3); a.circ(J["haF"], 2.5, INK)
    if "spikes" in g:
        s0 = J["shF"]
        for dx in (-3, 1, 5): a.poly([(s0[0] + dx - 1, s0[1] - 3), (s0[0] + dx + 1, s0[1] - 10), (s0[0] + dx + 3, s0[1] - 3)], g["spikes"])
    if "bigpad" in g:   # 大きな肩当て（角・ひれ・爪・甲羅）
        s0 = J["shF"]; pc = g["bigpad"]; kind = g.get("pad", "plain")
        a.poly([(s0[0] - 7, s0[1] - 4), (s0[0] + 6, s0[1] - 6), (s0[0] + 9, s0[1] + 5), (s0[0] - 6, s0[1] + 8)], pc)
        a.line((s0[0] - 6, s0[1] - 3), (s0[0] + 6, s0[1] - 5), shade(pc, 1.4)); a.line((s0[0] - 6, s0[1] + 3), (s0[0] + 8, s0[1] + 1), shade(pc, 0.6))
        pk = g.get("padc", (240, 230, 210, 255))
        if kind == "horn":  a.line((s0[0] + 3, s0[1] - 5), (s0[0] + 9, s0[1] - 13), pk, 3); a.line((s0[0] + 9, s0[1] - 13), (s0[0] + 7, s0[1] - 17), pk, 2)
        if kind == "fin":   a.poly([(s0[0] - 4, s0[1] - 5), (s0[0] - 9, s0[1] - 16), (s0[0] + 3, s0[1] - 6)], pk)
        if kind == "claw":
            for dx in (-4, 0, 4): a.poly([(s0[0] + dx - 1, s0[1] - 5), (s0[0] + dx + 3, s0[1] - 11), (s0[0] + dx + 2, s0[1] - 5)], pk)
        if kind == "shell": a.ell((s0[0] + 1, s0[1] - 1), 8, 6, pc); a.line((s0[0] - 6, s0[1] - 1), (s0[0] + 8, s0[1] - 1), shade(pc, 0.6)); a.line((s0[0] + 1, s0[1] - 6), (s0[0] + 1, s0[1] + 4), shade(pc, 0.6))
        if kind == "fur":
            for dx in range(-7, 9, 2): a.line((s0[0] + dx, s0[1] - 4), (s0[0] + dx - 1, s0[1] - 9), pk, 2)
    if "claws" in g:    # 爪の手甲：手の先に3本の爪
        hx2, hy2 = J["haF"]
        for dy in (-3, 0, 3): a.line((hx2 + 1, hy2 + dy), (hx2 + 6, hy2 + dy - 2), g["claws"], 1)
    if "shoulder" in g:
        s0 = J["shF"]; sc = g["shoulder"]; a.poly([(s0[0] - 5, s0[1] - 4), (s0[0] + 5, s0[1] - 4), (s0[0] + 6, s0[1] + 4), (s0[0] - 4, s0[1] + 5)], sc); a.line((s0[0] - 4, s0[1] - 3), (s0[0] + 4, s0[1] - 3), shade(sc, 1.4))
    if "arms" in g: m = lerp(J["elF"], J["haF"], 0.5); a.circ(m, 2.5, g["arms"])
    arm = a.done()
    # 武器（長め）
    # 武器（ボスの素材で作った見た目）。g["w"] に、刃・鍔・柄・飾りの種類と色
    wl = Layer(); hx, hy = J["haF"]; extra = []; W_ = g.get("w", {})
    blade = W_.get("blade", (196, 204, 220, 255)); edge = W_.get("edge", (252, 252, 255, 255)); back = W_.get("back", (130, 136, 150, 255))
    grip = W_.get("grip", (26, 22, 28, 255)); wrap = W_.get("wrap", (230, 226, 214, 255)); guard = W_.get("guard", (214, 176, 66, 255)); deco = W_.get("deco", "none")
    dc = W_.get("dc", guard)
    if weapon == "katana":
        ang = J.get("sword", -0.7); ca, sa = math.cos(ang), math.sin(ang)
        nx_, ny_ = -sa, ca
        if ny_ > 0: nx_, ny_ = -nx_, -ny_
        wl.line((hx - ca * 9, hy - sa * 9), (hx + ca * 3, hy + sa * 3), grip, 3)
        for i in (-7, -4, -1, 2): wl.px((hx + ca * i, hy + sa * i), wrap)
        wl.px((hx - ca * 10, hy - sa * 10), guard)
        Lb = W_.get("len", 52); up, dn = [], []
        for i in range(0, 9):
            u = i / 10; d = 6 + Lb * u; bow = W_.get("curve", 3.0) * u * u; w = W_.get("wid", 1.3) - 0.6 * u
            cx_, cy_ = hx + ca * d + nx_ * bow, hy + sa * d + ny_ * bow
            up.append((cx_ + nx_ * w, cy_ + ny_ * w)); dn.append((cx_ - nx_ * w, cy_ - ny_ * w))
        tip = (hx + ca * (6 + Lb) + nx_ * (W_.get("curve", 3.0) + 1.5), hy + sa * (6 + Lb) + ny_ * (W_.get("curve", 3.0) + 1.5))
        wl.poly(up + [tip] + dn[::-1], blade); wl.line(up[1], up[-1], back); wl.line(dn[1], tip, edge)
        # 刃の飾り
        if deco == "serrate":   # のこぎり刃（背にぎざぎざ）
            for p in up[2:-1:2]: wl.poly([p, (p[0] + nx_ * 3 + ca * 1.5, p[1] + ny_ * 3 + sa * 1.5), (p[0] + ca * 3, p[1] + sa * 3)], back)
        elif deco == "flame":   # 刃にゆらめく炎
            for i, p in enumerate(up[2:-1]): wl.line(p, (p[0] + nx_ * (2 + i % 3), p[1] + ny_ * (2 + i % 3)), dc, 1)
        elif deco == "crystal": # 刃から結晶がのびる
            for p in up[3:-1:2]: wl.poly([p, (p[0] + nx_ * 5 + ca, p[1] + ny_ * 5 + sa), (p[0] + ca * 3, p[1] + sa * 3)], dc)
        elif deco == "spark":   # 稲妻の筋
            for i in range(1, len(dn) - 1, 2): wl.px(lerp(up[i], dn[i], 0.5), dc)
        elif deco == "fang":    # 背に牙が並ぶ
            for p in up[2:-1:2]: wl.poly([p, (p[0] + nx_ * 4, p[1] + ny_ * 4), (p[0] + ca * 2, p[1] + sa * 2)], dc)
        elif deco == "fur":     # 鍔元に毛皮
            for k in range(-3, 4, 2): wl.line((hx + ca * 4 - sa * k, hy + sa * 4 + ca * k), (hx - ca * 1 - sa * k * 1.3, hy - sa * 1 + ca * k * 1.3), dc, 2)
        # 鍔（形もボスごと）
        gx, gy = hx + ca * 4, hy + sa * 4; gs = W_.get("gshape", "plate")
        if gs == "horn":
            for sx in (1, -1): wl.line((gx, gy), (gx + nx_ * 6 * sx - ca * 2, gy + ny_ * 6 * sx - sa * 2), guard, 2); wl.line((gx + nx_ * 6 * sx - ca * 2, gy + ny_ * 6 * sx - sa * 2), (gx + nx_ * 7 * sx + ca * 2, gy + ny_ * 7 * sx + sa * 2), guard, 1)
        elif gs == "wing":
            for sx in (1, -1): wl.poly([(gx, gy), (gx + nx_ * 7 * sx - ca * 4, gy + ny_ * 7 * sx - sa * 4), (gx + nx_ * 3 * sx + ca * 1, gy + ny_ * 3 * sx + sa * 1)], guard)
        elif gs == "ring":
            wl.circ((gx, gy), 3.5, guard); wl.circ((gx, gy), 1.5, grip)
        elif gs == "skull":
            wl.circ((gx, gy), 3, guard); wl.px((gx + nx_, gy + ny_), (20, 20, 20, 255)); wl.px((gx - nx_, gy - ny_), (20, 20, 20, 255))
        else:
            wl.poly([(gx - sa * 4.5 - ca * 1, gy + ca * 4.5 - sa * 1), (gx - sa * 4.5 + ca * 1.5, gy + ca * 4.5 + sa * 1.5), (gx + sa * 4.5 + ca * 1.5, gy - ca * 4.5 + sa * 1.5), (gx + sa * 4.5 - ca * 1, gy - ca * 4.5 - sa * 1)], guard)
            wl.px((gx, gy), shade(guard, 0.5))
        if J.get("arc"):
            fx = Layer(); fx.d.arc([hx - 42, hy - 48, hx + 38, hy + 32], -75, 45, fill=W_.get("arc", (255, 255, 255, 230)), width=4); extra.append(fx.fill)
    elif weapon == "spear":
        ang = J.get("spear", -0.08); ca, sa = math.cos(ang), math.sin(ang)
        shaft = W_.get("shaft", (110, 74, 44, 255))
        wl.line((hx - ca * 66, hy - sa * 66), (hx + ca * 48, hy + sa * 48), shaft, 3)
        for k in (-40, -20): wl.px((hx + ca * k, hy + sa * k), wrap)
        tx, ty = hx + ca * 48, hy + sa * 48; hs = W_.get("spear", "leaf")
        P = lambda f, s2: (tx + ca * f - sa * s2, ty + sa * f + ca * s2)
        if hs == "trident":     # 三つ又
            for s2 in (-5, 0, 5): wl.line(P(0, s2), P(14 if s2 == 0 else 11, s2), blade, 2); wl.px(P(15 if s2 == 0 else 12, s2), edge)
            wl.line(P(0, -5), P(0, 5), blade, 2)
        elif hs == "horn":      # 角の穂先（曲がる）
            wl.poly([P(0, -4), P(8, -4), P(18, 2), P(6, 3), P(0, 3)], blade); wl.line(P(2, -3), P(16, 1), edge)
        elif hs == "crystal":   # 結晶の穂先
            wl.poly([P(0, -3), P(6, -6), P(20, 0), P(6, 6), P(0, 3)], blade); wl.line(P(4, 0), P(18, 0), edge)
        elif hs == "flame":     # 炎の穂先
            wl.poly([P(0, -3), P(10, -5), P(8, -1), P(20, 0), P(8, 1), P(10, 5), P(0, 3)], blade); wl.line(P(2, 0), P(18, 0), edge)
        elif hs == "fang":      # 牙をつないだ穂先
            for f in (0, 5, 10): wl.poly([P(f, -3), P(f + 7, 0), P(f, 3)], blade)
        else:
            wl.poly([P(0, -4), P(16, 0), P(0, 4)], blade); wl.line(P(1, 0), P(14, 0), edge)
        wl.line(P(0, -4), P(0, 4), guard, 2)
        if deco in ("fur", "flame", "spark", "crystal", "fang"): wl.line(P(-3, 0), P(-8, 4), dc, 2); wl.line(P(-3, 0), P(-7, -3), dc, 1)   # 穂先の下の房
    elif weapon == "bow":
        pull = J.get("pull", 0); limb = W_.get("limb", (110, 70, 36, 255))
        wl.d.arc([hx - 9, hy - 28, hx + 9, hy + 28], -82, 82, fill=limb, width=3); wl.line((hx + 1, hy - 3), (hx + 1, hy + 3), grip, 3)
        top, bot = (hx + 2, hy - 27), (hx + 2, hy + 27); tp = W_.get("tips", "none")
        for e, sy in ((top, -1), (bot, 1)):   # 弓の両端の飾り
            if tp == "horn": wl.line(e, (e[0] + 4, e[1] + sy * 5), dc, 2)
            elif tp == "fin": wl.poly([e, (e[0] + 6, e[1] + sy * 2), (e[0] + 1, e[1] + sy * 6)], dc)
            elif tp == "antler": wl.line(e, (e[0] + 4, e[1] - 4 if sy < 0 else e[1] + 4), dc, 1); wl.line(e, (e[0] - 3, e[1] - 4 if sy < 0 else e[1] + 4), dc, 1)
            elif tp == "flame": wl.poly([e, (e[0] + 2, e[1] + sy * -6), (e[0] + 4, e[1])], dc)
            elif tp == "gem": wl.circ(e, 2, dc)
            elif tp == "fang": wl.poly([e, (e[0] + 5, e[1] + sy * 1), (e[0] + 1, e[1] + sy * 4)], dc)
        if deco in ("spark", "flame", "crystal"): wl.px((hx + 6, hy - 12), dc); wl.px((hx + 6, hy + 12), dc)
        nock = J['haB'] if pull > 0 else (hx - 5, hy); sc_ = W_.get("string", (235, 235, 235, 255))
        wl.line(top, nock, sc_); wl.line(nock, bot, sc_)
        if J.get("arrow", True):
            ah = (nock[0] + 34, nock[1] + (hy - nock[1]) * 1.0); wl.line(nock, ah, W_.get("arrow", (150, 110, 60, 255)), 2)
            wl.poly([(ah[0], ah[1] - 2), (ah[0] + 6, ah[1]), (ah[0], ah[1] + 2)], blade)
            wl.line(nock, (nock[0] + 5, nock[1] - 3), W_.get("fletch", (220, 60, 50, 255))); wl.line(nock, (nock[0] + 5, nock[1] + 3), W_.get("fletch", (220, 60, 50, 255)))
    elif weapon == "shield":   # 横から見た大きな盾（ボスの色と飾り）
        x0, y0 = hx + 4, hy - 4; face = W_.get("face", (150, 104, 58, 255)); side = W_.get("side", (96, 64, 36, 255))
        wl.poly([(x0 - 3, y0 - 30), (x0 + 3, y0 - 28), (x0 + 3, y0 + 28), (x0 - 3, y0 + 30)], side)
        wl.poly([(x0 + 3, y0 - 28), (x0 + 7, y0 - 25), (x0 + 7, y0 + 25), (x0 + 3, y0 + 28)], face)
        for yy in (-18, 0, 18): wl.line((x0 - 3, y0 + yy), (x0 + 7, y0 + yy), W_.get("band", (70, 66, 70, 255)), 2)
        wl.line((x0 + 6, y0 - 24), (x0 + 6, y0 + 24), shade(face, 1.4))
        if deco == "horn": wl.line((x0 + 7, y0 - 4), (x0 + 15, y0 - 10), dc, 3)
        elif deco in ("fang", "serrate"):
            for yy in (-20, -8, 4, 16): wl.poly([(x0 + 7, y0 + yy), (x0 + 12, y0 + yy + 2), (x0 + 7, y0 + yy + 4)], dc)
        elif deco in ("crystal", "spark", "flame"): wl.poly([(x0 + 7, y0 - 6), (x0 + 13, y0), (x0 + 7, y0 + 6)], dc)
    if weapon == "shield": L.append(arm); L.append(wl.done())
    else: L.append(wl.done()); L.append(arm)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for x in L + extra: out.alpha_composite(x)
    return out

def arrow_img():
    l = Layer(); l.line((2, 6), (28, 6), (150, 110, 60, 255), 2); l.poly([(28, 4), (35, 6), (28, 8)], (210, 218, 230, 255))
    l.line((2, 6), (7, 3), (220, 60, 50, 255)); l.line((2, 6), (7, 9), (220, 60, 50, 255)); return l.done().crop((0, 0, 38, 12))

BOUKAKU = dict(feet=(96, 44, 34, 255), head=(116, 44, 34, 255), horn=(240, 230, 200, 255), mask=(150, 34, 32, 255), tassel=(210, 40, 40, 255), body=(140, 60, 42, 255), trim=(240, 226, 190, 255),
               arms=(110, 56, 40, 255), shoulder=(132, 56, 40, 255), waist=(122, 54, 38, 255), legs=(110, 56, 40, 255))

SETS = {
 "暴角": BOUKAKU,
 "古狼": dict(head=(120, 124, 132, 255), crest="ears", mask=(60, 62, 70, 255), tassel=(90, 110, 160, 255), body=(70, 74, 86, 255), pattern="fur", furc=(196, 198, 206, 255),
            shoulder=(150, 152, 160, 255), waist=(64, 68, 80, 255), legs=(84, 88, 100, 255), feet=(60, 62, 72, 255), arms=(150, 152, 160, 255)),
 "多頭竜": dict(head=(96, 54, 120, 255), crest="tri", horn=(120, 190, 90, 255), mask=(60, 110, 60, 255), tassel=(120, 190, 90, 255), body=(100, 60, 126, 255), pattern="scale",
            shoulder=(70, 130, 70, 255), waist=(84, 50, 106, 255), legs=(70, 120, 66, 255), feet=(60, 40, 76, 255), arms=(70, 130, 70, 255)),
 "蒼海竜": dict(head=(40, 96, 170, 255), crest="fin", horn=(150, 210, 240, 255), mask=(30, 70, 130, 255), tassel=(220, 240, 250, 255), body=(46, 110, 186, 255), pattern="scale",
            shoulder=(150, 210, 240, 255), waist=(36, 86, 150, 255), legs=(50, 120, 190, 255), feet=(30, 70, 120, 255), arms=(150, 210, 240, 255)),
 "王": dict(head=(200, 160, 50, 255), crest="crown", horn=(240, 200, 70, 255), gem=(170, 90, 230, 255), mask=(160, 120, 40, 255), tassel=(130, 70, 180, 255), body=(210, 170, 60, 255), pattern="plate",
            shoulder=(230, 190, 70, 255), waist=(120, 66, 160, 255), legs=(200, 160, 50, 255), feet=(150, 110, 40, 255), arms=(230, 190, 70, 255)),
 "炎獄竜": dict(head=(40, 34, 40, 255), crest="flame", horn=(230, 70, 40, 255), mask=(170, 30, 24, 255), tassel=(240, 90, 40, 255), body=(46, 38, 44, 255), pattern="scale", gem=(240, 90, 40, 255),
            shoulder=(200, 50, 36, 255), waist=(60, 44, 48, 255), legs=(56, 44, 50, 255), feet=(36, 30, 36, 255), arms=(200, 50, 36, 255)),
 "剛猿": dict(head=(226, 232, 240, 255), crest="ears", mask=(150, 190, 220, 255), tassel=(150, 200, 230, 255), body=(210, 218, 228, 255), pattern="fur", furc=(250, 252, 255, 255),
            shoulder=(160, 200, 226, 255), waist=(190, 200, 214, 255), legs=(150, 190, 220, 255), feet=(120, 150, 180, 255), arms=(240, 244, 250, 255)),
 "怨霊武者": dict(head=(30, 28, 36, 255), crest="crescent", horn=(220, 180, 60, 255), mask=(150, 30, 40, 255), tassel=(130, 60, 170, 255), body=(34, 30, 40, 255), pattern="plate", trim=(150, 80, 200, 255),
            shoulder=(44, 38, 52, 255), waist=(40, 34, 48, 255), legs=(44, 38, 52, 255), feet=(30, 28, 36, 255), arms=(120, 60, 160, 255)),
}
