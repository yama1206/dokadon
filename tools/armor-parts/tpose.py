"""tpose.py KEY [--seed N] : look2/KEY.png -> T-pose front and back in one picture -> tpose/KEY_fb.png (1664x1248)"""
import sys
from pathlib import Path
from PIL import Image
from art import edit
a=sys.argv[1:];sd=1
if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
Path('tpose').mkdir(exist_ok=True)
for k in a:
  im=Image.open(f'look2/{k}.png').convert('RGB')
  for n,v,t in ((0,'front','front'),(1,'back','back')):
    c=im.crop((624*n,0,624*n+624,1248));q=Image.new('RGB',(1248,1248),c.getpixel((4,4)));q.paste(c,(312,0))
    s=edit(f'Change only the pose of this character, seen from the {t}: a strict T-pose for 3D modelling. Both arms are stretched out sideways, perfectly horizontal at shoulder height, elbows straight, palms facing down, fingers together. The body stands upright and straight, legs slightly apart, still seen exactly from the {t}. The outfit, all its parts, colours, materials and ornaments, the hair and the size of the body stay exactly the same; the sides of the torso under the arms are fully visible. Both hands fit inside the picture. Plain light grey background, same drawing style, no text.',[q],1248,1248,sd)
    s.save(f'tpose/{k}_{v}'+('' if sd==1 else f'_s{sd}')+'.png');print(k,v,sd,flush=True)
