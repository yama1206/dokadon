"""fit.py SET ... : SET/part.npz + tex.jpg -> SET-male|female near GLB in the wardrobe's bind space"""
import sys,numpy as np,trimesh,json
from PIL import Image
from pathlib import Path
from scipy import ndimage as nd
from snug import fitted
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
TG=json.load(open('target.json')) if Path('target.json').exists() else {}
_base={}
def base(x):   # the hunter's own body: height -> front/back of the trunk, half width and centre of one leg
  if x not in _base:
    m=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False);V=m.vertices+[-.004,.98,0];r=dict(f=[],b=[],lw=[],ld=[],lc=[])
    for y in np.arange(.06,1.4,.03):
      q=V[(abs(V[:,1]-y)<.016)&(abs(V[:,0])<.3)];r['f'].append((y,q[:,2].max()));r['b'].append((y,q[:,2].min()))
      if y<.95:l=q[q[:,0]>.004];r['lw'].append((y,np.ptp(l[:,0])/2));r['ld'].append((y,np.ptp(l[:,2])/2));r['lc'].append((y,(l[:,0].max()+l[:,0].min())/2))
    _base[x]=r
  return _base[x]
def drawn(s,p,V,x,o):
  """the part as big as in the T pose drawing: heights top/bot in metres, then width and depth at every height as measured by target.py; the shape itself is only stretched by the difference between its own outline and the drawn one"""
  g=TG[s];lo,hi=V.min(0),V.max(0);H=hi[1]-lo[1];t=(V[:,1]-lo[1])/H;top,bot=o['top'],o['bot'];k=(top-bot)/H;y=bot+t*(top-bot);X,Z=V[:,0]*k,(V[:,2]-(lo[2]+hi[2])/2)*k;B=base(x);sm=lambda v,n=2:nd.gaussian_filter1d(np.array(v,float),n,mode='nearest')
  E=np.linspace(bot,top,41);C=(E[1:]+E[:-1])/2;d=(E[1]-E[0])*.9
  def own(v,q):
    r=np.array([np.percentile(v[abs(y-c)<d],q) if (abs(y-c)<d).sum()>4 else np.nan for c in C]);n=~np.isnan(r);return np.interp(C,C[n],r[n])
  if p in('body','waist'):
    lim=o.get('lim',1.36);T=np.array([(a,w) for a,w in (g['ext'] if p=='waist' else g['trunk']) if a<=lim]);D=np.array([(a,b,f) for a,b,f in g['depth'] if .16<a<=lim]);dz=np.interp(1.2,*zip(*B['f']))+o.get('gap',.02)-np.interp(1.2,D[:,0],D[:,2])
    w=own(abs(X),98.5);f=own(Z,99);b=own(Z,1);tw=np.interp(C,T[:,0],T[:,1]);r=tw/w
    for a in o.get('keep',[]):r[(C>a[0])&(C<a[1])]=np.nan
    r=np.interp(C,C[~np.isnan(r)],r[~np.isnan(r)]);top_=C>lim
    q=np.median(r[~top_]) if (~top_).any() else 1;r=np.clip(r,q*o.get('lo',.86),q*o.get('hi',1.16))
    if top_.any():r[top_]=o.get('shoulder',r[~top_][-3:].mean() if (~top_).any() else 1)
    r=sm(r);tf,tb=np.interp(C,D[:,0],D[:,2])+dz,np.interp(C,D[:,0],D[:,1])+dz
    if top_.any() and (~top_).any():   # above the arm holes: as deep as the shape itself, in line with the chest below
      i=np.where(~top_)[0][-1];kz=np.clip((tf[i]-tb[i])/(f[i]-b[i]),.85,1.15);m=(tf[i]+tb[i])/2-(f[i]+b[i])/2*kz;tf[top_]=f[top_]*kz+m;tb[top_]=b[top_]*kz+m
    if p=='waist':   # below its hem the drawing shows legs and shoes: a skirt never comes back in on the way down
      i=np.argsort(-C);tb[i]=np.minimum.accumulate(tb[i]);j=C<np.median(C);tf[j]=np.maximum(tf[j],np.interp(np.median(C),C,tf))
    if o.get('tuck',1)<1:   # the end that goes under the belt
      q=np.interp(C-bot,[0,.05,.09],[o['tuck'],o['tuck'],1]);r=r*q;m=(tf+tb)/2;tf,tb=m+(tf-m)*q,m+(tb-m)*q
    rz=np.maximum(f-b,.05);rz=(tf-tb)/rz;q=np.median(rz[~top_]) if (~top_).any() else 1;rz=np.clip(rz,q*.86,q*1.16) if p=='waist' or o.get('zlim') else rz;rz=sm(rz);r,rz=(np.full_like(r,o['flat'][0]),np.full_like(rz,o['flat'][1])) if 'flat' in o else (r,rz);tq=np.interp(C-bot,[0,.05,.09],[o.get('tuck',1)]*2+[1]) if 'flat' in o else 1;r=r*tq;rz=rz*tq;mz=(sm((tf+tb)/2-(f+b)/2*rz) if 'flat' not in o else np.full_like(r,o['flat'][2]));print(s,p,'横の伸び',r.min().round(2),r.max().round(2),'奥行',rz.min().round(2),rz.max().round(2))
    return np.stack([X*np.interp(y,C,r),y,Z*np.interp(y,C,rz)+np.interp(y,C,mz)],1)
  if p=='leg':
    xa,xb,za,zb=own(X,97),own(X,3),own(Z,98),own(Z,2);bw=np.interp(C,*zip(*B['lw']));bd=np.interp(C,*zip(*B['ld']));hem=o['hem'];L=[]
    for a,q in g['leg']:
      if .03<a<hem and len(q)==2:L.append((a,np.mean([c-e for e,c in q])/2))
    L=np.array(L);n=(bw*o.get('over',1.03));tw=np.where(C<hem,np.interp(C,L[:,0],L[:,1]) if len(L) else n,n);tw=sm(np.maximum(tw,bw*np.where(C>.68,min(.96,o.get('over',1.03)),.96)),1.5);r=sm(tw/((xa-xb)/2),1.5)
    ank=.16;fl=[f-b for a,b,f in g['depth'] if .02<a<.1];td=np.where(C<ank,(za-zb)/2*np.max(fl)/max((za-zb)[C<ank].max(),.01),tw*np.maximum(bd/bw,.95));rz=sm(td/((za-zb)/2),1.2);print(s,p,'横の伸び',r.min().round(2),r.max().round(2),'奥行',rz.min().round(2),rz.max().round(2))
    cx=sm((xa+xb)/2);cz=(za+zb)/2;heel=zb[C<ank].min();mz=np.where(C<ank,-.145-heel*rz,np.interp(C,*zip(*[(a,b) for a,b in LZ[x]]))-cz*rz);mz=sm(mz,1.5)
    Q=np.stack([(X-np.interp(y,C,cx)*.8)*np.interp(y,C,r)+np.interp(y,C,sm(np.minimum(np.interp(C,*zip(*LX[x])),np.where(C>.55,np.interp(C,*zip(*B['lc']))+.004,9)),1))+.004,y,Z*np.interp(y,C,rz)+np.interp(y,C,mz)],1)
    if o.get('hip'):   # the top of the leg rounds in to the hip instead of ending as a tube
      lim=np.interp(y,*o['hip'],left=9);mx=np.interp(y,C,own(Q[:,0],99.5));Q[:,0]*=np.minimum(1,lim/mx)
    return Q
def place(s,p,V,x):
  o=O.get(s,{});o={**o.get(p,{}),**o.get(p+'_'+x,{})};V=V.copy();lo,hi=V.min(0),V.max(0);H=hi[1]-lo[1];t=(V[:,1]-lo[1])/H;male=x=='m'
  X=V[:,0]-(0 if p in('head','body','waist') else (lo[0]+hi[0])/2);Z=V[:,2]-(lo[2]+hi[2])/2
  if s in TG and O[s].get('draw') and p in('body','waist','leg') :return drawn(s,p,V,x,o)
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
  if p=='plate' and o.get('sharp'):   # a big crystal that came out with a flat top gets its point back: [height where it starts to narrow]
    k0=o['sharp'];u=t>k0;c0=V[u&(t<k0+.06)];c0=(c0.max(0)+c0.min(0))/2;c1=V[t>.97];c1=(c1.max(0)+c1.min(0))/2;w=np.clip((t-k0)/(1-k0),0,1);n=np.where(w<.35,1-.25*w/.35,.75*(1-w)/.65+.02);ce=c0+(c1-c0)*w[:,None]
    for i in(0,2):V[:,i]=np.where(u,ce[:,i]+(V[:,i]-ce[:,i])*n*o.get('slim',1),V[:,i])
    V[:,1]=np.where(u,V[:,1]+w*.10*H,V[:,1])
  if p=='plate':   # hangs as drawn, tipped up by the share of the arm's drop that the plate bone follows
    h=o.get('h',.5);k=h/H;q=np.radians(o.get('tip',24));x=(V[:,0]-lo[0])*k*o.get('kx',1);y=(t-.5)*h;z=Z*k*o.get('kz',1)
    return np.stack([o.get('x',.17)+x*np.cos(q)-y*np.sin(q),o.get('y',1.6)+x*np.sin(q)+y*np.cos(q),z+o.get('z',-.045)],1)
  a0,a1=(.178,.452) if p=='upperArm' else (.418,.95 if male else .945);a0,a1=o.get('a0',a0),o.get('a1',a1);a=a0+(1-t)*(a1-a0);k=(a1-a0)/H
  if p=='upperArm':
    k*=o.get('k',.95 if male else .88)*np.interp(t,[0,1],[o.get('low',1),1]);return np.stack([a,(1.556 if male else 1.553)+X*k+o.get('y',0),Z*k+(-.048 if male else -.036)],1)
  c,xa=prof(t,X,97);_,xb=prof(t,X,3);_,za=prof(t,Z,97);_,zb=prof(t,Z,3)
  kx=o.get('w',.078 if male else .070)/((xa-xb)/2).max();kz=o.get('d',.066 if male else .060)/((za-zb)[8:]/2).max();cx=np.interp(t,c,(xa+xb)/2);cz=np.interp(t,c,(za+zb)/2);tp=I(t,[(0,1),(.62,1),(.72,o.get('top',1)),(1,o.get('top',1))]);kx=kx*tp;kz=kz*tp
  if s in TG and O[s].get('draw'):   # as thick as in the drawing at every place along the arm
    A=np.array(TG[s]['arm']);e=TG[s]['span']/2;tk=(A[:,1]+A[:,2])/2;ow=np.maximum((xa-xb)/2,.01);ca=a0+(1-c)*(a1-a0);r=np.interp(ca*e/(a1+.0),A[:,0],tk)/ow;hd=ca>.735;q=np.median(r[~hd]);r=np.clip(r,q*.84,q*1.16);r[hd]=k*o.get('hand',1.0);r=nd.gaussian_filter1d(r,1.2,mode='nearest')*o.get('k',1);kx=kz=np.interp(t,c,r)*np.interp(t,[0,.80,.93,1],[1,1,o.get('top',1),o.get('top',1)]);print(s,p,'太さの倍率/長さの倍率',(r/k).min().round(2),(r/k).max().round(2))
  return np.stack([a,(1.55 if male else 1.55)+(Z-cz*.8)*kz,-(X-cx*.7)*kx+I(a,[(.42,-.05),(.6,-.054),(.7,-.045),(.95,-.045)])+(0 if male else .012)],1)
LOUT=.36
def behind(Q,V,g=.01,r=.018):
  """what lies under the cloth stays under it: every point goes inside the cloth that is in front of it (seen from the front or the back)"""
  from scipy.spatial import cKDTree
  Q=Q.copy()
  for sg in(1,-1):
    B=V[(V[:,2]+.034)*sg>.01];I_=np.where((Q[:,2]+.034)*sg>0)[0]
    if len(B) and len(I_):
      for i,n in zip(I_,cKDTree(B[:,:2]).query_ball_point(Q[I_,:2],r)):
        if n:Q[i,2]=sg*max(min(sg*Q[i,2],np.percentile(sg*B[n,2],20)-g),sg*-.034)
  return Q
def lining(x,neck=False,front=None):
  import fast_simplification
  m=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False);V=m.vertices+[-.004,.98,0];_,f,i=np.unique(V.round(5),axis=0,return_index=True,return_inverse=True);V=V[f];F=i.ravel()[m.faces];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
  c=V[F].mean(1);a=abs(c[:,0]);NK=(np.hypot(c[:,0],c[:,2]+.02)<.085)&(c[:,1]>1.5)&(c[:,1]<1.66) if neck else np.zeros(len(a),bool);F=F[NK|(a>.085)&(a<LOUT)&(c[:,1]>1.24)&(c[:,1]<1.64)&((c[:,2]<.035)|(a>.19)|(x=='m')|((a>front[0])&(c[:,2]<front[1]) if front else False))];u,F=np.unique(F,return_inverse=True);return fast_simplification.simplify(V[u].astype(np.float32),F.reshape(-1,3).astype(np.int32),target_count=min(3000,int(len(F.reshape(-1,3))*.8)))
def crystal(V,F,UV,im,cutt,cutx,base,tip,rad):
  """a big shoulder crystal that came out as a shapeless block is taken off and made again: six sides and a point, in the colours of the old one"""
  lo,hi=V.min(0),V.max(0);H=hi[1]-lo[1];c=V[F].mean(1);t=(c[:,1]-lo[1])/H;old=(t>cutt)&(c[:,0]>cutx);z=np.median(c[old&(t>.9)][:,2]);z0=np.median(c[old&(t<cutt+.08)][:,2]);uv=UV[F[old]].mean(1);a_=np.asarray(im.convert('RGB')).astype(float);h,w=a_.shape[:2]
  px=a_[((1-uv[:,1])*(h-1)).astype(int).clip(0,h-1),(uv[:,0]*(w-1)).astype(int).clip(0,w-1)];cy=px[:,2]>px[:,0]+70;uv=uv[cy];L=px[cy].sum(1);o_=np.argsort(L);pick=lambda q:uv[o_[int(q*(len(o_)-1))]]
  b=np.array([base[0],lo[1]+base[1]*H,z0]);e=np.array([tip[0],lo[1]+tip[1]*H,z]);ax=(e-b)/np.linalg.norm(e-b);s1=np.cross(ax,[0,0,1]);s1/=np.linalg.norm(s1);s2=np.cross(ax,s1);R=lambda q,r:[b+(e-b)*q+r*(np.cos(k)*s1+np.sin(k)*s2) for k in np.arange(6)*np.pi/3+.35]
  r0,r1=R(0,rad*.8),R(.72,rad);P=[];G=[];Q=[];sh=[.35,.75,.95,.6,.2,.5]
  for k in range(6):
    n=(k+1)%6;i=len(P);P+=[r0[k],r0[n],r1[n],r1[k]];G+=[[i,i+1,i+2],[i,i+2,i+3]];Q+=[pick(sh[k])]*4;i=len(P);P+=[r1[k],r1[n],e];G+=[[i,i+1,i+2]];Q+=[pick(min(1,sh[k]+.12))]*3
  G=np.array(G);P=np.array(P);m=P[G];fl=(np.cross(m[:,1]-m[:,0],m[:,2]-m[:,0])*(m.mean(1)-(b+e)/2)).sum()<0;G=G[:,::-1] if fl else G
  return np.concatenate([V,P]),np.concatenate([F[~old],G+len(V)]),np.concatenate([UV,np.array(Q)])
def build(s,x):
  d=np.load(f'{s}/part.npz');im=Image.open(f'{s}/tex.jpg');M=trimesh.visual.material.PBRMaterial(baseColorTexture=im,metallicFactor=.04,roughnessFactor=.8,doubleSided=True);sc=trimesh.Scene()
  for p in [p for p in 'head body waist upperArm arm leg plate'.split() if p+'_V' in d and not O.get(s,{}).get(p,{}).get('skip')]:
    d_=(d[p+'_V'].astype(float),d[p+'_F'],d[p+'_UV'])
    if O.get(s,{}).get(p,{}).get('crystal'):d_=crystal(*d_,im,*O[s][p]['crystal'])
    V=place(s,p,d_[0],x);F=d_[1];UV=d_[2];V=fitted(V,F,x,p,O[s]['snug'].get(p)) if 'snug' in O.get(s,{}) else V;cut=O.get(s,{}).get(p,{}).get('cut');F=F[V[F][:,:,1].mean(1)<cut] if cut else F;dr=O.get(s,{}).get(p,{}).get('drop');c=V[F].mean(1)
    sl=O.get(s,{}).get(p,{}).get('slit')
    if sl:F=F[~((abs(c[:,0])>np.interp(c[:,1],*sl[0]))&(c[:,2]>sl[1])&(c[:,1]<sl[2])&(abs(c[:,0])<(np.interp(c[:,1],*sl[3]) if len(sl)>3 else 9)))];c=V[F].mean(1)
    if dr:F=F[~((abs(c[:,0])<dr[0])&(c[:,1]>dr[1])&(c[:,1]<dr[2])&(c[:,2]>dr[3]))]   # loose bits the drawing does not have
    for x0,x1,y0,y1,z0,z1 in O.get(s,{}).get(p,{}).get('drops',[]):c=V[F].mean(1);F=F[~((abs(c[:,0])>=x0)&(abs(c[:,0])<x1)&(c[:,1]>y0)&(c[:,1]<y1)&(c[:,2]>z0)&(c[:,2]<z1))]
    del c
    wr=O.get(s,{}).get(p,{}).get('wrap')
    if wr:   # a flat crown is laid around the forehead without changing its front view: [rx, rz, z of the middle, |x| from which it goes on straight]
      rx_,rz_,zc_,xe=wr;q=np.minimum(abs(V[:,0]),xe);z_=rz_*np.sqrt(1-(q/rx_)**2);sl=-rz_*xe/rx_**2/np.sqrt(1-(xe/rx_)**2);V[:,2]=V[:,2]-np.median(V[:,2])+zc_+z_+sl*np.maximum(abs(V[:,0])-xe,0)
    sk_=O.get(s,{}).get(p,{}).get('skin')
    if sk_:   # the hunter's own chest shows in an opening: [half width, y0, y1, colour, margin]
      m_=trimesh.load("../../img/3d/wardrobe/female-near.glb",force='mesh',process=False);Q=np.asarray(m_.vertices)+[-.004,.98,0];G=np.asarray(m_.faces);c_=Q[G].mean(1);n__=np.cross(Q[G[:,1]]-Q[G[:,0]],Q[G[:,2]]-Q[G[:,0]]);G=G[(abs(c_[:,0])<sk_[0])&(c_[:,1]>sk_[1])&(c_[:,1]<sk_[2])&(c_[:,2]>-.02)&(n__[:,2]>0)];u_,G=np.unique(G,return_inverse=True);G=G.reshape(-1,3);Q=behind(Q[u_]+[0,0,sk_[4]],V,.003,.01)
      a_=np.asarray(im.convert('RGB').resize((1024,1024),Image.BOX)).astype(float);k=np.abs(nd.uniform_filter(a_,(5,5,0))-np.array(sk_[3])).sum(2).argmin();print(s,'skin',len(G),a_[k//1024,k%1024]);F=np.concatenate([F,G+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(np.array([[(k%1024+.5)/1024,1-(k//1024+.5)/1024]]),len(Q),0)])
    for bx_,md,nz_,rgb in O.get(s,{}).get(p,{}).get('recol',[]):   # single faces take one plain colour: [x0,x1,y0,y1,z0,z1], 'warm' or 'all', side they must face (z) or 0, colour
      c_=V[F].mean(1);n__=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);k_=np.all([(c_[:,i]>bx_[2*i])&(c_[:,i]<bx_[2*i+1]) for i in range(3)],0)&((nz_==0)|(n__[:,2]*nz_>0));a_=np.asarray(im.convert('RGB').resize((1024,1024),Image.BOX)).astype(float);t_=UV[F].mean(1);q_=a_[((1-t_[:,1])*1023).astype(int).clip(0,1023),(t_[:,0]*1023).astype(int).clip(0,1023)]
      if md=='warm':k_&=(q_[:,0]>q_[:,2]+18)
      if md=='orange':k_&=(q_[:,1]>38)&(q_[:,0]>85)&(q_[:,0]<235)
      b_=np.abs(nd.uniform_filter(a_,(7,7,0))-np.array(rgb)).sum(2).argmin();G=F[k_];F=np.concatenate([F[~k_],np.arange(G.size).reshape(-1,3)+len(V)]);V=np.concatenate([V,V[G.ravel()]]);UV=np.concatenate([UV,np.repeat(np.array([[(b_%1024+.5)/1024,1-(b_//1024+.5)/1024]]),G.size,0)]);print(s,p,'塗り直し',int(k_.sum()))
    un_=O.get(s,{}).get(p,{}).get('under')
    if un_:   # plain cloth on the body behind an opening: [x0,x1,y0,y1,z0,z1], colour
      m_=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False);Q=np.asarray(m_.vertices)+[-.004,.98,0];G=np.asarray(m_.faces);c_=Q[G].mean(1);G=G[np.all([(c_[:,i]>un_[0][2*i])&(c_[:,i]<un_[0][2*i+1]) for i in range(3)],0)];u_,G=np.unique(G,return_inverse=True);G=G.reshape(-1,3);Q=behind(Q[u_]*[1.02,1,1]+[0,0,-.006],V,.004,.012)
      a_=np.asarray(im.convert('RGB').resize((1024,1024),Image.BOX)).astype(float);b_=np.abs(nd.uniform_filter(a_,(7,7,0))-np.array(un_[1])).sum(2).argmin();F=np.concatenate([F,G+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(np.array([[(b_%1024+.5)/1024,1-(b_//1024+.5)/1024]]),len(Q),0)]);print(s,p,'下地',len(G))
    co_=O.get(s,{}).get(p,{}).get('collar')
    if co_:   # the back of the collar lies behind the neck: metres
      w_=np.clip((V[:,1]-1.56)/.06,0,1)*np.clip((-.01-V[:,2])/.03,0,1);V[:,2]=V[:,2]-w_*co_
    bf=O.get(s,{}).get(p,{}).get('backfit')
    if bf:   # a back plate that stands off comes close to the hunter's back: metres between them
      C_=np.linspace(V[:,1].min()+.01,V[:,1].max()-.01,30);m0=-.034;ow=np.array([V[(abs(V[:,1]-c_)<.03)][:,2].min() for c_ in C_]);nd_=np.interp(C_,*zip(*base(x)['b']))-bf;f_=nd.gaussian_filter1d(np.clip((nd_-m0)/np.minimum(ow-m0,-.02),.3,1),1);b_=V[:,2]<m0;V[b_,2]=m0+(V[b_,2]-m0)*np.interp(V[b_,1],C_,f_);print(s,p,'背中',f_.min().round(2),f_.max().round(2))
    hl=O.get(s,{}).get(p,{}).get('hemline')
    if hl:   # below this height the hem does not spread any further
      r_=V[abs(V[:,1]-hl)<.03];low=V[:,1]<hl;V[low,0]=np.clip(V[low,0],r_[:,0].min()*1.03,r_[:,0].max()*1.03);V[low,2]=np.clip(V[low,2],r_[:,2].min()-.006,r_[:,2].max()+.006)
    tp_=O.get(s,{}).get(p,{}).get('tip')
    if tp_:   # the corners of a front apron stay in front of the legs: height below which, half width
      w_=np.clip((tp_[0]-V[:,1])/.02,0,1)*(V[:,2]>(-.12 if len(tp_)<3 else tp_[2]));lx=np.sign(V[:,0])*tp_[1]*np.tanh(abs(V[:,0])/tp_[1]);V[:,0]=V[:,0]*(1-w_)+lx*w_
    bb=O.get(s,{}).get(p,{}).get('bib')
    if bb:   # neck and undershirt seen in an open collar: [y tip, y top, half width at the top, z tip, z top, white edge], skin, white
      yt,yu,xw,zt,zu,ed=bb[0];a_=np.asarray(im.convert('RGB').resize((512,512),Image.BOX)).astype(float);sm_=nd.uniform_filter(a_,(5,5,0));qx=(UV[:,0]*511).astype(int).clip(0,511);qy=((1-UV[:,1])*511).astype(int).clip(0,511);uv_=[UV[np.abs(sm_[qy,qx]-np.array(c_)).sum(1).argmin()] for c_ in bb[1:]]
      n,mm=22,13
      for wh,sd_ in((0,0),(1,1),(1,-1)):
        P_=[];G=[]
        for i in range(n):
          y_=yt-.02+i/(n-1)*(yu-yt+.02);v_=(y_-yt)/(yu-yt);wo=max(v_,0)*xw+.012;wi=max(v_*xw-ed,0);z_=np.interp(y_,[yt,yu],[zt,zu]);xx=np.linspace(-wi,wi,mm) if not sd_ else np.linspace(wi,wo,mm)*sd_
          P_+=[[x_,y_,z_-(x_/.075)**2*.03*max(v_,0)] for x_ in xx]
        for i in range(n-1):
          for j in range(mm-1):
            q=i*mm+j;t_=[[q,q+1,q+mm],[q+1,q+mm+1,q+mm]];G+=t_ if sd_>=0 else [t[::-1] for t in t_]
        F=np.concatenate([F,np.array(G)+len(V)]);V=np.concatenate([V,np.array(P_)]);UV=np.concatenate([UV,np.repeat(uv_[wh][None],len(P_),0)])
    pv=O.get(s,{}).get(p,{}).get('pelvis')
    if pv:   # half of a plain pelvis per leg, in the colour of the trouser top, for sets whose waist is open in the middle
      rx,ry,rz,yc,zc=pv;n,mm=17,25;th=np.linspace(0,np.pi,n);ph=np.linspace(-np.pi/2,np.pi/2,mm);sq=lambda c:np.sign(c)*abs(c)**.75
      Q=np.array([[max(rx*sq(np.sin(a))*sq(np.cos(b)),0)-.003,yc+ry*np.cos(a),zc+rz*sq(np.sin(a))*sq(np.sin(b))] for a in th for b in ph]);G=[]
      for i in range(n-1):
        for j in range(mm-1):q=i*mm+j;G+=[[q,q+mm,q+1],[q+1,q+mm,q+mm+1]]
      k=np.argmin(abs(V[:,1]-.62)+abs(V[:,0]-V[:,0].max())*.5);F=np.concatenate([F,np.array(G)+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(UV[k:k+1],len(Q),0)])
    ln=O.get(s,{}).get(p,{}).get('lining')
    if ln:   # [r,g,b]: the hunter's own shape under the arm holes in the set's cloth colour, so that no hole opens between trunk and sleeve
      global LOUT;LOUT=O[s][p].get('lining_out',.36)
      Q,G=lining(x,O[s][p].get('neckline'),O[s][p].get('lining_front'));lo=O[s][p].get('lining_top',9);q=Q[G].mean(1);G=G[(np.hypot(q[:,0],q[:,2]+.02)<.095)&(q[:,1]>1.5)|(q[:,1]<lo)|(abs(q[:,0])>O[s][p].get('lining_side',.215))];q=Q[G].mean(1);G=G[(q[:,1]>O[s][p].get('lining_low',0))|(abs(q[:,0])>.17)];w=np.interp(abs(Q[:,0]),[.17,.23],[O[s][p].get('lining_in',.88),1]);Q=np.stack([Q[:,0]*np.interp(abs(Q[:,0]),[.17,.23],[.95,1]),Q[:,1],-.034+(Q[:,2]+.034)*np.where((Q[:,1]>1.56)&(abs(Q[:,0])<.1),1.05,w)],1);Q=behind(Q,V) if O[s][p].get('lining_front') or O[s][p].get('backfit') else Q;T=np.asarray(im.convert('RGB').resize((512,512),Image.BOX)).astype(float);px=(UV[:,0]%1*511).astype(int);py=((1-UV[:,1]%1)*511).astype(int);sm=nd.uniform_filter(T,(7,7,0));e=np.abs(sm-ln).sum(2)+3*np.sqrt(np.maximum(nd.uniform_filter(T**2,(7,7,0))-sm**2,0)).sum(2);k=np.argmin(e[py,px])
      F=np.concatenate([F,G+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(UV[k:k+1],len(Q),0)]);print(s,'lining',len(G),'colour',sm[py[k],px[k]].round())
    rb=O.get(s,{}).get(p,{}).get('ribbon')
    if rb:   # cloth bands tied at the shoulder that hang along the outside of the arm: [colour, [x0,x1,front/back,wave,width],...]
      a_=np.asarray(im.convert('RGB').resize((1024,1024))).astype(float);k=np.abs(a_-np.array(rb[0])).sum(2).argmin();uv=np.array([(k%1024+.5)/1024,1-(k//1024+.5)/1024])
      for x0,x1,dz,wv,wd in rb[1:]:
        u=np.linspace(0,1,22);ax=x0+(x1-x0)*u;oy=1.553+.052+wv*np.sin(u*7)*u+.03*u;oz=-.036+dz+.02*np.sin(u*5+1);w=wd*(.55+.45*np.minimum(1,u*4))*(1-.25*np.maximum(0,u-.8)/.2)
        c=np.stack([ax,oy,oz],1);sd=np.stack([0*u,.35+.3*np.sin(u*6),1+0*u],1);sd/=np.linalg.norm(sd,axis=1,keepdims=True);Q=np.concatenate([c-sd*w[:,None],c+sd*w[:,None]]);n=len(u);G=[]
        for i in range(n-1):G+=[[i,i+n,i+1],[i+1,i+n,i+n+1]]
        F=np.concatenate([F,np.array(G)+len(V)]);V=np.concatenate([V,Q]);UV=np.concatenate([UV,np.repeat(uv[None],len(Q),0)])
    cj=O.get(s,{}).get(p,{}).get('cape')
    if cj:   # cape in two pieces: [y,z] the back of the cape goes through these places; its lower or upper piece meets the other one there
      n_=len(d[p+'_V']);q=V[:n_];bk=(q[:,2]<cj[2]);zz=np.interp(q[:,1],cj[0],cj[1],left=0,right=0);V[:n_,2]=q[:,2]+np.where(bk,zz,0)*np.clip((cj[2]-q[:,2])/.02,0,1)
    if p=='upperArm':q=V[:len(d[p+'_V'])];q=q[q[:,0]>q[:,0].max()-.03];ring=((q[:,1].max()+q[:,1].min())/2,(q[:,2].max()+q[:,2].min())/2,np.ptp(q[:,1])/2,np.ptp(q[:,2])/2)
    if p=='arm' and O.get(s,{}).get(p,{}).get('join'):   # the forearm starts with the very outline the upper sleeve ends with
      cy,cz,ry,rz=ring;w_=1-np.clip((V[:,0]-V[:,0].min()-.03)/O[s][p]['join'],0,1);w_=w_*w_*(3-2*w_);dy,dz=V[:,1]-cy,V[:,2]-cz;h_=np.hypot(dy/ry,dz/rz)+1e-6;k_=1+(1.03/h_-1)*w_;V[:,1]=cy+dy*k_;V[:,2]=cz+dz*k_
    fw=O.get(s,{}).get(p,{}).get('front_w')
    if fw:   # the drawn outline includes the cape: the armour in front of it gets its own half width by height
      n_=len(d[p+'_V']);q=V[:n_];C_=np.linspace(q[:,1].min(),q[:,1].max(),30);fr=q[:,2]>fw[2];ow=np.array([np.percentile(abs(q[fr&(abs(q[:,1]-c_)<.03)][:,0]),98.5) if (fr&(abs(q[:,1]-c_)<.03)).sum()>5 else np.nan for c_ in C_]);g_=~np.isnan(ow);r_=np.clip(np.interp(C_,fw[0],fw[1])/np.interp(C_,C_[g_],ow[g_]),.6,1.);r_=nd.gaussian_filter1d(r_,1.5)
      w_=np.clip((q[:,2]-fw[2]+.03)/.03,0,1);V[:n_,0]=q[:,0]*(1+(np.interp(q[:,1],C_,r_)-1)*w_);print(s,p,'前の幅の倍率',r_.min().round(2),r_.max().round(2))
    for sg,zc_,ys_,xs_ in O.get(s,{}).get(p,{}).get('squeeze',[]):   # cloth that must stay inside the shoulder plates: [+1 front / -1 back, z where it begins, heights, half widths]
      n_=len(d[p+'_V']);q=V[:n_];L=np.interp(q[:,1],ys_,xs_);w=np.clip(sg*(q[:,2]-zc_)/.03,0,1);ax=abs(q[:,0]);k_=.7*L;nx_=np.where(ax>k_,k_+.3*L*np.tanh((ax-k_)/(.3*L)),ax);V[:n_,0]=np.sign(q[:,0])*(ax+(nx_-ax)*w)
    ct=O.get(s,{}).get(p,{}).get('capetop')
    if ct:   # the lower piece of a cape gets thin towards its top and lies on the sheet of the upper piece: [z where the cape begins, heights, share of its own form, |x|, z of the sheet]
      n_=len(d[p+'_V']);q=V[:n_];w=np.clip((ct[0]-q[:,2])/.02,0,1);g_=np.interp(abs(q[:,0]),ct[3],ct[4]);V[:n_,2]=q[:,2]+(g_+(q[:,2]-g_)*np.interp(q[:,1],ct[1],ct[2])-q[:,2])*w
    for pt in O.get(s,{}).get(p,{}).get('patch',[]):   # closes slits in the back of a cape from inside: [half width, y0, y1, colour]
      from scipy.interpolate import griddata
      n_=len(d[p+'_V']);q=V[:n_];q=q[(q[:,1]>pt[1]-.05)&(q[:,1]<pt[2]+.05)&(q[:,2]<-.085)&(abs(q[:,0])<pt[0]+.06)];gx,gy=np.meshgrid(np.linspace(-pt[0],pt[0],25),np.linspace(pt[1],pt[2],12));gz=griddata(q[:,:2],q[:,2],(gx,gy),method='linear');gz=np.where(np.isnan(gz),griddata(q[:,:2],q[:,2],(gx,gy),method='nearest'),gz);gz=nd.gaussian_filter(gz,1)+.004 if len(pt)<5 else np.interp(gy,pt[4][0],pt[4][1])+(gx/pt[0])**2*.055
      a_=np.asarray(im.convert('RGB').resize((512,512),Image.BOX)).astype(float);sm_=nd.uniform_filter(a_,(5,5,0));k=np.abs(sm_[((1-UV[:,1])*511).astype(int).clip(0,511),(UV[:,0]*511).astype(int).clip(0,511)]-np.array(pt[3])).sum(1).argmin();G=[]
      for i in range(11):
        for j_ in range(24):t=i*25+j_;G+=[[t,t+25,t+1],[t+1,t+25,t+26]]
      F=np.concatenate([F,np.array(G)+len(V)]);V=np.concatenate([V,np.stack([gx.ravel(),gy.ravel(),gz.ravel()],1)]);UV=np.concatenate([UV,np.repeat(UV[k][None],gx.size,0)])
    cl=O.get(s,{}).get(p,{}).get('clear')
    if cl:   # the back of a belt and skirt never sinks into the hunter's own body: margin
      n_=len(d[p+'_V']);q=V[:n_];C_=np.linspace(q[:,1].min()+.02,q[:,1].max()-.01,40);c0=abs(q[:,0])<.09;ow=np.array([q[c0&(abs(q[:,1]-c_)<.025)][:,2].min() for c_ in C_]);need=np.where(C_>.85,np.minimum(ow,np.interp(C_,*zip(*base(x)['b']))-cl),ow)
      H_=[]   # one straight fall from the belt to the hem instead of following the seat
      for c_,z_ in zip(C_,need):
        while len(H_)>1 and (H_[-1][1]-H_[-2][1])*(c_-H_[-2][0])>=(z_-H_[-2][1])*(H_[-1][0]-H_[-2][0]):H_.pop()
        H_.append((c_,z_))
      dl=np.interp(q[:,1],C_,np.interp(C_,*zip(*H_))-ow);w_=np.clip((-.02-q[:,2])/.05,0,1)*np.sqrt(np.clip(1-(q[:,0]/np.interp(q[:,1],[.3,1.2],[.36,.2]))**4,0,1));V[:n_,2]=q[:,2]+dl*w_;print(s,p,'後ろへ',dl.min().round(3))
    cv=O.get(s,{}).get(p,{}).get('cover')
    if cv:   # the trunk lies outside the hunter's own body all around, so that nothing of it shows with other belts: margin, height up to which
      from scipy.interpolate import griddata
      B_=trimesh.load(f"../../img/3d/wardrobe/{dict(m='male',f='female')[x]}-near.glb",force='mesh',process=False).vertices+[-.004,.98,0];B_=B_[(abs(B_[:,0])<.22)&(B_[:,1]>.98)&(B_[:,1]<1.5)&(B_[:,2]<-.02)]
      gx=np.arange(-.2,.201,.01);gy=np.arange(1.0,1.48,.015);Z_=np.array([[(lambda q_:q_.min() if len(q_) else -.034)(B_[(abs(B_[:,0]-a)<.012)&(abs(B_[:,1]-b)<.014)][:,2]) for a in gx] for b in gy])
      n_=len(d[p+'_V']);q=V[:n_];t_=nd.map_coordinates(Z_,[(q[:,1]-gy[0])/.015,(q[:,0]-gx[0])/.01],order=1,mode='nearest')-cv[0]
      o_=np.array([q[(q[:,1]>b-.02)&(q[:,1]<b+.02)][:,2].min() if ((q[:,1]>b-.02)&(q[:,1]<b+.02)).any() else 0 for b in gy])
      # the whole back moves by what its outermost layer needs, smoothly
      G_=np.zeros(Z_.shape)
      for i,b in enumerate(gy):
        for k,a in enumerate(gx):
          q_=q[(abs(q[:,0]-a)<.012)&(abs(q[:,1]-b)<.014)&(q[:,2]<-.02)][:,2]
          if len(q_):G_[i,k]=max(0,q_.min()-(Z_[i,k]-cv[0]))
      G_=nd.gaussian_filter(nd.maximum_filter(G_,3),1.2);g_=nd.map_coordinates(G_,[(q[:,1]-gy[0])/.015,(q[:,0]-gx[0])/.01],order=1,mode='nearest')*np.clip((-.0-q[:,2])/.04,0,1)*np.clip((cv[1]-q[:,1])/.05,0,1)*np.clip((q[:,1]-1.2)/.06,0,1);V[:n_,2]=q[:,2]-g_;print(s,p,'覆う',g_.max().round(3))
    lw_=O.get(s,{}).get(p,{}).get('lower')
    if lw_:V[:,1]=np.where(V[:,1]<lw_[0],lw_[0]-(lw_[0]-V[:,1])*lw_[1],V[:,1])-lw_[2]
    xs_=O.get(s,{}).get(p,{}).get('narrow')
    if xs_:n_=len(d[p+'_V']);V[:n_,0]*=np.interp(V[:n_,1],*xs_)   # cape, collar and chest as wide as drawn: heights, factors
    pu=O.get(s,{}).get(p,{}).get('puff')
    if pu:   # a cape stands off the shoulder under it
      n_=len(d[p+'_V']);q=V[:n_];w=np.clip((abs(q[:,0])-.11)/.06,0,1)*np.clip((q[:,1]-1.36)/.08,0,1);g=q-np.stack([np.sign(q[:,0])*.13,0*w+1.44,0*w-.036],1);g/=np.linalg.norm(g,axis=1,keepdims=True)+1e-9;V[:n_]=q+g*(w*pu)[:,None]
    sp=O.get(s,{}).get(p,{}).get('split');own_=len(d[p+'_F'])
    if sp:   # a cape worn over the arms: its outer sides become the shoulder pieces, one skin with the middle
      m=V[F].mean(1);out=(abs(m[:,0])>.158)&(m[:,1]>sp)&(np.arange(len(F))<own_);parts=[(1,'plateL',F[out&(m[:,0]>0)]),(1,'plateR',F[out&(m[:,0]<0)]),(1,p,F[~out])]
    else:parts=[(q[0],q[1],F) for q in (((1,p+'L'),(-1,p+'R')) if p in('upperArm','arm','leg','plate') else ((1,p),))]
    N0=None
    if sp:
      _,iv=np.unique(np.round(V*20000),axis=0,return_inverse=True);iv=iv.ravel();fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);A=np.zeros((iv.max()+1,3));[np.add.at(A,iv[F[:,j]],fn) for j in range(3)];N0=(A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12))[iv]
    for side,n,F in parts:
      if sp:
        k=np.unique(F);r=np.zeros(len(V),int);r[k]=np.arange(len(k));sc.add_geometry(trimesh.Trimesh(V[k]+[.004,-.98,0],r[F],vertex_normals=N0[k],visual=trimesh.visual.TextureVisuals(uv=UV[k],material=M),process=False),geom_name=n,node_name=n);continue
    for side,n in () if sp else ((1,p+'L'),(-1,p+'R')) if p in('upperArm','arm','leg','plate') else ((1,p),):
      v=V*[side,1,1];f=F if side>0 else F[:,::-1];_,inv=np.unique(np.round(v*20000),axis=0,return_inverse=True);inv=inv.ravel()
      fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
      if side>0 and (fn*(v[f].mean(1)-v.mean(0))).sum()<0:f=f[:,::-1];fn=-fn;print('flip',n)
      A=np.zeros((inv.max()+1,3));[np.add.at(A,inv[f[:,j]],fn) for j in range(3)];N=(A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12))[inv]
      _,u,w=np.unique(np.column_stack([inv,np.round(UV*8192).astype(int)]),axis=0,return_index=True,return_inverse=True);v,N,f=v[u],N[u],w.ravel()[f]   # one vertex per place and uv
      sc.add_geometry(trimesh.Trimesh(v+[.004,-.98,0],f,vertex_normals=N,visual=trimesh.visual.TextureVisuals(uv=UV[u],material=M),process=False),geom_name=n,node_name=n)
  sc.export(f'{s}/near-{dict(m="male",f="female")[x]}.glb')
if __name__=='__main__':
  for s in sys.argv[1:]:
    for x in ('m' if s.endswith(('_m','_mc')) else 'f' if s.endswith('_fa') or s.endswith('_fb') else 'mf'):build(s,x)
