# 4段の部品画像から組んだ人形を、暴角と並べて見る（立ち・斬り・槍・弓）
# 使い方：python prev_batch.py <画像> <出力.png> <名前,名前,...> [th]
import sys
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]   # puppet は sys.argv[1] を暴角の画像として読むので、先に外す
from PIL import Image, ImageDraw, ImageFont
import puppet as P
import puppet_batch as B
from hybrid import S
BULL = (dict(P.PARTS), dict(P.IMG), dict(P.DK), P.SHOULDER, dict(P.L), P.SC)
def bull():
    P.PARTS.clear(); P.PARTS.update(BULL[0]); P.IMG.clear(); P.IMG.update(BULL[1]); P.DK.clear(); P.DK.update(BULL[2])
    P.SHOULDER = BULL[3]; P.L.clear(); P.L.update(BULL[4]); P.SC = BULL[5]
def shots():
    def sh(J, **kw):
        for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
    J2 = P.pose("idle", 0); sh(J2, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J2["pull"] = 1
    J3 = P.pose("idle", 0); sh(J3, elF=(84, 66), haF=(96, 66), elB=(76, 68), haB=(86, 67))
    return [P.frame(P.pose("idle", 0.25), "katana"), P.frame(P.pose("slash", 0.51), "katana"), P.frame(J3, "spear"), P.frame(J2, "bow")]
sheet, out, names = ARGS[0], ARGS[1], ["暴角（見本）"] + ARGS[2].split(",")
th = int(ARGS[3]) if len(ARGS) > 3 else None
P.WPN.clear()   # 武器はドット絵（puppet_batch.lineup と同じ）
im, rows = B.split(sheet, th)
CW = 150 * S // 2
big = Image.new("RGBA", (4 * CW, (len(rows) + 1) * CW), (236, 230, 216, 255))
for r in range(len(rows) + 1):
    if r == 0: bull()
    else: B.use(im, rows[r - 1])
    for c, s in enumerate(shots()):
        big.alpha_composite(s.crop((0, 0, 150 * S, 150 * S)).resize((CW, CW), Image.LANCZOS), (c * CW, r * CW))
d = ImageDraw.Draw(big); f = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 22)
for r, nm in enumerate(names): d.text((10, r * CW + 6), nm, fill=(40, 30, 30), font=f)
big.convert("RGB").save(out)
