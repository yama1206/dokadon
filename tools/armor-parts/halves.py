"""halves.py SET/PART [BACK] : a part that came out as a relief on a flat sheet (no back view) -> both halves; the back one BACK times as deep"""
import sys,numpy as np,trimesh
d=sys.argv[1];k=float(sys.argv[2]) if len(sys.argv)>2 else .6
m=trimesh.load(f'{d}/raw_half.glb',force='mesh',process=False);m.merge_vertices(merge_tex=True,merge_norm=True);V,F=m.vertices.copy(),m.faces
z=V[:,2].min();e=.012*np.ptp(V[:,1]);F=F[(V[F][:,:,2]>z+e).any(1)]
V[:,2]=np.maximum(V[:,2]-z-e,0);W=V*[1,1,-k]
o=trimesh.Trimesh(np.vstack([V,W]),np.vstack([F,F[:,::-1]+len(V)]),process=False);o.merge_vertices();o.remove_unreferenced_vertices();o.export(f'{d}/raw.glb');print(len(o.faces),o.extents)
