"""ステージ6〜8のボス"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix, mix_to, step, fbm, shade, hexc, noise
import motions, shapes
from shapes import Z, tint, stripes, horn, ears, spines

LAVA = ('#5a1408', '#ff5a1a', '#ffd86a'); FROST = ('#5a9ac8', '#b8ecff', '#ffffff'); BONE = ('#a89878', '#e8dcc0', '#fffbea')
cracks = lambda coat, color, cut=.62, size=3.2: tint(coat, color, lambda g: step(cut, cut+.08, 1-np.abs(fbm(g.p, size)*2-1)*2.4+.1))


def dragon(id, name, coat, membrane, horns, H=1.75, spikes=LAVA, iris='#ffd23a', claw=('#2a1a18', '#d8c0a0')):
    m = Model(id, name, '四つ足の竜')
    P = shapes.beast(m, coat, H=H, L=1.45, W=.95, B=1.02, neck=(1.15, .85), nr=.55, skull=.56, snout=.95, sr=.33, leg=.36, foot=.36, claw=claw, tail=(4, .95, .5, -.18), iris=iris, teeth=7)
    shapes.wings(m, (.75, P['back']-.25, .75), 4.6, membrane, coat, thick=.15, rise=1.15, tears=.10); hy, hz = P['head']; m.pair = True
    horn(m, (.3, hy+.3, hz), (.62, hy+.95, hz-1.15), .16, horns, curve=(.12, .28, 0)); horn(m, (.42, hy+.05, hz-.1), (.85, hy+.15, hz-.75), .1, horns, curve=(.1, .05, 0)); horn(m, (.2, hy+.28, hz+.75), (.24, hy+.55, hz+.72), .07, horns, curve=(0, 0, .05)); m.pair = False
    for i in range(15): # 背びれのとげ
        z = 1.75-i*.36; y = P['back']-.12-(0 if abs(z) < 1.3 else (abs(z)-1.3)*.28); h = .5*math.sin((i+2)/17*math.pi)+.16; b = 'body' if z > -1.75 else f'tail{min(4, int((-z-1.75)/.95)+1)}'; m.spike((0, y, z), (0, y+h, z-h*.75), .13+h*.1, b, grade(*spikes), 6)
    return m, P


def volcano_dragon():
    base = scales('#5a2a26', '#221014', '#c86a34', .26, '#ff6a1a', .4); coat = cracks(base, '#ff7a22', 1.0)
    m, P = dragon('volcano_dragon', '炎獄竜ヴォルカノス', coat, flat('#a83a1c', '#4a1410', 2.), ('#1c1214', '#6a2a1c', '#ffb04a')); return m, motions.of('volcano_dragon')


def frost_wyvern():
    coat = scales('#9cc4dc', '#4a7ca4', '#f0faff', .24, '#ffffff', .3)
    m, P = dragon('frost_wyvern', '永冬竜フロストレイン', coat, flat('#c8ecfa', '#6aa4d0', 2.), ('#3a6a94', '#a8e0f8', '#ffffff'), H=1.65, spikes=FROST, iris='#6ae8ff', claw=('#4a7ca4', '#f4ffff'))
    rng = np.random.default_rng(4)
    for i in range(12): x = (rng.random()-.5)*1.2; z = 1.1-rng.random()*2.2; m.crystal((x, P['back']-.35-abs(x)*.35, z), (x*1.7, P['back']+.3+rng.random()*.4, z-.4), .13, 'body', FROST, 6)
    return m, motions.of('frost_wyvern')


def bone_dragon():
    m = Model('bone_dragon', '冥府の骨竜', '骨の竜'); bone = flat('#d8ccb0', '#7a6a58', 4.); dark = flat('#3a2458', '#1a1028', 3.); soul = ('#4a1aa0', '#a06aff', '#f0e0ff'); H = 1.8
    P = shapes.beast(m, bone, H=H, L=1.4, W=.9, B=.42, neck=(1.2, .9), nr=.24, skull=.56, snout=1.0, sr=.3, leg=.17, foot=.27, claw=('#4a3a34', '#e8dcc0'), tail=(4, 1., .24, -.16), iris='#b87aff', slit=.9, teeth=8, mouth='#2a1038', radius=1.5)
    shapes.wings(m, (.6, P['back']+.1, .7), 4.5, flat('#4a2a72', '#1c0f30', 2.), bone, thick=.12, rise=1.2, tears=.42); hy, hz = P['head']; y = P['back']
    for i in range(7): # あばら骨
        z = 1.15-i*.36; w = 1.0-.05*(i-2)**2; m.pair = True; m.loft([(.08, y, z), (w*.72, y-.12, z-.06), (w, y-.75, z-.1), (w*.72, y-1.35, z+.02), (.2, y-1.5, z+.12)], [.1, .095, .085, .07, .03], 'body', bone, up=Z, nv=8, nu=18); m.pair = False
    for i in range(20): # 背骨のとげ
        z = 2.0-i*.33; b = 'neck' if z > 1.5 else 'body' if z > -1.75 else f'tail{min(4, int((-z-1.75)/1.)+1)}'; yy = y+(z-1.35)*.7 if z > 1.35 else y-max(0, -z-1.5)*.17; m.spike((0, yy-.05, z), (0, yy+.42, z-.2), .12, b, grade(*BONE), 5)
    m.crystal((0, H+.05, .75), (0, H+.05, -.1), .36, 'body', soul, 7, texels=1.6); m.ball((0, H+.1, .3), (.42, .42, .55), 'body', flat('#8a4af0', '#4a1aa0', 3.), 12)
    m.pair = True; horn(m, (.3, hy+.3, hz-.1), (.8, hy+.75, hz-1.2), .15, ('#4a3a34', '#b8a888', '#fffbea'), curve=(.2, .3, 0)); horn(m, (.36, hy+.1, hz-.2), (.9, hy-.05, hz-.9), .1, ('#4a3a34', '#e8dcc0'), curve=(.15, .1, 0)); m.ball((.3, hy+.16, hz+.33), (.13, .12, .13), 'head', dark, 10); m.ball((.35, hy+.16, hz+.4), .075, 'head', flat('#d8a8ff', '#a05aff'), 8); m.pair = False
    return m, motions.of('bone_dragon')


def felgnas():
    m = Model('felgnas', '熔鉄の魔獣フェルグナス', '四つ足'); iron = cracks(rock('#4a4448', '#1e1a1e', '#7a6a64', '#ff6a1a', .7), '#ff7a22', .99); hide = fur('#3a2a2c', '#181014', '#6a3a2c')
    P = shapes.beast(m, hide, H=1.6, L=1.35, W=1.02, B=1.18, neck=(.75, .15), nr=.8, skull=.7, snout=.62, sr=.42, leg=.44, foot=.4, tail=(3, .6, .24, -.1), iris='#ffb030', slit=.7, eyes=(.66, .32, .42), legcoat=iron, claw=('#1e1a1e', '#ff9a4a')); hy, hz = P['head']; y = P['back']
    for i, (z, w, h) in enumerate([(1.35, .95, .62), (.75, 1.12, .7), (.05, 1.12, .66), (-.65, 1.02, .58), (-1.25, .8, .46)]): # 重なった鉄の甲
        m.ball((0, y-.38, z), (w, h, .52), 'body', iron, 11, facet=True, bump=lambda p: (fbm(p, 2.2)-.5)*.2)
        m.crystal((0, y+.1, z), (0, y+.62+.1*(i % 2), z-.3), .17, 'body', LAVA, 6)
    m.pair = True
    m.loft([(.42, hy+.3, hz-.05), (1.0, hy+.42, hz+.05), (1.45, hy+.75, hz+.55), (1.35, hy+1.15, hz+1.15)], [.27, .25, .17, .015], 'head', grade('#1e1a1e', '#5a3028', '#ff7a22', '#ffe08a'), nv=12, nu=26); m.loft([(.35, hy-.25, hz+.75), (.62, hy-.4, hz+1.15), (.55, hy-.1, hz+1.55)], [.13, .1, .012], 'head', grade('#3a2420', '#ffb45a'), nv=9, nu=12)
    for z in (.95, -1.15): m.ball((1.0, 1.55, z), (.34, .46, .46), 'armL' if z > 0 else 'thighL', iron, 9, facet=True)
    m.pair = False; m.ball((0, hy+.36, hz+.25), (.5, .2, .6), 'head', iron, 9, facet=True); return m, motions.of('felgnas')


def snake(id, name, coat, belly, n=9, r=.52, iris='#ffd23a', hood=0., horns=None, fang=.34, raise_=1.5):
    m = Model(id, name, '長い体'); gap = .66; skin = lambda g: mix_to(coat(g), belly, step(-.25, -.62, g.n[..., 1]))
    m.bone('body', '前の体', 'body', '', (0, r*1.05, .2), r*1.35); m.bone('neck1', '首の付け根', 'joint', 'body', (0, r*1.2, .85), r*1.2, (0, .3, .1)); m.bone('neck2', '首', 'joint', 'neck1', (0, raise_*.72, 1.25), r*1.1, (0, .25, .05)); m.bone('head', '頭', 'head', 'neck2', (0, raise_+.45, 1.5), r*1.25, (0, 0, .4)); m.bone('jaw', 'あご', 'joint', 'head', (0, raise_+.36, 1.68))
    for i in range(n): m.bone(f'seg{i+1}', f'胴{i+1}', 'tail', f'seg{i}' if i else 'body', (0, r, -.2-gap*i), r*1.25 if i < 7 else .3)
    pts = [(0, r*(1-(i/n)**2.2*.75), -.2-gap*i) for i in range(n, -1, -1)]+[(0, r*1.05, .35), (0, r*1.35, .9), (0, raise_*.72, 1.25), (0, raise_+.1, 1.38), (0, raise_+.45, 1.5)]
    rad = [max(.03, r*(1-(i/n)**2.4)) for i in range(n, -1, -1)]+[r*1.02, r*.98, (r*(.9+hood), r*.8), (r*(.82+hood*.7), r*.74), (r*.72, r*.68)]
    spec = [f'seg{n}']; [spec.extend([n-i+.5, f'seg{i}']) for i in range(n-1, 0, -1)]; spec += [n+.4, 'body', n+1.6, 'neck1', n+2.7, 'neck2', n+4.6, 'head']; m.loft(pts, rad, spec, skin, nv=26, nu=(n+4)*6)
    hy, hz = raise_+.48, 1.5; mouth = lambda g: np.where((g.n[..., 1] > .4)[..., None], np.array(flat('#c8405a')(g)), coat(g))
    m.loft([(0, hy, hz-.15), (0, hy+.06, hz+.2), (0, hy, hz+.7), (0, hy-.06, hz+1.12)], [(.36, .32), (.62, .36, .26), (.46, .25, .15), (.2, .12, .08)], 'head', coat, nv=26, nu=22); m.loft([(0, hy-.2, hz+.1), (0, hy-.22, hz+.6), (0, hy-.17, hz+1.05)], [(.5, .05, .17), (.42, .05, .14), (.16, .03, .07)], 'jaw', mouth, nv=20, nu=16)
    m.pair = True; m.ball((.42, hy+.2, hz+.42), .12, 'head', eye(iris, slit=.3), 14, texels=3); m.spike((.24, hy-.1, hz+.92), (.22, hy-.1-fang, hz+.86), .055, 'head', grade('#fffbea', '#ffffff'), 7, curve=(0, 0, .06)); m.spike((.2, hy-.2, hz+.85), (.2, hy-.03, hz+.86), .035, 'jaw', grade('#e8dcc0', '#fff8e8'), 6)
    if horns: horn(m, (.36, hy+.26, hz+.26), (.52, hy+.66, hz+.06), .11, horns, curve=(.02, .06, .06))
    m.pair = False; m.loft([(0, hy-.13, hz+.9), (0, hy-.12, hz+1.3), (0, hy-.05, hz+1.6)], [(.05, .015), (.045, .012), (.01, .008)], 'jaw', flat('#e0384a'), nv=6, nu=8); return m, (hy, hz)


def crimson_serpent():
    coat = cracks(scales('#a82a24', '#3a0c14', None, .2, '#ff9a3a', .35), '#ff8a2a', 1.0); m, (hy, hz) = snake('crimson_serpent', '紅蓮の大蛇', coat, '#f0b060', 10, .56, hood=.55, horns=('#2a0c10', '#ff9a3a', '#ffe8a0'), raise_=1.75)
    for i in range(26): z = .55-i*.26; k = max(0, i/26); b = 'body' if z > -.2 else f'seg{min(10, int((-z-.2)/.66)+1)}'; y = .56*(2-(max(0, -z-.2)/6.6)**2.2*1.75); m.spike((0, y-.06, z), (0, y+.34*(1-k*.7), z-.2), .11*(1-k*.6), b, grade(*LAVA), 5)
    return m, motions.serpent('crimson_serpent', None, 10, 2, 0, 13)


def ice_ape():
    m = Model('ice_ape', '氷嶺の剛猿', '二本足'); coat = fur('#dce8f2', '#8aa4c0', '#ffffff', (6, 9, 6)); skin = flat('#5a6a88', '#38445e', 4.)
    m.bone('body', '腰', 'body', '', (0, 1.45, 0), .85); m.bone('chest', '胸', 'joint', 'body', (0, 1.8, .05), 1.15, (0, .6, .15)); m.bone('head', '頭', 'head', 'chest', (0, 2.85, .5), .58, (0, .1, .2)); m.bone('jaw', 'あご', 'joint', 'head', (0, 2.72, .75))
    m.bone('armL', '左腕', 'leg', 'chest', (1.05, 2.62, .15), .55, (.15, -.5, .1)); m.bone('handL', '左の大拳', 'joint', 'armL', (1.38, 1.6, .25), .6, (.02, -.8, .15)); m.bone('thighL', '左もも', 'leg', 'body', (.5, 1.3, 0), .5, (.05, -.3, .05)); m.bone('footL', '左足', 'foot', 'thighL', (.66, .7, .12), .42, (0, -.3, .1))
    shag = lambda k: lambda p: (fbm(p*np.array([1, .45, 1]), 6)-.5)*k
    m.loft([(0, 1.0, -.05), (0, 1.35, 0), (0, 1.8, .05), (0, 2.4, .1), (0, 2.8, .1), (0, 3.02, .05)], [(.5, .42), (.86, .7), (.98, .8), (1.22, .92), (.98, .74), (.42, .4)], ['body', 1.7, 'chest'], coat, up=Z, nv=36, nu=34, bump=shag(.2)); m.loft([(0, 1.9, .72), (0, 2.35, .95), (0, 2.65, .82)], [(.4, .12), (.62, .15), (.4, .1)], 'chest', skin, up=Z, nv=16, nu=10)
    m.loft([(0, 2.6, .3), (0, 2.95, .5), (0, 3.2, .48), (0, 3.42, .38)], [(.5, .42), (.56, .52), (.46, .44), (.12, .12)], 'head', coat, up=Z, nv=24, nu=16, bump=shag(.1)); m.loft([(0, 2.78, .72), (0, 2.95, .98), (0, 3.12, .9)], [(.3, .2), (.4, .16), (.34, .1)], 'head', skin, up=Z, nv=18, nu=10); m.loft([(0, 2.66, .7), (0, 2.6, 1.0), (0, 2.7, 1.14)], [(.34, .1, .14), (.36, .06, .15), (.2, .05, .1)], 'jaw', skin, nv=16, nu=10)
    m.pair = True; m.ball((.16, 3.02, 1.05), .07, 'head', eye('#6ae0ff', slit=.8), 12, texels=3); m.loft([(.03, 3.12, 1.08), (.2, 3.15, 1.08), (.36, 3.08, .92)], [.06, .085, .04], 'head', skin, nv=8, nu=6); m.spike((.16, 2.68, 1.05), (.18, 2.92, 1.12), .055, 'jaw', grade('#e8dcc0', '#fff'+'fff'), 7); m.pair = False
    m.loft([(.8, 2.75, .1), (1.12, 2.6, .15), (1.32, 2.05, .2), (1.4, 1.6, .25)], [(.46, .48), (.5, .52), (.36, .38), (.33, .33)], 'armL', coat, up=Z, nv=22, nu=20, bump=shag(.14)); m.loft([(1.38, 1.75, .24), (1.44, 1.2, .3), (1.44, .7, .36), (1.44, .5, .38)], [(.34, .34), (.46, .48), (.4, .42), (.28, .3)], 'handL', coat, up=Z, nv=22, nu=18, bump=shag(.14)); m.ball((1.44, .4, .42), (.33, .3, .36), 'handL', skin, 12)
    for i in range(4): m.loft([(1.22+i*.15, .42, .62), (1.22+i*.15, .22, .78), (1.23+i*.14, .1, .62)], [.09, .095, .06], 'handL', skin, up=(1, 0, 0), nv=8, nu=7)
    m.loft([(.42, 1.4, 0), (.58, 1.05, .08), (.68, .65, .12)], [(.46, .5), (.44, .46), (.28, .3)], 'thighL', coat, up=Z, nv=20, nu=14, bump=shag(.12)); m.loft([(.67, .78, .1), (.7, .42, .08), (.7, .14, .1)], [.3, .27, .24], 'footL', coat, up=Z, nv=18, nu=12, bump=shag(.1)); m.loft([(.7, .1, -.2), (.71, .13, .2), (.72, .08, .62)], [(.2, .1), (.27, .13, .11), (.16, .06, .07)], 'footL', skin, nv=14, nu=10)
    rng = np.random.default_rng(6)
    for i in range(20): a = (rng.random()-.5)*2.4; y = 2.0+rng.random()*1.0; m.crystal((math.sin(a)*.8, y, -math.cos(a)*.62), (math.sin(a)*1.3, y+.55+rng.random()*.5, -math.cos(a)*1.15), .14+rng.random()*.06, 'chest', FROST, 6)
    for x, y, z in ((1.25, 2.95, .1), (1.45, 2.7, 0), (1.15, 3.0, -.2)): m.crystal((x, y-.15, z), (x+.35, y+.5, z-.1), .16, 'armL', FROST, 6)
    for i in range(5): m.crystal((1.72, 1.45-i*.17, .2), (2.05, 1.6-i*.17, .1), .09, 'handL', FROST, 6)
    C = motions.chest_beat(motions.of('ice_ape'), .7, 2., 'roar'); motions.chest_beat(C, .35, 1.05, 'ring'); up = lambda a, b, d, w=0.: [(0, 1), (a, w), (b, w), (d, 1)] # 技の間だけ体を起こす
    return m, motions.gorilla(C, motions.fours('ice_ape', (.68, .2), (0, .05), 1.34, 1.45, .35), dict(stomp=up(.6, 1.5, 2.3), butt=up(.4, .85, 1.5, .5), roar=up(.65, 2, 2.45), flinch=[(0, 1), (.14, .7), (.6, 1)], fall=[(0, 1), (.4, 0), (.86, 0)], defeat=[(0, 1), (.9, 0)], claws=up(.35, 1.2, 1.8, .45), spin=up(.5, 1.6, 2.2, .3), balls=up(.7, 1.5, 2.4), line=up(.7, 1.5, 2.6), ring=up(.35, 1.6, 2.7), leap=up(.45, 1.9, 2.5, .1), rain=up(.7, 3, 4)), .75)


def eternal_beast():
    m = Model('eternal_beast', '永久凍土の巨象', '四つ足'); coat = fur('#7a5a48', '#3a2620', '#5a4438', (5, 10, 5)); ivory = ('#8a7a60', '#e8dcc0', '#c8f0ff')
    P = shapes.beast(m, coat, H=1.9, L=1.35, W=.95, B=1.32, neck=(.65, .45), nr=.85, skull=.85, snout=.3, sr=.4, leg=.52, foot=.44, hoof=False, toes=4, claw=('#5a4a40', '#a89888'), tail=(2, .5, .13, -.3), iris='#8ae0ff', slit=1., teeth=0, eyes=(.74, .15, .5), body=[(-1.3, -.05, .3), (-1.02, .05, .82), (-.4, .08, .96), (.3, .14, 1.02), (.85, .3, 1.0), (1.15, .3, .74)]); hy, hz = P['head']; m.bone('trunk1', '鼻', 'joint', 'head', (0, hy-.25, hz+.85)); m.bone('trunk2', '鼻の先', 'joint', 'trunk1', (0, hy-1.2, hz+1.15))
    m.loft([(0, hy, hz+.5), (0, hy-.3, hz+.95), (0, hy-.95, hz+1.15), (0, hy-1.6, hz+1.15), (0, hy-2.1, hz+1.4), (0, hy-2.15, hz+1.7)], [(.44, .42), (.38, .36), (.28, .27), (.22, .21), (.17, .16), (.12, .11)], ['head', 1, 'trunk1', 2.4, 'trunk2'], tint(coat, '#4a382e', lambda g: step(.3, .7, np.sin(g.p[..., 1]*26)*.5+.5)*.6), up=(0, 0, 1), nv=18, nu=40)
    m.ball((0, hy+.55, hz-.05), (.6, .62, .62), 'head', coat, 16, bump=lambda p: (fbm(p, 5)-.5)*.16); m.pair = True
    m.loft([(.38, hy-.35, hz+.75), (.62, hy-.95, hz+1.35), (.95, hy-1.1, hz+2.15), (.92, hy-.55, hz+2.85), (.55, hy+.05, hz+3.0)], [.17, .165, .14, .09, .015], 'head', grade(*ivory), nv=14, nu=34); m.loft([(.68, hy+.35, hz+.05), (1.2, hy+.2, hz-.2), (1.4, hy-.45, hz-.25)], [(.14, .3), (.08, .5), (.04, .2)], 'head', coat, up=(0, 1, 0), nv=14, nu=12); m.pair = False
    for i in range(46): # 長い毛のすそ
        a = i/46*math.tau; x, z = math.cos(a)*1.12, math.sin(a)*1.4+.05; m.loft([(x*.92, 1.95, z*.95), (x*1.08, 1.45, z*1.02), (x*1.02, .85+.15*(i % 3), z)], [(.17, .09), (.15, .07), (.015, .01)], 'body', coat, up=Z, nv=7, nu=8)
    rng = np.random.default_rng(7)
    for i in range(16): x = (rng.random()-.5)*1.5; z = 1.1-rng.random()*2.3; y = P['back']-.15-abs(x)*.42; m.crystal((x, y-.1, z), (x*1.5, y+.5+rng.random()*.6, z-.25), .18, 'body', FROST, 6)
    C = motions.of('eternal_beast'); motions.swing(C, 'trunk1', 12, .7); motions.swing(C, 'trunk2', 18, .9); return m, C


def yomi_samurai():
    m = Model('yomi_samurai', '黄泉の怨霊武者', '二本足の武者'); plate = scales('#4a2430', '#1a0e18', None, .13, '#c84a5a', .25); cloth = flat('#2a2038', '#120c1c', 3.); dead = flat('#6a7a78', '#3a4648', 5.); gold = flat('#c8a050', '#6a4a20', 4.)
    P = shapes.human(m, tall=1.12, bulk=1.2, skin=dead, chest=plate, legs=cloth, boots=flat('#2a2028'), arms=plate); s = 1.12
    for i in range(9): a = i/9*math.tau; x, z = math.sin(a)*.48, math.cos(a)*.36; m.loft([(x*.8, 1.75*s, z*.8), (x*1.08, 1.45*s, z*1.1), (x*1.28, 1.02*s, z*1.35)], [(.2, .04), (.23, .045), (.25, .03)], 'body', plate, up=(math.cos(a), 0, -math.sin(a)), nv=8, nu=10, power=3.) # 草摺
    m.pair = True; m.loft([(.42, 2.42*s, 0), (.8, 2.3*s, 0), (.95, 1.75*s, 0)], [(.05, .3), (.07, .36), (.05, .34)], 'armL', plate, up=(0, 1, 0), nv=12, nu=12, power=3.); m.pair = False # 大袖
    y = 2.72*s; m.ball((0, y, .05), (.3, .34, .31), 'head', dead, 14); m.loft([(0, y+.02, -.02), (0, y+.2, 0), (0, y+.42, 0), (0, y+.5, 0)], [(.42, .42), (.38, .38), (.24, .24), (.03, .03)], 'head', plate, up=Z, nv=18, nu=10); m.loft([(0, y-.22, -.12), (0, y+.05, -.06)], [(.62, .52), (.4, .4)], 'head', plate, up=Z, nv=18, nu=5) # 兜としころ
    m.ball((0, y-.08, .24), (.24, .2, .14), 'head', flat('#8a1c24', '#3a0a10', 6.), 12); m.pair = True; m.ball((.11, y+.03, .31), (.06, .03, .03), 'head', flat('#ffe08a', '#ff5a3a'), 8, texels=3); m.spike((.1, y-.16, .34), (.12, y-.02, .4), .025, 'head', grade('#e8dcc0', '#ffffff'), 5); m.loft([(.04, y+.26, .34), (.32, y+.52, .38), (.42, y+.95, .3)], [(.03, .07), (.03, .07), .01], 'head', gold, nv=8, nu=10); m.pair = False
    for i in range(12): a = (i-5.5)*.24; m.loft([(math.sin(a)*.24, y-.15, -.26*math.cos(a)), (math.sin(a)*.45, y-.7, -.42), (math.sin(a)*.5, y-1.25-.1*(i % 3), -.5)], [.045, .04, .006], 'head', flat('#1a1420', '#0c0810'), up=Z, nv=6, nu=9)
    shapes.blade(m, (-.78, 1.18*s, .1), (0, .28, 1), 2.5, .085, grade('#5a4a7a', '#b8c0d8', '#f4f8ff'), curve=.28, guard='#c8a050'); m.loft([(.5, 1.75*s, .25), (.62, 1.45*s, -.5), (.66, 1.3*s, -1.25)], [.05, .055, .045], 'body', flat('#3a1420', '#1a0a10'), nv=8, nu=10)
    for i in range(7): a = i*2.4; x, z = math.sin(a)*.85, math.cos(a)*.75-.2; m.loft([(x, .9+.25*(i % 3), z), (x*1.1, 1.25+.25*(i % 3), z-.1), (x*.95, 1.75+.25*(i % 3), z-.15)], [.11, .08, .008], 'body', grade('#3a5ad8', '#7ad0ff', '#e8ffff'), up=Z, nv=8, nu=8) # 人魂
    return m, motions.of('yomi_samurai')


def abyss_spider():
    m = Model('abyss_spider', '冥府の大蜘蛛', '八本脚'); coat = fur('#3a2a4a', '#140c1e', '#6a4a7a', (7, 7, 7)); mark = tint(coat, '#c04aff', lambda g: step(.72, .8, np.sin(g.p[..., 0]*4)*np.sin(g.p[..., 2]*3.4+.6)*step(.1, .5, g.n[..., 1])))
    shapes.spider(m, mark, stripes(coat, '#8a4ac8', 7., .55, 0), R=.95, H=1.3, reach=2.75, abd=1.45, eyes='#c86aff', fang=('#140c1e', '#a04ad8', '#f0c8ff'), r=.17, jaw=.55); y = 1.3
    m.ball((0, y+1.38, -2.05), (.5, .42, .55), 'abd', flat('#d8ccb0', '#8a7a64', 5.), 12); m.pair = True; m.ball((.19, y+1.5, -1.62), (.13, .14, .1), 'abd', flat('#1a0c28', '#1a0c28'), 9) # 背中のどくろ模様
    for i in range(6): m.spike((.5+.1*i, y+1.05-.1*i, -1.4-i*.28), (1.0+.1*i, y+1.6-.1*i, -1.7-i*.32), .1, 'abd', grade('#2a1838', '#b85aff'), 6)
    m.pair = False; return m, motions.of('abyss_spider')


BOSSES = [volcano_dragon, felgnas, crimson_serpent, ice_ape, frost_wyvern, eternal_beast, yomi_samurai, abyss_spider, bone_dragon]
