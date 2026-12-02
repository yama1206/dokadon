# ゲームと同じ大きさ（960×540）で、かっこよくしたドット絵の部隊が歩いて攻撃する（弓は矢を放つ）
import math
from PIL import Image
from pix4 import pose, draw, arrow_img, BOUKAKU, W, H

BG = Image.open(r"C:/Users/maild/Documents/dokadon/img/bg/stage1.png").convert("RGBA").resize((960, 540))
GROUND = 440; SC = 1.25
ENEMY = {k: Image.open(rf"C:/Users/maild/Documents/dokadon/img/enemy/{k}.png").convert("RGBA") for k in ["goblin", "goblin_archer", "slime"]}
ARROW = arrow_img()

def role_pose(role, name, t):
    J, w = _role_pose(role, name, t); return J, w
def _sh(J, **kw):
    for k, v in kw.items(): J[k] = (v[0] + 10, v[1] + 10)
def _role_pose(role, name, t):
    if role == "hero": return pose("slash" if name == "attack" else name, t), "katana"
    J = pose("walk" if name == "walk" else "idle", t)
    if role == "spear":
        k = math.sin(t * 2 * math.pi) if name == "attack" else 0
        _sh(J, elF=(84 + 4 * max(0, k), 66), haF=(96 + 9 * max(0, k), 66), elB=(76, 68), haB=(86 + 9 * max(0, k), 67)); J["spear"] = -0.08; return J, "spear"
    if role == "archer":
        k = int(t * 4) % 4 if name == "attack" else 0
        _sh(J, elF=(86, 58), haF=(98, 58), elB=(80, 60), haB=([88, 78, 74, 86][k], 58)); J["pull"] = [0, 5, 8, 0][k]; J["arrow"] = k < 3; return J, "bow"
    _sh(J, elF=(82, 62), haF=(88, 60)); return J, "shield"

def paste(f, im, x):
    big = im.resize((int(W * SC), int(H * SC)), Image.NEAREST)
    f.alpha_composite(big, (int(x - 80 * SC), int(GROUND - 138 * SC)))

squad = [("archer", -225), ("spear", -150), ("shield", -75), ("hero", 0)]
gears = {"hero": BOUKAKU}
enemies = [("slime", 700, 70), ("goblin", 790, 90), ("goblin_archer", 880, 90)]
frames = []; arrows = []
for fi in range(44):
    f = BG.copy(); walking = fi < 22; x0 = 330 + min(fi, 22) * 5
    for k, ex, hg in enemies:
        im = ENEMY[k]; s = hg / im.height; e = im.resize((int(im.width * s), hg)); f.alpha_composite(e, (ex - e.width // 2, GROUND - hg + 4))
    for role, off in squad:
        name = "walk" if walking else "attack"; t = (fi % 6) / 6 if walking else ((fi - 22) % 8) / 8
        J, wp = role_pose(role, name, t); paste(f, draw(J, gears.get(role), wp), x0 + off)
        if role == "archer" and not walking and int(t * 4) % 4 == 3 and (fi - 22) % 8 == 6:   # 矢を放った
            arrows.append([x0 + off + 30, GROUND - 92])
    for a in arrows:
        big = ARROW.resize((int(ARROW.width * SC), int(ARROW.height * SC)), Image.NEAREST)
        if a[0] < 860: f.alpha_composite(big, (int(a[0]), int(a[1])))
        a[0] += 38
    frames.append(f.convert("RGB"))
frames[0].save("dokadon_pix_scene4.gif", save_all=True, append_images=frames[1:], duration=110, loop=0)
frames[26].save("dokadon_pix_scene4.png")
# 近くで見る一覧
strip = Image.new("RGBA", (6 * W, 2 * H), (236, 230, 216, 255))
for i, (role, name, t) in enumerate([("hero", "idle", 0), ("hero", "attack", 0.3), ("hero", "attack", 0.55), ("spear", "attack", 0.25), ("archer", "attack", 0.5), ("shield", "idle", 0)]):
    J, wp = role_pose(role, name, t); strip.alpha_composite(draw(J, None, wp), (i * W, 0)); strip.alpha_composite(draw(J, BOUKAKU, wp), (i * W, H))
strip.resize((6 * W * 2, 2 * H * 2), Image.NEAREST).convert("RGB").save("pix4_strip.png"); print("ok")
