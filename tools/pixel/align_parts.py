# 立ち姿で、頭・胴・もものつけ根の「体の真ん中」の x を測る（部位を1つずつ描いて、各行のいちばん長い不透明のかたまりの真ん中の中央値）
import numpy as np
import game_pose as G

def core_x(cv, y0f, y1f, xmin=None):
    a = np.array(cv)[..., 3] > 120; ys = np.where(a.any(1))[0]
    if not len(ys): return None
    top, bot = ys[0], ys[-1]; xs = []
    for y in range(int(top + (bot - top) * y0f), int(top + (bot - top) * y1f) + 1):
        row = a[y]; idx = np.where(row)[0]
        if not len(idx): continue
        runs = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1); r = max(runs, key=len)
        l = r[0] if xmin is None else max(r[0], xmin)
        if l <= r[-1]: xs.append((l + r[-1]) / 2)
    return float(np.median(xs)) if xs else None

def measure(sid, pup, ARM, scale=4):
    pick = {k: sid for k in ["head", "torso", "uarm", "farm", "thigh", "shin"]}
    kw = dict(scale=scale, size=(80, 130), origin=(35, 125))
    h, O = G.render(pick, pup, ARM, only={"head"}, **kw); t, _ = G.render(pick, pup, ARM, only={"torso"}, **kw); th, _ = G.render(pick, pup, ARM, only={"thigh"}, **kw)
    # 頭は後ろ（左）に髪・角・ひれが付くので、首より BACK ドットより後ろは数えない。
    # 胴も背中に羽・毛皮・マントが付く（大顎・毒蟲の羽で前に寄りすぎた）ので、首より TBACK ドットより後ろは数えない
    nk = neck_screen_x(sid, pup, ARM, scale, O)
    return dict(head=core_x(h, 0.25, 0.8, nk - BACK * scale), torso=core_x(t, 0.3, 0.75, nk - TBACK * scale), thigh=core_x(th, 0.0, 0.25), hip=O[0], scale=scale)

BACK, TBACK = 6, 8
def neck_screen_x(sid, pup, ARM, scale, O):
    """首のつなぎ目（胴の骨の先）の画面の x（render と同じ計算）"""
    import math
    d = pup[sid]["p"]["torso"]; L = math.dist(d["a"], d["b"]) / G.PX
    return O[0] + scale * math.cos(-1.466) * L

def wide_rows(cv, frac=0.5):
    a = np.array(cv)[..., 3] > 120; w = a.sum(1); ys = np.where(w >= w.max() * frac)[0]
    return ys[0], ys[-1]

def neck_gap(sid, pup, ARM, scale=4, frac=0.5):
    """兜の下の端（頭の幅が最大の半分以上の、いちばん下の行）から、胴の上の端（同じく、いちばん上の行）までのドット数"""
    pick = {k: sid for k in ["head", "torso", "uarm", "farm", "thigh", "shin"]}
    kw = dict(scale=scale, size=(80, 130), origin=(35, 125))
    h, _ = G.render(pick, pup, ARM, only={"head"}, **kw); t, _ = G.render(pick, pup, ARM, only={"torso"}, **kw)
    return (wide_rows(t, frac)[0] - wide_rows(h, frac)[1]) / scale

def neck_rows(sid, pup, ARM, scale=4, frac=0.45, pick=None):
    """頭＋胴だけを描いて、頭の幅がいちばん広い行と胴の幅がいちばん広い行の間で、幅が細い（首だけの）行が何ドット分あるか"""
    pick = pick or {k: sid for k in ["head", "torso", "uarm", "farm", "thigh", "shin"]}
    kw = dict(scale=scale, size=(80, 130), origin=(35, 125))
    h, _ = G.render(pick, pup, ARM, only={"head"}, **kw); t, _ = G.render(pick, pup, ARM, only={"torso"}, **kw)
    ha = np.array(h)[..., 3] > 120; ta = np.array(t)[..., 3] > 120; both = ha | ta
    hw = ha.sum(1); tw = ta.sum(1); y0 = int(np.argmax(hw)); y1 = int(np.argmax(tw))
    lim = frac * min(hw.max(), tw.max()); w = both.sum(1)[y0:y1]
    return float((w < lim).sum()) / scale
