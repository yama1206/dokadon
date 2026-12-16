"""Redraw the girl of the armor sheets as straight-on faces for tools/face-image.py.

python tools/face-sheet.py FOLDER   writes g1.png g2.png g3.png. She is only about 90 pixels wide on
the sheets, so her eyes, brows, nose and mouth are drawn here again as curves measured there.
Face units: chin at y 0, eyes at y 1, x to the right.
"""
import sys,pathlib
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
N,K,U,CX,CHIN=1254,3,570,627,1170   # picture size, supersampling, pixels per face unit, middle, chin
SKIN=(246,203,168)
px=lambda p:[((CX+x*U)*K,(CHIN-y*U)*K) for x,y in p]
def curve(points,close=False,n=14):
    p=np.array(points,float);q=np.vstack([p[-1],p,p[0],p[1]]) if close else np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]])
    out=[]
    for i in range(1,len(q)-2):
        a,b,c,d=q[i-1:i+3];t=np.linspace(0,1,n,endpoint=False)[:,None]
        out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(out+([] if close else [p[-1:]]))
def stroke(points,widths):   # a brush line whose width changes along it
    c=curve(points);w=np.interp(np.linspace(0,1,len(c)),np.linspace(0,1,len(widths)),widths)
    d=np.gradient(c,axis=0);d/=np.linalg.norm(d,axis=1)[:,None];n=np.stack([-d[:,1],d[:,0]],1)*w[:,None]/2
    return np.vstack([c+n,(c-n)[::-1]])
class Page:
    def __init__(s):s.im=Image.new('RGB',(N*K,N*K),SKIN)
    def fill(s,poly,colour,alpha=1,soft=0,inside=None):
        m=Image.new('L',s.im.size);ImageDraw.Draw(m).polygon(px(poly),fill=round(255*alpha))
        if soft:m=m.filter(ImageFilter.GaussianBlur(soft*U*K))
        if inside is not None:
            c=Image.new('L',s.im.size);ImageDraw.Draw(c).polygon(px(inside),fill=255);m=Image.fromarray((np.asarray(m,float)*np.asarray(c)/255).astype('uint8'))
        s.im.paste(Image.new('RGB',s.im.size,colour) if isinstance(colour,tuple) else colour,(0,0),m)
def oval(x,y,rx,ry,n=60):
    t=np.linspace(0,2*np.pi,n,endpoint=False);return np.stack([x+rx*np.cos(t),y+ry*np.sin(t)],1)
def shade(stops):   # vertical gradient over the iris
    ys=np.arange(N*K);v=(CHIN-ys/K)/U;s=sorted(stops)
    row=np.stack([np.interp(v,[a for a,_ in s],[c[i] for _,c in s]) for i in range(3)],1)
    return Image.fromarray(np.broadcast_to(row[:,None],(N*K,N*K,3)).astype('uint8'))
INK=(30,24,32)
def face(tones,brow,lid=0,smile=.012):
    """tones: iris from top to bottom. brow: [inner, middle, outer] points. lid: how far the upper lid comes down."""
    g=Page()
    for s in (-1,1):
        m=lambda p:[(s*x,y) for x,y in p]
        low=lambda x,y:(x,y-lid*max(0,y-1.0)/.2)
        white=curve(m([low(*p) for p in [(.30,1.06),(.37,1.14),(.49,1.165),(.60,1.14),(.675,1.07),(.712,.985)]]+[(.672,.885),(.59,.835),(.49,.82),(.395,.835),(.32,.90),(.288,.98)]),True)
        g.fill(oval(s*.50,.60,.15,.075),(236,140,112),.20,.045)
        g.fill(white,(250,247,246))
        X,Y,RX,RY=s*.462,.992-lid*.4,.137,.180
        iris=oval(X,Y,RX,RY)
        g.fill(iris,tuple(int(c*.5) for c in tones[0]),inside=white)
        g.fill(oval(X,Y,RX-.013,RY-.014),shade([(Y+RY*.95,tones[0]),(Y+.02,tones[1]),(Y-RY*.55,tones[2]),(Y-RY,tones[3])]),inside=white)
        g.fill(oval(X,Y-.105,.082,.052),tones[3],.75,.012,white)          # the pale lower part
        for a in np.linspace(-1.1,1.1,7):                                  # faint rays
            g.fill(stroke([(X+.05*np.sin(a),Y-.06*np.cos(a)),(X+.112*np.sin(a),Y-.15*np.cos(a))],[.006,.011]),tones[1],.45,.002,white)
        g.fill(oval(X,Y+.02,.050,.074),tuple(int(c*.35) for c in tones[0]),.95,.004,white)
        g.fill(curve(m([(.25,1.30),(.49,1.30),(.75,1.30),(.75,1.04-lid),(.60,1.085-lid),(.49,1.105-lid),(.36,1.08-lid),(.25,1.0)]),True),(44,36,58),.50,.010,white)   # shadow of the lid
        g.fill(oval(X-.052,Y+.072,.030,.038),(255,255,255),1,.001,white)
        g.fill(oval(X+.050,Y-.082,.014,.018),(255,255,255),.75,.002,white)
        # upper lashes, thick over the iris, with two points at the outer corner
        lash=curve(m([low(*p) for p in [(.225,1.030),(.285,1.112),(.375,1.188),(.488,1.216),(.605,1.200),(.715,1.150)]]+[(.778,1.085-lid*.5)]))
        back=curve(m([(.778,1.085-lid*.5),(.728,1.085-lid*.5),(.768,1.010-lid*.3),(.728,1.030-lid*.3),(.745,.950),(.716,.975),(.690,.880),(.695,.985)]+[low(*p) for p in [(.665,1.075),(.600,1.132),(.488,1.155),(.375,1.132),(.290,1.062)]]+[(.225,1.030)]))
        g.fill(np.vstack([lash,back]),INK)
        g.fill(stroke(m([(.694,.90),(.655,.862),(.58,.826)]),[.012,.009,.002]),(70,44,50),.9)
        g.fill(stroke(m([(.40,.826),(.49,.810),(.57,.822)]),[.002,.008,.002]),(150,92,84),.8)
        g.fill(stroke(m([(.275,1.225-lid),(.38,1.290-lid),(.50,1.305-lid),(.625,1.268-lid)]),[.002,.011,.011,.002]),(132,84,72),.85)
        g.fill(stroke(m(brow),[.016,.030,.026,.003]),(46,40,50))
    g.fill(stroke([(.003,.662),(.001,.632),(-.002,.602)],[.003,.013,.004]),(150,96,80),.9,.0015)
    g.fill(oval(0,.70,.016,.035),(255,232,212),.6,.010)
    g.fill(stroke([(-.135,.352+smile),(-.10,.347),(-.052,.349)],[.004,.017,.004]),(126,62,60),.95,.001)
    g.fill(stroke([(.052,.349),(.10,.347),(.135,.352+smile)],[.004,.017,.004]),(126,62,60),.95,.001)
    g.fill(stroke([(-.06,.349),(0,.346),(.06,.349)],[.006,.007,.006]),(170,104,92),.45,.001)
    g.fill(oval(0,.305,.055,.014),(226,150,126),.45,.012)
    return g.im.resize((N,N),Image.BOX)
FACES=dict(
 g1=face([(30,32,46),(62,66,86),(120,126,148),(188,194,210)],[(.235,1.375),(.36,1.425),(.49,1.428),(.625,1.375)]),
 g2=face([(38,28,48),(84,68,104),(142,122,164),(212,196,224)],[(.235,1.392),(.36,1.440),(.49,1.435),(.625,1.370)],0,.020),
 g3=face([(28,32,44),(58,66,84),(112,124,144),(180,192,206)],[(.215,1.315),(.34,1.385),(.48,1.425),(.640,1.405)],.045,.004))
if __name__=='__main__':
    for n,im in FACES.items():im.save(pathlib.Path(sys.argv[1])/(n+'.png'))
