"""Turn straight-on face pictures (no hair) into layers for lib/jsm/dokadon/face.js.

python tools/face-image.py FOLDER   reads FOLDER/faces.json, writes img/3d/wardrobe/faces/*.webp
                                    and lib/jsm/dokadon/face-pictures.js. Run from the repository root.
faces.json: [{"index":5,"file":"male-1","picture":"m1.webp","center":x,"chin":y,"eye":y,
              "outline":[[y,left,right],...],"iris":[[x,y,rx,ry],[x,y,rx,ry]]},...] in picture pixels.
  index  position in APPEARANCE.face (appearance.js)
  edge   pixels to stay inside the outline; default 5 when the outline is the inner side of the line
  eyeY, half  height of the eyes and half width there in face units; defaults 1 and .76
  paper  true when the picture has paper grain: smooths the plain skin and takes the skin colour
         from the whole face instead of the forehead
  gray   true when the iris has almost no colour
Faces whose picture is not in FOLDER keep their layer and row.
Everything that is not plain skin becomes a transparent layer.
"""
import json,sys,pathlib
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage

SIZE=1024
SKIN=np.array([246,203,168.]) # the standard skin in face.js

def convert(folder,s,out):
    im=Image.open(folder/s['picture']).convert('RGB')
    a=np.asarray(im).astype(float);h,w=a.shape[:2]
    cx,chin,eye=s['center'],s['chin'],s['eye'];L=sorted(s['outline']);ys=[o[0] for o in L]
    left=lambda y:np.interp(y,ys,[o[1] for o in L]);right=lambda y:np.interp(y,ys,[o[2] for o in L])
    ux=(right(eye)-left(eye))/2/s.get('half',.76);uy=(chin-eye)/s.get('eyeY',1)
    skin=np.median(a[int(eye*.15):int(eye*.4),int(cx-.12*ux):int(cx+.12*ux)].reshape(-1,3),axis=0)
    if s.get('paper'):
        # Only where nothing is drawn: lines, lashes and beard keep every pixel.
        soft=np.dstack([ndimage.gaussian_filter(a[...,c],9) for c in range(3)]);g=a.mean(2)
        busy=np.sqrt(np.maximum(ndimage.gaussian_filter(g*g,6)-ndimage.gaussian_filter(g,6)**2,0))
        k=np.clip((busy-3)/4,0,1)[...,None];a=a*k+soft*(1-k)
        Y,X=np.mgrid[:h,:w];m=(Y>ys[0])&(Y<chin-30)&(X>left(Y)+60)&(X<right(Y)-60)&(busy<3);skin=np.median(a[m],axis=0)
    d=np.linalg.norm(a-skin,axis=2);al=np.clip((d-3)/24 if s.get('paper') else (d-12)/30,0,1)
    # Only the inside of the face: no outline, ears or neck. Paint and beards run on past the cheeks.
    mask=Image.new('L',(w,h));q=s.get('edge',5)
    rows=np.arange(ys[0],chin-q,2)
    ImageDraw.Draw(mask).polygon([(left(y)+q*1.3,y) for y in rows]+[(right(y)-q*1.3,y) for y in rows[::-1]],fill=255)
    inside=np.asarray(mask)>0
    far,(i,j)=ndimage.distance_transform_edt(~inside,return_indices=True)
    low=np.arange(h)[:,None]>eye+.22*uy
    al=np.where(inside,al*np.asarray(mask.filter(ImageFilter.GaussianBlur(2)))/255.,np.where(low,al[i,j],0));a=np.where((~inside&low)[...,None],a[i,j],a)
    if s.get('paper'):
        # Fade out at the top, at the temples and past the cheeks instead of ending in a line.
        V=np.arange(h)[:,None];al=al*np.clip((V-ys[0])/90,0,1)
        t=np.clip((V-eye-.22*uy)/90,0,1);rim=np.clip(ndimage.distance_transform_edt(inside)/60,0,1)
        al=al*np.where(inside,rim+(1-rim)*t,t*np.clip(1-far/110,0,1))
    # Fit shading and paint to the standard skin; the eyes keep their colours.
    Y,X=np.mgrid[:h,:w];eyes=np.zeros((h,w))
    for x,y,rx,ry in s['iris']:eyes=np.maximum(eyes,np.clip(1.8-np.maximum(abs(X-x)/(rx*2.1),abs(Y-y)/(ry*1.15)),0,.8)/.8)
    fit=(a*SKIN/skin).clip(0,255);a=a*eyes[...,None]+fit*(1-eyes[...,None]);base=skin*eyes[...,None]+SKIN*(1-eyes[...,None])
    A=al[...,None];rgb=np.where(A>.02,(a-base*(1-A))/np.maximum(A,.02),SKIN).clip(0,255)
    if s.get('paper'):rgb=a.clip(0,255) # weak shading stays weak, without an edge where it starts
    # Premultiplied, so that scaling leaves no halo.
    layer=Image.fromarray(np.dstack([rgb*A,al*255]).round().astype(np.uint8),'RGBA')
    if s.get('paper'):layer=Image.fromarray(np.dstack([rgb,al*255]).round().astype(np.uint8),'RGBA')
    k=2;box=(cx-ux,chin-2.1*uy,cx+ux,chin+.1*uy) # face units: x -1..1, y 2.1..-.1
    fitted=lambda m:m.transform((SIZE*k,SIZE*k),Image.AFFINE,((box[2]-box[0])/SIZE/k,0,box[0],0,(box[3]-box[1])/SIZE/k,box[1]),Image.BICUBIC).resize((SIZE,SIZE),Image.BOX)
    t=Image.merge('RGBA',[fitted(m) for m in layer.split()]) if s.get('paper') else fitted(layer)
    p=np.asarray(t).astype(float);v=p[...,3:]/255
    Image.fromarray(np.dstack([p[...,:3] if s.get('paper') else np.where(v>.01,p[...,:3]/np.maximum(v,.01),SKIN).clip(0,255),p[...,3]]).round().astype(np.uint8),'RGBA').save(out,'WEBP',quality=88,alpha_quality=100 if s.get('paper') else 92,method=6,exact=bool(s.get('paper')))
    light=[]
    for x,y,rx,ry in s['iris']:
        m=((X-x)/rx)**2+((Y-y)/ry)**2<.9;c=a[m];c=c[(c.min(1)<(235 if s.get('gray') else 190))&(c.sum(1)>150)];light.append((c@[.3,.59,.11]).mean())
    f=lambda v:round(float(v),3)
    return dict(file=pathlib.Path(out).name,light=round(float(np.mean(light))),**({'gray':True} if s.get('gray') else {}),**({'shaded':True} if s.get('paper') else {}),
     outline=[[f((chin-y)/uy),f((right(y)-left(y))/2/ux)] for y in ys[::-1] if (chin-y)/uy<1.2],
     iris=[[f((x-cx)/ux),f((chin-y)/uy),f(rx/ux),f(ry/uy)] for x,y,rx,ry in s['iris']])

def main(folder):
    folder=pathlib.Path(folder);rows=[];target=pathlib.Path('lib/jsm/dokadon/face-pictures.js')
    old={int(r.split(':')[0]):r.rstrip(',') for r in target.read_text(encoding='utf8').splitlines() if r[:1]==' '}
    for s in json.load(open(folder/'faces.json',encoding='utf8')):
        if not (folder/s['picture']).exists() and s['index'] in old:rows.append(old[s['index']]);continue
        rows.append(f" {s['index']}:"+json.dumps(convert(folder,s,f"img/3d/wardrobe/faces/{s['file']}.webp"),separators=(',',':')))
    text='// Written by tools/face-image.py: the half width of each face by height, where the irises are and how bright.\nexport const PICTURE={\n'+',\n'.join(rows)+'\n};\n'
    target.write_text(text,encoding='utf8',newline='\n')
if __name__=='__main__':main(sys.argv[1])
