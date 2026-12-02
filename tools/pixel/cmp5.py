from PIL import Image
import puppet as P, puppet_batch as B
from hybrid import S
def sh(J, **kw):
    for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
def shots():
    J2 = P.pose("idle", 0); sh(J2, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J2["pull"] = 1
    return [P.frame(P.pose("idle", 0.25), "katana"), P.frame(J2, "bow")]
P.WPN.clear(); cols = [shots()]
im, rows = B.split(r"C:/Users/maild/Documents/dokadon/tools/pixel/parts_in/batch1/gpt_batch1.png")
for r in rows: B.use(im, r); cols.append(shots())
CW = 260; out = Image.new("RGBA", (5 * CW, 2 * 300), (236, 230, 216, 255))
for i, c in enumerate(cols):
    for j, f in enumerate(c): out.alpha_composite(f.crop((120, 40, 640, 640)).resize((CW, 300), Image.LANCZOS), (i * CW, j * 300))
out.convert("RGB").save("cmp5.png")
