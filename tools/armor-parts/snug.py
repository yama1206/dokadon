"""snug.py : how far armour stands off the hunter's own body, and how to bring it to the right distance.
The body is unrolled around the middle of the trunk, one arm or one leg: rows = places along the limb (1 cm), columns = 48 directions.
  python snug.py SET ...   prints the gap in cm (front, side, back) of SET/near-*.glb and writes SET/gap.json
"""
import sys,json,numpy as np,trimesh
from functools import lru_cache
from scipy import ndimage as nd
NA=48
KIND=dict(body='trunk',waist='trunk',upperArm='arm',arm='arm',leg='leg')
RANGE=dict(trunk=(.40,1.68),arm=(.16,.74),leg=(.04,.94))
@lru_cache(None)
def body(x,kind):
  m=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False);P,_=trimesh.sample.sample_surface(m,900000,seed=1);P=P+[-.004,.98,0]
  a,b=RANGE[kind];s=np.arange(a,b,.01)
  if kind=='trunk':P=P[(abs(P[:,0])<np.interp(P[:,1],[1.36,1.44,1.54,1.57],[.21,.185,.175,.13]))|(P[:,1]<1.3)&(abs(P[:,0])<.26)]
  if kind=='arm':P=P[(P[:,0]>.15)&(P[:,1]>1.36)]
  if kind=='leg':P=P[(P[:,0]>.002)&(P[:,1]<.96)]
  t=P[:,0] if kind=='arm' else P[:,1];C=[]
  for v in s:
    q=P[abs(t-v)<.012];q=q if len(q)>20 else np.zeros((1,3))
    C.append((0 if kind=='trunk' else (q[:,1 if kind=='arm' else 0].max()+q[:,1 if kind=='arm' else 0].min())/2,(q[:,2].max()+q[:,2].min())/2))
  C=nd.gaussian_filter1d(np.array(C),2,axis=0,mode='nearest');return s,C,P
def polar(P,x,kind):   # -> place along the limb (row), direction (column), distance from the middle
  s,C,_=body(x,kind);t=P[:,0] if kind=='arm' else P[:,1];i=(t-s[0])/.01;u=P[:,1] if kind=='arm' else P[:,0];cu,cv=np.interp(t,s,C[:,0]),np.interp(t,s,C[:,1]);return i,(np.arctan2(u-cu,P[:,2]-cv)/(2*np.pi)*NA)%NA,np.hypot(u-cu,P[:,2]-cv),cu,cv
def outline(P,x,kind,q=97):   # outermost distance in every cell, nan where there is nothing
  i,a,r,_,_=polar(P,x,kind);n=len(body(x,kind)[0]);R=np.full((n,NA),np.nan);i=np.round(i).astype(int);a=np.round(a).astype(int)%NA;k=(i>=0)&(i<n);i,a,r=i[k],a[k],r[k];o=np.lexsort((r,a,i));key=i[o]*NA+a[o];rs=r[o];u,st,ct=np.unique(key,return_index=True,return_counts=True);R[u//NA,u%NA]=rs[st+np.minimum(ct-1,(ct*q/100).astype(int))];return R
@lru_cache(None)
def skin(x,kind):R=outline(body(x,kind)[2],x,kind);return fill(R,.8)
def fill(R,sg,mode=('nearest','wrap')):   # smooth, and carried over holes
  k=~np.isnan(R);w=nd.gaussian_filter(k.astype(float),sg,mode=mode);v=nd.gaussian_filter(np.where(k,R,0),sg,mode=mode);o=np.where(w>1e-3,v/np.maximum(w,1e-3),np.nan)
  if np.isnan(o).any():o=o[tuple(nd.distance_transform_edt(np.isnan(o),return_distances=False,return_indices=True))]
  return o
def dense(V,F,n=150000):return trimesh.sample.sample_surface(trimesh.Trimesh(V,F,process=False),n,seed=1)[0]
def gap(V,F,x,kind):
  P=dense(V,F)
  if kind=='trunk':P=P[(P[:,1]<1.42)|(abs(P[:,0])<np.interp(P[:,1],[1.42,1.54,1.57],[.19,.175,.13]))]
  return outline(P,x,kind)-skin(x,kind)
def snug(V,F,x,p,lo,hi,span,fade=.04,hang=None,side=.35):
  """moves the cloth in or out until its outer face stands lo..hi metres off the body between the heights (or arm places) span. Folds, scales and edges stay as they are: only the broad distance changes.
  hang: below this height a skirt falls free, it only keeps the shift it has there; hi may be a list of (place, value)"""
  kind=KIND[p];s,_,_=body(x,kind);G=gap(V,F,x,kind);I=lambda q:np.interp(s,*zip(*q))[:,None] if isinstance(q,(list,tuple)) else q
  g=fill(G,2.);lo_,hi_=I(lo),I(hi);D=np.clip(g,lo_,hi_)-g
  tight=np.maximum(0,lo_*.6-np.nan_to_num(fill(G,1.)+D,nan=1.));D=D+nd.gaussian_filter(nd.maximum_filter(tight,3),1)   # no spot under the skin
  if hang:   # below the seat the back falls in one straight line to the hem; the front only keeps clear of the legs
    i=int(np.argmin(abs(s-hang)));f=np.clip((s[:i]-s[0])/(s[i]-s[0]),0,1)[:,None];sk=skin(x,kind);cs=np.cos(np.arange(NA)/NA*2*np.pi);C=body(x,kind)[1][:,1];own=g+sk+C[:,None]*cs
    has=~np.isnan(G);low=np.array([np.flatnonzero(has[:,k])[0] if has[:,k].any() else i for k in range(NA)]);low=np.round(nd.median_filter(low,5,mode='wrap')).astype(int);L=np.zeros((i,NA))
    for k in range(NA):
      h=min(low[k]+(9 if i-low[k]>25 else 6),i-2);y1=own[i,k]+D[i,k];sl=(own[h,k]-y1)/(h-i);L[:,k]=y1+sl*(np.arange(i)-i)-own[:i,k]
    L=nd.gaussian_filter(np.maximum(L,-.07),(3,1.5),mode=('nearest','wrap'));back=np.clip((side-cs)/.5,0,1);front=np.maximum(D[i][None]*(.25+.75*f),np.maximum(0,(lo_[:i] if np.ndim(lo_) else lo_)-g[:i]));front=np.minimum(front,.08)*(np.clip(nd.gaussian_filter(has.astype(float),1.5,mode=('nearest','wrap'))[:i]*2,0,1) if side<0 else 1)
    D[:i]=L*back+front*(1-back)
  D=nd.gaussian_filter(D,1.,mode=('nearest','wrap'));w=np.clip((s-span[0])/fade+1,0,1)*np.clip((span[1]-s)/fade+1,0,1);D=D*w[:,None]
  i,a,r,cu,cv=polar(V,x,kind);d=nd.map_coordinates(np.pad(D,((0,0),(1,1)),mode='wrap'),[np.clip(i,0,len(s)-1),a+1],order=1,mode='nearest')
  if kind=='trunk':d=d*np.where(V[:,1]>1.42,np.clip((np.interp(V[:,1],[1.42,1.54,1.57],[.215,.2,.16])-abs(V[:,0]))/.03,0,1),1)
  f=1+d/np.maximum(r,.03);f=np.where(r<.03,1,f);Q=V.copy();u=1 if kind=='arm' else 0;Q[:,u]=cu+(V[:,u]-cu)*f;Q[:,2]=cv+(V[:,2]-cv)*f;return Q
# how far the outer face stands off the body, metres: lo, hi (a number, or rows of [place, value]), span, hang
CM=dict(
 f=dict(body=dict(lo=.008,hi=[[1.1,.012],[1.25,.016],[1.33,.026],[1.5,.028],[1.6,.025],[1.68,.03]],span=[1.0,1.70]),waist=dict(lo=.018,hi=[[.9,.06],[1.0,.045],[1.1,.03],[1.3,.028]],span=[.3,1.4],hang=1.0),
  upperArm=dict(lo=.007,hi=.013,span=[.19,.47]),arm=dict(lo=.008,hi=[[.42,.013],[.5,.022],[.62,.02],[.67,.014]],span=[.42,.67]),leg=dict(lo=.007,hi=[[.12,.03],[.2,.02],[.5,.022],[.62,.012],[.9,.010]],span=[.14,.92])),
 m=dict(body=dict(lo=.012,hi=[[1.1,.018],[1.25,.024],[1.33,.032],[1.5,.035],[1.6,.03],[1.68,.04]],span=[1.0,1.72]),waist=dict(lo=.024,hi=[[.9,.065],[1.0,.05],[1.1,.038],[1.3,.036]],span=[.3,1.4],hang=.98),
  upperArm=dict(lo=.007,hi=.016,span=[.19,.47]),arm=dict(lo=.010,hi=[[.42,.018],[.5,.034],[.62,.030],[.67,.02]],span=[.42,.67]),leg=dict(lo=.008,hi=[[.12,.035],[.2,.026],[.5,.03],[.62,.018],[.9,.012]],span=[.14,.92])))
def fitted(V,F,x,p,own):
  if p not in KIND:return V
  c={**CM[x][p],**(own or {})};return snug(V,F,x,p,c['lo'],c['hi'],c['span'],hang=c.get('hang'),side=c.get('side',.35))
SPOT=dict(body=[('首',1.62),('胸',1.40),('胴',1.28)],waist=[('腰',1.12),('尻',1.0)],upperArm=[('二の腕',.30)],arm=[('前腕',.54),('手首',.66)],leg=[('腿',.78),('膝',.52),('すね',.36),('足首',.14)])
def report(s):
  x='m' if s.endswith(('_m','_mc')) else 'f';sc=trimesh.load(f"{s}/near-{dict(m='male',f='female')[x]}.glb");R={};print(s,'（cm：前 横 後ろ／いちばん深いめり込み）')
  for p,k in KIND.items():
    m=sc.geometry.get(p) or sc.geometry.get(p+'L')
    if m is None:continue
    G=gap(m.vertices+[-.004,.98,0],m.faces,x,k)*100;st=body(x,k)[0]
    for n,at in SPOT[p]:
      q=G[abs(st-at)<.016];f=lambda c:(lambda v:round(float(np.nanmedian(v)),1) if (~np.isnan(v)).any() else None)(q[:,[(c+j)%NA for j in range(-4,5)]]);e=[f(0),f(12),f(24)] if k!='trunk' else [f(0),f(12),f(24)]
      R[n]=e;print('  ',n,p,at,e,'最小',np.nanmin(q).round(1) if (~np.isnan(q)).any() else None)
  json.dump(R,open(f'{s}/gap.json','w'),ensure_ascii=False);return R
if __name__=='__main__':
  for s in sys.argv[1:]:report(s)
