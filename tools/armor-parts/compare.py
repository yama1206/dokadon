"""compare.py OUT.png : the adopted drawing beside the model at the same height, with lines at the drawing's bust and belt"""
import sys,numpy as np
from PIL import Image,ImageDraw,ImageFont
S=Image.open('f1.png');h=S.height//2;H=1000;f=ImageFont.truetype('C:/Windows/Fonts/meiryob.ttc',30)
def norm(im,top,bot,cx,W=470):s=H/(bot-top);q=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS);return q.crop((int(cx*s)-W//2,int(top*s)-40,int(cx*s)+W//2,int(top*s)+H+40))
R=[('砂蠍 女','../art9/view3/scorpion_fb.png',(55,1204,320),(83,1210,930),365,500,0),('巨象 女','../art9/view3/mammoth_fa.png',(66,1197,327),(83,1207,940),400,488,1),('砂蛇 女','../art9/tpose/sidewinder_fa.png',(66,1202,632),(84,1201,1560),375,540,2)]
o=Image.new('RGB',(470*4+60,1130*3),(24,24,30));d=ImageDraw.Draw(o)
for r,(t,a,F,D,bust,belt,i) in enumerate(R):
  A=Image.open(a).convert('RGB');M=S.crop((1440*(i%2),h*(i//2),1440*(i%2)+1440,h*(i//2)+h));y=1130*r
  k=2880/2576;T=[(95,540),(95,540),(95,540)][i];tb=[v*k for v in T]
  for n,(im,q) in enumerate(((A,F),(M,(tb[0],tb[1],240)),(A,D),(M,(tb[0],tb[1],725)))):o.paste(norm(im,*q),(485*n,y+50))
  for v in(bust,belt):Y=y+90+int((v-D[0])/(D[1]-D[0])*H);d.line((0,Y,o.width,Y),fill=(255,60,60),width=2)
  for n,l in enumerate(('絵','3D','絵','3D')):d.text((485*n+10,y+4),f'{t} {l}',font=f,fill='white')
o.save(sys.argv[1])
