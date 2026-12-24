"""look.py OUT.png a.glb [b.glb ...] : quick shaded point render, columns front / side(+x) / back / three-quarter / top"""
import sys,numpy as np,trimesh
from PIL import Image
from scipy import ndimage as nd
def views(V,F,C,S=360,cam=((0,0),(90,0),(180,0),(35,15),(0,80))):
  T=V[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);A=np.linalg.norm(n,axis=1)/2;n/=np.maximum(A*2,1e-12)[:,None];N=900000;r=np.random.default_rng(0);i=r.choice(len(F),N,p=A/A.sum());u=r.random((N,2));u[u.sum(1)>1]=1-u[u.sum(1)>1]
  P=T[i,0]+(T[i,1]-T[i,0])*u[:,:1]+(T[i,2]-T[i,0])*u[:,1:];c=(P.max(0)+P.min(0))/2;k=np.ptp(P,axis=0).max()*1.12;col=C(i,u) if callable(C) else np.full((N,3),190.);out=[]
  for yaw,pit in cam:
    a,b=np.radians([yaw,pit]);R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]);X=np.array([[1,0,0],[0,np.cos(b),-np.sin(b)],[0,np.sin(b),np.cos(b)]]);q=(P-c)@R.T@X.T;nn=n[i]@R.T@X.T
    x=((q[:,0]/k+.5)*S).astype(int).clip(0,S-1);y=((.5-q[:,1]/k)*S).astype(int).clip(0,S-1);o=np.argsort(q[:,2]);im=np.full((S,S,3),110.);l=.45+.55*np.abs(nn@np.array([.35,.5,.79]));l=np.where(nn[:,2]<0,l*.6,l);im[y[o],x[o]]=(col*l[:,None])[o];out.append(im)
  return np.hstack(out).clip(0,255).astype(np.uint8)
def tex(m):
  im=np.asarray(m.visual.material.baseColorTexture.convert('RGB')).astype(float);U=m.visual.uv[m.faces]
  def c(i,u):
    q=U[i,0]+(U[i,1]-U[i,0])*u[:,:1]+(U[i,2]-U[i,0])*u[:,1:];return im[((1-q[:,1])*im.shape[0]).astype(int).clip(0,im.shape[0]-1),(q[:,0]*im.shape[1]).astype(int).clip(0,im.shape[1]-1)]
  return c
if __name__=='__main__':
  R=[]
  for f in sys.argv[2:]:
    m=trimesh.load(f,force='mesh',process=False);R.append(views(m.vertices,m.faces,tex(m) if getattr(m.visual,'uv',None) is not None and getattr(m.visual.material,'baseColorTexture',None) is not None else None))
  Image.fromarray(np.vstack(R)).save(sys.argv[1])
