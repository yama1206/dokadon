"""part sheets -> NAME/PART/front|left|back.png (1024 square, grey 230, same height in every view) + ink masks. Side views look to the left."""
import sys,json,numpy as np
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
B=json.load(open('boxes.json'));H=1024;PARTS=dict(head='head',body='body',upperArm='upperArmL',arm='armL',waist='waist',leg='legL')
def crop(s,p,v):
  spec=B[s]['parts'][PARTS[p]];f=f'src/{s}_alpha.png' if s=='frost_wyvern' else 'src/'+Path(spec['front']).name
  im=np.asarray(Image.open(f).convert('RGBA'));h,w=im.shape[:2];x0,y0,x1,y1=spec[v+'Box'];pad=3
  a=im[max(0,int(y0*h)-pad):int(y1*h)+pad,max(0,int(x0*w)-pad):int(x1*w)+pad].copy();m=a[...,3]>110
  l,k=nd.label(m,np.ones((3,3)));c=np.bincount(l.ravel());c[0]=0;m=np.isin(l,np.where(c>.06*c.max())[0]);a[...,3]=np.where(m,a[...,3],0)
  ys,xs=np.where(m);return Image.fromarray(a[ys.min():ys.max()+1,xs.min():xs.max()+1])
def axis_angle(im):  # degrees the long axis leans from vertical
  a=np.asarray(im)[...,3]>110;y,x=np.where(a);x=x-x.mean();y=y-y.mean();C=np.cov(np.stack([x,y]));w,V=np.linalg.eigh(C);v=V[:,1];v=v*np.sign(v[1]);return np.degrees(np.arctan2(v[0],v[1]))
def straighten(im,ang):
  r=im.rotate(-ang,Image.BICUBIC,expand=True);return r.crop(r.getchannel('A').point(lambda v:255*(v>110)).getbbox())
if __name__=='__main__':
  for s in sys.argv[1:]:
    tiles=[];info={}
    for p in PARTS:
      d=Path(s)/p;d.mkdir(parents=True,exist_ok=True);V={v:crop(s,p,v) for v in ('front','side','back')};note={}
      if p in('arm','upperArm'):
        ang=axis_angle(V['side']);note['lean']=round(float(ang),1)
        if abs(ang)>6:V['side']=straighten(V['side'],ang)
        for v in('front','back'):
          a=axis_angle(V[v]);note[v]=round(float(a),1)
      if p=='upperArm':V['back']=V['back'].transpose(0)
      if (s,p)==('abyss_spider','upperArm'):V['front']=V['front'].transpose(0)
      R=V['front'];HH=900;sc=HH/R.height
      sc=min(sc,960/max(R.width,*(V[v].width*R.height/V[v].height for v in V)))
      for v,im in V.items():
        k=R.height*sc/im.height;q=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS);o=Image.new('RGBA',(H,H),(230,230,230,0));x,y=(H-q.width)//2,(H-q.height)//2;o.paste(q,(x,y))
        a=np.asarray(o).astype(float);m=a[...,3]>127;rgb=a[...,:3][tuple(nd.distance_transform_edt(~m,return_distances=False,return_indices=True))];out=np.where(m[...,None],rgb,230).astype(np.uint8)
        name={'side':'left'}.get(v,v);Image.fromarray(out).save(d/f'{name}.png');Image.fromarray((m*255).astype(np.uint8)).save(d/f'{name}_m.png');tiles.append(Image.fromarray(out).resize((230,230)))
        note[name+'_px']=im.size
      info[p]=note
    W=Image.new('RGB',(230*6,230*3))
    for i,t in enumerate(tiles):W.paste(t,(i//3*230,i%3*230))
    W.save(f'{s}/prep.png');json.dump(info,open(f'{s}/prep.json','w'));print(s,info)
