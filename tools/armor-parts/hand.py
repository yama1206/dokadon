"""hand.py : parts that are cleaner computed than generated: the circlet (scorpion_fb/head) and plain sleeve tubes, with matching front/left/back views"""
import json,numpy as np,trimesh
from pathlib import Path
from PIL import Image
S=1024
def views(d,V,F,C):
  """flat-shaded pictures of the coloured mesh in the layout prep.py makes (900 px high, centred)"""
  d=Path(d);d.mkdir(parents=True,exist_ok=True);lo,hi=V.min(0),V.max(0);c=(lo+hi)/2;ext=hi-lo;k=min(900/ext[1],960/max(ext[0],ext[2]))
  r=np.random.default_rng(0);T=V[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-12;f=r.choice(len(F),6000000,p=A/A.sum());t=r.random((len(f),2));t[t.sum(1)>1]=1-t[t.sum(1)>1]
  P=T[f,0]+(T[f,1]-T[f,0])*t[:,:1]+(T[f,2]-T[f,0])*t[:,1:]-c
  for v,hx,dd in(('front',(1,0,0),(0,0,1)),('left',(0,0,-1),(1,0,0)),('back',(-1,0,0),(0,0,-1))):
    x=np.rint(P@np.array(hx)*k+S/2).astype(int).clip(0,S-1);y=np.rint(-P[:,1]*k+S/2).astype(int).clip(0,S-1);z=P@np.array(dd,float);o=np.argsort(z);sh=.78+.22*np.clip(n[f]@np.array(dd)*.6+n[f][:,1]*.6,-.6,1)
    im=np.full((S,S,3),230,float);m=np.zeros((S,S),bool);im[y[o],x[o]]=(C[f]*sh[:,None])[o];m[y[o],x[o]]=True
    from scipy import ndimage as nd
    m=nd.binary_closing(m,iterations=2);hole=m&(im==230).all(2);im[hole]=im[tuple(nd.distance_transform_edt((im==230).all(2),return_distances=False,return_indices=True))][hole]
    for e in('','_hi'):Image.fromarray(im.clip(0,255).astype(np.uint8)).save(d/f'{v}{e}.png')
    Image.fromarray((m*255).astype(np.uint8)).save(d/f'{v}_m.png')
def join(L):
  V=[];F=[];C=[];n=0
  for v,f,c in L:V.append(v);F.append(np.asarray(f)+n);C.append(np.broadcast_to(np.asarray(c,float),(len(f),3)));n+=len(v)
  return np.concatenate(V),np.concatenate(F),np.concatenate(C)
def gem(c,n,w,h,t,col):
  """lozenge with facets: centre c, outward direction n (horizontal), half sizes"""
  n=np.array(n,float);n/=np.linalg.norm(n);u=np.cross([0,1,0],n);y=np.array([0,1,0.]);a=np.arange(8)*np.pi/4;R=np.where(np.arange(8)%2,.62,1)
  o=[c+u*w*np.cos(q)*r+y*h*np.sin(q)*r for q,r in zip(a,R)];i=[c+u*w*.5*np.cos(q)*r+y*h*.5*np.sin(q)*r+n*t for q,r in zip(a,R)];b=[c-n*t*.5];V=np.array(o+i+[c+n*t*1.05]+b);F=[];C=[]
  col=np.array(col,float)
  for k in range(8):
    j=(k+1)%8;s=.75+.45*(np.sin(a[k]+.4)>0)
    F+=[[k,j,8+j],[k,8+j,8+k],[8+k,8+j,16],[j,k,17]];C+=[col*s,col*s,col*(1.35 if k in(1,2) else 1),col*.6]
  return V,F,np.array(C)
def circlet(set_,veil=None):
  """veil: colour of a gauze hanging from the back half of a plain golden band with one pale gem"""
  G=(232,186,84);D=(30,22,20);R=(196,24,22);O=(236,96,28);th=np.linspace(0,2*np.pi,145);a=np.degrees(np.minimum(th,2*np.pi-th))
  rb=np.interp(a,[0,30,60,90,120,150,180],[.1275,.123,.1155,.112,.1205,.1275,.1315]);from scipy import ndimage as nd
  rb=np.append(nd.gaussian_filter1d(rb[:-1],3,mode='wrap'),0);rb[-1]=rb[0]
  yc=1.846+.012*np.cos(th);hh=.0125+.004*np.exp(-(a/22)**2);L=[]
  # profile across the band: inside bottom -> outside bottom rim -> panel -> rim -> inside top
  prof=[(-1,-.004),(-1,.0045),(-.62,.0055),(-.55,.0032),(.55,.0032),(.62,.0055),(1,.0045),(1,-.004)];n=len(prof);V=[]
  for q,r,y,h in zip(th,rb,yc,hh):
    for s,t in prof:rr=r+t+.002-(s+1)*.004;V.append([rr*np.sin(q),y+s*h,-.024+rr*np.cos(q)])
  F=[];C=[]
  for i in range(144):
    for j in range(n):
      p,q=n*i+j,n*i+(j+1)%n;F+=[[p,p+n,q],[q,p+n,q+n]];C+=[D if j==3 and a[i]<75 and veil is None else G]*2
  L.append((np.array(V),F,np.array(C)))
  def at(deg,dr=0,dy=0):q=np.radians(deg);r=np.interp(q%(2*np.pi),th,rb)+dr;return np.array([r*np.sin(q),1.846+.012*np.cos(q)+dy,-.024+r*np.cos(q)]),(np.sin(q),0,np.cos(q))
  if veil is None:
    c,m=at(0,.004);L+=[gem(c,m,.0135,.024,.004,G),gem(c+np.array([0,0,.003]),m,.0095,.0185,.007,R)]
    c,m=at(0,.0065,-.036);L+=[gem(c,m,.0095,.0165,.003,G),gem(c+np.array([0,0,.002]),m,.007,.013,.006,R)]
    for g in(17,31,45,59):
      for s in(1,-1):c,m=at(s*g,.003);L.append(gem(c,m,.0052,.0052,.004,R if g%4==1 else O))
  else:
    c,m=at(0,.004);L+=[gem(c,m,.0125,.024,.004,G),gem(c+np.array([0,0,.003]),m,.0085,.0175,.006,(150,226,222))]
    q=np.radians(np.linspace(72,288,109));t=np.linspace(0,1,41);dq=abs(q-np.pi);V=[];F=[];C=[]
    low=1.345+.075*np.clip(dq/.62,0,1)+.17*np.clip((dq-.62)/1.26,0,1)**.8   # pointed in the back, shorter at the sides
    for tt in t:
      r=np.interp(q,th,rb)-.001+.0465*tt**.75+.0045*np.minimum(tt*3,1)*np.cos(q*21);y0=1.84+.012*np.cos(q)
      V+=list(np.stack([r*np.sin(q)*(1-.36*tt**.8),y0+(low-y0)*tt,-.024+r*np.cos(q)-.03*tt],1))
    for k in range(40):
      for x in range(108):
        p=109*k+x;F+=[[p,p+109,p+1],[p+1,p+109,p+110]];f=1+.09*np.cos(q[x]*21);C+=[np.array(veil,float)*f*(.8 if x in(0,107) or k==39 else 1)]*2
    L.append((np.array(V),F,np.array(C)))
  V,F,C=join(L);t=trimesh.Trimesh(V,F,process=False);d=f'{set_}/head';views(d,V,F,C);t.export(d+'/raw.glb');H=np.ptp(V[:,1]);cc=(V.min(0)+V.max(0))/2
  fj=json.load(open('fit.json'));fj.setdefault(set_,{})['head']=dict(h=round(float(H/.97),4),y=round(float(cc[1]),4),z=round(float(cc[2]),4));json.dump(fj,open('fit.json','w'));print(set_,'circlet',len(F),fj[set_]['head'])
def tube(set_,col,bands,art=True):
  y=np.linspace(-1,1,49);a=np.linspace(0,2*np.pi,41);V=np.array([[r*np.cos(b),h,r*np.sin(b)] for h,r in((h,.27-.03*(1-h)/2) for h in y) for b in a]);F=[];C=[]
  for i in range(48):
    t=(1-(y[i]+y[i+1])/2)/2;c=np.array(col,float)*(1+.12*np.sin(t*23))
    for t0,w,q in bands:
      if abs(t-t0)<w:c=np.array(q,float)
    for j in range(40):p=41*i+j;F+=[[p,p+41,p+1],[p+1,p+41,p+42]];C+=[c,c]
  d=Path(set_)/'upperArm';d.mkdir(parents=True,exist_ok=True)
  if art:views(d,V,np.array(F),np.array(C))
  trimesh.Trimesh(V,F,process=False).export(d/'raw.glb')
if __name__=='__main__':
  circlet('scorpion_fb');circlet('sidewinder_fa',(214,212,190));tube('scorpion_fb',(0,0,0),[],art=False);tube('scorpion_m',(26,25,27),[(.42,.02,(214,170,96)),(.6,.02,(214,170,96)),(.78,.02,(214,170,96))])
