"""outer.py SET/PART ... : drops the inner wall of a thin shell (raw.glb -> raw_full.glb kept), so that thinning the mesh cannot mix both walls. A face stays when it is seen from outside from some direction and faces it."""
import sys,shutil,numpy as np,trimesh
from pathlib import Path
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
S=900
for a in sys.argv[1:]:
  d=Path(a);f=d/'raw_full.glb'
  if not f.exists():shutil.copy(d/'raw.glb',f)
  m=trimesh.load(f,force='mesh',process=False);m.merge_vertices(merge_tex=True,merge_norm=True);V=m.vertices;F=m.faces;T=V[F];C=T.mean(1);N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N/=np.linalg.norm(N,axis=1)[:,None]+1e-12;mid=(V.min(0)+V.max(0))/2;R=np.linalg.norm(V-mid,axis=1).max();P=np.concatenate([V,C]);seen=np.zeros(len(F));can=np.zeros(len(F))
  D=[(np.cos(e)*np.sin(y),np.sin(e),np.cos(e)*np.cos(y)) for e,n in((0,16),(.5,12),(-.5,12)) for y in np.arange(n)*2*np.pi/n]
  for dd in D:
    dd=np.array(dd);u=np.cross([0,1,0],dd);u/=np.linalg.norm(u);v=np.cross(dd,u);q=lambda X:(np.rint((X-mid)@u/R*S/2+S/2).astype(int).clip(0,S-1),np.rint((X-mid)@v/R*S/2+S/2).astype(int).clip(0,S-1))
    zb=np.full((S,S),-1e9);x,y=q(P);np.maximum.at(zb,(x,y),P@dd);x,y=q(C);g=N@dd>.25;can+=g;seen+=g&(C@dd>zb[x,y]-.004*R)
  k=seen>.5*np.maximum(can,1);from_=len(F)
  # smooth the choice over neighbours, drop crumbs
  A=m.face_adjacency;s=k.astype(float)
  for _ in range(80):n=np.bincount(A.ravel(),minlength=len(F))+1;s=(s+np.bincount(A[:,0],s[A[:,1]],len(F))+np.bincount(A[:,1],s[A[:,0]],len(F)))/n
  k=s>.5
  # no pinholes: small patches take the side of what surrounds them (their rims would eat the face budget)
  for side in (False,True):
    q=np.where(k==side)[0]
    if not len(q):continue
    e=np.sort(F[q][:,[0,1,1,2,2,0]].reshape(-1,2),1).astype(np.int64);_,ei=np.unique(e[:,0]*len(V)+e[:,1],return_inverse=True);ei=ei.ravel();fi=np.repeat(np.arange(len(q)),3)   # faces of one side that share an edge
    l=connected_components(coo_matrix((np.ones(len(fi)),(fi,len(q)+ei)),shape=(len(q)+ei.max()+1,)*2),directed=False)[1][:len(q)];c=np.bincount(l);k[q[c[l]<4000]]=not side
  o=trimesh.Trimesh(V,F[k],process=False);o.remove_unreferenced_vertices();o.export(d/'raw.glb');print(a,from_,'->',int(k.sum()),flush=True)
