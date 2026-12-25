"""solid.py SET/PART ... : Hunyuan's sheet has no thickness and hundreds of thousands of faces that share edges, so that thinning it leaves speckles. The sheet becomes a smooth closed wall of about three cells: raw0.glb (kept) -> raw.glb. Then outer.py takes the outside of it."""
import sys,shutil,numpy as np,trimesh
from pathlib import Path
from scipy import ndimage as nd
from skimage.measure import marching_cubes
N=400
for a in sys.argv[1:]:
  d=Path(a);f=d/'raw0.glb'
  if not f.exists():shutil.copy(d/('raw_full.glb' if (d/'raw_full.glb').exists() else 'raw.glb'),f)
  m=trimesh.load(f,force='mesh',process=False);V=np.asarray(m.vertices);F=np.asarray(m.faces);lo=V.min(0);h=np.ptp(V,0).max()/N;T=V[F]
  P=np.concatenate([V,T.mean(1),(T[:,0]+T[:,1])/2,(T[:,1]+T[:,2])/2,(T[:,2]+T[:,0])/2]);q=np.rint((P-lo)/h).astype(int)+6;g=np.zeros(q.max(0)+7,np.float32);g[tuple(q.T)]=1
  g=nd.binary_closing(g>0,nd.generate_binary_structure(3,1),iterations=2).astype(np.float32);g=nd.gaussian_filter(g,1.3)
  v,t,_,_=marching_cubes(g,.22);v=(v-6)*h+lo;o=trimesh.Trimesh(v,t[:,::-1],process=False)
  if (np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])*v[t[:,0]]).sum()>0:o=trimesh.Trimesh(v,t,process=False)
  o.export(d/'raw.glb');(d/'raw_full.glb').unlink(missing_ok=True);print(a,len(F),'->',len(t),flush=True)
