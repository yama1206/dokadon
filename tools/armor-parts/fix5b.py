import numpy as np
from fix5 import *
def nd_open(p):   # thin black outlines left alone by the wipe go too
  z=np.asarray(p).copy();m=nd.binary_opening(z.min(2)<238,iterations=5);m=nd.binary_dilation(m,iterations=5)&(z.min(2)<250);z[~m]=255;return Image.fromarray(z)
def bycentre(p):   # the piece that lies nearest to the middle of the panel
  z=np.asarray(p).copy();l,n=nd.label(nd.binary_dilation(z.min(2)<238,iterations=1));c=np.bincount(l.ravel());c[0]=0;best=min((i for i in range(1,n+1) if c[i]>.1*c.max()),key=lambda i:abs(np.where(l==i)[1].mean()-p.width/2));z[l!=best]=255;return Image.fromarray(z)
a=src('crystal_king_fb/arm');wipe(a,[(x/.599,(y-465)/.599) for x,y in((666,460),(641,560),(619,630),(605,700),(593,745),(579,800),(566,860),(545,930),(692,930),(692,460))]);join(*(bycentre(panel(a,i)) for i in range(3))).save('cut/crystal_king_fb/arm.png')
def silver(q):q=q.astype(int);return (q.min(2)>95)&(q.max(2)-q.min(2)<45)&(q.max(2)<235)
# body: everything from the belt down goes; the cape gets the navy of the gown again
a=src('crystal_king_fb/body');q=np.asarray(a).astype(float).copy();W=a.width//3;h=a.height
for i in range(3):
  p=q[:,W*i:W*i+W];s=silver(p);low=s.copy();low[:int(h*.80)]=False;ys=np.where(low.sum(1)>W*.07)[0];print('body belt',i,ys[:1],ys[-1:],h);p[ys[0]-5 if len(ys) else h:]=255
L=q.mean(2);dark=(q.max(2)<75)&(q[...,2]<L*1.5+12);k=dark;t=np.clip((L/45),0.35,1.8)[...,None];q[k]=(np.array([15,20,68.])*t)[k];save(Image.fromarray(q.clip(0,255).astype(np.uint8)),'crystal_king_fb/body')
a=src('crystal_king_fb/waist');q=np.asarray(a).copy();W=a.width//3;h=a.height
for i in range(3):
  p=q[:,W*i:W*i+W];s=silver(p);s[int(h*.45):]=False;s[:int(h*.18)]=False;ys=np.where(s.sum(1)>W*.10)[0];y=ys[0];print('waist belt',i,y,ys[-1]);m=np.where((p.min(2)<238))
  # per column: the top of the silver belt
  for x in range(W):
    c=np.where(s[:,x])[0];c=c[(c>y-26)&(c<ys[-1]+10)]
    p[:max(c[0]-3,0) if len(c) else y+8,x]=255
  p[:y-14]=255
  if i==0:
    st=np.where(s[y+22:int(h*.95),:].sum(0)>0)[0]
    cx=round(W*(921.5-800)/230);print('middle line',cx)
    for yy in range(y+24,h):
      if p[yy,cx-9].min()<238 and p[yy,cx+9].min()<238:
        t=np.linspace(0,1,19)[:,None];p[yy,cx-9:cx+10]=p[yy,cx-9]*(1-t)+p[yy,cx+9]*t
save(Image.fromarray(q),'crystal_king_fb/waist')

def crown(k,fc,bc,z=.86):
  a=Image.open(f'cut/{k}/head.png').convert('RGB') if not Path(f'old/{k}_head_3.png').exists() else Image.open(f'old/{k}_head_3.png').convert('RGB');a.save(f'old/{k}_head_3.png');W=512;H=a.height
  r=a.crop((fc,0,fc+290,H));f=Image.new('RGB',(580,H),'white');f.paste(r,(290,0));f.paste(ImageOps.mirror(r),(0,0))
  l=a.crop((bc-290,0,bc,H));b=Image.new('RGB',(580,H),'white');b.paste(l,(0,0));b.paste(ImageOps.mirror(l),(290,0));sd=a.crop((520,0,1010,H))
  def small(p):q=biggest(p);q=q.resize((int(q.width*z),int(q.height*z)),Image.LANCZOS);o=Image.new('RGB',(W,H),'white');o.paste(q,((W-q.width)//2,(H-q.height)//2));return o
  join(small(f),small(sd),small(b)).save(f'cut/{k}/head.png')
crown('centipede_mc',201,1356);crown('crystal_king_fb',180,1343)
import shutil
cp=lambda k:Image.open(f'cut/{k}.png').convert('RGB')
a=v1('centipede_mc/plate');q=np.asarray(a).astype(int).copy();W=a.width//3;pu=(q[...,2]>q[...,1]+18)&(q[...,2]>q[...,0]*.9);pu[:,W:]=False;q[nd.binary_dilation(nd.binary_opening(pu,iterations=2),iterations=6)]=255
f=biggest(nd_open(panel(Image.fromarray(q.astype(np.uint8)),0)));join(f,biggest(panel(a,1)),ImageOps.mirror(f)).save('cut/centipede_mc/plate.png')
for k,o in(('centipede_mc/leg','centipede_mc/leg'),('crystal_king_fbL/leg','crystal_king_fb/leg')):
  u,w=v1(k),src(k);join(*(biggest(p) for p in(panel(u,0),panel(w,1),panel(u,2)))).save(f'cut/{o}.png')
