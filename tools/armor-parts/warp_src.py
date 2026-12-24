"""Bend each sheet view onto the generated shape: warp.npz[view] = (dy,dx) to add to a projected pixel to find it in the sheet."""
import numpy as np,sys
from PIL import Image
from scipy import ndimage as nd

VIEWS=dict(front=((1,0,0),(0,0,1)),back=((-1,0,0),(0,0,-1)),right=((0,0,-1),(1,0,0)))
def box(m):return np.where(m.any(0))[0][[0,-1]],np.where(m.any(1))[0][[0,-1]]
def projector(FP,hx,ink):  # figure units -> sheet pixels, matching the two outlines' boxes
  (x0,x1),(y0,y1)=box(ink);u=FP@np.array(hx,float);sx=(x1-x0)/np.ptp(u);sy=(y1-y0)/np.ptp(FP[:,1]);u0=u.min();v0=FP[:,1].min()
  return lambda p:np.stack([x0+(p@np.array(hx,float)-u0)*sx,y1-(p[:,1]-v0)*sy],1)
def sil(q,F):
  sys.path.insert(0,'.');from raster import raster
  return nd.binary_closing(raster(q[F],1024)[0]>=0,iterations=1)
def register(A,B,land=None):  # A: shape outline, B: sheet outline. find d with B(p+d)=A(p)
  sd=lambda m:nd.distance_transform_edt(m)-nd.distance_transform_edt(~m)
  S=512;a0,b0=sd(A)[::2,::2]/2,sd(B)[::2,::2]/2;d=np.zeros((2,S,S));g=np.mgrid[:S,:S].astype(float)
  if land is not None:
    from scipy.interpolate import RBFInterpolator
    P=np.array([l[:2] for l in land],float)/2;D=np.array([l[2:] for l in land],float)/2-P;k=np.exp(-((g[:,None]-P.T[:,:,None,None])**2).sum(0)/(2*14**2));C=np.exp(-((P[:,None]-P[None])**2).sum(2)/(2*14**2))+np.eye(len(P))*.15;d=np.einsum('kj,kyx->jyx',np.linalg.solve(C,D),k)
  for clip,sg,its in ((20,22,120),(10,13,150),(5,9,150)):
    a=np.clip(a0,-clip,clip);b=np.clip(b0,-clip,clip);gb=np.stack(np.gradient(nd.gaussian_filter(b,1)))
    for _ in range(its):
      w=nd.map_coordinates(b,g+d,order=1,mode='nearest');gw=np.stack([nd.map_coordinates(x,g+d,order=1,mode='nearest') for x in gb]);e=a-w
      st=gw*e/(gw**2).sum(0).clip(.15);near=np.exp(-(a0/clip)**2*.5)  # only the outline knows anything
      num=np.stack([nd.gaussian_filter(x*near,sg) for x in st]);den=nd.gaussian_filter(near,sg)+.02;d+=np.clip(num/den,-2,2)*.7
      d=np.stack([nd.gaussian_filter(x,3) for x in d])
  f=np.stack([nd.zoom(x,2,order=1)*2 for x in d]);G=np.mgrid[:1024,:1024]
  W=nd.map_coordinates(B.astype(float),G+f,order=1)>.5;iou=lambda p,q:(p&q).sum()/(p|q).sum()
  return f,iou(A,B),iou(A,W)
if __name__=='__main__':
  from land import LAND
  for n in sys.argv[1:]:
    m,P=load(n);r={};tiles=[]
    for v,(hx,dd) in VIEWS.items():
      im=np.asarray(Image.open(f'{n}/{v}.png').convert('RGB'));ink=nd.binary_fill_holes(~np.all(im==230,2)) if v=='x' else ~np.all(im==230,2)
      q=projector(P,hx,ink)(P);A=sil(q,m.faces);land=LAND.get(n+':'+v)
      f,i0,i1=register(A,ink,land);r[v]=f.astype(np.float32);print(n,v,'iou',round(i0,3),'->',round(i1,3),'max',abs(f[:,A]).max().round(),flush=True)
      G=np.mgrid[:1024,:1024];W=np.stack([nd.map_coordinates(im[...,j].astype(float),G+f,order=1,mode='nearest') for j in range(3)],2);W[A^nd.binary_erosion(A,iterations=1)]=[255,0,255];tiles.append(W.astype(np.uint8))
    np.savez_compressed(f'{n}/warp.npz',**r);Image.fromarray(np.hstack(tiles)).save(f'w_{n}.png')
