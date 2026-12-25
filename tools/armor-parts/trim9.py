"""trim9.py : cleans four cut pictures of the sand snake set by hand-read outlines (originals kept in old/)"""
import numpy as np,shutil
from PIL import Image,ImageDraw
from scipy import ndimage as nd
W=384
def keep(im,poly):
  m=Image.new('L',im.size);d=ImageDraw.Draw(m);[d.polygon(p,fill=255) for p in poly];return Image.composite(im,Image.new('RGB',im.size,'white'),m)
for n in('sidewinder_fa/plate','sidewinder_fa/leg','sidewinder_fa/body','sidewinder_m/head'):shutil.copy(f'cut/{n}.png','old/'+n.replace('/','_')+'_2.png')
a=Image.open('old/sidewinder_fa_plate_2.png').convert('RGB');a.paste(Image.open('old/sidewinder_fa_plate_1.png').convert('RGB').crop((W,0,2*W,768)),(W,0))
f=[(52,198),(85,200),(150,212),(222,240),(268,300),(304,468),(268,470),(168,430),(92,350),(70,295),(58,250)]
s=[(587,234),(527,252),(488,295),(471,344),(486,410),(530,458),(590,486),(650,458),(692,410),(706,344),(690,295),(652,252)]
keep(a,[f,s,[(1134-x,y) for x,y in f]]).save('cut/sidewinder_fa/plate.png')
l=Image.open('old/sidewinder_fa_leg_2.png').convert('RGB');d=ImageDraw.Draw(l)
d.rectangle((0,0,1152,170),fill='white');d.rectangle((0,0,170,768),fill='white');d.rectangle((968,0,1152,768),fill='white');d.polygon([(470,670),(588,640),(597,688),(500,734),(470,738)],fill='white')
o=Image.new('RGB',l.size,'white')
for i,cx in enumerate((238,592,912)):   # one leg in the middle of each panel
  p=l.crop((cx-110,0,cx+110,768));o.paste(p,(W*i+82,0))
o.save('cut/sidewinder_fa/leg.png')
b=np.asarray(Image.open('old/sidewinder_fa_body_2.png').convert('RGB')).copy();y=(b[...,0]>215)&(b[...,1]>200)&(b[...,2]<150);y=nd.binary_dilation(y,iterations=2)&(b.min(2)<235);b[y]=(46,32,30);Image.fromarray(b).save('cut/sidewinder_fa/body.png')
h=np.asarray(Image.open('old/sidewinder_m_head_2.png').convert('RGB')).copy();V=h.shape[1]//3
for i in range(3):
  q=h[:,V*i:V*i+V];g,_=nd.label(nd.binary_dilation(q.min(2)<244,iterations=1));c=np.bincount(g.ravel());c[0]=0;q[g!=c.argmax()]=255
h=Image.fromarray(h);d=ImageDraw.Draw(h);[d.polygon(p,fill='white') for p in ([(680,207),(765,231),(765,410),(680,410)],[(1180,228),(1251,236),(1251,385),(1180,385)],[(1396,236),(1460,222),(1460,425),(1408,425)])];h.save('cut/sidewinder_m/head.png')
import piece
for k in('sidewinder_m','sidewinder_fa'):piece.board(k)
r=Image.new('RGB',(2304,1300),(60,66,76))
for i,(n,x,y) in enumerate((('sidewinder_fa/plate',0,0),('sidewinder_fa/leg',1152,0),('sidewinder_fa/body',0,780),('sidewinder_m/head',1152,780))):q=Image.open(f'cut/{n}.png');q.thumbnail((1140,768));r.paste(q,(x,y))
r.save('../log/b.png')
# the cloth tail behind the open face also belongs into the front view
h=np.asarray(Image.open('cut/sidewinder_m/head.png').convert('RGB')).astype(int);F,Bk=h[:,:512].copy(),h[:,1024:][:,::-1];fm,bm=F.min(2)<244,Bk.min(2)<244
fy,fx=np.where(fm);by,bx=np.where(bm&(np.arange(512)[:,None]<200));dy=fy.min()-by.min();dx=(fx.min()+fx.max()-bx.min()-bx.max())//2
R=np.roll(Bk,(dy,dx),(0,1));t=np.roll(bm,(dy,dx),(0,1))&~nd.binary_dilation(fm,iterations=1)&(np.arange(512)[:,None]>195);F[t]=(R[t]*.7).astype(int);h[:,:512]=F;Image.fromarray(h.astype(np.uint8)).save('cut/sidewinder_m/head.png')
