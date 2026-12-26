"""絵には描いていない持ち物（刀・剣・弓・杖・盾）と炎。from_art.py が、絵から作った体に足す。

関数の名前はモンスターの ID。位置は art_rigs.json で合わせた後の、絵の体の座標（原点は足元の中心、+z が正面、キャラクターの左が +x）。
"""
import math
import numpy as np
import shapes
from kit import flat, grade
from shapes import Z


def flame(m, at, size, bone, colors, lean=(0, 0, 0), wave=0.):
    """ゆらめく炎。at 根元、size 高さ、lean 先の流れ"""
    a, d = np.array(at, float), np.array(lean, float); r, w = size*.2, size*.1; s, c = math.sin(wave), math.cos(wave)
    m.loft([a-[0, size*.08, 0], a+[0, size*.12, 0], a+[w*s, size*.42, w*c]+d*.3, a+[-w*s, size*.72, -w*c]+d*.7, a+[w*s*.6, size, w*c*.6]+d], [r*.35, r, r*.8, r*.4, .006], bone, grade(*colors), up=Z, nv=8, nu=10, texels=1.4)


def yomi_samurai(m):
    shapes.blade(m, (-.8, 1.7, .16), (0, .3, 1), 2.55, .09, grade('#5a4a7a', '#b8c0d8', '#f4f8ff'), curve=.28, guard='#c8a050', grip=('#2a1418', '#5a1c24'))
    m.loft([(.42, 1.86, .3), (.66, 1.62, -.4), (.76, 1.42, -1.2)], [.05, .055, .045], 'body', flat('#3a1420', '#1a0a10'), nv=8, nu=10) # 鞘
    blue = ('#2a8ae0', '#5ae0ff', '#e8ffff'); m.pair = True
    for i, (x, y, z, h) in enumerate(((.72, 3.02, -.02, .62), (.54, 3.1, -.18, .46), (.86, 2.82, -.1, .42))): flame(m, (x, y, z), h, 'armL', blue, (.05, 0, -.22), i*2.1)
    flame(m, (.2, 3.42, .16), .38, 'head', blue, (.12, 0, -.3), 1.); m.pair = False # 肩と目からもれる鬼火


def skeleton(m):
    shapes.blade(m, (-.69, 1.02, .08), (0, .3, 1), 1.35, .1, grade('#6a5a50', '#b0a498', '#d8d0c0'), guard='#6a4a30')


def archer(m):
    w = np.array([.67, 1.12, .2]); m.only = True
    m.loft([w+[0, -.95, -.32], w+[0, -.5, .12], w, w+[0, .5, .12], w+[0, .95, -.32]], [.018, .042, .05, .042, .018], 'handL', grade('#3a2418', '#8a5a34', '#3a2418'), up=Z, nv=7, nu=20)
    m.loft([w+[0, -.93, -.32], w+[0, .93, -.32]], [.008, .008], 'handL', flat('#e8e0d0'), up=Z, nv=4, nu=2); m.only = False


def cursed_knight(m):
    plate, violet = grade('#1a1626', '#3a3450', '#1a1626'), flat('#a04aff', '#5a1cb0'); m.only = True
    m.loft([(.78, 1.95, .16), (.8, 1.45, .22), (.78, .7, .16)], [(.42, .06), (.5, .08), (.05, .03)], 'handL', plate, up=Z, nv=18, nu=14); m.loft([(.785, 1.8, .23), (.805, 1.45, .32), (.785, .86, .22)], [(.05, .03), (.09, .035), (.02, .02)], 'handL', violet, up=Z, nv=8, nu=8)
    m.loft([(.47, 1.52, .27), (.8, 1.52, .32), (1.13, 1.52, .27)], [(.04, .03), (.06, .03), (.04, .03)], 'handL', violet, nv=8, nu=8); m.only = False
    shapes.blade(m, (-.62, 1.22, .06), (0, .32, 1), 1.75, .14, grade('#2a2040', '#7a5ac0', '#d8c0ff'), guard='#5a3a8a', thick=.05)


def shaman(m):
    w = np.array([-.62, 1.24, .24]); m.loft([w+[0, -1.18, .02], w, w+[0, 1.5, 0]], [.04, .045, .05], 'handR', grade('#2c1a14', '#6a4630', '#3a2418'), up=Z, nv=8, nu=12)
    m.crystal(w+[0, 1.46, 0], w+[0, 1.98, 0], .15, 'handR', ('#5a1aa0', '#c06aff', '#f8e8ff'), 6)
    for i in range(3): a = i*2.1; m.loft([w+[math.sin(a)*.08, 1.4, math.cos(a)*.08], w+[math.sin(a)*.3, 1.7, math.cos(a)*.3], w+[math.sin(a)*.14, 2.05, math.cos(a)*.14]], [.035, .035, .01], 'handR', flat('#4a3020', '#2a1810'), up=Z, nv=6, nu=10)
    for i in range(8): a = i/8*math.tau+.2; flame(m, (math.sin(a)*.72, .08, math.cos(a)*.5-.12), .42+.14*(i % 3), 'body', ('#3a1470', '#8a3ae0', '#c89aff'), (math.sin(a)*.12, 0, math.cos(a)*.12), i*1.9) # すその煙
