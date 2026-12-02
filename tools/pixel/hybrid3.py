# ChatGPTに描いてもらった部品（透過PNG 1枚）を切り分けて、ドット絵の骨に貼る
import sys
from PIL import Image
import numpy as np
from pix4 import pose, draw, Layer, INK, shade, lerp, W, H
from hybrid import place, darken, S, up, X

SHEET = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\maild\Documents\dokadon\tools\pixel\parts_in\bull\gpt_puppet1.png"
SRC = Image.open(SHEET).convert("RGBA")
# 部品：(切り出す範囲, 骨に合わせる2点[切り出し前の座標])
BOX = {
 "helm":   (91, 1, 517, 420),
 "chest":  (587, 4, 934, 454),
 "pad":    (1058, 51, 1421, 371),
 "thigh":  (47, 456, 306, 985),
 "greave": (347, 456, 560, 1011),
 "waist":  (615, 505, 957, 998),
 "shield": (1099, 379, 1475, 1016),
}
PART = {}
for k, b in BOX.items():
    m = Image.new("RGBA", SRC.size, (0, 0, 0, 0)); m.paste(SRC.crop(b), b[:2]); PART[k] = m   # 元の座標のまま、他の部品は消す
# 胴の袖ぐり（黒い穴）は革の色でふさぐ（肩当てがかぶさる所）
_c = np.array(PART["chest"]); _r = _c[60:225, 630:745]; _m = (_r[..., :3].astype(int).sum(axis=2) < 110) & (_r[..., 3] > 0)
_r[_m] = (96, 46, 36, 255); _c[60:225, 630:745] = _r; PART["chest"] = Image.fromarray(_c, "RGBA")
DARK = {k: darken(v, 0.62) for k, v in PART.items()}
LEATHER = (66, 36, 30, 255)

def frame(J, weapon):
    base = draw(J, {"nohead": True}, "none"); full = draw(J, {"nohead": True}, weapon)
    a, b = np.array(base), np.array(full); diff = np.any(a != b, axis=2)
    wl = np.zeros_like(b); wl[diff] = b[diff]; wl = Image.fromarray(wl, "RGBA")
    cv = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    ab = Layer(); ab.stick([J["shB"], J["elB"], J["haB"]], shade(INK, 1.7), 3); ab.circ(J["haB"], 2, shade(INK, 1.7)); ab.stick([J["shB"], J["elB"], lerp(J["elB"], J["haB"], 0.8)], shade((110, 50, 38, 255), 0.62), 4); cv.alpha_composite(up(ab.done()))
    hp = J["hip"]
    for kn, ft, dark in ((J["knB"], J["ftB"], True), (J["knF"], J["ftF"], False)):
        P = DARK if dark else PART; k = 0.62 if dark else 1
        l = Layer(); l.stick([hp, kn], shade(LEATHER, k), 7); l.stick([hp, kn, ft], shade(INK, 1.7) if dark else INK, 4)
        fx, fy = ft; l.poly([(fx - 3, fy - 5), (fx + 2, fy - 5), (fx + 7, fy - 1), (fx + 7, fy + 1), (fx - 4, fy + 1)], shade((70, 42, 30, 255), k))
        cv.alpha_composite(up(l.done()))
        place(cv, P["greave"], (450, 660), (450, 1000), X(kn), X(lerp(kn, ft, 0.95)), 1.0)
        place(cv, P["thigh"], (170, 470), (170, 975), X(lerp(hp, kn, -0.1)), X(lerp(hp, kn, 1.0)), 0.9)
    bd = Layer(); bd.stick([J["neck"], hp], INK, 7); bd.circ(J["head"], 8, INK); cv.alpha_composite(up(bd.done()))
    mk = lerp(J["knF"], J["knB"], 0.5)
    place(cv, PART["waist"], (790, 520), (790, 990), X((hp[0], hp[1] - 6)), X(lerp(hp, mk, 0.6)), 0.75)
    n = J["neck"]
    place(cv, PART["chest"], (770, 15), (770, 440), X(lerp(n, hp, -0.12)), X(lerp(n, hp, 0.98)), 0.8)
    hc = J["head"]
    place(cv, PART["helm"], (290, 190), (290, 310), X(hc), X((hc[0], hc[1] + 9)), 1.0)
    if weapon != "shield": cv.alpha_composite(up(wl))
    af = Layer(); af.stick([J["shF"], J["elF"], J["haF"]], INK, 3); af.circ(J["haF"], 2.5, INK); af.stick([J["shF"], J["elF"]], LEATHER, 4); af.stick([lerp(J["elF"], J["haF"], 0.05), lerp(J["elF"], J["haF"], 0.8)], (110, 50, 38, 255), 4); af.px(lerp(J["elF"], J["haF"], 0.4), (230, 214, 180, 255)); cv.alpha_composite(up(af.done()))   # 籠手
    sh, el = J["shF"], J["elF"]
    place(cv, PART["pad"], (1250, 70), (1250, 360), X(lerp(sh, el, -0.45)), X(lerp(sh, el, 0.75)), 1.0)
    if weapon == "shield":
        hx, hy = J["haF"]
        place(cv, PART["shield"], (1287, 385), (1287, 1005), X((hx + 6, hy - 30)), X((hx + 6, hy + 30)), 0.5)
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
    sheet_and_gif("hybrid_bull_gpt2")
