"""low.py SET : raw parts -> SET/low.glb, cleaned, simplified, in metres at the part's rough final size"""
from pathlib import Path
import sys,numpy as np,trimesh,fast_simplification
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
BUD=dict(head=13000,body=13000,upperArm=4000,arm=6000,waist=16000,leg=8000,plate=5000);SIZE=dict(head=.40,body=.56,upperArm=.27,arm=.53,waist=.5,leg=.65,plate=.5)
for s in sys.argv[1:]:
  sc=trimesh.Scene()
  for p,b in BUD.items():
    if not Path(f'{s}/{p}/raw.glb').exists():continue
    m=trimesh.load(f'{s}/{p}/raw.glb',force='mesh',process=False);m.merge_vertices(merge_tex=True,merge_norm=True)
    F=m.faces;e=np.concatenate([F[:,:2],F[:,1:]]);_,l=connected_components(coo_matrix((np.ones(len(e)),e.T),shape=(len(m.vertices),)*2),directed=False)
    c=np.bincount(l[F[:,0]]);F=F[c[l[F[:,0]]]>(.01*c.max() if len(F)>20000 else 0)];u,F=np.unique(F,return_inverse=True);V=m.vertices[u];F=F.reshape(-1,3)
    for agg in (3,6,9):
     if len(F)>b*1.15:V,F=fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_count=b,agg=agg)
    k=SIZE[p]/np.ptp(V[:,1]);g=trimesh.Trimesh(V*k,F,process=False);sc.add_geometry(g,geom_name=p,node_name=p);print(s,p,len(m.faces),'->',len(F))
  sc.export(f'{s}/low.glb')
