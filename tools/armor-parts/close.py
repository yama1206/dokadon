"""close.py SET/PART ... : a shell full of pinholes -> closed wall on a fine grid (raw_full.glb kept in raw_holes.glb), run outer.py afterwards"""
import sys,shutil,numpy as np,trimesh
from pathlib import Path
from scipy import ndimage as nd
from skimage.measure import marching_cubes
for a in sys.argv[1:]:
  d=Path(a);f=d/'raw_holes.glb'
  if not f.exists():shutil.copy(d/'raw_full.glb',f)
  m=trimesh.load(f,force='mesh',process=False);V=m.vertices;P=np.concatenate([V,V[m.faces].mean(1)]);lo=V.min(0);h=np.ptp(V,axis=0).max()/440;q=np.rint((P-lo)/h).astype(int)+8;o=np.zeros(q.max(0)+9,bool);o[tuple(q.T)]=1
  D=nd.distance_transform_edt(~o)<=3.5;f_=nd.gaussian_filter(nd.distance_transform_edt(D).astype(np.float32)-2.6,.9)
  v,F,_,_=marching_cubes(f_,0);t=trimesh.Trimesh((v-8)*h+lo,F,process=False)
  trimesh.smoothing.filter_taubin(t,iterations=14)   # the steps of the grid
  if t.volume<0:t.invert()
  t.export(d/'raw_full.glb');e=np.sort(t.edges,1);print(a,len(m.faces),'->',len(F),'open',(np.unique(e,axis=0,return_counts=True)[1]==1).sum(),flush=True)
