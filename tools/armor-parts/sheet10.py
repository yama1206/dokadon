"""sheet10.py OUT NAME=KEY,KEY,KEY ... : one row for each beast"""
import sys
from PIL import Image,ImageDraw,ImageFont
F=ImageFont.truetype('C:/Windows/Fonts/meiryob.ttc',26);R=[a.split('=') for a in sys.argv[2:]];W=700
o=Image.new('RGB',(W*3,(W+40)*len(R)),'white');d=ImageDraw.Draw(o)
for j,(n,ks) in enumerate(R):
  for i,k in enumerate(ks.split(',')):
    o.paste(Image.open(f'look/{k}.png').resize((W,W),Image.LANCZOS),(W*i,(W+40)*j+40));d.text((W*i+12,(W+40)*j+2),f"{n}　{['男性','女性A','女性B'][i]}",fill='#222',font=F)
o.save(sys.argv[1],quality=92)
