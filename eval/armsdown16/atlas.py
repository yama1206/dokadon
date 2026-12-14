import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out, prev = sys.argv[1], sys.argv[2], sys.argv[3]
CW,CH,TOP,BOT=256,512,36,491
atlas=Image.new('RGBA',(CW*4,CH*4),(0,0,0,0))
info=[]
for i in range(16):
    im=np.array(Image.open(f'{src}/{i:02d}.png').convert('RGB')).astype(int)
    mn=im.min(2); mx=im.max(2)
    cand=(mn>=240)&(mx-mn<=12)
    lab,n=ndi.label(cand)
    sizes=ndi.sum(cand,lab,range(1,n+1))
    border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
    bg=np.zeros_like(cand)
    for k in range(1,n+1):
        if k in border: bg|=lab==k; continue
        if sizes[k-1]<150: continue
        reg=lab==k; ring=ndi.binary_dilation(reg,iterations=4)&~ndi.binary_dilation(reg,iterations=1)
        if (mx[ring]<110).mean()>=0.2: bg|=reg
    fg=~bg
    # keep largest connected figure piece plus pieces close to it
    lab2,n2=ndi.label(fg); s2=ndi.sum(fg,lab2,range(1,n2+1))
    keep=np.isin(lab2,[k+1 for k in range(n2) if s2[k]>=150])
    fg=ndi.binary_fill_holes(keep)&~(bg&~ndi.binary_fill_holes(keep)) if False else keep
    # soft edge: pixels on the boundary that are light get partial alpha
    a=fg.astype(float)
    edge=fg&~ndi.binary_erosion(fg)
    light=np.clip((mn-200)/55,0,1)
    a[edge]=1-0.7*light[edge]
    rgba=np.dstack([im,(a*255)]).astype(np.uint8)
    ys,xs=np.where(fg)
    y0,y1=ys.min(),ys.max()
    s=(BOT-TOP)/(y1-y0)
    cx=xs.mean()
    img=Image.fromarray(rgba,'RGBA').convert('RGBa')
    W,H=img.size
    img=img.resize((round(W*s),round(H*s)),Image.LANCZOS).convert('RGBA')
    ox=round(CW/2-cx*s); oy=round(TOP-y0*s)
    cell=Image.new('RGBA',(CW,CH),(0,0,0,0)); cell.alpha_composite(img,(0,0),(-ox if ox<0 else 0, -oy if oy<0 else 0)) if False else None
    cell=Image.new('RGBA',(CW,CH),(0,0,0,0))
    tmp=Image.new('RGBA',(max(CW,W*2),max(CH,H*2)),(0,0,0,0))
    cell.paste(img,(ox,oy),img) if False else None
    big=Image.new('RGBA',(CW+2000,CH+2000),(0,0,0,0)); big.paste(img,(ox+1000,oy+1000))
    cell=big.crop((1000,1000,1000+CW,1000+CH))
    aa=np.array(cell)[...,3]; yy,xx=np.where(aa>128)
    info.append((i,round(s,3),int(yy.min()),int(yy.max()),int(xx.min()),int(xx.max())))
    atlas.paste(cell,((i%4)*CW,(i//4)*CH))
atlas.save(out,optimize=True)
for r in info: print(r)
bg=Image.new('RGBA',atlas.size,(40,90,60,255)); bg.alpha_composite(atlas); bg.convert('RGB').save(prev)
