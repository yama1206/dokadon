"""pins.py : hair ornaments and crowns that are computed: hairpins (centipede_fb, crimson_serpent_fa, yomi_samurai_fb), tiara (crystal_king_fa), snowflake (frost_wyvern_fb)"""
import sys,json,numpy as np,trimesh
from hand import views,join,gem
G=(232,186,84)
def rod(a,b,r0,r1,col,n=10):
  a,b=np.array(a,float),np.array(b,float);d=b-a;d/=np.linalg.norm(d);u=np.cross(d,[0,0,1.]);u/=np.linalg.norm(u);w=np.cross(d,u);q=np.arange(n)*2*np.pi/n
  V=[a+(u*np.cos(t)+w*np.sin(t))*r0 for t in q]+[b+(u*np.cos(t)+w*np.sin(t))*r1 for t in q]+[a,b];F=[]
  for i in range(n):j=(i+1)%n;F+=[[i,j,n+i],[j,n+j,n+i],[i,2*n,j],[n+j,2*n+1,n+i]]
  return np.array(V),F,np.broadcast_to(np.array(col,float),(len(F),3))
def ball(c,r,col,s=(1,1,1)):
  m=trimesh.creation.icosphere(2,1.0);return m.vertices*r*np.array(s)+c,m.faces,np.broadcast_to(np.array(col,float),(len(m.faces),3))
def crystal(c,h,w,col,lean=(0,0,0)):
  """upright six-sided crystal standing on c"""
  c=np.array(c,float);l=np.array([lean[0],1,lean[2]],float);l/=np.linalg.norm(l);u=np.cross(l,[0,0,1.]);u/=np.linalg.norm(u);v=np.cross(l,u);V=[c-l*h*.1]+[c+l*h*.38+(u*np.cos(t)+v*np.sin(t))*w for t in np.arange(6)*np.pi/3]+[c+l*h];F=[];C=[]
  for i in range(6):j=(i+1)%6;s=(.75,1.15,.9,1.3,.8,1.05)[i];F+=[[0,1+j,1+i],[7,1+i,1+j]];C+=[np.array(col,float)*s*1.0,np.array(col,float)*s*1.25]
  return np.array(V),F,np.array(C).clip(0,255)
def out(s,L):
  V,F,C=join(L);d=f'{s}/head';views(d,V,F,C);trimesh.Trimesh(V,F,process=False).export(d+'/raw.glb');c=(V.min(0)+V.max(0))/2;j=json.load(open('fit.json'));j.setdefault(s,{})['head']=dict(h=round(float(np.ptp(V[:,1])/.97),4),y=round(float(c[1]),4),z=round(float(c[2]),4));json.dump(j,open('fit.json','w'));print(s,len(F),j[s]['head'])
def hairpins(s,ends,drop=None):
  L=[]
  for g in(1,-1):
    for a in(20,0,-20):   # three long pins on each side, a little behind the ears
      t=np.radians(a);p=np.array([g*.085,1.835+.028*np.sin(t),-.055]);q=p+np.array([g*.125*np.cos(t),.125*np.sin(t),-.012]);L+=[rod(p,q,.0026,.0038,G),ball(q,.0075,ends)]
    if drop is not None:   # earrings
      c=np.array([g*.098,1.655,-.018]);L+=[rod(c+[0,.03,0],c+[0,.018,0],.0016,.0016,G),crystal(c-[0,.032,0],.05,.0085,drop)]
  return L
def flowers(L,col,mid):
  for g in(1,-1):
    c=np.array([g*.121,1.842,.0]);n=np.array([g,0,.25]);n/=np.linalg.norm(n);u=np.cross([0,1,0],n);y=np.array([0,1.,0])
    for k in range(5):t=k*2*np.pi/5+.3;p=c+(u*np.cos(t)+y*np.sin(t))*.017;m=ball(np.zeros(3),1,col);V=m[0]@np.stack([u*.0145,y*.0145,n*.0055]);L.append((V+p,m[1],m[2]*(1+.12*(k%2))))
    L.append(ball(c+n*.006,.0065,mid))
  return L
def ring(yf,yb,h,col,k=0.):
  th=np.linspace(0,2*np.pi,145);a=np.degrees(np.minimum(th,2*np.pi-th));r=np.interp(a,[0,30,60,90,120,150,180],[.1275,.123,.1155,.112,.1205,.1275,.1315])+k;from scipy import ndimage as nd
  r=np.append(nd.gaussian_filter1d(r[:-1],3,mode='wrap'),0);r[-1]=r[0];y=(yf+yb)/2+(yf-yb)/2*np.cos(th);V=[];F=[]
  for q,R,Y in zip(th,r,y):
    for s,t in((-1,-.004),(-1,.004),(0,.0065),(1,.004),(1,-.004)):V.append([(R+t)*np.sin(q),Y+s*h,-.024+(R+t)*np.cos(q)])
  for i in range(144):
    for j in range(5):p,w=5*i+j,5*i+(j+1)%5;F+=[[p,p+5,w],[w,p+5,w+5]]
  at=lambda g:(lambda q:np.array([np.interp(q%(2*np.pi),th,r)*np.sin(q),np.interp(q%(2*np.pi),th,y),-.024+np.interp(q%(2*np.pi),th,r)*np.cos(q)]))(np.radians(g))
  return (np.array(V),F,np.broadcast_to(np.array(col,float),(len(F),3))),at
def tiara(s,sil,cr,big):
  b,at=ring(1.872,1.852,.0065,sil);L=[b]
  for g,h in big:
    for t in((g,-g) if g else (0,)):p=at(t);q=np.radians(t);L.append(crystal(p+[0,.004,0],h,h*.17+.003,cr,(.22*np.sin(q),0,.16*np.cos(q))))
  for t in(12,-12,32,-32,54,-54):p=at(t);q=np.radians(t);L.append(gem(p,(np.sin(q),0,np.cos(q)),.0062,.0075,.009,cr))
  return L
def snow(col,lite):
  c=np.array([-.082,1.872,.082]);n=np.array([-.5,.18,.75]);n/=np.linalg.norm(n);u=np.cross([0,1,0],n);u/=np.linalg.norm(u);v=np.cross(n,u);L=[ball(c,.011,lite,(1,1,1))]
  for k in range(6):
    t=k*np.pi/3+np.pi/6;d=u*np.cos(t)+v*np.sin(t);L.append(rod(c,c+d*.062,.0042,.0026,col))
    for f,l in((.028,.018),(.045,.013)):
      for g in(1,-1):e=u*np.cos(t+g*np.pi/3.2)+v*np.sin(t+g*np.pi/3.2);L.append(rod(c+d*f,c+d*f+e*l,.003,.0018,lite))
  return L
if __name__=='__main__':
  A=dict(centipede_fb=lambda:hairpins('centipede_fb',(240,150,40),(60,190,220)),crystal_king_fa=lambda:tiara('crystal_king_fa',(200,206,216),(96,222,214),((0,.115),(22,.07),(44,.055),(66,.05),(90,.045),(118,.038),(150,.034))),
   crimson_serpent_fa=lambda:flowers(hairpins('crimson_serpent_fa',(240,196,90)),(205,24,30),(250,214,120)),yomi_samurai_fb=lambda:hairpins('yomi_samurai_fb',(250,214,120)),frost_wyvern_fb=lambda:snow((86,176,226),(190,232,250)))
  for s in sys.argv[1:]:out(s,A[s]())
