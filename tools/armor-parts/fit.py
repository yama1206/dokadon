"""fit.py SET ... : SET/part.npz + tex.jpg -> SET-male|female near GLB in the wardrobe's bind space"""
import sys,numpy as np,trimesh,json
from PIL import Image
from pathlib import Path
from scipy import ndimage as nd
B=json.load(open('boxes.json'));I=lambda x,t:np.interp(x,*zip(*t))
# where the hunter's legs stand: height -> centre x, centre z of the shin
LX=dict(m=[(0,.212),(.2,.2),(.4,.178),(.58,.162),(.7,.142)],f=[(0,.186),(.2,.172),(.4,.157),(.58,.139),(.7,.129)])
LZ=dict(m=[(.1,-.06),(.3,-.062),(.45,-.048),(.6,0),(.7,.012)],f=[(.1,-.06),(.3,-.065),(.45,-.055),(.6,-.014),(.7,0)])
# per set changes: head=(height, centre y, centre z), others = factors on the usual size
O=json.load(open('fit.json')) if Path('fit.json').exists() else {}
def hug(V,o):
  """draws the brim of an open hat in towards the head as one smooth ring: q=[front,side,back] metres, brim height yf at the front and yb at the back, soft = height over which the crown above follows less"""
  zc=-.024;r=np.hypot(V[:,0],V[:,2]-zc)+1e-6;c=(V[:,2]-zc)/r;f,sd,b=o['q'];z0,z1=V[:,2].min(),V[:,2].max()
  m=sd+np.where(c>0,f-sd,b-sd)*c*c;y=np.interp(V[:,2],[z0,z1],[o['yb'],o['yf']]);w=1-np.clip((V[:,1]-y)/o.get('soft',.1),0,1);w=w*w*(3-2*w)
  n=r-np.minimum(m*w,r*.5);V=V.copy();V[:,0]*=n/r;V[:,2]=zc+(V[:,2]-zc)*n/r;return V
def prof(y,v,q,n=24):  # percentile of v over height, smoothed
  e=np.linspace(0,1,n+1);c=(e[1:]+e[:-1])/2;r=np.array([np.percentile(v[(y>=a-.03)&(y<=b+.03)],q) if ((y>=a-.03)&(y<=b+.03)).sum()>5 else np.nan for a,b in zip(e[:-1],e[1:])]);g=~np.isnan(r);return c,nd.gaussian_filter1d(np.interp(c,c[g],r[g]),1.2)
def place(s,p,V,x):
  o=O.get(s,{});o={**o.get(p,{}),**o.get(p+'_'+x,{})};V=V.copy();lo,hi=V.min(0),V.max(0);H=hi[1]-lo[1];t=(V[:,1]-lo[1])/H;male=x=='m'
  X=V[:,0]-(0 if p in('head','body','waist') else (lo[0]+hi[0])/2);Z=V[:,2]-(lo[2]+hi[2])/2
  if p=='head':
    b=B[s]['parts']['head']['fit']['bounds'] if s in B else [0,.4,0,0,1.74,0];h=o.get('h',b[1])*(1 if male else .97);k=h/H
    V=np.stack([X*k*o.get('kx',1),o.get('y',b[4])+(t-.5)*h,Z*k*o.get('kz',1)+o.get('z',b[5])],1)
    return hug(V,o['hug']) if o.get('hug') else V
  if p=='body':
    top,bot=o.get('top',1.665),o.get('bot',1.035);k=(top-bot)/H;w=o.get('w',.30 if male else .285)/np.percentile(abs(X),99.8);d=o.get('d',.335)/(hi[2]-lo[2])
    tz=I(t,[(0,.0),(.5,.012 if male else .02),(1,-.01)]);wx=X*w*I(t,[(0,1),(.3,1 if male else .93),(.6,1),(1,1)])*I(t,o.get('ws',[(0,1),(1,1)]))
    lw=I(t,[(0,o.get('low',1)),(.1,o.get('low',1)),(.4,1),(1,1)]);y=bot+t*(top-bot);y=I(y,o['ymap']) if 'ymap' in o else y;nk=I(y,[(1.6,1),(1.66,o.get('neck',1)),(2,o.get('neck',1))])   # neck<1: draws a wide collar in
    return np.stack([wx*lw*nk,y,(Z*d*lw+tz)*nk-.03*(1-nk)+o.get('z',0)],1)
  if p=='waist':
    top,h=o.get('top',1.12),o.get('h',.46);c,wx=prof(t,abs(X),97);_,zf=prof(t,Z,98);_,zb=prof(t,Z,2)
    T=o.get('belt',.186 if male else .183);W=o.get('w',.285 if male else .28);D=o.get('d',.205);r=np.clip((c)/1,0,1)
    kx=np.interp(t,[0,1],[W/wx[:12].max(),T/wx[-2:].mean()]);dz=(zf-zb)/2;kz=np.interp(t,[0,1],[D/dz[:12].max(),.155/dz[-2:].mean()]);mid=np.interp(t,c,(zf+zb)/2)
    m=np.interp(t,[0,.8,1],[(zf+zb)[:12].mean()/2,(zf+zb)[-3:].mean()/2,(zf+zb)[-3:].mean()/2])
    z=(Z-m)*kz;b=I(t,[(0,1),(.65,1),(1,0)])*np.clip(abs(z)/.09,0,1);z=z+b*np.where(z>0,o.get('front',0),-o.get('back',0))   # room for the knees and the heels under a long skirt
    return np.stack([X*kx,top-(1-t)*h,z+np.interp(t,[0,1],[-.005,0])],1)
  if p=='leg':
    h=o.get('h',.645 if male else .62);y=I(t,o['ys']) if 'ys' in o else t*h;c,xa=prof(t,X,96);_,xb=prof(t,X,4);cx=np.interp(t,c,(xa+xb)/2)
    w=o.get('w',.092 if male else .084)/((xa-xb)[8:20].mean()/2);sh=t>.3;zlo=np.percentile(Z[sh&(t<.75)],3);zhi=np.percentile(Z[sh&(t<.75)],97);kz=o.get('d',.092 if male else .087)/((zhi-zlo)/2);zc=(zlo+zhi)/2
    foot=.31 if male else .285;kf=foot/(hi[2]-lo[2]);kzz=np.interp(t,[0,.16,.34],[kf,kf,kz]);off=np.interp(t,[0,.16,.34],[-(Z.min()*kf)-.145,-(Z.min()*kf)-.145,0]);cen=np.where(t<.34,np.interp(t,[.16,.34],[0,1]),1)
    tw=I(t,o.get('tw',[(.6,1),(1,o.get('topw',1))]));w=w*tw;kzz=kzz*tw
    z=(Z-zc*cen)*kzz+off*(1-cen)+I(y,LZ[x])*cen
    return np.stack([(X-cx*.7)*w+I(y,LX[x])+.004,y,z],1)
  if p=='plate':   # hangs as drawn, tipped up by the share of the arm's drop that the plate bone follows
    h=o.get('h',.5);k=h/H;q=np.radians(o.get('tip',24));x=(V[:,0]-lo[0])*k*o.get('kx',1);y=(t-.5)*h;z=Z*k*o.get('kz',1)
    return np.stack([o.get('x',.17)+x*np.cos(q)-y*np.sin(q),o.get('y',1.6)+x*np.sin(q)+y*np.cos(q),z+o.get('z',-.045)],1)
  a0,a1=(.178,.452) if p=='upperArm' else (.418,.95 if male else .945);a0,a1=o.get('a0',a0),o.get('a1',a1);a=a0+(1-t)*(a1-a0);k=(a1-a0)/H
  if p=='upperArm':
    k*=o.get('k',.95 if male else .88)*np.interp(t,[0,1],[o.get('low',1),1]);return np.stack([a,(1.556 if male else 1.553)+X*k+o.get('y',0),Z*k+(-.048 if male else -.036)],1)
  c,xa=prof(t,X,97);_,xb=prof(t,X,3);_,za=prof(t,Z,97);_,zb=prof(t,Z,3)
  kx=o.get('w',.078 if male else .070)/((xa-xb)/2).max();kz=o.get('d',.066 if male else .060)/((za-zb)[8:]/2).max();cx=np.interp(t,c,(xa+xb)/2);cz=np.interp(t,c,(za+zb)/2);tp=I(t,[(0,1),(.62,1),(.72,o.get('top',1)),(1,o.get('top',1))]);kx=kx*tp;kz=kz*tp
  return np.stack([a,(1.55 if male else 1.55)+(Z-cz*.8)*kz,-(X-cx*.7)*kx+I(a,[(.42,-.05),(.6,-.054),(.7,-.045),(.95,-.045)])+(0 if male else .012)],1)
def lining(x,neck=False,front=None):
  import fast_simplification
  m=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False);V=m.vertices+[-.004,.98,0];_,f,i=np.unique(V.round(5),axis=0,return_index=True,return_inverse=True);V=V[f];F=i.ravel()[m.faces];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
  c=V[F].mean(1);a=abs(c[:,0]);NK=(np.hypot(c[:,0],c[:,2]+.02)<.085)&(c[:,1]>1.5)&(c[:,1]<1.66) if neck else np.zeros(len(a),bool);F=F[NK|(a>.085)&(a<.36)&(c[:,1]>1.24)&(c[:,1]<1.64)&((c[:,2]<.035)|(a>.19)|(x=='m')|((a>front[0])&(c[:,2]<front[1]) if front else False))];u,F=np.unique(F,return_inverse=True);return fast_simplification.simplify(V[u].astype(np.float32),F.reshape(-1,3).astype(np.int32),target_count=min(3000,int(len(F.reshape(-1,3))*.8)))
def build(s,x):
  d=np.load(f'{s}/part.npz');im=Image.open(f'{s}/tex.jpg');M=trimesh.visual.material.PBRMaterial(baseColorTexture=im,metallicFactor=.04,roughnessFactor=.8,doubleSided=True);sc=trimesh.Scene()
  for p in [p for p in 'head body waist upperArm arm leg plate'.split() if p+'_V' in d]:
    V=place(s,p,d[p+'_V'].astype(float),x);F=d[p+'_F'];UV=d[p+'_UV'];cut=O.get(s,{}).get(p,{}).get('cut');F=F[V[F][:,:,1].mean(1)<cut] if cut else F;dr=O.get(s,{}).get(p,{}).get('drop');c=V[F].mean(1)
    if dr:F=F[~((abs(c[:,0])<dr[0])&(c[:,1]>dr[1])&(c[:,1]<dr[2])&(c[:,2]>dr[3]))]   # loose bits the drawing does not have
    del c
    pv=O.get(s,{}).get(p,{}).get('pelvis')
    if pv:   # half of a plain pelvis per leg, in the colour of the trouser top, for sets whose waist is open in the middle
      rx,ry,rz,yc,zc=pv;n,mm=17,25;th=np.linspace(0,np.pi,n);ph=np.linspace(-np.pi/2,np.pi/2,mm);sq=lambda c:np.sign(c)*abs(c)**.75
      Q=np.array([[max(rx*sq(np.sin(a))*sq(np.cos(b)),0)-.003,yc+ry*np.cos(a),zc+rz*sq(np.sin(a))*sq(np.sin(b))] for a in th for b in ph]);G=[]
      for i in range(n-1):
        for j in range(mm-1):q=i*mm+j;G+=[[q,q+mm,q+1],[q+1,q+mm,q+mm+1]]
      k=np.argmin(abs(V[:,1]-.62)+abs(V[:,0]-V[:,0].max())*.5);F=np.concatenate([F,np.array(G)+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(UV[k:k+1],len(Q),0)])
    ln=O.get(s,{}).get(p,{}).get('lining')
    if ln:   # [r,g,b]: the hunter's own shape under the arm holes in the set's cloth colour, so that no hole opens between trunk and sleeve
      Q,G=lining(x,O[s][p].get('neckline'),O[s][p].get('lining_front'));lo=O[s][p].get('lining_top',9);q=Q[G].mean(1);G=G[(np.hypot(q[:,0],q[:,2]+.02)<.095)&(q[:,1]>1.5)|(q[:,1]<lo)|(abs(q[:,0])>.215)];w=np.interp(abs(Q[:,0]),[.17,.23],[O[s][p].get('lining_in',.88),1]);Q=np.stack([Q[:,0]*np.interp(abs(Q[:,0]),[.17,.23],[.95,1]),Q[:,1],-.034+(Q[:,2]+.034)*np.where((Q[:,1]>1.56)&(abs(Q[:,0])<.1),1.05,w)],1);T=np.asarray(im.convert('RGB').resize((512,512),Image.BOX)).astype(float);px=(UV[:,0]%1*511).astype(int);py=((1-UV[:,1]%1)*511).astype(int);sm=nd.uniform_filter(T,(7,7,0));e=np.abs(sm-ln).sum(2)+3*np.sqrt(np.maximum(nd.uniform_filter(T**2,(7,7,0))-sm**2,0)).sum(2);k=np.argmin(e[py,px])
      F=np.concatenate([F,G+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(UV[k:k+1],len(Q),0)]);print(s,'lining',len(G),'colour',sm[py[k],px[k]].round())
    for side,n in ((1,p+'L'),(-1,p+'R')) if p in('upperArm','arm','leg','plate') else ((1,p),):
      v=V*[side,1,1];f=F if side>0 else F[:,::-1];_,inv=np.unique(np.round(v*20000),axis=0,return_inverse=True);inv=inv.ravel()
      fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
      if side>0 and (fn*(v[f].mean(1)-v.mean(0))).sum()<0:f=f[:,::-1];fn=-fn;print('flip',n)
      A=np.zeros((inv.max()+1,3));[np.add.at(A,inv[f[:,j]],fn) for j in range(3)];N=(A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12))[inv]
      _,u,w=np.unique(np.column_stack([inv,np.round(UV*8192).astype(int)]),axis=0,return_index=True,return_inverse=True);v,N,f=v[u],N[u],w.ravel()[f]   # one vertex per place and uv
      sc.add_geometry(trimesh.Trimesh(v+[.004,-.98,0],f,vertex_normals=N,visual=trimesh.visual.TextureVisuals(uv=UV[u],material=M),process=False),geom_name=n,node_name=n)
  sc.export(f'{s}/near-{dict(m="male",f="female")[x]}.glb')
if __name__=='__main__':
  for s in sys.argv[1:]:
    for x in ('m' if s.endswith('_m') else 'f' if s.endswith('_fa') or s.endswith('_fb') else 'mf'):build(s,x)
