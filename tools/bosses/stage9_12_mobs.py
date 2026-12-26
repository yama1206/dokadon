"""ステージ9〜12の雑魚"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix_to, step, fbm, noise
import motions, shapes
from shapes import Z, tint, stripes, horn, ears, spines
from stage6_8_mobs import mobm


# ---------- 砂漠・荒野 ----------
def camel():
    m = mobm('camel', 'ヒトコブラクダ', '四つ足', 2.15); coat = fur('#c89a5c', '#8a6234', '#e8c890', (6, 8, 4)); P = shapes.beast(m, coat, H=1.55, L=.95, W=.5, B=.72, neck=(1.0, .95), nr=.3, skull=.36, snout=.5, sr=.2, leg=.2, foot=.2, hoof=True, tail=(2, .4, .07, -.3), iris='#3a2414', slit=1., teeth=0, eyes=(.74, .35, .25)); hy, hz = P['head']
    m.loft([(0, 1.9, -.1), (0, 2.3, -.1), (0, 2.65, -.12), (0, 2.88, -.14), (0, 2.94, -.15)], [(.5, .82), (.42, .62), (.3, .4), (.16, .2), .03], 'body', coat, up=Z, nv=22, nu=20); ears(m, (.2, hy+.24, hz-.05), (.34, hy+.46, hz-.1), .1, coat)
    for i in range(14): a = i*2.4; m.spike((math.sin(a)*.14, 2.75, -.12+math.cos(a)*.14), (math.sin(a)*.26, 3.1, -.2+math.cos(a)*.26), .07, 'body', fur('#8a6234', '#5a3c1c'), 5)
    return m, motions.quad_mob(1.)


def upright(C):
    """気づくまで、後ろ足で立って見張る"""
    C['hide'] = motions.loop(3, {'body': lambda t: (-64, 0, 0), 'neck': lambda t: (30, 0, 0), 'head': lambda t: (28, 34*motions.sn(t), 0), 'arm*': lambda t: (46, 0, 0), 'hand*': lambda t: (-30, 0, 0), 'thigh*': lambda t: (62, 0, 0), 'foot*': lambda t: (4, 0, 0), 'tail1': lambda t: (44, 0, 0)}, [(0, .3), (3, .3)]); return C


def meerkat():
    m = mobm('meerkat', 'ミーアキャット', '四つ足', 1.15); coat = stripes(fur('#d8b07a', '#a07844', '#f0dcb0', (8, 8, 4)), '#8a6034', 11., .55); P = shapes.beast(m, coat, H=.72, L=.95, W=.32, B=.42, neck=(.42, .3), nr=.28, skull=.36, snout=.32, sr=.13, leg=.14, foot=.13, tail=(4, .42, .11, .02), iris='#2a1a10', slit=1., teeth=2, claw=('#3a2a20', '#1a1210')); hy, hz = P['head']
    m.pair = True; m.ball((.22, hy+.1, hz+.12), (.1, .13, .12), 'head', flat('#3a2820'), 9); m.pair = False; ears(m, (.26, hy+.16, hz-.08), (.36, hy+.3, hz-.12), .09, flat('#3a2820'), inner='#3a2820'); return m, upright(motions.quad_mob(1.2, 'swipes', .8))


def locust():
    m = mobm('locust', 'サバクトビバッタ', '飛ぶ', 1.5, 2); coat = tint(scales('#c8a23c', '#7a5a20', None, .2, '#f0e08a', .2), '#4a3418', lambda g: step(.55, .65, noise(g.p, 5))*.8); leg = grade('#a87c2c', '#e8c868')
    m.bone('body', '体', 'body', '', (0, .8, 0), .6); m.bone('head', '頭', 'head', 'body', (0, .95, .75), .42, (0, 0, .1)); m.bone('jaw', 'あご', 'joint', 'head', (0, .75, 1.0))
    m.loft([(0, .72, -1.7), (0, .74, -1.2), (0, .78, -.5), (0, .86, .2), (0, .95, .7)], [(.06, .06), (.2, .22), (.3, .34), (.38, .44), (.32, .4)], 'body', coat, nv=20, nu=26, bump=lambda p: .02*np.sin(p[..., 2]*24)); m.loft([(0, 1.02, .55), (0, 1.02, .85), (0, .78, 1.08), (0, .6, 1.05)], [(.26, .28), (.3, .3), (.23, .2), (.1, .08)], 'head', coat, nv=18, nu=16); m.ball((0, .62, 1.02), (.14, .1, .1), 'jaw', flat('#5a3a1c'), 9)
    m.pair = True; m.ball((.25, 1.08, .92), (.12, .16, .13), 'head', eye('#c84a2a', slit=1.), 12, texels=2.5); m.loft([(.08, 1.24, .95), (.24, 1.6, 1.25), (.36, 1.72, 1.7)], [.03, .024, .008], 'head', leg, nv=6, nu=9); m.pair = False
    m.bone('wingL', '左の羽', 'wing', 'body', (.2, 1.05, .3)); m.bone('tipL', '左の羽の先', 'wing', 'wingL', (.95, 1.1, .1)); wing = lambda g: mix_to(flat('#f0dca0', '#c8a868')(g), '#5a4020', step(.62, .7, noise(g.p, 4.5))*.8)
    m.sheet([[(.18+1.75*u, 1.05+.12*math.sin(u*2.4), .38-.1*u-v*(1.2*math.sin(min(1, u*.9+.18)*2.6)+.12)) for v in np.linspace(0, 1, 6)] for u in np.linspace(0, 1, 11)], ['wingL', 4, 'tipL'], wing)
    m.bone('thighL', '左の跳び脚', 'leg', 'body', (.3, .8, -.2)); m.bone('footL', '左の跳び脚の先', 'foot', 'thighL', (.55, 1.45, -1.05)); m.loft([(.28, .75, -.15), (.46, 1.2, -.65), (.55, 1.45, -1.05)], [(.1, .1), (.13, .19), .05], 'thighL', coat, nv=11, nu=12); m.loft([(.55, 1.45, -1.05), (.6, .7, -1.25), (.62, .05, -1.4)], [.05, .035, .03], 'footL', leg, up=Z, nv=7, nu=10)
    m.pair = True
    for z in (.15, .5): m.loft([(.24, .62, z), (.62, .72, z+.1), (.72, .05, z+.22)], [.05, .04, .015], 'body', leg, up=Z, nv=6, nu=10)
    m.pair = False; return m, motions.flyer(.22, flap=30)


def hedgehog():
    m = mobm('hedgehog', '砂漠ハリネズミ', '四つ足', .82); coat = fur('#e8d4b0', '#b89868', '#f8ecd4'); P = shapes.beast(m, coat, H=.5, L=.72, W=.45, B=.7, neck=(.42, -.12), nr=.42, skull=.4, snout=.42, sr=.14, leg=.17, foot=.16, tail=(0, 0, 0, 0), iris='#1a1010', slit=1., teeth=0, eyes=(.6, .25, .6)); hy, hz = P['head']; ears(m, (.24, hy+.24, hz+.02), (.42, hy+.5, hz-.02), .16, coat)
    m.pair = False; spines(m, 170, (.62, 1.24, .62, -.95, .55), .48, .05, 'body', ('#4a3420', '#e0c08a', '#fff4d8'), 3); C = motions.quad_mob(1.2, 'spit', .85); return m, C


# ---------- 古の遺跡・神殿 ----------
def tapir():
    m = mobm('tapir', 'バク', '四つ足', 1.35); black = fur('#2c2a30', '#121114', '#3a3840'); coat = tint(black, '#e8e4dc', lambda g: step(.42, .3, g.p[..., 2])*step(-1.35, -1.1, g.p[..., 2])*step(.75, .95, g.p[..., 1])); P = shapes.beast(m, coat, H=.95, L=1., W=.52, B=.82, neck=(.6, .12), nr=.5, skull=.46, snout=.6, sr=.24, leg=.24, foot=.2, legcoat=black, tail=(1, .2, .08, -.1), iris='#2a1a10', slit=1., teeth=0, toes=3); hy, hz = P['head']
    b = P['nose']; m.loft([(0, hy, b-.35), (0, hy-.02, b), (0, hy-.22, b+.24), (0, hy-.4, b+.22)], [(.2, .16), (.17, .14), (.13, .11), (.09, .06)], 'head', black, up=(0, 0, 1), nv=14, nu=14); ears(m, (.26, hy+.3, hz-.05), (.38, hy+.56, hz-.1), .12, black, inner='#e8e4dc'); return m, motions.quad_mob(.95, 'lunge')


def civet():
    m = mobm('civet', 'ジャコウネコ', '四つ足', .95); gray = fur('#a89c88', '#6a6050', '#d8ceb8', (8, 8, 4)); coat = tint(gray, '#1e1a18', lambda g: step(.56, .64, noise(g.p, 5.2))*step(-.4, .1, g.n[..., 1]+.3)); P = shapes.beast(m, coat, H=.85, L=.98, W=.38, B=.48, neck=(.45, .2), nr=.32, skull=.38, snout=.42, sr=.16, leg=.17, foot=.15, legcoat=flat('#2a2422', '#141010'), tail=(4, .5, .16, .03), tailcoat=stripes(gray, '#1e1a18', 9., .1), iris='#b8e04a', slit=.4, teeth=3); hy, hz = P['head']
    m.pair = True; m.ball((.2, hy+.04, hz+.2), (.11, .1, .13), 'head', flat('#1e1a18'), 9); m.pair = False; ears(m, (.2, hy+.22, hz-.04), (.3, hy+.48, hz-.08), .11, gray)
    for i in range(12): z = .9-i*.15; m.spike((0, P['back']-.1, z), (0, P['back']+.14, z-.2), .06, 'body', flat('#1e1a18'), 5)
    return m, motions.quad_mob(1.2, 'swipes', .8)


def gastropod(m, coat, belly, frill=None, long=1.5, R=.5):
    """足のない柔らかい体（オオナメクジ・ウミウシ）。骨は body と top（首から上）"""
    m.bone('body', '体', 'body', '', (0, .45, 0), 1.); m.bone('top', '頭', 'head', 'body', (0, .5, .8), .5, (0, .3, .25)); skin = lambda g: mix_to(coat(g), belly, step(-.1, -.5, g.n[..., 1]))
    m.loft([(0, .12, -long), (0, .3, -long*.62), (0, .46, 0), (0, .5, .6), (0, .72, 1.1), (0, .74, 1.38), (0, .72, 1.52)], [(.04, .05), (R*.72, R*.6), (R*1.1, R*.95, R*.8), (R*.96, R*.84, R*.8), (R*.76, R*.7), (R*.5, R*.48), .02], ['body', 3.2, 'top'], skin, nv=26, nu=36, bump=lambda p: (fbm(p, 4)-.5)*.08)
    m.pair = True; rows = [[((R*.92+v*.34)*math.sin(min(1, (u*1.02+.03))*math.pi)**.6, .1+.05*math.sin(u*34)*v, 1.05-u*(long+.95)) for v in np.linspace(0, 1, 4)] for u in np.linspace(0, 1, 30)]; m.sheet(rows, 'body', frill or skin); m.pair = False


def soft(C): # 長い体は、つぶれても横に広がりすぎない
    C['die']['squash'] = [[t, [1+(x-1)*.35, y, 1+(z-1)*.2]] for t, (x, y, z) in C['die']['squash']]; return C


def slug():
    m = mobm('slug', 'オオナメクジ', 'ナメクジ', 1.9, 2); coat = tint(flat('#a8a04a', '#6a6428', 3), '#3a3418', lambda g: step(.58, .66, fbm(g.p, 3.2))*.85); gastropod(m, coat, '#e0d8a0', flat('#d8c878', '#8a7c38', 4)); m.loft([(0, .8, -.35), (0, .98, .1), (0, .92, .6)], [(.2, .1), (.42, .16), (.3, .1)], 'body', flat('#8a8038', '#5a5424', 4), nv=18, nu=14); m.pair = True
    m.loft([(.16, .95, 1.15), (.26, 1.35, 1.3), (.32, 1.62, 1.42)], [.08, .055, .05], 'top', coat, nv=9, nu=10); m.ball((.32, 1.68, 1.44), .1, 'top', eye('#2a2410', slit=1.), 10, texels=2); m.loft([(.12, .62, 1.42), (.2, .5, 1.68)], [.05, .025], 'top', coat, nv=7, nu=5); m.pair = False; return m, soft(motions.blob(False))


def toucan():
    m = mobm('toucan', 'オオハシ', '飛ぶ', 1.9, 0); black = fur('#26242e', '#0e0c14', None, (8, 8, 5)); bill = lambda g: mix_to(mix_to(flat('#ffb42a', '#f07818', 2)(g), '#e8382c', step(1.85, 2.05, g.p[..., 2])), '#1a1014', step(2.12, 2.2, g.p[..., 2])); hy, hz = shapes.flybody(m, black, '#e8e8e0', R=.44, skull=.36, beak=(1.15, .27, -.12, bill), iris='#4ac8f0', tail=.7, legs='#4a8ac0', eye_at=(.76, .2, .4))
    m.ball((0, hy-.16, hz+.05), (.31, .3, .32), 'head', flat('#fff4c8', '#f0c84a', 4), 12); m.pair = True; m.ball((.26, hy+.07, hz+.14), (.09, .13, .13), 'head', flat('#f0902a'), 9); m.pair = False; shapes.feathers(m, (.32, 1.05, .1), 1.45, black, black, chord=.6); return m, motions.flyer(.42)


# ---------- 嵐の孤島・雲海 ----------
def albatross():
    m = mobm('albatross', 'アホウドリ', '飛ぶ', 3.1, 0); white = fur('#f4f4f0', '#c8ccd4', '#ffffff', (8, 8, 5)); tip = lambda g: mix_to(white(g), '#26262e', step(1.0, 1.5, np.abs(g.p[..., 0]))); hy, hz = shapes.flybody(m, white, '#ffffff', R=.48, skull=.33, beak=(.68, .13, -.16, ('#e8a88a', '#f8d0b0', '#c8786a')), iris='#1a1414', tail=.5, legs='#d8a898', headcoat=tint(white, '#f0d88a', lambda g: step(1.3, 1.5, g.p[..., 1])*.7), neck=.22)
    shapes.feathers(m, (.34, 1.08, .12), 3.0, tint(white, '#3a3a44', lambda g: step(1.4, 2., g.p[..., 0])), lambda g: mix_to(white(g), '#26262e', step(1.0, 1.9, g.p[..., 0])), chord=.32); return m, motions.flyer(.9, flap=26)


def flying_fish():
    m = mobm('flying_fish', 'トビウオ', '宙を泳ぐ', 1.35, 2); coat = lambda g: mix_to(scales('#2a6ab8', '#143a74', None, .13, '#8ae0ff', .2)(g), '#eef6fc', step(.0, -.4, g.n[..., 1])); fin = lambda g: mix_to(flat('#8ad8f8', '#3a8ad0', 2)(g), '#1c4a94', step(.8, .95, np.sin(g.p[..., 0]*16))*.6); Y = .8
    m.bone('body', '体', 'body', '', (0, Y, 0), .55); m.bone('head', '頭', 'head', 'body', (0, Y, .75), .4, (0, 0, .1)); m.bone('jaw', 'あご', 'joint', 'head', (0, Y-.08, .95)); m.bone('tail1', '尾', 'tail', 'body', (0, Y, -.7))
    m.loft([(0, Y, -1.6), (0, Y, -1.1), (0, Y, -.3), (0, Y, .5), (0, Y, 1.0), (0, Y-.02, 1.3)], [(.04, .08), (.12, .17), (.28, .34), (.32, .38), (.24, .27), (.05, .06)], ['tail1', 1.5, 'body', 3.6, 'head'], coat, nv=22, nu=36); m.pair = True; m.ball((.22, Y+.08, 1.0), .1, 'head', eye('#f0f4ff', slit=1.), 12, texels=3); m.pair = False
    m.loft([(-.08, Y-.12, 1.2), (0, Y-.14, 1.24), (.08, Y-.12, 1.2)], [.02, .03, .02], 'jaw', flat('#3a5a8a'), nv=6, nu=6)
    for s, l in ((1, .6), (-1, .8)): m.loft([(0, Y, -1.5), (0, Y+s*l*.55, -1.8), (0, Y+s*l, -2.2)], [(.03, .13), (.025, .11), .01], 'tail1', fin, up=(1, 0, 0), nv=8, nu=9)
    m.bone('wingL', '左の胸びれ', 'wing', 'body', (.24, Y+.08, .55)); m.bone('tipL', '左の胸びれの先', 'wing', 'wingL', (.95, Y+.16, .3)); m.sheet([[(.22+1.5*u, Y+.08+.14*u-.05*(i % 2)*u, .62-.35*u-v*(.2+1.15*math.sin(min(1, u+.12)*2.3))) for i, v in enumerate(np.linspace(0, 1, 9))] for u in np.linspace(0, 1, 11)], ['wingL', 4.6, 'tipL'], fin)
    m.pair = True; m.sheet([[(.14+.45*u, Y-.2-.08*u, -.45-.1*u-v*.4*(1-u*.4)) for v in np.linspace(0, 1, 4)] for u in np.linspace(0, 1, 5)], 'body', fin); m.pair = False; m.loft([(0, Y+.3, -.55), (0, Y+.6, -.9), (0, Y+.62, -1.2)], [(.02, .16), (.02, .1), .01], 'body', fin, up=(1, 0, 0), nv=7, nu=8)
    return m, motions.flyer(.34, fold=(0, 22, -8), tip=(0, 16, 0), flap=24)


def nautilus():
    m = mobm('nautilus', 'オウムガイ', 'ただよう', 1.15); Y = 1.05; shell = lambda g: mix_to(flat('#f4e8d4', '#d8bc98', 3)(g), '#b8482c', step(.05, .4, np.sin(np.arctan2(g.p[..., 1]-Y, g.p[..., 2]+.2)*11+fbm(g.p, 2)*3))*step(-.75, .1, g.p[..., 1]-Y+(-g.p[..., 2])*.7)*.9)
    m.bone('body', '殻', 'body', '', (0, Y, -.2), .9); m.bone('top', '頭と腕', 'head', 'body', (0, Y-.35, .65), .5, (0, 0, .2)); pts, rad = [], []
    for i in range(15): a = -1.0-i/14*5.4; k = math.exp(-i/14*1.55); r = .62*k; pts.append((0, Y+math.sin(a)*r+.05, -.2+math.cos(a)*r)); rad.append((.56*k, .5*k)) # うず巻きの殻
    m.loft(pts, rad, 'body', shell, up=(1, 0, 0), nv=26, nu=60); skin = tint(flat('#e8a088', '#b05a4c', 4), '#fff0dc', lambda g: step(.6, .7, noise(g.p, 6))*.7); m.ball((0, Y-.42, .52), (.44, .42, .4), 'top', skin, 14); m.ball((0, Y-.32, .12), (.46, .42, .46), 'body', skin, 13); m.ball((0, Y-.02, .5), (.42, .2, .48), 'top', flat('#a8402c', '#6a2418', 4), 13)
    m.pair = True; m.ball((.4, Y-.36, .55), (.12, .19, .19), 'top', eye('#f8e8b0', slit=.35), 12, texels=2.5); m.pair = False
    for i in range(16): a = i/16*math.tau; x, y = math.cos(a)*.24, Y-.5+math.sin(a)*.2; l = .75+.3*(i % 3)*.5; m.loft([(x, y, .78), (x*1.9, y+math.sin(a)*.14, .8+l*.5), (x*2.2, y+math.sin(a)*.2-.18, .8+l)], [.062, .05, .01], 'top', skin, nv=7, nu=10)
    return m, soft(motions.blob(False))


def sea_slug():
    m = mobm('sea_slug', 'ウミウシ', 'ウミウシ', 1.55, 2); coat = tint(flat('#3a5ae0', '#2434a0', 3), '#ffe04a', lambda g: step(.78, .88, np.sin(g.p[..., 0]*13+fbm(g.p, 2)*4))*step(0, .4, g.n[..., 1])); frill = lambda g: mix_to(flat('#ff9ad0', '#e85a9a', 3)(g), '#fff4a8', step(.75, 1., g.a if False else np.abs(g.p[..., 0])/.75)); gastropod(m, coat, '#c8d8ff', frill, 1.35, .46); m.pair = True
    m.loft([(.16, .95, 1.1), (.22, 1.3, 1.12), (.26, 1.55, 1.05)], [(.07, .07), (.1, .1), .02], 'top', stripes(flat('#ff8a3a'), '#ffe8a0', 26., .2, 1), nv=10, nu=14); m.ball((.24, .82, 1.34), .055, 'top', flat('#141428'), 8); m.pair = False
    for ring, (n, r, h) in enumerate(((9, .2, .55), (6, .1, .72))): # 背中の花のようなえら
        for i in range(n): a = i/n*math.tau+ring*.3; x, z = math.sin(a), math.cos(a); m.loft([(x*r*.5, .82, -.62+z*r*.5), (x*r*1.7, .82+h*.6, -.62+z*r*1.7), (x*r*2.6, .82+h, -.62+z*r*2.6)], [.06, .075, .012], 'body', grade('#e85a9a', '#ffb0d8', '#fff4a8'), up=Z, nv=7, nu=9)
    return m, soft(motions.blob(False))


# ---------- 深淵・瘴気の谷 ----------
def aardvark():
    m = mobm('aardvark', 'ツチブタ', '四つ足', 1.45); coat = tint(fur('#a88a7c', '#6a5248', '#d0b4a4', (5, 7, 3)), '#7a4a9a', lambda g: step(.62, .72, fbm(g.p, 2.6))*step(.2, .7, g.n[..., 1])*.6); P = shapes.beast(m, coat, H=.92, L=.95, W=.5, B=.8, neck=(.55, .02), nr=.42, skull=.42, snout=.98, sr=.18, leg=.24, foot=.2, claw=('#3a2c2a', '#e0d0b0'), tail=(4, .42, .3, -.08), iris='#b8ff6a', slit=1., teeth=0); hy, hz = P['head']; ears(m, (.2, hy+.26, hz-.06), (.4, hy+.98, hz-.22), .16, coat); m.ball((0, hy-.08, P['nose']-.02), (.14, .12, .07), 'head', flat('#d8909a'), 9); return m, motions.quad_mob(.95, 'swipes')


def echidna():
    m = mobm('echidna', 'ハリモグラ', '四つ足', .92); coat = fur('#4a3428', '#22140e', '#6a4c3a'); P = shapes.beast(m, coat, H=.46, L=.78, W=.48, B=.72, neck=(.4, -.16), nr=.38, skull=.34, snout=.1, sr=.1, leg=.2, foot=.18, claw=('#2a1c18', '#d8c8a0'), tail=(0, 0, 0, 0), iris='#c8ff7a', slit=1., teeth=0, eyes=(.68, .25, .5)); hy, hz = P['head']
    m.loft([(0, hy-.06, hz+.2), (0, hy-.08, hz+.65), (0, hy-.16, hz+1.1)], [.12, .075, .035], 'head', flat('#2a2024', '#141014'), nv=10, nu=12); spines(m, 150, (.66, 1.22, .72, -1.05, .6), .6, .07, 'body', ('#2a1a14', '#d8b878', '#fffbe0'), 6); return m, motions.quad_mob(1.1, 'spit', .9)


def okapi():
    m = mobm('okapi', 'オカピ', '四つ足', 2.15); brown = fur('#5a3024', '#2c1410', '#7a4a38', (6, 8, 4)); band = lambda g: step(-.1, .2, np.sin(g.p[..., 1]*17+np.abs(g.p[..., 0])*3)); legs = tint(fur('#3a201a', '#1c0e0a'), '#f4ecdc', lambda g: band(g)*step(.45, .6, g.p[..., 1])*step(1.75, 1.55, g.p[..., 1])); coat = tint(brown, '#f4ecdc', lambda g: band(g)*step(-.55, -.75, g.p[..., 2])*step(1.8, 1.6, g.p[..., 1])*step(.3, .5, np.abs(g.n[..., 0])))
    P = shapes.beast(m, coat, H=1.45, L=.9, W=.42, B=.68, neck=(.72, 1.05), nr=.27, skull=.36, snout=.55, sr=.17, leg=.19, foot=.17, hoof=True, legcoat=legs, tail=(2, .36, .06, -.28), iris='#3a2014', slit=1., teeth=0); hy, hz = P['head']; ears(m, (.22, hy+.22, hz-.06), (.62, hy+.5, hz-.2), .17, brown); m.pair = True; horn(m, (.12, hy+.28, hz+.05), (.17, hy+.62, hz-.12), .07, ('#5a3024', '#c8a888', '#fff4e0')); m.ball((.2, hy-.04, hz+.32), (.08, .1, .2), 'head', fur('#e8dcc8', '#b8a890'), 10); m.pair = False; return m, motions.quad_mob(1.1, 'lunge')


def kangaroo():
    m = mobm('kangaroo', 'アカカンガルー', '二本足', 1.9); coat = tint(fur('#b8603a', '#7a3820', '#e8c8a8', (6, 8, 5)), '#f0dcc0', lambda g: step(.25, .6, g.n[..., 2])*step(2.1, 1.8, g.p[..., 1])*.9)
    m.bone('body', '腰', 'body', '', (0, 1.05, -.15), .65); m.bone('chest', '胸', 'joint', 'body', (0, 1.6, .15), .5, (0, .2, .05)); m.bone('head', '頭', 'head', 'chest', (0, 2.35, .4), .4, (0, .12, .15)); m.bone('jaw', 'あご', 'joint', 'head', (0, 2.4, .6))
    m.loft([(0, .75, -.45), (0, 1.0, -.2), (0, 1.5, .05), (0, 1.95, .2), (0, 2.25, .32), (0, 2.45, .4)], [(.3, .26), (.52, .5), (.4, .4), (.4, .34), (.2, .2), (.17, .17)], ['body', 1.9, 'chest', 4.3, 'head'], coat, up=Z, nv=24, nu=32); m.loft([(0, 2.5, .15), (0, 2.55, .45), (0, 2.46, .85), (0, 2.4, 1.1)], [(.14, .14), (.24, .23), (.16, .14), (.09, .07)], 'head', coat, nv=18, nu=18); m.ball((0, 2.44, 1.1), (.08, .06, .05), 'head', flat('#1a1214'), 8); m.loft([(0, 2.4, .6), (0, 2.33, .85), (0, 2.34, 1.02)], [(.14, .05), (.11, .04), (.04, .02)], 'jaw', coat, nv=12, nu=8)
    m.pair = True; m.ball((.18, 2.6, .62), .065, 'head', eye('#c8ff6a', slit=1.), 10, texels=3); m.pair = False; ears(m, (.14, 2.7, .36), (.32, 3.25, .26), .13, coat)
    m.bone('armL', '左腕', 'leg', 'chest', (.36, 2.0, .28), .25, (.05, -.2, .1)); m.bone('handL', '左手', 'joint', 'armL', (.48, 1.6, .42), .22, (0, -.1, .15)); m.loft([(.3, 2.02, .26), (.44, 1.82, .32), (.48, 1.58, .42), (.44, 1.42, .72)], [.14, .14, .1, .08], ['armL', 2, 'handL'], coat, up=Z, nv=12, nu=16)
    for i in range(3): m.spike((.38+i*.06, 1.4, .76), (.36+i*.07, 1.3, .98), .03, 'handL', grade('#2a1c18', '#0e0a08'), 5)
    m.bone('thighL', '左もも', 'leg', 'body', (.36, 1.0, -.15), .4, (.05, -.2, .15)); m.bone('footL', '左足', 'foot', 'thighL', (.46, .62, .32), .3, (0, -.4, 0)); m.loft([(.3, 1.15, -.2), (.42, .95, .02), (.46, .64, .32)], [(.34, .42), (.3, .36), (.17, .18)], 'thighL', coat, up=Z, nv=16, nu=14); m.loft([(.46, .68, .34), (.47, .36, -.02), (.47, .12, -.32)], [.17, .1, .09], 'footL', coat, up=Z, nv=12, nu=12); m.loft([(.47, .1, -.42), (.47, .1, .1), (.47, .05, .72)], [(.1, .08), (.13, .08), (.06, .04)], 'footL', flat('#5a2c1c', '#2c140c'), nv=12, nu=12)
    pts = [(0, .95, -.45), (0, .6, -.95), (0, .3, -1.5), (0, .1, -2.15)]; up = 'body'
    for i in range(3): m.bone(f'tail{i+1}', f'尾{i+1}', 'tail', up, pts[i], .25-.05*i); up = f'tail{i+1}'
    m.loft(pts, [.33, .23, .15, .04], ['tail1', 1, 'tail2', 2, 'tail3'], coat, nv=14, nu=22); return m, motions.hopper()


BOSSES = [camel, meerkat, locust, hedgehog, tapir, civet, slug, toucan, albatross, flying_fish, nautilus, sea_slug, aardvark, echidna, okapi, kangaroo]
