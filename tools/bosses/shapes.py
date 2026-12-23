"""体のひな形。大型獣と雑魚で使い回す（大きさは大型獣に合わせて作り、雑魚は書き出す時に縮める）。"""
import math
import numpy as np
from kit import Model, scales, flat, grade, eye, mix_to, step, fbm

Z = (0, 0, 1)


def beast(m, coat, *, H=1.3, L=1., W=.8, B=.8, neck=(.6, .35), nr=.55, skull=.55, snout=.7, sr=.28, leg=.34, foot=.26, claw=('#3a3038', '#d8d0c8'), toes=4, tail=(4, .55, .2, -.05), iris='#ffd23a', slit=.45, mouth='#7a2434', teeth=5, eyes=(.62, .28, .3), jawcoat=None, body=None, legcoat=None, hoof=False, tailcoat=None, radius=1.):
    """四つ足。H 腰の高さ、L 肩と腰の半分の間、W 脚の幅、B 胴の太さ、neck (前へ, 上へ)、snout 鼻先の長さ、tail (節の数, 1節の長さ, 太さ, 上下)"""
    ny, nz = H+B*.35, L*.95; hy, hz = ny+neck[1], nz+neck[0]; legcoat = legcoat or coat
    m.bone('body', '体', 'body', '', (0, H+B*.12, 0), B*1.12*radius)
    m.bone('neck', '首', 'joint', 'body', (0, ny, nz), nr*.9*radius, (0, neck[1]*.4, neck[0]*.4)); m.bone('head', '頭', 'head', 'neck', (0, hy, hz), max(skull, .4)*1.15*radius, (0, 0, snout*.35)); m.bone('jaw', 'あご', 'joint', 'head', (0, hy-skull*.28, hz+skull*.25))
    for id, name, z in (('arm', '前脚', L*.82), ('thigh', '後ろ脚', -L*.9)):
        end, last = ('hand', '前足') if id == 'arm' else ('foot', '後ろ足')
        m.bone(id+'L', '左'+name, 'leg', 'body', (W*.72, H, z), leg*1.4*radius, (0, -H*.25, 0)); m.bone(end+'L', '左'+last, 'foot', id+'L', (W*.82, H*.47, z+(.08 if id == 'arm' else -.22)), leg*1.1*radius, (0, -H*.25, .1))
    body = body or [(-1.35, .0, .25), (-1.05, .06, .78), (-.5, .02, .92), (.2, .02, 1.), (.85, .08, .98), (1.2, .1, .72)]
    m.loft([(0, H+B*(.1+y), z*L) for z, y, r in body], [(B*r*.92, B*r*.9, B*r*.86) for z, y, r in body], 'body', coat, nv=32, nu=30, bump=lambda p: (fbm(p, 3)-.5)*.06*B)
    m.loft([(0, ny-B*.1, nz-.45), (0, ny, nz), (0, (ny+hy)/2+.05, (nz+hz)/2), (0, hy, hz), (0, hy+.02, hz+skull*.45)], [(B*.7, B*.7), (nr*1.12, nr*1.2), (nr, nr*1.02), (nr*.88, nr*.86), (nr*.5, nr*.5)], ['body', .9, 'neck', 3.1, 'head'], coat, nv=26, nu=24)
    top = skull*.8
    m.loft([(0, hy, hz-skull*.55), (0, hy+.06*skull, hz), (0, hy, hz+skull*.6), (0, hy-skull*.12, hz+skull*.6+snout*.55), (0, hy-skull*.16, hz+skull*.6+snout)], [(skull*.6, top*.6, top*.5), (skull*.95, top, top*.62), (skull*.78, top*.72, top*.3), (sr*1.05, sr*.8, sr*.3), (sr*.62, sr*.55, sr*.25)], 'head', coat, nv=28, nu=24)
    jc = jawcoat or coat; tip = hz+skull*.6+snout*.92
    m.loft([(0, hy-skull*.34, hz+.05), (0, hy-skull*.42, hz+skull*.5), (0, hy-skull*.40, hz+skull*.6+snout*.45), (0, hy-skull*.34, tip)], [(skull*.6, .06, skull*.3), (skull*.62, .06, skull*.28), (sr*.9, .05, sr*.45), (sr*.45, .04, sr*.25)], 'jaw', lambda g: np.where((g.n[..., 1] > .45)[..., None], np.array(flat(mouth)(g)), jc(g)), nv=22, nu=16)
    m.pair = True
    ex, ey, ez = eyes; m.ball((skull*ex, hy+skull*ey, hz+skull*ez), skull*.17, 'head', eye(iris, slit=slit), 14, texels=3)
    nose = hz+skull*.6+snout; m.ball((sr*.32, hy-skull*.02, nose-.02), sr*.13, 'head', flat('#1a1216'), 8)
    for i in range(teeth):
        k = i/max(1, teeth-1); z = tip-.02-k*(snout*.8); x = sr*(.42+k*.42); big = 1.7 if i == 1 else 1
        m.spike((x, hy-skull*.28, z), (x*.98, hy-skull*.28-.11*big*skull*1.6, z+.02), .045*big, 'head', grade('#e8dcc0', '#fffbea'), 6); m.spike((x*.92, hy-skull*.36, z-.06), (x*.9, hy-skull*.36+.08*skull*1.6, z-.05), .035, 'jaw', grade('#e8dcc0', '#fffbea'), 6)
    m.pair = False
    for id, end, z, bend in (('armL', 'handL', L*.82, .1), ('thighL', 'footL', -L*.9, -.26)):
        thick = leg*(1.35 if id == 'thighL' else 1.15)
        m.loft([(W*.45, H+B*.12, z), (W*.72, H*.86, z), (W*.82, H*.48, z+bend), (W*.84, H*.2, z+bend*.35), (W*.84, .07, z+.02)], [(thick*1.15, thick*1.5), (thick, thick*1.25), (leg*.72, leg*.8), (leg*.6, leg*.62), (foot*.85, foot*.8)], [id, 1.75, end], legcoat, up=Z, nv=20, nu=22)
        m.loft([(W*.84, .11, z-foot*.8), (W*.84, .14, z+.02), (W*.84, .10, z+foot*1.2)], [(foot*.8, .09), (foot, .16, .13), (foot*.75, .09, .09)], end, flat('#2c2228') if hoof else legcoat, nv=16, nu=10)
        if not hoof:
            for i in range(toes):
                x = W*.84+(i-(toes-1)/2)*foot*.52; m.spike((x, .13, z+foot*.95), (x+(i-(toes-1)/2)*.03, .015, z+foot*1.75), foot*.24, end, grade(*claw), 7, curve=(0, .07, 0))
    n, step_, r, dy = tail
    if n:
        pts, up = [(0, H+B*.2, -L*1.15)], 'body'
        for i in range(n):
            m.bone(f'tail{i+1}', f'尾{i+1}', 'tail', up, (0, H+B*.2+dy*i, -L*1.2-step_*i), r*(1.6-.25*i)*radius if i < 3 else 0); up = f'tail{i+1}'; pts.append((0, H+B*.2+dy*(i+1), -L*1.2-step_*(i+1)))
        spec = []; [spec.extend([f'tail{i+1}'] if i == 0 else [i+.6, f'tail{i+1}']) for i in range(n)]
        m.loft(pts, [r*(1-(i/(n+.4))**1.3)*1.25 for i in range(n+1)], spec, tailcoat or coat, nv=18, nu=n*6)
    return dict(neck=(ny, nz), head=(hy, hz), nose=nose, top=hy+top, back=H+B*1.02, hip=H)


def wings(m, at, span, coat, bone_coat, parent='body', fingers=4, drop=.9, back=1.1, tears=.12, rise=.55, thick=.09, tip='tip'):
    """こうもり・竜の羽。at 付け根、span 片方の長さ。骨は wingL と先の tipL"""
    x, y, z = at; ex, ey, ez = x+span*.42, y+rise, z-.1
    m.bone('wingL', '左の羽', 'wing', parent, at); m.bone(tip+'L', '左の羽の先', 'wing', 'wingL', (ex, ey, ez))
    m.loft([at, ((x+ex)/2, (y+ey)/2+.1, z+.05), (ex, ey, ez)], [thick*1.5, thick*1.2, thick], 'wingL', bone_coat, nv=10, nu=10)
    ends = []
    for i in range(fingers):
        a = i/(fingers-1); e = (ex+span*.62*math.cos(a*1.35), ey+span*.12-drop*span*.30*a, ez-.05-back*span*.55*math.sin(a*1.45)); ends.append(np.array(e))
        m.loft([(ex, ey, ez), (np.array([ex, ey, ez])+e)/2+np.array([0, .10*span*.4, 0]), e], [thick*.8, thick*.5, .012], tip+'L', bone_coat, nv=7, nu=9)
    m.spike((ex, ey, ez), (ex+.05, ey+thick*4, ez+thick*3), thick*.8, tip+'L', grade('#3a3038', '#e8e0d0'), 6)
    e0 = np.array([ex, ey, ez]); rows = []
    for u in np.linspace(.02, 1, 9): # 先の膜
        row = []
        for i in range(fingers-1):
            for v in np.linspace(0, 1, 5)[:-1]:
                d = ends[i]*(1-v)+ends[i+1]*v; sag = math.sin(v*math.pi); mid = np.array([0, .04*span*math.sin(u*math.pi), 0]); row.append(e0+(d-e0)*u*(1-sag*tears*u)+mid)
        row.append(e0+(ends[-1]-e0)*u+mid); rows.append(row)
    m.sheet(rows, tip+'L', coat)
    root = np.array([x*.8, y-.12, z-back*span*.42]); a0 = np.array(at); rows = [] # 体と腕の間の膜
    for u in np.linspace(0, 1, 9):
        lead = a0*(1-u)+e0*u; trail = root*(1-u)+ends[-1]*u; row = []
        for v in np.linspace(0, 1, 7): p = lead*(1-v)+trail*v; p = p-np.array([0, 0, -1])*0+np.array([0, -.05*span*math.sin(v*math.pi)*math.sin(u*math.pi), tears*span*.45*math.sin(u*math.pi)*v]); row.append(p)
        rows.append(row)
    m.sheet(rows, ['wingL', 6.8, tip+'L'], coat)


def spider(m, coat, legcoat, *, R=.8, H=1.05, reach=2.1, abd=1.2, eyes='#ff4a6a', fang=('#2a1a24', '#d86a8a'), r=.15, pairs=4, jaw=.42, angles=(38, 74, 108, 142)):
    """八本脚。R 胴の大きさ、abd 腹の大きさ、reach 脚の長さ"""
    m.bone('body', '体', 'body', '', (0, H, .3), R*1.05); m.bone('abd', '腹', 'tail', 'body', (0, H+.15, -R*.55), abd*1.0, (0, abd*.3, -abd*.75)); m.bone('head', '頭', 'head', 'body', (0, H+.02, .3+R*.7), R*.72, (0, 0, .1)); m.bone('jawL', '左の牙', 'joint', 'head', (R*.24, H-.1, .3+R*1.22))
    m.loft([(0, H, .3-R*.95), (0, H+.05, .3-R*.4), (0, H+.08, .3+R*.3), (0, H, .3+R*.95)], [(R*.3, R*.3), (R*.86, R*.52), (R*.9, R*.55), (R*.55, R*.4)], 'body', coat, nv=26, nu=18)
    m.loft([(0, H+.1, -R*.45), (0, H+.35, -R*.6-abd*.35), (0, H+.5, -R*.6-abd*1.0), (0, H+.3, -R*.6-abd*1.65), (0, H+.12, -R*.6-abd*1.95)], [(.16, .16), (abd*.72, abd*.62), (abd*.95, abd*.85, abd*.78), (abd*.62, abd*.55), (.05, .05)], 'abd', coat, nv=32, nu=26)
    m.loft([(0, H, .3+R*.5), (0, H+.06, .3+R*.95), (0, H-.02, .3+R*1.35)], [(R*.45, R*.4), (R*.56, R*.46), (R*.34, R*.28)], 'head', coat, nv=22, nu=14)
    m.pair = True
    for x, y, z, s in ((.16, .3, 1.3, .1), (.36, .28, 1.18, .075), (.14, .46, 1.16, .06), (.42, .42, 1.0, .055)): m.ball((R*x, H+R*y*.95, .3+R*z), R*s*1.25, 'head', lambda g: mix_to(flat(eyes)(g), '#ffffff', step(.8, .92, g.dir@np.array([.3, .62, .72]))), 10, texels=2.5)
    m.pair = False
    b = .3+R*1.25; m.loft([(R*.24, H-.05, b), (R*.32, H-.2, b+.18), (R*.26, H-.2-jaw*.7, b+.2), (R*.12, H-.2-jaw*1.3, b+.05)], [R*.17, R*.18, R*.11, .012], 'jawL', grade(*fang), up=Z, nv=10, nu=14)
    for i in range(pairs):
        a = math.radians(angles[i]); s, c = math.sin(a), math.cos(a); k = [1.05, .95, .95, 1.12][i]; root = np.array([R*.55*s, H+.02, .3+R*.6*c]); knee = np.array([root[0]+reach*.42*s*k, H+reach*.42, root[2]+reach*.42*c*k]); end = np.array([root[0]+reach*.98*s*k, .02, root[2]+reach*.98*c*k])
        m.bone(f'legL{i+1}', f'左の脚{i+1}', 'leg', 'body', root, R*.3, tuple((knee-root)*.6)); m.bone(f'shinL{i+1}', f'左のすね{i+1}', 'foot', f'legL{i+1}', knee, 0)
        m.loft([root, (root*2+knee)/3+[0, .1, 0], knee, (knee+end)/2+np.array([.12*s, .1, .12*c]), end], [r*1.1, r*1.25, r*.95, r*.72, .015], [f'legL{i+1}', 2.0, f'shinL{i+1}'], legcoat, up=(-s, 0, -c) if abs(s) > 2 else (0, 1, 0.01), nv=11, nu=24)


def human(m, *, tall=1., bulk=1., skin=None, cloth=None, armor=None, chest=None, legs=None, boots=None, arms=None, hands=None, thin=1., neck=True, radius=1.):
    """人型（二本足）。高さは tall=1 で約2.9m。頭・持ち物は別に足す。返り値は部位の位置"""
    s = tall; b = bulk; skin = skin or flat('#8a8a78'); chest = chest or armor or cloth or skin; legs = legs or cloth or skin; boots = boots or legs; arms = arms or armor or skin; hands = hands or skin
    P = dict(hip=1.42*s, chest=1.75*s, shoulder=(.48*b, 2.3*s, 0), elbow=(.60*b, 1.72*s, -.02), wrist=(.64*b, 1.2*s, .06), hand=(.65*b, 1.06*s, .09), neck=2.42*s, head=2.5*s, knee=(.27*b, .76*s, .04), ankle=(.29*b, .14*s, 0))
    m.bone('body', '腰', 'body', '', (0, P['hip'], 0), .42*b*radius); m.bone('chest', '胸', 'joint', 'body', (0, P['chest'], 0), .55*b*radius, (0, .3*s, 0)); m.bone('head', '頭', 'head', 'chest', (0, P['neck'], .02), .4*s*radius, (0, .25*s, .05)); m.bone('jaw', 'あご', 'joint', 'head', (0, 2.55*s, .06))
    m.bone('armL', '左腕', 'leg', 'chest', P['shoulder'], .28*b*radius, (.06, -.28*s, 0)); m.bone('handL', '左手', 'joint', 'armL', P['elbow'], .26*b*radius, (.03, -.4*s, .05)); m.bone('thighL', '左もも', 'leg', 'body', (.22*b, 1.38*s, 0), .3*b*radius, (0, -.3*s, 0)); m.bone('footL', '左足', 'foot', 'thighL', P['knee'], .26*b*radius, (0, -.35*s, 0))
    t = thin
    m.loft([(0, 1.28*s, 0), (0, 1.45*s, 0), (0, 1.72*s, 0)], [(.30*b, .22*b), (.36*b, .26*b), (.30*b*t, .22*b*t)], 'body', legs, up=Z, nv=22, nu=10)
    m.loft([(0, 1.62*s, 0), (0, 1.9*s, .01), (0, 2.18*s, .02), (0, 2.36*s, 0), (0, 2.46*s, 0)], [(.29*b*t, .22*b*t), (.38*b, .28*b), (.46*b, .32*b), (.36*b, .24*b), (.15*b, .14*b)], 'chest', chest, up=Z, nv=26, nu=18)
    if neck: m.loft([(0, 2.36*s, 0), (0, 2.6*s, .03)], [.12*b*t, .11*b*t], 'head', skin, up=Z, nv=12, nu=4)
    m.loft([(.36*b, 2.34*s, 0), P['shoulder'], (.55*b, 2.*s, -.01), P['elbow'], (.63*b, 1.45*s, .03), P['wrist']], [.13*b, .165*b*t, .13*b*t, .10*b*t, .115*b*t, .075*b*t], ['armL', 2.9, 'handL'], arms, up=Z, nv=14, nu=22)
    m.loft([P['wrist'], (.65*b, 1.1*s, .08), (.65*b, .98*s, .12)], [(.075*b*t, .07*b), (.09*b, .11*b), (.05*b, .08*b)], 'handL', hands, up=Z, nv=10, nu=7)
    m.loft([(.19*b, 1.42*s, 0), (.24*b, 1.12*s, .02), P['knee'], (.285*b, .45*s, -.01), (.29*b, .16*s, 0)], [(.2*b, .21*b), (.18*b*t, .2*b*t), (.115*b*t, .125*b*t), (.115*b*t, .13*b*t), (.09*b, .09*b)], ['thighL', 2, 'footL'], legs, up=Z, nv=16, nu=20)
    m.loft([(.29*b, .09*s, -.16*b), (.29*b, .13*s, .02), (.3*b, .08*s, .26*b), (.3*b, .06*s, .36*b)], [(.08*b, .08*s), (.11*b, .12*s, .11*s), (.11*b, .07*s, .07*s), (.05*b, .03*s)], 'footL', boots, nv=14, nu=12)
    return P


def blade(m, at, way, length, width, paint, bone='handR', grip=('#3a2418', '#6a4a30'), guard='#8a7a5a', thick=.035, curve=0., tip=.18):
    """刀・剣。at 握り、way 刃の向き（単位でなくてよい）"""
    a, d = np.array(at, float), np.array(way, float); d /= np.linalg.norm(d); side = np.cross(d, (1, 0, 0)); side /= np.linalg.norm(side)
    m.loft([a-d*.28, a+d*.12], [.045, .045], bone, flat(*grip), up=(1, 0, 0), nv=9, nu=4); m.loft([a+d*.12, a+d*.17], [(.05, width*1.5), (.05, width*1.4)], bone, flat(guard), up=side, nv=12, nu=2)
    k = [0, .4, .8, 1-tip*.4, 1]; m.loft([a+d*(.16+length*u)+side*curve*u*u for u in k], [(thick, width), (thick*.9, width*.95), (thick*.8, width*.85), (thick*.6, width*.6), (.004, .01)], bone, paint, up=side, nv=10, nu=20, texels=1.4)


def tint(coat, color, where):
    """模様の上に、where(g) が 1 の所だけ別の色を重ねる"""
    return lambda g: mix_to(coat(g), color, where(g))


def stripes(coat, color, freq=9., cut=.35, axis=2, wob=1.5):
    return tint(coat, color, lambda g: step(cut, cut+.18, np.sin(g.p[..., axis]*freq+fbm(g.p, 2.)*wob*3)))


def horn(m, base, tip, r, colors, bone='head', curve=(0, .2, 0), n=9): m.spike(base, tip, r, bone, grade(*colors), n, curve=curve)


def ears(m, at, to, w, coat, bone='head', inner='#d89a9a'):
    """左右の耳（m.pair の外で呼ぶ）"""
    a, b = np.array(at, float), np.array(to, float); m.pair = True
    m.loft([a, a*.45+b*.55, b], [(w*.75, w*.35), (w, w*.3), (.015, .015)], bone, lambda g: np.where((g.n[..., 2] > .35)[..., None], np.array(flat(inner)(g)), coat(g)), up=Z, nv=10, nu=8); m.pair = False


def spines(m, n, box, length, r, bone, colors, seed=1, back=.7, spread=.55):
    """背中一面の針・とげ・毛。box (x幅, 上の高さ, 前z, 後ろz, 丸み)"""
    rng = np.random.default_rng(seed); w, top, z0, z1, round_ = box
    for i in range(n):
        u, v = rng.random()*2-1, rng.random(); x = u*w; z = z0+(z1-z0)*v; e = math.sin(math.pi*min(1, max(0, v*.9+.05)))**.45; y = top*e-abs(u)**2*round_; h = length*(.7+rng.random()*.5)
        m.spike((x*e, y-.1, z), (x*e*(1+spread*.4)+u*h*spread, y+h*(1-abs(u)*.45), z-h*back), r, bone, grade(*colors), 5)


def bird(m, coat, belly, *, H=1.5, R=.62, neck=1.0, lean=.45, skull=.34, beak=.7, beak_c=('#c87820', '#ffc84a'), leg=.12, leg_c='#c89a4a', foot=.5, tail=.8, iris='#ffb020', head_coat=None, curve=-.12, beak_r=.16):
    """二本足の鳥。H 脚の長さ、neck 首の長さ、lean 首の前への傾き"""
    hc = head_coat or coat; by = H+R*.55; ny, nz = by+R*.35, R*1.05; hy, hz = ny+neck, nz+neck*lean
    m.bone('body', '体', 'body', '', (0, by, 0), R*1.25); m.bone('neck', '首', 'joint', 'body', (0, ny, nz), R*.5, (0, neck*.5, neck*lean*.5)); m.bone('head', '頭', 'head', 'neck', (0, hy, hz), skull*1.5, (0, 0, beak*.35)); m.bone('jaw', '下のくちばし', 'joint', 'head', (0, hy-skull*.25, hz+skull*.5))
    m.bone('thighL', '左脚', 'leg', 'body', (R*.55, H, 0), R*.45, (0, -H*.2, 0)); m.bone('footL', '左足', 'foot', 'thighL', (R*.6, H*.48, -.12), .3, (0, -H*.3, .1))
    body = lambda g: mix_to(coat(g), belly, step(-.1, -.75, g.n[..., 1])); up = 'body'
    m.loft([(0, by+.12, -R*1.9), (0, by+.12, -R*1.1), (0, by, 0), (0, by+.08, R*.9), (0, ny+.1, nz+.12)], [(R*.2, R*.14), (R*.72, R*.62), (R, R*.95), (R*.74, R*.72), (R*.42, R*.42)], 'body', body, nv=26, nu=24, bump=lambda p: (fbm(p, 5)-.5)*.08)
    m.loft([(0, ny-.1, nz-.18), (0, ny+neck*.4, nz+neck*lean*.55), (0, hy, hz)], [(R*.5, R*.5), (R*.3, R*.3), (skull*.6, skull*.62)], ['body', .5, 'neck', 1.6, 'head'], hc, up=Z, nv=16, nu=16)
    m.loft([(0, hy, hz-skull*.9), (0, hy+.02, hz), (0, hy, hz+skull*.95)], [(skull*.4, skull*.4), (skull*.86, skull*.9), (skull*.5, skull*.5)], 'head', hc, nv=20, nu=14)
    b = hz+skull*.7; bc = grade(*beak_c)
    m.loft([(0, hy+.02, b), (0, hy+.04, b+beak*.5), (0, hy+curve, b+beak)], [(beak_r, beak_r*1.05, beak_r*.3), (beak_r*.8, beak_r*.9, beak_r*.2), (.02, .02)], 'head', bc, nv=14, nu=12); m.loft([(0, hy-.06, b), (0, hy-.06, b+beak*.5), (0, hy+curve*.9, b+beak*.9)], [(beak_r*.8, .03, beak_r*.5), (beak_r*.6, .03, beak_r*.4), (.015, .015)], 'jaw', bc, nv=12, nu=10)
    m.pair = True; m.ball((skull*.72, hy+skull*.25, hz+skull*.42), skull*.24, 'head', eye(iris, slit=1.), 12, texels=3); m.pair = False
    lc = scales(leg_c, '#5a4428', None, .1) if leg > .09 else flat(leg_c)
    m.loft([(R*.42, H+R*.3, .02), (R*.56, H*.86, .05), (R*.6, H*.5, -.12)], [(R*.42, R*.5), (R*.3, R*.36), (leg*1.15, leg*1.2)], 'thighL', body, up=Z, nv=14, nu=12); m.loft([(R*.6, H*.54, -.12), (R*.6, H*.25, -.05), (R*.6, .07, 0)], [leg, leg*.8, leg], 'footL', lc, up=Z, nv=10, nu=10)
    for a in (-.5, 0, .5, math.pi): l = foot*(1 if a < 3 else .55); m.loft([(R*.6, .08, 0), (R*.6+math.sin(a)*l*.6, .08, math.cos(a)*l*.6), (R*.6+math.sin(a)*l, .02, math.cos(a)*l)], [leg*.8, leg*.55, .012], 'footL', lc, nv=7, nu=7)
    if tail:
        m.bone('tail1', '尾羽', 'tail', 'body', (0, by+.12, -R*1.7), .2)
        for i in range(5): a = (i-2)*.2; m.loft([(0, by+.1, -R*1.6), (math.sin(a)*tail*.6, by+.12, -R*1.6-tail*.6), (math.sin(a)*tail, by+.02, -R*1.6-tail)], [(.09, .04), (.13, .03), (.03, .015)], 'tail1', coat, nv=7, nu=7)
    return dict(body=by, neck=(ny, nz), head=(hy, hz), beak=b)


def feathers(m, at, span, coat, tipcoat, parent='body', chord=.55):
    """鳥の羽（広げた形）。骨は wingL と先の tipL"""
    x, y, z = at; ex = x+span*.45; m.bone('wingL', '左の羽', 'wing', parent, at); m.bone('tipL', '左の羽の先', 'wing', 'wingL', (ex, y+.12*span*.3, z))
    top = lambda u: np.array([x+span*u, y+.13*span*math.sin(u*2.6)*.5, z+.10*span*math.sin(u*math.pi)])
    m.loft([top(u) for u in (0, .22, .45, .75, .97)], [(.13*span*.3, .05*span), (.05*span, .05*span), (.045*span, .04*span), (.03*span, .025*span), .01], ['wingL', 2, 'tipL'], coat, nv=10, nu=18)
    n = 15
    for i in range(n): # 風切羽
        u = .05+.92*i/(n-1); a = top(u); long = chord*span*(.55+.45*math.sin(min(1, u*1.1)*math.pi*.62)); out = .06+max(0, u-.55)*1.7; d = np.array([math.sin(out), -.05, -math.cos(out)]); e = a+d*long
        m.loft([a-d*.03, a+d*long*.5, e], [(.045*span, .014), (.055*span, .012), (.012, .006)], 'wingL' if u < .45 else 'tipL', (lambda g, t=tipcoat: t(g)) if u > .35 else coat, nv=6, nu=7)


def fin(m, rows, bone, coat): m.sheet([[np.array(p, float) for p in r] for r in rows], bone, coat)


def scorpion(m, coat, legcoat, *, claw, sting=('#3a1a10', '#e8b04a', '#fff0b0'), eyes='#ff5a3a', R=.85, H=.85):
    """蠍。骨は八本脚と同じ（leg1 と shin1 がはさみの腕）に、尾 abd tail1〜3 を足した形"""
    m.bone('body', '体', 'body', '', (0, H, .2), R*1.2); m.bone('head', '頭', 'head', 'body', (0, H, .9), R*.75, (0, 0, .25))
    m.loft([(0, H-.05, -1.5), (0, H, -.9), (0, H+.05, -.1), (0, H+.05, .7), (0, H-.02, 1.35)], [(.3, .2), (R*.85, .4, .26), (R*1.08, .48, .3), (R*.95, .42, .28), (R*.5, .24, .18)], 'body', coat, nv=30, nu=30, bump=lambda p: .05*np.sin(p[..., 2]*13))
    m.pair = True
    for x, z in ((.16, 1.12), (.42, .95)): m.ball((x, H+.32 if x < .2 else H+.27, z), .085, 'head', lambda g: mix_to(flat(eyes)(g), '#ffffff', step(.8, .92, g.dir@np.array([.3, .62, .72]))), 9, texels=2.5)
    m.pair = False; m.bone('jawL', '左の牙', 'joint', 'head', (.16, H, 1.25)); m.loft([(.16, H, 1.2), (.2, H-.04, 1.45), (.08, H-.12, 1.62)], [.13, .11, .012], 'jawL', grade(*claw), nv=9, nu=9)
    for i, a in enumerate((None, 66, 100, 136)): # 歩く脚
        if a is None: continue
        a = math.radians(a); s, c = math.sin(a), math.cos(a); root = np.array([R*.75*s, H, .1+R*.8*c]); knee = root+np.array([.85*s, .55, .85*c]); end = np.array([root[0]+1.65*s, .02, root[2]+1.75*c])
        m.bone(f'legL{i+1}', f'左の脚{i+1}', 'leg', 'body', root, .24, tuple((knee-root)*.6)); m.bone(f'shinL{i+1}', f'左のすね{i+1}', 'foot', f'legL{i+1}', knee, 0); m.loft([root, (root+knee)/2+[0, .08, 0], knee, (knee+end)/2+[.08*s, .06, 0], end], [.17, .16, .125, .09, .015], [f'legL{i+1}', 2., f'shinL{i+1}'], legcoat, up=(0, 1, .01), nv=11, nu=20)
    root = np.array([R*.7, H, .85]); knee = np.array([1.55, H+.25, 1.55]); hand = np.array([1.35, H+.1, 2.3]) # はさみ
    m.bone('legL1', '左のはさみの腕', 'leg', 'body', root, .3, tuple((knee-root)*.6)); m.bone('shinL1', '左のはさみ', 'leg', 'legL1', knee, .6, (0, 0, .95))
    m.loft([root, (root+knee)/2+[.12, .08, 0], knee, hand], [.2, .22, .2, .17], ['legL1', 2., 'shinL1'], legcoat, up=(0, 1, .01), nv=13, nu=18)
    m.loft([hand-[0, 0, .15], hand+[0, .02, .3], hand+[.02, 0, .75]], [(.2, .17), (.46, .32), (.3, .24)], 'shinL1', coat, nv=20, nu=14)
    for s, w in ((1, .17), (-1, .13)): m.loft([hand+[s*.2, 0, .6], hand+[s*.42, .03, 1.1], hand+[s*.05, 0, 1.68]], [w, w*.85, .012], 'shinL1', grade(*claw), nv=11, nu=12)
    pts = [(0, H, -1.35), (0, H+.3, -2.1), (0, H+1.05, -2.6), (0, H+1.95, -2.45), (0, H+2.5, -1.8)]; up = 'body' # 反り上がった尾
    for i, id in enumerate(('abd', 'tail1', 'tail2', 'tail3')):
        m.bone(id, f'尾{i+1}', 'tail', up, pts[i], .34); up = id; a, b = np.array(pts[i]), np.array(pts[i+1]); r = .36-.045*i; m.loft([a-(b-a)*.1, a+(b-a)*.3, a+(b-a)*.7, b], [(r*.7, r*.7), (r, r), (r, r), (r*.72, r*.72)], id, coat, up=(1, 0, 0), nv=16, nu=10)
    e = np.array(pts[-1]); m.ball(e+[0, .02, .16], (.27, .27, .34), 'tail3', coat, 13); m.spike(e+[0, .05, .4], e+[0, -.45, .95], .14, 'tail3', grade(*sting), 9, curve=(0, .2, .06))


def flybody(m, coat, belly, *, R=.52, skull=.42, beak=None, snout=None, iris='#ffb030', tail=.8, legs='#d89a4a', headcoat=None, eye_at=(.72, .2, .42), neck=0.):
    """飛ぶ雑魚の体（羽は別に足す）。beak=(長さ, 太さ, 下がり, 色) か snout=長さ"""
    hc = headcoat or coat; m.bone('body', '体', 'body', '', (0, .85, 0), R*1.3); hy, hz = 1.2+neck*.4, .8+neck; m.bone('head', '頭', 'head', 'body', (0, hy-.05, hz-.15), skull*1.3, (0, .05, .15)); m.bone('jaw', '下あご', 'joint', 'head', (0, hy-skull*.25, hz+skull*.4))
    skin = lambda g: mix_to(coat(g), belly, step(-.05, -.6, g.n[..., 1])); m.loft([(0, .62, -1.05), (0, .7, -.6), (0, .84, 0), (0, 1.05, .5), (0, hy-.02, hz)], [(R*.2, R*.16), (R*.74, R*.66), (R, R*.96), (R*.74, R*.78), (skull*.72, skull*.72)], ['body', 3.4, 'head'], skin, nv=24, nu=24)
    m.ball((0, hy, hz), (skull, skull*.95, skull*1.02), 'head', hc, 16)
    if beak:
        l, r, dy, c = beak; b = hz+skull*.75; bc = c if callable(c) else grade(*c); m.loft([(0, hy, b-.1), (0, hy+.03, b+l*.5), (0, hy+dy, b+l)], [(r, r, r*.35), (r*.82, r*.9, r*.22), (.02, .02)], 'head', bc, nv=14, nu=13); m.loft([(0, hy-r*.3, b-.1), (0, hy-r*.3, b+l*.5), (0, hy+dy*.9, b+l*.88)], [(r*.82, .03, r*.55), (r*.64, .03, r*.42), (.015, .015)], 'jaw', bc, nv=12, nu=10)
    if snout:
        m.loft([(0, hy, hz+skull*.4), (0, hy-.03, hz+skull*.7+snout*.5), (0, hy-.06, hz+skull*.7+snout)], [(skull*.72, skull*.55, .1), (skull*.5, skull*.34, .06), (skull*.26, .1, .04)], 'head', hc, nv=18, nu=12); m.loft([(0, hy-.12, hz+skull*.3), (0, hy-.14, hz+skull*.7+snout*.45), (0, hy-.12, hz+skull*.7+snout*.92)], [(skull*.6, .04, .12), (skull*.42, .04, .1), (.06, .02, .03)], 'jaw', hc, nv=14, nu=10); m.pair = True
        for i in range(3): m.spike((skull*(.24+.1*i), hy-.08, hz+skull*.6+snout*(.9-.3*i)), (skull*(.24+.1*i), hy-.24, hz+skull*.6+snout*(.9-.3*i)), .035, 'head', grade('#e8dcc0', '#fffbea'), 5)
        m.pair = False
    x, y, z = eye_at; m.pair = True; m.ball((skull*x, hy+skull*y, hz+skull*z), skull*.24, 'head', eye(iris, slit=.95 if beak else .4), 12, texels=3); m.pair = False
    if legs:
        m.bone('thighL', '左足', 'foot', 'body', (.22, .5, -.15)); lc = legs if callable(legs) else flat(legs); m.loft([(.22, .58, -.15), (.25, .3, -.1), (.26, .06, 0)], [.1, .055, .05], 'thighL', lc, up=Z, nv=8, nu=8)
        for i in range(3): m.spike((.26, .06, 0), (.12+.14*i, .01, .26), .04, 'thighL', lc, 6)
    if tail:
        m.bone('tail1', '尾羽', 'tail', 'body', (0, .66, -.95))
        for i in range(5): a = (i-2)*.21; m.loft([(0, .66, -.85), (math.sin(a)*tail*.6, .66, -.9-tail*.6), (math.sin(a)*tail, .6, -.9-tail)], [(.1, .04), (.13, .03), (.03, .012)], 'tail1', coat, nv=7, nu=7)
    return hy, hz
