"""tside.py KEY [--seed N] : T-pose side view from tpose/KEY_front|back and view3/KEY's own side view -> tpose/KEY_side.png, tpose/KEY.png (front | side | back sheet)"""
import sys
from PIL import Image
from art import edit
a=sys.argv[1:];sd=1
if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
for k in a:
  f,b=(Image.open(f'tpose/{k}_{v}.png').convert('RGB') for v in('front','back'));s0=Image.open(f'view3/{k}.png').convert('RGB').crop((624,0,1248,1248))
  s=edit('Image 1 shows a character from the side, facing the left edge. Image 2 shows the same character in a T-pose from the front. Redraw image 1 as the exact side view (profile, facing left) of the T-pose: the arm that hung down at the side is gone from there, it is now stretched out straight towards the viewer at shoulder height, so only the round end of the fist and glove is seen as a small disc in front of the shoulder. The whole side of the torso, from the armpit to the hip, the belt and the skirt under it is completely visible and drawn with the same materials and ornaments as in the front view. Everything else stays exactly the same as in image 1: head, headgear, clothes, colours, legs, boots, size and place. Plain light grey background, same drawing style, no text.',[s0,f],624,1248,sd)
  t='' if sd==1 else f'_s{sd}';s.save(f'tpose/{k}_side{t}.png');o=Image.new('RGB',(1248*2+624,1248));o.paste(f,(0,0));o.paste(s,(1248,0));o.paste(b,(1872,0));o.save(f'tpose/{k}{t}.png');print(k,'side',sd,flush=True)
