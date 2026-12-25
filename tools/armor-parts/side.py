"""side.py KEY [--seed N] : adds the missing side view -> view3/KEY.png (1872x1248: front | side facing left | back)"""
import sys
from pathlib import Path
from PIL import Image
from art import edit
a=sys.argv[1:];sd=1
if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
Path('view3').mkdir(exist_ok=True)
for k in a:
  im=Image.open(f'look2/{k}.png').convert('RGB')
  s=edit('The picture shows one character twice: left = front view, right = back view. Draw the same character once, alone, in an exact side view (profile), the whole body turned to face the left edge of the picture, standing straight with the arms hanging down. Exactly the same outfit, colours, materials, ornaments and hat as in the front and back views, the same hair, the same height, full body from hat to boots. Plain light grey background, same drawing style, no text.',[im],624,1248,sd)
  o=Image.new('RGB',(1872,1248));o.paste(im.crop((0,0,624,1248)),(0,0));o.paste(s,(624,0));o.paste(im.crop((624,0,1248,1248)),(1248,0));o.save(f'view3/{k}'+('' if sd==1 else f'_s{sd}')+'.png');print(k,sd,flush=True)
