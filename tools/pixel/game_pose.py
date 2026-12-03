# ゲームの drawPuppet（index.html）と同じ組み方で、書き出した部品の絵（img/puppet）と PUPPET の値から立ち姿を描く
import json, math, re
from PIL import Image
import numpy as np
ROOT = r"C:/Users/maild/Documents/dokadon/"
PX = 4

def load_html():
    s = open(ROOT + "index.html", encoding="utf-8").read()
    pup = json.loads(re.search(r"const PUPPET=(\{.*?\});\n", s).group(1))
    arm = re.search(r"PUP_ARM=\{uarm:\[([\d.]+),([\d.]+)\],farm:\[([\d.]+),([\d.]+)\]\}", s)
    ARM = {"uarm": (float(arm[1]), float(arm[2])), "farm": (float(arm[3]), float(arm[4]))}
    return pup, ARM

_IM = {}
def img(sid, k, dark=False):
    key = (sid, k, dark)
    if key not in _IM:
        im = Image.open(f"{ROOT}img/puppet/{sid}_{k}.png").convert("RGBA")
        if dark:
            a = np.array(im).astype(float); a[..., :3] *= 0.6; im = Image.fromarray(a.astype(np.uint8), "RGBA")
        _IM[key] = im
    return _IM[key]

def render(pick, pup, ARM, scale=3.0, size=(150, 150), origin=(60, 120), lines=False, only=None):
    """pick：部位 → セットid。立ち姿（武器なし）を描く。1ドット＝scale px"""
    go = lambda p, a, l: (p[0] + math.cos(a) * l, p[1] + math.sin(a) * l)
    P = {}
    for k, sid in pick.items():
        d = pup[sid]["p"][k]; kl, kw = ARM.get(k, (1, 1))
        P[k] = dict(sid=sid, d=d, kl=kl, kw=kw, L=math.dist(d["a"], d["b"]) / PX * kl, t=pup[sid])
    T, thF, snF, thB, snB, uaF, faF = -1.466, 1.107, 1.30, 1.85, 1.85, 1.058, 0.197
    uaB, faB = uaF + 0.14, faF + 0.14
    hip = (0, 0); neck = go(hip, T, P["torso"]["L"]); td = P["torso"]["d"]
    tb = math.atan2(td["b"][1] - td["a"][1], td["b"][0] - td["a"][0]); sh0 = P["torso"]["t"]["sh"]
    vx, vy = (sh0[0] - td["a"][0]) / PX, (sh0[1] - td["a"][1]) / PX; ra = T - tb
    sh = (vx * math.cos(ra) - vy * math.sin(ra), vx * math.sin(ra) + vy * math.cos(ra))
    head = go(neck, T, P["head"]["L"])
    elF = go(sh, uaF, P["uarm"]["L"]); haF = go(elF, faF, P["farm"]["L"]); elB = go(sh, uaB, P["uarm"]["L"]); haB = go(elB, faB, P["farm"]["L"])
    knF = go(hip, thF, P["thigh"]["L"]); ftF = go(knF, snF, P["shin"]["L"]); knB = go(hip, thB, P["thigh"]["L"]); ftB = go(knB, snB, P["shin"]["L"])
    foot = max(ftF[1], ftB[1])
    W, H = int(size[0] * scale), int(size[1] * scale); cv = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    O = (origin[0] * scale, origin[1] * scale - foot * scale)
    def put(k, a, b, dark=False):
        if only and k not in only: return
        Q = P[k]; d = Q["d"]
        ang = math.atan2(b[1] - a[1], b[0] - a[0]); ia = math.atan2(d["b"][1] - d["a"][1], d["b"][0] - d["a"][0])
        # 画面 = O + scale*( a + R(ang) * diag(kl,kw)/PX * R(-ia) * (p - d.a) )
        ca, sa_, ci, si = math.cos(ang), math.sin(ang), math.cos(ia), math.sin(ia)
        R1 = np.array([[ca, -sa_], [sa_, ca]]); R2 = np.array([[ci, si], [-si, ci]]); Dm = np.diag([Q["kl"], Q["kw"]]) / PX
        M = scale * R1 @ Dm @ R2; t = np.array([O[0] + scale * a[0], O[1] + scale * a[1]]) - M @ np.array(d["a"])
        Mi = np.linalg.inv(M); ti = -Mi @ t
        im = img(Q["sid"], k, dark)
        cv.alpha_composite(im.transform((W, H), Image.AFFINE, (Mi[0, 0], Mi[0, 1], ti[0], Mi[1, 0], Mi[1, 1], ti[1]), Image.BICUBIC))
    put("uarm", sh, elB, 1); put("farm", elB, haB, 1); put("shin", knB, ftB, 1); put("thigh", hip, knB, 1)
    put("shin", knF, ftF); put("thigh", hip, knF); put("torso", hip, neck); put("head", neck, head)
    put("uarm", sh, elF); put("farm", elF, haF)
    return cv, O
