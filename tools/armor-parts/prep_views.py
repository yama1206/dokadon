"""prep7.py SET=KEY ... : art9/cut/KEY/PART.png (front|side|back on white) -> SET/PART/front|left|back.png + _m.png as prep.py does"""
import sys,json,numpy as np
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
import prep
def crop(s,p,v):
  a=np.asarray(Image.open(f'../art9/cut/{s}/{p}.png').convert('RGB'));W=a.shape[1]//3;i=('front','side','back').index(v);a=a[:,W*i:W*i+W]
  w=a.min(2)>244;q=np.pad(w,1,constant_values=True);l,_=nd.label(q);bg=(l==l[0,0])[1:-1,1:-1];bg|=nd.binary_dilation(nd.binary_opening(w,iterations=4),iterations=4)&(a.min(2)>150) if p=='head' else False;m=nd.binary_opening(~bg,iterations=1)
  l,k=nd.label(m,np.ones((3,3)));c=np.bincount(l.ravel());c[0]=0;m=np.isin(l,np.where(c>.06*c.max())[0]);o=np.dstack([a,(m*255).astype(np.uint8)]);y,x=np.where(m)
  return Image.fromarray(o[y.min():y.max()+1,x.min():x.max()+1])
prep.crop=crop;prep.PARTS=list(prep.PARTS)
src=open('prep.py',encoding='utf8').read().split("if __name__=='__main__':")[1];src='\n'.join(l[2:] for l in src.splitlines())
g=vars(prep);exec(src.replace("if p=='upperArm':V['back']=V['back'].transpose(0)","").replace("if p in('arm','upperArm')","if p=='arm'").replace("for p in PARTS:","for p in [q for q in PARTS+['plate'] if Path(f'../art9/cut/{s}/{q}.png').exists()]:").replace("230*6","230*7"),g)
