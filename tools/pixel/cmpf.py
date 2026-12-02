# 男（上）と女（下）を並べて見比べる
from PIL import Image
import puppet as P, puppet_batch as B
def sh(J, **kw):
    for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
def shots():
    J2 = P.pose("idle", 0); sh(J2, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J2["pull"] = 1
    return [P.frame(P.pose("idle", 0.25), "katana"), P.frame(P.pose("slash", 0.51), "katana"), P.frame(J2, "bow")]
P.WPN.clear()
mi, mr = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/batch1/gpt_batch1.png")
fi, fr = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/female1/gpt_female1.png", 200)
CW, CH = 220, 260; out = Image.new("RGBA", (4 * 3 * CW, 2 * CH), (236, 230, 216, 255))
for i in range(4):
    for row, (im, rows) in enumerate(((mi, mr), (fi, fr))):
        B.use(im, rows[i])
        for j, f in enumerate(shots()): out.alpha_composite(f.crop((120, 40, 680, 700)).resize((CW, CH), Image.LANCZOS), ((i * 3 + j) * CW, row * CH))
out.convert("RGB").save("cmpf.png")
