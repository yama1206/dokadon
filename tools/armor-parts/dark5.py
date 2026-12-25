"""dark5.py: near-black shading and outlines of the cloth parts take the cloth's own dark colour (black patches otherwise show at the sides); the man's collar shows neck and white undershirt"""
import numpy as np,shutil
from PIL import Image
from pathlib import Path
from scipy import ndimage as nd
def lift(s,p,c):
  for v in('front','left','back'):
    for e in('','_hi'):
      f=Path(f'{s}/{p}/{v}{e}.png');k=f.with_name(f.stem+'_0.png')
      if not k.exists():shutil.copy(f,k)
      a=np.asarray(Image.open(k).convert('RGB')).astype(float);sp=np.ptp(a,2);bright=a.max(2);w=np.clip((150-bright)/60,0,1);w=w*((sp>14)|(bright<70));w=nd.gaussian_filter(w,.6)[...,None]
      m=a.mean(2,keepdims=True)/60;t=np.array(c,float)*np.clip(.85+.3*m,.85,1.25);Image.fromarray((a+(np.maximum(a,t)-a)*w).clip(0,255).astype(np.uint8)).save(f)
for p in('body','waist','arm'):lift('crystal_king_fb',p,(16,22,74))
for p in('body','waist'):lift('centipede_mc',p,(58,18,92))
for e in('','_hi'):   # neck
  f=f'centipede_mc/body/front{e}.png';a=np.asarray(Image.open(f)).astype(float).copy();b=np.asarray(Image.open(f.replace('.png','_0.png')).convert('RGB')).astype(float);n=a.shape[0];Y,X=np.mgrid[:n,:n]
  dark=(b[...,2]>b[...,1]+15)&(b.max(2)<105);white=b.min(2)>150
  l,_=nd.label(nd.binary_opening(dark,iterations=2));box=(abs(X-n/2)<n*.14)&(Y<n*.42)&(Y>n*.05);c=np.bincount(l[box&(l>0)]);k=c.argmax();r=nd.binary_closing(l==k,iterations=int(n*.012));r=nd.binary_fill_holes(r)&(Y<n*.45);r=nd.binary_dilation(r,iterations=2)
  ys=np.where(r.any(1))[0];print(e,'V',ys.min(),ys.max(),r.sum(),n)
  d=nd.distance_transform_edt(r);a[r]=(246,208,184);u=(Y-ys.min())/np.ptp(ys);edge=r&(d<n*.016)&(u>.3);a[edge]=(238,234,228);Image.fromarray(a.clip(0,255).astype(np.uint8)).save(f)

for e in('','_hi'):   # the queen's chest opening is skin in the chosen drawing
  f=f'crystal_king_fb/body/front{e}.png';a=np.asarray(Image.open(f)).astype(float).copy();n=len(a);Y,X=np.mgrid[:n,:n];be=(a[...,0]-a[...,2]>14)&(a.min(2)>110)&(abs(X-n/2)<n*.09)&(Y>n*.25)&(Y<n*.7);l,_=nd.label(nd.binary_closing(be,iterations=3));c=np.bincount(l.ravel());c[0]=0;r=nd.binary_fill_holes(l==c.argmax());print('chest',r.sum(),np.where(r)[0].min(),np.where(r)[0].max());a[r]=np.array([246,205,178.])-np.exp(-((X[r]-n/2)/(n*.006))**2)[:,None]*np.array([26,36,36]);Image.fromarray(a.clip(0,255).astype(np.uint8)).save(f)
