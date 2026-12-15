"""Turn a straight-on face picture (green background, no hair) into a layer for lib/jsm/dokadon/face.js.

python tools/face-image.py picture.webp spec.json out.webp
spec: {"center":x,"chin":y,"eye":y,"outline":[[y,left,right],...],"iris":[[x,y,rx,ry],...]} in picture pixels.
Everything that is not plain skin becomes a transparent layer; the line to paste into face.js is printed.
"""
import json,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFilter

SIZE=1024
HALF=.76 # every face is this wide at the eyes, so it fits the helmets

def main(src,spec,out):
    im=Image.open(src).convert('RGB');s=json.load(open(spec,encoding='utf8'))
    a=np.asarray(im).astype(float);h,w=a.shape[:2]
    cx,chin,eye=s['center'],s['chin'],s['eye'];L=sorted(s['outline']);ys=[o[0] for o in L]
    left=lambda y:np.interp(y,ys,[o[1] for o in L]);right=lambda y:np.interp(y,ys,[o[2] for o in L])
    ux=(right(eye)-left(eye))/2/HALF;uy=chin-eye
    skin=np.median(a[int(eye-uy*.9):int(eye-uy*.6),int(cx-60):int(cx+60)].reshape(-1,3),axis=0)
    d=np.linalg.norm(a-skin,axis=2);al=np.clip((d-16)/34,0,1)
    # Only the inside of the face: no outline, ears or neck.
    inside=Image.new('L',(w,h));q=14
    rows=np.arange(ys[0],chin-q,4)
    ImageDraw.Draw(inside).polygon([(left(y)+q*1.3,y) for y in rows]+[(right(y)-q*1.3,y) for y in rows[::-1]],fill=255)
    al*=np.asarray(inside.filter(ImageFilter.GaussianBlur(2)))/255.
    rgb=np.where(al[...,None]>.02,(a-skin*(1-al[...,None]))/np.maximum(al[...,None],.02),skin).clip(0,255)
    # Spread colours under the soft edge so that scaling leaves no halo.
    layer=Image.fromarray(np.dstack([rgb*al[...,None],al*255]).round().astype(np.uint8),'RGBA')
    k=2 # face units: x -1..1, y 2.1..-.1
    box=(cx-ux,chin-2.1*uy,cx+ux,chin+.1*uy)
    t=layer.transform((SIZE*k,SIZE*k),Image.AFFINE,((box[2]-box[0])/SIZE/k,0,box[0],0,(box[3]-box[1])/SIZE/k,box[1]),Image.BICUBIC).resize((SIZE,SIZE),Image.BOX)
    p=np.asarray(t).astype(float);v=p[...,3:]/255
    t=Image.fromarray(np.dstack([np.where(v>.01,p[...,:3]/np.maximum(v,.01),skin).clip(0,255),p[...,3]]).round().astype(np.uint8),'RGBA')
    t.save(out,'WEBP',quality=90,alpha_quality=95,method=6)
    prof=[[round((chin-y)/uy,3),round((right(y)-left(y))/2/ux,3)] for y in ys[::-1]]
    iris=[[round((x-cx)/ux,3),round((chin-y)/uy,3),round(rx/ux,3),round(ry/uy,3)] for x,y,rx,ry in s['iris']]
    print(json.dumps(dict(outline=prof,iris=iris),separators=(',',':')))
if __name__=='__main__':main(*sys.argv[1:4])
