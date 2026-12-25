"""paint.py SET : project the sharpened views on SET/uv.glb -> SET/tex.jpg, SET/part.npz (geometry + uv in part space)"""
import sys,numpy as np,trimesh
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from raster import raster
from warp_src import projector
from reg import register
from concurrent.futures import ProcessPoolExecutor
P_='head body upperArm arm waist leg'.split();N=2048
VIEW=dict(front=((1,0,0),(0,0,1)),back=((-1,0,0),(0,0,-1)),left=((0,0,-1),(1,0,0)))
def warpof(a):
  s,p,v,V,F=a;ink=np.asarray(Image.open(f'{s}/{p}/{v}_m.png'))>127;pr=projector(V,VIEW[v][0],ink);A=nd.binary_closing(raster(pr(V)[F],1024)[0]>=0,iterations=1)
  f,i0,i1=register(A,ink);return p,v,f,round(i0,3),round(i1,3)
if __name__=='__main__':
  s=sys.argv[1];from pathlib import Path;P_=[p for p in P_+['plate'] if Path(f'{s}/{p}/raw.glb').exists()];sc=trimesh.load(f'{s}/uv.glb',force='scene',process=False);G={p:sc.geometry[p] for p in P_}
  jobs=[(s,p,v,np.asarray(G[p].vertices),np.asarray(G[p].faces)) for p in P_ for v in VIEW]
  with ProcessPoolExecutor(9) as ex:W={(p,v):(f,a,b) for p,v,f,a,b in ex.map(warpof,jobs)}
  print(s,{f'{p}:{v}':(float(x[1]),float(x[2])) for (p,v),x in W.items()})
  tex=np.zeros((N,N,3));done=np.zeros((N,N),bool);out={}
  for p in P_:
    m=G[p];V=np.asarray(m.vertices,float);F=np.asarray(m.faces);UV=np.asarray(m.visual.uv,float);H=np.ptp(V[:,1]);U=V/H*450   # figure units: 450 high = 900 px
    _,inv=np.unique(np.round(U*50),axis=0,return_inverse=True);inv=inv.ravel();fn=np.cross(U[F[:,1]]-U[F[:,0]],U[F[:,2]]-U[F[:,0]]);A=np.zeros((inv.max()+1,3))
    for j in range(3):np.add.at(A,inv[F[:,j]],fn)
    VN=(A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12))[inv]
    q=np.stack([UV[:,0]*N-.5,(1-UV[:,1])*N-.5],1)[F];idx,wt=raster(q,N);py,px=np.where(idx>=0);f=F[idx[py,px]];b=np.column_stack([1-wt[py,px].sum(1),wt[py,px]])
    X=np.einsum('ij,ijk->ik',b,U[f]);Nn=np.einsum('ij,ijk->ik',b,VN[f]);Nn/=np.maximum(np.linalg.norm(Nn,axis=1,keepdims=True),1e-9)
    col=np.zeros((len(X),3));tot=np.zeros(len(X));hole=np.zeros(len(X),bool)
    for v,src in (('front','front'),('back','back'),('left','left'),('right','left')):
      flip=np.array([-1,1,1]) if v=='right' else np.ones(3);hx,d=VIEW[src];d=np.array(d,float)*flip;im=np.asarray(Image.open(f'{s}/{p}/{src}_hi.png')).astype(float);ink=np.asarray(Image.open(f'{s}/{p}/{src}_m.png'))>127
      ins=nd.distance_transform_edt(ink);near=im[tuple(nd.distance_transform_edt(ins<9,return_distances=False,return_indices=True))]   # keep off the drawn outline
      # the depth map must hold the whole surface, not only corners
      pr0=projector(U,hx,ink);pr=lambda x:pr0(x*flip);S=1024;pf=pr(U);ii,ww=raster(pf[F],S);zb=np.full((S,S),-1e9);yy,xx=np.where(ii>=0)
      r=np.random.default_rng(0);k=max(1,int(1.6e6/len(F)));t=r.random((len(F)*k,2));t[t.sum(1)>1]=1-t[t.sum(1)>1];fi=np.repeat(np.arange(len(F)),k);T=U[F[fi]];Q=T[:,0]+(T[:,1]-T[:,0])*t[:,:1]+(T[:,2]-T[:,0])*t[:,1:];qi=np.rint(pr(Q)).astype(int).clip(0,S-1);np.maximum.at(zb,(qi[:,1],qi[:,0]),Q@d);zb=nd.maximum_filter(zb,3)
      uv=pr(X);ui=np.rint(uv).astype(int).clip(0,S-1);vis=np.clip(1-(zb[ui[:,1],ui[:,0]]-X@d-3)/3,0,1)
      D=W[p,src][0];dl=np.stack([nd.map_coordinates(x,[uv[:,1],uv[:,0]],order=1,mode='nearest') for x in D]);sy,sx=uv[:,1]+dl[0],uv[:,0]+dl[1]
      edge=np.clip(nd.map_coordinates(ins,[sy,sx],order=1,mode='nearest')/12,.05,1);w=np.clip((np.clip(Nn@d,0,1)-.15)/.85,0,1)**3*vis*edge
      if v in('left','right'):
        w*=np.clip((Nn@d-.5)/.25,0,1)
        if p=='body' and not Path(f'{s}/nohole').exists():  # the drawn arm hole
          k_=near.max(2)<50;k_=nd.binary_opening(k_,iterations=8);k_=nd.binary_dilation(k_,iterations=26);hh=nd.map_coordinates(k_.astype(float),[sy,sx],order=1)>.3;w[hh]*=.001;hole|=hh&(Nn@d>.5)
      cc=np.stack([nd.map_coordinates(near[...,j],[sy,sx],order=1,mode='nearest') for j in range(3)],1);col+=cc*w[:,None];tot+=w
    ok=tot>.02;col[ok]/=tot[ok,None];need=~ok
    if need.any():
      feat=np.column_stack([X,Nn*25]);src=np.where(ok)[0][::2];_,j=cKDTree(feat[src]).query(feat[need],k=40 if p=='body' else 6,workers=-1);col[need]=np.median(col[src][j],axis=1)*(.5+.45*np.clip((Nn[need,1]-.15)/.4,0,1))[:,None]   # unseen: dark inside, but not where it faces the sky
    if p=='body':ax=abs(X[:,0])/abs(X[:,0]).max();t=(X[:,1]-U[:,1].min())/450;hole|=(abs(Nn[:,0])>.55)&(ax>.5)&(ax<.85)&(t>.45)&(t<.93)
    col[hole]*=.3 if not Path(f'{s}/nohole').exists() else 1   # the arm hole shows from behind when the arms swing: keep it in shadow
    tex[py,px]=col;done[py,px]=True;out|={p+'_V':V,p+'_F':F,p+'_UV':UV};print(p,'seen',round(float(ok.mean()),2))
  tex=tex[tuple(nd.distance_transform_edt(~done,return_distances=False,return_indices=True))];Image.fromarray(tex.clip(0,255).astype(np.uint8)).save(f'{s}/tex.jpg',quality=90);np.savez(f'{s}/part.npz',**out)
