# 男と女の人形を並べて、頭（兜）の大きさを見くらべる：男｜女（前の頭の大きさ）｜女（男にそろえた頭）
# 使い方：python prev_heads.py <出力.png>
import sys
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
from PIL import Image, ImageDraw, ImageFont
import puppet as P
import puppet_batch as B
from hybrid import S
P.WPN.clear()
PX_IN = r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/"
BATCHES = [("batch1/gpt_batch1.png", "female1/gpt_female1.png", 200, ["古狼", "多頭竜", "蒼海竜", "王"], ["2b", "3b", "4b", "5b"]),
           ("batch2/gpt_batch2.png", "female2/gpt_female2.png", None, ["炎獄竜", "剛猿", "怨霊武者", "轟牙"], ["6b", "7b", "8b", "1a"]),
           ("batch3/gpt_batch3.png", "female3/gpt_female3.png", None, ["鎧犀", "大顎", "跳ね兎", "大蛙王"], ["1c", "2a", "2c", "3a"]),
           ("batch4/gpt_batch4.png", "female4/gpt_female4.png", None, ["毒蟲", "水瀑大亀", "雷鳴", "土竜"], ["3c", "4a", "4c", "5a"])]
CW = 150 * S // 3; CROP = (35 * S, 30 * S, 105 * S, 100 * S)
items = []
for m, f, th, names, ids in BATCHES:
    im, rows = B.split(PX_IN + m); fim, frows = B.split(PX_IN + f, th)
    for nm, sid, row, frow in zip(names, ids, rows, frows):
        shots = []
        for args in ((im, row, None, B.HEAD_K.get(sid, 1.0)), (fim, frow, None, 1.0), (fim, frow, (im, row), B.HEAD_K.get("f" + sid, B.FEM_HEAD_K))):
            B.use(args[0], args[1], ref=args[2], head_k=args[3]); shots.append(P.frame(P.pose("idle", 0.25), "none").crop(CROP))
        items.append((nm, shots))
cw = CROP[2] - CROP[0]; ch = CROP[3] - CROP[1]; sc = 0.6; w, h = int(cw * sc), int(ch * sc)
cols = 2; big = Image.new("RGB", (cols * (3 * w + 20), (len(items) + cols - 1) // cols * (h + 26)), (236, 230, 216))
d = ImageDraw.Draw(big); f = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 16)
for i, (nm, shots) in enumerate(items):
    x0 = (i % cols) * (3 * w + 20); y0 = (i // cols) * (h + 26)
    d.text((x0 + 4, y0 + 2), nm + "：男｜女（前）｜女（直した）", fill=(40, 30, 30), font=f)
    for j, s in enumerate(shots):
        bg = Image.new("RGBA", s.size, (236, 230, 216, 255)); bg.alpha_composite(s)
        big.paste(bg.convert("RGB").resize((w, h), Image.LANCZOS), (x0 + j * w, y0 + 24))
big.save(ARGS[0])
