"""inner.py SET : one even dark colour for the inside of a long skirt (texture only; keeps tex0.jpg as the original)"""
import sys,numpy as np,shutil
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
from raster import raster
for s in sys.argv[1:]:
  if not Path(f'{s}/tex0.jpg').exists():shutil.copy(f'{s}/tex.jpg',f'{s}/tex0.jpg')
  im=np.asarray(Image.open(f'{s}/tex0.jpg').convert('RGB')).astype(float).copy();N=im.shape[0];d=np.load(f'{s}/part.npz');V=d['waist_V'].astype(float);F=d['waist_F'];UV=d['waist_UV'].astype(float)
  lo,hi=V.min(0),V.max(0);V=(V-(lo+hi)/2)/(hi[1]-lo[1]);_,inv=np.unique(np.round(V*4000),axis=0,return_inverse=True);inv=inv.ravel()
  fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);A=np.zeros((inv.max()+1,3))
  for j in range(3):np.add.at(A,inv[F[:,j]],fn)
  Nn=(A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12))[inv]
  if (fn*V[F].mean(1)).sum()<0:Nn=-Nn
  r=V[:,[0,2]]/np.maximum(np.linalg.norm(V[:,[0,2]],axis=1,keepdims=True),1e-9);out=(Nn[:,[0,2]]*r).sum(1);t=V[:,1]+.5
  k=np.clip((-out-.1)/.25,0,1)*np.clip((.82-t)/.05,0,1)
  idx,wt=raster((np.stack([UV[:,0]*N-.5,(1-UV[:,1])*N-.5],1))[F],N);y,x=np.where(idx>=0);f=F[idx[y,x]];b=np.column_stack([1-wt[y,x].sum(1),wt[y,x]]);w=(k[f]*b).sum(1);h=(t[f]*b).sum(1)
  old=im[y,x];c=np.median(old[w>.9],0);print(s,'inner share',round(float((w>.5).mean()),2),'median',c.round(),'spread',np.percentile(old[w>.9].sum(1),[5,50,95]))
  m=np.zeros((N,N));m[y,x]=w;C=im*(1-m[...,None])+c*m[...,None]
  Image.fromarray(C.clip(0,255).astype(np.uint8)).save(f'{s}/tex.jpg',quality=92)
