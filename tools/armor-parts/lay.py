"""lay.py OUT KEY ... : T-pose sheet (0.6x, 1872 wide) and view3 beside each other per key, with a 100 px ruler in sheet pixels"""
import sys
from PIL import Image,ImageDraw
K=sys.argv[2:];o=Image.new('RGB',(1560+936,624*len(K)),'white');d=ImageDraw.Draw(o)
for i,k in enumerate(K):
  y=624*i;o.paste(Image.open(f'tpose/{k}.png').resize((1560,624)),(0,y));o.paste(Image.open(f'view3/{k}.png').resize((936,624)),(1560,y))
  for t in range(0,1248,100):d.line((0,y+t/2,2496,y+t/2),fill='#f88' if t%500==0 else '#cdd');d.text((2,y+t/2),str(t),fill='#c00')
  for x in range(0,3120,100):d.line((x/2,y,x/2,y+624),fill='#f88' if x%500==0 else '#cdd');d.text((x/2+1,y),str(x),fill='#c00')
  for p in range(3):
    for x in range(0,624,100):d.line((1560+312*p+x/2,y,1560+312*p+x/2,y+624),fill='#f88' if x%500==0 else '#cdd');d.text((1561+312*p+x/2,y),str(x),fill='#c00')
o.save(sys.argv[1])
