import sys, numpy as np
from PIL import Image
wt, out = sys.argv[1], sys.argv[2]
W,H=832,1248
def pad(im, cut=96):
    im=im.convert('RGBA'); a=np.array(im)
    al=a[...,3].astype(float)
    al=np.clip((al-cut)/(255-cut),0,1)  # drop faint red fringe
    a[...,3]=(al*255).astype(np.uint8)
    im=Image.fromarray(a); im=im.crop(im.getbbox())
    s=H*0.85/im.height
    if im.width*s>W*0.95: s=W*0.95/im.width
    im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    bg=Image.new('RGBA',(W,H),(255,255,255,255))
    bg.alpha_composite(im,((W-im.width)//2,(H-im.height)//2))
    return bg.convert('RGB')
for i in range(16):
    pad(Image.open(f'{wt}/eval/tpose16/{i:02d}.png')).save(f'{out}/t{i:02d}.png')
ref=Image.open(f'{wt}/img/2d/hunter/forest_rabbit.png').crop((0,0,256,512))
pad(ref).save(f'{out}/ref.png')
