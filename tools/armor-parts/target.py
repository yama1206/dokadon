"""target.py KEY ... : measures the T pose drawing (front, side, back) in metres -> target.json : trunk/skirt half width and front/back depth by height, leg width, arm thickness by |x|. Scale: soles at 0, arm axis at 1.555."""
import sys,json,numpy as np
from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage as nd
J=json.load(open('target.json')) if Path('target.json').exists() else {}
def runs(r):
  q=np.where(np.diff(np.concatenate([[0],r.astype(int),[0]])))[0];return [(a,b) for a,b in zip(q[::2],q[1::2]) if b-a>3]
def mask(a):
  a=a.astype(int);bg=np.median(np.concatenate([a[:20].reshape(-1,3),a[-6:].reshape(-1,3)]),0);d=np.abs(a-bg).sum(2);m=d>46;m=nd.binary_opening(m,iterations=1);l,n=nd.label(nd.binary_dilation(m,iterations=2));z=np.bincount(l.ravel());z[0]=0;m&=l==z.argmax();return nd.binary_fill_holes(m)|m
def go(s):
  im=Image.open(f'../art10/tpose/{s}.png').convert('RGB');A=np.asarray(im);M=[mask(A[:,:1248]),mask(A[:,1248:1872]),mask(A[:,1872:])]
  f=nd.binary_opening(M[0],iterations=1);bot=np.where(f.sum(1)>4)[0][-1];cols=np.where(f.any(0))[0];x0,x1=cols[0],cols[-1];cx=(x0+x1)/2
  c=[np.where(f[:,int(x)])[0] for x in(x0+110,x0+140,x1-110,x1-140)];ax=np.mean([(q[0]+q[-1])/2 for q in c]);k=1.555/(bot-ax);Y=lambda y:int(round(bot-y/k))
  t={'k':k,'span':(x1-x0)*k,'top':(bot-np.where(f.sum(1)>4)[0][0])*k,'trunk':[],'back':[],'depth':[],'leg':[],'arm':[],'ext':[]}
  sb=np.where(M[1].sum(1)>4)[0][-1];bb=np.where(M[2].sum(1)>4)[0][-1];g=M[2];gc=np.where(g.any(0))[0];gx=(gc[0]+gc[-1])/2
  n=M[1][sb-int(1.70/k)];nx=np.mean(np.where(M[1][sb-int(1.72/k):sb-int(1.62/k)].any(0))[0]) if n.any() else 312
  for y in np.arange(.04,1.80,.02):
    r=runs(f[Y(y)]);tr=[q for q in r if q[0]-6<=cx<=q[1]+6]
    if tr and y>.1:t['trunk'].append((round(float(y),3),round((tr[0][1]-tr[0][0])/2*k,4)))
    if y<.95:t['leg'].append((round(float(y),3),[(round((a-cx)*k,3),round((b-cx)*k,3)) for a,b in r]))
    if r and y<1.37:t['ext'].append((round(float(y),3),round((r[-1][1]-r[0][0])/2*k,4)))
    r=runs(g[bb-int(y/k)]);tr=[q for q in r if q[0]-6<=gx<=q[1]+6]
    if tr and y>.1:t['back'].append((round(float(y),3),round((tr[0][1]-tr[0][0])/2*k,4)))
    q=np.where(M[1][sb-int(y/k)])[0]
    if len(q):t['depth'].append((round(float(y),3),round(-(q[-1]-nx)*k,4),round(-(q[0]-nx)*k,4)))   # back z (negative), front z
  for a in np.arange(.2,.98,.02):
    v=[]
    for sg in(1,-1):
      q=[z for z in runs(f[:Y(1.2),int(cx+sg*a/k)]) if z[0]-8<=ax<=z[1]+8]
      if q:v.append(((ax-q[0][0])*k,(q[0][1]-ax)*k))
    if v:t['arm'].append((round(float(a),3),*np.round(np.mean(v,0),4).tolist()))
  J[s]=t;d=ImageDraw.Draw(im)
  for y in np.arange(0,2,.1):d.line([(0,Y(y)),(3120,Y(y))],fill=(0,160,255) if round(y*10)%5 else (255,0,0))
  for y,w in t['trunk'][::2]:d.ellipse([cx+w/k-4,Y(y)-4,cx+w/k+4,Y(y)+4],fill=(0,200,0));d.ellipse([cx-w/k-4,Y(y)-4,cx-w/k+4,Y(y)+4],fill=(0,200,0))
  for y,b,fr in t['depth'][::2]:
    for z in(b,fr):X=1248+nx-z/k;d.ellipse([X-4,sb-y/k-4,X+4,sb-y/k+4],fill=(255,0,200))
  print(s,'k',round(k,5),'span',round(t['span'],3),'top',round(t['top'],3));return im
if __name__=='__main__':
  K=sys.argv[1:];o=Image.new('RGB',(1560*2,624*((len(K)+1)//2)))
  for i,s in enumerate(K):o.paste(go(s).resize((1560,624)),(1560*(i%2),624*(i//2)))
  o.save('target.png');json.dump(J,open('target.json','w'),default=float)
