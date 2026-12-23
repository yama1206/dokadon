"""ステージ5「晶石の大洞窟」のボス：結晶喰いの土竜・晶殻の大百足・地底王グラドス"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix, mix_to, step, fbm, shade, hexc
import motions

Z = (0, 0, 1)
ICE = ('#2a6f9c', '#74dcff', '#eafdff')
VIOLET = ('#4a3a9a', '#a58cff', '#f2ecff')


def mole():
    m = Model('mole', '結晶喰いの土竜', '四つ足')
    m.bone('body', '体', 'body', '', (0, 1.25, -.1), 1.25)
    m.bone('neck', '首', 'joint', 'body', (0, 1.3, 1.0)); m.bone('head', '頭', 'head', 'neck', (0, 1.18, 1.55), .72, (0, 0, .45)); m.bone('jaw', 'あご', 'joint', 'head', (0, .95, 1.75))
    m.bone('armL', '左前脚', 'leg', 'body', (.82, 1.05, .85), .5, (.15, -.3, .1)); m.bone('handL', '左の大爪', 'foot', 'armL', (1.16, .5, 1.1), .6, (.1, -.2, .3))
    m.bone('thighL', '左後ろ脚', 'leg', 'body', (.74, .92, -1.15), .5, (0, -.2, 0)); m.bone('footL', '左後ろ足', 'foot', 'thighL', (.92, .42, -1.2), .3)
    m.bone('tail1', '尾の付け根', 'tail', 'body', (0, 1.0, -1.85), .3); m.bone('tail2', '尾の先', 'tail', 'tail1', (0, .9, -2.35), .2)
    coat = fur('#5d4b72', '#2c2140', '#a08a9c'); skin = flat('#e8909c', '#b85a72', 6)
    def face(g):
        c = coat(g); return mix_to(c, '#e08a98', step(3.15, 3.6, g.s))
    m.loft([(0, 1.02, -2.05), (0, 1.18, -1.6), (0, 1.34, -.7), (0, 1.38, .2), (0, 1.30, 1.0), (0, 1.2, 1.5)], [(.12, .12), (.72, .66, .6), (1.16, 1.04, .86), (1.22, 1.06, .9), (.98, .86, .74), (.78, .66, .58)], ['body', 4.1, 'neck'], coat, nv=36, nu=34, bump=lambda p: (fbm(p, 5)-.5)*.07)
    m.loft([(0, 1.24, 1.05), (0, 1.22, 1.5), (0, 1.16, 1.95), (0, 1.06, 2.4), (0, 1.02, 2.78)], [(.82, .7, .6), (.74, .62, .5), (.55, .46, .3), (.30, .26, .14), (.15, .14, .10)], ['neck', .9, 'head'], face, nv=30, nu=26)
    m.loft([(0, .92, 1.6), (0, .86, 2.0), (0, .87, 2.35), (0, .91, 2.52)], [(.42, .12, .2), (.36, .08, .16), (.2, .05, .1), (.05, .03, .04)], 'jaw', lambda g: np.where((g.n[..., 1] > .3)[..., None], hexc('#8a2c40'), coat(g)), nv=20)
    for i in range(11): # 星の鼻
        a = i/11*math.tau; c, s = math.cos(a), math.sin(a); m.spike((c*.08, 1.03+s*.08, 2.74), (c*.32, 1.03+s*.32, 2.98), .055, 'head', skin, n=7, curve=(c*.05, s*.05, .06))
    m.ball((0, 1.03, 2.82), (.13, .13, .1), 'head', skin, 10)
    m.pair = True
    m.ball((.41, 1.44, 1.98), .085, 'head', eye('#6fe8ff', '#06202a', .8), 14, texels=3)
    for i in range(3): m.spike((.17-i*.03, .98, 2.1+i*.17), (.17-i*.03, .80, 2.14+i*.17), .045, 'head', grade('#e8dcc0', '#fffbea'), 6)
    for i in range(3): m.spike((.2, 1.02, 2.3), (.75, 1.1+i*.12-.12, 2.35-i*.05), .012, 'head', flat('#d8d0e0'), 4)
    m.pair = False
    # 前脚と大爪
    m.loft([(.62, 1.2, .8), (.98, .98, .92), (1.12, .66, 1.06), (1.18, .4, 1.2)], [(.46, .5), (.44, .46), (.36, .38), (.36, .3)], ['armL', 1.7, 'handL'], coat, up=Z, nv=22)
    m.ball((1.2, .36, 1.32), (.4, .26, .42), 'handL', skin, 14)
    for i in range(5):
        x = .88+i*.16; z = 1.62-abs(i-2)*.07; m.spike((x, .32, z-.05), (x+(i-2)*.07, .06, z+.62-abs(i-2)*.07), .1, 'handL', grade('#5a4a6a', '#a8d8e8', '#f4ffff'), 8, curve=(0, .16, 0), texels=1.2)
    m.loft([(.58, 1.1, -1.1), (.86, .86, -1.12), (.92, .5, -1.22), (.92, .24, -1.12)], [(.5, .56), (.46, .5), (.28, .3), (.24, .24)], ['thighL', 1.7, 'footL'], coat, up=Z, nv=20)
    m.loft([(.92, .16, -1.4), (.93, .17, -1.0), (.94, .12, -.62)], [(.17, .15), (.22, .16, .15), (.14, .08, .1)], 'footL', skin, nv=16)
    for i in range(4): m.spike((.8+i*.09, .12, -.66), (.79+i*.1, .03, -.42), .045, 'footL', grade('#5a4a6a', '#e8f4f8'), 6, curve=(0, .04, 0))
    m.loft([(0, 1.04, -1.8), (0, .98, -2.25), (0, .86, -2.7), (0, .78, -2.95)], [.2, .15, .09, .02], ['tail1', 1.2, 'tail2'], skin, nv=14)
    # 背中の結晶
    rng = np.random.default_rng(5)
    for i in range(24):
        z = -1.45+i*.1; x = (rng.random()-.5)*1.25*(1-abs(z)*.25); y = 1.36+1.0*math.sqrt(max(.05, 1-(x/1.2)**2))*(1-(abs(z+.15)/2.3)**2.2); h = .34+rng.random()*.62*(1-abs(x))
        m.crystal((x*.9, y-.16, z), (x*1.45, y+h, z-.12-rng.random()*.3), .1+h*.14, 'body', ICE if i % 3 else VIOLET, 6, texels=1.2)
    m.pair = True
    for i in range(3): m.crystal((.92, 1.35-i*.02, .55-i*.3), (1.28+i*.03, 1.78-i*.08, .42-i*.32), .13, 'body', ICE, 6)
    m.pair = False
    return m, motions.quad('mole', dict(digStrike='burrow', clawPair='swipes', dirtToss='dig', crystalLine='call', quakeRing='call', crystalBolt='howl', digChain='burrows'), .85)


def centipede():
    m = Model('centipede', '晶殻の大百足', '長い体'); n = 9; z0, gap = .2, .62
    m.bone('body', '前の体', 'body', '', (0, .85, z0), .62)
    m.bone('neck1', '首の付け根', 'joint', 'body', (0, .95, .75), .55); m.bone('neck2', '首', 'joint', 'neck1', (0, 1.5, 1.2), .5)
    m.bone('head', '頭', 'head', 'neck2', (0, 2.0, 1.5), .6, (0, 0, .35)); m.bone('jaw', 'あご', 'joint', 'head', (0, 1.85, 1.75))
    for i in range(n): m.bone(f'seg{i+1}', f'胴{i+1}', 'tail', f'seg{i}' if i else 'body', (0, .82-.012*i, z0-.35-gap*i), .6 if i < 7 else .4)
    shell = scales('#6a3a86', '#2c1444', None, .3, '#ff9a3a', .25); under = flat('#d8a070', '#8a5248'); leg = grade('#c8703a', '#ff9a3a', '#ffe0a0')
    def plates(at, d, r, bone, i): # 殻1枚：上は硬い板、下は腹
        at, d = np.array(at), np.array(d)/np.linalg.norm(d); w = r*1.12
        m.loft([at-d*.40, at-d*.34, at, at+d*.30, at+d*.36], [(w*.8, r*.6, r*.4), (w*1.02, r*.92, r*.5), (w, r*.86, r*.52), (w*.9, r*.74, r*.48), (w*.6, r*.4, r*.3)], bone, lambda g: mix_to(shell(g), under(g).mean((0, 1)), step(.0, -.35, g.n[..., 1])), nv=22, nu=14, power=2.4)
        side = np.array([1, 0, 0]); up = np.cross(d, side); m.crystal(at+up*r*.7-d*.1, at+up*(r*1.05+.28+.12*((i*7) % 3))-d*.34, .12, bone, ICE if i % 2 else VIOLET, 6, texels=1.3)
        m.pair = True; m.spike(at+side*w*.86+up*r*.25-d*.2, at+side*(w*1.32)+up*r*.35-d*.52, .09, bone, grade('#3a1c54', '#ffb45a'), 7); m.pair = False
    legs = []
    def limb(root, bone, k, out=1.): # 1対の脚
        i = len(legs)+1; legs.append(i); x, y, z = root
        m.bone(f'legL{i}', f'左の脚{i}', 'leg', bone, (x, y, z)); m.bone(f'toeL{i}', f'左の足先{i}', 'foot', f'legL{i}', (x+.62*out, .28, z+k*.5))
        m.loft([(x-.12, y, z), (x+.34*out, y+.22, z+k*.2), (x+.66*out, .42, z+k*.45), (x+.84*out, .02, z+k*.6)], [.11, .1, .075, .012], [f'legL{i}', 2.1, f'toeL{i}'], leg, up=Z, nv=9, nu=12)
    front = [((0, .86, z0+.18), (0, .05, 1), 'body'), ((0, 1.02, .82), (0, .8, 1), 'neck1'), ((0, 1.42, 1.16), (0, 1.2, .8), 'neck1'), ((0, 1.82, 1.38), (0, 1.1, .75), 'neck2')]
    for i, (p, d, b) in enumerate(front): plates(p, d, .52-.03*max(0, i-1), b, i)
    limb((.42, .72, z0+.2), 'body', .5)
    for i in range(n):
        z = z0-.35-gap*i-.1; r = (.53-.012*i) if i < n-1 else .36; plates((0, .82-.012*i, z), (0, .01, 1), r, f'seg{i+1}', i+4)
        if i < n-1: limb((.42, .7-.01*i, z), f'seg{i+1}', .4-.14*i)
    m.pair = True
    # 首の小さな脚（前に構える）・尾のはさみ・触角・毒牙
    m.loft([(.36, 1.2, 1.1), (.78, 1.34, 1.35), (.84, 1.05, 1.7), (.66, .86, 1.95)], [.09, .08, .06, .01], 'neck1', leg, up=(0, 1, 0), nv=8)
    m.loft([(.33, 1.66, 1.4), (.72, 1.8, 1.7), (.74, 1.5, 2.02), (.56, 1.32, 2.2)], [.085, .075, .055, .01], 'neck2', leg, up=(0, 1, 0), nv=8)
    end = z0-.35-gap*(n-1); m.loft([(.14, .76, end-.3), (.42, .82, end-.8), (.5, .9, end-1.35), (.26, 1.0, end-1.75)], [.11, .1, .08, .01], f'seg{n}', leg, nv=9)
    m.loft([(.2, 2.28, 1.95), (.5, 2.85, 2.2), (.82, 3.05, 1.7), (1.05, 2.95, 1.0)], [.05, .042, .032, .008], 'head', grade('#5a2a78', '#ffb45a'), nv=8, nu=20)
    m.loft([(.3, 1.88, 1.92), (.52, 1.74, 2.3), (.36, 1.58, 2.66), (.08, 1.52, 2.76)], [.15, .13, .09, .01], 'jaw', grade('#4a1c5c', '#b44a5a', '#ffd890'), nv=10, nu=14)
    m.ball((.36, 2.2, 2.06), .11, 'head', eye('#ffc83a', '#3a0a10', .5), 14, texels=3); m.ball((.44, 2.12, 1.86), .07, 'head', eye('#ffc83a', '#3a0a10', .7), 10, texels=2)
    m.spike((.3, 2.32, 1.75), (.62, 2.7, 1.35), .11, 'head', grade('#3a1c54', '#ffb45a'), 8, curve=(.05, .08, 0)); m.pair = False
    m.loft([(0, 2.0, 1.42), (0, 2.06, 1.6), (0, 2.06, 1.95), (0, 1.98, 2.28), (0, 1.92, 2.42)], [(.36, .3), (.5, .34, .26), (.5, .34, .24), (.34, .22, .16), (.12, .08, .06)], 'head', shell, nv=26, power=2.3)
    m.crystal((0, 2.32, 1.75), (0, 2.95, 1.42), .13, 'head', ICE, 6)
    return m, motions.serpent('centipede', dict(poisonBite='lunge', tailSweep='whip', coilCrush='coil', fireBalls='spit', fireSweep='sweep', zigzag='charge', fireRain='howl'), n, 2, len(legs), 11)


def grados():
    m = Model('grados', '地底王グラドス', '二本足')
    stone = rock('#6f7488', '#33364a', '#9fb0b8', '#63e0ff', .7); dark = rock('#4c5064', '#232534', None, '#63e0ff', .5)
    lump = lambda k: lambda p: (fbm(p, 1.7)-.5)*k+(np.abs(fbm(p, 3.7)-.5)-.12)*k*.6
    m.bone('body', '腰', 'body', '', (0, 1.55, 0), .8); m.bone('chest', '胸', 'joint', 'body', (0, 1.95, 0), 1.2, (0, .7, .05))
    m.bone('head', '頭', 'head', 'chest', (0, 3.05, .45), .55, (0, .1, .25)); m.bone('jaw', 'あご', 'joint', 'head', (0, 2.95, .6))
    m.bone('armL', '左腕', 'leg', 'chest', (1.22, 2.85, .05), .6, (.2, -.5, .05)); m.bone('handL', '左の岩拳', 'joint', 'armL', (1.55, 1.75, .15), .75, (.05, -.75, .1))
    m.bone('thighL', '左もも', 'leg', 'body', (.55, 1.45, 0), .5, (0, -.4, 0)); m.bone('footL', '左足', 'foot', 'thighL', (.66, .75, .05), .5, (0, -.3, .1))
    F = dict(facet=True, texels=1.)
    m.loft([(0, 1.15, 0), (0, 1.45, 0), (0, 1.85, 0)], [(.5, .4), (.78, .6), (.72, .58)], 'body', dark, up=Z, nv=12, nu=6, bump=lump(.22), **F)
    m.loft([(0, 1.75, 0), (0, 2.2, .02), (0, 2.75, .02), (0, 3.15, 0), (0, 3.35, -.05)], [(.72, .6), (1.12, .86), (1.42, .98), (1.15, .8), (.5, .4)], 'chest', stone, up=Z, nv=18, nu=11, bump=lump(.4), **F)
    m.loft([(0, 2.92, .2), (0, 3.08, .45), (0, 3.1, .8), (0, 3.04, 1.0)], [(.44, .4), (.52, .44, .3), (.46, .36, .22), (.26, .16, .12)], 'head', stone, nv=12, nu=6, bump=lump(.12), **F)
    m.loft([(0, 2.82, .45), (0, 2.74, .8), (0, 2.76, 1.04)], [(.42, .12, .2), (.4, .1, .2), (.22, .08, .1)], 'jaw', dark, nv=10, nu=4, bump=lump(.08), **F)
    m.pair = True
    m.ball((.24, 3.1, .98), (.115, .065, .06), 'head', flat('#d8fbff', '#6fe6ff', 8), 8, texels=2)
    m.loft([(.1, 3.24, 1.0), (.26, 3.25, 1.02), (.46, 3.32, .86)], [.07, .1, .05], 'head', dark, nv=7, nu=3, **F) # まゆの岩
    for i in range(4): m.spike((.09+i*.09, 2.84, 1.0-i*.05), (.1+i*.09, 2.98, 1.04-i*.05), .045, 'jaw', grade('#8fa8b8', '#eafdff'), 5, facet=True)
    for i, (x, y, z, h, a) in enumerate([(.12, 3.4, .42, .75, .05), (.33, 3.36, .36, .6, .25), (.48, 3.25, .3, .42, .4)]): m.crystal((x, y-.1, z), (x+a, y+h, z-.18), .12, 'head', ICE, 6, texels=1.6) # 結晶の冠
    m.pair = False
    m.loft([(1.0, 3.0, 0), (1.35, 2.85, .02), (1.5, 2.35, .06), (1.56, 1.8, .12)], [(.5, .5), (.6, .56), (.42, .42), (.36, .36)], 'armL', stone, up=Z, nv=12, nu=8, bump=lump(.25), **F)
    m.loft([(1.55, 1.95, .1), (1.6, 1.5, .15), (1.64, 1.0, .2), (1.64, .62, .22), (1.62, .42, .22)], [(.34, .34), (.54, .52), (.72, .66), (.66, .62), (.3, .3)], 'handL', stone, up=Z, nv=14, nu=9, bump=lump(.3), **F)
    for i in range(3): m.loft([(1.32+i*.28, .62, .62), (1.32+i*.28, .4, .84), (1.33+i*.27, .26, .7)], [.17, .18, .1], 'handL', dark, up=(1, 0, 0), nv=7, nu=3, **F)
    for (x, y, z, dx, dy, dz, r) in [(1.3, 3.25, -.05, .25, .95, -.2, .22), (1.6, 3.15, .1, .6, .62, 0, .17), (1.12, 3.3, -.3, .02, .7, -.45, .17), (1.55, 3.05, -.3, .5, .4, -.5, .14)]: m.crystal((x, y-.12, z), (x+dx, y+dy, z+dz), r, 'armL', ICE, 6, texels=1.3)
    for (x, y, z, dx, dy, dz, r) in [(2.0, 1.25, .1, .5, .25, -.05, .15), (2.02, .9, .2, .55, 0, .05, .16), (1.95, 1.6, 0, .4, .4, -.15, .12)]: m.crystal((x, y, z), (x+dx, y+dy, z+dz), r, 'handL', VIOLET, 6)
    m.loft([(.5, 1.55, 0), (.6, 1.2, .02), (.66, .75, .05)], [(.42, .42), (.44, .44), (.34, .34)], 'thighL', dark, up=Z, nv=11, nu=6, bump=lump(.2), **F)
    m.loft([(.66, .95, .05), (.68, .55, .05), (.7, .2, .1), (.7, .02, .12)], [(.36, .38), (.46, .46), (.5, .58, .46), (.5, .6, .46)], 'footL', stone, up=Z, nv=12, nu=7, bump=lambda p: lump(.18)(p)*step(.02, .3, p[..., 1]), **F)
    rng = np.random.default_rng(3)
    for i in range(16): # 背中の結晶
        x, y = (rng.random()-.5)*1.9, 2.1+rng.random()*1.15; h = .5+rng.random()*.75; m.crystal((x*.8, y, -.55), (x*1.35, y+h*.75, -.75-h*.7), .13+h*.09, 'chest', ICE if i % 3 else VIOLET, 6, texels=1.2)
    m.crystal((0, 2.35, .72), (0, 2.42, 1.22), .3, 'chest', ('#3fb8e8', '#aef4ff', '#ffffff'), 6, texels=1.6) # 胸の核
    return m, motions.biped('grados', dict(armSwings='hooks', armSpin='spin', crystalLine='slam', rockThrow='throw', crossRift='slam', cavernFall='call', kingsWrath='leap'), .85)


BOSSES = [mole, centipede, grados]
