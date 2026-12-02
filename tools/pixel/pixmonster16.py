# 強敵16体のモンスター素材の装備（頭の形・尻尾・翼・肩・模様）
from PIL import Image, ImageDraw, ImageFont
from pix4 import pose, draw, W, H

def sh(J, **kw):
    for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
def C(*a): return tuple(a) + (255,)

M16 = {
 "轟牙（大猪）": dict(hat="boar", head=C(90, 60, 44), horn=C(245, 236, 210), mane=C(50, 36, 30), body=C(96, 66, 48), pattern="fur", furc=C(60, 44, 36), bigpad=C(80, 56, 42), pad="horn", padc=C(245, 236, 210),
      tail=C(80, 56, 42), tailtip=C(40, 30, 26), waist=C(86, 60, 44), legs=C(90, 62, 46), feet=C(56, 40, 32), arms=C(80, 56, 42), tassel=C(200, 70, 40)),
 "鎧犀（犀）": dict(hat="rhino", head=C(130, 132, 140), horn=C(230, 224, 206), body=C(120, 122, 130), pattern="plate", bigpad=C(110, 112, 120), pad="shell", waist=C(110, 112, 120), legs=C(126, 128, 136), feet=C(80, 82, 90), arms=C(140, 142, 150), tassel=C(220, 200, 150)),
 "大顎（甲虫）": dict(hat="beetle", head=C(84, 52, 34), horn=C(60, 38, 26), body=C(100, 64, 40), pattern="plate", bigpad=C(90, 56, 36), pad="shell", wings=C(150, 120, 60), waist=C(80, 50, 32), legs=C(96, 60, 38), feet=C(50, 32, 24), arms=C(70, 44, 30), tassel=C(220, 180, 80)),
 "跳ね兎（兎）": dict(hat="rabbit", head=C(250, 246, 238), inner=C(250, 176, 190), body=C(240, 226, 200), pattern="fur", furc=C(255, 252, 248), bigpad=C(250, 246, 238), pad="fur", padc=C(255, 255, 255),
      tail=C(250, 246, 238), tailtip=C(255, 255, 255), waist=C(220, 200, 170), legs=C(240, 226, 200), feet=C(250, 190, 200), arms=C(250, 246, 238), tassel=C(250, 176, 190)),
 "大蛙王（蛙）": dict(hat="frog", head=C(80, 150, 70), belly=C(240, 220, 120), body=C(90, 160, 80), pattern="scale", bigpad=C(80, 150, 70), pad="shell", waist=C(70, 130, 60), legs=C(90, 160, 80), feet=C(60, 110, 50), arms=C(240, 220, 120), tassel=C(240, 220, 120)),
 "毒蟲（毒虫）": dict(hat="insect", head=C(80, 40, 100), horn=C(200, 120, 230), eye=C(230, 60, 170), body=C(90, 46, 110), pattern="plate", spikes=C(200, 120, 230), wings=C(180, 150, 230), waist=C(80, 40, 100), legs=C(96, 50, 116), feet=C(50, 26, 60), arms=C(200, 120, 230), tassel=C(230, 60, 170)),
 "水瀑大亀（亀）": dict(hat="turtle", head=C(70, 120, 70), beak=C(210, 190, 130), body=C(80, 130, 80), pattern="scale", bigpad=C(70, 120, 70), pad="shell", waist=C(60, 100, 60), legs=C(90, 140, 90), feet=C(50, 80, 50), arms=C(120, 170, 110), tassel=C(120, 200, 230)),
 "雷鳴（雷鰻）": dict(hat="eel", head=C(40, 60, 140), horn=C(250, 230, 70), body=C(46, 70, 150), pattern="scale", gem=C(250, 230, 70), tail=C(40, 60, 140), tailtip=C(250, 230, 70), claws=C(250, 230, 70),
      bigpad=C(46, 70, 150), pad="fin", padc=C(250, 230, 70), waist=C(40, 60, 130), legs=C(46, 70, 150), feet=C(30, 40, 90), arms=C(250, 230, 70), tassel=C(250, 230, 70)),
 "土竜（もぐら）": dict(hat="mole", head=C(110, 84, 60), lens=C(130, 220, 240), crystal=C(170, 220, 250), body=C(120, 90, 62), pattern="fur", furc=C(80, 60, 44), claws=C(230, 220, 200),
      bigpad=C(110, 84, 60), pad="claw", padc=C(230, 220, 200), waist=C(96, 72, 52), legs=C(110, 84, 60), feet=C(70, 54, 40), arms=C(130, 100, 70), tassel=C(170, 220, 250)),
 "百足（大百足）": dict(hat="centipede", head=C(170, 50, 40), horn=C(250, 200, 120), body=C(180, 56, 44), pattern="plate", spikes=C(250, 200, 120), tail=C(170, 50, 40), tailtip=C(250, 200, 120),
      waist=C(150, 44, 36), legs=C(180, 56, 44), feet=C(110, 34, 28), arms=C(250, 200, 120), tassel=C(250, 200, 120)),
 "熔鉄の魔獣（溶岩の獣）": dict(hat="lion", head=C(50, 44, 48), mane=C(250, 130, 40), body=C(56, 48, 52), pattern="plate", gem=C(250, 140, 40), tail=C(56, 48, 52), tailtip=C(250, 130, 40), claws=C(250, 130, 40),
      bigpad=C(60, 50, 56), pad="claw", padc=C(250, 130, 40), waist=C(56, 48, 52), legs=C(60, 50, 56), feet=C(40, 34, 38), arms=C(250, 130, 40), tassel=C(250, 130, 40)),
 "紅蓮蛇（大蛇）": dict(hat="cobra", head=C(190, 40, 40), hood=C(150, 30, 30), body=C(180, 40, 40), pattern="scale", tail=C(190, 40, 40), tailtip=C(250, 200, 90), bigpad=C(170, 36, 36), pad="fin", padc=C(250, 200, 90),
      waist=C(150, 30, 30), legs=C(180, 40, 40), feet=C(110, 24, 24), arms=C(250, 200, 90), tassel=C(250, 200, 90)),
 "氷冠の大鹿（鹿）": dict(hat="deer", head=C(200, 222, 240), horn=C(150, 220, 255), body=C(110, 150, 190), pattern="fur", furc=C(245, 250, 255), cape=C(230, 240, 250), clasp=C(150, 220, 255), bigpad=C(170, 200, 220), pad="fur", padc=C(240, 248, 255),
      tail=C(240, 248, 255), tailtip=C(255, 255, 255), waist=C(150, 180, 204), legs=C(170, 200, 220), feet=C(110, 140, 170), arms=C(200, 240, 255), tassel=C(200, 240, 255)),
 "永冬竜（氷の竜）": dict(hat="wyvern", head=C(110, 170, 210), horn=C(210, 240, 255), body=C(110, 170, 210), pattern="scale", wings=C(170, 220, 245), tail=C(110, 170, 210), tailtip=C(210, 240, 255), claws=C(210, 240, 255),
      bigpad=C(110, 170, 210), pad="fin", padc=C(210, 240, 255), waist=C(90, 150, 190), legs=C(110, 170, 210), feet=C(70, 110, 150), arms=C(210, 240, 255), tassel=C(210, 240, 255)),
 "首狩り（亡霊騎士）": dict(hat="headless", nohead=True, head=C(54, 56, 70), body=C(60, 62, 76), pattern="plate", trim=C(90, 170, 250), cape=C(26, 34, 64), clasp=C(90, 170, 250), spikes=C(160, 166, 180),
      bigpad=C(80, 82, 96), pad="claw", padc=C(160, 166, 180), waist=C(60, 62, 74), legs=C(70, 72, 84), feet=C(46, 48, 58), arms=C(90, 170, 250), tassel=C(90, 170, 250)),
 "冥府蜘蛛（蜘蛛）": dict(hat="spider", head=C(36, 30, 40), horn=C(120, 60, 150), body=C(40, 34, 46), pattern="scale", spikes=C(120, 60, 150), bigpad=C(46, 38, 52), pad="claw", padc=C(120, 60, 150),
      waist=C(40, 34, 46), legs=C(46, 38, 52), feet=C(26, 22, 30), arms=C(120, 60, 150), tassel=C(200, 40, 60)),
}
if __name__ == "__main__":
    names = list(M16); cols = 4; CW, CH = W, 160
    S = Image.new("RGBA", (cols * 2 * CW, (len(names) + cols - 1) // cols * CH), (236, 230, 216, 255))
    for i, nm in enumerate(names):
        x0 = (i % cols) * 2 * CW; y0 = (i // cols) * CH
        J = pose("idle", 0.25); S.alpha_composite(draw(J, M16[nm], "katana").crop((0, 0, W, CH)), (x0, y0))
        J = pose("idle", 0); sh(J, elF=(88, 38), haF=(102, 36), elB=(64, 36), haB=(82, 36)); J["pull"] = 1
        S.alpha_composite(draw(J, M16[nm], "bow").crop((0, 0, W, CH)), (x0 + CW - 40, y0))
    S = S.crop((0, 0, S.width - 40, S.height))
    big = S.resize((int(S.width * 1.4), int(S.height * 1.4)), Image.NEAREST).convert("RGB"); d = ImageDraw.Draw(big)
    f = ImageFont.truetype(r"C:\Windows\Fonts\meiryo.ttc", 20)
    for i, nm in enumerate(names): d.text((int((i % cols) * 2 * CW * 1.4) + 8, int((i // cols) * CH * 1.4) + 4), nm, fill=(40, 30, 30), font=f)
    big.save("pix_monster16.png"); print(big.size)
