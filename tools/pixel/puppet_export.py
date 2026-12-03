# 切り絵人形の部品をゲーム用に書き出す：img/puppet/<セット>_<部位>.png と、関節の位置（JSON）
import json, math, os
from PIL import Image
import numpy as np
import puppet as P
import puppet_batch as B

OUT = r"C:\Users\maild\Documents\dokadon\img\puppet"
PX = 4   # ドット1つ分を何pxで書き出すか
os.makedirs(OUT, exist_ok=True)
DATA = {}

def export(set_id):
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
# 4シリーズまとめ
im, rows = B.split(r"C:\Users\maild\Documents\dokadon\tools\pixel\parts_in\batch1\gpt_batch1.png")
for sid, row in zip(["2b", "3b", "4b", "5b"], rows):
    B.use(im, row); export(sid)
# 女の見た目（同じ4シリーズ、うすい影つきの画像）：セットidの前に f
im, rows = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/female1/gpt_female1.png", 200)
for sid, row in zip(["f2b", "f3b", "f4b", "f5b"], rows):
    B.use(im, row); export(sid)
# 2回目の4シリーズ：炎獄竜・剛猿・怨霊武者・轟牙（背景つきで来たので debg.py で背景を消した画像）
im, rows = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/batch2/gpt_batch2.png")
for sid, row in zip(["6b", "7b", "8b", "1a"], rows):
    B.use(im, row); export(sid)
# 2回目の女の見た目（debg.py で 45 "" 90 3）
im, rows = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/female2/gpt_female2.png")
for sid, row in zip(["f6b", "f7b", "f8b", "f1a"], rows):
    B.use(im, row); export(sid)
# 3回目：鎧犀・大顎・跳ね兎・大蛙王（男・女。debg.py で 45 "" 90 3）
for f, pre in (("batch3/gpt_batch3.png", ""), ("female3/gpt_female3.png", "f")):
    im, rows = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/" + f)
    for sid, row in zip(["1c", "2a", "2c", "3a"], rows):
        B.use(im, row); export(pre + sid)
print(json.dumps(DATA, separators=(",", ":"), ensure_ascii=False))
