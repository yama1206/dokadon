"""効果音を作る：CC0 の素材（snd/SOURCES.md）を重ね、高さ・長さ・大きさをそろえて snd/*.mp3 に書き出す。

使い方：python tools/build-sounds.py 素材のフォルダー   （numpy と ffmpeg が要る。素材は配布元の zip をほどいた物）
"""
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100
SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parent.parent/'snd'
FILES = {p.name: p for p in sorted(SRC.rglob('*')) if p.suffix in ('.ogg', '.wav', '.mp3') and not p.name.startswith('._') and '__MACOSX' not in str(p)}
noise = np.random.default_rng(7)

def read(name, rate=1.0, start=0, length=None):
    path = SRC/name if '/' in name else FILES[name]
    # rate：1より小さいと、低くゆっくりになる
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-af', f'aresample={SR},asetrate={int(SR*rate)},aresample={SR}', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    if start == 0 and length is None: # 前後の無音を落とす
        on = np.where(np.abs(x) > np.abs(x).max()*.02)[0]; x = x[max(0, on[0]-60):on[-1]+400]
    else: x = x[int(start*SR):None if length is None else int((start+length)*SR)]
    return x/np.abs(x).max()

def band(x, low, high): # 周波数でけずる（端はなだらか）
    f = np.fft.rfftfreq(len(x)*2, 1/SR)+1e-9
    return np.fft.irfft(np.fft.rfft(x, len(x)*2)/np.sqrt(1+(low/f)**4)/np.sqrt(1+(f/high)**4))[:len(x)]
def fade(x, tail=.03, head=.002):
    x = x.copy(); a, b = min(len(x), int(head*SR)), min(len(x), int(tail*SR)); x[:a] *= np.linspace(0, 1, a); x[len(x)-b:] *= np.linspace(1, 0, b)**2; return x
def mix(*layers): # (音, 大きさ, 始まる秒)
    out = np.zeros(max(int(at*SR)+len(x) for x, _, at in layers))
    for x, gain, at in layers: i = int(at*SR); out[i:i+len(x)] += fade(x)*gain
    return out
def whoosh(seconds, low, high, peak=.55): # 風切り：大きくなって消える雑音
    t = np.linspace(0, 1, int(seconds*SR)); shape = np.where(t < peak, (t/peak)**2, np.clip((1-t)/(1-peak), 0, 1)**1.6)
    x = band(noise.normal(size=len(t)), low, high)*shape; return x/np.abs(x).max()
def thump(f0, f1, seconds): # 低い打撃
    t = np.arange(int(seconds*SR))/SR; f = f1+(f0-f1)*np.exp(-t*22); return np.tanh(2.5*np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*5/seconds)) # 倍音を足して、スマホの小さなスピーカーでも聞こえるように
def drum(f=82, seconds=.9): # 和太鼓
    t = np.arange(int(seconds*SR))/SR; skin = band(noise.normal(size=len(t)), 200, 1800)*np.exp(-t*60); skin /= np.abs(skin).max()
    return mix((thump(f*1.7, f, seconds), 1, 0), (thump(f*2.6, f*1.59, seconds*.5), .35, 0), (skin, .35, 0))
def ring(freqs, seconds, attack=.004): # 鈴・ため
    t = np.arange(int(seconds*SR))/SR; x = sum(np.sin(2*np.pi*f*t)*np.exp(-t*(3+i*1.5)/seconds)/(i+1) for i, f in enumerate(freqs)); return x*np.minimum(1, t/attack)/len(freqs)

def save(name, x, loud=.2, kbps=80, once=True):
    if once: x = fade(x)
    x = band(x, 45, 16000); heard = band(x, 110, 9000)
    n = int(.05*SR); total = np.cumsum(np.concatenate([np.zeros(n), heard**2, np.zeros(n)])); power = np.sqrt((total[n:]-total[:-n]).max()/n); x = np.tanh(x*loud/power*1.05)*.95 # 感じる大きさをそろえる
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', f'{kbps}k', '-map_metadata', '-1', OUT/f'{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)

R = read
def several(name, items, **kw):
    for i, x in enumerate(items): save(f'{name}{i+1}', x, **kw)

def main():
    for old in OUT.glob('*.mp3'): old.unlink()
    # ---------- 狩人 ----------
    several('swing', [mix((whoosh(.34, 260, 2200), 1, 0), (R(s, .8), .45, .1)) for s in ('swish_2.wav', 'swish_4.wav')])
    several('swingBig', [mix((whoosh(.46, 150, 1700, .5), 1, 0), (whoosh(.3, 900, 5000, .6), .25, .1), (R(s, .55), .6, .12)) for s in ('swish_3.wav', 'swish_2.wav')])
    several('hit', [mix((R(a), .8, 0), (R(b, .8), .7, .005), (thump(170, 60, .16), .8, 0)) for a, b in (('chop.ogg', 'blade_03.ogg'), ('attack_01.ogg', 'sword_clash.4.ogg'), ('hit_03.ogg', 'blade_01.ogg'))])
    several('hitBig', [mix((R(a, .75), .8, 0), (R(b, .8), .8, 0), (R('sword_clash.9.ogg', .8), .25, .01), (thump(150, 42, .36), 1.1, 0)) for a, b in (('chop.ogg', 'slam_02.ogg'), ('attack_01.ogg', 'slam_04.ogg'))], loud=.26)
    several('guard', [mix((R(a, .85), .8, 0), (R('metal_slam_01.ogg', .9), .7, 0), (thump(140, 60, .2), .7, 0)) for a in ('sword_clash.1.ogg', 'sword_clash.9.ogg')])
    several('hurt', [mix((R(a, .9), .9, 0), (R('dropLeather.ogg'), .7, 0), (thump(160, 55, .2), .9, 0)) for a in ('hit_04.ogg', 'sfx100v2_hit_01.ogg')])
    several('roll', [mix((R(a), 1, 0), (R('dropLeather.ogg', .9), .8, .16), (whoosh(.28, 200, 1400), .35, 0)) for a in ('cloth1.ogg', 'cloth2.ogg')], loud=.12)
    save('draw', mix((R('drawKnife2.ogg', .85), 1, 0), (ring([2900, 4350, 6100], .45), .5, .12)), loud=.13)
    save('sheathe', mix((R('drawKnife3.ogg', .9), 1, 0), (R('metalLatch.ogg', .7), .7, .2)), loud=.13)
    save('bowDraw', mix((band(R('creak3.ogg', .8), 200, 3500), .7, 0), (R('handleSmallLeather2.ogg', .9), .7, .05)), loud=.08)
    several('bowShoot', [mix((R('Bow.wav', r), 1, 0), (whoosh(.2, 900, 5200, .25), .4, .08)) for r in (1, .92)], loud=.18)
    several('arrowHit', [mix((R(a), .8, 0), (thump(190, 80, .1), .7, 0)) for a in ('wood_hit_01.ogg', 'eat_02.ogg')], loud=.17)
    for level, base in ((1, 660), (2, 880), (3, 1174)): save(f'charge{level}', mix((ring([base, base*1.5, base*2.01], .5), 1, 0), (whoosh(.35, 1200, 6000, .3), .12*level, 0)), loud=.12)
    several('step', [band(R(f'footstep0{i}.ogg', .9), 60, 2600) for i in (0, 1, 2, 7)], loud=.1)
    save('down', mix((R('slam_03.ogg', .8), 1, 0), (R('dropLeather.ogg', .7), .8, .05), (R('metal_falling_02.ogg', .8), .25, .15)))
    save('rise', mix((ring([392, 587, 784, 1175], 1.4, .05), 1, 0), (ring([784, 1175], 1.2, .05), .5, .18)), loud=.13)
    save('thunder', mix((R('sfx100v2_thunder_01.ogg', 1.5, .6, 1.3), 1, 0), (R('sfx100v2_hit_03.ogg'), .6, 0)))
    # ---------- 小型獣 ----------
    several('boar', [mix((R('boar_0.ogg', r), 1, 0), (R('grunt_06.ogg', g), .55, .02)) for r, g in ((.95, 1.05), (.85, .95))], loud=.17)
    save('boarHurt', mix((R('boar_0.ogg', 1.25), 1, 0), (R('grunt_04.ogg', 1.05), .5, 0)), loud=.16)
    save('boarDie', mix((R('grunt_07.ogg', .9), .8, 0), (R('boar_0.ogg', .75), .9, .1), (R('slam_02.ogg', .8), .8, .55)), loud=.18)
    several('rat', [R('qubodupSqueakyRatAttack.ogg', r) for r in (.95, .85)], loud=.1)
    save('ratHurt', R('qubodupSqueakyRatPain.ogg', .92), loud=.1)
    save('ratDie', mix((R('qubodupSqueakyRatDeath.ogg', .85), 1, 0), (R('dropLeather.ogg', 1.1), .5, .3)), loud=.12)
    several('slime', [R(a) for a in ('water-splash-slime-sfx/slime_04.ogg', 'water-splash-slime-sfx/slime_15.ogg', 'water-splash-slime-sfx/slime_16.ogg')], loud=.12)
    save('slimeHurt', R('creature_slime_02.ogg'), loud=.13)
    save('slimeSlam', mix((R('splash_02.ogg', .8), 1, 0), (thump(130, 50, .25), .8, 0)))
    save('slimeDie', mix((R('creature_slime_01.ogg', .8), 1, 0), (R('bubble_01.ogg'), .6, .25)), loud=.17)
    # ---------- 暴角獣 ----------
    save('roar', mix((R('monster_roar.wav', 1.1, .15, 2.4), 1, 0), (R('monster_20.ogg', .6), .6, .1), (R('gorilla_snarl_02.ogg', .55), .3, .15)), loud=.3)
    several('growl', [R('monster_07.ogg', .8), R('roar_02.ogg', .7), mix((R('creature_roar_03.ogg', .7), 1, 0), (R('snore_02.ogg', .8), .5, .1))], loud=.2)
    save('bullHurt', mix((R('roar_04.ogg', .62), 1, 0), (R('troll_01.ogg', .6), .6, .05)), loud=.24)
    save('bullDie', mix((R('monster_roar.wav', .82, .3, 2.6), 1, 0), (R('die_03.ogg', .45), .5, 0), (R('slam_03.ogg', .5), 1, 1.35)), loud=.3)
    several('hoof', [mix((R(a, .7), 1, 0), (thump(95, 42, .2), 1, 0)) for a in ('sfx100v2_wood_hit_01.ogg', 'wood_hit_09.ogg')], loud=.2)
    several('scrape', [mix((R(a, .8), 1, 0), (whoosh(.4, 300, 2600, .4), .5, 0)) for a in ('stones_02.ogg', 'stones_03.ogg')], loud=.15)
    several('stomp', [mix((R('stomp_01.ogg', .7), 1, 0), (R('explosion.ogg', .4), .7, 0), (R(s, .8), .4, .06), (thump(90, 30, .7), 1.2, 0)) for s in ('stones_01.ogg', 'sfx100v2_stones_02.ogg')], loud=.3)
    save('deny', mix((R('wooden_01.ogg', .75), 1, 0), (R('wooden_01.ogg', .67), 1, .12)), loud=.13)
    # ---------- 合図（太鼓・拍子木・鐘） ----------
    clap = lambda r: mix((R('wood_hit_07.ogg', r), 1, 0), (ring([1500*r, 2650*r], .18), .5, 0))
    save('win', mix(*[(drum(80), .5+.06*i, t) for i, t in enumerate((0, .2, .4, .5, .6, .8))], (drum(64, 1.5), 1.2, 1.05), (ring([392, 523, 784, 1046, 1568], 2.4), 1, 1.05), (R('gong_01.ogg', .55), .5, 1.05)), loud=.26)
    save('lose', mix((R('gong_01.ogg', .35), 1, 0), (drum(52, 1.8), 1, 0), (R('spell_fire_03.ogg', .6), .4, .3)), loud=.24)
    save('ready', mix((clap(1.7), 1, 0), (clap(2.1), 1, .11)), loud=.13)
    # ---------- 画面 ----------
    save('move', R('switch3.wav', .8), loud=.045)
    save('ok', mix((R('item_wood_02.ogg', 1.2), .8, 0), (ring([1046, 1568], .25), .6, .02)), loud=.1)
    save('back', R('wooden_03.ogg', .9), loud=.08)
    # ---------- 鳴りつづける音（つなぎ目は sound.js が消す） ----------
    save('fire', R('fire.wav', 1, 2, 11), loud=.09, kbps=64, once=False)
    save('forest', R('Forest_Ambience.mp3', 1, 1, 26), loud=.05, kbps=64, once=False)
    # ---------- 森の獣（乱数の順を変えないよう、最後に足す） ----------
    def buzz(f, seconds, rise=0): # 蜂の羽音：こまかくふるえる低い音
        t = np.arange(int(seconds*SR))/SR; p = 2*np.pi*np.cumsum(f*(1+rise*t/seconds+.03*np.sin(2*np.pi*23*t)))/SR
        return sum(np.sin(p*k)/k for k in range(1, 9))*np.sin(np.pi*np.minimum(1, t/seconds))**.5*(.8+.2*np.sin(2*np.pi*31*t))
    several('wolf', [R('barking_01.ogg', .85), R('barking_02.ogg', .85)], loud=.17)
    save('wolfHurt', R('barking_02.ogg', 1.25), loud=.12)
    save('wolfDie', mix((R('barking_01.ogg', .62), 1, 0), (R('dropLeather.ogg', .9), .6, .3)), loud=.16)
    save('howl', mix((R('howl.ogg', .55), 1, 0), (R('howl.ogg', .57), .4, .3)), loud=.27)
    several('beetle', [R(f'bug_0{i}.ogg', .7) for i in (1, 2)], loud=.13)
    save('beetleHurt', R('bug_03.ogg', .8), loud=.12)
    save('beetleDie', mix((R('bug_04.ogg', .6), 1, 0), (R('wood_hit_09.ogg', .7), .5, .2)), loud=.16)
    several('bee', [buzz(170, .5, .25), buzz(185, .42, .35)], loud=.09)
    save('beeHurt', buzz(230, .2, -.3), loud=.09)
    save('beeDie', buzz(210, .55, -.6), loud=.1)
    # ---------- 狩り・里のその他 ----------
    save('drink', mix(*[(R('bubble_02.ogg', r), 1, t) for r, t in ((.9, 0), (1, .28), (.86, .56))], (R('eat_01.ogg', .8), .25, 0)), loud=.1)
    save('loot', mix((R('item_misc_01.ogg'), .7, 0), (ring([988, 1480], .4), .6, .05)), loud=.08)
    save('coin', R('item_coins_02.ogg'), loud=.12)
    save('wear', mix((R('cloth1.ogg'), 1, 0), (R('metalLatch.ogg', .8), .8, .16)), loud=.12)
    save('forge', mix(*[x for t in (0, .42, .84) for x in ((R('hammer_04.ogg', .9), 1, t), (ring([1870, 3120, 4660], .5), .8, t), (thump(150, 70, .15), .5, t))]), loud=.18)
    save('depart', mix((drum(), 1, 0), (drum(), .7, .3), (drum(70, 1.4), 1.2, .6)), loud=.24)
    # ---------- 小型獣の声（当たった時と倒れた時は、同じ声の高さを変えて使う） ----------
    def croak(f, seconds, beat): # 蛙：のどをふるわせる
        t = np.arange(int(seconds*SR))/SR; pulse = np.maximum(0, np.sin(2*np.pi*beat*t))**6
        return sum(np.sin(2*np.pi*f*k*t+k)*g for k, g in ((1, .8), (2, 1), (3, .7), (5, .35)))*pulse*np.sin(np.pi*t/seconds)**.4
    def cry(points, seconds, rough=.25): # 鳥の鳴き声：高さを折れ線で動かす
        t = np.linspace(0, 1, int(seconds*SR)); f = np.interp(t, *zip(*points)); f = f*(1+.02*np.sin(2*np.pi*34*t*seconds)); p = 2*np.pi*np.cumsum(f)/SR
        x = np.sin(p)+.5*np.sin(2*p)+.25*np.sin(3*p); return (x*(1-rough)+rough*band(noise.normal(size=len(t)), 1500, 6000)*2)*np.minimum(1, t*18)*(1-t)**.7
    hiss = lambda seconds, low=2500: whoosh(seconds, low, 9000, .25)
    rattle = lambda r, n, gap: mix(*[(R('wood_misc_08.ogg' if i % 2 else 'wood_misc_05.ogg', r*(1+.07*(i % 3))), 1-.5*i/n, i*gap) for i in range(n)])
    several('frog', [croak(150, .42, 24), mix((croak(170, .2, 26), 1, 0), (croak(158, .3, 24), 1, .24))], loud=.14)
    several('bird', [cry([(0, 2100), (.2, 3000), (1, 1900)], .42), mix((cry([(0, 2500), (1, 2100)], .16), 1, 0), (cry([(0, 2700), (1, 2000)], .26), 1, .2))], loud=.09)
    several('lizard', [mix((hiss(.5), .7, 0), (R('grunt_05.ogg', 1.1), .9, .04)), mix((hiss(.4), .7, 0), (R('grunt_04.ogg', 1.15), .9, .03))], loud=.13)
    several('fish', [mix((R(a, 1.1), 1, 0), (R(b, .9), .8, .1)) for a, b in (('splash_05.ogg', 'eat_02.ogg'), ('splash_09.ogg', 'eat_03.ogg'))], loud=.13)
    several('bone', [mix((rattle(1.2, 5, .06), 1, 0), (R('grunt_02.ogg', .7), .3, .05)), rattle(1.35, 6, .05)], loud=.13)
    several('zombie', [R('human_02.ogg', .62), R('human_06.ogg', .6)], loud=.15)
    several('ghost', [mix((cry([(0, 420), (.4, 640), (1, 380)], .9, .1), .8, 0), (whoosh(.9, 500, 2600, .5), .6, 0)), mix((cry([(0, 560), (1, 360)], .8, .1), .8, 0), (whoosh(.8, 500, 2600, .4), .6, 0))], loud=.1)
    several('monkey', [R('gorilla_snarl_04.ogg', 1.7), mix((R('barking_02.ogg', 1.5), 1, 0), (R('barking_02.ogg', 1.65), .9, .17))], loud=.13)
    several('spore', [mix((R('spell_01.ogg', .8), .7, 0), (whoosh(.4, 400, 3500, .15), .8, 0), (R('bubble_01.ogg', .8), .5, .04)), mix((R('breath_02.ogg', .7), 1, 0), (whoosh(.35, 400, 3000, .2), .6, .05))], loud=.12)
    # ---------- 大型獣の声：roar… ほえる・cry… 短い声 ----------
    save('roarBug', mix((R('alien_02.ogg', .5), 1, 0), (R('monster_17.ogg', .55), .8, .1), (R('monster_03.ogg', .55), .8, 0), (rattle(1, 12, .07), .3, .2)), loud=.28)
    several('cryBug', [mix((R(a, .55), 1, 0), (R('monster_06.ogg', .8), .6, 0)) for a in ('bug_04.ogg', 'bug_13.ogg')], loud=.19)
    save('roarDragon', mix((R('monster_roar.wav', 1.2, .15, 2.6), 1, 0), (R('monster_19.ogg', .62), .7, .1), (R('roar_05.ogg', .55), .7, .05)), loud=.3)
    several('cryDragon', [mix((R('roar_05.ogg', .75), 1, 0), (R('monster_16.ogg', .7), .4, 0)), mix((R('roar_06.ogg', .75), 1, 0), (hiss(.7, 1500), .3, .1))], loud=.22)
    save('roarBird', mix((cry([(0, 700), (.15, 1250), (.55, 1050), (1, 560)], 1.7, .35), 1, 0), (R('roar_06.ogg', .8), .8, .05), (R('gorilla_roar.ogg', 1.1), .5, .1)), loud=.27)
    several('cryBird', [mix((cry([(0, 900), (.3, 1300), (1, 700)], .5, .35), 1, 0), (R('grunt_03.ogg', .9), .6, 0)), cry([(0, 1200), (1, 760)], .4, .4)], loud=.18)
    save('roarFrog', mix((croak(62, 1.6, 17), 1, 0), (croak(93, 1.4, 17), .6, .05), (R('burp_01.ogg', .5), .7, .1)), loud=.28)
    several('cryFrog', [croak(82, .5, 20), mix((croak(90, .25, 22), 1, 0), (croak(76, .4, 19), 1, .3))], loud=.2)
    save('roarSea', mix((cry([(0, 150), (.35, 330), (.7, 260), (1, 120)], 2.1, .04), 1, 0), (R('roar_04.ogg', .5), 1, .05), (R('splash_02.ogg', .5), .4, .3)), loud=.28)
    several('crySea', [mix((R('roar_04.ogg', .7), 1, 0), (R('bubble_01.ogg', .6), .5, .1)), mix((R('grunt_08.ogg', .6), 1, 0), (R('bubble_01.ogg', .55), .5, .1))], loud=.2)
    save('roarDead', mix((R('human_07.ogg', .38), 1, 0), (R('monster_20.ogg', .5), .9, .05), (whoosh(2, 200, 1600, .4), .5, 0), (R('gong_01.ogg', .4), .3, .1)), loud=.28)
    several('cryDead', [mix((R('human_06.ogg', .45), 1, 0), (R('grunt_09.ogg', .6), .8, 0)), mix((R('human_03.ogg', .45), 1, 0), (rattle(.9, 5, .08), .3, .1))], loud=.19)
    save('roarFungus', mix((R('monster_07.ogg', .5), 1, 0), (R('snore_02.ogg', .45), .6, .1), (whoosh(1.6, 300, 2400, .3), .5, .1)), loud=.27)
    several('cryFungus', [mix((R('misc_10.ogg', .6), 1, 0), (R('breath.ogg', .6), .5, 0)), mix((R('monster_09.ogg', .6), 1, 0), (R('bubble_01.ogg', .6), .6, .1))], loud=.19)
    save('roarSnake', mix((hiss(1.5, 1600), 1, 0), (R('monster_07.ogg', .7), .9, .05), (R('roar_03.ogg', .5), .5, .1)), loud=.24)
    several('crySnake', [mix((hiss(.6, 2000), 1, 0), (R('grunt_06.ogg', .8), .6, 0)), hiss(.8, 1800)], loud=.15)
    # ---------- 大型獣の技 ----------
    save('fireBurst', mix((R('spell_fire_05.ogg', .7), 1, 0), (R('explosion.ogg', .55), .8, 0), (thump(110, 38, .5), .9, 0)), loud=.26)
    save('iceBurst', mix((R('glass_05.ogg', .75), .7, 0), (R('sfx100v2_glass_02.ogg', .7), .8, .02), (R('stones_03.ogg', .9), .5, 0), (thump(130, 50, .35), .9, 0)), loud=.23)
    several('waterBurst', [mix((R(a, .65), 1, 0), (R(b, .7), .7, .08), (thump(110, 45, .35), .7, 0)) for a, b in (('splash_02.ogg', 'splash_10.ogg'), ('splash_12.ogg', 'splash_06.ogg'))], loud=.23)
    save('windBurst', mix((whoosh(1.1, 140, 1500, .35), 1, 0), (whoosh(.8, 900, 5000, .3), .35, .05)), loud=.21)
    save('poisonBurst', mix((R('bubble_01.ogg', .75), .9, 0), (R('slime_15.ogg', .7), .8, .03), (R('spell_01.ogg', .6), .5, .05)), loud=.19)
    save('darkBurst', mix((R('spell_fire_03.ogg', .42), .7, 0), (ring([98, 147, 156, 233], 1.8, .05), 1, 0), (thump(80, 32, .8), .9, 0)), loud=.24)
    save('boneBurst', mix((rattle(.8, 9, .045), 1, 0), (R('wood_breaking_01.ogg', .8), .6, 0), (thump(120, 50, .3), .8, 0)), loud=.23)
    # ---------- 狩場の鳴りつづける音 ----------
    save('water', R('water-splash-slime-sfx/loop_water_02.ogg', .85, 0, 8), loud=.05, kbps=64, once=False)
    n = np.arange(24*SR)/SR; gust = .55+.25*np.sin(2*np.pi*n/8)+.2*np.sin(2*np.pi*n/3.4+1)
    save('wind', band(noise.normal(size=len(n)), 180, 700)*gust, loud=.055, kbps=64, once=False)

main()
