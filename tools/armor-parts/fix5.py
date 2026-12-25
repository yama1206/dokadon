"""fix5.py : hand-measured clean-up of the hunting ground 5 pictures (reads old/ and cut/ once, keeps the inputs in old/*_2.png)"""
import numpy as np,shutil
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps
from scipy import ndimage as nd
def src(k):   # the picture before this script
  o=Path('old/'+k.replace('/','_')+'_2.png')
  if not o.exists():shutil.copy(f'cut/{k}.png',o)
  return Image.open(o).convert('RGB')
v1=lambda k:Image.open('old/'+k.replace('/','_')+'_1.png').convert('RGB')
def wipe(im,*P):d=ImageDraw.Draw(im);[d.polygon(p,fill='white') if len(p)>2 else d.rectangle(p,fill='white') for p in P];return im
box=lambda x0,y0,x1,y1:[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def paint(im,mask,c):a=np.asarray(im).copy();a[mask(a)]=c;return Image.fromarray(a)
def biggest(p):
  z=np.asarray(p).copy();l,n=nd.label(nd.binary_dilation(z.min(2)<238,iterations=1));c=np.bincount(l.ravel());c[0]=0;z[l!=c.argmax()]=255;return Image.fromarray(z)
def save(im,k):W=im.width//3;join(*(biggest(panel(im,i)) for i in range(3))).save(f'cut/{k}.png')
def panel(im,i):W=im.width//3;return im.crop((W*i,0,W*i+W,im.height))
def join(*P):o=Image.new('RGB',(sum(p.width for p in P),P[0].height),'white');x=0;[(o.paste(p,(sum(q.width for q in P[:i]),0))) for i,p in enumerate(P)];return o
def centre(p,W):   # ink in the middle of a panel W wide
  m=np.asarray(p).min(2)<244;x=np.where(m.any(0))[0];q=p.crop((x[0],0,x[-1]+1,p.height));o=Image.new('RGB',(W,p.height),'white');o.paste(q,((W-q.width)//2,0));return o
if __name__=='__main__':
  # goggles: whole again by mirroring, no ear and brow
  a=src('mole_m/head');W=a.width//3;f,s,b=(biggest(panel(a,i)) for i in range(3))
  g=np.asarray(f).min(2)<244;c=175;r=f.crop((c,0,W,f.height));f2=Image.new('RGB',(2*r.width,f.height),'white');f2.paste(r,(r.width,0));f2.paste(ImageOps.mirror(r),(0,0))
  l,n=nd.label(nd.binary_dilation(np.asarray(s).min(2)<244,iterations=2));z=np.bincount(l.ravel());z[0]=0;q=np.asarray(s).copy();q[l!=z.argmax()]=255;s=Image.fromarray(q)
  c=205+0;r=b.crop((0,0,b.width*2//3,b.height));m=np.where((np.asarray(b).min(2)<244).any(0))[0][0];mid=m+(np.where((np.asarray(f2).min(2)<244).any(0))[0].ptp() if False else (np.where((np.asarray(f2).min(2)<244).any(0))[0][-1]-np.where((np.asarray(f2).min(2)<244).any(0))[0][0]))//2
  r=b.crop((0,0,mid,b.height));b2=Image.new('RGB',(2*mid,b.height),'white');b2.paste(r,(0,0));b2.paste(ImageOps.mirror(r),(mid,0));save(join(*(centre(p,W) for p in(f2,s,b2))),'mole_m/head')
  a=src('mole_m/leg');W=a.width//3;f,s,b=(panel(a,i) for i in range(3));k=lambda p:np.where((np.asarray(p)[int(p.height*.6):].min(2)<244).any(0))[0]
  xf=(k(f)[0]+k(f)[-1])//2;xb=(k(b)[0]+k(b)[-1])//2;save(join(centre(f.crop((xf,0,W,f.height)),W),centre(s,W),centre(b.crop((0,0,xb,b.height)),W)),'mole_m/leg')
  a=v1('mole_m/plate');wipe(a,box(0,330,58,500),[(0,300),(60,330),(118,330),(125,395),(105,440),(60,460),(0,480)],box(395,320,452,440),[(1050,395),(1090,385),(1152,560),(1090,560),(1040,440)]);save(a,'mole_m/plate')
  # fur cape: first version, brown cloth turned to black velvet, sleeve stumps gone
  a=v1('mole_fa/body');br=lambda q:(q[...,0]>40)&(q[...,0]<90)&(q[...,0].astype(int)-q[...,2]>12)&(q[...,1]<70)
  m=nd.binary_dilation(br(np.asarray(a)),iterations=3);q=np.asarray(a).copy();y,x=np.mgrid[:q.shape[0],:q.shape[1]];st=m&(((x<125)|((x>340)&(x<520)))|((x>1080)&(x<1205))|(x>1430))&(y>300);bk=m&~st;q[st]=255;q[bk]=(q[bk]*.0+np.array([24,12,34])).astype(np.uint8);save(Image.fromarray(q),'mole_fa/body')
  a=src('centipede_fb/body');q=np.asarray(a).copy().astype(int);sk=(q[...,0]>190)&(q[...,1]>140)&(q[...,0]-q[...,2]>25)&(q[...,2]>110);y,x=np.mgrid[:q.shape[0],:q.shape[1]];sk&=((y<48)&(x>165)&(x<262))|((x>690)&(x<880)&(y<62)&(x<700+0*y+180-y*1.6))|(((x-855)/90.)**2+((y-192)/104.)**2<1);sk=nd.binary_dilation(sk,iterations=3);arm=sk&(x>700)&(x<960)&(y>85);top=sk&~arm;q[arm]=(52,10,78);q[top]=255
  a=Image.fromarray(q.astype(np.uint8));wipe(a,box(680,0,772,60));save(a,'centipede_fb/body')
  a=v1('centipede_fb/plate');q=np.asarray(a).astype(int);o=(q[...,0]>185)&(q[...,1]<150)&(q[...,2]<40);o=nd.binary_dilation(nd.binary_opening(o,iterations=2),iterations=9);y,x=np.mgrid[:q.shape[0],:q.shape[1]];o&=(y>330);q[o]=255;a=Image.fromarray(q.astype(np.uint8));p=[]
  for i in range(3):
    z=np.asarray(panel(a,i)).copy();l,n=nd.label(z.min(2)<244);c=np.bincount(l.ravel());c[0]=0;z[nd.binary_dilation((l!=c.argmax())&(l>0),iterations=2)]=255;p.append(Image.fromarray(z))
  save(join(*p),'centipede_fb/plate')
  a=src('centipede_m/body');wipe(a,[(148,0),(332,0),(318,26),(264,60),(204,60),(165,28)],box(1230,0,1390,42),box(780,0,850,40));save(a,'centipede_m/body')
  a=src('crystal_king_m/body');wipe(a,box(690,0,830,38),box(1200,0,1405,34));save(a,'crystal_king_m/body')
  a=src('crystal_king_m/waist');wipe(a,box(0,0,a.width,176));save(a,'crystal_king_m/waist')
  # sleeves of the crystal queen: the side view serves for all sides
  a=src('crystal_king_fa/upperArm');s=panel(a,1);H=s.height;wipe(s,box(0,int(H*.735),s.width,H));s=np.asarray(s).copy();sk=(s[...,0]>200)&(s[...,0].astype(int)-s[...,2]>18);sk=nd.binary_dilation(sk,iterations=3);s[sk]=(214,216,226);s=centre(Image.fromarray(s),384);save(join(s,s,s),'crystal_king_fa/upperArm')
  a=src('crystal_king_fa/arm');f,s=panel(a,0),panel(a,1);wipe(s,box(0,0,s.width,48));f=centre(f,384);s=centre(s,384);save(join(f,s,ImageOps.mirror(f)),'crystal_king_fa/arm')
  a=src('crystal_king_fa/leg');c=Image.open('cut/centipede_fb/leg.png').convert('RGB');P=[]
  for i,cy,ny in ((0,548,655),(2,585,632)):
    l=biggest(panel(c,i)).crop((0,0,384,cy));q=np.asarray(l.resize((384,ny),Image.LANCZOS)).astype(float);m=q.min(2)<200;g=q.mean(2);q=np.where(m[...,None],np.stack([14+g*.55,20+g*.75,54+g*1.0],2),255).clip(0,255).astype(np.uint8)
    n=np.asarray(panel(a,i)).copy();foot=np.full((768,384,3),255,np.uint8);foot[ny:]=n[ny:];r=n.min(2)[ny+2]<200;xs=np.where(r)[0];x0=(xs[0]+xs[-1])//2 if len(xs) else 192
    f=np.where(m[-3])[0];x1=(f[0]+f[-1])//2;o=np.full((768,384,3),255,np.uint8);o[:ny]=q;o[ny:]=np.roll(foot[ny:],x1-x0,1);print(i,len(xs),f[-1]-f[0]);P.append(Image.fromarray(o))
  save(join(P[0],panel(a,1),P[1]),'crystal_king_fa/leg')
  K='mole_m/head mole_m/leg mole_m/plate mole_fa/body centipede_fb/body centipede_fb/plate centipede_m/body crystal_king_m/body crystal_king_m/waist crystal_king_fa/upperArm crystal_king_fa/arm crystal_king_fa/leg'.split()
  o=Image.new('RGB',(4*620,3*420),(60,66,76))
  for i,k in enumerate(K):b=Image.open(f'cut/{k}.png').convert('RGB');b.thumbnail((612,412));o.paste(b,(620*(i%4),420*(i//4)))
  o.save('fx5.png')
