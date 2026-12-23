"""ステージ5の雑魚：洞窟コウモリ・ロックワーム・鍾乳蜘蛛・輝晶スライム（大型獣の大きさで作り、書き出す時に縮める）"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix_to, step, fbm, shade, noise
import motions, shapes
from stage5 import ICE, VIOLET, Z


def cave_bat():
    m = Model('cave_bat', '洞窟コウモリ', '飛ぶ', 512); m.mob = .33
    coat = fur('#5a4a6a', '#2c2238', '#a894a8', (9, 9, 4)); skin = flat('#c8788c', '#8a4a60')
    m.bone('body', '体', 'body', '', (0, .8, 0), .7); m.bone('head', '頭', 'head', 'body', (0, 1.15, .45), .55, (0, .1, .2)); m.bone('jaw', 'あご', 'joint', 'head', (0, 1.02, .7))
    m.loft([(0, .55, -.75), (0, .7, -.35), (0, .88, .1), (0, 1.1, .5)], [(.12, .12), (.46, .44), (.56, .54), (.4, .4)], 'body', coat, nv=22, nu=16)
    m.loft([(0, 1.12, .2), (0, 1.2, .55), (0, 1.15, .9), (0, 1.08, 1.1)], [(.3, .3), (.47, .44, .36), (.32, .28, .16), (.15, .13, .07)], 'head', coat, nv=22, nu=16)
    m.loft([(0, .98, .6), (0, .94, .85), (0, .97, 1.04)], [(.27, .05, .12), (.22, .05, .1), (.07, .03, .05)], 'jaw', lambda g: np.where((g.n[..., 1] > .4)[..., None], np.array(flat('#8a2438')(g)), coat(g)), nv=14)
    m.ball((0, 1.16, 1.1), (.12, .1, .08), 'head', skin, 8)
    m.pair = True
    m.loft([(.22, 1.5, .5), (.42, 1.9, .46), (.55, 2.25, .36)], [(.2, .08), (.25, .07), (.02, .02)], 'head', lambda g: np.where((g.n[..., 2] > .2)[..., None], np.array(skin(g)), coat(g)), up=Z, nv=12, nu=10)
    m.ball((.27, 1.3, .85), .095, 'head', eye('#ff5a4a', slit=.8), 12, texels=3); m.spike((.13, 1.04, 1.02), (.12, .82, 1.04), .04, 'head', grade('#e8dcc0', '#ffffff'), 6); m.pair = False
    m.bone('thighL', '左足', 'foot', 'body', (.2, .45, -.25)); m.loft([(.2, .5, -.25), (.24, .2, -.2), (.25, .04, -.08)], [.09, .06, .05], 'thighL', skin, up=Z, nv=8, nu=8)
    for i in range(3): m.spike((.17+i*.08, .05, -.05), (.16+i*.09, .01, .14), .03, 'thighL', grade('#3a3038', '#d8d0c8'), 5)
    shapes.wings(m, (.42, 1.05, .15), 2.7, flat('#7a4a6e', '#4a2a4c', 2.5), coat, thick=.065, rise=.35)
    return m, motions.flyer(.42)


def rock_shell():
    m = Model('rock_shell', 'ロックワーム', '長い体', 512); m.mob = .42; n = 4
    stone = rock('#8a8a94', '#4a4a58', '#a8c0b0', '#63e0ff', .5); skin = flat('#c88a78', '#8a5048', 5)
    m.bone('body', '体', 'body', '', (0, .6, .4), .8); m.bone('neck1', '首', 'joint', 'body', (0, .7, .9), .6); m.bone('head', '頭', 'head', 'neck1', (0, .95, 1.4), .62, (0, 0, .25)); m.bone('jaw', 'あご', 'joint', 'head', (0, .75, 1.6))
    for i in range(n): m.bone(f'seg{i+1}', f'胴{i+1}', 'tail', f'seg{i}' if i else 'body', (0, .55, .05-.6*i), .7-.1*i)
    m.loft([(0, .3, -2.4), (0, .42, -1.9), (0, .55, -1.3), (0, .6, -.6), (0, .62, .1), (0, .68, .7), (0, .85, 1.15), (0, .95, 1.55), (0, .95, 1.85)], [(.05, .05), (.26, .24), (.42, .4), (.52, .5), (.56, .52), (.52, .5), (.47, .46), (.42, .4), (.3, .28)], ['seg4', 1.6, 'seg3', 2.6, 'seg2', 3.5, 'seg1', 4.4, 'body', 5.4, 'neck1', 6.6, 'head'], skin, nv=20, nu=48, bump=lambda p: .035*np.sin(p[..., 2]*22))
    rough = lambda p: (fbm(p, 2.4)-.5)*.26
    for i, (z, y, r, b) in enumerate([(-1.75, .55, .42, 'seg3'), (-1.15, .7, .56, 'seg2'), (-.5, .8, .68, 'seg1'), (.2, .84, .72, 'body'), (.8, .92, .6, 'neck1')]):
        m.ball((0, y, z), (r*1.02, r*.72, r*.62), b, stone, 7, facet=True, bump=rough); m.crystal((r*.3*(-1)**i, y+r*.4, z), (r*.55*(-1)**i, y+r*1.15, z-.18), .1, b, ICE, 6)
    for a in range(12): # 丸い口の歯
        q = a/12*math.tau; c, s = math.cos(q), math.sin(q); m.spike((c*.27, .95+s*.25, 1.82), (c*.12, .95+s*.11, 2.06), .06, 'jaw' if s < -.2 else 'head', grade('#c8b890', '#fffbe8'), 6)
    m.ball((0, .95, 1.76), (.27, .25, .1), 'head', flat('#4a1420'), 10)
    m.pair = True; m.ball((.32, 1.2, 1.55), .08, 'head', eye('#ffb03a', slit=.5), 10, texels=3); m.pair = False
    C = motions.serpent(None, dict(atk=('lunge', 1., .2, 1.7)), n, 1, 0, 11); clips = motions.mob(C, 'atk', 1.)
    clips['hide'] = motions.loop(2, {'neck1': lambda t: (52, 30, 0), 'head': lambda t: (46, 20, 0), 'seg1': lambda t: (0, 52, 0), 'seg2': lambda t: (0, 62, 0), 'seg3': lambda t: (0, 62, 0), 'seg4': lambda t: (0, 40, 0)}, n=2) # 丸まって岩のふりをする
    return m, clips


def cave_spider():
    m = Model('cave_spider', '鍾乳蜘蛛', '八本脚', 512); m.mob = .34; m.detail = .66
    base = rock('#a8a498', '#5c5868', '#d8e0d8', '#7ae8ff', .6); shapes.spider(m, base, grade('#5c5868', '#b8b4a8', '#d8d4c8'), eyes='#4ae0ff', fang=('#3a3444', '#e8f4ff'), abd=1.0)
    for i in range(9): # 背中の鍾乳石
        a = i*2.4; r = .55*math.sqrt(i/9); m.spike((math.sin(a)*r, 2.0-r*.45, -1.45+math.cos(a)*r), (math.sin(a)*r*1.5, 2.65-r*.5, -1.6+math.cos(a)*r*1.4), .15, 'abd', grade('#8a8678', '#e0dcd0', '#ffffff'), 7)
    C = motions.spider(None, dict(atk=('shoot', 1., .3, 1.8))); return m, motions.mob(C, 'atk', 1.)


def crystal_slime():
    m = Model('crystal_slime', '輝晶スライム', 'スライム', 512); m.mob = .42; m.glow = .5
    def gel(g):
        k = fbm(g.p, 2.2); c = mix_to(np.broadcast_to(np.array([.20, .52, .78], np.float32), g.p.shape), '#7af0ff', step(.35, .8, k)); return mix_to(c, '#e8ffff', step(.35, .95, g.n[..., 1])*.45+step(.72, .8, noise(g.p, 7))*.5)
    m.bone('body', '体', 'body', '', (0, .7, 0), 1.05); m.bone('top', '上', 'head', 'body', (0, 1.1, 0), .6, (0, .3, 0))
    m.loft([(0, .01, 0), (0, .08, 0), (0, .4, 0), (0, .95, 0), (0, 1.45, 0), (0, 1.68, 0)], [.7, 1.08, 1.2, 1.05, .6, .03], ['body', 3.4, 'top'], gel, up=Z, nv=30, nu=26)
    m.pair = True; m.ball((.36, .95, .98), (.13, .19, .09), 'body', flat('#0c1e38', '#0c1e38'), 10, texels=2); m.ball((.33, 1.03, 1.06), (.045, .055, .03), 'body', flat('#ffffff', '#ffffff'), 8); m.pair = False
    m.loft([(-.17, .66, 1.12), (0, .6, 1.15), (.17, .66, 1.12)], [.022, .03, .022], 'body', flat('#0c1e38', '#0c1e38'), nv=6, nu=8)
    rng = np.random.default_rng(8)
    for i in range(11):
        a = i*2.4; r = .75*math.sqrt((i+.3)/11); y = 1.62-r*r*.75; h = .42+rng.random()*.45; m.crystal((math.sin(a)*r, y-.15, math.cos(a)*r-.1), (math.sin(a)*r*1.7, y+h, math.cos(a)*r*1.6-.15), .13, 'top', ICE if i % 3 else VIOLET, 6)
    return m, motions.blob()


BOSSES = [cave_bat, rock_shell, cave_spider, crystal_slime]
