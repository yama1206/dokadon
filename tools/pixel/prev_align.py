# ゲームと同じ組み方の立ち姿を「前／後」2段で並べる（腕の付いた全身。セットごとに全部の部位を同じセットに）
# 使い方：python prev_align.py <前のPUPPET.json or "game"> <後のPUPPET.json> <出力.png> <セット,セット,...>
import sys, json
from PIL import Image, ImageDraw, ImageFont
import game_pose as G
pup, ARM = G.load_html()
A = pup if sys.argv[1] == "game" else json.load(open(sys.argv[1], encoding="utf-8"))
B = json.load(open(sys.argv[2], encoding="utf-8")); sets = sys.argv[4].split(",")
CW, CH = 240, 400
out = Image.new("RGBA", (len(sets) * CW, 2 * CH + 10), (236, 230, 216, 255)); d = ImageDraw.Draw(out)
for r, P in enumerate((A, B)):
    for i, s in enumerate(sets):
        cv, O = G.render({k: s for k in ["head", "torso", "uarm", "farm", "thigh", "shin"]}, P, ARM, scale=3, size=(80, 133), origin=(35, 128))
        out.alpha_composite(cv, (i * CW, r * (CH + 10)))
    d.line([(0, CH + 4), (out.width, CH + 4)], fill=(90, 80, 70, 255), width=2)
out.convert("RGB").save(sys.argv[3])
