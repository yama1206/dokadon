from PIL import Image, ImageDraw, ImageFont
from pix4 import pose, draw, W, H

def sh(J, **kw):
    for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)

M = {
 "暴角（暴れ牛）": dict(hat="bull", head=(120, 60, 40, 255), crest="horn", horn=(242, 232, 206, 255), eye=(250, 200, 60, 255), body=(140, 70, 46, 255), pattern="fur", furc=(90, 52, 36, 255),
     bigpad=(130, 64, 44, 255), pad="horn", padc=(242, 232, 206, 255), tail=(110, 56, 38, 255), tailtip=(60, 36, 28, 255), waist=(120, 60, 40, 255), legs=(110, 56, 38, 255), feet=(70, 42, 30, 255), arms=(120, 60, 40, 255), tassel=(200, 60, 40, 255)),
 "古狼（狼）": dict(hat="wolf", head=(130, 134, 144, 255), mane=(210, 212, 220, 255), eye=(120, 200, 250, 255), body=(80, 84, 96, 255), pattern="fur", furc=(214, 216, 224, 255),
     bigpad=(110, 114, 126, 255), pad="fur", padc=(214, 216, 224, 255), tail=(150, 154, 164, 255), tailtip=(230, 232, 238, 255), claws=(240, 240, 240, 255), waist=(80, 84, 96, 255), legs=(100, 104, 116, 255), feet=(70, 72, 82, 255), arms=(110, 114, 126, 255), tassel=(120, 160, 220, 255)),
 "多頭竜（蛇の竜）": dict(hat="hydra", head=(96, 54, 120, 255), crest="tri", horn=(140, 210, 100, 255), body=(100, 60, 126, 255), pattern="scale",
     bigpad=(80, 140, 70, 255), pad="fin", padc=(140, 210, 100, 255), tail=(84, 140, 72, 255), tailtip=(140, 210, 100, 255), waist=(84, 50, 106, 255), legs=(80, 136, 70, 255), feet=(60, 40, 76, 255), arms=(80, 140, 70, 255), tassel=(140, 210, 100, 255)),
 "蒼海竜（海の竜）": dict(hat="sea", head=(40, 96, 170, 255), crest="fin", horn=(160, 220, 245, 255), eye=(250, 250, 160, 255), body=(46, 110, 186, 255), pattern="scale",
     bigpad=(46, 110, 186, 255), pad="fin", padc=(160, 220, 245, 255), tail=(46, 110, 186, 255), tailtip=(160, 220, 245, 255), waist=(36, 86, 150, 255), legs=(50, 120, 190, 255), feet=(30, 70, 120, 255), arms=(160, 220, 245, 255), tassel=(220, 240, 250, 255)),
 "王（岩の王）": dict(hat="stone", head=(130, 126, 136, 255), crest="crown", horn=(240, 200, 70, 255), gem=(170, 90, 230, 255), mask=(100, 96, 106, 255), body=(140, 136, 146, 255), pattern="plate",
     bigpad=(120, 116, 126, 255), pad="shell", waist=(110, 106, 116, 255), legs=(130, 126, 136, 255), feet=(90, 86, 96, 255), arms=(150, 146, 156, 255), tassel=(170, 90, 230, 255)),
 "炎獄竜（火の竜）": dict(hat="dragon", head=(40, 34, 40, 255), crest="flame", horn=(240, 90, 40, 255), eye=(250, 120, 40, 255), body=(50, 40, 46, 255), pattern="scale", gem=(240, 90, 40, 255),
     wings=(150, 36, 30, 255), tail=(50, 40, 46, 255), tailtip=(240, 90, 40, 255), bigpad=(60, 46, 52, 255), pad="horn", padc=(240, 120, 60, 255), claws=(240, 120, 60, 255),
     waist=(60, 44, 48, 255), legs=(56, 44, 50, 255), feet=(36, 30, 36, 255), arms=(160, 40, 30, 255), tassel=(240, 90, 40, 255)),
 "剛猿（雪の猿）": dict(hat="ape", head=(230, 236, 244, 255), mane=(250, 252, 255, 255), eye=(120, 200, 250, 255), body=(200, 210, 222, 255), pattern="fur", furc=(250, 252, 255, 255),
     bigpad=(230, 236, 244, 255), pad="fur", padc=(250, 252, 255, 255), claws=(150, 200, 230, 255), waist=(170, 190, 210, 255), legs=(150, 190, 220, 255), feet=(120, 150, 180, 255), arms=(240, 244, 250, 255), tassel=(150, 200, 230, 255)),
 "怨霊武者（亡霊）": dict(hat="oni", head=(30, 28, 36, 255), crest="crescent", horn=(220, 180, 60, 255), mask=(150, 30, 40, 255), body=(34, 30, 40, 255), pattern="plate", trim=(150, 80, 200, 255),
     cape=(90, 60, 130, 255), clasp=(150, 80, 200, 255), bigpad=(44, 38, 52, 255), pad="claw", padc=(150, 80, 200, 255), waist=(40, 34, 48, 255), legs=(44, 38, 52, 255), feet=(30, 28, 36, 255), arms=(120, 60, 160, 255), tassel=(150, 80, 200, 255)),
}
names = list(M); cols = [("hero", "idle", 0.25), ("hero", "slash", 0.55), ("spear", "idle", 0), ("archer", "idle", 0)]
CW, CH = W, 150
S = Image.new("RGBA", (len(cols) * CW, len(names) * CH), (236, 230, 216, 255))
for r, nm in enumerate(names):
    for c, (role, name, t) in enumerate(cols):
        J = pose(name, t); wp = {"hero": "katana", "spear": "spear", "archer": "bow"}[role]
        if role == "spear": sh(J, elF=(84, 66), haF=(96, 66), elB=(76, 68), haB=(86, 67))
        if role == "archer": sh(J, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J["pull"] = 1   # 弓の手は肩の高さで前へ、弦を引く手はほおまで（矢は口〜目の高さ）
        S.alpha_composite(draw(J, M[nm], wp).crop((0, 0, W, CH)), (c * CW, r * CH))
big = S.resize((S.width * 2, S.height * 2), Image.NEAREST).convert("RGB"); d = ImageDraw.Draw(big)
f = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 22)
for r, nm in enumerate(names): d.text((8, r * CH * 2 + 6), nm, fill=(40, 30, 30), font=f)
big.save("pix_monster.png"); print(big.size)
