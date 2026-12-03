# 部位ごとにばらばらのシリーズを着せた人形を見る（男・女）。ゲームと同じ割り当て：頭・胴・腕（上腕＋前腕）・腰（もも）・脚（すね）
# 使い方：python prev_random.py <出力.png> [乱数の種] [人数]
import sys, random
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
from PIL import Image, ImageDraw, ImageFont
import puppet as P
import puppet_batch as B
from hybrid import S
P.WPN.clear()
PX_IN = r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/"
BATCHES = [("batch1/gpt_batch1.png", "female1/gpt_female1.png", 200, ["2b", "3b", "4b", "5b"]),
           ("batch2/gpt_batch2.png", "female2/gpt_female2.png", None, ["6b", "7b", "8b", "1a"]),
           ("batch3/gpt_batch3.png", "female3/gpt_female3.png", None, ["1c", "2a", "2c", "3a"]),
           ("batch4/gpt_batch4.png", "female4/gpt_female4.png", None, ["3c", "4a", "4c", "5a"])]
NAME = {"1a": "轟牙", "1b": "暴角", "1c": "鎧犀", "2a": "大顎", "2b": "古狼", "2c": "跳ね兎", "3a": "大蛙王", "3b": "多頭竜", "3c": "毒蟲",
        "4a": "水瀑大亀", "4b": "蒼海竜", "4c": "雷鳴", "5a": "土竜", "5b": "王", "6b": "炎獄竜", "7b": "剛猿", "8b": "怨霊武者"}
SLOT = {"head": "頭", "torso": "胴", "uarm": "腕", "farm": "腕", "thigh": "腰", "shin": "脚"}
RIG = {}   # セットid → そのセットの部品・頭の長さ・肩・縮尺
def keep(sid):
    RIG[sid] = (dict(P.PARTS), dict(P.IMG), dict(P.DK), P.SHOULDER, P.L["head"], P.SC)
RIG["1b"] = (dict(P.PARTS), dict(P.IMG), dict(P.DK), P.SHOULDER, P.L["head"], P.SC)
rows_m = {}
for m, f, th, ids in BATCHES:
    im, rows = B.split(PX_IN + m)
    for sid, row in zip(ids, rows):
        B.use(im, row, head_k=B.HEAD_K.get(sid, 1.0)); keep(sid); rows_m[sid] = (im, row)
    im, rows = B.split(PX_IN + f, th)
    for sid, row in zip(ids, rows):
        B.use(im, row, ref=rows_m[sid], head_k=B.HEAD_K.get("f" + sid, B.FEM_HEAD_K)); keep("f" + sid)
def wear(pick):
    """pick：部位 → セットid。部位ごとに違うセットの絵を組み合わせる"""
    for k in ("PARTS", "IMG", "DK"): getattr(P, k).clear()
    P.L.clear(); P.L.update(B.BULL_L)
    for k, sid in pick.items():
        r = RIG[sid]; P.PARTS[k] = r[0][k]; P.IMG[k] = r[1][k]; P.DK[k] = r[2][k]
    P.L["head"] = RIG[pick["head"]][4]; P.SHOULDER = RIG[pick["torso"]][3]; P.SC = RIG[pick["torso"]][5]
rnd = random.Random(int(ARGS[1]) if len(ARGS) > 1 else 7); N = int(ARGS[2]) if len(ARGS) > 2 else 4
males = [s for s in RIG if not s.startswith("f")]; fems = [s[1:] for s in RIG if s.startswith("f")]
CW = 150 * S // 2; out = Image.new("RGBA", (2 * N * CW // 2 + 0, 2 * (CW + 60)), (236, 230, 216, 255))
out = Image.new("RGBA", (N * CW, 2 * (CW + 70)), (236, 230, 216, 255)); d = ImageDraw.Draw(out); ft = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 17)
for g, pool in enumerate((males, fems)):
    for i in range(N):
        sl = {s: rnd.choice(pool) for s in ("頭", "胴", "腕", "腰", "脚")}
        pick = {k: ("f" if g else "") + sl[v] for k, v in SLOT.items()}
        wear(pick); fr = P.frame(P.pose("idle", 0.25), "katana")
        x, y = i * CW, g * (CW + 70)
        out.alpha_composite(fr.crop((0, 0, 150 * S, 150 * S)).resize((CW, CW), Image.LANCZOS), (x, y + 70))
        d.text((x + 8, y + 4), ("女" if g else "男") + f"{i + 1}", fill=(40, 30, 30), font=ft)
        txt = " ".join(f"{v}:{NAME[sl[v]]}" for v in ("頭", "胴", "腕"))
        d.text((x + 8, y + 26), txt, fill=(60, 50, 50), font=ft); d.text((x + 8, y + 47), " ".join(f"{v}:{NAME[sl[v]]}" for v in ("腰", "脚")), fill=(60, 50, 50), font=ft)
out.convert("RGB").save(ARGS[0])
