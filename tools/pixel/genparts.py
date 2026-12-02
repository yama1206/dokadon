import sys, os, random
sys.path.insert(0, r"C:\Users\maild\Documents\sengoku\tools")
import gen_creature_art as g
u, c, v = g.names()
STY = ("single game armor piece item icon, 2D hand-painted fantasy game asset, monster hunter style armor: "
       "dark red-brown hide, thick ivory bone horns, iron rivets, leather straps, clean bold dark outline, cel shading, "
       "isolated object centered, nothing else in the picture, plain pure white background, ")
PARTS = {
 "helm": "empty helmet only, strict side profile view facing right, bull skull shaped helmet with two big curved ivory horns, no person, no face, hollow inside",
 "chest": "empty sleeveless breastplate vest armor piece on its own like a museum display, side profile view facing right, overlapping red-brown leather plates with ivory bone trim and rivets, hollow neck hole, no animal, no creature, no person, no head, no arms",
 "chestside": "empty breastplate armor piece on its own on a display stand, exact side profile view from the left side so it faces right, thin silhouette seen from the side, chest bulges to the right, back flat on the left, red-brown leather plates with ivory bone ridge and rivets, no horns, no animal, no creature, no person, no head, no arms",
 "thigh": "one detached thigh armor cuisse piece standing upright alone, long tube-shaped plate covering an upper leg from hip to knee, overlapping red-brown leather plates with rivets and a strap, no animal, no creature, no person, no leg, no skirt",
 "pad": "one detached shoulder pauldron armor plate lying alone, curved layered red-brown leather plates with one short ivory horn spike on top, no animal, no creature, no person, no head",
 "greave": "one detached shin guard greave armor piece standing upright alone, tall narrow red-brown leather plate with ivory bone knee cap and straps, no animal, no creature, no person, no leg",
 "shield": "single tall tower shield only, front view, red-brown hide stretched on frame, bull skull with horns emblem in the center, no person",
}
os.makedirs("parts", exist_ok=True)
for k, d in PARTS.items():
    for n in range(3):
        s = random.Random(f"part-{k}-{n}").randrange(1, 2**31 - 1)
        dst = f"parts/bull_{k}_{n}.png"
        if os.path.exists(dst): continue
        open(dst, "wb").write(g.run(g.workflow(STY + d, s, u, c, v))); print("made", dst, flush=True)
