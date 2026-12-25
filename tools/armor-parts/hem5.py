"""hem5.py : crystal_king_fb, back of the short cape: folds that came out as pockets are smoothed and the silver hem is painted along the real edge (after paint.py, before fit.py)"""
import numpy as np,fit,shutil
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
s='crystal_king_fb';P=Path(f'{s}/part.npz');K=Path(f'{s}/part0.npz')
if not K.exists() or P.stat().st_mtime>K.stat().st_mtime+5:shutil.copy(P,K)
b=dict(np.load(K));R=b['body_V'].astype(float);F=b['body_F'];uv=b['body_UV']
V=fit.place(s,'body',R,'f')
_,iv=np.unique(R.round(6),axis=0,return_inverse=True);iv=iv.ravel();n=iv.max()+1;G=iv[F];W=np.zeros((n,3));W[iv]=V;R1=np.zeros((n,3));R1[iv]=R
E=np.unique(np.sort(np.concatenate([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]),1),axis=0);deg=np.bincount(E.ravel(),minlength=n)[:,None]
cape=lambda p:(p[...,1]>1.245)&(p[...,1]<1.56)&(p[...,2]<np.interp(abs(p[...,0]),[.15,.2],[-.085,-.04]))
m=cape(W);w=(m*1.);w*=np.clip((1.5-W[:,1])/.08,0,1);w=w[:,None]*.6
for _ in range(60):
  A=np.zeros((n,3));np.add.at(A,E[:,0],R1[E[:,1]]);np.add.at(A,E[:,1],R1[E[:,0]]);A/=np.maximum(deg,1);d=A-R1;d[:,1]*=.15;d[:,0]*=.3;R1+=d*w
b['body_V']=R1[iv].astype(np.float32);np.savez(P,**b)
import os;t=P.stat().st_mtime;os.utime(K,(t,t))
V=fit.place(s,'body',b['body_V'].astype(float),'f')
# hem line: lowest point of the cape at every x
q=V[cape(V)];e=np.linspace(0,.36,37);lo=np.array([q[(abs(abs(q[:,0])-c)<.012)][:,1].min() if (abs(abs(q[:,0])-c)<.012).any() else np.nan for c in e]);g=~np.isnan(lo);hem=nd.gaussian_filter1d(np.interp(e,e[g],lo[g]),1.5);print('hem',hem[::6].round(3))
T=np.asarray(Image.open(f'{s}/tex.jpg').convert('RGB')).astype(float).copy();S=T.shape[0];navy=np.array([17,24,82.]);sil=np.array([196,200,204.]);H=.034;cnt=0
cp=cape(V[F]).sum(1)>=2;c_=V[F].mean(1);under=~cp&(c_[:,2]<-.015)&(c_[:,1]>1.2)&(c_[:,1]<1.46)&(abs(c_[:,0])<.24)
for f,un in [(f,False) for f in F[cp]]+[(f,True) for f in F[under]]:
  t=np.stack([uv[f][:,0]*S,(1-uv[f][:,1])*S],1);a,c=np.floor(t.min(0)-2).astype(int).clip(0,S-1),np.ceil(t.max(0)+2).astype(int).clip(0,S-1);X,Y=np.meshgrid(np.arange(a[0],c[0]+1)+.5,np.arange(a[1],c[1]+1)+.5)
  M=np.array([[t[0,0]-t[2,0],t[1,0]-t[2,0]],[t[0,1]-t[2,1],t[1,1]-t[2,1]]]);dt=np.linalg.det(M)
  if abs(dt)<1e-6:continue
  l=np.linalg.solve(M,np.stack([(X-t[2,0]).ravel(),(Y-t[2,1]).ravel()]));l=np.concatenate([l,1-l.sum(0)[None]]);sc=1.5/np.sqrt(abs(dt));ok=(l>-max(.03,sc)).all(0);p=l.T@V[f];h=p[:,1]-np.interp(abs(p[:,0]),e,hem)
  k=(p[:,0]/.042)%1;col=np.where((h<H)[:,None],sil*(1-.16*(np.floor(p[:,0]/.042)%2))[:,None],navy*(1+.12*np.sin(p[:,0]*70))[:,None]);ln=(abs(h-H)<.0028)|((h<H)&(h>.008)&(k<.06));col[ln]=[40,44,70]
  
  if un:col[:]=navy
  iy,ix=np.unravel_index(np.where(ok)[0],X.shape);T[iy+a[1],ix+a[0]]=col[ok];cnt+=1
Image.fromarray(T.clip(0,255).astype(np.uint8)).save(f'{s}/tex.jpg',quality=93);print('faces',cnt)
