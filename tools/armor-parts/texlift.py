"""texlift.py SET r g b : the last near-black patches of a painted skin take the cloth's dark colour (run after paint.py)"""
import sys,numpy as np
from PIL import Image
s=sys.argv[1];c=np.array([float(v) for v in sys.argv[2:5]]);a=np.asarray(Image.open(f'{s}/tex.jpg').convert('RGB')).astype(float);w=np.clip((75-a.max(2))/40,0,1)[...,None]
Image.fromarray((a+(np.maximum(a,c)-a)*w).astype(np.uint8)).save(f'{s}/tex.jpg',quality=92)
