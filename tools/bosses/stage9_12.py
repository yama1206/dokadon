"""ステージ9〜12のボス"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix, mix_to, step, fbm, shade, noise
import motions, shapes
from motions import KITS
from shapes import Z, tint, stripes, horn, ears, spines
from stage6_8 import snake


def giant_scorpion():
    m = Model('giant_scorpion', '砂潜りの大蠍', '八本脚'); shell = tint(rock('#c08a48', '#6a4020', '#e8c084', None, .8), '#5a2c18', lambda g: step(.72, .95, np.sin(g.p[..., 2]*6.5))*.7)
    shapes.scorpion(m, shell, grade('#8a5a2c', '#d8a45a', '#5a3018'), claw=('#8a5028', '#4a2414', '#1c100c')); rng = np.random.default_rng(9)
    for i in range(16): # 背中にこびりついた砂岩
        x = (rng.random()-.5)*1.3; z = .8-rng.random()*2.0; m.spike((x, 1.2-abs(x)*.25, z), (x*1.25, 1.55+rng.random()*.3, z-.2), .13, 'body', grade('#a87840', '#f0d8a0'), 5, facet=True)
    C = motions.of('giant_scorpion'); return m, motions.stinger(C, {'bite': KITS['bite']['beat'], 'spin': KITS['spin']['beat'], 'stomp': 1.3, 'line': KITS['line']['beat'], 'balls': KITS['balls']['beat']}, (30, 44, -16, -38))


def sidewinder():
    base = scales('#d8a868', '#8a5a34', None, .17); coat = tint(base, '#7a4428', lambda g: step(.45, .6, np.sin(g.p[..., 2]*4.6+np.sin(g.p[..., 0]*4)*.8)*step(-.2, .3, g.n[..., 1])))
    m, (hy, hz) = snake('sidewinder', '横走りのサイドワインダー', coat, '#f4e2b8', 9, .5, iris='#ffb020', hood=.12, horns=('#6a4028', '#d8a868', '#fff0c8'), fang=.4, raise_=1.35)
    for i in range(5): m.ball((0, .16+.02*i, -6.0-i*.17), (.15-.018*i, .14-.018*i, .1), 'seg9', flat('#e8c890', '#8a5a34', 6), 9) # ならす尾
    return m, motions.serpent('sidewinder', None, 9, 2, 0, 24)


def cassowary():
    m = Model('cassowary', '大嘴のヒクイドリ', '二本足の鳥'); black = fur('#2a2630', '#0e0c14', '#4a3c50', (9, 9, 3)); blue = tint(flat('#2a78c8', '#143c78', 4), '#e0402c', lambda g: step(2.75, 2.35, g.p[..., 1])*step(.1, .5, g.n[..., 2]+.4))
    P = shapes.bird(m, black, '#3a3040', H=1.55, R=.78, neck=1.1, lean=.42, skull=.36, beak=1.05, beak_c=('#3a2a20', '#e8902a', '#ffd86a'), leg=.15, leg_c='#8a8068', foot=.62, tail=.7, iris='#ffb020', head_coat=blue, curve=-.22, beak_r=.24); hy, hz = P['head']
    m.loft([(0, hy+.12, hz-.36), (0, hy+.5, hz-.3), (0, hy+.86, hz-.02), (0, hy+.62, hz+.3), (0, hy+.2, hz+.42)], [(.05, .12), (.1, .24), (.09, .2), (.09, .18), (.04, .1)], 'head', rock('#c89a58', '#6a4424', '#f0d8a0', None, .5), up=(1, 0, 0), nv=12, nu=20) # とさか
    m.pair = True; m.loft([(.1, hy-.5, hz+.02), (.13, hy-.85, hz+.12), (.1, hy-1.15, hz+.1)], [.05, .1, .02], 'neck', flat('#e8382c', '#a01c1c'), up=Z, nv=9, nu=9); m.pair = False # 赤い肉だれ
    m.bone('wingL', '左の小さな羽', 'wing', 'body', (.62, P['body']+.25, .35)); rng = np.random.default_rng(3)
    for i in range(9): z = .45-i*.16; m.loft([(.6, P['body']+.3, z), (.88, P['body']-.05, z-.25), (.8, P['body']-.55-.08*(i % 3), z-.5)], [(.06, .13), (.05, .12), .01], 'wingL', black, up=Z, nv=7, nu=9)
    for i in range(70): # ぼさぼさの羽毛
        a = rng.random()*math.tau; z = .7-rng.random()*2.1; k = math.sqrt(max(.1, 1-((z+.25)/1.5)**2)); x, y = math.cos(a)*.74*k, P['body']+math.sin(a)*.7*k; m.spike((x, y, z), (x*1.2, y*1.0-.12, z-.5), .09, 'body', black, 5)
    for x in (1,): m.spike((.36, .1, .1), (.26, .06, .95), .07, 'footL', grade('#3a3028', '#1a1410'), 7, curve=(0, .16, 0)) # 大きな蹴爪
    return m, motions.strider(motions.of('cassowary'))


def wolverine():
    m = Model('wolverine', '遺跡荒らしのクズリ', '四つ足'); hide = fur('#4a3024', '#1c120e', '#6a4430', (6, 7, 3)); coat = tint(hide, '#e0b878', lambda g: step(.34, .5, np.abs(g.n[..., 0]))*step(.55, .3, np.abs(g.p[..., 1]-1.35-.12*np.sin(g.p[..., 2]*2)))*step(1.35, .95, g.p[..., 2])*.9)
    P = shapes.beast(m, coat, H=.98, L=1.2, W=.82, B=.88, neck=(.62, .12), nr=.62, skull=.58, snout=.55, sr=.3, leg=.34, foot=.36, claw=('#d8c8a0', '#fff8e0'), tail=(3, .5, .34, -.1), legcoat=fur('#2a1c18', '#100a08'), iris='#ff8a2a', slit=.7, eyes=(.6, .22, .52), teeth=6); hy, hz = P['head']
    ears(m, (.36, hy+.3, hz-.02), (.56, hy+.62, hz-.08), .2, hide); m.pair = True; m.loft([(.08, hy+.3, hz+.42), (.32, hy+.36, hz+.4), (.52, hy+.24, hz+.24)], [.06, .1, .04], 'head', fur('#e0b878', '#a87c48'), nv=8, nu=8)
    m.pair = False; rng = np.random.default_rng(5)
    for i in range(90): # 逆立つ毛
        z = 1.35-rng.random()*2.7; u = (rng.random()-.5)*2; y = P['back']-.14-abs(u)**2*.42-max(0, abs(z)-.9)*.18; m.spike((u*.6, y, z), (u*.78, y+.26, z-.42), .1, 'body', hide, 5)
    for i in range(20): a = i*2.4; m.spike((math.sin(a)*.2, 1.2+math.cos(a)*.2, -1.7-i*.05), (math.sin(a)*.5, 1.1+math.cos(a)*.5, -2.35-i*.05), .12, f'tail{min(3, 1+i//7)}', hide, 5)
    return m, motions.of('wolverine')


def marlin():
    m = Model('marlin', '雷走りのカジキ', '宙を泳ぐ'); n = 5; Y = 1.45; arc = ('#2a6ad8', '#8ae8ff', '#fffbd0')
    top = scales('#2a4a9a', '#10204a', None, .14, '#5ac8ff', .15); coat = lambda g: mix_to(mix_to(top(g), '#dce8f4', step(-.05, -.45, g.n[..., 1])), '#7ae0ff', step(.86, .95, np.sin(g.p[..., 2]*5.4))*step(.2, .6, np.abs(g.n[..., 0]))*.8)
    m.bone('body', '体', 'body', '', (0, Y, .3), 1.05); m.bone('neck1', '首', 'joint', 'body', (0, Y, 1.0), .85); m.bone('head', '頭', 'head', 'neck1', (0, Y, 1.55), .75, (0, 0, .5)); m.bone('jaw', 'あご', 'joint', 'head', (0, Y-.2, 1.9))
    for i in range(n): m.bone(f'seg{i+1}', f'胴{i+1}', 'tail', f'seg{i}' if i else 'body', (0, Y, -.3-.55*i), .75-.12*i)
    m.loft([(0, Y+.02, -3.1), (0, Y, -2.5), (0, Y, -1.6), (0, Y, -.6), (0, Y, .4), (0, Y+.02, 1.2), (0, Y+.02, 1.9), (0, Y+.03, 2.4)], [(.08, .14), (.14, .2), (.32, .5), (.48, .76), (.56, .88), (.52, .78), (.38, .5), (.16, .17)], ['seg5', .7, 'seg4', 1.5, 'seg3', 2.3, 'seg2', 3, 'seg1', 3.5, 'body', 4.6, 'neck1', 5.3, 'head'], coat, nv=30, nu=48)
    m.loft([(0, Y+.05, 2.25), (0, Y+.08, 3.1), (0, Y+.12, 4.5)], [(.17, .13), (.09, .07), .008], 'head', grade('#1c2c5a', '#5a9ae8', '#fffbd0'), nv=12, nu=20); m.loft([(0, Y-.2, 1.85), (0, Y-.17, 2.3), (0, Y-.1, 2.75)], [(.26, .05, .12), (.13, .04, .07), .012], 'jaw', flat('#c8d8ea', '#8aa0c0'), nv=14, nu=12)
    m.pair = True; m.ball((.35, Y+.16, 1.85), .12, 'head', eye('#ffe04a', slit=1.), 13, texels=3); m.pair = False
    fin = grade('#1c3a8a', '#4a9ae8', '#b8f4ff'); rows = [] # 帆のような背びれ
    for u in np.linspace(0, 1, 8): rows.append([(0, Y+.62+u*(1.25*math.sin(min(1, v*1.6+.25)*math.pi*.62)**1.2*(1-v*.62))*(1-.08*(i % 2)), 1.25-v*2.4-u*.45) for i, v in enumerate(np.linspace(0, 1, 15))])
    m.sheet(rows, 'body', lambda g: mix_to(fin(g), '#1a2c6a', step(.75, .95, np.sin(g.p[..., 2]*16))*.6))
    for s in (1, -1): m.loft([(0, Y, -2.95), (0, Y+s*.75, -3.35), (0, Y+s*1.35, -4.0)], [(.07, .2), (.05, .2), (.01, .03)], 'seg5', fin, up=(0, 0, 1), nv=10, nu=16) # 三日月の尾びれ
    m.loft([(0, Y-.6, -.7), (0, Y-1.0, -1.1), (0, Y-1.15, -1.5)], [(.05, .2), (.04, .13), .01], 'seg1', fin, up=Z, nv=9, nu=9); m.bone('wingL', '左の胸びれ', 'wing', 'body', (.45, Y-.35, .95)); m.loft([(.42, Y-.35, .95), (1.05, Y-.5, .45), (1.65, Y-.5, -.25)], [(.2, .05), (.17, .04), (.02, .01)], 'wingL', fin, nv=10, nu=14)
    for i in range(6): z = .9-i*.5; m.crystal((0, Y+.55-.03*i, z), (0, Y+.95-.05*i, z-.35), .1, 'body' if z > -.3 else f'seg{min(5, int((-z-.3)/.55)+1)}', arc, 6)
    C = motions.serpent('marlin', None, n, 1, 0, 10); return m, motions.flapping(motions.floating(C, 1.0, 62), 14, ('wing',), 1.)


def manta():
    m = Model('manta', '雲海を舞うマンタ', '宙を泳ぐ'); n = 5; Y = 1.5; back = scales('#2a4470', '#131f3c', None, .2, '#7ad8ff', .1)
    coat = lambda g: mix_to(mix_to(back(g), '#eaf6ff', step(-.05, -.35, g.n[..., 1])), '#a8ecff', step(.66, .76, fbm(g.p, 1.7))*step(0, .4, g.n[..., 1])*.85)
    m.bone('body', '体', 'body', '', (0, Y, 0), 1.2); m.bone('neck1', '首', 'joint', 'body', (0, Y, .8), .7); m.bone('head', '頭', 'head', 'neck1', (0, Y, 1.25), .75, (0, 0, .15)); m.bone('jaw', 'あご', 'joint', 'head', (0, Y-.15, 1.35))
    for i in range(n): m.bone(f'seg{i+1}', f'尾{i+1}', 'tail', f'seg{i}' if i else 'body', (0, Y, -1.15-.62*i), .3 if i < 3 else 0)
    m.loft([(0, Y, -4.5), (0, Y, -3.1), (0, Y, -1.6), (0, Y+.02, -.9), (0, Y+.05, 0), (0, Y+.03, .9), (0, Y, 1.6)], [.02, .055, (.18, .15), (.62, .3), (.95, .46, .34), (.85, .4, .3), (.6, .2, .16)], ['seg5', .5, 'seg4', 1., 'seg3', 1.5, 'seg2', 2.0, 'seg1', 2.7, 'body', 4.8, 'neck1', 5.3, 'head'], coat, nv=34, nu=44)
    m.bone('wingL', '左のひれ', 'wing', 'body', (.7, Y+.02, .1)); m.bone('tipL', '左のひれの先', 'wing', 'wingL', (2.1, Y+.12, -.1))
    m.loft([(.35, Y+.03, .15), (1.1, Y+.09, .12), (2.0, Y+.14, -.1), (2.9, Y+.12, -.55), (3.55, Y+.02, -1.15)], [(1.25, .34, .24), (1.02, .22, .15), (.7, .12, .09), (.36, .07, .05), .02], ['wingL', 2, 'tipL'], coat, nv=30, nu=34)
    m.pair = True; m.ball((.74, Y+.12, 1.2), .13, 'head', eye('#8af0ff', slit=1.), 13, texels=3); m.loft([(.5, Y-.02, 1.45), (.66, Y-.05, 1.9), (.52, Y-.12, 2.3), (.4, Y-.1, 2.4)], [(.08, .2), (.07, .2), (.05, .13), .02], 'head', coat, nv=11, nu=16); m.pair = False # 頭のひれ
    m.loft([(-.45, Y-.08, 1.55), (0, Y-.1, 1.66), (.45, Y-.08, 1.55)], [.06, .1, .06], 'jaw', flat('#14203c', '#0a1022'), nv=9, nu=12); m.spike((0, Y+.1, -1.35), (0, Y+.42, -2.0), .09, 'seg1', grade('#8ad8ff', '#ffffff'), 7)
    for i in range(5): m.spike((0, Y+.42-.02*i, .5-i*.3), (0, Y+.66-.02*i, .2-i*.3), .09, 'body', grade('#4a8ac8', '#d8f8ff'), 6)
    C = motions.serpent('manta', None, n, 1, 0, 9); return m, motions.flapping(motions.floating(C, .45, 3), 20, ('wing', 'tip'), .7, 2)


def anteater():
    m = Model('anteater', '巨体のオオアリクイ', '四つ足'); gray = fur('#6a5c58', '#342a2c', '#8a7a70', (5, 8, 2.5)); band = lambda g: g.p[..., 1]-1.2-.62*(1.75-g.p[..., 2])*.55
    coat = tint(tint(gray, '#f0e8d8', lambda g: step(.5, .42, np.abs(band(g)))*step(.2, .5, g.p[..., 2]+.6)*step(.2, .45, np.abs(g.n[..., 0]))), '#141014', lambda g: step(.32, .26, np.abs(band(g)))*step(.2, .5, g.p[..., 2]+.6)*step(.2, .45, np.abs(g.n[..., 0])))
    P = shapes.beast(m, coat, H=1.45, L=1.25, W=.82, B=.95, neck=(.75, -.02), nr=.5, skull=.44, snout=1.75, sr=.19, leg=.38, foot=.36, claw=('#3a3030', '#e8dcc0'), toes=3, tail=(4, .72, .42, -.06), iris='#c8ff5a', slit=.9, eyes=(.68, .2, .35), teeth=0, legcoat=tint(gray, '#e8dcc8', lambda g: step(.8, .3, g.p[..., 1])*step(.2, .3, g.p[..., 1]))); hy, hz = P['head']; ears(m, (.26, hy+.26, hz-.1), (.44, hy+.46, hz-.18), .13, gray)
    m.pair = True
    for i, x in enumerate((.5, .74, .98)): m.loft([(x, .2, 1.35), (x, .3, 1.85), (x-.03, .06, 2.35-.12*abs(i-1))], [.13, .11, .012], 'handL', grade('#2a2020', '#8a7050', '#fff4d0'), nv=9, nu=13) # 前足の大爪
    m.pair = False; rng = np.random.default_rng(12)
    for i in range(150): # ほうきのような大尾
        k = rng.random(); z = -1.5-k*2.7; a = rng.random()*math.tau; r = .3*(1-k*.4); m.loft([(math.cos(a)*r*.6, 1.6-.2*k+math.sin(a)*r*.6, z), (math.cos(a)*r*1.8, 1.5-.25*k+math.sin(a)*r*2.3, z-.5), (math.cos(a)*r*2.1, 1.25-.3*k+math.sin(a)*r*2.8, z-1.0)], [.08, .07, .008], f'tail{min(4, int(k*4)+1)}', gray, nv=5, nu=5)
    for i in range(24): z = 1.4-i*.115; m.spike((0, P['back']-.12-max(0, abs(z)-.8)*.2, z), (0, P['back']+.24, z-.4), .11, 'body', gray, 5) # たてがみ
    return m, motions.of('anteater')


def musk_ox():
    m = Model('musk_ox', '瘴谷のジャコウウシ', '四つ足'); coat = fur('#3a2c34', '#140e16', '#5a4450', (6, 11, 6)); poison = ('#3a1a5a', '#9a4ae0', '#c8ff7a')
    P = shapes.beast(m, coat, H=1.35, L=1.35, W=.85, B=1.15, neck=(.55, -.18), nr=.82, skull=.66, snout=.5, sr=.36, leg=.36, foot=.34, hoof=True, tail=(2, .4, .16, -.2), iris='#b8ff5a', slit=.9, eyes=(.68, .12, .5), teeth=0, body=[(-1.3, -.05, .3), (-1.02, .05, .82), (-.4, .08, .95), (.4, .2, 1.05), (.9, .25, .98), (1.18, .15, .74)]); hy, hz = P['head']; ivory = grade('#3a2c28', '#8a7660', '#e8dcb8', '#fffbe8')
    m.loft([(-.62, hy+.36, hz+.06), (0, hy+.52, hz+.14), (.62, hy+.36, hz+.06)], [(.1, .24), (.18, .34), (.1, .24)], 'head', rock('#8a7660', '#3a2c28', '#c8b890', None, .5), up=(0, 1, 0), nv=14, nu=14); m.pair = True
    m.loft([(.42, hy+.42, hz+.08), (.92, hy+.2, hz+.05), (1.18, hy-.35, hz+.22), (1.38, hy-.45, hz+.72), (1.5, hy-.02, hz+1.12)], [.26, .24, .18, .11, .012], 'head', ivory, nv=14, nu=32); m.pair = False # 下がって跳ね上がる角
    for ring, (r, y0, y1) in enumerate(((1.06, 1.75, .5), (1.15, 2.05, .95))): # 地面まで垂れる長い毛
        for i in range(44): a = i/44*math.tau+ring*.07; x, z = math.cos(a)*r, math.sin(a)*r*1.35+.05; m.loft([(x*.86, y0, z*.92), (x*1.06, (y0+y1)/2, z*1.03), (x*1.02, y1+.14*(i % 3), z)], [(.18, .09), (.16, .07), (.014, .01)], 'body', coat, up=Z, nv=6, nu=7)
    rng = np.random.default_rng(13)
    for i in range(15): x = (rng.random()-.5)*1.4; z = 1.1-rng.random()*2.2; y = P['back']+.02-abs(x)*.4; m.crystal((x, y-.15, z), (x*1.45, y+.35+rng.random()*.45, z-.2), .14, 'body', poison, 6)
    return m, motions.of('musk_ox')


BOSSES = [giant_scorpion, sidewinder, cassowary, wolverine, marlin, manta, anteater, musk_ox]
