"""redraw.py SET ... : sharpen the prepared views with a weak img2img (Z-Image Turbo), keeping place and overall colour -> *_hi.png"""
import sys,io,numpy as np
from pathlib import Path
from PIL import Image
sys.path.insert(0,'../../../claude-armor-color/rabbit-3d-trials/sharp')
from redraw import upload,shock,workflow,names,run,nd
WHAT=dict(mole='brown leather and riveted iron mole armor with a drill helmet, tan fur trim and steel claws',centipede='purple chitin centipede armor with gold trim and red horns',crystal_king='tan stone plate armor with teal crystals',felgnas='dark volcanic rock armor with glowing lava cracks',crimson_serpent='black scale armor with crimson edges and glowing orange core',volcano_dragon='red dragon scale armor with glowing orange core',ice_ape='steel armor with ivory white fur, tusks and ice blue crystals',yomi_samurai='black japanese samurai armor with gold trim, purple cords and a skull mask',abyss_spider='black and dark purple spider armor with curved spines and red eyes',frost_wyvern='silver and ice blue crystal dragon armor')
TAIL=', game armor pieces laid out separately, crisp clean dark ink outlines, highly detailed painted shading, plain light grey background'
T=832
for s in sys.argv[1:]:
  fs=[Path(s)/p/f'{v}.png' for p in 'head body upperArm arm waist leg'.split() for v in('front','left','back')]
  for g in range(0,len(fs),4):
    G=fs[g:g+4];lo=Image.new('RGB',(2*T,2*T),(230,)*3)
    for i,f in enumerate(G):lo.paste(Image.open(f).resize((T,T),Image.LANCZOS),(i%2*T,i//2*T))
    up=Image.fromarray(shock(np.asarray(lo),8).astype(np.uint8))
    w=workflow(WHAT[s]+TAIL,7,*names(),2*T,2*T);w['11']={'class_type':'LoadImage','inputs':{'image':upload(up)}};w['7']={'class_type':'VAEEncode','inputs':{'pixels':['11',0],'vae':['3',0]}}
    w['8']['inputs']|=dict(denoise=.32,steps=8,sampler_name='euler');w['10']['inputs']['filename_prefix']='kajutou/armor5'
    hi=np.asarray(Image.open(io.BytesIO(run(w))).convert('RGB')).astype(float);u=np.asarray(up).astype(float);b=lambda x:nd.gaussian_filter(x,(11,11,0))
    o=hi+b(u)-b(hi);o=shock(o,4,.3,1.);o=(o+.45*(o-nd.gaussian_filter(o,(2,2,0)))).clip(0,255).astype(np.uint8)
    for i,f in enumerate(G):
      q=np.asarray(Image.fromarray(o[i//2*T:i//2*T+T,i%2*T:i%2*T+T]).resize((1024,1024),Image.LANCZOS)).copy();q[np.asarray(Image.open(str(f)[:-4]+'_m.png'))<128]=230;Image.fromarray(q).save(str(f)[:-4]+'_hi.png')
  print(s,'redrawn',flush=True)
