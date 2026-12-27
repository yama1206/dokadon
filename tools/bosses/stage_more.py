"""狩場をそろえるために足した12種。骨と動きのひな形だけで、見た目は絵から作る（from_art.py）"""
from kit import fur, scales, rock, flat, grade, Model
import motions, shapes
from shapes import horn, ears
from stage6_8 import snake
from stage6_8_mobs import mobm


def plates(m, P, n, z0, z1, colors, up=.3, w=.16):
    """背に並ぶうろこやとげ"""
    for i in range(n): z = z0+(z1-z0)*i/(n-1); m.spike((0, P['back']-.12, z), (0, P['back']+up, z-.3), w, 'body', grade(*colors), 5)


def armadillo():
    m = Model('armadillo', '草原の巨躯アルマジロ', '四つ足'); coat = rock('#8a7450', '#4a3a26', '#c0a878')
    P = shapes.beast(m, coat, H=.95, L=1.15, W=.8, B=1.0, neck=(.6, -.1), nr=.5, skull=.45, snout=.75, sr=.24, leg=.34, foot=.34, tail=(4, .6, .34, -.12), teeth=0); hy, hz = P['head']
    ears(m, (.24, hy+.25, hz-.05), (.4, hy+.7, hz-.15), .16, coat); return m, motions.of('armadillo')


def flower_dragon():
    m = Model('flower_dragon', '古森の毒花竜', '四つ足の竜'); coat = scales('#4a7a4a', '#1e3a2a')
    P = shapes.beast(m, coat, H=1.3, L=1.3, W=.8, B=.85, neck=(1.0, .7), nr=.42, skull=.48, snout=.75, sr=.26, leg=.3, foot=.3, tail=(4, .8, .36, -.12)); plates(m, P, 7, 1.0, -1.2, ('#5a1a4a', '#d84aa0')); return m, motions.of('flower_dragon')


def hermit_crab():
    m = Model('hermit_crab', '樹海の巨大ヤドカリ', '六本脚とはさみ'); coat = rock('#b8562c', '#5c2a1c', '#e0a070')
    shapes.spider(m, coat, coat, R=.75, H=1.0, reach=2.1, abd=1.5, pairs=4, angles=(28, 66, 98, 132)); return m, motions.of('hermit_crab')


def venomKing():
    m = Model('venomKing', '沼地の毒蟲王', '八本脚'); coat = rock('#5a3a7a', '#241430', '#8ac04a')
    shapes.spider(m, coat, coat, R=.9, H=1.1, reach=2.4, abd=1.4, jaw=.6); return m, motions.of('venomKing')


def dune_horn():
    m = Model('dune_horn', '砂丘の大角竜', '四つ足の竜'); coat = scales('#c89a5a', '#6a4824')
    P = shapes.beast(m, coat, H=1.5, L=1.5, W=.95, B=1.2, neck=(.8, .1), nr=.7, skull=.7, snout=.8, sr=.36, leg=.42, foot=.4, tail=(4, .8, .5, -.2)); hy, hz = P['head']
    m.pair = True; horn(m, (.35, hy+.35, hz), (.7, hy+1.0, hz+1.3), .2, ('#6a4a2a', '#e8d0a0')); m.pair = False; return m, motions.of('dune_horn')


def pangolin():
    m = Model('pangolin', '石鱗の大センザンコウ', '四つ足'); coat = scales('#a89a80', '#5a5040', None, .3)
    P = shapes.beast(m, coat, H=1.05, L=1.25, W=.8, B=.95, neck=(.7, .05), nr=.5, skull=.42, snout=.8, sr=.22, leg=.34, foot=.36, tail=(4, .8, .48, -.12), teeth=0); return m, motions.of('pangolin')


def stone_lion():
    m = Model('stone_lion', '神殿の石獅子', '四つ足'); coat = rock('#b8ae98', '#6a6454', '#e0d8c4')
    P = shapes.beast(m, coat, H=1.35, L=1.2, W=.8, B=.95, neck=(.6, .5), nr=.75, skull=.62, snout=.5, sr=.34, leg=.36, foot=.4, tail=(3, .55, .18, .1)); return m, motions.of('stone_lion')


def plumed_serpent():
    m, (hy, hz) = snake('plumed_serpent', '翼羽の大蛇', scales('#2a9a7a', '#0e4a44'), '#f0d890', 9, .5, hood=.2, raise_=1.75)
    shapes.wings(m, (.4, 1.5, .9), 3.2, flat('#3ad0a0', '#ff8a3a'), flat('#2a9a7a'), rise=.8, tip='tip')
    return m, motions.flapping(motions.serpent('plumed_serpent', None, 9, 2, 0, 13), 14)


def griffon():
    m = Model('griffon', '嵐翼のグリフォン', '四つ足と翼'); coat = fur('#c8a868', '#6a4a2a')
    P = shapes.beast(m, coat, H=1.45, L=1.25, W=.75, B=.85, neck=(.7, .75), nr=.5, skull=.5, snout=.6, sr=.26, leg=.32, foot=.36, tail=(3, .7, .16, -.1), teeth=0); shapes.wings(m, (.6, P['back']-.2, .6), 4.0, flat('#5a6a88'), coat, rise=1.1); return m, motions.of('griffon')


def basilisk():
    m = Model('basilisk', '瘴眼のバジリスク', '四つ足の竜'); coat = scales('#4a5a3a', '#1e2418')
    P = shapes.beast(m, coat, H=1.1, L=1.45, W=.95, B=.85, neck=(.8, .3), nr=.52, skull=.55, snout=.8, sr=.32, leg=.34, foot=.36, tail=(4, .9, .42, -.1)); plates(m, P, 9, 1.2, -1.4, ('#3a1a4a', '#b84ae0')); return m, motions.of('basilisk')


def kama_mantis():
    import stage6_8_mobs; m, C = stage6_8_mobs.ice_mantis(); m.boss, m.name, m.tall = 'kama_mantis', '草原の大鎌蟷螂', (1, 2.3); return m, C


def salamander():
    m = mobm('salamander', '沼の大山椒魚', '四つ足', 3.2, 2); coat = scales('#5a4a3a', '#241c18')
    shapes.beast(m, coat, H=.5, L=1.3, W=.75, B=.55, neck=(.5, -.02), nr=.5, skull=.62, snout=.45, sr=.45, leg=.2, foot=.22, tail=(3, .7, .34, -.02), teeth=0); return m, motions.quad_mob(.7, 'lunge')


BOSSES = [armadillo, flower_dragon, hermit_crab, venomKing, dune_horn, pangolin, stone_lion, plumed_serpent, griffon, basilisk, kama_mantis, salamander]
