"""girth.py : measures the hunter's own body, male and female (T pose, floor 0), in cm: width, depth and girth of neck, chest, waist, hips, arm and leg. Writes body.json."""
import json,numpy as np,trimesh
from scipy.spatial import ConvexHull
R={}
def load(x):
  m=trimesh.load(f'../../img/3d/wardrobe/{x}-near.glb',force='mesh',process=False);return m.vertices+[-.004,.98,0],m.faces
def cut(V,F,ax,at):   # points where the surface crosses a plane
  d=V[F][:,:,ax]-at;P=[]
  for i,j in((0,1),(1,2),(2,0)):
    k=d[:,i]*d[:,j]<0;t=d[k,i]/(d[k,i]-d[k,j]);a,b=V[F[k,i]],V[F[k,j]];P.append(a+(b-a)*t[:,None])
  return np.concatenate(P)
def size(q):h=ConvexHull(q);return [round(float(v)*100,1) for v in(np.ptp(q[:,0]),np.ptp(q[:,1]),h.area)]
for x in('male','female'):
  V,F=load(x);r=R[x]={'height':round(float(V[:,1].max())*100,1),'span':round(float(np.ptp(V[:,0]))*100,1)}
  for n,y,w in(('neck',1.60,.09),('neck base',1.56,.10),('chest',1.38,.19),('under chest',1.30,.19),('waist',1.18,.19),('hips',1.0,.22)):
    q=cut(V,F,1,y);q=q[abs(q[:,0])<w];r[n]=size(q[:,[0,2]])
  for n,a in(('shoulder',.20),('upper arm',.30),('elbow',.44),('forearm',.54),('wrist',.68)):
    q=cut(V,F,0,a);q=q[q[:,1]>1.35];r[n]=size(q[:,[2,1]])
  for n,y in(('thigh',.80),('knee',.52),('calf',.36),('ankle',.12)):
    q=cut(V,F,1,y);q=q[q[:,0]>.003];r[n]=size(q[:,[0,2]])
json.dump(R,open('body.json','w'),indent=1)
print('part          male  w/d/girth          female w/d/girth')
for k in R['male']:print(f'{k:12}',R['male'][k],R['female'][k])
