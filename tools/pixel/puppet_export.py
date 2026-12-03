# 切り絵人形の部品をゲーム用に書き出す：img/puppet/<セット>_<部位>.png と、関節の位置（JSON）
import json, math, os, re, sys
# ゲームにもう入っているセットは、index.html の値（あとで合わせ直した胴のつなぎ目など）と絵をそのまま使う。
# 全部書き出し直すときは  python puppet_export.py --all
ALL = "--all" in sys.argv; sys.argv = sys.argv[:1]   # puppet は sys.argv[1] を画像として読むので外す
from PIL import Image
import numpy as np
import puppet as P
import puppet_batch as B

OUT = r"C:\Users\maild\Documents\dokadon\img\puppet"
PX = 4   # ドット1つ分を何pxで書き出すか
os.makedirs(OUT, exist_ok=True)
DATA = {}
HTML = r"C:\Users\maild\Documents\dokadon\index.html"
OLD = {} if ALL else json.loads(re.search(r"const PUPPET=(\{.*?\});\n", open(HTML, encoding="utf-8").read()).group(1))

def export(set_id):
    if set_id in OLD: DATA[set_id] = OLD[set_id]; return
    d = {"p": {}}
    for k, (box, a, c) in P.PARTS.items():
        k2 = PX * P.L[k] / math.dist(a, c)   # 部位ごとの縮尺（骨の長さを暴角にそろえる）
        img = P.IMG[k].crop(box)
        bb = img.getbbox(); img = img.crop(bb); ox, oy = box[0] + bb[0], box[1] + bb[1]
        w, h = max(1, round(img.width * k2)), max(1, round(img.height * k2))
        img.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, f"{set_id}_{k}.png"), optimize=True)
        A = [round((a[0] - ox) * k2, 1), round((a[1] - oy) * k2, 1)]; C = [round((c[0] - ox) * k2, 1), round((c[1] - oy) * k2, 1)]
        d["p"][k] = {"a": A, "b": C}
        if k == "torso":
            d["sh"] = [round((P.SHOULDER[0] - ox) * k2, 1), round((P.SHOULDER[1] - oy) * k2, 1)]
    DATA[set_id] = d

# 暴角（1枚目の頼み方の画像）
export("1b")
# 4シリーズずつまとめた画像：（男の画像, 女の画像, 女の split の th, セットid）。女はセットidの前に f、頭の大きさは男にそろえる
PX_IN = r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/"
BATCHES = [
    ("batch1/gpt_batch1.png", "female1/gpt_female1.png", 200, ["2b", "3b", "4b", "5b"]),   # 古狼・多頭竜・蒼海竜・王（女はうすい影つき）
    ("batch2/gpt_batch2.png", "female2/gpt_female2.png", None, ["6b", "7b", "8b", "1a"]),  # 炎獄竜・剛猿・怨霊武者・轟牙（debg.py 45 "" 90 1／女は 3）
    ("batch3/gpt_batch3.png", "female3/gpt_female3.png", None, ["1c", "2a", "2c", "3a"]),  # 鎧犀・大顎・跳ね兎・大蛙王（debg.py 45 "" 90 3）
    ("batch4/gpt_batch4.png", "female4/gpt_female4.png", None, ["3c", "4a", "4c", "5a"]),  # 毒蟲・水瀑大亀・雷鳴・土竜（debg.py 45 "" 90 3）
    ("batch5/gpt_batch5.png", "female5/gpt_female5.png", None, ["5c", "6a", "6c", "7a"]),  # 百足・熔鉄の魔獣・紅蓮蛇・氷冠の大鹿（男は debg.py 45 "" 90 3／女は背景が透明のまま使えた）
    ("batch6/gpt_batch6.png", "female6/gpt_female6.png", None, ["7c", "8a", "8c"]),  # 永冬竜・首狩り・冥府蜘蛛（debg.py 45 "" 90 3、左上に残った背景は手で消した）
]
ROWS = {}
for m, f, th, ids in BATCHES:
    if m:
        im, rows = B.split(PX_IN + m)
        for sid, row in zip(ids, rows):
            B.use(im, row, head_k=B.HEAD_K.get(sid, 1.0)); export(sid); ROWS[sid] = (im, row)
    if f:
        im, rows = B.split(PX_IN + f, th)
        for sid, row in zip(ids, rows):
            B.use(im, row, ref=ROWS.get(sid, "auto"), head_k=B.HEAD_K.get("f" + sid, B.FEM_HEAD_K)); export("f" + sid); ROWS["f" + sid] = (im, row)
print(json.dumps(DATA, separators=(",", ":"), ensure_ascii=False))
