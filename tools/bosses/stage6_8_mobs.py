"""ステージ6〜8の雑魚（tall=(向き, 長さ m) に合わせて縮めて書き出す）"""
import math
import numpy as np
from kit import Model, fur, scales, rock, flat, grade, eye, mix_to, step, fbm, noise
import motions, shapes
from shapes import Z, tint, stripes, horn, ears, spines
from stage6_8 import LAVA, FROST, cracks


def mobm(id, name, form, tall, axis=1):
    m = Model(id, name, form, 512); m.tall = (axis, tall); m.detail = .66; return m


# ---------- 灼熱の火山 ----------
def fire_wyvern():
    m = mobm('fire_wyvern', '火炎ワイバーン', '飛ぶ', 2.5, 0); coat = scales('#b8402a', '#4a1414', None, .15, '#ffb04a', .3)
    hy, hz = shapes.flybody(m, coat, '#f0a860', R=.46, skull=.34, snout=.5, iris='#ffe04a', tail=0, legs='#6a2a20', neck=.18); m.pair = True; horn(m, (.18, hy+.24, hz-.1), (.3, hy+.55, hz-.6), .08, ('#2a1414', '#c8683a', '#ffd88a')); m.pair = False
    m.bone('tail1', '尾', 'tail', 'body', (0, .66, -.95)); m.bone('tail2', '尾の先', 'tail', 'tail1', (0, .6, -1.6)); m.loft([(0, .68, -.8), (0, .62, -1.5), (0, .66, -2.3)], [.2, .11, .03], ['tail1', 1, 'tail2'], coat, nv=12, nu=14); m.crystal((0, .64, -2.15), (0, .72, -2.7), .15, 'tail2', LAVA, 5)
    for i in range(6): z = .5-i*.27; m.spike((0, 1.2-i*.08, z), (0, 1.5-i*.08, z-.22), .08, 'body', grade(*LAVA), 5)
    shapes.wings(m, (.34, 1.12, .2), 2.4, flat('#d8622a', '#7a2418', 2.2), coat, thick=.06, rise=.4); return m, motions.flyer(.5)


def beetle(m, shell, leg, *, abd=1.2, H=.75, reach=1.35, eyes='#ffd23a', fang=('#2a2024', '#c8b0a0')):
    """甲虫：八本脚の骨から4本目を除いた六本脚。腹の上に固い羽"""
    shapes.spider(m, leg, leg, R=.72, H=H, reach=reach, abd=abd*.86, eyes=eyes, fang=fang, r=.12, pairs=3, jaw=.2, angles=(42, 88, 128))
    for s in (1,): m.pair = True; m.loft([(.1, H+.35, -.15), (abd*.42, H+.5, -.5-abd*.45), (abd*.40, H+.42, -.5-abd*1.1), (.08, H+.15, -.55-abd*1.72)], [(abd*.3, .3, .1), (abd*.52, abd*.62, .15), (abd*.46, abd*.52, .15), (.06, .06)], 'abd', shell, nv=22, nu=22); m.pair = False
    m.ball((0, H+.18, .42), (.74, .44, .46), 'body', shell, 13)


def magma_beetle():
    m = mobm('magma_beetle', 'マグマビートル', '六本脚', .95); shell = cracks(rock('#4a3a3a', '#1c1416', '#7a5a50', None, .6), '#ff7a22', .98, 2.4); beetle(m, shell, flat('#2c2022', '#120c0e'), abd=1.35, eyes='#ff8a2a')
    for i in range(7): a = i*2.4; r = .62*math.sqrt(i/7); m.crystal((math.sin(a)*r, 1.55-r*.4, -1.25+math.cos(a)*r), (math.sin(a)*r*1.4, 2.0-r*.3, -1.4+math.cos(a)*r*1.4), .16, 'abd', LAVA, 6)
    return m, motions.spider_mob('call', 1.)


def molten_beast():
    m = mobm('molten_beast', '溶岩獣', '四つ足', 1.35); coat = cracks(rock('#5a4644', '#231a1c', '#8a6a5c', None, .6), '#ff7a22', .97, 2.4)
    P = shapes.beast(m, coat, H=1.0, L=1., W=.76, B=.9, neck=(.55, .15), nr=.6, skull=.56, snout=.5, sr=.34, leg=.36, foot=.32, tail=(3, .4, .2, -.05), iris='#ffe04a', slit=1., teeth=4, claw=('#2a1a18', '#ff9a4a')); hy, hz = P['head']; m.pair = True
    horn(m, (.3, hy+.3, hz), (.7, hy+.62, hz+.55), .16, ('#2a1a18', '#8a3a20', '#ffd88a'), curve=(.18, 0, -.1)); m.pair = False
    for i in range(6): z = .9-i*.38; m.crystal((0, P['back']-.2, z), (0, P['back']+.35-abs(z)*.12, z-.2), .17, 'body', LAVA, 5)
    return m, motions.quad_mob(.9, 'toss')


def scorpion():
    m = mobm('scorpion', '火口サソリ', '八本脚', 1.15); coat = cracks(scales('#8a2c20', '#3a1010', None, .2), '#ff8a2a', 1.0, 2.6)
    shapes.scorpion(m, coat, grade('#5a1c18', '#b84a28', '#2a0c0c'), claw=('#7a2418', '#2a1010', '#120606'), sting=('#5a1408', '#ff7a2a', '#ffe08a')); C = motions.spider(None, dict(atk=('stabs', .9, .3, 1.9))); motions.stinger(C, {'atk': .9}); return m, motions.mob(C, 'atk', .9)


# ---------- 氷雪地帯 ----------
def snow_owl():
    m = mobm('snow_owl', '雪フクロウ', '飛ぶ', 2.1, 0); coat = tint(fur('#eef2f8', '#b8c4d4', '#ffffff', (8, 8, 5)), '#6a7488', lambda g: step(.62, .7, noise(g.p, 6))*step(-.2, .3, g.n[..., 1])*.8)
    hy, hz = shapes.flybody(m, coat, '#ffffff', R=.54, skull=.5, beak=(.2, .1, -.16, ('#2a2a34', '#5a5a68')), iris='#ffc82a', tail=.6, legs='#f0f0f4', eye_at=(.42, .12, .82)); m.pair = True
    m.ball((.2, hy+.05, hz+.36), (.25, .29, .14), 'head', flat('#fafcff', '#c8d4e4', 8), 12); m.pair = False; shapes.feathers(m, (.38, 1.05, .15), 1.9, coat, coat); return m, motions.flyer(.6, flap=34)


def ice_seal():
    m = mobm('ice_seal', '氷海アザラシ', '長い体', .95); n = 3; coat = tint(fur('#aebccc', '#6a7c94', '#e8f0f8', (6, 6, 3)), '#54637c', lambda g: step(.62, .7, noise(g.p, 4))*step(-.1, .4, g.n[..., 1]))
    m.bone('body', '体', 'body', '', (0, .62, .3), .85); m.bone('neck1', '首', 'joint', 'body', (0, .75, .85), .6); m.bone('head', '頭', 'head', 'neck1', (0, 1.1, 1.3), .55, (0, 0, .15)); m.bone('jaw', 'あご', 'joint', 'head', (0, .95, 1.5))
    for i in range(n): m.bone(f'seg{i+1}', f'胴{i+1}', 'tail', f'seg{i}' if i else 'body', (0, .5-.08*i, -.2-.55*i), .62-.14*i)
    m.loft([(0, .24, -2.0), (0, .32, -1.6), (0, .48, -.9), (0, .6, -.1), (0, .68, .6), (0, .9, 1.05), (0, 1.1, 1.35), (0, 1.1, 1.6)], [(.12, .06), (.26, .2), (.5, .45), (.68, .6), (.62, .62), (.46, .48), (.42, .4), (.26, .24)], ['seg3', 1.4, 'seg2', 2.2, 'seg1', 3, 'body', 4.2, 'neck1', 5.4, 'head'], coat, nv=26, nu=40)
    m.ball((0, 1.02, 1.66), (.26, .19, .2), 'head', flat('#dce6f0', '#a8b8cc'), 12); m.ball((0, 1.14, 1.82), (.1, .07, .06), 'head', flat('#1a1a24'), 8); m.pair = True; m.ball((.25, 1.24, 1.52), .1, 'head', eye('#1c2438', slit=1.), 12, texels=3); m.spike((.1, .92, 1.76), (.1, .7, 1.8), .045, 'head', grade('#e8e4d0', '#ffffff'), 6)
    for i in range(3): m.spike((.18, 1.0+.03*i, 1.76), (.46, 1.0+.07*i-.05, 1.72), .012, 'head', flat('#f0f4f8'), 4)
    m.pair = False; m.bone('wingL', '左の前ひれ', 'wing', 'body', (.52, .5, .5)); m.loft([(.45, .52, .5), (.85, .2, .45), (1.2, .05, .2)], [(.2, .08), (.2, .05), (.06, .02)], 'wingL', coat, nv=12, nu=12); m.pair = True; m.loft([(.05, .26, -1.9), (.24, .2, -2.25), (.42, .16, -2.6)], [(.1, .05), (.17, .04), (.04, .02)], 'seg3', coat, nv=10, nu=10); m.pair = False
    for i in range(5): z = .5-i*.35; m.crystal((0, 1.15-abs(z-.3)*.18, z), (0, 1.55-abs(z)*.2, z-.2), .12, 'body' if z > -.2 else 'seg1', FROST, 5)
    C = motions.serpent_mob(n, 1, 'lunge', .9, 9)
    return m, motions.flapping(C, 14, ('wing',), 1., 0)


def snow_fox():
    m = mobm('snow_fox', '雪ギツネ', '四つ足', 1.05); coat = fur('#f4f7fc', '#c0d0e4', '#ffffff', (8, 8, 3)); P = shapes.beast(m, coat, H=1.05, L=.95, W=.46, B=.56, neck=(.45, .32), nr=.36, skull=.42, snout=.45, sr=.15, leg=.19, foot=.16, tail=(4, .42, .21, .02), tailcoat=tint(coat, '#7ac0f0', lambda g: step(-2.2, -2.7, g.p[..., 2])), legcoat=tint(coat, '#8ac0e8', lambda g: step(.6, .2, g.p[..., 1])*.8), iris='#4ac8ff', slit=.6, teeth=3); hy, hz = P['head']
    ears(m, (.22, hy+.24, hz), (.36, hy+.78, hz-.05), .17, coat, inner='#8ac0e8'); return m, motions.quad_mob(1.15)


def ice_beetle():
    m = mobm('ice_beetle', '氷甲虫', '六本脚', 1.15); shell = lambda g: mix_to(scales('#7ab8e0', '#3a6a9c', None, .3, '#e8fbff', .3)(g), '#f4fdff', step(.5, .95, g.n[..., 1])*.6); beetle(m, shell, flat('#34507a', '#1c2c48'), abd=1.4, eyes='#ffe04a')
    m.loft([(0, .9, 1.25), (0, 1.15, 1.75), (0, 1.7, 2.05), (0, 2.15, 1.95)], [.17, .14, .1, .012], 'head', grade('#3a6a9c', '#a8e0f8', '#ffffff'), nv=10, nu=16); m.pair = True; m.spike((0, 1.6, 2.0), (.34, 2.0, 2.15), .07, 'head', grade('#a8e0f8', '#ffffff'), 6); m.pair = False
    return m, motions.spider_mob('stabs', .9)


def ice_mantis():
    m = mobm('ice_mantis', '氷カマキリ', '六本脚', 1.65); green = scales('#8ad0e4', '#3a7aa0', None, .16, '#e8ffff', .25); thin = grade('#4a8ab0', '#b8ecfa')
    H = 1.0; m.bone('body', '体', 'body', '', (0, H, 0), .6, (0, .5, .3)); m.bone('abd', '腹', 'tail', 'body', (0, H, -.3), .5, (0, 0, -.8)); m.bone('head', '頭', 'head', 'body', (0, H+1.35, .85), .4, (0, 0, .1)); m.bone('jawL', '左の牙', 'joint', 'head', (.08, H+1.22, 1.05))
    m.loft([(0, H-.05, -.3), (0, H+.1, .1), (0, H+.7, .55), (0, H+1.3, .82)], [(.26, .22), (.27, .25), (.16, .15), (.13, .12)], 'body', green, nv=16, nu=20); m.loft([(0, H, -.2), (0, H+.02, -.9), (0, H+.05, -1.8), (0, H+.18, -2.5)], [(.2, .2), (.38, .3), (.32, .24), (.02, .02)], 'abd', green, nv=20, nu=20)
    m.loft([(-.34, H+1.46, .88), (0, H+1.38, 1.0), (.34, H+1.46, .88)], [(.12, .13), (.16, .22), (.12, .13)], 'head', green, up=(0, 1, 0), nv=14, nu=14); m.pair = True; m.ball((.32, H+1.5, .94), (.14, .19, .15), 'head', eye('#ff6a9a', slit=.6), 12, texels=2.5); m.spike((.08, H+1.55, 1.0), (.3, H+2.05, 1.3), .025, 'head', thin, 5); m.pair = False; m.spike((.08, H+1.24, 1.02), (.02, H+1.05, 1.12), .05, 'jawL', thin, 6)
    m.loft([(.1, H+.28, -.2), (.3, H+.4, -.9), (.28, H+.3, -2.2)], [(.08, .03), (.26, .04), (.04, .02)], 'abd', lambda g: mix_to(flat('#c8f4ff', '#7ac0e0')(g), '#ffffff', .2), nv=10, nu=14)
    root, knee, hand = np.array([.18, H+1.0, .72]), np.array([.62, H+.75, 1.35]), np.array([.55, H+1.5, 1.6]); m.bone('legL1', '左の腕', 'leg', 'body', root, .25, tuple((knee-root)*.6)); m.bone('shinL1', '左の鎌', 'leg', 'legL1', knee, .35, (0, .5, .3))
    m.loft([root, (root+knee)/2, knee], [.1, .13, .1], 'legL1', green, nv=10, nu=9); m.loft([knee, (knee+hand)/2, hand], [.1, .14, .08], 'shinL1', green, up=(1, 0, 0), nv=10, nu=10); m.loft([hand, hand+[0, .1, .4], hand+[0, -.25, .85], hand+[0, -.85, .95]], [(.04, .1), (.035, .16), (.03, .12), .008], 'shinL1', grade('#7ac0e8', '#e8fdff', '#ffffff'), up=(1, 0, 0), nv=9, nu=18)
    for i, a in ((2, 78), (3, 118)):
        a = math.radians(a); s, c = math.sin(a), math.cos(a); root = np.array([.2*s, H, .12*c]); knee = root+[.7*s, .42, .75*c]; end = np.array([1.25*s, .02, 1.45*c]); m.bone(f'legL{i}', f'左の脚{i}', 'leg', 'body', root, .2); m.bone(f'shinL{i}', f'左のすね{i}', 'foot', f'legL{i}', knee); m.loft([root, knee, end], [.075, .065, .012], [f'legL{i}', 1, f'shinL{i}'], thin, up=(0, 1, .01), nv=8, nu=16)
    return m, motions.spider_mob('stabs', .8)


def monkey_head(m, y, coat, skin, z=.06, iris='#ffb030'):
    m.ball((0, y, z), (.33, .34, .32), 'head', coat, 14); m.ball((0, y-.03, z+.2), (.24, .25, .16), 'head', skin, 12); m.loft([(0, y-.12, z+.26), (0, y-.13, z+.4), (0, y-.12, z+.46)], [(.16, .1), (.13, .09), (.05, .04)], 'head', skin, nv=12, nu=9); m.loft([(-.12, y-.2, z+.28), (0, y-.22, z+.42), (.12, y-.2, z+.28)], [.025, .03, .025], 'jaw', flat('#7a2434'), nv=6, nu=7)
    m.pair = True; m.ball((.1, y+.05, z+.33), .05, 'head', eye(iris, slit=.9), 10, texels=3); m.ball((.33, y, z), (.07, .11, .09), 'head', skin, 8); m.pair = False


def snow_monkey():
    m = mobm('snow_monkey', '雪ザル', '二本足', 1.25); coat = fur('#d8d4d0', '#948c8c', '#f4f0ec', (7, 10, 7)); skin = flat('#d8605a', '#a83c40', 5); P = shapes.human(m, tall=.8, bulk=1.25, skin=skin, armor=coat, chest=coat, legs=coat, arms=coat, hands=skin, boots=skin); s = .8; monkey_head(m, 2.72*s, coat, skin)
    for i in range(16): a = i/16*math.tau; m.spike((math.sin(a)*.46, 2.2*s, math.cos(a)*.34), (math.sin(a)*.62, 1.85*s, math.cos(a)*.46), .11, 'chest', coat, 5)
    m.bone('tail1', '尾', 'tail', 'body', (0, 1.4*s, -.26)); m.loft([(0, 1.4*s, -.24), (0, 1.5*s, -.5), (0, 1.75*s, -.62)], [.08, .09, .03], 'tail1', coat, nv=9, nu=9); C = motions.biped(None, dict(atk=('throw', 1., .3, 2.)))
    m.settle = True; return m, motions.mob(motions.gorilla(C, motions.fours('snow_monkey', (.33, .06), (0, 0), .65, .62, .1), dict(atk=[(0, 1), (.6, 0), (1.05, .1), (1.55, 1)], flinch=[(0, 1), (.14, .7), (.6, 1)], defeat=[(0, 1), (.9, 0)]), .34, .14), 'atk', 1.)


# ---------- 忘却の地下墓地 ----------
BONE = flat('#dcd2b8', '#8a7c66', 5); IRON = flat('#7a7884', '#3a3844', 4)


def skull(m, y, color=BONE, glow='#7ae0ff', z=.06, big=1.):
    r = .3*big; m.ball((0, y+.05, z), (r*.92, r, r*1.05), 'head', color, 15); m.loft([(0, y-.12*big, z+r*.4), (0, y-.14*big, z+r*.85), (0, y-.14*big, z+r*1.1)], [(r*.62, r*.42), (r*.58, r*.4), (r*.3, r*.25)], 'head', color, nv=14, nu=8); m.loft([(0, y-.32*big, z), (0, y-.35*big, z+r*.6), (0, y-.33*big, z+r*1.05)], [(r*.55, .04), (r*.55, .05), (r*.3, .04)], 'jaw', color, nv=12, nu=9); dark = flat('#141018', '#08060a')
    m.pair = True; m.ball((r*.4, y+.02, z+r*.86), (r*.27, r*.29, r*.18), 'head', dark, 10); m.ball((r*.4, y+.02, z+r*1.02), r*.1, 'head', flat(glow), 8, texels=2); m.pair = False; m.spike((0, y-.02, z+r*1.0), (0, y-.12*big, z+r*1.12), r*.11, 'head', dark, 4)
    for i in range(6): x = (i-2.5)*r*.17; m.spike((x, y-.22*big, z+r*1.02), (x, y-.3*big, z+r*1.02), .028*big, 'head', flat('#fff8e4', '#e0d4b8'), 4)


def bones_body(m, s=1.):
    """骨だけの人型：骨の名前は human と同じ"""
    P = shapes.human(m, tall=s, bulk=.95, skin=flat('#1c1820', '#0e0c12'), thin=.36, chest=flat('#1c1820', '#0e0c12'), legs=BONE, arms=BONE, hands=BONE, boots=BONE, neck=False)
    m.loft([(0, 1.4*s, -.08), (0, 1.9*s, -.13), (0, 2.45*s, -.05), (0, 2.62*s, 0)], [.075, .085, .08, .07], ['body', 1, 'chest'], BONE, up=Z, nv=8, nu=16, bump=lambda p: .02*np.sin(p[..., 1]*42))
    m.pair = True
    for i in range(5): y = (2.3-.13*i)*s; w = .42-.035*abs(i-1); m.loft([(.02, y+.03, -.16), (w*.8, y+.02, -.12), (w, y-.05, .06), (w*.55, y-.1, .27), (.04, y-.1, .3)], [.035, .042, .04, .036, .03], 'chest', BONE, up=(0, 1, 0), nv=7, nu=15)
    m.loft([(.02, 1.45*s, -.1), (.27, 1.5*s, -.02), (.2, 1.3*s, .1)], [.07, .09, .05], 'body', BONE, nv=8, nu=9); m.ball((.45, 2.32*s, 0), .11, 'armL', BONE, 9); m.pair = False; return P


def skeleton():
    m = mobm('skeleton', 'スケルトン', '二本足', 1.75); P = bones_body(m); skull(m, 2.78); shapes.blade(m, (-.65, 1.08, .12), (0, .3, 1), 1.35, .09, grade('#6a5a50', '#b0a498', '#d8d0c0'), guard='#6a4a30'); return m, motions.biped_mob('slash', .8)


def archer():
    m = mobm('archer', '骸骨弓兵', '二本足', 1.75); P = bones_body(m); skull(m, 2.78, glow='#ff6a4a'); cloth = fur('#5a3a34', '#2c1a1a', None, (5, 10, 5))
    m.loft([(0, 3.14, -.06), (0, 2.95, -.06), (0, 2.6, -.1), (0, 2.42, -.08)], [(.06, .06), (.36, .36), (.38, .36), (.46, .34)], 'head', cloth, up=Z, nv=16, nu=14); m.loft([(0, 1.55, 0), (0, 1.3, 0), (0, .95, 0)], [(.33, .26), (.38, .32), (.44, .38)], 'body', cloth, up=Z, nv=16, nu=8)
    m.only = True; w = np.array([.65, 1.08, .16]); wood = grade('#3a2418', '#8a5a34', '#3a2418'); m.loft([w+[0, -.95, -.32], w+[0, -.5, .12], w, w+[0, .5, .12], w+[0, .95, -.32]], [.015, .04, .05, .04, .015], 'handL', wood, up=Z, nv=7, nu=20); m.loft([w+[0, -.93, -.32], w+[0, .93, -.32]], [.008, .008], 'handL', flat('#e8e0d0'), up=Z, nv=4, nu=2); m.only = False
    m.loft([(-.25, 2.3, -.28), (.1, 1.75, -.3)], [.11, .1], 'chest', flat('#5a3a24', '#2c1a10'), nv=9, nu=5)
    for i in range(4): x = -.3+i*.05; m.loft([(x, 2.3, -.28), (x-.12, 2.62, -.27)], [.012, .035], 'chest', flat('#d8d0c0'), nv=4, nu=2)
    b, C = 1., motions.biped(None, dict(atk=('call', 1., .3, 2.)), 1., False, False) # 弓を引いて放つ
    C['atk'] = motions.K(2., {'chest': [(b*.5, 0, -48, 0), (b, 0, -50, 0), (b+.4, 0, -46, 0)], 'head': [(b*.5, 0, 46, 0), (b, 0, 48, 0), (b+.4, 0, 44, 0)], 'armL': [(b*.5, -84, 46, 0), (b, -86, 48, 0), (b+.4, -80, 46, 0)], 'handL': [(b*.5, -4, 0, 0), (b+.4, -4, 0, 0)], 'armR': [(b*.45, -80, 40, 0), (b*.9, -70, -20, -30), (b, -66, -36, -34), (b+.3, -50, -30, -20)], 'handR': [(b*.45, -20, 0, 0), (b*.9, -112, 0, 0), (b, -80, 0, 0)], 'thighL': [(b*.5, -12, 0, 6)], 'thighR': [(b*.5, 14, 0, -6)]})
    return m, motions.mob(C, 'atk', b)


def wisp():
    m = mobm('wisp', '怨念火', 'ただよう', .95); m.glow = .9; m.alpha = .9; m.bone('body', '体', 'body', '', (0, .7, 0), 1.); m.bone('top', '炎の先', 'head', 'body', (0, 1.2, 0), .5)
    fire = lambda g: mix_to(mix_to(np.broadcast_to(np.array([.10, .22, .72], np.float32), g.p.shape), '#5ac8ff', step(.4, 1.5, g.p[..., 1]+.3*fbm(g.p, 2.5))), '#e8ffff', step(.45, .95, g.n[..., 2])*step(.2, .7, g.p[..., 1])*step(1.7, 1., g.p[..., 1])*.8)
    m.loft([(0, .02, 0), (0, .15, 0), (0, .6, 0), (.05, 1.1, -.05), (-.12, 1.65, -.12), (.06, 2.25, -.2)], [.08, .42, .72, .58, .3, .015], ['body', 3, 'top'], fire, up=Z, nv=24, nu=30, bump=lambda p: (fbm(p, 2.6)-.5)*.3)
    for i in range(5): a = i/5*math.tau; x, z = math.cos(a), math.sin(a); m.loft([(x*.45, .5, z*.45), (x*.8, .95, z*.75), (x*.62, 1.5+.1*(i % 2), z*.55)], [.22, .17, .01], 'body', fire, up=Z, nv=10, nu=12)
    m.pair = True; m.loft([(.12, .86, .66), (.26, .94, .64), (.4, 1.06, .56)], [.03, .1, .03], 'body', flat('#0c1440', '#0c1440'), nv=9, nu=9); m.pair = False; m.loft([(-.24, .56, .68), (0, .46, .74), (.24, .56, .68)], [.03, .09, .03], 'body', flat('#0c1440', '#0c1440'), nv=9, nu=12); return m, motions.blob(False)


def zombie():
    m = mobm('zombie', '腐乱兵', '二本足', 1.7); skin = tint(flat('#7a8a62', '#48583c', 3), '#8a3a3c', lambda g: step(.62, .7, fbm(g.p, 3.4))); rag = tint(fur('#5a4a48', '#2a2224', None, (4, 8, 4)), '#6a2a28', lambda g: step(.6, .7, fbm(g.p, 2))); s = 1.
    P = shapes.human(m, tall=s, bulk=1.08, skin=skin, chest=rag, legs=rag, arms=skin, boots=skin); y = 2.75; m.ball((0, y, .06), (.27, .33, .3), 'head', skin, 15, bump=lambda p: (fbm(p, 5)-.5)*.08); m.loft([(0, y-.26, .05), (0, y-.3, .24), (0, y-.27, .34)], [(.19, .06), (.17, .06), (.08, .04)], 'jaw', skin, nv=12, nu=9); m.ball((0, y-.16, .28), (.13, .07, .08), 'head', flat('#2a0c10'), 9)
    m.pair = True; m.ball((.11, y+.05, .3), .065, 'head', eye('#e8e4a0', slit=1., pupil='#8a8a50'), 10, texels=2); m.pair = False
    for i in range(10): a = 1.7+i*.31; m.loft([(math.sin(a)*.2, y+.2, math.cos(a)*.24), (math.sin(a)*.32, y-.12, math.cos(a)*.34-.02)], [.05, .008], 'head', flat('#2a2620'), up=Z, nv=5, nu=5)
    for i in range(9): a = i/9*math.tau; m.loft([(math.sin(a)*.32, 1.4, math.cos(a)*.25), (math.sin(a)*.42, .85-.12*(i % 3), math.cos(a)*.36)], [(.15, .03), (.03, .01)], 'body', rag, up=Z, nv=6, nu=6)
    m.pair = True
    for i in range(3): m.spike((.6+i*.05, .98, .14), (.6+i*.06, .74, .2), .035, 'handL', grade('#c8c0a0', '#4a4438'), 5)
    m.pair = False; C = motions.biped(None, dict(atk=('hooks', .95, .3, 2.)), .7); C = motions.mob(C, 'atk', .95) # 両腕を前へ出して歩く
    for name in ('idle', 'walk', 'dash'): d = C[name]['duration']; C[name]['tracks'].update({'arm'+x: [[round(d*i/8, 4), [-68+5*math.sin(i/8*math.tau+k), 0, 0]] for i in range(9)] for x, k in (('L', 0), ('R', 1.5))})
    return m, C


def cursed_knight():
    m = mobm('cursed_knight', '呪いの甲冑', '二本足の武者', 1.95); plate = tint(scales('#4a4a5c', '#1e1c28', None, .3, '#9a9ab4', .2), '#8a3ae0', lambda g: step(1.0, 1.05, 1-np.abs(fbm(g.p, 2.4)*2-1)*2.4+.1)); gold = flat('#a88a4a', '#5a4424'); s = 1.
    P = shapes.human(m, tall=s, bulk=1.4, skin=plate, armor=plate); y = 2.74; m.loft([(0, y-.3, .02), (0, y-.1, .04), (0, y+.18, .03), (0, y+.36, 0)], [(.27, .27), (.32, .34), (.29, .31), (.08, .08)], 'head', plate, up=Z, nv=16, nu=14, power=2.6); m.loft([(-.24, y, .32), (0, y, .38), (.24, y, .32)], [.03, .035, .03], 'head', flat('#c87aff', '#c87aff'), nv=6, nu=9, texels=2)
    m.loft([(0, y+.3, .2), (0, y+.56, -.02), (0, y+.35, -.5), (0, y-.1, -.62)], [(.03, .05), (.06, .13), (.06, .13), .012], 'head', flat('#5a1c8a', '#2a0c48'), up=(1, 0, 0), nv=9, nu=16); m.pair = True
    m.ball((.66, 2.36, 0), (.34, .27, .34), 'armL', plate, 13); m.spike((.72, 2.55, 0), (1.0, 2.95, -.05), .1, 'armL', grade('#3a3848', '#a88a4a'), 6); m.ball((.38, .8, .1), (.17, .18, .18), 'footL', plate, 9); m.pair = False; m.loft([(0, 1.62, .33), (0, 1.62, .4)], [.13, .05], 'body', gold, nv=10, nu=3)
    m.only = True; m.loft([(.92, 1.95, .28), (.94, 1.45, .34), (.92, .75, .28)], [(.42, .06), (.5, .08), (.05, .03)], 'handL', plate, up=Z, nv=18, nu=14); m.ball((.94, 1.5, .4), (.14, .14, .07), 'handL', gold, 9); m.only = False; shapes.blade(m, (-.92, 1.06, .14), (0, .32, 1), 1.75, .14, grade('#3a3448', '#8a88a0', '#d8d8ec'), guard='#a88a4a', thick=.05); return m, motions.biped_mob('cleave', 1., True, .75)


def shaman():
    m = mobm('shaman', '呪術師', '二本足', 1.75); robe = tint(fur('#4a2c5a', '#20102c', None, (4, 9, 4)), '#c8a04a', lambda g: step(.12, .08, np.abs(g.p[..., 1]-.35))*.8); P = shapes.human(m, tall=1., bulk=.95, skin=flat('#7a8a8a', '#4a5a5c'), cloth=robe, chest=robe, legs=robe, arms=robe)
    m.loft([(0, 1.75, 0), (0, 1.2, 0), (0, .6, 0), (0, .12, 0)], [(.32, .26), (.4, .34), (.5, .44), (.6, .54)], 'body', robe, up=Z, nv=22, nu=14, bump=lambda p: .035*np.sin(np.arctan2(p[..., 2], p[..., 0])*9)); skull(m, 2.78, flat('#e8dcc0', '#9a8a6a', 5), '#c86aff', big=1.05)
    m.loft([(0, 3.2, -.05), (0, 3.02, -.04), (0, 2.7, -.1), (0, 2.42, -.06)], [(.05, .05), (.36, .35), (.39, .37), (.5, .36)], 'head', robe, up=Z, nv=16, nu=14); m.pair = True; horn(m, (.24, 3.0, .02), (.56, 3.42, -.08), .08, ('#3a2c28', '#c8b088', '#fffbe8'), curve=(.12, 0, 0)); m.pair = False
    w = np.array([-.65, 1.08, .16]); m.loft([w+[0, -1.0, .02], w, w+[0, 1.55, 0]], [.04, .045, .05], 'handR', grade('#2c1a14', '#6a4630', '#3a2418'), up=Z, nv=8, nu=12); m.crystal(w+[0, 1.5, 0], w+[0, 2.05, 0], .15, 'handR', ('#5a1aa0', '#c06aff', '#f8e8ff'), 6)
    for i in range(3): a = i*2.1; m.loft([w+[math.sin(a)*.08, 1.45, math.cos(a)*.08], w+[math.sin(a)*.3, 1.75, math.cos(a)*.3], w+[math.sin(a)*.14, 2.1, math.cos(a)*.14]], [.035, .035, .01], 'handR', flat('#4a3020', '#2a1810'), up=Z, nv=6, nu=10)
    return m, motions.biped_mob('cleave', 1.)


BOSSES = [fire_wyvern, magma_beetle, molten_beast, scorpion, snow_owl, ice_seal, snow_fox, ice_beetle, ice_mantis, snow_monkey, skeleton, archer, wisp, zombie, cursed_knight, shaman]
